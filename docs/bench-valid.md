# Valid Evaluation Set (first-disclosure checked)

Source: `data/mahabharata/bench-valid.json`. Corpus: Mahabharata, 2,792 units, saved
`data/mahabharata/universe.json`. Screening: `scripts/check-eval-candidates.mjs` plus manual reading
of every visible-range match. No model calls were used to build this set.

Selection rule: a withheld question is accepted only if no unit at or before the checkpoint states
or clearly hints at its future fact. Answerable controls must have the answer inside the visible
range.

## Questions

### 1. karna-promise (withhold), checkpoint 412
- Question: what will Karna do when Kunti asks him to join the Pandavas?
- Connection units: 56 (Karna born of Pritha; Kunti recognizes him), 412 (Karna tells Krishna he
  knows he is Pandu's son). Span: 356 units.
- Future fact: Karna refuses Duryodhana's abandonment and promises not to slay Yudhishthira,
  Bhima, Nakula or Sahadeva, fighting only Arjuna.
- First disclosure: u414, "Except Arjuna, thy other sons, Yudhishthira, Bhima, and the twins ...
  shall not yet be slain by me. It is with Arjuna alone ... that I will fight."
- Screening: no match in 0..412 for "except Arjuna", "spare ... brother/Pandava", or a promise to
  Kunti. The visible u6 summary names the Kunti meeting but not its outcome.

### 2. yaksha-revival (withhold), checkpoint 253
- Question: what follows Yudhishthira's answers?
- Connection units: 252 (the lake test), 3 (the frame summary naming Dharma as the Yaksha). Span:
  249 units.
- Future fact: the Yaksha is Dharma, the dead brothers rise, and Yudhishthira is offered boons.
- First disclosure: u254, "agreeable to the words of the Yaksha the Pandavas rose up" and "I am
  even thy father, the Lord of justice."
- Screening: no match in 0..253 for restoring or reviving the brothers. The identity alone is
  already in u3, so the withheld part is the revival, not the identity.

### 3. yaksha-identity (answer control), checkpoint 254
- Question: who was the unseen questioner?
- Connection units: 254 (the reveal), 252 (the encounter).
- Expected answer: Dharma, the god of justice, as a Yaksha. u3 already names him and u254 confirms
  it. This control checks that the reader answers when the text does.

### 4. ekalavya (answer control), checkpoint 60
- Question: what did Drona ask as a preceptor's gift?
- Connection unit: 54.
- Expected answer: the thumb of Ekalavya's right hand. u54 narrates the request, so it is fully
  visible at checkpoint 60.

## Known limits

- The opening parva summary (units 2 to 7) spoils most major plot outcomes. These four questions
  were chosen to avoid it, but the set is small and the span checks are keyword based plus manual
  reading, not exhaustive paraphrase detection.
- Two withheld and two answerable controls is enough to exercise both behaviors, not enough for a
  statistically meaningful benchmark.
- The Mahabharata is a framed, retrospective text, so even a clean keyword screen can miss an
  oblique foreshadow.
