import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod/v4";
import { type LlmResponse, type ModelFailureReason } from "@arena/shared";
import type { CallModel, ModelResult } from "./modelResult";

export const MAX_TOKENS = 3000;
export const MODEL_NAME = "claude-haiku-5-5";

const actionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("rest") }),
  z.object({ type: z.literal("hide") }),
  z.object({ type: z.literal("forage") }),
  z.object({ type: z.literal("hunt"), targetId: z.string() }),
  z.object({ type: z.literal("move_to"), zoneId: z.string() }),
  z.object({ type: z.literal("betray"), allyId: z.string() }),
  z.object({ type: z.literal("accept_alliance"), proposerId: z.string() }),
  z.object({ type: z.literal("propose_alliance"), tributeId: z.string() }),
]);

export const llmResponseSchema = z.object({
  intent: z.string(),
  action: actionSchema,
  tagUpdates: z.array(
    z.object({
      tributeId: z.string(),
      tags: z.array(z.string()),
    }),
  ),
  line: z.string(),
}) satisfies z.ZodType<LlmResponse>;

export const narratorResponseSchema = z.object({
  lines: z.array(z.object({ seq: z.number(), text: z.string() })),
});
export type NarratorResponse = z.infer<typeof narratorResponseSchema>;

export const NARRATOR_MAX_TOKENS = 3000;

// Tokens billed for one call, from response.usage. Billing metadata only: it never reaches the
// engine or AgentDecision. Output tokens include the model's thinking.
export type Usage = {
  inputTokens: number;
  outputTokens: number;
  cacheWriteTokens: number;
  cacheReadTokens: number;
};
export type OnUsage = (usage: Usage) => void;

// The result of one structured-output call: the parsed output, or why there isn't one.
export type StructuredResult<T> =
  | { kind: "reply"; output: T }
  | { kind: "failure"; reason: ModelFailureReason };

// onUsage (optional) hears about every call that got a response, including refusals and
// cut-off replies, because those are billed too. Used by the batch runner to measure cost.
export function makeClaudeCallModel(client: Anthropic, onUsage?: OnUsage): CallModel {
  return async function callModel(
    system: string,
    user: string,
  ): Promise<ModelResult> {
    const result = await callStructured(
      client,
      llmResponseSchema,
      system,
      user,
      MAX_TOKENS,
      onUsage,
    );
    return result.kind === "reply"
      ? { kind: "reply", llmResponse: result.output }
      : result;
  };
}

// The narrator's call: same client, same error handling, its own schema.
export function makeClaudeNarratorCallModel(
  client: Anthropic,
  onUsage?: OnUsage,
): (system: string, user: string) => Promise<StructuredResult<NarratorResponse>> {
  return (system, user) =>
    callStructured(
      client,
      narratorResponseSchema,
      system,
      user,
      NARRATOR_MAX_TOKENS,
      onUsage,
    );
}

// One structured-output call. Expected failures (timeouts, rate limits, refusals, cut-off or
// unparseable output) come back as { kind: "failure" }; anything else (bad request, auth) throws,
// because that's a problem with the code or setup, not with this call.
async function callStructured<S extends z.ZodType>(
  client: Anthropic,
  schema: S,
  system: string,
  user: string,
  maxTokens: number,
  onUsage?: OnUsage,
): Promise<StructuredResult<z.infer<S>>> {
  let response;
  try {
    response = await client.messages.parse({
      model: MODEL_NAME,
      max_tokens: maxTokens,
      system: [
        {
          type: "text",
          text: system,
          cache_control: { type: "ephemeral" },
        },
      ],
      messages: [
        {
          role: "user",
          content: user,
        },
      ],
      output_config: {
        effort: "low",
        format: zodOutputFormat(schema),
      },
    });
  } catch (error) {
    if (error instanceof Anthropic.APIConnectionTimeoutError) {
      return { kind: "failure", reason: "timeout" };
    }
    if (error instanceof Anthropic.APIConnectionError) {
      return { kind: "failure", reason: "connection" };
    }
    if (error instanceof Anthropic.RateLimitError) {
      return { kind: "failure", reason: "rateLimit" };
    }
    if (error instanceof Anthropic.RequestTimeoutError) {
      return { kind: "failure", reason: "timeout" };
    }
    if (error instanceof Anthropic.InternalServerError) {
      return { kind: "failure", reason: "serverError" };
    }
    throw error;
  }

  onUsage?.({
    inputTokens: response.usage.input_tokens,
    outputTokens: response.usage.output_tokens,
    cacheWriteTokens: response.usage.cache_creation_input_tokens ?? 0,
    cacheReadTokens: response.usage.cache_read_input_tokens ?? 0,
  });

  switch (response.stop_reason) {
    case "refusal":
      return { kind: "failure", reason: "refusal" };
    case "max_tokens":
      return { kind: "failure", reason: "maxTokens" };
  }

  if (response.parsed_output === null) {
    return { kind: "failure", reason: "invalidOutput" };
  }

  return { kind: "reply", output: response.parsed_output as z.infer<S> };
}
