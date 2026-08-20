/**
 * Central configuration for the polite scraper.
 * Every politeness rule lives here so it can be read (and audited) in one place.
 */

export const CONFIG = {
  /** The only site this scraper touches — a public practice sandbox. */
  siteName: "Books to Scrape",
  baseUrl: "https://books.toscrape.com/",
  /** First catalogue page; the scraper then follows the site's own "next" links. */
  startUrl: "https://books.toscrape.com/catalogue/page-1.html",
  /** Scope: exactly the first 3 catalogue pages (60 books), never more. */
  maxCataloguePages: 3,

  /**
   * Honest user-agent: names the software and links to the repo, so a site
   * owner who sees the request in their logs can find out who we are.
   * Update the repo URL when you publish yours.
   */
  userAgent:
    "FlyRankInternship-A9/1.0 (+https://github.com/flyrank-intern/w5-polite-scraper)",

  /** A request must give up after this long — never wait forever. */
  timeoutMs: 10_000,

  /**
   * Minimum wait between two REAL requests to the site.
   * The assignment requires at least 500 ms; 600 ms leaves margin.
   * Cache hits need no delay — they never leave the computer.
   */
  minDelayMs: 600,

  /** Wait before the one allowed retry (after a timeout or a 5xx). */
  retryWaitMs: 1_000,

  /** Where fetched HTML is cached (gitignored). */
  cacheDir: "cache",

  /** Where validated output lands (committed as sample output). */
  outputDir: "output",
};
