---
description: "Task list for counting copies as one source and refusing self-sourced support."
---

# Tasks: Independent Sources

**Input**: [spec.md](./spec.md). Decisions: `docs/decisions/035-independent-sources.md`.

IDs are `T2201` upward: spec `22` plus the two-digit task.

## Phase 1: Deterministic (this slice)

- [x] T2201 Census on production: supported claims whose cited sentences echo the input, and the
  overlap between pages in each claim's pool. Thresholds come from it (D035 §1, §2).
- [x] T2202 Self-source gate: downgrade supported/partially supported to unsupported when every
  cited sentence echoes the input; 9-word minimum; own gate event and user-facing reason.
- [x] T2203 Copy collapse: keep the better-ranked page of each group of copies in the pool sent to
  VERIFY, judged on the same claim-relevant sentences VERIFY reads.
- [x] T2204 Unit tests for both rules on production shapes (Cognition echo, Vienna and job-title
  abstains, Guardian/HNN repost); existing fixtures that reused one text for several pages made
  distinct.
- [x] T2205 Replay both rules over production since 2026-09-06 and record the result in D035.
- [ ] T2206 After deploy: query `grounnel_gate_events` for `self_source` overrides weekly for a
  month; any downgrade whose citation is not a copy reopens the threshold.

## Phase 2: Shared original (needs a go, costs money)

- [ ] T2207 VERIFY prompt: sources that report the same original (one study, one estimate, one
  statement) are one source; a cited sentence saying the fact is disputed caps the verdict at
  partially supported. Deployed golden-set eval at `--repeats 5` on the affected cases before ship.
