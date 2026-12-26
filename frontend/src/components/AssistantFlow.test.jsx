import React, { act } from "react";
import { createRoot } from "react-dom/client";
import AssistantFlow from "./AssistantFlow";
import ConfirmationPage from "../pages/ConfirmationPage";
import { createBooking } from "../services/api";

const mockNavigate = jest.fn();
let mockLocation = {};
let mockParams = {};

jest.mock("react-router-dom", () => ({
  useNavigate: () => mockNavigate,
  useLocation: () => mockLocation,
  useParams: () => mockParams,
  Link: ({ to, children, ...props }) => <a href={to} {...props}>{children}</a>
}), { virtual: true });
jest.mock("../services/api", () => ({ createBooking: jest.fn() }));
jest.mock("../data/assistantFlows", () => ({
  ...jest.requireActual("../data/assistantFlows"),
  getAssistantFlow: () => [{ type: "review", title: "Check the request", help: "Review your details." }]
}));

global.IS_REACT_ACT_ENVIRONMENT = true;
Object.defineProperty(window, "crypto", {
  configurable: true,
  value: { getRandomValues: bytes => bytes.fill(1) }
});
let container;
let root;
const response = { publicId: "TEST-123", booking: { publicId: "TEST-123" } };

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  mockLocation = {};
  mockParams = {};
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function renderFlow() {
  act(() => root.render(<AssistantFlow issueId="water-leak" />));
}

function button(text) {
  return Array.from(container.querySelectorAll("button")).find(item => item.textContent.includes(text));
}

async function click(text) {
  await act(async () => { button(text).click(); });
}

test("only a backend-confirmed response navigates to confirmation", async () => {
  createBooking.mockResolvedValueOnce(response);
  renderFlow();
  await click("Confirm request");
  expect(mockNavigate).toHaveBeenCalledWith("/confirmation/TEST-123", {
    state: { booking: response.booking, confirmed: true }
  });
  expect(localStorage.length).toBe(0);
});

test("validation errors allow correction without showing confirmation", async () => {
  createBooking.mockRejectedValueOnce({ response: { status: 400 } });
  renderFlow();
  await click("Confirm request");
  expect(mockNavigate).not.toHaveBeenCalled();
  expect(container.textContent).toContain("not accepted");
  expect(localStorage.length).toBe(0);
  expect(button("Back").disabled).toBe(false);
});

test.each([
  ["server error", { response: { status: 500 } }],
  ["network failure", { message: "Network Error" }],
  ["timeout", { code: "ECONNABORTED" }]
])("%s stays unconfirmed and retries with the same ID", async (_, error) => {
  createBooking.mockRejectedValueOnce(error).mockResolvedValueOnce(response);
  renderFlow();
  await click("Confirm request");
  const first = createBooking.mock.calls[0][0];
  expect(first.submissionId).toMatch(/^[a-f0-9]{24}$/);
  expect(mockNavigate).not.toHaveBeenCalled();
  expect(container.textContent).toContain("could not confirm");
  expect(container.textContent).toContain("does not confirm receipt");
  expect(button("Back").disabled).toBe(true);
  await click("Retry same request");
  expect(createBooking.mock.calls[1][0]).toEqual(first);
  expect(mockNavigate).toHaveBeenCalledTimes(1);
});

test("rapid clicks produce only one in-flight submission", async () => {
  let resolve;
  createBooking.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  renderFlow();
  const submit = button("Confirm request");
  act(() => { submit.click(); submit.click(); });
  expect(createBooking).toHaveBeenCalledTimes(1);
  expect(button("Sending").disabled).toBe(true);
  await act(async () => resolve(response));
});

test("a restored local draft retries the original submission", async () => {
  createBooking.mockRejectedValueOnce({ code: "ECONNABORTED" }).mockResolvedValueOnce(response);
  renderFlow();
  await click("Confirm request");
  const original = createBooking.mock.calls[0][0];
  act(() => root.unmount());
  root = createRoot(container);
  renderFlow();
  expect(container.textContent).toContain("previous submission could not be confirmed");
  await click("Retry same request");
  expect(createBooking.mock.calls[1][0]).toEqual(original);
  expect(mockNavigate).toHaveBeenCalledTimes(1);
});

test("an incomplete success response stays unconfirmed", async () => {
  createBooking.mockResolvedValueOnce({ publicId: "TEST-123" });
  renderFlow();
  await click("Confirm request");
  expect(mockNavigate).not.toHaveBeenCalled();
  expect(container.textContent).toContain("could not confirm");
});

test("an unconfirmed or locally supplied booking cannot show a receipt", () => {
  mockParams = { publicId: "TEST-123" };
  mockLocation = { state: { booking: response.booking, offline: true } };
  act(() => root.render(<ConfirmationPage />));
  expect(container.textContent).toContain("cannot confirm");
  expect(container.textContent).not.toContain("Request received");
});

test("a matching confirmed booking displays the receipt", () => {
  mockParams = { publicId: "TEST-123" };
  mockLocation = { state: { booking: response.booking, confirmed: true } };
  act(() => root.render(<ConfirmationPage />));
  expect(container.textContent).toContain("Request received");
});
