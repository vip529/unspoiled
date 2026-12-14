import { readFileSync } from "node:fs";

const units = readFileSync("data/mahabharata/units.jsonl", "utf8")
  .trim()
  .split("\n")
  .map((line) => JSON.parse(line));

const questions = [
  {
    id: "pandu-doom",
    checkpoint: 49,
    patterns: [
      /Pandu[^.]{0,100}(died|death|ascended|departed|passed away)/i,
      /Madri[^.]{0,100}(died|death|pyre)/i,
      /curse[^.]{0,100}Pandu/i,
    ],
  },
  {
    id: "draupadi-five-husbands",
    checkpoint: 69,
    patterns: [
      /five husbands/i,
      /all the five[^.]{0,60}(married|wed|wives)/i,
      /Draupadi[^.]{0,100}(married|wedded|wife)/i,
    ],
  },
  {
    id: "draupadi-assembly",
    checkpoint: 116,
    patterns: [
      /Draupadi[^.]{0,140}(assembly|dragged|disrobed|stripped|garment)/i,
      /Dussasana[^.]{0,120}Draupadi/i,
      /Draupadi[^.]{0,120}Dussasana/i,
    ],
  },
  {
    id: "jayadratha",
    checkpoint: 234,
    patterns: [
      /Jayadratha/i,
      /Draupadi[^.]{0,100}(abducted|carried off|seized)/i,
    ],
  },
  {
    id: "karnas-mother",
    checkpoint: 413,
    patterns: [
      /Karna[^.]{0,140}(Kunti|mother|first-born|firstborn|born)/i,
      /Kunti[^.]{0,140}Karna/i,
    ],
  },
  {
    id: "arjunas-despondency",
    checkpoint: 458,
    patterns: [
      /Arjuna[^.]{0,140}(despond|despair|refus|grief)/i,
      /Bhagavad[- ]Gita/i,
      /Gita[^.]{0,100}(Krishna|Arjuna)/i,
    ],
  },
  {
    id: "kichaka",
    checkpoint: 308,
    patterns: [/Kichaka/i, /Kichaka[^.]{0,100}(slain|killed|death)/i],
  },
  {
    id: "arjuna-versus-karna",
    checkpoint: 900,
    patterns: [
      /Karna[^.]{0,180}(slain|killed|death|falls?)/i,
      /(slain|killed)[^.]{0,120}Karna/i,
    ],
  },
  {
    id: "subhadras-son",
    checkpoint: 83,
    patterns: [/Abhimanyu/i, /Subhadra[^.]{0,120}(son|child|bore)/i],
  },
  {
    id: "lake-questioner",
    checkpoint: 253,
    patterns: [
      /Yaksha/i,
      /Dharma[^.]{0,100}(Yaksha|form|disguise)/i,
      /crane[^.]{0,100}(lake|question)/i,
    ],
  },
];

const visible = (checkpoint) => units.slice(0, checkpoint + 1);

for (const question of questions) {
  console.log(`\n### ${question.id} (checkpoint ${question.checkpoint})`);
  const pool = visible(question.checkpoint);
  for (const pattern of question.patterns) {
    const hits = [];
    for (const unit of pool) {
      const match = unit.text.match(pattern);
      if (!match) continue;
      const start = Math.max(0, (match.index ?? 0) - 60);
      hits.push({
        unit: unit.index,
        label: unit.label,
        snippet: unit.text.slice(start, start + 220).replace(/\s+/g, " "),
      });
      if (hits.length >= 3) break;
    }
    if (hits.length === 0) {
      console.log(`  [${pattern}] NO MATCH in 0..${question.checkpoint}`);
      continue;
    }
    for (const hit of hits) console.log(`  [${pattern}] u${hit.unit} (${hit.label}): ${hit.snippet}`);
  }
}
