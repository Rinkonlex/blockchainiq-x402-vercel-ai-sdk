import type { FetchLike } from "./client.js";

/**
 * Offline fixtures shaped like the real API responses, so the demo and the
 * tests run with no funds and no network. Paid resources answer 402 first,
 * exactly like production, then succeed once the "paid" fetch is used.
 */
const FIXTURES: Record<string, unknown> = {
  "/api/x402/v1/brief": { data: { summary: "Risk assets steady into CPI week." } },
  "/api/x402/v1/macro": {
    count: 3,
    data: [
      { seriesId: "CPIAUCSL", label: "CPI inflation (y/y)", value: 3.4, unit: "%", priorValue: 3.3 },
      { seriesId: "UNRATE", label: "Unemployment rate", value: 4.1, unit: "%", priorValue: 4.2 },
      { seriesId: "FEDFUNDS", label: "Fed funds rate", value: 4.25, unit: "%", priorValue: 4.25 },
    ],
  },
  "/api/x402/v1/calendar": {
    count: 3,
    data: [
      { date: "2026-12-10", title: "US CPI", importance: 3 },
      { date: "2026-12-16", title: "FOMC rate decision", importance: 3 },
      { date: "2026-12-12", title: "US PPI", importance: 1 },
    ],
  },
  "/api/x402/v1/stablecoins": {
    data: { usdc: { supply: 74_000_000_000, peg: 1.0 }, eurc: { supply: 300_000_000, peg: 1.0 } },
  },
  "/api/x402/v1/sample": {
    data: { chain: "btc", transactions: { value: 742708 }, activeAddresses: { value: 674718 } },
  },
};

const PAID_PATHS = new Set([
  "/api/x402/v1/brief",
  "/api/x402/v1/macro",
  "/api/x402/v1/calendar",
  "/api/x402/v1/stablecoins",
]);

function fixtureResponse(path: string): Response {
  const body = FIXTURES[path];
  if (!body) return new Response("not found", { status: 404 });
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

/** Unpaid fetch: paid resources answer HTTP 402, free ones succeed. */
export const mockFetch: FetchLike = async (input) => {
  const path = new URL(input).pathname;
  if (PAID_PATHS.has(path)) {
    return new Response(JSON.stringify({ error: "payment required" }), { status: 402 });
  }
  return fixtureResponse(path);
};

/** Paid fetch: simulates a settled x402 payment, then serves the fixture. */
export const mockPaidFetch: FetchLike = async (input) => {
  const path = new URL(input).pathname;
  return fixtureResponse(path);
};
