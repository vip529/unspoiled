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

Live questions and recaps use only the text through your current section. Unspoiled withholds answers when a quote fails to match its cited passage. The model can still infer a twist or mark a detail too early. See the [audit](AUDIT.md) for limitations.

[Read your own book and enable live questions](docs/usage.md)

## Credits

Unspoiled is [MIT licensed](LICENSE). The [Sherlock example](examples/offline-sherlock/README.md) uses Arthur Conan Doyle’s text from Project Gutenberg. The [Mahabharata dataset](data/mahabharata/corpus.json) uses Kisari Mohan Ganguli’s translation from Project Gutenberg.
