import { readdir, readFile, mkdir, writeFile } from "node:fs/promises";
import { join, extname, basename } from "node:path";
import { countTokens, sha256Hex } from "./tokenizer.ts";
import {
  CorpusManifestSchema,
  StoredUnitSchema,
  type CorpusManifest,
  type StoredUnit,
} from "../schema/universe.ts";

const DEFAULT_HEADINGS = [
  /^(?:CHAPTER|Chapter)\s+[IVXLCDM\d]+.*$/gm,
  /^(?:BOOK|Book)\s+[IVXLCDM\d]+.*$/gm,
  /^(?:PART|Part)\s+[IVXLCDM\d]+.*$/gm,
  /^(?:SECTION|Section)\s+\d+.*$/gm,
  /^#{1,3}\s+.*$/gm,
  /^\d+\.\s+[A-Z][A-Za-z0-9 ,'\-:;!?]+$/gm,
];

export type IngestOptions = {
  corpusId: string;
  title: string;
  inputDir: string;
  outputDir: string;
  headingPatterns?: RegExp[];
  maxUnitChars?: number;
};

export function normalizeText(raw: string): string {
  return raw
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function stripGutenberg(text: string): string {
  const startMatch = text.match(/^\*\*\* ?START OF[^\n]*\*\*\*$/m);
  const endMatch = text.match(/^\*\*\* ?END OF[^\n]*\*\*\*$/m);
  let start = 0;
  let end = text.length;
  if (startMatch?.index !== undefined) start = startMatch.index + startMatch[0].length;
  if (endMatch?.index !== undefined) end = endMatch.index;
  return text.slice(start, end).trim();
}

function splitOnHeadings(text: string, patterns: RegExp[]): { label: string; body: string }[] {
  const matches: { start: number; end: number; label: string }[] = [];
  for (const pattern of patterns) {
    pattern.lastIndex = 0;
    for (const match of text.matchAll(pattern)) {
      const index = match.index ?? 0;
      if (matches.some((m) => Math.abs(m.start - index) < 2)) continue;
      matches.push({ start: index, end: index + match[0].length, label: match[0].trim() });
    }
  }
  matches.sort((a, b) => a.start - b.start);
  if (matches.length === 0) return [];
  const chunks: { label: string; body: string }[] = [];
  const first = matches[0];
  if (first) {
    const prefix = text.slice(0, first.start).trim();
    if (prefix.length > 200) chunks.push({ label: "Opening", body: prefix });
  }
  for (let i = 0; i < matches.length; i += 1) {
    const current = matches[i];
    const next = matches[i + 1];
    if (!current) continue;
    const bodyEnd = next ? next.start : text.length;
    const body = text.slice(current.end, bodyEnd).trim();
    if (body.length > 0) chunks.push({ label: current.label, body });
  }
  return chunks;
}

function splitBySize(text: string, maxChars: number): { label: string; body: string }[] {
  const paragraphs = text.split(/\n\s*\n/);
  const chunks: { label: string; body: string }[] = [];
  let buffer: string[] = [];
  let size = 0;
  let part = 1;
  const flush = () => {
    if (buffer.length === 0) return;
    chunks.push({ label: `Part ${part}`, body: buffer.join("\n\n").trim() });
    part += 1;
    buffer = [];
    size = 0;
  };
  for (const paragraph of paragraphs) {
    if (size + paragraph.length > maxChars) flush();
    buffer.push(paragraph);
    size += paragraph.length + 2;
  }
  flush();
  return chunks;
}

export async function ingestCorpus(options: IngestOptions): Promise<{
  units: StoredUnit[];
  manifest: CorpusManifest;
}> {
  const { corpusId, title, inputDir, outputDir } = options;
  const patterns = options.headingPatterns ?? DEFAULT_HEADINGS;
  const maxUnitChars = options.maxUnitChars ?? 12000;

  const entries = await readdir(inputDir, { withFileTypes: true });
  const files = entries
    .filter((entry) => entry.isFile() && [".txt", ".md"].includes(extname(entry.name).toLowerCase()))
    .map((entry) => entry.name)
    .sort();

  if (files.length === 0) throw new Error(`No .txt or .md files in ${inputDir}`);

  const units: StoredUnit[] = [];

  const allText: string[] = [];
  let index = 0;

  for (const file of files) {
    const raw = await readFile(join(inputDir, file), "utf8");
    const text = stripGutenberg(normalizeText(raw));
    allText.push(text);
    let chunks = splitOnHeadings(text, patterns);
    if (chunks.length < 2) chunks = splitBySize(text, maxUnitChars);
    chunks = chunks.flatMap((chunk) => {
      if (chunk.body.length <= maxUnitChars) return [chunk];
      return splitBySize(chunk.body, maxUnitChars).map((part, i) => ({
        label: `${chunk.label} (${i + 1})`,
        body: part.body,
      }));
    });
    for (const chunk of chunks) {
      const body = `${chunk.label}\n\n${chunk.body}`.trim();
      const unit: StoredUnit = {
        index,
        id: `u${index}`,
        label: chunk.label.length > 80 ? chunk.label.slice(0, 80) : chunk.label,
        sourceFile: basename(file),
        charStart: 0,
        charEnd: body.length,
        tokens: countTokens(body),
        text: body,
      };
      units.push(StoredUnitSchema.parse(unit));
      index += 1;
    }
  }

  if (units.length === 0) throw new Error("Ingest produced zero units");
  for (let i = 0; i < units.length; i += 1) {
    const unit = units[i];
    if (unit) unit.index = i;
  }

  const corpusHash = sha256Hex(allText.join("\n\n"));
  const tokens = units.reduce((sum, unit) => sum + unit.tokens, 0);
  const manifest: CorpusManifest = CorpusManifestSchema.parse({
    corpusId,
    title,
    unitCount: units.length,
    tokens,
    corpusHash,
    createdAt: new Date().toISOString(),
  });

  await mkdir(outputDir, { recursive: true });
  await writeFile(join(outputDir, "units.jsonl"), units.map((u) => JSON.stringify(u)).join("\n"), "utf8");
  await writeFile(join(outputDir, "corpus.json"), JSON.stringify(manifest, null, 2), "utf8");

  return { units, manifest };
}

export async function loadUnits(dataDir: string): Promise<StoredUnit[]> {
  const raw = await readFile(join(dataDir, "units.jsonl"), "utf8");
  return raw
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .map((line) => StoredUnitSchema.parse(JSON.parse(line)));
}

export async function loadManifest(dataDir: string): Promise<CorpusManifest> {
  const raw = await readFile(join(dataDir, "corpus.json"), "utf8");
  return CorpusManifestSchema.parse(JSON.parse(raw));
}
