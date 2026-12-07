import { describe, it, expect } from "vitest";
import { COPY_THRESHOLD, CopyDetector, copyShare } from "../../../../src/orchestrators/grounnel/source-copies.js";
import { shingles } from "../../../../src/orchestrators/grounnel/input-duplicate.js";
import type { SearchPassage } from "../../../../src/providers/search/search-provider.js";

const page = (text: string): SearchPassage => ({ url: "https://example.com", title: "t", domain: "example.com", status: "ok", text });

// Production run, 2026-12-04: one 2004 Guardian story, also reposted by History News Network.
const CLAIM = "Barbary pirates captured hundreds of thousands of white slaves from across Europe.";
const GUARDIAN = [
  "North African pirates abducted and enslaved more than 1 million Europeans between 1530 and 1780 in a series of raids that depopulated coastal towns from Sicily to Cornwall, according to new research.",
  "Robert Davis, professor of history at Ohio State University, said the scale of white slavery had been played down by historians.",
  "His new book, Christian Slaves, Muslim Masters: White Slavery In The Mediterranean, The Barbary Coast, And Italy, 1500-1800, concluded that 1 million to 1.3 million ended up in bondage.",
].join(" ");
const REPOST = `${GUARDIAN.replace("that depopulated", "which depopulated")} Posted by the editors.`;
const WIKIPEDIA = [
  "The Barbary slave trade involved the capture of an estimated 1.25 million Europeans and selling them at slave markets in the largely independent Ottoman Barbary states of North Africa.",
  "European civilians were captured by Barbary corsairs in slave raids on ships and by raids on coastal towns from Italy to Ireland, as far north as Iceland.",
  "These figures are disputed and have been questioned by other historians who estimate far lower numbers of captives over the period.",
].join(" ");

// A fact-check that quotes the story in full and adds its own rebuttal.
const FACT_CHECK = `${GUARDIAN} Other historians say these figures are far too high and rest on a single extrapolation. They estimate a much smaller number of captives over the whole period, based on port and ransom records. The original estimate assumed the capture rate stayed constant for two and a half centuries.`;

describe("copyShare", () => {
  it("is high for a repost and low for an independent page on the same subject", () => {
    expect(copyShare(shingles(REPOST), shingles(GUARDIAN))).toBeGreaterThanOrEqual(COPY_THRESHOLD);
    expect(copyShare(shingles(WIKIPEDIA), shingles(GUARDIAN))).toBeLessThan(0.3);
  });

  it("is directional: a page that adds its own text is not a copy of the page it quotes", () => {
    expect(copyShare(shingles(GUARDIAN), shingles(FACT_CHECK))).toBe(1);
    expect(copyShare(shingles(FACT_CHECK), shingles(GUARDIAN))).toBeLessThan(COPY_THRESHOLD);
  });

  it("is 0 when either side is too short to judge", () => {
    expect(copyShare(shingles("Barbary pirates took captives"), shingles(GUARDIAN))).toBe(0);
  });
});

describe("CopyDetector", () => {
  it("keeps the first page of a group of copies and every independent page", () => {
    const detector = new CopyDetector(CLAIM);
    expect([GUARDIAN, REPOST, WIKIPEDIA, GUARDIAN].map((t) => detector.isCopy(page(t)))).toEqual([false, true, false, true]);
  });

  it("keeps a rebuttal that quotes an earlier page and adds its own text", () => {
    const detector = new CopyDetector(CLAIM);
    expect([GUARDIAN, FACT_CHECK].map((t) => detector.isCopy(page(t)))).toEqual([false, false]);
  });

  it("keeps a page too short to compare", () => {
    const detector = new CopyDetector(CLAIM);
    expect(detector.isCopy(page("Barbary pirates."))).toBe(false);
    expect(detector.isCopy(page("Barbary pirates."))).toBe(false);
  });

  it("a page kept without checking still makes a later copy of it a copy", () => {
    const detector = new CopyDetector(CLAIM);
    detector.keep(page(GUARDIAN));
    expect(detector.isCopy(page(REPOST))).toBe(true);
  });
});
