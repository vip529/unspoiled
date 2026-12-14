# Submission

## Project name

Unspoiled

## X post (draft)

Unspoiled: spoiler-locked reader for 3M-token sagas. A 4M Savant pass compiles the book, then the
model sees only text to your checkpoint. Bench: 90% callback citation vs 20% RAG, 0 future
citations vs 70%. Repo: <REPO_LINK> @subquadratic #BuiltWithSavant #contest

## Entry form: short description (<= 500 chars)

Unspoiled turns a 3M-token book series into a spoiler-locked interactive reader. SubQ Savant reads
the whole saga in one 4M pass and compiles characters, betrayals, mysteries and long-range
callbacks, each stamped with the unit where a reader first learns it. At runtime the model only
sees text up to the reader's checkpoint. Historical benchmark: 90% distant-callback citation for
Savant vs 20% for BM25 RAG, and 0% future citations vs 70%. The label audit is in AUDIT.md.

## Numbers: exact vs judged vs historical

All numbers below come from the Dec 10, 2026 run on 10 Mahabharata questions, before the
checkpoint-fairness fixes. They are historical and were not regenerated.

Exact citation metrics (deterministic, parsed from answer text):

| System | Gold callback cited | Future units cited |
|---|---|---|
| SubQ Savant 4M | 90% | 0% |
| BM25 RAG | 20% | 70% |

Semantic judged metrics (Savant judge, secondary and noisy):

| System | Future anticipation | Connection recall |
|---|---|---|
| SubQ Savant 4M | 60% | 20% |
| BM25 RAG | 50% | 0% |

Caveat: the label audit found 8 of 10 "future facts" were already disclosed before their
checkpoint, including unit 890 announcing Karna's death before checkpoint 900. The judged
anticipation metric is therefore not a spoiler-boundary measure. Do not describe these numbers
as fresh or as proof of the updated benchmark.

## Entry form fields

- First name: <FIRST>
- Last name: <LAST>
- Email: <EMAIL>
- Country of residence: India
- Project name: Unspoiled
- Short description: above
- Public repo link: <REPO_LINK>
- Link to X post: <POST_LINK>
- 18 or older and agrees to rules: yes

## Pre-submit checklist

- [ ] Repo is public, README explains the Savant usage, license included
- [ ] Demo video recorded (local replay proof exists at `artifacts/demo-video/`)
- [ ] X post published from a public account with repo link, demo, @subquadratic, both hashtags
- [ ] Entry form submitted with both links before Dec 15, 11:59 PM PT (Dec 16, 1:29 PM IST)
