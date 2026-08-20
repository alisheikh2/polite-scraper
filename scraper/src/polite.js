/**
 * polite.js — the only module allowed to talk to the network.
 *
 * Rules of a polite guest:
 *   1. Say who you are      → honest User-Agent header on every request.
 *   2. Never wait forever   → every request has a timeout.
 *   3. Read the receipt     → only HTTP 200 counts as a fetched page.
 *   4. Go slowly            → at least CONFIG.minDelayMs between real requests.
 *   5. Fetch once, cache once → saved HTML is reused; the site feels us once.
 *   6. Retry like a guest   → one retry after a timeout/5xx; NEVER retry a
 *      404 (asking again will not create the page) or a 403 (the site said
 *      no — asking again is how a polite robot becomes a pest).
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CONFIG } from "./config.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CACHE_DIR = path.join(ROOT, CONFIG.cacheDir);

/** Counters for the end-of-run report. */
export const stats = {
  realRequests: 0,
  cacheHits: 0,
  retries: 0,
};

/** Error with a machine-readable kind so callers can decide what to do. */
export class FetchError extends Error {
  constructor(message, { kind, status, url }) {
    super(message);
    this.name = "FetchError";
    this.kind = kind; // "http-status" | "timeout" | "network"
    this.status = status ?? null;
    this.url = url;
  }
}

/** Should we spend one more attempt on this failure? */
function isRetryable(err) {
  if (err.kind === "timeout" || err.kind === "network") return true;
  if (err.kind === "http-status") return err.status >= 500; // server errors only
  return false; // 404 / 403 / other 4xx: never retry
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let firstRealRequest = true;

/**
 * Derive a stable, human-readable cache filename for an absolute URL.
 *   .../catalogue/page-1.html                  → cache/catalogue-page-1.html
 *   .../catalogue/a-light-in-the-attic_1000/…  → cache/books/a-light-in-the-attic_1000.html
 */
export function cacheFileFor(url) {
  const { pathname } = new URL(url);
  const parts = pathname.split("/").filter(Boolean);
  let subDir = "";
  let name;
  if (parts.length >= 2 && parts[parts.length - 1] === "index.html") {
    // Book detail page: use the book slug, e.g. "a-light-in-the-attic_1000".
    subDir = "books";
    name = `${parts[parts.length - 2]}.html`;
  } else {
    // Catalogue page: keep the exact name demanded by the assignment.
    name = parts[parts.length - 1];
    if (/^page-\d+\.html$/.test(name)) name = `catalogue-${name}`;
  }
  name = name.replace(/[^a-zA-Z0-9._-]/g, "_");
  return path.join(CACHE_DIR, subDir, name);
}

/** One HTTP request with user-agent and timeout. Throws FetchError on failure. */
async function requestOnce(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CONFIG.timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": CONFIG.userAgent, Accept: "text/html" },
      redirect: "follow",
      signal: controller.signal,
    });
    const html = await res.text();
    if (res.status !== 200) {
      throw new FetchError(`HTTP ${res.status}`, { kind: "http-status", status: res.status, url });
    }
    return html;
  } catch (err) {
    if (err instanceof FetchError) throw err;
    if (err.name === "AbortError") {
      throw new FetchError(`timeout after ${CONFIG.timeoutMs} ms`, { kind: "timeout", url });
    }
    throw new FetchError(`network error: ${err.message}`, { kind: "network", url });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetch a page politely: cache first, then a real request with delay,
 * user-agent, timeout and a status-code check — with ONE retry for
 * retryable failures only.
 *
 * @param {string} url absolute URL to fetch
 * @returns {{url:string, status:number, html:string, fromCache:boolean, bytes:number, cacheFile:string}}
 * @throws {FetchError} when the page cannot be fetched
 */
export async function politeFetch(url) {
  const cacheFile = cacheFileFor(url);

  // 5. Fetch once, cache once. Cache hits need no delay — they never leave the computer.
  if (fs.existsSync(cacheFile)) {
    const html = fs.readFileSync(cacheFile, "utf8");
    stats.cacheHits += 1;
    console.log(`[CACHE HIT] ${url} · ${Buffer.byteLength(html)} bytes <- ${path.relative(ROOT, cacheFile)}`);
    return { url, status: 200, html, fromCache: true, bytes: Buffer.byteLength(html), cacheFile };
  }

  const maxAttempts = 2; // initial try + one retry
  let lastError = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    // 4. Go slowly between real requests; the very first one may go out at once.
    if (!firstRealRequest) await sleep(CONFIG.minDelayMs);
    firstRealRequest = false;

    const started = Date.now();
    try {
      // 1 + 2. Say who you are, never wait forever.
      const html = await requestOnce(url);
      stats.realRequests += 1;

      // 3. Read the receipt: only 200 reaches this point.
      fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
      fs.writeFileSync(cacheFile, html);
      console.log(
        `[FETCH] ${url} -> 200 · ${Buffer.byteLength(html)} bytes · ${Date.now() - started} ms` +
          `${attempt > 1 ? ` · attempt ${attempt}` : ""} -> ${path.relative(ROOT, cacheFile)}`
      );
      return { url, status: 200, html, fromCache: false, bytes: Buffer.byteLength(html), cacheFile };
    } catch (err) {
      stats.realRequests += 1;
      lastError = err;
      // 6. Retry once — and only when retrying makes sense.
      if (attempt < maxAttempts && isRetryable(err)) {
        stats.retries += 1;
        console.log(`[RETRY] ${url} failed (${err.message}); waiting ${CONFIG.retryWaitMs} ms, then attempt 2 of ${maxAttempts}`);
        await sleep(CONFIG.retryWaitMs);
        continue;
      }
      break;
    }
  }

  throw lastError;
}

/** Last-modified time of a cached copy = when the page was really fetched (provenance). */
export function cacheFileModifiedAt(cacheFile) {
  return fs.statSync(cacheFile).mtime;
}
