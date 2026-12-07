import { splitIntoSentences } from "./passage-sentences.js";

// Recognises a retrieved page that is a REPUBLICATION of the document under test (spec 015 T002).
// Pure, deterministic, zero-LLM. See specs/015 tasks.md for the simulation that set the threshold.
// Wired into resolveEvidence and escalateUnresolved; routes/grounnel.ts threads the input text.

/** Word-shingle width. Below 5 a shared quotation is indistinguishable from a shared document. */
const SHINGLE_K = 5;

/**
 * Fraction of the retrieved page that also appears in the input. Deliberately this direction and
 * not the reverse: stored page text is capped, so "fraction of the input reproduced" is bounded by
 * the cap and understates every score (spec 015 T002).
 *
 * Simulated separation on 221 real pages: republications 0.81-1.00, independent sources <=0.36.
 */
export const INPUT_DUPLICATE_THRESHOLD = 0.5;

/** Too short to identify a document — a few shared sentences are ordinary quotation. */
export const MIN_SHINGLES = 8;

// Every punctuation mark is a separator: "U.S." splits into two tokens (never matching "US"),
// and "market's" becomes "market s". Accepted — too few shingles to move a document-scale score.
function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
}

export function shingles(text: string, k = SHINGLE_K): Set<string> {
  const w = words(text);
  const out = new Set<string>();
  for (let i = 0; i + k <= w.length; i++) out.add(w.slice(i, i + k).join(" "));
  return out;
}

// The input is re-checked once per source, per claim, per escalation tier — re-shingling it each
// time dominated retrieval. One slot: concurrent runs thrash it back to today's cost, never wrong.
let inputCache: { text: string; set: Set<string> } | null = null;

/** Drop the retained set — the run that populated it is over. Callers must run this on every path. */
export function clearInputShingleCache(): void {
  inputCache = null;
}
function inputShingles(text: string): Set<string> {
  if (inputCache?.text === text) return inputCache.set;
  inputCache = { text, set: shingles(text) };
  return inputCache.set;
}

/** Fraction of `pageText`'s shingles that also occur in `inputText`. 0 when either is too short. */
export function inputDuplicateScore(pageText: string, inputText: string): number {
  const page = shingles(pageText);
  if (page.size < MIN_SHINGLES) return 0;
  const input = inputShingles(inputText);
  if (input.size < MIN_SHINGLES) return 0;
  return containment(page, input);
}

/** Share of `part`'s shingles also in `whole`; callers apply their own minimum sizes. */
export function containment(part: Set<string>, whole: Set<string>): number {
  if (part.size === 0) return 0;
  let hits = 0;
  for (const s of part) if (whole.has(s)) hits++;
  return hits / part.size;
}

/**
 * True when the page is substantially a copy of the input — a syndicated wire republication, an
 * essay-mill mirror, or the input's own host. Such a page corroborates nothing: it IS the claim.
 */
export function isInputDuplicate(pageText: string, inputText: string, threshold = INPUT_DUPLICATE_THRESHOLD): boolean {
  return inputDuplicateScore(pageText, inputText) >= threshold;
}

/** Spec 022 — at least this share of a cited sentence's shingles found in the input marks it as the input itself (D035 §1). */
export const INPUT_ECHO_THRESHOLD = 0.6;

/** 9 words. Shorter text (a job title, "Vienna is the capital of Austria.") is common phrasing, never an echo (D035 §1). */
const MIN_ECHO_SHINGLES = 5;

/** Whether a sentence is long enough for the echo test to judge at all. */
export function isEchoJudgeable(sentence: string): boolean {
  return shingles(sentence).size >= MIN_ECHO_SHINGLES;
}

/** A page sentence at least this much the input is removed before judging; copies measure 1.0, quoting rebuttals far lower (D035 §3). */
export const INPUT_ECHO_STRIP_THRESHOLD = 0.9;

/** Whether a sentence is the submitted text found online, which cannot corroborate it (D035 §1). */
export function echoesInput(sentence: string, inputText: string, threshold = INPUT_ECHO_THRESHOLD): boolean {
  const own = shingles(sentence);
  if (own.size < MIN_ECHO_SHINGLES) return false;
  return containment(own, inputShingles(inputText)) >= threshold;
}

/** The page without its verbatim copies of the input, so the judge reads only what the page adds (D035 §3). Unchanged text is returned as is. */
export function stripInputEchoes(pageText: string, inputText: string): string {
  const sentences = splitIntoSentences(pageText);
  const kept = sentences.filter((s) => !echoesInput(s, inputText, INPUT_ECHO_STRIP_THRESHOLD));
  return kept.length === sentences.length ? pageText : kept.join("\n");
}
