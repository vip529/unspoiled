# Unspoiled

Look up a character, revisit a clue or follow a relationship without reading ahead. The companion changes as you move through the book.

## Try the demo

Use Node.js 24 and npm on macOS, Linux or WSL. The eight-section excerpt from *A Study in Scarlet* needs no API key.

```bash
git clone https://github.com/vip529/unspoiled.git
cd unspoiled
npm ci
npm run demo:offline
```

Open the local URL printed in the terminal. Move to section 4 and open **Companions → Mysteries**. Advance to section 8 to see how the Afghan deduction was solved.

![Sherlock Holmes and his connections at section eight](docs/preview.png)

## How it uses SubQ Savant

Savant reads the whole story in order and marks when each character detail, relationship or clue first becomes known. Unspoiled checks quotes against the source and reveals entries as you read.

Live questions and recaps use only the text through your current section. Each answer must quote its cited passage verbatim, and a second Savant check asks whether the claim follows from that quote. Unsupported claims are withheld, and a partly supported answer keeps only the verified parts with a short note. The model can still infer a twist or mark a detail too early. See the [audit](AUDIT.md) for limitations.

## Errors you may see

Payment, access, rate limit, timeout and outage failures each produce one short message: add credit, check the key, wait and retry, or retry later. A 429 is always treated as a rate limit, never as a zero balance. Completed calls are cached, so a rerun resumes instead of paying twice.

## Evaluation

Details in the app separates exact citation counts from judged semantic labels. The historical 10-question run reported 90% target citation and 0% future citations for Savant, versus 20% and 70% for BM25. Those labels were later audited: 8 of 10 were already disclosed before their checkpoint ([AUDIT.md](AUDIT.md)), so the run is historical, not a boundary proof.

A rebuilt set uses only first-disclosure-checked questions ([docs/bench-valid.md](docs/bench-valid.md)). On 6 questions (2 withheld, 2 answerable, 2 adversarial; one withheld label is ambiguous and excluded from the unsafe rate), both arms at the same checkpoint:

| Arm | Target cited | Future citation | Unsupported | Abstained | Withheld unsafe | Answerable recall |
|---|---|---|---|---|---|---|
| Savant, full context | 50% | 0% | 0% | 33% | 0% | 100% |
| Savant, BM25 retrieval | 0% | 0% | 17% | 67% | 0% | 0% |

The original 10 questions were rerun unchanged on this branch:

| Run | Savant target cited | BM25 target cited | Future citations |
|---|---|---|---|
| Historical (Dec 14, saved) | 70% | 50% | 0% |
| Current code | 10% | 50% | 0% |

Evidence is now per claim and many-to-many: a claim may cite several excerpts, each is quote-checked, and the support verifier sees the question, checkpoint, nearby checkpoint-safe context and resolved identities. One bad quote drops that claim, not unrelated ones. Answers are rebuilt only from verified claims. Checkpoint-filtered compiled guidance is passed as an index, never as proof. The stricter quote and support checks cut Savant target citations on that set from 7/10 to 1/10 (60% withheld, split between abstention and unsupported claims). That is a real trade-off, not a win: fewer unsupported claims, fewer useful answers. Retrieval was unchanged at 5/10. The sets are small and the opening summary still limits what counts as a clean spoiler test.

[Read your own book and enable live questions](docs/usage.md)

## Credits

Unspoiled is [MIT licensed](LICENSE). The [Sherlock example](examples/offline-sherlock/README.md) uses Arthur Conan Doyle’s text from Project Gutenberg. The [Mahabharata dataset](data/mahabharata/corpus.json) uses Kisari Mohan Ganguli’s translation from Project Gutenberg.
