const Job = require("../models/Job");
const { confirmJobStatus } = require("../services/bookingJobLifecycle");

function populateJob(query) {
  return query
    .populate({ path: "booking", populate: { path: "customer" } })
    .populate("engineer");
}

function canManageJob(req, job) {
  if (req.auth?.role === "ADMIN") return true;
  return Boolean(job.engineer && job.engineer._id?.toString() === req.auth?.userId);
}

async function getMyJobs(req, res, next) {
  try {
    const jobs = await populateJob(
      Job.find({ engineer: req.auth.userId }).sort({ createdAt: -1 })
    );
    return res.json(jobs);
  } catch (error) {
    return next(error);
  }
}

async function getEngineerJobs(req, res, next) {
  try {
    if (req.auth.role !== "ADMIN" && req.params.engineerId !== req.auth.userId) {
      return res.status(403).json({ message: "Engineers can only view their own assigned jobs" });
    }

    const jobs = await populateJob(
      Job.find({ engineer: req.params.engineerId }).sort({ createdAt: -1 })
    );
    return res.json(jobs);
  } catch (error) {
    return next(error);
  }
}

const NEXT_STATUS = new Map([
  ["Engineer assigned", "In progress"],
  ["In progress", "Complete"]
]);

async function updateJob(req, res, next) {
  try {
    const existingJob = await populateJob(Job.findById(req.params.jobId));
    if (!existingJob) return res.status(404).json({ message: "Job not found" });
    if (!canManageJob(req, existingJob)) {
      return res.status(403).json({ message: "You can only manage jobs assigned to you" });
    }

    const { status } = req.body;
    if (status && status !== existingJob.status && NEXT_STATUS.get(existingJob.status) !== status) {
    return res.status(409).json({ message: `Cannot change a job from ${existingJob.status} to ${status}.` });
  }

    const update = {};
    if (req.body.status) {
      update.status = req.body.status;
      update.bookingStatusSynced = false;
    }
    if (req.body.status === "Complete" && existingJob.status !== "Complete") update.completedAt = new Date();

    const entryId = typeof req.body.entryId === "string" ? req.body.entryId : undefined;
    const alreadySaved = entries => Boolean(entryId) && (entries || []).some(entry => entry.entryId === entryId);
    const push = {};
    if ((req.body.note || req.body.notes) && !alreadySaved(existingJob.notes)) {
      push.notes = {
        entryId,
        body: req.body.note || req.body.notes,
        createdBy: req.auth.role === "ADMIN" ? "admin" : "engineer"
      };
    }
    if (req.body.photoUrl && !alreadySaved(existingJob.photos)) {
      push.photos = {
        entryId,
        url: req.body.photoUrl,
        caption: req.body.photoCaption || "Engineer upload"
      };
    }

      if (Object.keys(push).length) {
      update.$push = push;
    }

    const filter = { _id: existingJob._id, status: existingJob.status, engineer: existingJob.engineer?._id || null };
    if (entryId && push.notes) filter["notes.entryId"] = { $ne: entryId };
    if (entryId && push.photos) filter["photos.entryId"] = { $ne: entryId };

    const job = await populateJob(Job.findOneAndUpdate(
      filter,
      update,
      { new: true }
    ));
    if (!job) return res.status(409).json({ message: "Job changed. Refresh and try again." });

    if (req.body.status) {
      try {
        await confirmJobStatus(job);
      } catch {
        return res.status(503).json({ message: "Job saved but status confirmation is pending. Refresh before retrying." });
      }
    }

    return res.json(job);
  } catch (error) {
    return next(error);
  }
}

async function generateServiceReport(req, res, next) {
  try {
    const job = await populateJob(Job.findById(req.params.jobId));
    if (!job) return res.status(404).json({ message: "Job not found" });
    if (!canManageJob(req, job)) {
      return res.status(403).json({ message: "You can only view reports for assigned jobs" });
    }

    return res.json({
      reportId: `YOG-REPORT-${job._id.toString().slice(-6).toUpperCase()}`,
      jobId: job._id,
      status: job.status,
      completedAt: job.completedAt,
      customer: job.booking?.customer,
      postcode: job.booking?.postcode,
      issueType: job.booking?.issueType,
      engineer: job.engineer,
      notes: job.notes,
      photos: job.photos
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  generateServiceReport,
  getEngineerJobs,
  getMyJobs,
  updateJob
};
