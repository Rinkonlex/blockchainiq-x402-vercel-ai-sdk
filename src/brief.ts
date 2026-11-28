import type { BlockchainIQClient } from "./client.js";

export interface MarketBrief {
  generatedAt: string;
  headline: string;
  macro: Array<{ label: string; value: number; unit: string; change: number | null }>;
  upcomingEvents: Array<{ date: string; title: string; importance: number }>;
  stablecoins: unknown;
  raw: { brief: unknown };
}

interface MacroPayload {
  data?: Array<{
    label?: string;
    value?: number;
    unit?: string;
    priorValue?: number;
  }>;
}

interface CalendarPayload {
  data?: Array<{ date?: string; title?: string; importance?: number }>;
}

/**
 * The creative core: fuse four paid Blockchain IQ resources into one
 * decision-ready market brief — macro direction, the events that can move
 * it, and the stablecoin peg/supply backdrop — instead of dumping raw JSON.
 */
export async function generateMarketBrief(client: BlockchainIQClient): Promise<MarketBrief> {
  const [brief, macro, calendar, stablecoins] = await Promise.all([
    client.get("/api/x402/v1/brief"),
    client.get<MacroPayload>("/api/x402/v1/macro"),
    client.get<CalendarPayload>("/api/x402/v1/calendar"),
    client.get("/api/x402/v1/stablecoins"),
  ]);

  const macroRows = (macro.data ?? []).map((row) => ({
    label: row.label ?? "Indicator",
    value: Number(row.value ?? 0),
    unit: row.unit ?? "",
    change:
      typeof row.value === "number" && typeof row.priorValue === "number"
        ? Number((row.value - row.priorValue).toFixed(3))
        : null,
  }));

  const events = (calendar.data ?? [])
    .filter((event) => Number(event.importance ?? 0) >= 2)
    .slice(0, 5)
    .map((event) => ({
      date: event.date ?? "",
      title: event.title ?? "Event",
      importance: Number(event.importance ?? 0),
    }));

  const inflation = macroRows.find((row) => /inflation|cpi/i.test(row.label));
  const headline = inflation
    ? `Inflation at ${inflation.value}${inflation.unit}` +
      (inflation.change !== null
        ? ` (${inflation.change >= 0 ? "+" : ""}${inflation.change} vs prior)`
        : "") +
      `; ${events.length} high-importance events ahead.`
    : `Macro snapshot ready; ${events.length} high-importance events ahead.`;

  return {
    generatedAt: new Date().toISOString(),
    headline,
    macro: macroRows,
    upcomingEvents: events,
    stablecoins,
    raw: { brief },
  };
}

export function renderBriefMarkdown(brief: MarketBrief): string {
  const lines: string[] = [
    `# Market Brief — ${brief.generatedAt.slice(0, 10)}`,
    "",
    `**${brief.headline}**`,
    "",
    "## Macro",
    "",
    "| Indicator | Value | Change vs prior |",
    "| --- | --- | --- |",
    ...brief.macro.map(
      (row) =>
        `| ${row.label} | ${row.value}${row.unit} | ${
          row.change === null ? "—" : `${row.change >= 0 ? "+" : ""}${row.change}`
        } |`,
    ),
    "",
    "## Upcoming high-importance events",
    "",
    ...brief.upcomingEvents.map(
      (event) => `- ${event.date} — ${event.title} (importance ${event.importance}/3)`,
    ),
    "",
    "## Stablecoins",
    "",
    "```json",
    JSON.stringify(brief.stablecoins, null, 2),
    "```",
    "",
    "_Data: Blockchain IQ x402 API (paid per call). Not investment advice._",
  ];
  return lines.join("\n");
}
