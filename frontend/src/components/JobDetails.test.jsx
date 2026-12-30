import { act } from "react";
import { createRoot } from "react-dom/client";
import JobDetails from "./JobDetails";

async function renderJob(job) {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement("div");
  const root = createRoot(container);
  await act(async () => root.render(<JobDetails job={job} />));
  return { container, root };
}

test("shows saved notes and only links safe photo addresses", async () => {
  const { container, root } = await renderJob({
    booking: { answers: { description: "No hot water" } },
    notes: [{ body: "Valve replaced", createdBy: "engineer" }],
    photos: [{ url: "https://example.com/a.jpg", caption: "Boiler" }, { url: "javascript:alert(1)", caption: "Bad" }]
  });
  expect(container.textContent).toContain("No hot water");
  expect(container.textContent).toContain("Valve replaced");
  expect(container.querySelectorAll("a")).toHaveLength(1);
  await act(async () => root.unmount());
});

test("handles a job with nothing saved", async () => {
  const { container, root } = await renderJob({});
  expect(container.textContent).toContain("No notes yet.");
  expect(container.textContent).toContain("Not provided");
  await act(async () => root.unmount());
});