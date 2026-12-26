import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { Simulate } from "react-dom/test-utils";
import IssuePicker from "./IssuePicker";
import AssistantFlow from "./AssistantFlow";
import { getAssistantFlow } from "../data/assistantFlows";
import { createBooking } from "../services/api";

jest.mock("react-router-dom", () => ({
  useNavigate: () => jest.fn(),
  Link: ({ to, children, ...props }) => <a href={to} {...props}>{children}</a>,
}), { virtual: true });
jest.mock("../services/api", () => ({ createBooking: jest.fn() }));
global.IS_REACT_ACT_ENVIRONMENT = true;
Object.defineProperty(window, "crypto", {
  configurable: true,
  value: { getRandomValues: bytes => bytes.fill(1) },
});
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
const render = element => act(() => root.render(element));
const click = text => act(() => {
  const button = [...container.querySelectorAll("button")].find(item => item.textContent.trim() === text);
  if (!button) throw new Error(`Button not found: ${text}`);
  button.click();
});
function input(selector, value) {
  act(() => {
    const element = container.querySelector(selector);
    Simulate.change(element, { target: { value } });
  });
}

test("all ten quick issues link to distinct, supported enquiry flows", () => {
  render(<IssuePicker />);
  const expected = [
    ["Plumbing Leaks & Repairs", "water-leak", "leakingNow"],
    ["Central Heating Faults", "no-heating", "gasSmell"],
    ["Boiler Breakdowns & Repairs", "boiler-problem", "gasSmell"],
    ["Drainage & Blockages", "blocked-drain", "blockedWhere"],
    ["Radiator Faults & Repairs", "radiator-problem", "radiatorIssue"],
    ["Plumbing & Heating Installations", "new-installation", "gasSmell"],
    ["Annual Boiler Servicing", "annual-service", "gasSmell"],
    ["Commercial Servicing", "commercial-servicing", "businessType"],
    ["Repairs & Installation", "repairs-installation", "workType"],
    ["LPG – Domestic & Commercial", "lpg-domestic-commercial", "gasSmell"],
  ];
  const links = [...container.querySelectorAll("a")];
  expect(links).toHaveLength(expected.length);
  expected.forEach(([label, id, key], index) => {
    expect(links[index].textContent).toContain(label);
    expect(links[index].getAttribute("href")).toBe(`/assistant/${id}`);
    expect(getAssistantFlow(id).some(step => step.key === key)).toBe(true);
    expect(getAssistantFlow(id).at(-1).type).toBe("review");
  });
  expect(getAssistantFlow("commercial-servicing")[1].key).toBe("businessType");
  expect(getAssistantFlow("repairs-installation")[1].key).toBe("workType");
  expect(getAssistantFlow("lpg-domestic-commercial")[1].key).toBe("lpgPremises");
});

test("validates choices, supports back and removes hidden conditional answers", () => {
  render(<AssistantFlow issueId="boiler-problem" />);
  click("Continue");
  expect(container.querySelector('[role="alert"]').textContent).toContain("choose an answer");
  click("No"); click("Continue");
  expect(container.textContent).toContain("What problem are you having");
  click("It is showing an error message"); click("Continue");
  expect(container.textContent).toContain("What error message can you see");
  input("input", "F22");
  click("Back");
  click("No hot water"); click("Continue");
  expect(container.textContent).toContain("What is the postcode");
  expect(container.querySelector('[role="progressbar"]').getAttribute("aria-valuenow")).toBeTruthy();
  click("Continue");
  expect(container.querySelector('[role="alert"]').textContent).toContain("add this detail");
});

test("LPG concerns show emergency guidance and stop progression", () => {
  render(<AssistantFlow issueId="lpg-domestic-commercial" />);
  click("Not sure");
  expect(container.querySelector('[role="alert"]').textContent).toContain("LPG supplier");
  expect([...container.querySelectorAll("button")].some(button => button.textContent.includes("Continue"))).toBe(false);
  click("No"); click("Continue");
  expect(container.textContent).toContain("Where is the LPG equipment");
});

test("keeps a customer's description in the confirmed booking payload", async () => {
  createBooking.mockResolvedValue({ publicId: "TEST", booking: { publicId: "TEST" } });
  render(<AssistantFlow issueId="water-leak" />);
  click("Yes"); click("Continue");
  click("No"); click("Continue");
  click("No"); click("Continue");
  input("input", "CM7 3DP"); click("Continue");
  click("Flexible"); click("Continue");
  input("textarea", "Water under the sink"); click("Continue");
  input('input[autocomplete="name"]', "Test Customer");
  input('input[autocomplete="tel"]', "07000000000");
  click("Continue");
  await act(async () => {
    [...container.querySelectorAll("button")].find(button => button.textContent.includes("Confirm request")).click();
  });
  expect(createBooking).toHaveBeenCalledWith(expect.objectContaining({
    issueType: "water-leak", mediaNote: "Water under the sink",
    answers: expect.objectContaining({ mediaNote: "Water under the sink", postcode: "CM7 3DP" }),
  }));
});
