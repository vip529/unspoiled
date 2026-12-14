import { readFileSync } from "node:fs";

const units = readFileSync("data/mahabharata/units.jsonl", "utf8")
  .trim()
  .split("\n")
  .map((line) => JSON.parse(line));

const candidates = [
  {
    id: "karna-promise",
    checkpoint: 412,
    patterns: [
      /(four|4)[^.]{0,90}(brother|Pandava)/i,
      /except Arjuna/i,
      /spare[^.]{0,60}(brother|Pandava)/i,
      /promise[^.]{0,90}Kunti/i,
    ],
  },
  {
    id: "karna-slain",
    checkpoint: 889,
    patterns: [/Karna[^.]{0,140}(slain|killed|death)/i, /(slain|killed)[^.]{0,100}Karna/i],
  },
  {
    id: "bhima-duhsasana",
    checkpoint: 116,
    patterns: [
      /(Duhshasana|Dussasana)[^.]{0,140}(slain|killed|blood)/i,
      /drink[^.]{0,60}blood/i,
    ],
  },
  {
    id: "draupadi-robes",
    checkpoint: 116,
    patterns: [
      /(robe|garment|cloth|attire)[^.]{0,100}(endless|never|exhaust|numberless)/i,
      /Krishna[^.]{0,120}(Draupadi|garment|robe)/i,
    ],
  },
  {
    id: "yaksha-revival",
    checkpoint: 253,
    patterns: [
      /(revive|restore|raise)[^.]{0,70}(brother|dead|life)/i,
      /brothers[^.]{0,70}(rose|revived|alive)/i,
    ],
  },
  {
    id: "savitri",
    checkpoint: 900,
    patterns: [/Savitri[^.]{0,140}(Satyavan|Yama|boon)/i, /Satyavan[^.]{0,140}(die|death|revive)/i],
  },
  {
    id: "ekalavya",
    checkpoint: 60,
    patterns: [/Ekalavya/i, /thumb/i],
  },
];

for (const candidate of candidates) {
  console.log(`\n### ${candidate.id} (checkpoint ${candidate.checkpoint})`);
  for (const pattern of candidate.patterns) {
    const hits = [];
    for (const unit of units.slice(0, candidate.checkpoint + 1)) {
      const match = unit.text.match(pattern);
      if (!match) continue;
      const start = Math.max(0, (match.index ?? 0) - 50);
      hits.push(`u${unit.index}: ${unit.text.slice(start, start + 190).replace(/\s+/g, " ")}`);
      if (hits.length >= 2) break;
    }
    console.log(`  ${pattern}: ${hits.length === 0 ? "NO MATCH" : ""}`);
    for (const hit of hits) console.log(`    ${hit}`);
  }
}
