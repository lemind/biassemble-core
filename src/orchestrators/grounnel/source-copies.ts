// Spec 022 — pages that carry the same text are one source, not several (D035 §2).
// Pure, deterministic, zero-LLM. Threshold from the production census in D035 §2.

import { shingles } from "./input-duplicate.js";
import { buildPassageSentences } from "./passage-sentences.js";

/** Share of the smaller page's shingles found in the larger one. Copies measured 0.6-1.0; distinct pages mostly <0.3. */
export const COPY_THRESHOLD = 0.6;

/** Too little text to tell a copy from a shared headline. */
const MIN_SHINGLES = 8;

/** Fraction of the smaller set contained in the larger. 0 when either is too small to judge. */
export function copyScore(a: Set<string>, b: Set<string>): number {
  if (a.size < MIN_SHINGLES || b.size < MIN_SHINGLES) return 0;
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  let hits = 0;
  for (const s of small) if (large.has(s)) hits++;
  return hits / small.size;
}

/** Remembers the pages kept so far for one claim; judges each page on the sentences VERIFY would read. */
export class CopyDetector {
  private readonly kept: Set<string>[] = [];

  constructor(private readonly claimText: string) {}

  /** True when this page copies one already kept; otherwise keeps it and returns false. Call in rank order. */
  isCopy(pageText: string): boolean {
    const own = shingles(buildPassageSentences(this.claimText, pageText).map((s) => s.text).join(" "));
    if (this.kept.some((k) => copyScore(own, k) >= COPY_THRESHOLD)) return true;
    this.kept.push(own);
    return false;
  }
}
