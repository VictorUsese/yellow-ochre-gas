import { act } from "react";
import { createRoot } from "react-dom/client";
import EngineerDashboard from "./EngineerDashboard";
import { getMyEngineerJobs } from "../services/api";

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