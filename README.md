# Blockchain IQ × Vercel AI SDK Tools

Typed [Vercel AI SDK](https://ai-sdk.dev) tools for the [Blockchain IQ x402 API](https://www.blockchainiq.co/api/x402/v1) — pay-per-call market data (Base USDC, x402 v2) exposed as AI tools, plus a market-brief generator that fuses four paid resources into one decision-ready brief.

**Contest slot:** Vercel AI SDK · Blockchain IQ Happy Holidays Build Contest

## What it does

- **AI SDK tools** (`createBlockchainIQTools`): `getMarketBrief` ($0.01), `getMacroIndicators` ($0.05), `getMarketCalendar` ($0.03), `getStablecoinSnapshot` ($0.02), `getDashboardPanel` ($0.03), and the free `getFreeSample`. Each tool states its price in its description so a model can reason about cost before calling.
- **Market-brief generator** (`generateMarketBrief`): combines the brief, macro indicators (with change vs prior), high-importance calendar events, and the stablecoin snapshot into a structured brief + Markdown render — the creative layer on top of the raw data.
- **Optional LLM agent** (`askMarketAgent`): any AI SDK language model answers market questions by calling these tools and citing the figures it fetched.
- **Correct x402 handling**: unpaid requests that return HTTP 402 are retried through the official `@x402/fetch` client with an `ExactEvmScheme` signer on Base (`eip155:8453`). No payer configured → a typed `PAYMENT_REQUIRED` error, never a silent failure.
- **Robust errors**: typed errors for payment required/failed, upstream 503 (retried with backoff), timeouts, network failures, and malformed JSON.
- **No secrets in the repo**: keys come from `.env` only (see `.env.example`); the key is never logged.

## Quick start (mock mode — no funds, no network)

```bash
npm install
npm test        # unit tests with mocked fetch + mocked payment
npm run demo    # offline market brief from fixtures (paid paths simulate 402 -> paid)
```

## Make a real paid call

You need a wallet holding a few cents of **USDC on Base** (the full brief costs $0.01 + $0.05 + $0.03 + $0.02 = **$0.11**).

```bash
cp .env.example .env
# edit .env: set EVM_PRIVATE_KEY to the Base wallet key (never commit .env)
npm run demo:paid
```

Expected: the client pays each 402 challenge via x402, retries, and prints the live market brief (macro table, upcoming events, stablecoin snapshot). The payment transaction hash for the entry submission is the Base USDC transfer your wallet makes during this run (visible in your wallet/explorer).

## Use the tools in your own agent

```ts
import { generateText } from "ai";
import { BlockchainIQClient, createPaidFetch, createBlockchainIQTools } from "blockchainiq-ai-sdk-tools";

const client = new BlockchainIQClient({
  paidFetch: await createPaidFetch(process.env.EVM_PRIVATE_KEY as `0x${string}`),
});

const { text } = await generateText({
  model: yourModel,
  tools: createBlockchainIQTools(client),
  prompt: "What is US inflation doing, and which events this month could move it?",
});
```

## Project layout

```
src/
  client.ts   x402-aware client: 402 -> pay -> retry, typed errors, retries, timeouts
  tools.ts    Vercel AI SDK tool definitions (zod schemas, priced descriptions)
  brief.ts    market-brief fusion + Markdown renderer
  agent.ts    optional LLM agent loop over the tools
  mock.ts     offline fixtures (paid paths answer 402 first, like production)
  demo.ts     CLI demo: mock by default, --paid for real calls
tests/
  client.test.ts   payment handling, error paths, brief fusion, tool filtering
```

## Testing

`npm test` runs Vitest with fully mocked fetch/payment: 402→paid success, `PAYMENT_REQUIRED` without a payer, `PAYMENT_FAILED`, 503 retry/backoff, timeout, malformed JSON, brief generation, and tool filtering. No network or funds required.

## License

MIT — see [LICENSE](LICENSE).

_Data: Blockchain IQ x402 API. Market data and analysis, not investment advice._
