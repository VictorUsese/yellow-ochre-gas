const { test } = require("node:test");
const assert = require("node:assert/strict");
const QuoteRequest = require("../models/QuoteRequest");
const { updateQuoteStatus } = require("../controllers/quoteController");

const id = "111111111111111111111111";
const initial = () => ({
  _id: id, quoteType: "plumbing", status: "New quote request",
  customer: { name: "Test Customer" }, details: { issue: "Leak" },
});

function setup(t) {
  let record = initial();
  let writes = 0;
  t.mock.method(QuoteRequest, "findById", async key => key === id ? { ...record } : null);
  t.mock.method(QuoteRequest, "findOneAndUpdate", async (filter, { $set }) => {
    if (filter._id !== id || filter.status !== record.status) return null;
    assert.deepEqual(Object.keys($set), ["status"]);
    writes++;
    record = { ...record, ...$set };
    return { ...record };
  });
  return { record: () => record, writes: () => writes };
}

async function update(quoteId, body) {
  const result = { status: 200 };
  const res = {
    status(code) { result.status = code; return this; },
    json(data) { result.body = data; return this; },
  };
  await updateQuoteStatus({ params: { quoteId }, body }, res, error => { result.error = error; });
  return result;
}

test("status updates preserve submitted data and repeated updates do not write", async t => {
  const db = setup(t);
  const body = { status: "Priority quote review", expectedStatus: "New quote request" };
  assert.equal((await update(id, body)).status, 200);
  assert.deepEqual(db.record(), { ...initial(), status: body.status });
  assert.equal((await update(id, { status: body.status })).status, 200);
  assert.equal(db.writes(), 1);
  assert.equal((await update(id, body)).status, 409);
});

test("invalid IDs, missing or unsupported statuses, and missing records are rejected", async t => {
  const db = setup(t);
  assert.equal((await update("invalid", { status: "New quote request" })).status, 400);
  assert.equal((await update(id, {})).status, 400);
  assert.equal((await update(id, { status: "Approved" })).status, 400);
  assert.equal((await update("222222222222222222222222", { status: "New quote request" })).status, 404);
  assert.equal(db.writes(), 0);
});

test("concurrent changes return a conflict", async t => {
  setup(t);
  t.mock.method(QuoteRequest, "findOneAndUpdate", async () => null);
  assert.equal((await update(id, { status: "Priority quote review" })).status, 409);
});
