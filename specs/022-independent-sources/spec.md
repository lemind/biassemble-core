# Feature Specification: Independent Sources

**Feature Branch**: `022-independent-sources`

**Created**: 2026-12-07

**Status**: Phase 1 implemented (deterministic). Phase 2 needs a paid deployed eval first.

**Input**: A reported bug. Grounnel counts a repost of the same article or quote as another source
and marks the claim "supported". Copies of the same text must count as one source, and a claim
whose only backing is the submitted text itself must end "couldn't confirm", not "supported".
Decisions: `docs/decisions/035-independent-sources.md`.

## What production shows

Checked against every supported or partially supported claim since 2026-09-06 (980).

- **Self-sourcing.** The cited sentence is the user's own text, found online: the original article
  the user pasted from, an essay-mill mirror, or a reposted quote. Seen on a Cognition blog post,
  an Anthropic page, a Pollock essay, a CVE post, a Qualcomm blog, the Kohat Wikipedia article,
  Dolly Parton's site, a Fox 5 story and a Senate quote. The existing input-duplicate filter (spec
  015 G1) misses these when the user pasted part of a longer page: most of that page is not in the
  input, so it scores below the filter's bar.
- **Copies counted as several sources.** Run of 2026-12-04, "Barbary pirates captured hundreds of
  thousands of white slaves": verdict supported, reason "Multiple sources state…". Three of the five
  cited pages were one 2004 Guardian story (two Guardian URLs and a History News Network repost).

A single page is enough for "supported"; the code never counts sources. The harm is that a copy is
treated as evidence, and that the judging model reads copies as agreement.

## Requirements

- **FR-001** A supported or partially supported verdict whose every cited sentence is the submitted
  text (at least 60% of its 5-word sequences found in the input, and at least 9 words long) is
  downgraded to unsupported ("No evidence found"), with a reason saying the only backing was a copy
  of the submitted text and that this is not a finding that the claim is false.
- **FR-002** One independent cited sentence keeps the verdict.
- **FR-003** The downgrade never produces "contradicted" and never touches a verdict that is not an
  affirmation (Cardinal Rule).
- **FR-004** Pages whose claim-relevant text is mostly the same (at least 60% of the smaller page's
  5-word sequences in the larger) count as one source: the better-ranked page is judged, the copies
  are not sent to the judge. They still appear in the claim's list of pages found.
- **FR-005** Both rules are deterministic and cost no model call.
- **FR-006** Each downgrade is recorded as a gate event, so its rate can be queried.

## Phase 2 (not in this slice)

Pages that are not copies can still all rest on one original: in the Barbary run, both Wikipedia
pages cite the same historian's estimate, and one of them says the figure is disputed. Telling that
apart needs the judge itself. It is a prompt change, so it needs a deployed golden-set eval before
it ships, and that eval costs money: it waits for an explicit go.

## Success criteria

- Replayed on production since 2026-09-06: the self-source rule downgrades only claims whose cited
  sentences are the submitted text. Measured: 10 claims in 6 runs, all self-sourced, 0 independent.
- The Barbary pool is judged on three pages, not five.
- No existing behaviour changes for claims with an independent cited sentence.
