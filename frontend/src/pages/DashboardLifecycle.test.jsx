import React, { act } from "react";
import { createRoot } from "react-dom/client";
import EngineerDashboard from "./EngineerDashboard";
import CustomerDashboard from "./CustomerDashboard";
import { getMyEngineerJobs, updateEngineerJob, getMyCustomerBookings, rebookCustomerService } from "../services/api";

jest.mock("../context/AuthContext", () => ({ useAuth: () => ({ token: "test" }) }));
jest.mock("../services/api", () => ({
  getMyEngineerJobs: jest.fn(), updateEngineerJob: jest.fn(), getEngineerReport: jest.fn(),
  getMyCustomerBookings: jest.fn(), rebookCustomerService: jest.fn(), reportCustomerIssue: jest.fn(), getCustomerReceipt: jest.fn()
}));
jest.mock("react-router-dom", () => ({ Link: ({ to, children }) => <a href={to}>{children}</a> }), { virtual: true });
global.IS_REACT_ACT_ENVIRONMENT = true;
let container;
let root;
beforeEach(() => {
  jest.resetAllMocks();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => { act(() => root.unmount()); container.remove(); });
async function click(text) {
  const button = [...container.querySelectorAll("button")].find(item => item.textContent.includes(text));
  expect(button).toBeTruthy();
  await act(async () => button.click());
}

test("completion waits for confirmation and handles a failed update", async () => {
  getMyEngineerJobs.mockResolvedValue([{ _id: "job", status: "In progress", booking: { publicId: "B-1" } }]);
  let reject;
  updateEngineerJob.mockReturnValue(new Promise((_, fail) => { reject = fail; }));
  await act(async () => root.render(<EngineerDashboard />));
  await click("Complete");
  expect([...container.querySelectorAll("button")].find(item => item.textContent.includes("Complete")).disabled).toBe(true);
  await click("Complete");
  expect(updateEngineerJob).toHaveBeenCalledTimes(1);
  await act(async () => reject(new Error("Unavailable")));
  expect(container.textContent).toContain("In progress");
  expect(container.textContent).toContain("could not be confirmed");
  updateEngineerJob.mockResolvedValue({ _id: "job", status: "Complete", booking: { publicId: "B-1" } });
  await click("Complete");
  expect(container.querySelector(".status-pill").textContent).toBe("Complete");
});

test("unconfirmed rebooking does not add a successful booking", async () => {
  getMyCustomerBookings.mockResolvedValue([{ _id: "booking", publicId: "B-1", status: "Request received" }]);
  rebookCustomerService.mockRejectedValue(new Error("Unavailable"));
  await act(async () => root.render(<CustomerDashboard />));
  await click("Rebook");
  expect(container.textContent).toContain("could not be confirmed");
  expect(container.querySelectorAll(".job-card")).toHaveLength(1);
});
