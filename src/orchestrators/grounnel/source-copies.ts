// Spec 022 — pages that carry the same text are one source, not several (D035 §2).
// Pure, deterministic, zero-LLM. Threshold from the production census in D035 §2.

import { shingles } from "./input-duplicate.js";
import { buildPassageSentences } from "./passage-sentences.js";

/** A page is a copy when at least this share of its own text is already in a kept page; a page adding 20%+ stays (D035 §2). */
export const COPY_THRESHOLD = 0.8;

/** Too little text to tell a copy from a shared headline. */
const MIN_SHINGLES = 8;

/** Share of `page` already in `kept`. Directional: a page that adds its own text (a rebuttal quoting a hoax) scores low. */
export function copyShare(page: Set<string>, kept: Set<string>): number {
  if (page.size < MIN_SHINGLES || kept.size < MIN_SHINGLES) return 0;
  let hits = 0;
  for (const s of page) if (kept.has(s)) hits++;
  return hits / page.size;
}

/** Remembers the pages kept so far for one claim; judges each page on the sentences VERIFY would read. */
export class CopyDetector {
  private readonly kept: Set<string>[] = [];

  constructor(private readonly claimText: string) {}

  /** True when this page copies one already kept; otherwise keeps it and returns false. Call in rank order. */
  isCopy(pageText: string): boolean {
    const own = shingles(buildPassageSentences(this.claimText, pageText).map((s) => s.text).join(" "));
    if (this.kept.some((k) => copyShare(own, k) >= COPY_THRESHOLD)) return true;
    this.kept.push(own);
    return false;
  }
}
