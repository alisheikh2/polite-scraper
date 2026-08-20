# The polite scraper (W5 · A9)

A small, polite scraping pipeline in **JavaScript (Node.js)**: it downloads the first **3 catalogue pages** of [Books to Scrape](https://books.toscrape.com), visits all **60 book pages**, turns messy HTML into clean, schema-checked JSON, survives a broken page without crashing, and writes an honest run report at the end of every run.

Built for **FlyRank Internship · Backend Track · Week 5 · Assignment A9**.

> This README grows stage by stage together with the code. It is finished in Stage 6.

## Target classification (Stage 0)

Before writing any request code, the target was classified — check before you collect.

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

## Project layout

```
scraper/
├── README.md           ← this file
├── .gitignore          ← node_modules/ and cache/ stay out of git
├── package.json
├── src/
│   └── index.js        ← entry point (grows one stage at a time)
├── cache/              ← saved HTML copies (gitignored; the site should feel us once)
└── output/             ← books.json, errors.json, run-report.json
```

## Current status

- [x] Stage 0 — classify scraping target
- [ ] Stage 1 — fetch once, cache once
- [ ] Stage 2 — find all three pages
- [ ] Stage 3 — extract the raw records
- [ ] Stage 4 — clean it, check it, store it
- [ ] Stage 5 — one bad page must not kill the run
- [ ] Stage 6 — publish the evidence
