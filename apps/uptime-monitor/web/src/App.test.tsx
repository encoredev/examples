import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import type { PropsWithChildren } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import type { monitor, notify, site } from "./lib/client";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

const wrapper = ({ children }: PropsWithChildren) => (
  <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
);

const sites: site.ListSitesResponse = { sites: [{ id: 1, url: "https://test.dev/" }] };
const status: monitor.StatusResponse = {
  sites: [{ id: 1, up: true, checked_at: new Date().toISOString() }],
};
const alerts: notify.ListAlertsResponse = {
  alerts: [{ site_id: 1, url: "https://test.dev/", up: false, sent_at: new Date().toISOString() }],
};

// Fake API responses, keyed by "METHOD /path".
let routes: Record<string, () => Response>;

// Intercept global fetch before the generated gateway client runs.
const fetchMock = vi.hoisted(() => {
  const mock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input.toString());
    const route = routes[`${init?.method ?? "GET"} ${url.pathname}`];
    return route ? route() : new Response("not found", { status: 404 });
  });
  globalThis.fetch = mock;
  return mock;
});

const json =
  (body: unknown, status = 200) =>
  () =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });

const calls = (method: string, path: string) =>
  fetchMock.mock.calls.filter(
    ([input, init]) =>
      (init?.method ?? "GET") === method && new URL(input.toString()).pathname === path,
  );

describe("App", () => {
  beforeEach(() => {
    routes = {
      "GET /site/sites": json(sites),
      "POST /site/sites": json({ id: 2, url: "https://another.com/" }, 201),
      "DELETE /site/sites/1": () => new Response(null, { status: 204 }),
      "GET /monitor/status": json(status),
      "POST /monitor/check/1": json({ up: true }),
      "POST /monitor/check/2": json({ up: true }),
      "POST /monitor/check-all": json({ checked: 1 }),
      "GET /notify/alerts": json(alerts),
    };
  });

  afterEach(() => {
    queryClient.clear();
    fetchMock.mockClear();
  });

  it("renders sites and their status", async () => {
    render(<App />, { wrapper });

    expect(await screen.findByRole("link", { name: "test.dev" })).toBeInTheDocument();
    expect(await screen.findByText("1 site · 1 up · 0 down")).toBeInTheDocument();
  });

  it("renders alerts", async () => {
    render(<App />, { wrapper });

    expect(await screen.findByText("went down")).toBeInTheDocument();
  });

  it("renders API errors", async () => {
    routes["GET /site/sites"] = json({ error: "request failed" }, 500);

    render(<App />, { wrapper });

    expect(await screen.findByText("request failed")).toBeInTheDocument();
  });

  it("adds a site and checks it", async () => {
    render(<App />, { wrapper });

    await userEvent.type(await screen.findByLabelText("Website URL"), "another.com");
    await userEvent.click(screen.getByRole("button", { name: "Add website" }));

    const [[, init]] = calls("POST", "/site/sites");
    expect(JSON.parse(init!.body as string)).toEqual({ url: "another.com" });
    await waitFor(() => expect(calls("POST", "/monitor/check/2")).toHaveLength(1));
  });

  it("refuses an address that isn't a URL", async () => {
    render(<App />, { wrapper });

    await userEvent.type(await screen.findByLabelText("Website URL"), "not a url.com");

    expect(screen.getByText(/Enter a domain like/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add website" })).toBeDisabled();
  });

  it("adds a suggested site when there are none", async () => {
    routes["GET /site/sites"] = json({ sites: [] });

    render(<App />, { wrapper });
    await userEvent.click(await screen.findByRole("button", { name: "+ encore.dev" }));

    const [[, init]] = calls("POST", "/site/sites");
    expect(JSON.parse(init!.body as string)).toEqual({ url: "encore.dev" });
  });

  it("checks all sites", async () => {
    render(<App />, { wrapper });

    await userEvent.click(await screen.findByRole("button", { name: "Check all now" }));

    expect(calls("POST", "/monitor/check-all")).toHaveLength(1);
  });

  it("removes a site", async () => {
    render(<App />, { wrapper });

    await userEvent.click(await screen.findByRole("button", { name: /Remove\s*test\.dev/ }));

    expect(calls("DELETE", "/site/sites/1")).toHaveLength(1);
  });
});
