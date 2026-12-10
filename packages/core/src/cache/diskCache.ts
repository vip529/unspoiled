import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { sha256Hex } from "../ingest/tokenizer.ts";

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
    a.localeCompare(b),
  );
  return `{${entries.map(([key, val]) => `${JSON.stringify(key)}:${stableStringify(val)}`).join(",")}}`;
}

export type CacheRecord<T> = {
  key: string;
  createdAt: string;
  value: T;
};

export class DiskCache {
  private readonly root: string;

  constructor(root: string) {
    this.root = root;
  }

  static key(parts: unknown): string {
    return sha256Hex(stableStringify(parts));
  }

  private pathFor(key: string): string {
    return join(this.root, `${key}.json`);
  }

  async get<T>(key: string): Promise<T | null> {
    try {
      const raw = await readFile(this.pathFor(key), "utf8");
      const record = JSON.parse(raw) as CacheRecord<T>;
      return record.value ?? null;
    } catch {
      return null;
    }
  }

  async set<T>(key: string, value: T): Promise<void> {
    const path = this.pathFor(key);
    await mkdir(dirname(path), { recursive: true });
    const record: CacheRecord<T> = {
      key,
      createdAt: new Date().toISOString(),
      value,
    };
    await writeFile(path, JSON.stringify(record, null, 2), "utf8");
  }
}
