const Booking = require("../models/Booking");
const Job = require("../models/Job");

const PENDING = "Pending job creation";

function effectiveBookingStatus(booking, job) {
  if (booking.status === PENDING || !job ||
      ["Unassigned", "Emergency triage", "Rebook requested"].includes(job.status)) return booking.status;
  return job.status;
}

function initialJobStatus(status) {
  if (status === "Emergency review") return "Emergency triage";
  if (status === "Rebook requested") return "Rebook requested";
  if (["Request received", "New issue reported"].includes(status)) return "Unassigned";
  throw new Error("Cannot reconstruct a missing progressed job");
}

async function finishBookingJob(booking) {
  const initialStatus = (booking.status !== PENDING ? booking.status : booking.pendingStatus) ||
    (booking.safetyFlag || booking.urgency === "Emergency" ? "Emergency review" : "Request received");
  const existing = await Job.find({ booking: booking._id }).limit(2);
  if (existing.length > 1) throw new Error("Multiple jobs require reconciliation");
  let job = existing[0];
  if (!job) {
    // All new jobs use the booking ID, including dashboard-created bookings.
    try {
      job = await Job.findOneAndUpdate(
        { _id: booking._id, booking: booking._id },
        { $setOnInsert: { booking: booking._id, status: initialJobStatus(initialStatus) } },
        { new: true, upsert: true, setDefaultsOnInsert: true }
      );
    } catch (error) {
      if (error.code !== 11000 || !error.keyPattern?._id) throw error;
      job = await Job.findOne({ _id: booking._id, booking: booking._id });
      if (!job) throw error;
    }
  }
  if (!job) throw new Error("Job creation not confirmed");

  if (booking.status === PENDING) {
    const status = ["Unassigned", "Emergency triage", "Rebook requested"].includes(job.status)
      ? initialStatus : job.status;
    booking = await Booking.findOneAndUpdate(
      { _id: booking._id, status: PENDING },
      { $set: { status }, $unset: { pendingStatus: 1 } },
      { new: true }
    ) || await Booking.findById(booking._id);
    if (!booking) throw new Error("Booking not found during recovery");
  }
  return { booking, job };
}

async function syncBookingStatus(booking, status) {
  if (!booking) throw new Error("Booking not found");
  if (booking.status === status) return;
  const result = await Booking.findOneAndUpdate(
    { _id: booking._id, status: booking.status },
    { $set: { status }, $unset: { pendingStatus: 1 } },
    { new: true }
  );
  if (!result) throw new Error("Booking status changed during update");
  booking.status = status;
}

async function confirmJobStatus(job) {
  await syncBookingStatus(job.booking, job.status);
  const result = await Job.updateOne(
    { _id: job._id, status: job.status },
    { $set: { bookingStatusSynced: true } }
  );
  if (!result.matchedCount) throw new Error("Job changed during status confirmation");
}

async function recoverPendingBookings() {
  const cursor = Booking.find({ status: PENDING }).cursor();
  for await (const booking of cursor) {
    try {
      await finishBookingJob(booking);
    } catch {
      console.warn("A pending booking could not be recovered; it will be retried");
    }
  }
  const jobs = Job.find({ bookingStatusSynced: { $ne: true }}).populate("booking").cursor();
  for await (const job of jobs) {
    try {
      await confirmJobStatus(job);
    } catch {
      console.warn("A booking status could not be reconciled; it will be retried");
    }
  }
}

function startBookingRecovery() {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      await recoverPendingBookings();
    } catch (error) {
      console.warn("Pending booking recovery will be retried:", error.message);
    } finally {
      running = false;
    }
  };
  void run();
  const timer = setInterval(run, 60_000);
  timer.unref();
  return timer;
}

module.exports = { PENDING, effectiveBookingStatus, finishBookingJob, confirmJobStatus, recoverPendingBookings, startBookingRecovery };
