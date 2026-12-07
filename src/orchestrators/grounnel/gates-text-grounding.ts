// Text-grounding gates — read VERIFY's evidence/reason directly, no numeric/date logic (D031 split, pure move). See gates.ts for the public barrel.

import { CONTRADICTION_LANGUAGE_RE, NEGATED_CONTRADICTION_RE } from "../audit/verify-reconcilers.js";
import { extractKeyTerms, scoreKeyTermMatches } from "../../lib/claim-terms.js";
import { containsNegationCue, type Verdict } from "./gates-shared.js";
import { echoesInput, isEchoJudgeable } from "./input-duplicate.js";

export interface ReasonConsistencyInput {
  verdict: Verdict;
  reason: string | null;
  claimText: string;
}

export interface ReasonConsistencyResult {
  verdict: Verdict;
  overridden: boolean;
  // Machine-readable code for why this gate acted — null when overridden is false (D023 §5).
  reason: "contradiction_language_in_model_reason" | null;
}

/** Forces `contradicted` when the model's own reason asserts a contradiction but the verdict doesn't. `unverifiable` excluded (D026 §22) — it's a CONFIDENCE downgrade. */
export function applyReasonConsistencyGate(input: ReasonConsistencyInput): ReasonConsistencyResult {
  if (input.verdict === "contradicted" || input.verdict === "unverifiable" || !input.reason) {
    return { verdict: input.verdict, overridden: false, reason: null };
  }
  // D032 §9/§3k — abstain on a negated claim; presence-only, a known coarser check than the
  // position-scoped gates (accepted tradeoff, see ADR §9c and containsNegationCue's own comment).
  if (containsNegationCue(input.claimText)) {
    return { verdict: input.verdict, overridden: false, reason: null };
  }
  if (!CONTRADICTION_LANGUAGE_RE.test(input.reason) || NEGATED_CONTRADICTION_RE.test(input.reason)) {
    return { verdict: input.verdict, overridden: false, reason: null };
  }
  return { verdict: "contradicted", overridden: true, reason: "contradiction_language_in_model_reason" };
}

export interface ImplicitNegationInput {
  verdict: Verdict;
  reason: string | null;
  claimText: string;
  passageText: string;
}

export interface ImplicitNegationResult {
  verdict: Verdict;
  overridden: boolean;
  reason: "bare_negation_matched" | null;
}

// Bare "X, not Y" correction with no contradiction verb (D022 §2, g05). Y must be capitalized so the match stops at the entity, not trailing lowercase words.
const IMPLICIT_NEGATION_RE = /,\s*not\s+(?:the\s+)?([A-Z][\w'-]*(?:\s+[A-Z][\w'-]*){0,2})/;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Case A gate (D022 §4) — bare "X, not Y" negation applyReasonConsistencyGate misses. Condition 3 trades recall for precision by design. */
export function applyImplicitNegationGate(input: ImplicitNegationInput): ImplicitNegationResult {
  // Only "unsupported" is in scope — the other verdicts either already cover this or shouldn't be overridden (D022 §4).
  if (input.verdict !== "unsupported" || !input.reason) {
    return { verdict: input.verdict, overridden: false, reason: null };
  }

  const match = IMPLICIT_NEGATION_RE.exec(input.reason);
  if (!match) return { verdict: input.verdict, overridden: false, reason: null };

  const y = match[1]!.trim().toLowerCase().replace(/\s+/g, " ");
  const yInClaim = new RegExp(`\\b${escapeRegExp(y)}\\b`, "i").test(input.claimText);
  if (!yInClaim) return { verdict: input.verdict, overridden: false, reason: null };

  // Y's own words are excluded individually, not as one string — a multi-word Y must not double as the second entity condition 3 requires.
  const yWords = new Set(y.split(/\s+/));
  const passageLower = input.passageText.toLowerCase();
  const hasSecondEntity = extractKeyTerms(input.claimText)
    .filter((term) => !yWords.has(term))
    .some((term) => passageLower.includes(term));
  if (!hasSecondEntity) return { verdict: input.verdict, overridden: false, reason: null };

  return { verdict: "contradicted", overridden: true, reason: "bare_negation_matched" };
}

