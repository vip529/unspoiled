import { createHash } from "node:crypto";

const TOKEN_PATTERN = /[A-Za-z]+(?:'[A-Za-z]+)?|\d+|[^\sA-Za-z\d]/g;

export function countTokens(text: string): number {
  const matches = text.match(TOKEN_PATTERN);
  return matches ? matches.length : 0;
}

export function sha256Hex(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

export function hashText(text: string): string {
  return sha256Hex(text);
}
