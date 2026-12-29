import { act } from "react";
import { createRoot } from "react-dom/client";
import EngineerDashboard from "./EngineerDashboard";
import { getMyEngineerJobs, updateEngineerJob } from "../services/api";

jest.mock("../context/AuthContext", () => ({ useAuth: () => ({ token: "test-token" }) }));
jest.mock("../services/api", () => ({
  getMyEngineerJobs: jest.fn(),
  getEngineerReport: jest.fn(),
  updateEngineerJob: jest.fn()
}));

test("shows an error, not an empty list, and recovers on retry", async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  getMyEngineerJobs.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce([]);
  const container = document.createElement("div");
  const root = createRoot(container);

  await act(async () => root.render(<EngineerDashboard />));
  expect(container.textContent).toContain("Could not load assigned jobs.");
  expect(container.textContent).not.toContain("No assigned jobs");

  const retry = [...container.querySelectorAll("button")].find(b => b.textContent === "Retry");
  await act(async () => retry.click());
  expect(container.textContent).toContain("No assigned jobs");

  await act(async () => root.unmount());
});

test("reloads the job after a 409 conflict", async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  getMyEngineerJobs
    .mockResolvedValueOnce([{ _id: "job", status: "Engineer assigned" }])
    .mockResolvedValueOnce([{ _id: "job", status: "Complete" }]);
  updateEngineerJob.mockRejectedValueOnce({ response: { status: 409 } });
  const container = document.createElement("div");
  const root = createRoot(container);

  await act(async () => root.render(<EngineerDashboard />));
  const start = [...container.querySelectorAll("button")].find(b => b.textContent === "Start job");
  await act(async () => start.click());

  expect(container.textContent).toContain("Your change was not saved");
  expect(container.querySelector(".status-pill").textContent).toBe("Complete");

  await act(async () => root.unmount());
});

test("reuses the same ID when a failed note is retried", async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  let next = 0;
  Object.defineProperty(window, "crypto", {   // the test browser has no crypto
    configurable: true,
    value: { getRandomValues: bytes => bytes.fill(++next) }
  });
  const job = { _id: "job", status: "In progress" };
  getMyEngineerJobs.mockResolvedValueOnce([job]);
  updateEngineerJob.mockReset();
  updateEngineerJob.mockRejectedValueOnce(new Error("lost reply")).mockResolvedValue(job);
  const prompt = jest.spyOn(window, "prompt").mockReturnValue("Valve replaced");
  const container = document.createElement("div");
  const root = createRoot(container);

  await act(async () => root.render(<EngineerDashboard />));
  const notes = [...container.querySelectorAll("button")].find(b => b.textContent.includes("Notes"));
  await act(async () => notes.click());   // fails
  await act(async () => notes.click());   // retry
  await act(async () => notes.click());   // a new note

  const ids = updateEngineerJob.mock.calls.map(call => call[2].entryId);
  expect(ids[0]).toBeTruthy();
  expect(ids[1]).toBe(ids[0]);
  expect(ids[2]).not.toBe(ids[0]);

  prompt.mockRestore();
  await act(async () => root.unmount());
});