// Also strips smart quotes/dashes (’‘“”–—) — LLM JSON output commonly straightens these even
// when quoting "verbatim" from web prose that renders them typographically.
const PUNCTUATION_RE = /[.,!?;:"'()‘’“”–—]/g;

/** Exact substring after whitespace/punctuation normalization only — never fuzzy/semantic (D019 §2). */
function normalizeForSubstringCheck(text: string): string {
  return text.toLowerCase().replace(PUNCTUATION_RE, "").replace(/\s+/g, " ").trim();
}

// Model sometimes joins two real, non-adjacent excerpts with "..." (g04) — split on it, not just strip it, so each fragment can be checked independently.
const EVIDENCE_ELLIPSIS_RE = /\.{3,}|…/g;

/** Every fragment (split on an ellipsis) must independently be a real, contiguous substring — still rejects a fabricated fragment, just allows a non-contiguous multi-excerpt span (D019 §2). */
export function evidenceMatchesPassage(evidence: string, passageText: string): boolean {
  const normalizedPassage = normalizeForSubstringCheck(passageText);
  const fragments = evidence
    .split(EVIDENCE_ELLIPSIS_RE)
    .map((f) => normalizeForSubstringCheck(f))
    .filter((f) => f.length > 0);
  return fragments.length > 0 && fragments.every((f) => normalizedPassage.includes(f));
}

export interface CounterfactIgnoredInput {
  verdict: Verdict;
  /** Batched LLM classifier result — see D025 §2 for what feeds this and why it can be null. */
  reasonSupportsVerdict: boolean | null;
}

export interface CounterfactIgnoredResult {
  flagged: boolean;
  reason: "counterfact_ignored" | null;
}

/** Gate #5 (D025 §2) — flags only, never changes verdict itself, unlike gates #1-4. */
export function applyCounterfactIgnoredGate(input: CounterfactIgnoredInput): CounterfactIgnoredResult {
  // Reviewed finding: stated positively — flag only on an explicit "no", not on null/true.
  if (input.verdict !== "contradicted" && input.reasonSupportsVerdict === false) {
    return { flagged: true, reason: "counterfact_ignored" };
  }
  return { flagged: false, reason: null };
}

export type InstanceAttribution = "same" | "different" | "absent" | "conflict";

export interface InstanceAttributionInput {
  verdict: Verdict;
  claimText: string;
  /** Batched passage-grounded checker result; null when it did not run or failed (fail-open, D025 §2 convention). */
  attribution: InstanceAttribution | null;
}

export interface InstanceAttributionResult {
  verdict: Verdict;
  overridden: boolean;
  reason: "instance_attribution_mismatch" | "instance_attribution_conflict" | null;
}

/** Spec 013 T21 — the passages named a different member than the claim selects. `conflict` only downgrades: disagreeing sources are not a falsehood finding (Cardinal Rule). */
export function applyInstanceAttributionGate(input: InstanceAttributionInput): InstanceAttributionResult {
  const noop = { verdict: input.verdict, overridden: false, reason: null } as const;
  // `unverifiable` excluded as a CONFIDENCE downgrade, same as the sibling reason gates (D026 §22).
  if (input.attribution === null || input.verdict === "contradicted" || input.verdict === "unverifiable" || input.verdict === "excluded") return noop;
  // Abstain on a negated claim, same guard reason_consistency/reason_ordinal carry (D032 §9): the
  // checker is asked about the fact, not its polarity, so "did NOT cover 852 feet" inverts the answer.
  if (containsNegationCue(input.claimText)) return noop;
  if (input.attribution === "different") {
    return { verdict: "contradicted", overridden: true, reason: "instance_attribution_mismatch" };
  }
  if (input.attribution === "conflict" && (input.verdict === "supported" || input.verdict === "partially_supported")) {
    return { verdict: "unverifiable", overridden: true, reason: "instance_attribution_conflict" };
  }
  return noop;
}

export interface ClaimReasonOverlapInput {
  verdict: Verdict;
  reason: string | null;
  claimText: string;
}

export interface ClaimReasonOverlapResult {
  verdict: Verdict;
  overridden: boolean;
  reason: "claim_reason_no_overlap" | null;
}

/** Gate #1b — cross-claim contamination backstop: a batched VERIFY call answering one claim with another's reasoning still passes gate #1's grounding check. Reuses extractKeyTerms (D026 §6). */
export function applyClaimReasonOverlapGate(input: ClaimReasonOverlapInput): ClaimReasonOverlapResult {
  if (input.verdict !== "contradicted" || !input.reason) {
    return { verdict: input.verdict, overridden: false, reason: null };
  }
  const terms = extractKeyTerms(input.claimText);
  if (terms.length === 0) return { verdict: input.verdict, overridden: false, reason: null };
  if (scoreKeyTermMatches(terms, input.reason) > 0) {
    return { verdict: input.verdict, overridden: false, reason: null };
  }
  return { verdict: "unsupported", overridden: true, reason: "claim_reason_no_overlap" };
}

export interface GateOneInput {
  verdict: Verdict;
  evidence: string | null;
  passageText: string;
}

export interface GateOneResult {
  verdict: Verdict;
  evidence: string | null;
  overridden: boolean;
  // Downgrade-only: "evidence_null" (no evidence given) vs "evidence_not_grounded" (D023 §5).
  reason: "evidence_null" | "evidence_not_grounded" | null;
}

/** The evidence floor itself: a verdict it applies to must cite evidence grounded in the passage. */
function evidenceFloorGate(input: GateOneInput, appliesTo: readonly string[]): GateOneResult {
  if (!appliesTo.includes(input.verdict)) {
    return { verdict: input.verdict, evidence: input.evidence, overridden: false, reason: null };
  }
  // Trimmed, not just truthy — a whitespace-only string is truthy but carries no real content.
  const hasContent = !!input.evidence?.trim();
  if (hasContent && evidenceMatchesPassage(input.evidence!, input.passageText)) {
    return { verdict: input.verdict, evidence: input.evidence, overridden: false, reason: null };
  }
  return {
    verdict: "unsupported",
    evidence: null,
    overridden: true,
    reason: hasContent ? "evidence_not_grounded" : "evidence_null",
  };
}

/** Gate #1 — contradiction evidence gate (D019 §2, tasks.md T003). Only fires on `contradicted`. */
export function applyContradictionEvidenceGate(input: GateOneInput): GateOneResult {
  return evidenceFloorGate(input, ["contradicted"]);
}

/** Affirmation evidence floor (spec 015 G2) — same floor, affirmative verdicts. VERIFY's own
 * EVIDENCE rule requires citations for these; 330 of 5,979 shipped without any. */
export function applyAffirmationEvidenceGate(input: GateOneInput): GateOneResult {
  return evidenceFloorGate(input, ["supported", "partially_supported"]);
}

export interface AcronymPresenceInput {
  verdict: Verdict;
  claimText: string;
  passageText: string;
}

export interface AcronymPresenceResult {
  verdict: Verdict;
  overridden: boolean;
  reason: "acronym_absent_from_passages" | null;
}

// An all-caps token (hyphen/& allowed, optional plural "s"); Unicode-aware edges so "ŠKODA" isn't read as "KODA".
const ACRONYM_RE = /(?<![\p{L}\p{N}])([A-Z][A-Z0-9&-]*[A-Z0-9])s?(?![\p{L}\p{N}])/gu;
const ROMAN_NUMERAL_RE = /^M{0,4}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/i;
const EXPANSION_CONNECTORS = new Set(["of", "and", "for", "the", "de", "&"]);
// 3-char acronyms (CEO, GDP, DNA, USD) are mostly common nouns a passage spells out or omits.
const MIN_ACRONYM_LENGTH = 4;

function normaliseAcronymText(text: string): string {
  return text.replace(/&amp;/gi, "&").replace(/\s*&\s*/g, "&").replace(/-/g, "").toLowerCase();
}

export function claimAcronyms(claimText: string): string[] {
  // An all-caps claim is shouting, not naming: every word would read as an acronym.
  const letters = claimText.match(/[A-Za-z]/g) ?? [];
  if ((claimText.match(/[A-Z]/g) ?? []).length > letters.length * 0.6) return [];
  const found = [...claimText.matchAll(ACRONYM_RE)]
    .map((m) => normaliseAcronymText(m[1]!))
    .filter((t) => t.length >= MIN_ACRONYM_LENGTH && !ROMAN_NUMERAL_RE.test(t));
  return [...new Set(found)];
}

/** Whether consecutive words spell the acronym by initials (or whole words, e.g. "II"), connectors skipped. */
function isSpelledOut(acronym: string, words: string[]): boolean {
  for (let i = 0; i < words.length; i++) {
    if (words[i]![0] !== acronym[0]) continue;
    let k = 0;
    for (let j = i; j < words.length && k < acronym.length; j++) {
      const w = words[j]!;
      if (w.length > 1 && (ROMAN_NUMERAL_RE.test(w) || /^\d+$/.test(w)) && acronym.startsWith(w, k)) k += w.length;
      else if (w[0] === acronym[k]) k += 1;
      else if (!(k > 0 && EXPANSION_CONNECTORS.has(w))) break;
    }
    if (k === acronym.length) return true;
  }
  return false;
}

/** Spec 018 T001 — a supported claim's acronym appears in no passage, spelled or expanded: the
 * evidence is about a namesake. Downgrade-only; `contradicted` is out of scope (Cardinal Rule). */
export function applyAcronymPresenceGate(input: AcronymPresenceInput): AcronymPresenceResult {
  const noop = { verdict: input.verdict, overridden: false, reason: null } as const;
  if (input.verdict !== "supported" && input.verdict !== "partially_supported") return noop;
  // No cited text means unresolved citations: the affirmation floor owns that case, not this gate.
  if (!input.passageText.trim()) return noop;
  const acronyms = claimAcronyms(input.claimText);
  if (acronyms.length === 0) return noop;
  const passage = normaliseAcronymText(input.passageText);
  let words: string[] | null = null;
  const isAbsent = (a: string) => {
    if (new RegExp(`(^|[^a-z0-9])${escapeRegExp(a)}s?([^a-z0-9]|$)`).test(passage)) return false;
    words ??= passage.split(/[^a-z0-9&]+/).filter(Boolean);
    return !isSpelledOut(a, words);
  };
  if (!acronyms.some(isAbsent)) return noop;
  return { verdict: "unsupported", overridden: true, reason: "acronym_absent_from_passages" };
}

export interface SelfSourceInput {
  verdict: Verdict;
  // The sentences VERIFY cited, verbatim, with the label of the pooled page each came from.
  citations: { source: string; text: string }[];
  // The submitted document; "" abstains.
  inputText: string;
}

export interface SelfSourceResult {
  verdict: Verdict;
  overridden: boolean;
  reason: "citations_echo_input" | null;
}

/** Spec 022 — every cited sentence is the submitted text found online, so the claim cites itself.
 * Downgrade-only; one independent sentence keeps the verdict (D035 §1). */
export function applySelfSourceGate(input: SelfSourceInput): SelfSourceResult {
  const noop = { verdict: input.verdict, overridden: false, reason: null } as const;
  if (input.verdict !== "supported" && input.verdict !== "partially_supported") return noop;
  if (!input.inputText.trim()) return noop;
  const echoPages = new Set(input.citations.filter((c) => echoesInput(c.text, input.inputText)).map((c) => c.source));
  if (echoPages.size === 0) return noop;
  // A sentence too short to judge is independent unless its own page also echoes the input (D035 §1).
  const independent = input.citations.some((c) => !echoesInput(c.text, input.inputText) && (isEchoJudgeable(c.text) || !echoPages.has(c.source)));
  if (independent) return noop;
  return { verdict: "unsupported", overridden: true, reason: "citations_echo_input" };
}
