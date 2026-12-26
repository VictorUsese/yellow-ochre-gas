const quoteCategoryLabels = new Map([
  ["boiler", "Boiler installation quote"],
  ["bathroom", "Bathroom installation quote"],
  ["plumbing", "Plumbing quote"],
  ["commercial_servicing", "Commercial servicing quote"],
  ["repairs_installations", "Repairs & installations quote"],
  ["lpg", "LPG – Domestic & Commercial quote"]
]);

export function getQuoteCategoryLabel(category) {
  return quoteCategoryLabels.get(category) || "Unknown quotation";
}
