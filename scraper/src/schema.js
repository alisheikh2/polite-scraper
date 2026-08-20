/**
 * schema.js — the shape of a finished record, written down once with Zod.
 * Trust nothing you scraped: every record is checked against this schema
 * BEFORE it may be stored. A failing record goes to errors.json, never
 * sneaks into books.json.
 */

import { z } from "zod";

const httpsUrl = z.string().url().regex(/^https:\/\//, "must be an absolute https:// URL");

/** ISO-8601 UTC timestamp, e.g. "2026-08-20T13:08:42.738Z" (provenance). */
const isoUtc = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/, "must be an ISO-8601 UTC timestamp");

export const BookRecordSchema = z.object({
  // ---- the eight raw fields -------------------------------------------------
  title: z.string().min(1),
  product_url: httpsUrl, // canonical URL — the record's identity
  price_text: z.string().min(1), // raw value kept alongside the clean one
  availability_text: z.string().min(1),
  rating_text: z.string().min(1),
  description: z.string().min(1).nullable(), // some books have none — null, never invented
  source_page: httpsUrl, // provenance: where the fact came from
  fetched_at: isoUtc, // provenance: when the fact came from

  // ---- cleaned values -------------------------------------------------------
  price_gbp: z.number().positive(), // "£51.77" → 51.77
  rating: z.number().int().min(1).max(5), // "Three" → 3
});

/** Human-readable list of every reason a record failed the schema. */
export function schemaFailureReasons(zodError) {
  return zodError.issues.map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`);
}
