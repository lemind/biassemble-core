// Spec 022 — pages that carry the same text are one source, not several (D035 §2).
// Pure, deterministic, zero-LLM. Threshold from the production census in D035 §2.

import { containment, MIN_SHINGLES, shingles } from "./input-duplicate.js";
import { buildPassageSentences } from "./passage-sentences.js";
import type { SearchPassage } from "../../providers/search/search-provider.js";

/** A page is a copy when at least this share of its own text is already in a kept page; a page adding 20%+ stays (D035 §2). */
export const COPY_THRESHOLD = 0.8;

/** Share of `page` already in `kept`. Directional: a page that adds its own text (a rebuttal quoting a hoax) scores low. */
export function copyShare(page: Set<string>, kept: Set<string>): number {
  if (page.size < MIN_SHINGLES || kept.size < MIN_SHINGLES) return 0;
  return containment(page, kept);
}

// A carried page is the same object every tier; built once, not re-split per tier. Pools are per claim.
const relevantShingles = new WeakMap<SearchPassage, Set<string>>();

/** Remembers the pages kept so far for one claim; judges each page on the sentences VERIFY would read. */
export class CopyDetector {
  private readonly kept: Set<string>[] = [];

  constructor(private readonly claimText: string) {}

  /** Keeps a page without checking it: for pages already copy-filtered, such as a carried pool. */
  keep(page: SearchPassage): void {
    this.kept.push(this.shinglesOf(page));
  }

  /** True when this page copies one already kept; otherwise keeps it and returns false. */
  isCopy(page: SearchPassage): boolean {
    const own = this.shinglesOf(page);
    if (this.kept.some((k) => copyShare(own, k) >= COPY_THRESHOLD)) return true;
    this.kept.push(own);
    return false;
  }

  private shinglesOf(page: SearchPassage): Set<string> {
    let set = relevantShingles.get(page);
    if (!set) {
      set = shingles(buildPassageSentences(this.claimText, page.text ?? "").map((s) => s.text).join(" "));
      relevantShingles.set(page, set);
    }
    return set;
  }
}
