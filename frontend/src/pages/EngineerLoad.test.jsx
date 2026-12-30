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

test("keeps the note after a failure and reuses its ID", async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  let next = 0;
  Object.defineProperty(window, "crypto", {
    configurable: true,
    value: { getRandomValues: bytes => bytes.fill(++next) }
  });
  const job = { _id: "job", status: "In progress" };
  getMyEngineerJobs.mockResolvedValueOnce([job]);
  updateEngineerJob.mockReset();
  updateEngineerJob.mockRejectedValueOnce(new Error("lost reply")).mockResolvedValue(job);
  const container = document.createElement("div");
  document.body.appendChild(container); // forms only submit when on the page
  const root = createRoot(container);
  const click = async (label) => {
    const button = [...container.querySelectorAll("button")].find(b => b.textContent.trim() === label);
    await act(async () => button.click());
  };
  const type = async (text) => {
    const box = container.querySelector("textarea");
    const setValue = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value").set;
    await act(async () => {
      setValue.call(box, text);
      box.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };

  await act(async () => root.render(<EngineerDashboard />));
  await click("Notes");
  await type("Valve replaced");
  await click("Save note");
  expect(container.querySelector("textarea").value).toBe("Valve replaced");
  expect(container.textContent).toContain("Not saved");

  await click("Save note");
  expect(container.querySelector("textarea")).toBeNull();

  const [first, retry] = updateEngineerJob.mock.calls.map(call => call[2].entryId);
  expect(first).toBeTruthy();
  expect(retry).toBe(first);

  await act(async () => root.unmount());
  container.remove();
});

test("rejects a bad photo link and saves a valid one", async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  Object.defineProperty(window, "crypto", {
    configurable: true,
    value: { getRandomValues: bytes => bytes.fill(7) }
  });
  const job = { _id: "job", status: "In progress" };
  getMyEngineerJobs.mockResolvedValueOnce([job]);
  updateEngineerJob.mockReset();
  updateEngineerJob.mockResolvedValue(job);
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  const click = async (label) => {
    const button = [...container.querySelectorAll("button")].find(b => b.textContent.trim() === label);
    await act(async () => button.click());
  };
  const typeLink = async (text) => {
    const box = container.querySelector('input[name="url"]');
    const setValue = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
    await act(async () => {
      setValue.call(box, text);
      box.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };

  await act(async () => root.render(<EngineerDashboard />));
  await click("Photos");
  await typeLink("not a link");
  await click("Save photo link");
  expect(updateEngineerJob).not.toHaveBeenCalled();
  expect(container.textContent).toContain("starts with https://");

  await typeLink("https://example.com/boiler.jpg");
  await click("Save photo link");
  expect(updateEngineerJob.mock.calls[0][2].photoUrl).toBe("https://example.com/boiler.jpg");
  expect(container.querySelector('input[name="url"]')).toBeNull();

  await act(async () => root.unmount());
  container.remove();
});