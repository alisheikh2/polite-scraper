/**
 * W5 · A9 — The polite scraper (JavaScript lane)
 *
 * Stage 1: fetch once, cache once.
 * Downloads the FIRST catalogue page with an honest user-agent, a timeout and
 * a status-code check, then saves it to cache/catalogue-page-1.html.
 * From now on, while developing, we read the saved copy instead of asking the
 * site again: the script may restart fifty times tonight; the site feels it once.
 *
 * Checkpoint: run twice — first run prints [FETCH], second prints [CACHE HIT].
 * Both report the response size; neither dumps the HTML into the terminal.
 */

import path from "node:path";
import { CONFIG } from "./config.js";
import { politeFetch } from "./polite.js";

async function main() {
  console.log(`Stage 1: fetching the first catalogue page of ${CONFIG.siteName}...`);
  const page = await politeFetch(CONFIG.startUrl);
  console.log(
    `status=${page.status} bytes=${page.bytes} from_cache=${page.fromCache} cache_file=${path.basename(page.cacheFile)}`
  );
  console.log("(HTML deliberately NOT printed — check the cache file with your own eyes.)");
}

main().catch((err) => {
  console.error(`[FAIL] ${err.message}`);
  process.exitCode = 1;
});
