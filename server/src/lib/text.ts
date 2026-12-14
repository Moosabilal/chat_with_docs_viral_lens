/** Text helpers shared by ingestion, retrieval and answer verification. */

const CHAR_MAP: Record<string, string> = {
  "‘": "'", "’": "'", "‚": "'", "“": '"', "”": '"', "„": '"',
  "–": "-", "—": "-", "−": "-", "‑": "-",
  "‹": "<", "›": ">", "＜": "<", "＞": ">", " ": " ",
};
const DROP = /[​-‏⁠﻿­]/;

/**
 * Lower-cases, folds quotes/dashes, drops zero-width characters and collapses whitespace.
 * `map[i]` is the index in the original string of normalised char `i`, so a match can be
 * projected back to the original text (that's how we highlight the cited passage).
 */
export function normalizeForMatch(s: string): { norm: string; map: number[] } {
  let norm = "";
  const map: number[] = [];
  let lastSpace = true;
  for (let i = 0; i < s.length; i++) {
    let ch = s[i]!;
    if (DROP.test(ch)) continue;
    ch = CHAR_MAP[ch] ?? ch;
    if (/\s/.test(ch)) {
      if (lastSpace) continue;
      norm += " ";
      map.push(i);
      lastSpace = true;
      continue;
    }
    lastSpace = false;
    for (const c of ch.toLowerCase()) {
      norm += c;
      map.push(i);
    }
  }
  if (norm.endsWith(" ")) {
    norm = norm.slice(0, -1);
    map.pop();
  }
  return { norm, map };
}

const MIN_QUOTE = 8;

/**
 * Finds `quote` inside `text` ignoring case, whitespace and typographic differences.
 * A quote may use "..." to skip text; every part must appear, in order.
 * Returns offsets into the ORIGINAL `text`, or null if the quote is not really there.
 */
export function findQuote(text: string, quote: string): { start: number; end: number } | null {
  const q = quote.trim().replace(/^["'“”]+|["'“”]+$/g, "");
  const parts = q
    .split(/\.\.\.|…/)
    .map((p) => normalizeForMatch(p).norm)
    .filter((p) => p.length > 0);
  if (parts.length === 0 || parts.every((p) => p.length < MIN_QUOTE)) return null;

  const { norm, map } = normalizeForMatch(text);
  let from = 0;
  let first = -1;
  let lastEnd = -1;
  for (const part of parts) {
    if (part.length < 3) continue;
    const idx = norm.indexOf(part, from);
    if (idx === -1) return null;
    if (first === -1) first = idx;
    lastEnd = idx + part.length;
    from = lastEnd;
  }
  if (first === -1) return null;
  const start = map[first]!;
  const end = (map[lastEnd - 1] ?? text.length - 1) + 1;
  return { start, end };
}

const STOP = new Set(
  ("a an and are as at be been but by can could did do does for from had has have he her his how i if in into is it its " +
    "me my no not of on or our she should so than that the their them then there these they this those to us was we were " +
    "what when where which who whom why will with would you your about any all also am between during each few more most " +
    "other some such only own same too very s t just up out over under again further once here both")
    .split(" "),
);

/** Cheap English stemmer: strip a plural "s", then cut to 6 chars so terminate/termination/terminated collide. */
function stem(w: string): string {
  if (/\d/.test(w)) return w;
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) w = w.slice(0, -1);
  return w.length > 6 ? w.slice(0, 6) : w;
}

export function tokenize(s: string, { keepStop = false } = {}): string[] {
  const out: string[] = [];
  for (const m of s.toLowerCase().matchAll(/[\p{L}\p{N}]+/gu)) {
    const w = m[0];
    if (!keepStop && STOP.has(w)) continue;
    out.push(stem(w));
  }
  return out;
}

/** Numbers as comparable strings: "1,250.50" -> "1250.50". Single-digit integers are ignored (too common to verify). */
export function numbersIn(s: string, { includeSmall = false } = {}): string[] {
  const out: string[] = [];
  for (const m of s.matchAll(/\d[\d,]*(?:\.\d+)?/g)) {
    const n = m[0].replace(/,/g, "");
    if (!includeSmall && /^\d$/.test(n)) continue;
    out.push(n);
  }
  return out;
}

export function splitSentences(s: string): string[] {
  return s
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"'(\[*])|\n+/)
    .map((x) => x.trim())
    .filter(Boolean);
}

/** Strip characters that could break out of an XML-ish attribute or tag when we embed user-controlled strings in prompts. */
export function safeAttr(s: string, max = 120): string {
  return s.replace(/[\u0000-\u001f"<>&]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

/** Neutralise anything in document text that looks like our own prompt delimiters. Matching undoes this (see CHAR_MAP). */
export function defang(s: string): string {
  return s.replace(/<(\/?)(source|sources|question|conversation|instructions?|system)\b/gi, "‹$1$2");
}

export function truncateAtWord(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const sp = cut.lastIndexOf(" ");
  return (sp > max * 0.6 ? cut.slice(0, sp) : cut) + "…";
}
