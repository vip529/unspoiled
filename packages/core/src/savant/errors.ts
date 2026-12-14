import { SavantError } from "./client.ts";

export type SavantFailureKind =
  | "billing"
  | "access"
  | "rate-limit"
  | "timeout"
  | "unavailable"
  | "invalid-request"
  | "unknown";

export type SavantFailure = {
  kind: SavantFailureKind;
  title: string;
  message: string;
  retryable: boolean;
};

export function describeSavantFailure(error: unknown): SavantFailure {
  if (error instanceof SavantError) {
    const status = error.status;
    if (status === 402) {
      return {
        kind: "billing",
        title: "Payment required",
        message:
          "The SubQ API rejected this request for billing reasons. Add credit or check your plan; it was not retried.",
        retryable: false,
      };
    }
    if (status === 401 || status === 403) {
      return {
        kind: "access",
        title: "API access denied",
        message: "The API key was rejected or lacks access. Check SUBQ_API_KEY and its permissions.",
        retryable: false,
      };
    }
    if (status === 429) {
      const wait = error.retryAfterMs
        ? `Retry in about ${Math.ceil(error.retryAfterMs / 1000)}s. `
        : "";
      return {
        kind: "rate-limit",
        title: "Rate limited",
        message: `${wait}Wait and try again. If it persists, check your plan limits in the SubQ console.`,
        retryable: true,
      };
    }
    if (status === 408 || status === 504) {
      return {
        kind: "timeout",
        title: "Request timed out",
        message: "The SubQ API timed out. Retry; if it repeats, reduce the input size.",
        retryable: true,
      };
    }
    if (status === 413) {
      return {
        kind: "invalid-request",
        title: "Input too large",
        message:
          "The request exceeded the model's context limit. Shorten the text or lower the checkpoint.",
        retryable: false,
      };
    }
    if (status === 400 || status === 404 || status === 422) {
      return {
        kind: "invalid-request",
        title: "Request rejected",
        message: "The SubQ API rejected the request. Check the model name and the input.",
        retryable: false,
      };
    }
    if (status !== undefined && status >= 500) {
      return {
        kind: "unavailable",
        title: "SubQ API unavailable",
        message: "The service returned a server error. Retry shortly.",
        retryable: true,
      };
    }
  }
  if (error instanceof Error) {
    if (error.name === "TimeoutError" || error.name === "AbortError") {
      return {
        kind: "timeout",
        title: "Request timed out",
        message: "The request was aborted. Retry; if it repeats, reduce the input size.",
        retryable: true,
      };
    }
    if (error.name === "TypeError" || /fetch failed|network|ECONN/i.test(error.message)) {
      return {
        kind: "unavailable",
        title: "SubQ API unreachable",
        message: "The API could not be reached. Check your connection and retry.",
        retryable: true,
      };
    }
    return { kind: "unknown", title: "Unexpected error", message: error.message, retryable: false };
  }
  return { kind: "unknown", title: "Unexpected error", message: String(error), retryable: false };
}

export function formatSavantFailure(failure: SavantFailure): string {
  return `${failure.title}: ${failure.message}`;
}
