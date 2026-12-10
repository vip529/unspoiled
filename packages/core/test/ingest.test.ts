import { describe, expect, it } from "vitest";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ingestCorpus } from "../src/index.ts";

describe("ingestCorpus", () => {
  it("trims Gutenberg boilerplate and splits chapters", async () => {
    const dir = await mkdtemp(join(tmpdir(), "unspoiled-"));
    const text = [
      "The Project Gutenberg eBook of Test",
      "*** START OF THE PROJECT GUTENBERG EBOOK TEST ***",
      "CHAPTER I.",
      "Holmes met Watson. ".repeat(50),
      "CHAPTER II.",
      "They solved a case. ".repeat(50),
      "*** END OF THE PROJECT GUTENBERG EBOOK TEST ***",
      "License boilerplate ".repeat(100),
    ].join("\n\n");
    await writeFile(join(dir, "book.txt"), text);

    const { units, manifest } = await ingestCorpus({
      corpusId: "test",
      title: "Test",
      inputDir: dir,
      outputDir: join(dir, "out"),
    });

    expect(units.map((unit) => unit.label)).toEqual(["CHAPTER I.", "CHAPTER II."]);
    expect(manifest.unitCount).toBe(2);
    expect(units.some((unit) => unit.text.includes("License boilerplate"))).toBe(false);
    expect(units.every((unit, index) => unit.index === index)).toBe(true);
  });
});
