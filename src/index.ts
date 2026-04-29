/**
 * <summary>
 * Entrypoint for the `ai-pass-processor` worker (Workflow B equivalent).
 * Cron schedule offset by 15 minutes from the scrapers worker so it picks up
 * rows after they have settled.
 * </summary>
 */
import "dotenv/config";
import cron from "node-cron";
import { runOneCycle } from "./workflow.js";

const CRON = process.env.SCHEDULE_CRON || "15,45 8-23 * * *";
const TZ = process.env.SCHEDULE_TZ || "America/New_York";

async function main() {
  if (process.argv.includes("--once")) { await runOneCycle(); return; }
  console.log(`[ai-pass-processor] cron \"${CRON}\" tz=${TZ}`);
  cron.schedule(CRON, async () => {
    try { await runOneCycle(); } catch (e) { console.error("[ai-pass-processor] cycle failed:", e); }
  }, { timezone: TZ });
}
main().catch((e) => { console.error(e); process.exit(1); });
