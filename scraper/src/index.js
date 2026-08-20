/**
 * W5 · A9 — The polite scraper (JavaScript lane)
 *
 * Stage 3: extract the raw records.
 * Now open each book — and keep the receipt. Every book page is fetched with
 * the same politeness as Stage 1 (user-agent, timeout, status check, delay,
 * cache), parsed into a raw record with exactly eight keys, and source_page +
 * fetched_at stay on every record as provenance.
 *
 * Checkpoint: prints one complete raw record and detail_pages=60.
 */

import { CONFIG } from "./config.js";
import { politeFetch, cacheFileModifiedAt } from "./polite.js";
import { extractBookLinks, extractNextPageUrl, extractBookRecord } from "./extract.js";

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

  // Remove duplicate links before the next stage — canonical URL is the identity.
  const seen = new Set();
  const unique = discovered.filter(({ url }) => (seen.has(url) ? false : (seen.add(url), true)));
  return { pages, unique };
}

async function collectRawRecords(bookRefs) {
  const records = [];
  for (const { url, sourcePage } of bookRefs) {
    const res = await politeFetch(url);
    // Provenance: fetched_at is when the copy was REALLY fetched (the cache
    // file's mtime), not the moment of this possibly-cached read.
    const fetchedAt = cacheFileModifiedAt(res.cacheFile).toISOString();
    records.push(extractBookRecord(res.html, { productUrl: url, sourcePage, fetchedAt }));
  }
  return records;
}

async function main() {
  console.log(`Stage 3: crawling + extracting books from ${CONFIG.siteName}...`);
  const { pages, unique } = await crawlCatalogue();
  console.log(`catalogue_pages=${pages.length} unique_urls=${unique.length}`);

  const records = await collectRawRecords(unique);
  console.log(`detail_pages=${records.length}`);
  console.log("\nOne complete raw record (all eight keys, optional values may be null):");
  console.log(JSON.stringify(records[0], null, 2));
}

main().catch((err) => {
  console.error(`[FAIL] ${err.message}`);
  process.exitCode = 1;
});
