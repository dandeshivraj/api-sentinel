// @vitest-environment jsdom
import { it, expect, afterEach, vi } from "vitest";
import {
  render,
  screen,
  cleanup,
  fireEvent,
  waitFor,
} from "@testing-library/react";
import { Auth, EndpointForm } from "../src/forms";
import { api, Wait, Results } from "../src/ui";
import { Metrics, Trend } from "../src/charts";
import { IncidentDetail } from "../src/incidents";
import { Services } from "../src/endpoints";
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
it("submits registration credentials", async () => {
  const password = crypto.randomUUID();
  const post = vi
    .spyOn(api, "post")
    .mockResolvedValue({ data: { email: "a@test.com" } });
  render(<Auth signed={vi.fn()} />);
  fireEvent.click(screen.getByText("Create an account"));
  fireEvent.change(screen.getByLabelText("Email"), {
    target: { value: "a@test.com" },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: password },
  });
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
  await waitFor(() =>
    expect(post).toHaveBeenCalledWith("/auth/register", {
      email: "a@test.com",
      password,
    }),
  );
});
it("validates and submits endpoint settings", async () => {
  const post = vi.spyOn(api, "post").mockResolvedValue({});
  render(<EndpointForm done={vi.fn()} />);
  fireEvent.click(screen.getByText("Save endpoint"));
  await screen.findByText("Enter a name.");
  expect(screen.getByLabelText(/^Name/).getAttribute("aria-invalid")).toBe(
    "true",
  );
  expect(post).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText(/^Name/), {
    target: { value: "Orders" },
  });
  fireEvent.change(screen.getByLabelText(/^Endpoint URL/), {
    target: { value: "https://example.org" },
  });
  fireEvent.click(screen.getByText("Save endpoint"));
  await waitFor(() =>
    expect(post).toHaveBeenCalledWith(
      "/endpoints",
      expect.objectContaining({ expected: [200], interval: 60 }),
    ),
  );
});
it("renders measured dashboard values and missing samples", () => {
  const { rerender } = render(
    <Metrics
      data={{ items: [], active: 0, summary: { avg: 130, uptime: 80 } }}
    />,
  );
  screen.getByText("80.00%");
  screen.getByText("130 ms");
  rerender(<Metrics data={{ items: [], active: 0, summary: {} }} />);
  expect(screen.getAllByText("—")).toHaveLength(2);
});
it("shows an empty state when a trend has only missing measurements", () => {
  render(
    <Trend
      rows={[{ _id: new Date().toISOString(), avg: null }]}
      field="avg"
    />,
  );
  screen.getByText("No measurements yet");
});
it("shows loading and errors", () => {
  const retry = vi.fn();
  const { rerender } = render(<Wait onRetry={retry} />);
  screen.getByText(/Loading/);
  expect(screen.getByRole("status").getAttribute("aria-busy")).toBe("true");
  rerender(<Wait error="Offline" onRetry={retry} />);
  screen.getByRole("alert");
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(retry).toHaveBeenCalledOnce();
});
it("acknowledges an open incident", async () => {
  vi.spyOn(api, "get").mockResolvedValue({
    data: {
      incident: { state: "open", severity: "high", started: new Date() },
      results: [],
    },
  });
  let release;
  const patch = vi
    .spyOn(api, "patch")
    .mockImplementation(() => new Promise((resolve) => (release = resolve)));
  render(<IncidentDetail id="abc" refresh={vi.fn()} />);
  const acknowledge = await screen.findByText("Acknowledge");
  fireEvent.click(acknowledge);
  expect(acknowledge.disabled).toBe(true);
  expect(patch).toHaveBeenCalledWith("/incidents/abc/acknowledge");
  release({});
  await waitFor(() => expect(acknowledge.disabled).toBe(false));
});

it("opens endpoints from a keyboard-accessible control", () => {
  const open = vi.fn();
  render(
    <Services
      items={[
        {
          _id: "one",
          name: "Inventory",
          method: "GET",
          active: true,
          status: "healthy",
          history: [],
        },
      ]}
      open={open}
    />,
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Open endpoint Inventory" }),
  );
  expect(open).toHaveBeenCalledWith("one");
});

it("renders endpoint names as text in the activity log", () => {
  const name = "<strong>inventory</strong>";
  const { container } = render(
    <Results
      names={{ one: name }}
      rows={[
        {
          _id: "row",
          endpoint: "one",
          ok: true,
          code: 200,
          ms: 25,
          at: new Date(),
        },
      ]}
    />,
  );
  screen.getByText(name);
  expect(container.querySelector("td strong")).toBeNull();
});
