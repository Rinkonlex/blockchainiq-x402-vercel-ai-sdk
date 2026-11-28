import { describe, expect, it } from "vitest";
import { BlockchainIQClient } from "../src/client.js";
import { BlockchainIQError } from "../src/errors.js";
import { mockFetch, mockPaidFetch } from "../src/mock.js";
import { generateMarketBrief, renderBriefMarkdown } from "../src/brief.js";
import { createBlockchainIQTools } from "../src/tools.js";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("BlockchainIQClient payment handling", () => {
  it("pays the 402 challenge through the paid fetch and returns data", async () => {
    const client = new BlockchainIQClient({ fetchImpl: mockFetch, paidFetch: mockPaidFetch });
    const macro = await client.get<{ data: unknown[] }>("/api/x402/v1/macro");
    expect(macro.data).toHaveLength(3);
  });

  it("raises PAYMENT_REQUIRED when no payer is configured", async () => {
    const client = new BlockchainIQClient({ fetchImpl: mockFetch });
    await expect(client.get("/api/x402/v1/macro")).rejects.toMatchObject({
      code: "PAYMENT_REQUIRED",
      status: 402,
    });
  });

  it("serves free resources without a payer", async () => {
    const client = new BlockchainIQClient({ fetchImpl: mockFetch });
    const sample = await client.get<{ data: { chain: string } }>("/api/x402/v1/sample");
    expect(sample.data.chain).toBe("btc");
  });

  it("raises PAYMENT_FAILED when the paid retry still returns 402", async () => {
    const client = new BlockchainIQClient({
      fetchImpl: async () => json({ error: "payment required" }, 402),
      paidFetch: async () => json({ error: "payment required" }, 402),
    });
    await expect(client.get("/api/x402/v1/brief")).rejects.toMatchObject({
      code: "PAYMENT_FAILED",
    });
  });
});

describe("BlockchainIQClient error handling", () => {
  it("retries 503s, then raises UPSTREAM_UNAVAILABLE", async () => {
    let calls = 0;
    const client = new BlockchainIQClient({
      fetchImpl: async () => {
        calls++;
        return json({ error: "stale" }, 503);
      },
      maxRetries: 2,
    });
    await expect(client.get("/api/x402/v1/sample")).rejects.toMatchObject({
      code: "UPSTREAM_UNAVAILABLE",
      status: 503,
    });
    expect(calls).toBe(3);
  });

  it("times out slow requests", async () => {
    const client = new BlockchainIQClient({
      fetchImpl: (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const error = new Error("aborted");
            error.name = "AbortError";
            reject(error);
          });
        }),
      timeoutMs: 20,
      maxRetries: 0,
    });
    await expect(client.get("/api/x402/v1/sample")).rejects.toMatchObject({ code: "TIMEOUT" });
  });

  it("rejects malformed JSON bodies", async () => {
    const client = new BlockchainIQClient({
      fetchImpl: async () => new Response("<html>oops</html>", { status: 200 }),
    });
    await expect(client.get("/api/x402/v1/sample")).rejects.toMatchObject({
      code: "MALFORMED_RESPONSE",
    });
  });

  it("surfaces BlockchainIQError instances", async () => {
    const client = new BlockchainIQClient({ fetchImpl: async () => json({}, 404) });
    await expect(client.get("/api/x402/v1/nope")).rejects.toBeInstanceOf(BlockchainIQError);
  });
});

describe("market brief", () => {
  it("fuses macro, calendar and stablecoins into a brief", async () => {
    const client = new BlockchainIQClient({ fetchImpl: mockFetch, paidFetch: mockPaidFetch });
    const brief = await generateMarketBrief(client);
    expect(brief.headline).toContain("Inflation at 3.4%");
    expect(brief.upcomingEvents).toHaveLength(2);
    expect(brief.macro[0].change).toBeCloseTo(0.1);

    const markdown = renderBriefMarkdown(brief);
    expect(markdown).toContain("# Market Brief");
    expect(markdown).toContain("FOMC rate decision");
    expect(markdown).not.toContain("US PPI"); // importance 1 filtered out
  });
});

describe("AI SDK tools", () => {
  it("calendar tool filters by importance", async () => {
    const client = new BlockchainIQClient({ fetchImpl: mockFetch, paidFetch: mockPaidFetch });
    const tools = createBlockchainIQTools(client);
    const result = (await tools.getMarketCalendar.execute!(
      { minImportance: 3 },
      { toolCallId: "test", messages: [] },
    )) as { data: unknown[] };
    expect(result.data).toHaveLength(2);
  });
});
