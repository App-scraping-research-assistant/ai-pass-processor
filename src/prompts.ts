/**
 * <summary>Prompt builders for the four Gemini passes (A/B/D/E).</summary>
 */

import type { StagingRow } from "./types.js";

/**
 * <summary>Pass A — for a single staging row, extract a candidate startup idea.</summary>
 */
export function passAPrompt(row: StagingRow): string {
  return [
    "You are a startup analyst. Read the source post below and extract any startup-idea candidate.",
    "If no clear idea is present, return an empty array.",
    "",
    "RESPOND WITH EXACTLY ONE JSON OBJECT — NO PROSE, NO MARKDOWN, NO CODE FENCES.",
    "{",
    '  "ideas": [',
    "    {",
    '      "idea": "short pitch",',
    '      "problem": "the pain mentioned",',
    '      "target_users": "who feels it",',
    '      "pain_score": 1-10,',
    '      "demand_level": "low|medium|high",',
    '      "evidence_quote": "1-2 sentences quoted from the source"',
    "    }",
    "  ]",
    "}",
    "",
    `Source: ${row.Source} (${row.URL})`,
    `Title: ${row.Title}`,
    `Body: ${row.Text}`,
  ].join("\n");
}

/**
 * <summary>Pass B — deep dive on the ideas extracted by Pass A.</summary>
 */
export function passBPrompt(row: StagingRow, passAJSON: string): string {
  return [
    "You are a product strategist. Take the ideas extracted from the source post in Pass A and deep-dive each one.",
    "Add: market angle, MVP scope, monetisation hypothesis, distribution wedge.",
    "",
    "RESPOND WITH EXACTLY ONE JSON OBJECT — NO PROSE, NO MARKDOWN, NO CODE FENCES.",
    "{",
    '  "deep_dives": [',
    "    {",
    '      "idea": "...",',
    '      "market": "TAM angle (1-2 sentences)",',
    '      "mvp": "scope of the first 90 days",',
    '      "monetization": "how to charge",',
    '      "distribution": "first 100 users channel",',
    '      "moat": "what makes it defensible"',
    "    }",
    "  ]",
    "}",
    "",
    `Source: ${row.Source} (${row.URL})`,
    "Pass A output:",
    passAJSON,
  ].join("\n");
}

/**
 * <summary>Pass D — across all 8 rows in this cycle, pick TOP 3 ideas + TOP 2 niches.</summary>
 */
export function passDPrompt(rows: StagingRow[], aggregatedDeepDives: object[]): string {
  return [
    "You are a top-tier startup picker. From the pool of candidate ideas extracted in this cycle, pick:",
    "  • TOP 3 ideas (only ones that clearly meet quality bar)",
    "  • TOP 2 niches (broad markets to watch)",
    "Allow fewer than 3 ideas if nothing clears the bar — no padding.",
    "",
    "QUALITY BAR:",
    "  - Pain ≥7 OR demand=high",
    "  - ≥2 independent supporting clusters in the pool",
    "  - Buildable MVP (no vaporware)",
    "  - Clear willingness-to-pay",
    "",
    "RESPOND WITH EXACTLY ONE JSON OBJECT — NO PROSE, NO MARKDOWN, NO CODE FENCES.",
    "Schema: { top_ideas: [...], top_niches: [...] }",
    "",
    `Pool of deep dives (${aggregatedDeepDives.length}):`,
    JSON.stringify(aggregatedDeepDives, null, 2),
  ].join("\n");
}

/**
 * <summary>Pass E — produce a 1-paragraph cycle summary for the Summary tab + Telegram.</summary>
 */
export function passEPrompt(passDJSON: string): string {
  return [
    "Summarise this cycle in 1 short paragraph (4-6 sentences) for a Telegram alert + Summary sheet tab.",
    "Lead with the strongest idea. Mention how many ideas survived the quality bar and what the top niches are.",
    "RESPOND WITH PLAIN TEXT — NO JSON, NO MARKDOWN.",
    "",
    "Pass D output:",
    passDJSON,
  ].join("\n");
}
