import { describe, it, expect } from "vitest";
import { COPY_THRESHOLD, CopyDetector, copyScore } from "../../../../src/orchestrators/grounnel/source-copies.js";
import { shingles } from "../../../../src/orchestrators/grounnel/input-duplicate.js";

// Production run, 2026-12-04: one 2004 Guardian story, also reposted by History News Network.
const CLAIM = "Barbary pirates captured hundreds of thousands of white slaves from across Europe.";
const GUARDIAN = [
  "North African pirates abducted and enslaved more than 1 million Europeans between 1530 and 1780 in a series of raids that depopulated coastal towns from Sicily to Cornwall, according to new research.",
  "Robert Davis, professor of history at Ohio State University, said the scale of white slavery had been played down by historians.",
  "His new book, Christian Slaves, Muslim Masters: White Slavery In The Mediterranean, The Barbary Coast, And Italy, 1500-1800, concluded that 1 million to 1.3 million ended up in bondage.",
].join(" ");
const REPOST = `Historian claims in new book. ${GUARDIAN.replace("that depopulated", "which depopulated").replace("1.3 million", "1.25 million")} Posted by the editors.`;
const WIKIPEDIA = [
  "The Barbary slave trade involved the capture of an estimated 1.25 million Europeans and selling them at slave markets in the largely independent Ottoman Barbary states of North Africa.",
  "European civilians were captured by Barbary corsairs in slave raids on ships and by raids on coastal towns from Italy to Ireland, as far north as Iceland.",
  "These figures are disputed and have been questioned by other historians who estimate far lower numbers of captives over the period.",
].join(" ");

describe("copyScore", () => {
  it("is high for a repost and low for an independent page on the same subject", () => {
    expect(copyScore(shingles(GUARDIAN), shingles(REPOST))).toBeGreaterThanOrEqual(COPY_THRESHOLD);
    expect(copyScore(shingles(GUARDIAN), shingles(WIKIPEDIA))).toBeLessThan(0.3);
  });

  it("is symmetric and 0 when either side is too short to judge", () => {
    expect(copyScore(shingles(REPOST), shingles(GUARDIAN))).toBe(copyScore(shingles(GUARDIAN), shingles(REPOST)));
    expect(copyScore(shingles("Barbary pirates took captives"), shingles(GUARDIAN))).toBe(0);
  });
});

describe("CopyDetector", () => {
  it("keeps the first page of a group of copies and every independent page", () => {
    const detector = new CopyDetector(CLAIM);
    expect([GUARDIAN, REPOST, WIKIPEDIA, GUARDIAN].map((t) => detector.isCopy(t))).toEqual([false, true, false, true]);
  });

  it("keeps a page too short to compare", () => {
    const detector = new CopyDetector(CLAIM);
    expect(detector.isCopy("Barbary pirates.")).toBe(false);
    expect(detector.isCopy("Barbary pirates.")).toBe(false);
  });
});
