/**
 * extract.js — Cheerio selectors for books.toscrape.com.
 *
 * Every selector aims at the PRODUCT area of the page, never at "the first
 * thing in the whole document that looks like a price/link".
 */

import * as cheerio from "cheerio";

/**
 * Read one catalogue page and return the book links found on it.
 * Links on this site are RELATIVE (e.g. "a-light-in-the-attic_1000/index.html"),
 * so each one is resolved to an absolute URL with the platform's URL tools —
 * never by gluing strings together.
 *
 * @param {string} html raw HTML of the catalogue page
 * @param {string} pageUrl absolute URL the HTML came from (base for resolution)
 * @returns {string[]} absolute book URLs, in page order
 */
export function extractBookLinks(html, pageUrl) {
  const $ = cheerio.load(html);
  const links = [];
  // The product area of a catalogue page: one <article class="product_pod"> per book,
  // with the link inside <h3><a href="...">.
  $("article.product_pod h3 a").each((_i, el) => {
    const href = $(el).attr("href");
    if (href) links.push(new URL(href, pageUrl).href);
  });
  return links;
}

/**
 * Follow the catalogue's OWN "next" link — let the site tell us what the pages are.
 * @returns {string|null} absolute URL of the next catalogue page, or null when done
 */
export function extractNextPageUrl(html, pageUrl) {
  const $ = cheerio.load(html);
  const href = $("li.next a").attr("href");
  return href ? new URL(href, pageUrl).href : null;
}
