const Booking = require("../models/Booking");
const Customer = require("../models/Customer");
const Job = require("../models/Job");
const { isDeepStrictEqual } = require("node:util");

function normaliseMap(value = {}) {
  return Object.entries(value).reduce((acc, [key, item]) => {
    if (item !== undefined && item !== null) acc[key] = String(item);
    return acc;
  }, {});
}

function hasSafetyFlag(answers = {}) {
  return answers.gasSmell === "Yes" || answers.gasSmell === "Not sure" || answers.immediateRisk === "Yes";
}

async function createBooking(req, res, next) {
  try {
    const { customer: customerPayload, issueType, postcode, urgency, preference, answers = {}, mediaNote, submissionId } = req.body;
    if (submissionId !== undefined && (typeof submissionId !== "string" || !/^[a-f0-9]{24}$/.test(submissionId))) {
      return res.status(400).json({ message: "Invalid submission ID" });
    }

    const phone = customerPayload.phone.trim();
    const name = customerPayload.name.trim();
    const safetyFlag = hasSafetyFlag(answers);
    const requestedUrgency = safetyFlag ? "Emergency" : urgency || "Flexible";
    const requestedPreference = preference || "Call-back";
    const normalisedAnswers = normaliseMap(answers);
    const loadSubmission = () => Booking.findById(submissionId).populate("customer");
    let booking = submissionId ? await loadSubmission() : null;
    let reused = Boolean(booking);

    if (!booking) {
      const customer = await Customer.findOneAndUpdate(
        { phone },
        { $set: { name, phone, email: customerPayload.email } },
        { new: true, upsert: true }
      );

      try {
        booking = await Booking.create({
          ...(submissionId ? { _id: submissionId } : {}),
          customer: customer._id,
          issueType,
          postcode,
          urgency: requestedUrgency,
          preference: requestedPreference,
          answers: normalisedAnswers,
          mediaNote,
          safetyFlag,
          status: "Pending job creation"
        });
      } catch (error) {
        // Concurrent retries can race to insert the same booking ID.
        if (!submissionId || error.code !== 11000 || !error.keyPattern?._id) throw error;
        booking = await loadSubmission();
        if (!booking) throw error;
        reused = true;
      }
    }

    if (reused) {
      const storedAnswers = booking.answers instanceof Map ? Object.fromEntries(booking.answers) : normaliseMap(booking.answers || {});
      const matches = booking.customer?.phone === phone && booking.customer?.name === name
        && (!customerPayload.email || booking.customer?.email === customerPayload.email)
        && booking.issueType === issueType && booking.postcode === postcode.trim()
        && booking.urgency === requestedUrgency && booking.preference === requestedPreference
        && (booking.mediaNote || "") === (mediaNote || "")
        && isDeepStrictEqual(storedAnswers, normalisedAnswers);
      if (!matches) return res.status(409).json({ message: "Submission ID already used for a different request" });
    }

    const emergency = booking.safetyFlag || booking.urgency === "Emergency";
    // A stable job ID makes retries repair a partial write without creating another job.
    await Job.findOneAndUpdate(
      { _id: booking._id },
      { $setOnInsert: { booking: booking._id, status: emergency ? "Emergency triage" : "Unassigned" } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    if (booking.status === "Pending job creation") {
      const status = emergency ? "Emergency review" : "Request received";
      booking = await Booking.findOneAndUpdate(
        { _id: booking._id, status: "Pending job creation" },
        { $set: { status } },
        { new: true }
      ) || await Booking.findById(booking._id);
    }

    const populated = await booking.populate("customer");
    res.status(201).json({ publicId: booking.publicId, booking: populated });
  } catch (error) {
    next(error);
  }
}

async function getBooking(req, res, next) {
  try {
    const booking = await Booking.findOne({ publicId: req.params.publicId }).populate("customer");
    if (!booking) return res.status(404).json({ message: "Booking not found" });
    if (req.query.phone && booking.customer.phone !== req.query.phone) {
      return res.status(403).json({ message: "Phone number does not match this booking" });
    }
    return res.json(booking);
  } catch (error) {
    return next(error);
  }
}

async function getCustomerBookings(req, res, next) {
  try {
    const phone = req.query.phone;
    if (!phone) return res.status(400).json({ message: "Phone query is required" });
    const customer = await Customer.findOne({ phone });
    if (!customer) return res.json([]);
    const bookings = await Booking.find({ customer: customer._id }).populate("customer").sort({ createdAt: -1 });
    return res.json(bookings);
  } catch (error) {
    return next(error);
  }
}

async function getMyBookings(req, res, next) {
  try {
    const bookings = await Booking.find({ customer: req.auth.userId })
      .populate("customer")
      .sort({ createdAt: -1 });
    const jobs = await Job.find({ booking: { $in: bookings.map((booking) => booking._id) } }).populate("engineer");
    const jobsByBooking = new Map(jobs.map((job) => [job.booking.toString(), job]));
    return res.json(bookings.map((booking) => ({
      ...booking.toObject(),
      job: jobsByBooking.get(booking._id.toString()) || null
    })));
  } catch (error) {
    return next(error);
  }
}

async function rebookService(req, res, next) {
  try {
    const original = await Booking.findOne({ _id: req.params.bookingId, customer: req.auth.userId });
    if (!original) return res.status(404).json({ message: "Booking not found" });

    const booking = await Booking.create({
      customer: req.auth.userId,
      issueType: req.body.issueType || original.issueType,
      postcode: req.body.postcode || original.postcode,
      urgency: req.body.urgency || "Flexible",
      preference: req.body.preference || "Call-back",
      answers: original.answers,
      mediaNote: req.body.mediaNote || "Customer requested a rebook from their dashboard",
      status: "Rebook requested",
      source: "customer-dashboard"
    });

    await Job.create({
      booking: booking._id,
      status: "Rebook requested"
    });

    return res.status(201).json(await booking.populate("customer"));
  } catch (error) {
    return next(error);
  }
}

async function reportNewIssue(req, res, next) {
  try {
    const customer = await Customer.findById(req.auth.userId);
    if (!customer) return res.status(404).json({ message: "Customer not found" });

    const booking = await Booking.create({
      customer: customer._id,
      issueType: req.body.issueType || "New issue",
      postcode: req.body.postcode || customer.properties?.[0]?.postcode || "To confirm",
      urgency: req.body.urgency || "Flexible",
      preference: req.body.preference || "Call-back",
      answers: normaliseMap(req.body.answers || {}),
      mediaNote: req.body.mediaNote || "",
      safetyFlag: hasSafetyFlag(req.body.answers || {}),
      status: hasSafetyFlag(req.body.answers || {}) ? "Emergency review" : "New issue reported",
      source: "customer-dashboard"
    });

    await Job.create({
      booking: booking._id,
      status: booking.status === "Emergency review" ? "Emergency triage" : "Unassigned"
    });

    return res.status(201).json(await booking.populate("customer"));
  } catch (error) {
    return next(error);
  }
}

async function downloadReceipt(req, res, next) {
  try {
    const booking = await Booking.findOne({ _id: req.params.bookingId, customer: req.auth.userId }).populate("customer");
    if (!booking) return res.status(404).json({ message: "Booking not found" });

    return res.json({
      receiptId: `YOG-RECEIPT-${booking.publicId}`,
      bookingId: booking.publicId,
      customer: booking.customer?.name,
      issueType: booking.issueType,
      postcode: booking.postcode,
      status: booking.status,
      amount: "To be confirmed",
      note: "Formal invoice PDF generation is ready to connect to accounting software."
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  createBooking,
  getBooking,
  getCustomerBookings,
  getMyBookings,
  rebookService,
  reportNewIssue,
  downloadReceipt
};
