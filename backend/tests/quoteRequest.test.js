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
