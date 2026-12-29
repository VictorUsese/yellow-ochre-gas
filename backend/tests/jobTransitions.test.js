const { test } = require("node:test");
const assert = require("node:assert/strict");
const Job = require("../models/Job");
const { updateJob } = require("../controllers/engineerController");

test("skipping or reversing a step is rejected without writing", async t => {
  let current;
  const query = { populate() { return this; }, then(resolve) { resolve(current); } };
  t.mock.method(Job, "findById", () => query);
  const write = t.mock.method(Job, "findOneAndUpdate", () => query);

  for (const [from, to] of [["Engineer assigned", "Complete"], ["Complete", "In progress"], ["In progress", "Banana"]]) {
    current = { _id: "job", status: from };
    const res = { status(code) { this.code = code; return this; }, json() { return this; } };
    await updateJob({ params: { jobId: "job" }, body: { status: to }, auth: { role: "ADMIN" } }, res, assert.fail);
    assert.equal(res.code, 409, `${from} -> ${to}`);
  }
  assert.equal(write.mock.callCount(), 0);
});