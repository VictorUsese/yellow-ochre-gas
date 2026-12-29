import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { Simulate } from "react-dom/test-utils";
import EngineerDashboard from "./EngineerDashboard";
import CustomerDashboard from "./CustomerDashboard";
import { getMyEngineerJobs, updateEngineerJob, getMyCustomerBookings, rebookCustomerService, reportCustomerIssue, getCustomerReceipt } from "../services/api";

jest.mock("../context/AuthContext", () => ({ useAuth: () => ({ token: "test" }) }));
jest.mock("../services/api", () => ({
  getMyEngineerJobs: jest.fn(), updateEngineerJob: jest.fn(), getEngineerReport: jest.fn(),
  getMyCustomerBookings: jest.fn(), rebookCustomerService: jest.fn(), reportCustomerIssue: jest.fn(), getCustomerReceipt: jest.fn()
}));
jest.mock("react-router-dom", () => ({ Link: ({ to, children }) => <a href={to}>{children}</a> }), { virtual: true });
global.IS_REACT_ACT_ENVIRONMENT = true;
let container;
let root;
const cryptoDescriptor = Object.getOwnPropertyDescriptor(window, "crypto");
beforeAll(() => {
  Object.defineProperty(window, "crypto", {
    configurable: true,
    value: { getRandomValues: bytes => bytes.fill(7) }
  });
});
afterAll(() => {
  if (cryptoDescriptor) Object.defineProperty(window, "crypto", cryptoDescriptor);
  else delete window.crypto;
});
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

const booking = {
  _id: "booking", publicId: "B-1", issueType: "water-leak", postcode: "CM7 3DP",
  createdAt: "2026-01-15T12:00:00Z", urgency: "Today", status: "In progress",
  job: { engineer: { name: "Alex" }, internalNotes: "Private job note" },
  answers: { leakingNow: "Yes", description: "Pipe dripping", adminNote: "Private admin note" },
  mediaNote: "Kitchen tap"
};

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

async function renderCustomer() {
  await act(async () => root.render(<CustomerDashboard />));
}

function change(name, value) {
  const input = container.querySelector(`[name="${name}"]`);
  expect(input).toBeTruthy();
  act(() => { input.value = value; Simulate.change(input); });
}

async function submitIssue() {
  await act(async () => Simulate.submit(container.querySelector("form")));
}

test("booking history shows loading, confirmed details and only customer answers", async () => {
  const request = deferred();
  getMyCustomerBookings.mockReturnValue(request.promise);
  await renderCustomer();
  expect(container.textContent).toContain("Loading your bookings");
  await act(async () => request.resolve([booking]));
  for (const value of ["B-1", "Plumbing Leaks & Repairs", "15/01/2026", "CM7 3DP", "In progress", "Alex"]) {
    expect(container.textContent).toContain(value);
  }
  const details = container.querySelector("details");
  act(() => { details.open = true; });
  for (const value of ["Pipe dripping", "Kitchen tap", "Today", "Is water leaking right now?", "Yes"]) {
    expect(details.textContent).toContain(value);
  }
  expect(container.textContent).not.toContain("Private");
});

test("empty history and failed retrieval are distinct, with retry", async () => {
  getMyCustomerBookings.mockRejectedValueOnce(new Error("Unavailable")).mockResolvedValueOnce([]);
  await renderCustomer();
  expect(container.querySelector('[role="alert"]').textContent).toContain("Could not load");
  expect(container.textContent).not.toContain("No bookings found");
  await click("Retry loading");
  expect(container.textContent).toContain("No bookings found");
});

test("rebooking retries with the same ID and adds only confirmed results", async () => {
  getMyCustomerBookings.mockResolvedValue([booking]);
  const request = deferred();
  rebookCustomerService.mockReturnValueOnce(request.promise)
    .mockResolvedValueOnce({ ...booking, _id: "new", publicId: "B-2", status: "Request received", job: null });
  await renderCustomer();
  await click("Rebook");
  await click("Rebook");
  expect(rebookCustomerService).toHaveBeenCalledTimes(1);
  expect(container.querySelectorAll(".job-card")).toHaveLength(1);
  await act(async () => request.reject(new Error("Unavailable")));
  expect(container.textContent).toContain("could not be confirmed");
  await click("Rebook");
  expect(rebookCustomerService.mock.calls[1]).toEqual(rebookCustomerService.mock.calls[0]);
  expect(rebookCustomerService.mock.calls[0][2].submissionId).toMatch(/^[a-f0-9]{24}$/);
  expect(container.querySelectorAll(".job-card")).toHaveLength(2);
  expect(container.textContent).toContain("Rebook request received");
});

