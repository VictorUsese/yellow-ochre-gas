const quoteCategoryLabels = new Map([
  ["boiler", "Boiler installation quote"],
  ["bathroom", "Bathroom installation quote"],
  ["plumbing", "Plumbing quote"]
]);

export function getQuoteCategoryLabel(category) {
  return quoteCategoryLabels.get(category) || "Unknown quotation";
}
