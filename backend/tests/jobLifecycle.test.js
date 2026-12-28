const { test } = require("node:test");
const assert = require("node:assert/strict");
const Booking = require("../models/Booking");
const Job = require("../models/Job");
const { updateJob } = require("../controllers/engineerController");
const { recoverPendingBookings } = require("../services/bookingJobLifecycle");

function setup(t) {
  const booking = { _id: "booking", status: "Engineer assigned" };
  const job = { _id: "job", booking, engineer: { _id: "engineer" }, status: "In progress",
    notes: [{ body: "Existing note" }], photos: [{ url: "existing" }], bookingStatusSynced: true };
  let fail = false;
  const query = get => ({
    populate() { return this; },
    then(resolve, reject) { return Promise.resolve().then(get).then(resolve, reject); }
  });
  t.mock.method(Job, "findById", () => query(() => job));
  t.mock.method(Job, "findOneAndUpdate", (filter, update) => query(() => {
    if (filter.status !== job.status || filter.engineer !== job.engineer._id) return null;
    const { $push, ...fields } = update;
    Object.assign(job, fields);
    for (const [key, value] of Object.entries($push || {})) job[key].push(value);
    return job;
  }));
  t.mock.method(Booking, "findOneAndUpdate", async ({ status }, { $set }) => {
    if (fail) { fail = false; throw new Error("Write failed"); }
    if (booking.status !== status) return null;
    Object.assign(booking, $set);
    return booking;
  });
  t.mock.method(Job, "updateOne", async ({ status }, { $set }) => {
    if (status !== job.status) return { matchedCount: 0 };
    Object.assign(job, $set);
    return { matchedCount: 1 };
  });
  return { booking, job, failNextStatus: () => { fail = true; } };
}

async function update(body) {
  const result = { status: 200 };
  const res = { status(code) { result.status = code; return this; }, json(data) { result.body = data; return this; } };
  await updateJob({ params: { jobId: "job" }, auth: { role: "ENGINEER", userId: "engineer" }, body },
    res, error => { result.error = error; });
  return result;
}

test("completion is consistent, repeatable and preserves notes and photos", async t => {
  const { booking, job } = setup(t);
  assert.equal((await update({ status: "Complete" })).status, 200);
  const completedAt = job.completedAt;
  assert.ok(completedAt instanceof Date);
  assert.equal(booking.status, "Complete");
  assert.equal(job.bookingStatusSynced, true);
  assert.equal((await update({ status: "Complete" })).status, 200);
  assert.equal(job.completedAt, completedAt);
  assert.equal(job.notes.length, 1);
  assert.equal(job.photos.length, 1);
});

test("a failed status projection is recoverable after restart", async t => {
  const db = setup(t);
  db.failNextStatus();
  assert.equal((await update({ status: "Complete" })).status, 503);
  assert.equal(db.job.status, "Complete");
  assert.equal(db.job.bookingStatusSynced, false);
  assert.equal(db.booking.status, "Engineer assigned");
  t.mock.method(Booking, "find", () => ({ cursor: async function* () {} }));
  t.mock.method(Job, "find", () => ({
    populate() { return this; },
    cursor: async function* () { yield db.job; }
  }));
  await recoverPendingBookings();
  assert.equal(db.booking.status, "Complete");
  assert.equal(db.job.bookingStatusSynced, true);
});

test("a concurrent job change is reported without updating the booking", async t => {
  const db = setup(t);
  t.mock.method(Job, "findOneAndUpdate", () => ({
    populate() { return this; },
    then(resolve, reject) { return Promise.resolve(null).then(resolve, reject); }
  }));
  assert.equal((await update({ status: "Complete" })).status, 409);
  assert.equal(db.booking.status, "Engineer assigned");
  assert.equal(db.job.status, "In progress");
});
