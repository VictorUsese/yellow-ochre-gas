import { getQuoteCategoryLabel } from "./quoteCategoryLabels";

test.each([
  ["boiler", "Boiler installation quote"],
  ["bathroom", "Bathroom installation quote"],
  ["plumbing", "Plumbing quote"],
  ["commercial_servicing", "Commercial servicing quote"],
  ["repairs_installations", "Repairs & installations quote"],
  ["lpg", "LPG – Domestic & Commercial quote"],
  ["unsupported", "Unknown quotation"],
  [undefined, "Unknown quotation"]
])("labels %s quotation categories", (category, label) => {
  expect(getQuoteCategoryLabel(category)).toBe(label);
});
