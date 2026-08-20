# The polite scraper (W5 · A9)

A small, polite scraping pipeline in **JavaScript (Node.js)**: it downloads the first **3 catalogue pages** of [Books to Scrape](https://books.toscrape.com), visits all **60 book pages**, turns messy HTML into clean, schema-checked JSON, survives a broken page without crashing, and writes an honest run report at the end of every run.

Built for **FlyRank Internship · Backend Track · Week 5 · Assignment A9** — JavaScript lane (Node.js + Cheerio + Zod).

## Quick start (one documented command)

Requirements: [Node.js](https://nodejs.org) 20+ (free, no card) and git. Then from this folder:

```bash
npm install && npm start
```

That's it. A first run politely fetches 63 pages (~1 minute, most of it deliberate waiting) and writes `output/books.json`, `output/errors.json` and `output/run-report.json`. Every later run reads from the local cache and finishes in under a second — the site feels us once.

Optional failure drill (injects one deliberately broken URL to prove a bad page cannot kill the run):

```bash
npm run drill        # same as: node src/index.js --with-broken
```

## Target classification (Stage 0)

Check before you collect — the target was classified before any request code was written.

| Question | Answer |
| --- | --- |
| Which site? | `https://books.toscrape.com` — the "Books" sandbox of the ToScrape family. |
| Why this site? | I read [toscrape.com](https://toscrape.com) with my own eyes. It says Books is *"A fictional bookstore that desperately wants to be scraped. It's a safe place for beginners learning web scraping and for developers validating their scraping technologies as well."* That sentence is the permission. A sandbox like this is the only kind of site this assignment touches. |
| How much? | The **first 3 catalogue pages only** (`page-1.html` … `page-3.html`) and the **60 book detail pages** they link to — 63 pages in total, not the full 1000-book catalogue. |
| What data? | One record per book: title, canonical product URL, price (raw text + numeric), availability text, rating, the description when one exists, plus provenance (source page + fetch time). The site contains no personal data at all. |
| Why is that appropriate? | The site explicitly exists for scraping practice, the scope is tiny (63 pages), requests go slowly (≥ 0.5 s between real requests), every request names itself with an honest user-agent, and every fetched page is cached locally so development never re-hits the server. |

### robots.txt check — requested once, 2026-08-20

Request: `GET https://books.toscrape.com/robots.txt`
Result: **HTTP 404 — no robots file found.** A missing file is not permission; it is just a missing file. I proceeded on a different basis: the site itself declares, in plain words, that it is a sandbox built to be scraped.

> **I will not reuse this code on another site without checking its rules and terms first.**

## The pipeline

Every step answers one question and leaves a proof:

| Step | Question | Proof |
| --- | --- | --- |
| Classify | May I automate this site? | The section above |
| Fetch | Did the page really arrive? | Saved HTML in `cache/` + status 200 |
| Extract | Which parts do I need? | Raw text fields, 8 keys per book |
| Normalize | How does `"£51.77"` become a number? | `price_gbp: 51.77`, absolute URLs |
| Validate | Is every record safe to store? | Zod schema; failures set aside in `errors.json` |
| Store | Can another program use this? | `output/books.json` |
| Report | Did the run actually work? | `output/run-report.json` |

```
scraper/
├── README.md
├── .gitignore          ← node_modules/ and cache/ stay out of git
├── package.json
├── src/
│   ├── index.js        ← pipeline: crawl → extract → normalize → validate → store → report
│   ├── config.js       ← every politeness rule in one auditable place
│   ├── polite.js       ← the ONLY module that touches the network
│   ├── extract.js      ← Cheerio selectors, aimed at the product area
│   ├── normalize.js    ← "£51.77" → 51.77, "Three" → 3
│   └── schema.js       ← Zod: the shape of a finished record
├── cache/              ← saved HTML copies (gitignored)
└── output/             ← books.json, errors.json, run-report.json (committed as sample output)
```

## The record schema

Every record is checked with [Zod](https://zod.dev) (`src/schema.js`) **before** it may be stored. A record that fails goes to `output/errors.json` with its reason — it never sneaks into `books.json`.

| Field | Type | Notes |
| --- | --- | --- |
| `title` | string, required | from `article.product_page h1` |
| `product_url` | absolute `https://` URL, required | the canonical URL — the record's identity |
| `price_text` | string, required | raw value kept, e.g. `"£51.77"` |
| `price_gbp` | positive number, required | cleaned value, e.g. `51.77` |
| `availability_text` | string, required | e.g. `"In stock (22 available)"` |
| `rating_text` | string, required | the site spells it: `"Three"` |
| `rating` | integer 1–5, required | cleaned value: `3` |
| `description` | string or `null`, optional | `null` when the page has none — never invented |
| `source_page` | absolute `https://` URL, required | provenance: where the fact came from |
| `fetched_at` | ISO-8601 UTC timestamp, required | provenance: when the page was really fetched |

The raw value and the clean value live side by side (`price_text` next to `price_gbp`). Records are deduplicated by canonical `product_url` and written in sorted order, so two runs produce byte-identical output: **idempotency** — running twice gives the same 60 records, never 120.

## Politeness rules (and where they live)

All in `src/config.js` / `src/polite.js` — the only module allowed to touch the network:

1. **Say who you are.** Every request sends the user-agent `FlyRankInternship-A9/1.0 (+<repo link>)` so a site owner who sees the request in their logs can find out who we are. *(Update the repo URL in `config.js` after publishing.)*
2. **Go slowly.** At least 600 ms between real requests (assignment minimum: 500 ms).
3. **Never wait forever.** Every request times out after 10 s.
4. **Read the receipt.** Only HTTP 200 counts as a fetched page; anything else is a failed fetch, not HTML to parse.
5. **Fetch once, cache once.** Every page is saved under `cache/`; while developing, we read the copy. The site feels us once.
6. **Retry like a guest.** After a timeout, network error or 5xx we wait and try exactly once more. A 404 is never retried (asking again will not create the page); a 403 is never retried (the site said no — asking again is how a polite robot becomes a pest).

## Proof — one real run report

From the fresh first run (no cache) on 2026-08-20:

```json
{
  "target": "Books to Scrape",
  "scope": "first 3 catalogue pages",
  "started_at": "2026-08-20T13:14:32.224Z",
  "finished_at": "2026-08-20T13:15:14.862Z",
  "duration_ms": 42638,
  "catalogue_pages": 3,
  "discovered_links": 60,
  "unique_book_urls": 60,
  "broken_url_injected": false,
  "pages_fetched_real": 63,
  "cache_hits": 0,
  "retries": 0,
  "valid_records": 60,
  "invalid_records": 0,
  "duplicates_removed": 0,
  "failed_pages": 0,
  "failed_page_details": [],
  "outputs": { "books": "output/books.json", "errors": "output/errors.json" }
}
```

42.6 s for 63 pages — the requests themselves are fast; most of the time is deliberate politeness waiting. The committed `output/run-report.json` is from a rerun: same 60 records, `pages_fetched_real: 0`, `cache_hits: 63`, finished in under half a second.

**Failure drill.** `npm run drill` adds one made-up URL to the list (we break things on our side only — never by hammering the real site). The run still finishes, `books.json` keeps its 60 good records, and the report shows:

```json
"broken_url_injected": true,
"pages_fetched_real": 1,
"cache_hits": 63,
"valid_records": 60,
"failed_pages": 1,
"failed_page_details": [
  {
    "url": "https://books.toscrape.com/catalogue/this-book-does-not-exist_9999/index.html",
    "stage": "fetch",
    "reason": "HTTP 404 — page does not exist; not retried",
    "at": "2026-08-20T13:15:26.959Z"
  }
]
```

## Why this needed no browser

All the data is already in the HTML the server sends — nothing on the page is rendered by JavaScript — so a headless browser would only add cost (slower, heavier, more moving parts) for exactly the same bytes.

## Ethics note (my own words)

Scraping is being a guest in someone else's building. Use an official API when one exists — it is the door the owner built for you. Never bypass logins, paywalls, or blocks: if the site says no, that is the answer. Collect only what you need, go slowly, say who you are, and stop if you are causing trouble. This assignment touches only a sandbox that exists to be scraped; the habits are meant to outlive it.

## One honest limitation

The scraper trusts the sandbox's markup: selectors are aimed at the product area but were verified against this site only. If Books to Scrape's template changes (or if a different site reuses the template), extraction can silently degrade — schema validation catches missing/wrong *values*, but only a human glancing at the output notices wrong *selectors*. Real pipelines need fixture tests and change monitoring. Also note the sandbox itself glues a truncated preview in front of some full descriptions (e.g. book `_1000`); the extractor stores what the page serves, faithfully, and does not rewrite content.
