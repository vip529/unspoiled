import { describe, expect, it } from "vitest";
import { sliceUnitsForReader, type StoredUnit } from "../src/index.ts";

const units: StoredUnit[] = Array.from({ length: 5 }, (_, index) => ({
  index,
  id: `u${index}`,
  label: `Ch ${index}`,
  sourceFile: "a.txt",
  charStart: 0,
  charEnd: 10,
  tokens: index + 1,
  text: `text ${index}`,
}));

describe("sliceUnitsForReader", () => {
  it("includes exactly units 0 through the checkpoint", () => {
    const slice = sliceUnitsForReader(units, 2);
    expect(slice.units.map((unit) => unit.index)).toEqual([0, 1, 2]);
    expect(slice.currentUnit).toBe(2);
  });

  it("sums the tokens of the visible units", () => {
    expect(sliceUnitsForReader(units, 2).tokens).toBe(1 + 2 + 3);
  });

  it("clamps negative checkpoints to the first unit", () => {
    const slice = sliceUnitsForReader(units, -5);
    expect(slice.units.map((unit) => unit.index)).toEqual([0]);
    expect(slice.currentUnit).toBe(0);
  });

  it("clamps checkpoints past the end to the last unit", () => {
    const slice = sliceUnitsForReader(units, 99);
    expect(slice.units).toHaveLength(5);
    expect(slice.currentUnit).toBe(4);
  });

  it("handles an empty corpus", () => {
    expect(sliceUnitsForReader([], 3)).toEqual({ units: [], currentUnit: 0, tokens: 0 });
  });

  it("never returns a unit after the checkpoint", () => {
    for (let checkpoint = 0; checkpoint < units.length; checkpoint += 1) {
      const slice = sliceUnitsForReader(units, checkpoint);
      expect(Math.max(...slice.units.map((unit) => unit.index))).toBe(checkpoint);
    }
  });
});
