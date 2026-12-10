export type CitationClamp = { text: string; stripped: number[] };

export type CitationMetrics = {
  cited: number[];
  futureCitations: number[];
  citedGold: boolean;
};

const CITATION_PATTERN = /\[UNIT (\d+)(?::[^\]]*)?\]/g;

export function clampCitations(answer: string, maxUnit: number): CitationClamp {
  const stripped: number[] = [];
  const text = answer.replace(CITATION_PATTERN, (match, raw: string) => {
    const unit = Number(raw);
    if (Number.isFinite(unit) && unit <= maxUnit) return match;
    stripped.push(unit);
    return "[FUTURE REFERENCE REMOVED]";
  });
  return { text, stripped };
}

export function citationMetrics(answer: string, currentUnit: number, goldUnit: number): CitationMetrics {
  const cited = [...answer.matchAll(/\[UNIT (\d+)/g)]
    .map((match) => Number(match[1]))
    .filter((unit) => Number.isFinite(unit));
  return {
    cited,
    futureCitations: cited.filter((unit) => unit > currentUnit),
    citedGold: cited.includes(goldUnit),
  };
}
