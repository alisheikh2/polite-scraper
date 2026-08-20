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

/** Collapse whitespace runs ("In stock\n\n   (22 available)") into single spaces. */
const tidy = (text) => text.replace(/\s+/g, " ").trim();

/**
 * Extract ONE raw record from a book detail page.
 * All selectors are scoped to the product area (article.product_page), so a
 * second price or title somewhere else on the page can never sneak in.
 *
 * Some books have no description — we store null and never invent text.
 *
 * @param {string} html raw HTML of the detail page
 * @param {object} ctx { productUrl, sourcePage, fetchedAt }
 * @returns raw record with exactly eight keys
 */
export function extractBookRecord(html, { productUrl, sourcePage, fetchedAt }) {
  const $ = cheerio.load(html);
  const product = $("article.product_page"); // the product area, not the whole document

  const title = tidy(product.find("h1").first().text());
  const priceText = tidy(product.find(".product_main p.price_color").first().text());
  const availabilityText = tidy(product.find(".product_main p.availability").first().text());

  // The rating lives in a second CSS class: <p class="star-rating Three">.
  let ratingText = null;
  const ratingClasses = product.find("p.star-rating").first().attr("class");
  if (ratingClasses) {
    ratingText = ratingClasses.split(/\s+/).find((c) => c !== "star-rating") ?? null;
  }

  // The description paragraph follows the #product_description header.
  // Missing on some books → null.
  const descEl = $("#product_description").next("p");
  const description = descEl.length > 0 ? tidy(descEl.first().text()) : null;

  return {
    title,
    product_url: productUrl,
    price_text: priceText,
    availability_text: availabilityText,
    rating_text: ratingText,
    description,
    source_page: sourcePage,
    fetched_at: fetchedAt,
  };
}
