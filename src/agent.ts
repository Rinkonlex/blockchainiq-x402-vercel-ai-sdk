import { generateText, stepCountIs, type LanguageModel } from "ai";
import type { BlockchainIQClient } from "./client.js";
import { createBlockchainIQTools } from "./tools.js";

/**
 * Optional LLM agent: given any Vercel AI SDK language model, it answers a
 * market question by calling the Blockchain IQ tools (paying per call) and
 * citing the numbers it fetched. The deterministic brief in brief.ts needs
 * no model key; this shows the same tools inside a real agent loop.
 */
export async function askMarketAgent(
  client: BlockchainIQClient,
  model: LanguageModel,
  question: string,
): Promise<string> {
  const result = await generateText({
    model,
    tools: createBlockchainIQTools(client),
    stopWhen: stepCountIs(5),
    system:
      "You are a market analyst. Use the Blockchain IQ tools to fetch live data before answering. " +
      "Cite the exact figures you retrieved, note the data is paid per call, and never give investment advice.",
    prompt: question,
  });
  return result.text;
}
