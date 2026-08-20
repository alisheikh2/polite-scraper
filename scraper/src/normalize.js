/**
 * normalize.js — turn raw scraped strings into clean values.
 * Raw strings are ingredients; the schema is the recipe.
 * The raw value and the clean value live side by side in every record.
 */

/** Thrown when a raw value cannot be cleaned into something honest. */
export class NormalizeError extends Error {
  constructor(field, value) {
    super(`cannot normalize ${field} from ${JSON.stringify(value)}`);
    this.field = field;
    this.value = value;
  }
}

/**
 * "£51.77" → 51.77 — a real number a program can sort and compare.
 * Strips the currency symbol, thousands separators and stray whitespace;
 * refuses anything that is not a finite positive amount.
 */
export function parsePriceGbp(priceText) {
  if (typeof priceText !== "string") throw new NormalizeError("price_text", priceText);
  const cleaned = priceText.replace(/[£,\s]/g, "");
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value <= 0) throw new NormalizeError("price_text", priceText);
  return Math.round(value * 100) / 100; // keep exactly two decimal places
}

const RATING_WORDS = { One: 1, Two: 2, Three: 3, Four: 4, Five: 5 };

/** "Three" → 3. The site spells ratings as words; we keep both forms. */
export function ratingWordToNumber(ratingText) {
  const rating = RATING_WORDS[ratingText];
  if (!rating) throw new NormalizeError("rating_text", ratingText);
  return rating;
}

/**
 * Clean one raw record: adds price_gbp (number) and rating (number)
 * next to their raw text siblings. Throws NormalizeError on bad input.
 */
export function normalizeRecord(raw) {
  return {
    ...raw,
    price_gbp: parsePriceGbp(raw.price_text),
    rating: ratingWordToNumber(raw.rating_text),
  };
}
