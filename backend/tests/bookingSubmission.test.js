const test = require("node:test");
const assert = require("node:assert/strict");
const Booking = require("../models/Booking");
const Customer = require("../models/Customer");
const Job = require("../models/Job");
const { createBooking, reportNewIssue } = require("../controllers/bookingController");
const { recoverPendingBookings } = require("../services/bookingJobLifecycle");

function setup(t) {
  const bookings = new Map();
  const customers = new Map();
  const jobs = new Map();
  let sequence = 0;
  let failJob = false;
  let failStatus = false;
  const document = (record, populated = false) => record && ({
    ...record,
    customer: populated ? customers.get(record.customer) : record.customer,
    populate: async () => document(record, true)
  });

  t.mock.method(Customer, "findOneAndUpdate", async ({ phone }, { $set }) => {
    const id = phone;
    const customer = { _id: id, ...$set };
    customers.set(id, customer);
    return customer;
  });
  t.mock.method(Booking, "findById", (id) => ({
    populate: async () => document(bookings.get(id), true),
    then: (resolve, reject) => Promise.resolve(document(bookings.get(id))).then(resolve, reject)
  }));
  t.mock.method(Booking, "findOne", async ({ _id, customer, source }) => {
    const record = bookings.get(_id);
    return record && record.customer === customer && record.source === source ? document(record) : null;
  });
  t.mock.method(Booking, "create", async (values) => {
    const id = values._id || `legacy-${++sequence}`;
    if (bookings.has(id)) throw Object.assign(new Error("Duplicate"), { code: 11000, keyPattern: { _id: 1 } });
    const record = { ...values, _id: id, publicId: `TEST-${++sequence}` };
    bookings.set(id, record);
    return document(record);
  });
  t.mock.method(Booking, "findOneAndUpdate", async ({ _id, status }, { $set }) => {
    if (failStatus) { failStatus = false; throw new Error("Status write failed"); }
    const record = bookings.get(_id);
    if (!record || record.status !== status) return null;
    Object.assign(record, $set);
    return document(record);
  });
  t.mock.method(Job, "find", ({ booking }) => booking ? ({
    limit: async count => [...jobs.values()].filter(job => job.booking === booking).slice(0, count)
  }) : ({ populate() { return this; }, cursor: async function* () {} }));
  t.mock.method(Job, "findOneAndUpdate", async ({ _id }, { $setOnInsert }) => {
    if (failJob) {
      failJob = false;
      throw new Error("Job write failed");
    }
    if (!jobs.has(_id)) jobs.set(_id, { _id, ...$setOnInsert });
    return jobs.get(_id);
  });
  return { bookings, jobs, failNextJob: () => { failJob = true; }, failNextStatus: () => { failStatus = true; } };
}

const payload = () => ({
  submissionId: "0123456789abcdef01234567",
  customer: { name: "Test Customer", phone: "07000000000" },
  issueType: "water-leak",
  postcode: "CM7 3DP",
  urgency: "Flexible",
  preference: "Call-back",
  answers: { leakingNow: "Yes" },
  mediaNote: ""
});

async function submit(body) {
  const result = {};
  const res = {
    status(code) { result.status = code; return this; },
    json(data) { result.body = data; return this; }
  };
  await createBooking({ body }, res, error => { result.error = error; });
  return result;
}

test("successful submission creates a booking and its job", async (t) => {
  const db = setup(t);
  const result = await submit(payload());
  assert.equal(result.status, 201);
  assert.equal(result.body.booking.status, "Request received");
  assert.equal(db.bookings.size, 1);
  assert.equal(db.jobs.size, 1);
});

test("a failed job write remains pending and retry repairs it", async (t) => {
  const db = setup(t);
  db.failNextJob();
  assert.equal((await submit(payload())).status, 503);
  assert.equal(db.bookings.get(payload().submissionId).status, "Pending job creation");
  assert.equal(db.jobs.size, 0);
  const result = await submit(payload());
  assert.equal(result.status, 201);
  assert.equal(db.bookings.size, 1);
  assert.equal(db.jobs.size, 1);
  assert.equal(result.body.booking.status, "Request received");
});

