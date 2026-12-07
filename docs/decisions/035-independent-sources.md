# D035 — Independent sources

Status: **§1 and §2 implemented; §3 open.** Spec: `specs/022-independent-sources/`.

A copy of the claim is not evidence for the claim. Two deterministic rules enforce that; neither
calls a model, and both can only lower a verdict to "No evidence found" (Cardinal Rule: never a new
"contradicted").

## §1. Self-source gate

A supported or partially supported verdict is downgraded to `unsupported` when **every** cited
sentence echoes the submitted text: at least 60% of the sentence's 5-word shingles are in the input.
One independent sentence keeps the verdict.

Why not widen G1 (spec 015) instead: G1 scores the fraction of a *page* found in the input, which is
right for full reposts but misses the common case, a user pasting part of a longer page. The
original page then scores 0.07–0.38 and is kept. Scoring the *cited sentence* asks the question
that matters: is the backing the user's own words?

Census, production 2026-09-06 to 2026-12-05: 980 affirmed claims, 521 with stored citations. At a
0.6 echo bar, the replay downgrades 10 claims in 6 runs, all self-sourced (Qualcomm blog, Kohat
Wikipedia text, a CVE post, Dolly Parton's site, a Fox 5 story, a Senate quote). Older rows have no
stored citations; their evidence shows the same pattern on a Cognition post, an Anthropic page and
an essay-mill mirror.

Minimum length 9 words (5 shingles). At 8 words the replay downgraded an independent board listing
that quoted the input's job title verbatim ("UH Interim Vice President for Research and
Innovation"). The shortest real echo in the census is 9 words. Shorter sentences such as "Vienna is
the capital of Austria." are common phrasing and never count as an echo.

The gate sits after `acronym_presence` and before the affirmation floor, like the acronym gate, and
nulls the evidence when it fires. The user-facing reason matches G1's refusal, which is the same
finding. A downgraded claim is unresolved, so escalation may still find an independent source.

## §2. Copies count as one source

While the pool for VERIFY is built, a page whose claim-relevant text is mostly another better-ranked
page's text is left out. "Mostly": at least 60% of the smaller page's 5-word shingles are in the
larger. Both are measured on `buildPassageSentences(claim, page)`, the sentences VERIFY itself
reads, so the census below measures exactly what runs. The copy stays in the claim's list of pages
found; it just is not judged a second time. New pages are checked before carried ones, so a tier
whose new pages are all copies of carried ones stays the no-op spec 017 requires.

Census: 28,148 page pairs in the same claim pools. 96% overlap under 0.1. From 0.6 up, nearly every
pair is a real copy: NPR member stations running one story, wire reposts, Medium and Towards Data
Science, one paper on arXiv, ICML and Hugging Face, a press release and the news sites that ran it,
publishers' blurbs on book shops, the Guardian and History News Network (0.64). Below 0.6 sit shared
site templates and loosely related pages. Replay: 107 of 6,078 pages count as copies, in 82 of 1,399
claims. In the Barbary run the two Guardian URLs collapse into the HNN repost: three pages judged,
not five.

## §3. Shared original — open

Distinct pages can rest on one original: both Wikipedia pages in the Barbary run cite one
historian's estimate, and one says it is disputed. No deterministic rule sees that. It belongs in
the VERIFY prompt (spec 022 T2207), which needs a paid deployed eval before it ships.
