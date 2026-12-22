import { getQuoteCategoryLabel } from "./quoteCategoryLabels";

test.each([
  ["boiler", "Boiler installation quote"],
  ["bathroom", "Bathroom installation quote"],
  ["plumbing", "Plumbing quote"],
  ["unsupported", "Unknown quotation"],
  [undefined, "Unknown quotation"]
])("labels %s quotation categories", (category, label) => {
  expect(getQuoteCategoryLabel(category)).toBe(label);
});
