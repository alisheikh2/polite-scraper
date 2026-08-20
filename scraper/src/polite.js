/**
 * polite.js — the only module allowed to talk to the network.
 *
 * Rules of a polite guest:
 *   1. Say who you are      → honest User-Agent header on every request.
 *   2. Never wait forever   → every request has a timeout.
 *   3. Read the receipt     → only HTTP 200 counts as a fetched page.
 *   4. Go slowly            → at least CONFIG.minDelayMs between real requests.
 *   5. Fetch once, cache once → saved HTML is reused; the site feels us once.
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

/** One HTTP request with user-agent and timeout. Throws on network failure/timeout. */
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
    return { status: res.status, html };
  } catch (err) {
    if (err.name === "AbortError") {
      const e = new Error(`timeout after ${CONFIG.timeoutMs} ms`);
      e.kind = "timeout";
      throw e;
    }
    const e = new Error(`network error: ${err.message}`);
    e.kind = "network";
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetch a page politely: cache first, then one real request with delay,
 * user-agent, timeout and a status-code check. Only HTTP 200 is accepted —
 * anything else is a failed fetch, not HTML to parse.
 *
 * @param {string} url absolute URL to fetch
 * @returns {{url:string, status:number, html:string, fromCache:boolean, bytes:number, cacheFile:string}}
 */
export async function politeFetch(url) {
  const cacheFile = cacheFileFor(url);

  // 5. Fetch once, cache once.
  if (fs.existsSync(cacheFile)) {
    const html = fs.readFileSync(cacheFile, "utf8");
    stats.cacheHits += 1;
    console.log(`[CACHE HIT] ${url} · ${Buffer.byteLength(html)} bytes <- ${path.relative(ROOT, cacheFile)}`);
    return { url, status: 200, html, fromCache: true, bytes: Buffer.byteLength(html), cacheFile };
  }

  // 4. Go slowly — but only between real requests; the first one may go out at once.
  if (!firstRealRequest) await sleep(CONFIG.minDelayMs);
  firstRealRequest = false;

  // 1 + 2. Say who you are, never wait forever.
  const started = Date.now();
  const { status, html } = await requestOnce(url);
  stats.realRequests += 1;

  // 3. Read the receipt: only 200 means "here is your page".
  if (status !== 200) {
    const err = new Error(`HTTP ${status}`);
    err.kind = "http-status";
    err.status = status;
    err.url = url;
    throw err;
  }

  fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
  fs.writeFileSync(cacheFile, html);

  console.log(
    `[FETCH] ${url} -> ${status} · ${Buffer.byteLength(html)} bytes · ${Date.now() - started} ms -> ${path.relative(ROOT, cacheFile)}`
  );
  return { url, status, html, fromCache: false, bytes: Buffer.byteLength(html), cacheFile };
}

/** Last-modified time of a cached copy = when the page was really fetched (provenance). */
export function cacheFileModifiedAt(cacheFile) {
  return fs.statSync(cacheFile).mtime;
}
