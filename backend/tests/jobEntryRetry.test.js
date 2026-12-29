const { test } = require("node:test");
const assert = require("node:assert/strict");
const Job = require("../models/Job");
const { updateJob } = require("../controllers/engineerController");

test("retrying a note with the same ID saves it only once", async t => {
  const stored = { _id: "job", status: "In progress", notes: [], photos: [] };
  const query = { populate() { return this; }, then(resolve) { resolve(stored); } };
  t.mock.method(Job, "findById", () => query);
  t.mock.method(Job, "findOneAndUpdate", (filter, update) => {
    if (update.$push?.notes) stored.notes.push(update.$push.notes);
    return query;
  });

  const send = entryId => updateJob(
    { params: { jobId: "job" }, body: { note: "Valve replaced", entryId }, auth: { role: "ADMIN" } },
    { status() { return this; }, json() { return this; } },
    assert.fail
  );
  await send("abc");
  await send("abc");
  assert.equal(stored.notes.length, 1);

  await send("def");
  assert.equal(stored.notes.length, 2);
});