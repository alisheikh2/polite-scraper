/**
 * W5 · A9 — The polite scraper (JavaScript lane)
 *
 * Stage 2: find all three pages.
 * A crawler finds the shelves; an extractor reads the labels.
 * Parses the cached catalogue pages with Cheerio, collects every book link
 * (resolving relative URLs properly), and follows the site's own "next" link
 * from page 1 to page 2 to page 3 — then stops. No hardcoded book links.
 *
 * Checkpoint: prints catalogue_pages=3 discovered=60 unique_urls=60,
 * and a second run reports the same numbers, mostly from cache.
 */

import { CONFIG } from "./config.js";
import { politeFetch } from "./polite.js";
import { extractBookLinks, extractNextPageUrl } from "./extract.js";

async function crawlCatalogue() {
  const pages = [];
  const discovered = [];
  let pageUrl = CONFIG.startUrl;

  while (pageUrl && pages.length < CONFIG.maxCataloguePages) {
    const res = await politeFetch(pageUrl);
    pages.push(pageUrl);
    discovered.push(...extractBookLinks(res.html, pageUrl));
    pageUrl = extractNextPageUrl(res.html, pageUrl); // the site tells us where to go next
  }

  // Remove duplicate links before the next stage (a Set keeps first-seen order).
  const uniqueUrls = [...new Set(discovered)];
  return { pages, discovered, uniqueUrls };
}

async function main() {
  console.log(`Stage 2: crawling the first ${CONFIG.maxCataloguePages} catalogue pages of ${CONFIG.siteName}...`);
  const { pages, discovered, uniqueUrls } = await crawlCatalogue();
  console.log(
    `catalogue_pages=${pages.length} discovered=${discovered.length} unique_urls=${uniqueUrls.length}`
  );
}

main().catch((err) => {
  console.error(`[FAIL] ${err.message}`);
  process.exitCode = 1;
});
