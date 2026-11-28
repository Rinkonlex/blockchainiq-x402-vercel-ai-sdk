import { BlockchainIQClient, createPaidFetch } from "./client.js";
import { generateMarketBrief, renderBriefMarkdown } from "./brief.js";
import { mockFetch, mockPaidFetch } from "./mock.js";

/**
 * Demo entry point.
 *   npm run demo        -> offline mock mode (no funds, no network)
 *   npm run demo:paid   -> real paid calls; needs EVM_PRIVATE_KEY in .env
 *                          (a Base wallet holding a few cents of USDC)
 */
async function main(): Promise<void> {
  const paid = process.argv.includes("--paid");

  const client = paid
    ? new BlockchainIQClient({
        baseUrl: process.env.BLOCKCHAINIQ_BASE_URL,
        paidFetch: await createPaidFetch(requirePrivateKey()),
      })
    : new BlockchainIQClient({ fetchImpl: mockFetch, paidFetch: mockPaidFetch });

  console.log(paid ? "Running with real x402 payments on Base…" : "Running in mock mode (offline)…");
  const brief = await generateMarketBrief(client);
  console.log(renderBriefMarkdown(brief));
}

function requirePrivateKey(): `0x${string}` {
  const key = process.env.EVM_PRIVATE_KEY;
  if (!key || !/^0x[0-9a-fA-F]{64}$/.test(key)) {
    throw new Error(
      "EVM_PRIVATE_KEY is missing or malformed. Copy .env.example to .env and set a Base wallet key holding USDC.",
    );
  }
  return key as `0x${string}`;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
