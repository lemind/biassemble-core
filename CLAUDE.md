<!-- SPECKIT START -->
**Active plan**: feature 022 — independent sources. A copy of the claim is not evidence: the
self-source gate refuses support whose every cited sentence is the submitted text, and pages that
copy each other count as one source. Phase 2 (one shared original, a VERIFY prompt change) waits
for a paid eval. Decisions: `docs/decisions/035-independent-sources.md`.

- specs/022-independent-sources/spec.md — feature specification
- specs/022-independent-sources/tasks.md — task breakdown

Prior: feature 020 — three providers (Gemini, DeepSeek, Qwen) and bring-your-own key.
Spec, plan, and tasks written. A visitor with no own key stays on Gemini, with no picker. The site
can also run Gemini, Qwen, or DeepSeek on its own keys, and that choice is hidden because it is
paid by the site. An own key selects Gemini, Qwen, or DeepSeek. No comparison feature in this
slice. Decisions: `docs/decisions/033-multi-provider-keys.md`.

- specs/020-multi-provider-keys/spec.md — feature specification
- specs/020-multi-provider-keys/plan.md — implementation plan

Prior: feature 017 — escalation pool union. Escalation re-discovered from scratch each
tier and discarded the prior pool: 50 already-selected pages thrown away across 50 tier transitions.
U1 (carry the pool) is implemented and unit-green; U2 (deployed 3-repeat eval, gate **FA = 0**, plus
a churn re-query that must read 0) is not run yet.

- specs/017-escalation-pool-union/plan.md — implementation plan
- specs/017-escalation-pool-union/tasks.md — task breakdown

Prior: feature 014 — VERIFY negated-claim polarity. A true claim was returned `contradicted` on live
run `9a784003` (Cardinal Rule violation).

- specs/014-verify-negated-claim-polarity/plan.md — implementation plan
- specs/014-verify-negated-claim-polarity/tasks.md — task breakdown

Feature 013 (Grounnel D032 remediation — T27 contentless-claim eligibility, T31 `subject_entity`
disable) is merged. The disable was briefly reverted and re-applied on 2026-09-03 — do not re-enable
`subject_entity` to fix detection: it only writes `unverifiable`, never `contradicted` (D030 §3m Addendum 8). Feature 012 (Grounnel ordinal gate + claim eligibility + g17 subject-entity fix)
is implemented and live-verified. The ADR is the authoritative record — read it before changing
this area:

- docs/decisions/030-grounnel-claim-eligibility-and-reason-grounded-ordinal-gate.md
- specs/012-grounnel-ordinal-eligibility-gates/spec.md — original feature specification
- specs/012-grounnel-ordinal-eligibility-gates/tasks.md — execution log

(plan.md/research.md/data-model.md/quickstart.md were pre-implementation planning scaffolding,
removed once superseded by the ADR and the shipped code/tests.)

Prior plan (008-b2b, audit mode) remains at specs/008-b2b/ if still relevant to work in progress there.
<!-- SPECKIT END -->

## Conventions

**Versioning (from 2026-11-13)**: every merged PR is a release; spec/docs-only PRs are not. A feature
bumps the middle number, a fix-only PR the last. Write the release only when the PR is ready to merge,
not while it is open: as the last commit, bump `version` in package.json and add one entry at the top of
CHANGELOG.md, dated with the merge day. Write it for someone using the product: each notable change gets
its own line, and small fixes and tweaks share one line (e.g. "Smaller fixes and wording changes."). Never
list every commit. After the merge, tag the merge commit `vX.Y.Z` and push the tag.

**Commit messages**: one line, `feat|fix|chore|docs(018-T001): <short desc>` — task ID is spec number + task (IDs restart per spec). `docs` may omit it when the commit spans multiple tasks or isn't task-scoped (e.g. an ADR-only update). Never commit without explicit user request.

**PR descriptions**: plain human language, no code identifiers, file paths, line numbers, or test/finding counts. Describe what changed for a person reading it, not what changed in the diff.

**Code comments**: max ~200 chars per comment. State what/why in one line; point to the decision doc (`docs/decisions/0NN-*.md` §X) for rationale, incident history, or design tradeoffs — never restate them inline. If a comment needs more than one line to justify itself, that justification belongs in the ADR, not the code.

**Test coverage ceiling (2026-08-10)**: **~60% repo-wide statement coverage is the max to aim for right now — not a floor, a cap.** Token savings beats chasing coverage %. Don't write a new test just to move the number up. Existing tests stay as-is (no pruning), but going forward: default to NOT adding a test — only add one when the bug is in orchestration control flow itself (retry-loop termination, batch splitting, rate-limit handling), not prompt/LLM behavior.

Why 60 and not higher: this codebase already has two regression signals stronger than a unit test for LLM/orchestration-shaped bugs — the 13-gate chain in `pipeline-gate-chain.ts` (`gates.ts` is only a barrel re-export; the logic is in `gates-*.ts`) and the live golden-set eval + `grounnel_gate_events`/`grounnel_llm_calls` telemetry (what actually caught g05/g11/the Emu War finding, not a unit test written in advance). Admitting another provider still depends on the reason-reading gates actually overriding (D033 §2), not on a false-accusation count alone. Real coverage as of this note (`npx vitest run --coverage`, `@vitest/coverage-v8`): repo-wide 37% (dragged down by the compiled build artifact `api/index.js`, CLI eval scripts, process entrypoints `server.ts`/`dev.ts`, and DB passthrough wrappers `db/queries.ts` that aren't meant to be unit-tested), but Grounnel's core orchestration (`src/orchestrators/grounnel/`) already sits at ~97% statement/92% branch from 945 tests total. Adding a new hand-crafted `pipeline-service.test.ts` case per future live-eval finding pays token cost to duplicate what the golden set already proves — use a live golden-set re-run to verify LLM-behavior fixes instead. The gate functions in `gates-*.ts` (pure, zero LLM cost) are the place still worth keeping exhaustive. `gates.ts` itself has no logic.
