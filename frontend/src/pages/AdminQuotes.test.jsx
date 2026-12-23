import React, { act } from "react";
import { createRoot } from "react-dom/client";
import AdminPage from "./AdminPage";
import { getAdminDashboard, updateAdminQuoteStatus } from "../services/api";

jest.mock("../services/api", () => ({
  getAdminDashboard: jest.fn(), updateAdminQuoteStatus: jest.fn(), assignEngineer: jest.fn(),
}));
jest.mock("../context/AuthContext", () => ({ useAuth: () => ({ token: "test", logout: jest.fn() }) }));
global.IS_REACT_ACT_ENVIRONMENT = true;

const quote = {
  _id: "quote", publicId: "Q-1", quoteType: "plumbing", status: "New quote request",
  customer: { name: "Test Customer", email: "test@example.com", phone: "07000000000" },
  postcode: "CM7 3DP", address: "1 Test Street", details: { serviceIssueType: "Leak" },
  createdAt: "2025-01-01T12:00:00Z", consent: true,
};
let container;
let root;

beforeEach(async () => {
  jest.resetAllMocks();
  getAdminDashboard.mockResolvedValue({ quotes: [quote] });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root.render(<AdminPage />));
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});
async function chooseAndSave() {
  const select = container.querySelector("select");
  await act(async () => {
    select.value = "Priority quote review";
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await act(async () => container.querySelector(".job-card button").click());
}
const status = () => container.querySelector(".job-card .status-pill").textContent;

test("lists the category and submitted quotation details", async () => {
  expect(container.textContent).toContain("Plumbing quote");
  expect(container.textContent).toContain("Test Customer");
  expect(container.textContent).toContain("test@example.com");
  const details = container.querySelector("details");
  await act(async () => details.querySelector("summary").click());
  expect(details.open).toBe(true);
  expect(details.textContent).toContain("1 Test Street");
  expect(details.textContent).toContain("Leak");
});

test("waits for confirmation and prevents repeated saves", async () => {
  let resolve;
  updateAdminQuoteStatus.mockReturnValue(new Promise(done => { resolve = done; }));
  await chooseAndSave();
  const button = container.querySelector(".job-card button");
  expect(button.disabled).toBe(true);
  expect(button.textContent).toBe("Saving…");
  expect(status()).toBe("New quote request");
  await act(async () => button.click());
  expect(updateAdminQuoteStatus).toHaveBeenCalledTimes(1);
  expect(updateAdminQuoteStatus).toHaveBeenCalledWith("test", "quote", "Priority quote review", "New quote request");
  const updated = { ...quote, status: "Priority quote review" };
  await act(async () => resolve(updated));
  expect(status()).toBe(updated.status);
  getAdminDashboard.mockResolvedValue({ quotes: [updated] });
  await act(async () => root.render(null));
  await act(async () => root.render(<AdminPage />));
  expect(status()).toBe(updated.status);
});

test.each([
  [{ response: { data: { message: "Quotation status changed" } } }, "Quotation status changed"],
  [new Error("Network Error"), "Network Error"],
])("preserves the confirmed status on failure", async (error, message) => {
  updateAdminQuoteStatus.mockRejectedValueOnce(error);
  await chooseAndSave();
  expect(status()).toBe("New quote request");
  expect(container.querySelector('[role="alert"]').textContent).toContain(message);
});
