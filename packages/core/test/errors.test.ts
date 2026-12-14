import { describe, expect, it } from "vitest";
import { SavantError, describeSavantFailure, formatSavantFailure } from "../src/index.ts";

describe("describeSavantFailure", () => {
  it("treats 429 as rate limit even when the body mentions credit or quota", () => {
    for (const body of ["insufficient_quota", "credit balance exhausted", "rate limit reached"]) {
      const failure = describeSavantFailure(new SavantError("Savant API 429", 429, body));
      expect(failure.kind).toBe("rate-limit");
      expect(failure.message.toLowerCase()).not.toContain("balance");
      expect(failure.message.toLowerCase()).not.toContain("zero");
      expect(failure.retryable).toBe(true);
    }
  });

  it("reports billing on 402", () => {
    const failure = describeSavantFailure(new SavantError("Savant API 402", 402, "payment required"));
    expect(failure.kind).toBe("billing");
    expect(failure.retryable).toBe(false);
    expect(failure.message).toContain("credit");
  });

  it("reports access problems on 401 and 403", () => {
    for (const status of [401, 403]) {
      expect(describeSavantFailure(new SavantError("denied", status)).kind).toBe("access");
    }
  });

  it("reports timeouts and downtime as retryable", () => {
    expect(describeSavantFailure(new SavantError("gateway timeout", 504)).kind).toBe("timeout");
    expect(describeSavantFailure(new SavantError("server error", 503)).kind).toBe("unavailable");
    const abort = new Error("The operation was aborted");
    abort.name = "TimeoutError";
    expect(describeSavantFailure(abort).kind).toBe("timeout");
    expect(describeSavantFailure(new TypeError("fetch failed")).kind).toBe("unavailable");
  });

  it("reports oversized input without retrying", () => {
    const failure = describeSavantFailure(new SavantError("too large", 413));
    expect(failure.kind).toBe("invalid-request");
    expect(failure.retryable).toBe(false);
  });

  it("passes through ordinary errors", () => {
    const failure = describeSavantFailure(new Error("Unit 9 not found"));
    expect(failure.kind).toBe("unknown");
    expect(formatSavantFailure(failure)).toContain("Unit 9 not found");
  });
});
