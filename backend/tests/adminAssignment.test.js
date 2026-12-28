const { test } = require("node:test");
const assert = require("node:assert/strict");
const Job = require("../models/Job");
const Booking = require("../models/Booking");
const Engineer = require("../models/Engineer");
const { assignEngineer } = require("../controllers/adminController");

const bookingId = "111111111111111111111111";
const engineerId = "222222222222222222222222";
const otherId = "333333333333333333333333";

function setup(t) {
  const engineers = new Map([
    [engineerId, { _id: engineerId, name: "Engineer", active: true }],
    [otherId, { _id: otherId, name: "Other", active: false }],
  ]);
  const state = { _id: "444444444444444444444444", booking: bookingId, engineer: null, status: "Unassigned" };
  let exists = true;
  let writes = 0;
  const populated = () => ({
    ...state, booking: { _id: state.booking }, engineer: engineers.get(state.engineer) || null,
  });
  const query = value => ({ populate: async () => value() });
  t.mock.method(Job, "findOne", ({ booking }) => query(() => exists && booking === bookingId ? populated() : null));
  t.mock.method(Engineer, "findById", async id => engineers.get(id) || null);
  t.mock.method(Booking, "findOneAndUpdate", async () => ({ _id: bookingId }));
  t.mock.method(Job, "updateOne", async () => ({ matchedCount: 1 }));
  t.mock.method(Job, "findOneAndUpdate", (filter, { $set }) => query(() => {
    if (filter._id !== state._id || filter.engineer !== state.engineer || filter.status !== state.status) return null;
    Object.assign(state, $set);
    writes++;
    return populated();
  }));
  return { state, engineers, writes: () => writes, removeJob: () => { exists = false; } };
}

async function assign(id = bookingId, body = { engineerId }) {
  const result = { status: 200 };
  const res = {
    status(code) { result.status = code; return this; },
    json(body) { result.body = body; return this; },
  };
  await assignEngineer({ params: { jobId: id }, body }, res, error => { result.error = error; });
  return result;
}

test("assignment persists the job and repeats without resetting progress", async t => {
  const db = setup(t);
  const result = await assign();
  assert.equal(result.status, 200);
  assert.equal(result.body.engineer._id, engineerId);
  assert.equal(db.state.status, "Engineer assigned");
  db.state.status = "In progress";
  assert.equal((await assign()).body.status, "In progress");
  assert.equal(db.writes(), 1);
});

test("invalid, missing, unknown and inactive assignments leave the job unchanged", async t => {
  const db = setup(t);
  for (const [id, body, status] of [
    ["bad", { engineerId }, 400],
    [bookingId, {}, 400],
    [bookingId, { engineerId: "bad" }, 400],
    [bookingId, { engineerId: "555555555555555555555555" }, 404],
    [bookingId, { engineerId: otherId }, 409],
    ["666666666666666666666666", { engineerId }, 404],
  ]) assert.equal((await assign(id, body)).status, status);
  assert.equal(db.writes(), 0);
  assert.equal(db.state.engineer, null);
  db.removeJob();
  assert.equal((await assign()).status, 404);
});

test("conflicting changes return 409 without overwriting the job", async t => {
  const db = setup(t);
  t.mock.method(Job, "findOneAndUpdate", () => ({
    populate: async () => { db.state.status = "In progress"; return null; },
  }));
  assert.equal((await assign()).status, 409);
  assert.equal(db.state.engineer, null);
});

test("rejected reassignment preserves the existing engineer and status", async t => {
  const db = setup(t);
  db.state.engineer = engineerId;
  db.state.status = "In progress";
  assert.equal((await assign(bookingId, { engineerId: otherId })).status, 409);
  assert.equal(db.state.engineer, engineerId);
  assert.equal(db.state.status, "In progress");
  assert.equal(db.writes(), 0);
});

test("a booking status failure reports pending confirmation and can be retried", async t => {
  const db = setup(t);
  t.mock.method(Booking, "findOneAndUpdate", async () => { throw new Error("Write failed"); });
  assert.equal((await assign()).status, 503);
  assert.equal(db.state.engineer, engineerId);
  assert.equal(db.state.status, "Engineer assigned");
});

test("reassignment preserves progress and notes", async t => {
  const db = setup(t);
  db.engineers.set("555555555555555555555555", { _id: "555555555555555555555555", active: true });
  db.state.engineer = engineerId;
  db.state.status = "Complete";
  db.state.notes = [{ body: "Existing note" }];
  assert.equal((await assign(bookingId, { engineerId: "555555555555555555555555" })).status, 200);
  assert.equal(db.state.status, "Complete");
  assert.equal(db.state.notes[0].body, "Existing note");
});
