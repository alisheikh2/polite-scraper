/**
 * W5 · A9 — The polite scraper (JavaScript lane)
 *
 * Stage 4: clean it, check it, store it.
 * Raw strings are ingredients; the schema is the recipe.
 * price_text "£51.77" becomes price_gbp 51.77 (raw text kept alongside),
 * every record is validated with Zod BEFORE storage, failing records land in
 * output/errors.json with their reason, and good records go to output/books.json.
 * The canonical product_url is each record's identity — running twice yields
 * the same 60 records, never 120 (idempotency).
 *
 * Checkpoint: books.json has exactly 60 records, every price_gbp is a number,
 * every URL starts with https:// — and a second run still gives exactly 60.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CONFIG } from "./config.js";
import { politeFetch, cacheFileModifiedAt } from "./polite.js";
import { extractBookLinks, extractNextPageUrl, extractBookRecord } from "./extract.js";
import { normalizeRecord, NormalizeError } from "./normalize.js";
import { BookRecordSchema, schemaFailureReasons } from "./schema.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUTPUT_DIR = path.join(ROOT, CONFIG.outputDir);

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

/** Normalize → validate → dedupe. Bad records are set aside with a reason. */
function cleanCheckStore(rawRecords) {
  const valid = new Map(); // product_url → record (canonical URL = identity)
  const errors = [];
  let duplicatesRemoved = 0;

  for (const raw of rawRecords) {
    let clean;
    try {
      clean = normalizeRecord(raw);
    } catch (err) {
      errors.push({
        url: raw.product_url,
        stage: "normalize",
        reason: err.message,
        at: new Date().toISOString(),
      });
      continue;
    }

    const result = BookRecordSchema.safeParse(clean);
    if (!result.success) {
      errors.push({
        url: raw.product_url,
        stage: "validate",
        reason: schemaFailureReasons(result.error).join("; "),
        at: new Date().toISOString(),
      });
      continue;
    }

    if (valid.has(clean.product_url)) {
      duplicatesRemoved += 1; // same book twice counts once
      continue;
    }
    valid.set(clean.product_url, result.data);
  }

  // Deterministic order → reruns produce byte-identical output files.
  const books = [...valid.values()].sort((a, b) => a.product_url.localeCompare(b.product_url));
  return { books, errors, duplicatesRemoved };
}

function writeJson(fileName, data) {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const file = path.join(OUTPUT_DIR, fileName);
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
  return path.relative(ROOT, file);
}

async function main() {
  console.log(`Stage 4: cleaning, checking and storing books from ${CONFIG.siteName}...`);
  const { pages, unique } = await crawlCatalogue();
  console.log(`catalogue_pages=${pages.length} unique_urls=${unique.length}`);

  const rawRecords = await collectRawRecords(unique);
  console.log(`detail_pages=${rawRecords.length}`);

  const { books, errors, duplicatesRemoved } = cleanCheckStore(rawRecords);
  const booksFile = writeJson("books.json", books);
  const errorsFile = writeJson("errors.json", errors);

  console.log(
    `valid=${books.length} invalid=${errors.length} duplicates_removed=${duplicatesRemoved}`
  );
  console.log(`wrote ${booksFile} (${books.length} records) and ${errorsFile} (${errors.length} entries)`);

  // Quick self-check of the checkpoint conditions:
  const allNumeric = books.every((b) => typeof b.price_gbp === "number");
  const allHttps = books.every((b) => b.product_url.startsWith("https://"));
  console.log(`self-check: ${books.length} records, all price_gbp numeric=${allNumeric}, all URLs https=${allHttps}`);
}

main().catch((err) => {
  console.error(`[FAIL] ${err.message}`);
  process.exitCode = 1;
});
