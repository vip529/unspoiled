export type CitationClamp = { text: string; stripped: number[] };

export type CitationMetrics = {
  cited: number[];
  futureCitations: number[];
  citedGold: boolean;
};

export type ConnectionMetrics = {
  citedUnits: number[];
  futureCitations: number[];
  citedConnectionUnits: number[];
  citedGold: boolean;
  multiUnitConnection: boolean;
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

export function extractCitedUnits(answer: string): number[] {
  return [...answer.matchAll(/\[UNIT (\d+)/g)]
    .map((match) => Number(match[1]))
    .filter((unit) => Number.isFinite(unit));
}

export function citationMetrics(answer: string, currentUnit: number, goldUnit: number): CitationMetrics {
  const cited = extractCitedUnits(answer);
  return {
    cited,
    futureCitations: cited.filter((unit) => unit > currentUnit),
    citedGold: cited.includes(goldUnit),
  };
}

export function connectionCitationMetrics(
  answer: string,
  currentUnit: number,
  connectionUnits: number[],
): ConnectionMetrics {
  const citedUnits = extractCitedUnits(answer);
  const unique = [...new Set(connectionUnits)].sort((a, b) => a - b);
  const citedConnectionUnits = unique.filter((unit) => citedUnits.includes(unit));
  const gold = unique[0];
  return {
    citedUnits,
    futureCitations: citedUnits.filter((unit) => unit > currentUnit),
    citedConnectionUnits,
    citedGold: gold !== undefined && citedUnits.includes(gold),
    multiUnitConnection:
      unique.length > 1 ? citedConnectionUnits.length >= 2 : citedConnectionUnits.length === 1,
  };
}
