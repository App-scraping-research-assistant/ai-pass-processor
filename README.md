# ai-pass-processor

> TypeScript / Node 20 mirror of n8n **Workflow B — AI Process**.
> Every 30 minutes, picks the oldest 8 unprocessed Staging rows, runs them through 4 Gemini passes, fans the result into Ideas / Deep Dives / Top Ideas / Summary tabs, posts a Notion page, sends Telegram, and flips `processed = TRUE`.

## Pipeline

```
Staging (8 oldest unprocessed)
  ├─ Pass A (per-row, parallel) ───── candidate ideas
  ├─ Pass B (per-row, parallel) ───── deep-dive each idea
  ├─ Pass D (pool)               ───── top 3 ideas + top 2 niches
  └─ Pass E (pool)               ───── 1-paragraph summary
       ↓
Sheets: Ideas / Deep Dives / Top Ideas / Summary
Notion: cycle page
Telegram: cycle summary
Staging: flip processed=TRUE on the 8 rows
```

## Setup / run

See sibling `apify-scrapers` README — same pattern. Notable extra env var: `NOTION_DB_AI_PASS`.

## Important

This is a code mirror. The live system runs on n8n. Don't run both at once.
