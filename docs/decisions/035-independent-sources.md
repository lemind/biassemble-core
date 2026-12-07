# D035 — Independent sources

Status: **§1–§3 implemented; §4 open.** Spec: `specs/022-independent-sources/`.

A copy of the claim is not evidence for the claim. Three deterministic rules enforce that; neither
calls a model, and both can only lower a verdict to "No evidence found" (Cardinal Rule: never a new
"contradicted").

## §1. Self-source gate

A supported or partially supported verdict is downgraded to `unsupported` when **every** cited
sentence echoes the submitted text: at least 60% of the sentence's 5-word shingles are in the input.
One independent sentence keeps the verdict. A sentence too short to judge (below the minimum below)
counts as independent only when it comes from a page with no echoed citation: a short line from
the same copy is still the copy (review, 2026-12-07).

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
nulls the evidence when it fires. A downgraded claim is unresolved, so escalation may still find an
independent source. Since §3 removes verbatim copies before judging, the gate is now the backstop
for near-copies (0.6–0.9).

The echo cannot tell "the page copied the input" from "the input copied the page": when a user
pastes a Wikipedia paragraph or quotes a Senate transcript, the cited page is the original, not a
copy. It is still not independent: matching a text to its own source shows the quote is faithful,
not that what it says is true. So the downgrade stands, and the wording is true in both cases. The
reason, shared with G1's refusal, says the only backing found "is the same text you submitted"; it
never calls the page a copy.

## §2. Copies count as one source

While the pool for VERIFY is built, a page whose claim-relevant text is mostly already in a page
kept earlier is left out. "Mostly": at least 80% of the candidate page's own 5-word shingles are in
the kept page. The measure is directional on purpose (review, 2026-12-07): a page is dropped only
when it would show the judge almost nothing new. The first version measured the smaller page inside
the larger, which drops a fact-check that quotes a hoax in full and adds its rebuttal, losing the
contradicting evidence, and drops a press release that a longer article quotes. Both are measured on `buildPassageSentences(claim, page)`, the sentences VERIFY itself
reads, so the census below measures exactly what runs. The copy stays in the claim's list of pages
found; it just is not judged a second time. Carried pages are kept first, without being compared
to each other (they were filtered when first pooled), so a new repost of a carried page is the
copy: a tier whose new pages all repost carried ones stays the no-op spec 017 requires, and the
carried original, already ranked and possibly cited, is never swapped for it (review, 2026-12-07).
Each page's shingle set is built once per page object, so a carried page is not re-split per tier.

Census: 28,148 page pairs in the same claim pools, 96% overlapping under 0.1. Real reposts measure
0.9 or more (NPR member stations 0.99, KRDO and KVIA 0.97, Medium and Towards Data Science 0.91).
Replay at 0.8: 45 of 6,078 pages count as copies (0.6 would drop 81, and a rebuttal that is 62%
quote). The 0.8 bar keeps any page that adds a fifth of its own text.

Cost: the Barbary run's Guardian copies no longer collapse. Their excerpts differ by page extras
(other sentences, comments) by more than a fifth, so each still shows the judge something new.
Collapsing them would need a looser bar that also drops rebuttals. Their real problem, one shared
original, is §4's.

## §3. Verbatim copies of the input are removed before judging

Claims are extracted from the input, so a page's copied sentences are its best key-term matches.
They fill the slice VERIFY reads and win its citations over an independent sentence on the same
page; the §1 gate then downgrades, and each escalation tier re-cites the same copies. So after G1,
every page sentence that is at least 90% the input (5-word shingles, 9 words or more) is removed
from the page text; a page left with nothing is refused like G1.

Census over 81,287 stored page sentences: 563 measure 1.0 against their run's input, 4 fall in
0.9–1.0, and sentences that quote the input to rebut it sit far lower (0.66 and under). At 0.9 only
verbatim copies go; a rebuttal quoting the claim keeps its added words and stays.

## §4. Shared original — open

Distinct pages can rest on one original: both Wikipedia pages in the Barbary run cite one
historian's estimate, and one says it is disputed. No deterministic rule sees that. It belongs in
the VERIFY prompt (spec 022 T2207), which needs a paid deployed eval before it ships.
