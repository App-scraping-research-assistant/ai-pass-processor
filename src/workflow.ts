/**
 * <summary>
 * One cycle of ai-pass-processor: pick the oldest 8 unprocessed rows from
 * Staging, run them through Gemini Passes A/B (per row, parallel), aggregate
 * for Pass D + E (pool-level), write Ideas/Deep Dives/Top Ideas/Summary tabs,
 * post a Notion page, send Telegram, and finally flip processed=TRUE on the
 * 8 rows.
 * </summary>
 */

import { readTab, appendRows, updateCells } from "./lib/sheets.js";
import { runGemini, parseGeminiJSON } from "./lib/gemini.js";
import { createPage, h1, h2, h3, para, bullet, divider, callout } from "./lib/notion.js";
import { sendTelegram } from "./lib/telegram.js";
import { passAPrompt, passBPrompt, passDPrompt, passEPrompt } from "./prompts.js";
import type { StagingRow } from "./types.js";

const SHEET_ID = process.env.GOOGLE_SHEET_ID!;
const NOTION_DB = process.env.NOTION_DB_AI_PASS!;
const BATCH = Number(process.env.BATCH_SIZE || 8);

interface PassAResult { ideas: Array<{ idea: string; problem: string; target_users: string; pain_score: number; demand_level: string; evidence_quote: string }>; }
interface PassBResult { deep_dives: Array<{ idea: string; market: string; mvp: string; monetization: string; distribution: string; moat: string }>; }
interface PassDResult { top_ideas: Array<{ rank: number; idea: string; pitch: string; pain_score: number; demand_level: string }>; top_niches: Array<{ niche: string; why: string }>; }

/**
 * <summary>Reads Staging, picks oldest BATCH unprocessed rows.</summary>
 */
async function pickOldestUnprocessed(): Promise<StagingRow[]> {
  const all = await readTab(SHEET_ID, "Staging");
  const indexed = all.map((r, i) => ({ ...r, _rowIndex: i + 2 } as unknown as StagingRow));
  return indexed.filter((r) => String(r.processed).toUpperCase() !== "TRUE").slice(0, BATCH);
}

/**
 * <summary>Main cycle.</summary>
 */
export async function runOneCycle(): Promise<void> {
  const start = Date.now();
  const rows = await pickOldestUnprocessed();
  if (rows.length === 0) { console.log("[ai-pass-processor] nothing to process"); return; }
  console.log(`[ai-pass-processor] processing ${rows.length} rows`);

  // Pass A — per-row idea extraction (parallel)
  const passAResults: { row: StagingRow; out: PassAResult }[] = await Promise.all(
    rows.map(async (row) => ({ row, out: parseGeminiJSON<PassAResult>(await runGemini(passAPrompt(row)), { ideas: [] }) })),
  );

  // Pass B — per-row deep dive (parallel)
  const passBResults: { row: StagingRow; out: PassBResult }[] = await Promise.all(
    passAResults.map(async ({ row, out }) => ({ row, out: parseGeminiJSON<PassBResult>(await runGemini(passBPrompt(row, JSON.stringify(out))), { deep_dives: [] }) })),
  );

  // Aggregate pool of deep dives for Pass D
  const allDeepDives: object[] = [];
  for (const { out } of passBResults) for (const d of out.deep_dives || []) allDeepDives.push(d);

  // Pass D — pool-level top picks
  const passD = parseGeminiJSON<PassDResult>(await runGemini(passDPrompt(rows, allDeepDives)), { top_ideas: [], top_niches: [] });

  // Pass E — text summary for Telegram + Summary tab
  const passE = await runGemini(passEPrompt(JSON.stringify(passD)));

  // Write Ideas tab — one row per Pass A idea
  const today = new Date().toISOString().slice(0, 10);
  const ideasRows: Record<string, unknown>[] = [];
  for (const { row, out } of passAResults) for (const id of out.ideas || []) {
    ideasRows.push({ Date: today, Source: row.Source, URL: row.URL, Idea: id.idea, Problem: id.problem, "Target Users": id.target_users, "Pain Score": id.pain_score, "Demand Level": id.demand_level, Evidence: id.evidence_quote });
  }
  if (ideasRows.length) await appendRows(SHEET_ID, "Ideas", ideasRows);

  // Write Deep Dives tab
  const deepRows: Record<string, unknown>[] = [];
  for (const { row, out } of passBResults) for (const d of out.deep_dives || []) {
    deepRows.push({ Date: today, Source: row.Source, URL: row.URL, Idea: d.idea, Market: d.market, MVP: d.mvp, Monetization: d.monetization, Distribution: d.distribution, Moat: d.moat });
  }
  if (deepRows.length) await appendRows(SHEET_ID, "Deep Dives", deepRows);

  // Write Top Ideas tab — Pass D rank + pitch + scores
  const topRows = (passD.top_ideas || []).map((it) => ({
    Date: today, Type: "idea", Rank: it.rank, Idea: it.idea, Pitch: it.pitch, "Pain Score": it.pain_score, "Demand Level": it.demand_level,
  }));
  for (const n of passD.top_niches || []) topRows.push({ Date: today, Type: "niche", Rank: 0, Idea: n.niche, Pitch: n.why, "Pain Score": 0, "Demand Level": "" });
  if (topRows.length) await appendRows(SHEET_ID, "Top Ideas", topRows);

  // Write Summary tab — single paragraph
  await appendRows(SHEET_ID, "Summary", [{ Date: today, Summary: passE.trim() }]);

  // Notion page (only if NOTION_DB_AI_PASS is set)
  let notionUrl = "";
  if (NOTION_DB) {
    const blocks: object[] = [];
    blocks.push(callout("📰", `Cycle summary — ${today}`));
    blocks.push(divider());
    blocks.push(h2("🏆 Top Ideas"));
    for (const it of passD.top_ideas || []) {
      blocks.push(h3(`#${it.rank} — ${it.idea}`));
      blocks.push(para(it.pitch || ""));
      blocks.push(para(`Pain ${it.pain_score}/10 — Demand ${it.demand_level}`));
    }
    if ((passD.top_niches || []).length) {
      blocks.push(divider());
      blocks.push(h2("🎯 Top Niches"));
      for (const n of passD.top_niches) blocks.push(bullet(`${n.niche} — ${n.why}`));
    }
    blocks.push(divider());
    blocks.push(h2("📝 Summary"));
    blocks.push(para(passE.trim()));
    notionUrl = await createPage(NOTION_DB, `AI Pass — ${today}`, [h1(`AI Pass Cycle — ${today}`), ...blocks], "📰");
  }

  // Telegram
  await sendTelegram([
    `🤖 *AI Pass Complete — ${today}*`,
    ``,
    passE.trim(),
    notionUrl ? `\n[Notion](${notionUrl})` : "",
  ].filter(Boolean).join("\n"));

  // Flip processed=TRUE on the 8 staging rows
  // Assumes "processed" is column G (index 7) — adjust to your actual column letter.
  const PROCESSED_COL = process.env.STAGING_PROCESSED_COL || "G";
  await updateCells(SHEET_ID, "Staging", rows.map((r) => ({ row: r._rowIndex, column: PROCESSED_COL, value: "TRUE" })));

  console.log(`[ai-pass-processor] done in ${Math.round((Date.now() - start) / 1000)}s — ${ideasRows.length} ideas, ${deepRows.length} deep-dives, ${topRows.length} top picks`);
}