test("issue form validates and submits details without duplicate requests", async () => {
  getMyCustomerBookings.mockResolvedValue([booking]);
  const request = deferred();
  reportCustomerIssue.mockReturnValue(request.promise);
  await renderCustomer();
  await click("Report a new problem");
  await submitIssue();
  expect(container.querySelector('[role="alert"]').textContent).toContain("Choose a problem type");
  expect(reportCustomerIssue).not.toHaveBeenCalled();
  change("issueType", "water-leak");
  change("urgency", "Today");
  change("description", "  Leaking pipe  ");
  change("notes", "  Near sink  ");
  await submitIssue();
  await submitIssue();
  expect(reportCustomerIssue).toHaveBeenCalledTimes(1);
  expect(reportCustomerIssue.mock.calls[0][1]).toEqual({
    issueType: "water-leak", urgency: "Today", answers: { description: "Leaking pipe" },
    mediaNote: "Near sink", submissionId: expect.stringMatching(/^[a-f0-9]{24}$/)
  });
  expect(container.querySelectorAll(".job-card")).toHaveLength(1);
  await act(async () => request.resolve({ ...booking, _id: "new", publicId: "B-2" }));
  expect(container.querySelectorAll(".job-card")).toHaveLength(2);
  expect(container.textContent).toContain("Issue request received");
});

test("uncertain issue submission retries the original payload", async () => {
  getMyCustomerBookings.mockResolvedValue([booking]);
  reportCustomerIssue.mockRejectedValueOnce(new Error("Timeout"))
    .mockResolvedValueOnce({ ...booking, _id: "new", publicId: "B-2" });
  await renderCustomer();
  await click("Report a new problem");
  change("issueType", "water-leak");
  change("description", "Leak");
  await submitIssue();
  expect(container.textContent).toContain("could not be confirmed");
  expect(container.querySelector("fieldset").disabled).toBe(true);
  await submitIssue();
  expect(reportCustomerIssue.mock.calls[1]).toEqual(reportCustomerIssue.mock.calls[0]);
});

test("a late history response preserves a newly confirmed issue", async () => {
  const history = deferred();
  getMyCustomerBookings.mockReturnValue(history.promise);
  reportCustomerIssue.mockResolvedValue({ ...booking, _id: "new", publicId: "B-2" });
  await renderCustomer();
  await click("Report a new problem");
  change("issueType", "water-leak");
  change("description", "Leak");
  await submitIssue();
  await act(async () => history.resolve([booking]));
  expect(container.querySelectorAll(".job-card")).toHaveLength(2);
  expect(container.textContent).toContain("B-1");
  expect(container.textContent).toContain("B-2");
});

test("a rejected issue can be edited and submitted with a new attempt", async () => {
  getMyCustomerBookings.mockResolvedValue([]);
  reportCustomerIssue.mockRejectedValueOnce({ response: { status: 400 } })
    .mockResolvedValueOnce(booking);
  await renderCustomer();
  await click("Report a new problem");
  change("issueType", "water-leak");
  change("description", "Leak");
  await submitIssue();
  expect(container.querySelector("fieldset").disabled).toBe(false);
  expect(container.querySelector('[role="alert"]').textContent).toContain("not accepted");
  change("description", "Kitchen leak");
  await submitIssue();
  expect(reportCustomerIssue.mock.calls[1][1].answers.description).toBe("Kitchen leak");
});

test("service record is printable and failures preserve history", async () => {
  getMyCustomerBookings.mockResolvedValue([booking]);
  getCustomerReceipt.mockRejectedValueOnce(new Error("Unavailable")).mockResolvedValueOnce({
    receiptId: "R-1", bookingId: "B-1", customer: "Customer", issueType: "water-leak",
    postcode: "CM7 3DP", status: "In progress", amount: "To be confirmed"
  });
  const print = jest.spyOn(window, "print").mockImplementation(() => {});
  try {
    await renderCustomer();
    await click("Service record");
    expect(container.textContent).toContain("not available yet");
    expect(container.querySelectorAll(".job-card")).toHaveLength(1);
    await click("Service record");
    expect(container.querySelector(".service-record").textContent).toContain("not proof of payment");
    expect(container.querySelector(".service-record").textContent).toContain("Unconfirmed");
    expect(document.querySelector(".service-record-print").textContent).toContain("R-1");
    await click("Print or save as PDF");
    expect(print).toHaveBeenCalledTimes(1);
    await click("Close record");
    expect(document.querySelector(".service-record-print")).toBeNull();
  } finally {
    print.mockRestore();
  }
});
