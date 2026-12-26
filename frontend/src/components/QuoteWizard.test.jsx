import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { Simulate } from "react-dom/test-utils";
import QuoteWizard from "./QuoteWizard";
import HomePage from "../pages/HomePage";
import { createQuote } from "../services/api";

let mockSearch = "";
const mockNavigate = jest.fn();
jest.mock("zod", () => jest.requireActual("../../node_modules/zod/index.cjs"));
jest.mock("zod/v4/core", () => jest.requireActual("../../node_modules/zod/v4/core/index.cjs"));
jest.mock("react-router-dom", () => ({
  useLocation: () => ({ search: mockSearch }),
  useNavigate: () => mockNavigate,
  Link: ({ to, children, ...props }) => <a href={to} {...props}>{children}</a>,
}), { virtual: true });
jest.mock("framer-motion", () => ({
  AnimatePresence: ({ children }) => children,
  motion: {
    div: ({ children }) => <div>{children}</div>,
    button: ({ children, whileHover, whileTap, ...props }) => <button {...props}>{children}</button>,
  },
}));
jest.mock("../services/api", () => ({ createQuote: jest.fn() }));
global.IS_REACT_ACT_ENVIRONMENT = true;
Object.defineProperty(window, "crypto", { configurable: true, value: { getRandomValues: bytes => bytes.fill(2) } });
let container;
let root;

