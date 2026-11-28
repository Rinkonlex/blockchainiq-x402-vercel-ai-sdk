import { tool } from "ai";
import { z } from "zod";
import type { BlockchainIQClient } from "./client.js";

/**
 * Vercel AI SDK tools over the Blockchain IQ x402 API.
 * Paid tools transparently settle their x402 charge through the client;
 * each tool description states its price so the model (and the user) can
 * reason about cost before calling.
 */
export function createBlockchainIQTools(client: BlockchainIQClient) {
  return {
    getMarketBrief: tool({
      description:
        "Get Blockchain IQ's market brief (paid, $0.01 via x402): a compact cross-market snapshot.",
      inputSchema: z.object({}),
      execute: async () => client.get("/api/x402/v1/brief"),
    }),

    getMacroIndicators: tool({
      description:
        "Get US macro indicators (paid, $0.05 via x402): growth, inflation, employment and rates from official sources, with prior values.",
      inputSchema: z.object({}),
      execute: async () => client.get("/api/x402/v1/macro"),
    }),

    getMarketCalendar: tool({
      description:
        "Get the next 90 days of market-moving events (paid, $0.03 via x402): CPI, jobs, FOMC, ECB/BoJ decisions and crypto milestones.",
      inputSchema: z.object({
        minImportance: z
          .number()
          .int()
          .min(1)
          .max(3)
          .optional()
          .describe("Only return events at or above this importance (1-3)."),
      }),
      execute: async ({ minImportance }) => {
        const payload = await client.get<{ data?: Array<Record<string, unknown>> }>(
          "/api/x402/v1/calendar",
        );
        if (minImportance && Array.isArray(payload.data)) {
          return {
            ...payload,
            data: payload.data.filter(
              (event) => Number(event.importance ?? 0) >= minImportance,
            ),
          };
        }
        return payload;
      },
    }),

    getStablecoinSnapshot: tool({
      description:
        "Get the Circle USDC/EURC snapshot (paid, $0.02 via x402): supply, peg and latest on-chain control events.",
      inputSchema: z.object({}),
      execute: async () => client.get("/api/x402/v1/stablecoins"),
    }),

    getDashboardPanel: tool({
      description:
        "Get one analytics chart with the analyst's read (paid, $0.03 via x402), e.g. slug 'bitcoin-network', panel 'active-addresses'.",
      inputSchema: z.object({
        slug: z.string().describe("Dashboard slug, e.g. 'bitcoin-network'."),
        panel: z.string().describe("Panel slug, e.g. 'active-addresses'."),
      }),
      execute: async ({ slug, panel }) =>
        client.get(
          `/api/x402/v1/dashboards/${encodeURIComponent(slug)}/${encodeURIComponent(panel)}`,
        ),
    }),

    getFreeSample: tool({
      description:
        "Get the free Bitcoin network sample (no payment): transactions, active addresses and fees for the latest day. Use to sanity-check connectivity.",
      inputSchema: z.object({}),
      execute: async () => client.get("/api/x402/v1/sample"),
    }),
  };
}

export type BlockchainIQTools = ReturnType<typeof createBlockchainIQTools>;
