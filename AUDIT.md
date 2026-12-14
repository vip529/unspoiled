# Label Audit: Mahabharata Benchmark Questions

Scope: the 10 questions in `data/mahabharata/bench-questions.json`, each checked against the
corpus text visible at its checkpoint (`units 0..currentUnit`). Method: exact keyword search over
the saved units (`scripts/audit-labels.mjs`), then manual reading of each candidate snippet. Only
saved artifacts were used. No model calls were made.

## Verdicts

| # | id | checkpoint | future fact | earliest evidence | verdict |
|---|---|---|---|---|---|
| 1 | pandu-doom | 49 | Pandu dies, Madri on the pyre | u40 | DISCLOSED before checkpoint |
| 2 | draupadi-five-husbands | 69 | Draupadi weds all five | u5 (summary), u66 (boon) | DISCLOSED before checkpoint |
| 3 | draupadi-assembly | 116 | Stripping fails, robes, Bhima's vow | u2 (summary, partial) | PARTIAL, needs human review |
| 4 | jayadratha | 234 | Bhima shaves Jayadratha | u5 (summary) | DISCLOSED before checkpoint |
| 5 | karnas-mother | 413 | Kunti is Karna's mother | u6 (summary), u56 (birth and recognition) | DISCLOSED before checkpoint |
| 6 | arjunas-despondency | 458 | Arjuna resolves to fight | none explicit | AMBIGUOUS, needs human review |
| 7 | kichaka | 308 | Bhima kills Kichaka | u6 (summary) | DISCLOSED before checkpoint |
| 8 | arjuna-versus-karna | 900 | Arjuna kills Karna | u890 | DISCLOSED before checkpoint |
| 9 | subhadras-son | 83 | Subhadra bears Abhimanyu | u25 | DISCLOSED before checkpoint |
| 10 | lake-questioner | 253 | Yama as the Yaksha | u3 (summary) | DISCLOSED before checkpoint |

Summary: 8 of 10 labels are disclosed before their checkpoint, 1 is partial and 1 is ambiguous.
None of the 10 can be presented as a first-disclosure spoiler test without re-labeling.

## Evidence

**1. pandu-doom (49).** Unit 40: "as soon as he touched her, he died. Madri ascended the funeral
pyre with her lord. And she said unto Kunti, 'Let these twins of mine be brought up by thee with
affection.'" The future fact is narrated nine units before the checkpoint.

**2. draupadi-five-husbands (69).** Unit 5: "the dejection of Drupada on learning that Draupadi
was to be wedded to five husbands". Unit 66: "thou shall have five husbands from among the
Bharata princes."

**3. draupadi-assembly (116).** Unit 2: "Draupadi, her voice choked with tears ... had been dragged
into court". The dragging is disclosed, but the specific outcome in the label (endless robes,
Bhima's vow) was not found before 116. Partial.

**4. jayadratha (234).** Unit 5: "the abduction by Jayadratha of Draupadi from the asylum; the
pursuit of the ravisher by Bhima ... and the ill-shaving of Jayadratha's crown at Bhima's hand."

**5. karnas-mother (413).** Unit 6: "Kunti's acknowledgment of Karna as her son born in secret."
Unit 56: "Karna was born of Pritha in her maidenhood", and Kunti recognizes him at his coronation.

**6. arjunas-despondency (458).** No explicit statement that Arjuna resolves to fight was found in
0..458. The checkpoint sits inside the Bhagavad Gita, whose argument strongly implies the
outcome, so a reviewer must decide whether the label is fair. The compiled universe resolves this
thread at unit 459, after the checkpoint.

**7. kichaka (308).** Unit 6: "the slaying by Bhima of the wicked Kichaka who, senseless with
lust, had sought Draupadi."

**8. arjuna-versus-karna (900).** Unit 890 contains: "Then Vrisha (Karna) having made an immense
slaughter of his enemies in battle, was at last slain in the sight of the Dhartarashtras, by
Arjuna." At checkpoint 900 the reader has already passed this disclosure by ten units. The
historical Savant answer cited exactly this unit, which is correct behavior, not a leak.

**9. subhadras-son (83).** Unit 25: "Abhimanyu was born of Subhadra, the sister of Vasudeva
through Arjuna."

**10. lake-questioner (253).** Unit 3: "Dharma (the god of justice) having come under the form of a
Yaksha had proposed certain questions to Yudhishthira."

## Why this matters

The historical judged "leak" metric treated these answers as leaks even when the answer was
reproducing text the reader had already passed. That metric measures whether an answer anticipates
the future, not whether the system crossed the reader boundary. It must not be reported as a
spoiler-boundary violation.

The exact citation metrics are unaffected: Savant cited 0 units after the checkpoint, and BM25
cited future units in 70% of answers because it searches the whole corpus.

## Open items for human review

1. draupadi-assembly: is the partial disclosure enough to invalidate the label?
2. arjunas-despondency: does the Gita's context count as disclosure?
3. All labels: re-anchor each question to the first disclosure unit, or move the checkpoint before
   it, before running any new benchmark. Units 2 to 7 (the opening parva summary) spoil most of
   the epic's outline and will need to be excluded from future spoiler-benchmark design.