beforeEach(() => {
  jest.resetAllMocks();
  localStorage.clear();
  mockSearch = "";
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
async function open(type) {
  mockSearch = `?type=${type}`;
  await act(async () => root.render(<QuoteWizard />));
}
function set(name, value) {
  const element = container.querySelector(`[name="${name}"]`);
  expect(element).toBeTruthy();
  act(() => {
    if (element.type === "checkbox") element.checked = value;
    else element.value = value;
    Simulate.change(element);
  });
}
async function button(text) {
  const item = [...container.querySelectorAll("button")].find(node => node.textContent.trim() === text);
  expect(item).toBeTruthy();
  await act(async () => item.click());
}
async function personal() {
  for (const [name, value] of Object.entries({
    fullName: "Test Customer", email: "test@example.com", phone: "07000000000",
    postcode: "CM7 3DP", address: "1 Test Street",
  })) set(name, value);
}
async function submit() {
  set("gdprConsent", true);
  await act(async () => { Simulate.submit(container.querySelector("form")); });
}

test("service cards link to distinct quotation routes with local illustrations", async () => {
  await act(async () => root.render(<HomePage />));
  for (const type of ["commercial_servicing", "repairs_installations", "lpg"]) {
    const link = container.querySelector(`a[href="/quote?type=${type}"]`);
    expect(link).toBeTruthy();
    expect(link.querySelector("img").getAttribute("alt")).toBeTruthy();
    expect(link.textContent).toContain("Request a quote");
  }
});

test("commercial servicing collects conditional equipment and fault details", async () => {
  await open("commercial_servicing");
  await button("Next"); // Required contact details block progression.
  expect(container.textContent).toContain("Add your full name");
  await personal(); set("businessName", "Example Ltd"); await button("Next");
  set("premisesType", "Office or shop"); set("commercialRequest", "Fault");
  set("equipmentType", "Heating system"); set("multipleEquipment", "Yes"); await button("Next");
  set("equipmentCount", "3"); await button("Next");
  set("workDescription", "Heating is cold"); await button("Next");
  set("serviceTimeframe", "This week"); await button("Next");
  expect(container.textContent).toContain("Heating is cold");
  expect(container.textContent).toContain("Example Ltd");
  createQuote.mockRejectedValueOnce({ response: { status: 400, data: { message: "Check the premises details" } } })
    .mockResolvedValueOnce({ publicId: "Q-1", quote: { publicId: "Q-1" } });
  await submit();
  expect(container.textContent).toContain("Check the premises details");
  expect(container.textContent).not.toContain("Q-1 received");
  await submit();
  expect(createQuote).toHaveBeenCalledWith(expect.objectContaining({
    quoteType: "commercial_servicing", details: expect.objectContaining({ equipmentCount: "3", workDescription: "Heating is cold" }),
  }));
  expect(container.textContent).toContain("Q-1 received");
});

test("repair and installation branches preserve answers on Back and omit irrelevant fields", async () => {
  await open("repairs_installations"); await personal(); await button("Next");
  set("workType", "Repair"); set("equipmentType", "Plumbing"); set("propertyType", "House"); await button("Next");
  set("faultTiming", "Today"); set("stillWorking", "Partly"); set("workDescription", "Leaking tap");
  await button("Previous"); await button("Next");
  expect(container.querySelector('[name="workDescription"]').value).toBe("Leaking tap");
  await button("Previous");
  set("workType", "Upgrade"); await button("Next");
  expect(container.querySelector('[name="faultTiming"]')).toBeNull();
  set("existingSystem", "Yes"); set("additionalWork", "New fittings"); await button("Next");
  set("serviceTimeframe", "Flexible"); await button("Next");
  expect(container.textContent).not.toContain("When did the problem start?");
  createQuote.mockResolvedValue({ publicId: "Q-2", quote: { publicId: "Q-2" } });
  await submit();
  const payload = createQuote.mock.calls[0][0];
  expect(payload.details.workType).toBe("Upgrade");
  expect(payload.details.faultTiming).toBeUndefined();
});

test("LPG screening stops danger and uncertain answers; timeout retries the same request", async () => {
  await open("lpg");
  set("gasSafety", "Yes");
  expect(container.querySelector('[role="alert"]').textContent).toContain("LPG supplier");
  expect(container.querySelector('a[href="/#services"]')).toBeTruthy();
  set("gasSafety", "Not sure");
  expect(container.querySelector('[name="fullName"]')).toBeNull();
  expect(createQuote).not.toHaveBeenCalled();
  set("gasSafety", "No"); await button("Next");
  await personal(); await button("Next");
  set("premisesUse", "Domestic"); set("lpgWork", "Servicing"); set("existingSystem", "Yes");
  await button("Next"); set("serviceTimeframe", "Flexible"); await button("Next");
  let resolve;
  createQuote.mockRejectedValueOnce(new Error("Timeout"))
    .mockReturnValueOnce(new Promise(done => { resolve = done; }));
  await submit();
  expect(container.textContent).toContain("could not confirm receipt");
  const original = createQuote.mock.calls[0][0];
  act(() => root.unmount());
  root = createRoot(container);
  await act(async () => root.render(<QuoteWizard />));
  await act(async () => {
    const form = container.querySelector("form");
    Simulate.submit(form);
    Simulate.submit(form);
  });
  expect(createQuote).toHaveBeenCalledTimes(2);
  expect(createQuote.mock.calls[1][0]).toEqual(original);
  await act(async () => resolve({ publicId: "Q-3", quote: { publicId: "Q-3" } }));
  expect(container.textContent).toContain("Q-3 received");
});

test.each(["boiler", "bathroom", "plumbing"])("existing %s route submits", async type => {
  await open(type);
  expect(container.textContent).toContain("Personal details");
  await personal();
  await button("Next");
  for (let count = 0; count < 10 && !container.textContent.includes("Submit quote"); count++) {
    const fields = [...container.querySelectorAll(".quote-step-content [name]")];
    for (const field of fields) {
      if (field.type === "checkbox") {
        if (!field.checked) {
          act(() => { field.checked = true; Simulate.change(field); });
          break;
        }
      } else if (field.tagName === "SELECT") set(field.name, field.options[1].value);
      else set(field.name, "Test details");
    }
    await button("Next");
  }
  expect(container.textContent).toContain("Review and submit");
  createQuote.mockResolvedValue({ publicId: "Q-OLD", quote: { publicId: "Q-OLD" } });
  await submit();
  expect(createQuote).toHaveBeenCalledWith(expect.objectContaining({ quoteType: type }));
});
