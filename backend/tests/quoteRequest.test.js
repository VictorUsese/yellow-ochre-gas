const test = require("node:test");
const assert = require("node:assert/strict");
const QuoteRequest = require("../models/QuoteRequest");

function validQuote(quoteType) {
  return {
    quoteType,
    customer: {
      name: "Test Customer",
      email: "customer@example.com",
      phone: "07000000000"
    },
    postcode: "CM7 3DP",
    address: "1 Test Street",
    consent: true
  };
}

for (const quoteType of ["boiler", "bathroom", "plumbing"]) {
  test(`${quoteType} quotation passes schema validation`, () => {
    const error = new QuoteRequest(validQuote(quoteType)).validateSync();
    assert.equal(error, undefined);
  });
}

test("unsupported quotation category is rejected", () => {
  const error = new QuoteRequest(validQuote("unsupported")).validateSync();
  assert.equal(error?.errors.quoteType?.kind, "enum");
});

test("required quotation fields remain required", () => {
  for (const field of ["quoteType", "customer.name", "customer.email", "customer.phone", "postcode", "address", "consent"]) {
    const quote = validQuote("plumbing");
    const parts = field.split(".");
    const parent = parts.length === 2 ? quote[parts[0]] : quote;
    delete parent[parts.at(-1)];
    const error = new QuoteRequest(quote).validateSync();
    assert.equal(error?.errors[field]?.kind, "required", field);
  }
});

test("quotation submission preserves each supported category", async t => {
  const { createQuote } = require("../controllers/quoteController");
  t.mock.method(QuoteRequest, "create", async values => {
    const quote = new QuoteRequest({ ...values, publicId: "TEST-QUOTE" });
    assert.equal(quote.validateSync(), undefined);
    return quote;
  });
  for (const quoteType of ["boiler", "bathroom", "plumbing"]) {
    const result = {};
    const res = {
      status(code) { result.status = code; return this; },
      json(body) { result.body = body; return this; },
    };
    await createQuote({ body: validQuote(quoteType) }, res, error => { result.error = error; });
    assert.equal(result.error, undefined);
    assert.equal(result.status, 201);
    assert.equal(result.body.quote.quoteType, quoteType);
  }
});
