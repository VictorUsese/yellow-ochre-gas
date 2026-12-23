const AdminUser = require("../models/AdminUser");
const Booking = require("../models/Booking");
const Customer = require("../models/Customer");
const Engineer = require("../models/Engineer");
const Job = require("../models/Job");
const LocationPage = require("../models/LocationPage");
const QuoteRequest = require("../models/QuoteRequest");
const Review = require("../models/Review");
const { createAuthToken } = require("../middleware/auth");

async function login(req, res, next) {   
  try {
    const { email, password } = req.body;
    const admin = await AdminUser.findOne({ email: String(email).toLowerCase(), active: true });
    console.log('User found:', user); // Debugging line to check if the user is found
    if (!admin || !admin.verifyPassword(password)) {
      return res.status(401).json({ message: "Invalid admin credentials" });
    }

    const token = createAuthToken(admin, "ADMIN"); 
    return res.json({ token, admin: { email: admin.email, name: admin.name, role: admin.role } });
  } catch (error) {
    return next(error);
  }
}

async function dashboard(req, res, next) {
  try {
    const [bookings, quotes, customers, engineers, reviews, locationPages] = await Promise.all([
      Booking.find().populate("customer").sort({ urgency: 1, createdAt: -1 }).limit(80),
      QuoteRequest.find().sort({ emergencyFlag: -1, createdAt: -1 }).limit(80),
      Customer.find().sort({ createdAt: -1 }).limit(80),
      Engineer.find().sort({ active: -1, name: 1 }),
      Review.find().sort({ createdAt: -1 }).limit(40),
      LocationPage.find().sort({ areaName: 1 })
    ]);
    // Load the jobs belonging to the displayed bookings, which have a different sort order.
    const jobs = await Job.find({ booking: { $in: bookings.map(booking => booking._id) } })
      .populate("booking engineer").sort({ createdAt: -1 });

    return res.json({ bookings, quotes, customers, engineers, jobs, reviews, locationPages });
  } catch (error) {
    return next(error);
  }
}

async function assignEngineer(req, res, next) {
  try {
    const { engineerId } = req.body || {};
    // The existing route uses the booking ID as its jobId parameter.
    const bookingId = req.params.jobId;
    const isId = value => typeof value === "string" && /^[a-f\d]{24}$/i.test(value);
    if (!isId(bookingId) || !isId(engineerId)) {
      return res.status(400).json({ message: "Valid booking and engineer IDs are required" });
    }

    const job = await Job.findOne({ booking: bookingId }).populate("booking engineer");
    if (!job || !job.booking) {
      return res.status(404).json({ message: "Job not found for booking" });
    }

    const engineer = await Engineer.findById(engineerId);
    if (!engineer) return res.status(404).json({ message: "Engineer not found" });
    if (!engineer.active) return res.status(409).json({ message: "Engineer is inactive" });

    let updated = job;
    if (!job.engineer || String(job.engineer._id) !== engineerId.toLowerCase()) {
      // Check the previous state so concurrent assignments cannot overwrite it.
      updated = await Job.findOneAndUpdate(
        { _id: job._id, engineer: job.engineer?._id || null, status: job.status },
        { $set: { engineer: engineer._id, status: "Engineer assigned" } },
        { new: true }
      ).populate("booking engineer");
    }
    if (!updated) return res.status(409).json({ message: "Job changed. Refresh and try again" });

    // Keep the existing booking status projection for other readers. The job
    // remains authoritative if this secondary write fails.
    if (updated.status === "Engineer assigned" && updated.booking &&
        updated.booking.status !== updated.status) {
      try {
        const projection = await Booking.updateOne(
          { _id: bookingId, status: updated.booking.status },
          { $set: { status: updated.status } }
        );
        if (projection.matchedCount || projection.modifiedCount) updated.booking.status = updated.status;
      } catch {
        console.warn("Could not update booking assignment status");
      }
    }
    return res.json(updated);
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  login,
  dashboard,
  assignEngineer
};
