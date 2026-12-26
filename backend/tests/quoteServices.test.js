const { test } = require("node:test");
const assert = require("node:assert/strict");
const QuoteRequest = require("../models/QuoteRequest");
const { createQuote } = require("../controllers/quoteController");

const details = {
  commercial_servicing: { businessName: "Example Ltd", premisesType: "Office or shop", commercialRequest: "Fault",
    equipmentType: "Heating system", multipleEquipment: "Yes", equipmentCount: "3", workDescription: "Heating is cold", serviceTimeframe: "This week" },
  repairs_installations: { workType: "Repair", equipmentType: "Plumbing", propertyType: "House",
    faultTiming: "Today", stillWorking: "Partly", workDescription: "Leaking tap", serviceTimeframe: "This month" },
  lpg: { gasSafety: "No", premisesUse: "Domestic", lpgWork: "Servicing", existingSystem: "Yes", serviceTimeframe: "Flexible" },
};
const payload = quoteType => ({
  quoteType, customer: { name: "Test Customer", email: "test@example.com", phone: "07000000000" },
  postcode: "CM7 3DP", address: "1 Test Street", consent: true, details: details[quoteType] || {},
});

test("all six categories validate and new service details are enforced", () => {
  for (const type of ["boiler", "bathroom", "plumbing", ...Object.keys(details)]) {
    assert.equal(new QuoteRequest(payload(type)).validateSync(), undefined, type);
  }
  assert.ok(new QuoteRequest({ ...payload("lpg"), quoteType: "unknown" }).validateSync()?.errors.quoteType);
  assert.ok(new QuoteRequest({ ...payload("lpg"), details: { ...details.lpg, gasSafety: "Not sure" } }).validateSync()?.errors.details);
  assert.ok(new QuoteRequest({ ...payload("commercial_servicing"), details: { ...details.commercial_servicing, equipmentCount: "" } }).validateSync()?.errors.details);
  assert.ok(new QuoteRequest({ ...payload("repairs_installations"), details: { ...details.repairs_installations, stillWorking: "" } }).validateSync()?.errors.details);
});

async function submit(body) {
  const result = { status: 200 };
  const res = { status(code) { result.status = code; return this; }, json(data) { result.body = data; return this; } };
  await createQuote({ body }, res, error => { result.error = error; });
  return result;
}

test("submissions retain service details and retries reuse the same record", async t => {
  const records = new Map();
  t.mock.method(QuoteRequest, "findById", async id => records.get(id) || null);
  t.mock.method(QuoteRequest, "create", async values => {
    const quote = new QuoteRequest({ ...values, publicId: "TEST-QUOTE" });
    assert.equal(quote.validateSync(), undefined);
    records.set(values._id, quote);
    return quote;
  });
  for (const [index, type] of Object.keys(details).entries()) {
    const body = { ...payload(type), submissionId: String(index + 1).repeat(24) };
    const first = await submit(body);
    assert.equal(first.status, 201);
    assert.equal(first.body.quote.quoteType, type);
    assert.deepEqual(first.body.quote.details, details[type]);
    assert.equal((await submit(body)).body.quote._id.toString(), body.submissionId);
    assert.equal((await submit({ ...body, address: "Different address" })).status, 409);
  }
  assert.equal(records.size, 3);
  assert.equal((await submit({ ...payload("lpg"), details: { ...details.lpg, gasSafety: "Yes" } })).status, 400);
});
