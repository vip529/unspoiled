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

Open the local URL printed in the terminal. Move to section 4 and open **Companions → Ask**. Ask how Holmes knew Watson had come from Afghanistan: Unspoiled says the text so far does not establish it. Advance to section 8 and ask again to get the full deduction, quoted from the book. **Mysteries** shows the same clue moving from open to solved. The offline copy uses saved answers, so it needs no key.

To read your own book, set `SUBQ_API_KEY` in `.env.local` and run `npm run dev`. Pick **Add a book…** from the title menu, choose a plain text file, and Savant reads it once. Questions then work live at any point in the book.

![Sherlock Holmes and his connections at section eight](docs/preview.png)

## How it uses SubQ Savant

Savant reads the whole story in order and marks when each character detail, relationship or clue first becomes known. Unspoiled checks quotes against the source and reveals entries as you read.

Questions and recaps use the text through your current section. Unspoiled checks each quote against that text. A second Savant pass checks whether the evidence supports the claim and answers your question. The reader withholds unsupported details. Earlier clues can still give away a twist.

## Evaluation

On a [six-question Mahabharata check](docs/bench-valid.md), Savant with the full reading history answered both answerable questions. Savant using search results answered one. Both withheld all three clear spoiler requests and cited no later sections. Both gave a possible spoiler on the remaining question, whose checkpoint is ambiguous.

These are exploratory results. Savant also judged the answers. The [saved scores](data/mahabharata/benchmark-reader.json) include the ambiguous case. The [earlier audit](AUDIT.md) explains why the original ten questions were unsuitable for testing spoilers.

[Read your own book and enable live questions](docs/usage.md)

## Credits

Unspoiled is [MIT licensed](LICENSE). The [Sherlock example](examples/offline-sherlock/README.md) uses Arthur Conan Doyle’s text from Project Gutenberg. The [Mahabharata dataset](data/mahabharata/corpus.json) uses Kisari Mohan Ganguli’s translation from Project Gutenberg.