test("status failure and repeated retries preserve an existing job and its progress", async t => {
  const db = setup(t);
  db.failNextStatus();
  assert.equal((await submit(payload())).status, 503);
  const job = db.jobs.get(payload().submissionId);
  job.status = "Complete";
  job.notes = [{ body: "Existing note" }];
  job.completedAt = new Date("2025-01-01");
  for (let i = 0; i < 3; i++) assert.equal((await submit(payload())).status, 201);
  assert.equal(db.jobs.size, 1);
  assert.equal(db.bookings.get(payload().submissionId).status, "Complete");
  assert.equal(job.notes[0].body, "Existing note");
  assert.equal(job.completedAt.toISOString(), "2025-01-01T00:00:00.000Z");
});

test("startup recovery finishes pending bookings without another submission", async t => {
  const db = setup(t);
  db.failNextJob();
  assert.equal((await submit(payload())).status, 503);
  t.mock.method(Booking, "find", () => ({
    cursor: async function* () { yield db.bookings.get(payload().submissionId); }
  }));
  await recoverPendingBookings();
  assert.equal(db.bookings.get(payload().submissionId).status, "Request received");
  assert.equal(db.jobs.size, 1);
});

test("existing duplicate jobs are left untouched for manual reconciliation", async t => {
  const db = setup(t);
  await submit(payload());
  db.jobs.set("legacy", { _id: "legacy", booking: payload().submissionId, status: "Complete" });
  assert.equal((await submit(payload())).status, 503);
  assert.equal(db.jobs.size, 2);
  assert.equal(db.jobs.get("legacy").status, "Complete");
});

test("recovery reuses a legacy job with a different ID", async t => {
  const db = setup(t);
  db.failNextJob();
  await submit(payload());
  db.jobs.set("legacy-job", {
    _id: "legacy-job", booking: payload().submissionId, status: "In progress", notes: [{ body: "Keep" }]
  });
  const result = await submit(payload());
  assert.equal(result.status, 201);
  assert.equal(result.body.booking.status, "In progress");
  assert.equal(db.jobs.size, 1);
  assert.equal(db.jobs.get("legacy-job").notes[0].body, "Keep");
});

test("a missing progressed job is not reconstructed with invented progress", async t => {
  const db = setup(t);
  await submit(payload());
  db.jobs.clear();
  db.bookings.get(payload().submissionId).status = "Complete";
  assert.equal((await submit(payload())).status, 503);
  assert.equal(db.jobs.size, 0);
  assert.equal(db.bookings.get(payload().submissionId).status, "Complete");
});

test("dashboard issue retries reuse the booking after a partial failure", async t => {
  const db = setup(t);
  t.mock.method(Customer, "findById", async () => ({ _id: "customer", properties: [] }));
  const body = { submissionId: "abcdefabcdefabcdefabcdef", issueType: "New issue", urgency: "Flexible" };
  async function report() {
    const result = {};
    const res = { status(code) { result.status = code; return this; }, json(data) { result.body = data; return this; } };
    await reportNewIssue({ body, auth: { userId: "customer" } }, res, error => { result.error = error; });
    return result;
  }
  db.failNextJob();
  assert.equal((await report()).status, 503);
  assert.equal((await report()).status, 201);
  assert.equal((await report()).status, 201);
  assert.equal(db.bookings.size, 1);
  assert.equal(db.jobs.size, 1);
});

test("concurrent retries reuse one booking and job", async (t) => {
  const db = setup(t);
  const results = await Promise.all([submit(payload()), submit(payload())]);
  assert.deepEqual(results.map(result => result.status), [201, 201]);
  assert.equal(results[0].body.publicId, results[1].body.publicId);
  assert.equal(db.bookings.size, 1);
  assert.equal(db.jobs.size, 1);
});

test("reusing an ID for different details is rejected", async (t) => {
  const db = setup(t);
  await submit(payload());
  const result = await submit({ ...payload(), postcode: "CM1 1AA" });
  assert.equal(result.status, 409);
  assert.equal(db.bookings.size, 1);
});

test("legacy submissions without an ID remain supported", async (t) => {
  const db = setup(t);
  const { submissionId, ...legacy } = payload();
  assert.equal((await submit(legacy)).status, 201);
  assert.equal(db.jobs.size, 1);
});
