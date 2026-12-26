import React, { act } from "react";
import { createRoot } from "react-dom/client";
import AssistantFlow from "./AssistantFlow";
import { createBooking } from "../services/api";

jest.mock("react-router-dom", () => ({
  useNavigate: () => jest.fn(),
  Link: ({ to, children, ...props }) => <a href={to} {...props}>{children}</a>,
}), { virtual: true });
jest.mock("../services/api", () => ({ createBooking: jest.fn() }));
global.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;
beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  jest.spyOn(window, "scrollTo").mockImplementation(() => {});
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.restoreAllMocks();
});

const render = issueId => act(() => root.render(<AssistantFlow issueId={issueId} />));
const buttons = () => [...container.querySelectorAll("button")];
const button = text => buttons().find(item => item.textContent.trim() === text);
function click(text) {
  const item = button(text);
  expect(item).toBeDefined();
  act(() => item.click());
}
const selected = text => button(text)?.getAttribute("aria-pressed");

const pathways = [
  ["lpg-domestic-commercial", "LPG supplier"],
  ["commercial-servicing", "National Gas Emergency Service"],
  ["repairs-installation", "National Gas Emergency Service"],
  ["no-heating", "National Gas Emergency Service"],
  ["boiler-problem", "National Gas Emergency Service"],
  ["new-installation", "National Gas Emergency Service"],
  ["annual-service", "National Gas Emergency Service"],
];

test.each(pathways)("%s stops for suspected gas danger and allows normal navigation after No", (id, guidance) => {
  render(id);
  for (const answer of ["Yes", "Not sure"]) {
    click(answer);
    expect(selected(answer)).toBe("true");
    expect(container.querySelector('[role="alert"]').textContent).toContain(guidance);
    expect(container.textContent).toContain("cannot continue");
    expect(container.querySelector('a[href="/"]').textContent).toContain("Exit enquiry");
    expect(button("Continue")).toBeUndefined();
    expect(button("Confirm request")).toBeUndefined();
    expect(createBooking).not.toHaveBeenCalled();
  }
  click("No");
  expect(selected("No")).toBe("true");
  expect(container.querySelector('[role="alert"]')).toBeNull();
  expect(container.querySelector('a[href="/"]').textContent).toContain("Back to Quick Issues");
  click("Continue");
  expect(container.querySelector("h1").textContent).not.toContain("smell gas");
  click("Back");
  expect(selected("No")).toBe("true");
  expect(createBooking).not.toHaveBeenCalled();
});

test.each([
  ["water-leak", ["Yes"], "wet electrical equipment"],
  ["blocked-drain", ["Sink"], "waste water"],
])("%s allows acknowledged precautionary progression and Back", (id, prior, guidance) => {
  render(id);
  prior.forEach(click);
  click("Continue");
  click("Not sure");
  expect(container.querySelector('[role="alert"]').textContent).toContain(guidance);
  expect(button("Continue")).toBeUndefined();
  click("I’m somewhere safe — Continue");
  click("Back");
  expect(selected("Not sure")).toBe("true");
  click("Back");
  expect(createBooking).not.toHaveBeenCalled();
});

test("immediate danger stops the emergency pathway", () => {
  render("emergency");
  click("Water leak"); click("Continue");
  click("No"); click("Continue");
  click("Yes");
  expect(container.querySelector('[role="alert"]').textContent).toContain("call 999");
  expect(button("Continue")).toBeUndefined();
  expect(container.querySelector('a[href="/"]').textContent).toContain("Exit enquiry");
  click("Back");
  expect(selected("No")).toBe("true");
  expect(createBooking).not.toHaveBeenCalled();
});

test("changing pathways resets safety state and informational help does not block", () => {
  render("lpg-domestic-commercial");
  click("Yes");
  render("annual-service");
  expect(container.querySelector('[role="alert"]')).toBeNull();
  expect(selected("Yes")).toBe("false");
  click("No"); click("Continue");
  click("Boiler"); click("Continue");
  click("I'm not sure");
  expect(button("Continue")).toBeDefined();
  expect(createBooking).not.toHaveBeenCalled();
});
