import React, { act } from "react";
import { createRoot } from "react-dom/client";
import AdminPage from "./AdminPage";
import { assignEngineer, getAdminDashboard } from "../services/api";

jest.mock("../services/api", () => ({ assignEngineer: jest.fn(), getAdminDashboard: jest.fn() }));
jest.mock("../context/AuthContext", () => ({ useAuth: () => ({ token: "test", logout: jest.fn() }) }));

global.IS_REACT_ACT_ENVIRONMENT = true;
const booking = { _id: "booking", publicId: "TEST-1", urgency: "Emergency", status: "Request received" };
const engineer = { _id: "engineer", name: "Test Engineer", active: true };
const previous = { _id: "job", booking, engineer: null, status: "Unassigned" };
let container;
let root;

beforeEach(async () => {
  jest.resetAllMocks();
  getAdminDashboard.mockResolvedValue({ bookings: [booking], jobs: [previous], engineers: [engineer] });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root.render(<AdminPage />));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const buttons = () => [...container.querySelectorAll("button")].filter(button => /Assign/.test(button.textContent));
const click = async button => act(async () => { button.click(); });

test("waits for confirmation, blocks duplicate requests and displays the returned job", async () => {
  let resolve;
  assignEngineer.mockReturnValue(new Promise(done => { resolve = done; }));
  await click(buttons()[0]);
  expect(buttons().every(button => button.disabled)).toBe(true);
  expect(container.textContent).toContain("Unassigned");
  await click(buttons()[1]);
  expect(assignEngineer).toHaveBeenCalledTimes(1);
  expect(assignEngineer).toHaveBeenCalledWith("test", "booking", "engineer");
  await act(async () => resolve({ ...previous, engineer, status: "Engineer assigned" }));
  expect(container.textContent).toContain("Engineer assigned");
  expect(container.textContent).toContain("Test Engineer");
});

test.each([
  [{ response: { data: { message: "Engineer is inactive" } } }, "Engineer is inactive"],
  [new Error("Network Error"), "Network Error"],
])("keeps the existing job on failure", async (error, message) => {
  assignEngineer.mockRejectedValueOnce(error);
  await click(buttons()[0]);
  expect(container.textContent).toContain("Unassigned");
  expect(container.textContent).not.toContain("Engineer assigned");
  expect(container.querySelector('[role="alert"]').textContent).toContain(message);
  expect(buttons().every(button => !button.disabled)).toBe(true);
});

test("does not accept an incomplete confirmation", async () => {
  assignEngineer.mockResolvedValueOnce({});
  await click(buttons()[0]);
  expect(container.textContent).toContain("Unassigned");
  expect(container.querySelector('[role="alert"]').textContent).toContain("did not confirm");
});

test("loads the confirmed assignment and preserves it on a rejected reassignment", async () => {
  const other = { _id: "other", name: "Other Engineer", active: true };
  getAdminDashboard.mockResolvedValueOnce({
    bookings: [booking], jobs: [{ ...previous, engineer, status: "In progress" }], engineers: [engineer, other],
  });
  await act(async () => root.render(null));
  await act(async () => root.render(<AdminPage />));
  const select = container.querySelector("select");
  expect(select.value).toBe("engineer");
  await act(async () => {
    select.value = "other";
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  assignEngineer.mockRejectedValueOnce({ response: { data: { message: "Engineer is inactive" } } });
  await click(buttons()[0]);
  expect(container.textContent).toContain("In progress");
  expect(container.textContent).toContain("Test Engineer");
  expect(container.querySelector('[role="alert"]').textContent).toContain("inactive");
});
