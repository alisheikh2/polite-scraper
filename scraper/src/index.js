/**
 * W5 · A9 — The polite scraper (JavaScript lane)
 *
 * Stage 5: one bad page must not kill the run.
 * Each book page is handled on its own, so a broken page is logged and
 * skipped while the good records survive. Timeouts and 5xx get ONE retry;
 * a 404/403 is never retried. Every run ends with an honest report:
 * output/run-report.json.
 *
 * By default the run is CLEAN (60 records). To prove failure survival,
 * pass --with-broken to inject one made-up book URL on purpose:
 *     node src/index.js --with-broken
 * The run still finishes, books.json still has the 60 good records, and
 * run-report.json shows failed_pages: 1. (We break things on our side only —
 * never by hammering the real site.)
 *
 * Checkpoint: with one fake URL, run finishes; books.json keeps 60 good
 * records; run-report.json shows failed_pages: 1.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CONFIG } from "./config.js";
import { politeFetch, cacheFileModifiedAt, stats, FetchError } from "./polite.js";
import { extractBookLinks, extractNextPageUrl, extractBookRecord } from "./extract.js";
import { normalizeRecord } from "./normalize.js";
import { BookRecordSchema, schemaFailureReasons } from "./schema.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUTPUT_DIR = path.join(ROOT, CONFIG.outputDir);

/** A made-up URL that does not exist — used ONLY to prove failure survival. */
const BROKEN_URL = "https://books.toscrape.com/catalogue/this-book-does-not-exist_9999/index.html";

async function crawlCatalogue() {
  const pages = [];
  const discovered = []; // { url, sourcePage } in page order
  let pageUrl = CONFIG.startUrl;

  while (pageUrl && pages.length < CONFIG.maxCataloguePages) {
    const res = await politeFetch(pageUrl);
    pages.push(pageUrl);
    for (const url of extractBookLinks(res.html, pageUrl)) {
      discovered.push({ url, sourcePage: pageUrl });
    }
    pageUrl = extractNextPageUrl(res.html, pageUrl); // the site tells us where to go next
  }

  // Remove duplicate links before extraction — canonical URL is the identity.
  const seen = new Set();
  const unique = discovered.filter(({ url }) => (seen.has(url) ? false : (seen.add(url), true)));
  return { pages, discoveredCount: discovered.length, unique };
}

/**
 * Fetch + extract ONE book, returning { record } on success or { failure }.
 * This is the isolation boundary: whatever goes wrong in here is reported,
 * never thrown up to kill the run.
 */
async function processBook({ url, sourcePage }) {
  try {
    const res = await politeFetch(url);
    // Provenance: fetched_at = when the copy was REALLY fetched (cache mtime).
    const fetchedAt = cacheFileModifiedAt(res.cacheFile).toISOString();
    const raw = extractBookRecord(res.html, { productUrl: url, sourcePage, fetchedAt });
    const clean = normalizeRecord(raw);
    const result = BookRecordSchema.safeParse(clean);
    if (!result.success) {
      return {
        failure: {
          url,
          stage: "validate",
          reason: schemaFailureReasons(result.error).join("; "),
          at: new Date().toISOString(),
        },
      };
    }
    return { record: result.data };
  } catch (err) {
    let reason = err.message;
    if (err instanceof FetchError) {
      if (err.kind === "http-status" && err.status === 404) reason += " — page does not exist; not retried";
      else if (err.kind === "http-status" && err.status === 403) reason += " — the site said no; not retried";
      else reason += ` (${err.kind})`;
    }
    return { failure: { url, stage: "fetch", reason, at: new Date().toISOString() } };
  }
}

function writeJson(fileName, data) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const file = path.join(OUTPUT_DIR, fileName);
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
  return path.relative(ROOT, file);
}

async function main() {
  const startedAt = new Date();
  const startMs = Date.now();
  const withBroken = process.argv.includes("--with-broken");

  console.log(`Stage 5: scraping ${CONFIG.siteName} (polite, failure-tolerant)...`);
  const { pages, discoveredCount, unique } = await crawlCatalogue();
  console.log(`catalogue_pages=${pages.length} discovered=${discoveredCount} unique_urls=${unique.length}`);

  // Break things on our side only: inject ONE made-up URL when asked.
  const toFetch = [...unique];
  if (withBroken) {
    toFetch.push({ url: BROKEN_URL, sourcePage: "(injected for the failure drill)" });
    console.log(`[DRILL] injected one deliberately broken URL: ${BROKEN_URL}`);
  }

  const valid = new Map(); // product_url → record (canonical URL = identity)
  const errors = []; // schema/normalization failures → errors.json
  const failedPages = []; // fetch failures → run-report.json
  let duplicatesRemoved = 0;

  for (const ref of toFetch) {
    const { record, failure } = await processBook(ref);
    if (failure) {
      if (failure.stage === "fetch") {
        failedPages.push(failure);
        console.log(`[SKIP] ${failure.url} — ${failure.reason}`);
      } else {
        errors.push(failure);
        console.log(`[INVALID] ${failure.url} — ${failure.reason}`);
      }
      continue; // one bad page never kills the run
    }
    if (valid.has(record.product_url)) {
      duplicatesRemoved += 1; // same book twice counts once
      continue;
    }
    valid.set(record.product_url, record);
  }

  // Deterministic order → reruns produce byte-identical output files.
  const books = [...valid.values()].sort((a, b) => a.product_url.localeCompare(b.product_url));
  const booksFile = writeJson("books.json", books);
  const errorsFile = writeJson("errors.json", errors);

  const finishedAt = new Date();
  const report = {
    target: CONFIG.siteName,
    scope: `first ${CONFIG.maxCataloguePages} catalogue pages`,
    started_at: startedAt.toISOString(),
    finished_at: finishedAt.toISOString(),
    duration_ms: Date.now() - startMs,
    catalogue_pages: pages.length,
    discovered_links: discoveredCount,
    unique_book_urls: unique.length,
    broken_url_injected: withBroken,
    pages_fetched_real: stats.realRequests,
    cache_hits: stats.cacheHits,
    retries: stats.retries,
    valid_records: books.length,
    invalid_records: errors.length,
    duplicates_removed: duplicatesRemoved,
    failed_pages: failedPages.length,
    failed_page_details: failedPages,
    outputs: { books: booksFile, errors: errorsFile },
  };
  const reportFile = writeJson("run-report.json", report);

  console.log(
    `valid=${books.length} invalid=${errors.length} failed_pages=${failedPages.length} ` +
      `duplicates_removed=${duplicatesRemoved} real_requests=${stats.realRequests} cache_hits=${stats.cacheHits}`
  );
  console.log(`wrote ${booksFile}, ${errorsFile}, ${reportFile}`);
}

main().catch((err) => {
  console.error(`[FAIL] ${err.message}`);
  process.exitCode = 1;
});
