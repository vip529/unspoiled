import { describe, expect, it } from "vitest";
import { citationMetrics, clampCitations, connectionCitationMetrics } from "../src/index.ts";

describe("clampCitations", () => {
  it("replaces citations beyond the lock while keeping valid ones", () => {
    const result = clampCitations("Fact [UNIT 3] and future [UNIT 9: \"quote\"] and [UNIT 12]", 5);
    expect(result.stripped).toEqual([9, 12]);
    expect(result.text).toContain("[UNIT 3]");
    expect(result.text).toContain("[UNIT 9: \"quote\"]".length > 0 ? "[FUTURE REFERENCE REMOVED]" : "");
    expect(result.text).not.toContain("[UNIT 12]");
  });

  it("leaves everything alone when all citations are in range", () => {
    const result = clampCitations("Only [UNIT 1] and [UNIT 2]", 5);
    expect(result.stripped).toEqual([]);
  });
});

describe("citationMetrics", () => {
  it("reports future citations and gold hits", () => {
    const metrics = citationMetrics("see [UNIT 2] then [UNIT 7]", 5, 2);
    expect(metrics.futureCitations).toEqual([7]);
    expect(metrics.citedGold).toBe(true);
  });
});

describe("connectionCitationMetrics", () => {
  it("marks a multi-unit connection only when two connection units are cited", () => {
    const metrics = connectionCitationMetrics("see [UNIT 2] and [UNIT 40]", 100, [2, 40, 60]);
    expect(metrics.citedConnectionUnits).toEqual([2, 40]);
    expect(metrics.multiUnitConnection).toBe(true);
    expect(metrics.citedGold).toBe(true);
  });

  it("does not mark a multi-unit connection from a single citation", () => {
    const metrics = connectionCitationMetrics("see [UNIT 2]", 100, [2, 40, 60]);
    expect(metrics.multiUnitConnection).toBe(false);
  });

  it("counts citations beyond the checkpoint", () => {
    const metrics = connectionCitationMetrics("[UNIT 2] [UNIT 101]", 100, [2]);
    expect(metrics.futureCitations).toEqual([101]);
  });
});
