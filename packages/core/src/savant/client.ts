import { z } from "zod";
import { Agent, fetch as undiciFetch } from "undici";
import { DiskCache } from "../cache/diskCache.ts";

export type ChatRole = "system" | "user" | "assistant";

export type ChatMessage = { role: ChatRole; content: string };

export type SavantOptions = {
  apiKey: string;
  baseUrl?: string;
  model?: string;
  cacheDir?: string;
  promptVersion?: string;
  temperature?: number;
  timeoutMs?: number;
  maxRetries?: number;
  logger?: (line: string) => void;
};

export type ChatRequest = {
  messages: ChatMessage[];
  json?: boolean;
  maxTokens?: number;
  temperature?: number;
  cache?: boolean;
  cacheOnly?: boolean;
  cacheTag?: string;
};

export type ChatResult = {
  text: string;
  cached: boolean;
  usage?: { promptTokens?: number; completionTokens?: number };
};

export class SavantError extends Error {
  readonly status?: number;
  readonly body?: string;
  readonly retryAfterMs?: number;

  constructor(message: string, status?: number, body?: string, retryAfterMs?: number) {
    super(message);
    this.name = "SavantError";
    this.status = status;
    this.body = body;
    this.retryAfterMs = retryAfterMs;
  }
}

export class JsonValidationError extends Error {
  readonly raw: string;
  readonly issues: z.ZodIssue[];

  constructor(raw: string, issues: z.ZodIssue[]) {
    super("Savant response failed schema validation");
    this.name = "JsonValidationError";
    this.raw = raw;
    this.issues = issues;
  }
}

export function extractJsonObject(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced?.[1] ?? text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end <= start) throw new SavantError("No JSON object found in response");
  return candidate.slice(start, end + 1);
}

export function parseWithSchema<S extends z.ZodTypeAny>(schema: S, text: string): z.output<S> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(extractJsonObject(text));
  } catch (error) {
    if (error instanceof SavantError) throw error;
    throw new SavantError(`Response is not valid JSON: ${String(error)}`, undefined, text.slice(0, 2000));
  }
  const result = schema.safeParse(parsed);
  if (!result.success) throw new JsonValidationError(text, result.error.issues);
  return result.data;
}

const DEFAULT_BASE_URL = "https://api.subq.ai/v1";
const DEFAULT_MODEL = "subq-savant-1.4";
const DEFAULT_TIMEOUT_MS = 15 * 60 * 1000;

export class SavantClient {
  private readonly options: SavantOptions;
  private readonly baseUrl: string;
  readonly model: string;
  private readonly cache?: DiskCache;
  private readonly promptVersion: string;
  private readonly temperature: number;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly dispatcher: Agent;

  constructor(options: SavantOptions) {
    this.options = options;
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/$/, "");
    this.model = options.model ?? DEFAULT_MODEL;
    this.cache = options.cacheDir ? new DiskCache(options.cacheDir) : undefined;
    this.promptVersion = options.promptVersion ?? "v1";
    this.temperature = options.temperature ?? 1;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.maxRetries = options.maxRetries ?? 3;
    this.dispatcher = new Agent({ headersTimeout: 0, bodyTimeout: 0, connectTimeout: 60_000 });
  }

  static fromEnv(
    env: Record<string, string | undefined> = process.env,
    overrides: Partial<SavantOptions> = {},
  ): SavantClient {
    const apiKey = overrides.apiKey ?? env.SUBQ_API_KEY;
    if (!apiKey) throw new SavantError("SUBQ_API_KEY is not set");
    return new SavantClient({
      ...overrides,
      apiKey,
      baseUrl: overrides.baseUrl ?? env.SUBQ_BASE_URL,
      model: overrides.model ?? env.SUBQ_MODEL,
      cacheDir: overrides.cacheDir ?? env.UNSPOILED_CACHE_DIR,
      timeoutMs:
        overrides.timeoutMs ?? (env.SUBQ_TIMEOUT_MS ? Number(env.SUBQ_TIMEOUT_MS) : undefined),
    });
  }

  private async request(body: Record<string, unknown>): Promise<ChatResult> {
    let lastError: unknown;
    for (let attempt = 0; attempt <= this.maxRetries; attempt += 1) {
      try {
        const response = await undiciFetch(`${this.baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${this.options.apiKey}`,
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(this.timeoutMs),
          dispatcher: this.dispatcher,
        });
        if (!response.ok) {
          const text = await response.text();
          const retryAfter = Number(response.headers.get("retry-after"));
          const retryAfterMs = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : undefined;
          if (response.status === 429 || response.status >= 500) {
            throw new SavantError(`Savant API ${response.status}`, response.status, text, retryAfterMs);
          }
          throw new SavantError(`Savant API ${response.status}: ${text.slice(0, 500)}`, response.status, text);
        }
        const data = (await response.json()) as {
          choices?: { message?: { content?: string } }[];
          usage?: { prompt_tokens?: number; completion_tokens?: number };
        };
        const text = data.choices?.[0]?.message?.content;
        if (typeof text !== "string" || text.length === 0) {
          throw new SavantError("Savant returned an empty response");
        }
        return {
          text,
          cached: false,
          usage: {
            promptTokens: data.usage?.prompt_tokens,
            completionTokens: data.usage?.completion_tokens,
          },
        };
      } catch (error) {
        lastError = error;
        const cause =
          error instanceof Error && "cause" in error
            ? (error as Error & { cause?: unknown }).cause
            : undefined;
        const causeText =
          cause instanceof Error ? `${cause.name}: ${cause.message}` : cause ? String(cause) : "";
        this.options.logger?.(
          `savant attempt ${attempt + 1} failed: ${error instanceof Error ? error.message : String(error)}${causeText ? ` (${causeText})` : ""}`,
        );
        if (error instanceof SavantError && error.status && error.status < 500 && error.status !== 429) {
          throw error;
        }
        if (attempt === this.maxRetries) break;
        const retryAfter =
          error instanceof SavantError && error.retryAfterMs ? error.retryAfterMs : undefined;
        const delay =
          retryAfter ?? Math.min(60_000, 5_000 * 2 ** attempt) + Math.floor(Math.random() * 1_000);
        this.options.logger?.(`savant retry in ${Math.round(delay / 1000)}s`);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
    throw lastError instanceof Error ? lastError : new SavantError(String(lastError));
  }

  async chat(request: ChatRequest): Promise<ChatResult> {
    const temperature = request.temperature ?? this.temperature;
    const body: Record<string, unknown> = {
      model: this.model,
      messages: request.messages,
      temperature,
    };
    if (request.maxTokens) body.max_tokens = request.maxTokens;
    if (request.json) body.response_format = { type: "json_object" };

    const useCache = this.cache && request.cache !== false;
    const key = DiskCache.key({
      kind: "chat",
      model: this.model,
      promptVersion: this.promptVersion,
      cacheTag: request.cacheTag ?? null,
      body,
    });

    if (useCache) {
      const hit = await this.cache!.get<ChatResult>(key);
      if (hit) return { ...hit, cached: true };
      if (request.cacheOnly) throw new SavantError("Cache miss in cache-only mode");
    }

    const result = await this.request(body);
    if (useCache) await this.cache!.set(key, result);
    return result;
  }

  async json<S extends z.ZodTypeAny>(schema: S, request: ChatRequest): Promise<z.output<S>> {
    const result = await this.chat({ ...request, json: true });
    return parseWithSchema(schema, result.text);
  }
}
