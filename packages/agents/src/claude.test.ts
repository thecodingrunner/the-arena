import type { Action } from "@arena/shared";
import { describe, expect, test } from "vitest";
import type Anthropic from "@anthropic-ai/sdk";
import { llmResponseSchema, makeClaudeCallModel, type Usage } from "./claude";

// The response schema is what structured outputs enforces on the model. If an action type is
// missing from it, the model physically can't choose that action: it silently picks the closest
// allowed one instead (this is how a missing `hunt` turned every hunt into a hide, with 0% fallbacks).
// `satisfies z.ZodType<LlmResponse>` can't catch that: a schema that allows *fewer* actions still
// satisfies the type. These tests check the other direction: every Action type is allowed.

// One example per action type. The mapped type makes this a compile error until a new Action type
// gets an example here, and each value must be the right shape for its key.
const exampleActions: { [K in Action["type"]]: Extract<Action, { type: K }> } =
  {
    forage: { type: "forage" },
    hide: { type: "hide" },
    rest: { type: "rest" },
    hunt: { type: "hunt", targetId: "t2" },
    move_to: { type: "move_to", zoneId: "centre" },
    propose_alliance: { type: "propose_alliance", tributeId: "t2" },
    accept_alliance: { type: "accept_alliance", proposerId: "t2" },
    betray: { type: "betray", allyId: "t2" },
  };

function reply(action: unknown) {
  return { intent: "plan", action, tagUpdates: [], line: "words" };
}

describe("llmResponseSchema", () => {
  test.each(Object.values(exampleActions))(
    "accepts every action type: $type",
    (action) => {
      expect(llmResponseSchema.safeParse(reply(action)).success).toBe(true);
    },
  );

  test("rejects an action type that doesn't exist", () => {
    expect(llmResponseSchema.safeParse(reply({ type: "fly" })).success).toBe(
      false,
    );
  });

  test("rejects a targeted action with its target field missing", () => {
    expect(llmResponseSchema.safeParse(reply({ type: "hunt" })).success).toBe(
      false,
    );
  });
});

// onUsage: the batch runner's cost meter. A fake client stands in for the API (no network, no cost).
function fakeClient(response: object): Anthropic {
  return { messages: { parse: async () => response } } as unknown as Anthropic;
}

const usage = {
  input_tokens: 1200,
  output_tokens: 300,
  cache_creation_input_tokens: 50,
  cache_read_input_tokens: 900,
};

describe("makeClaudeCallModel onUsage", () => {
  test("reports the response's token usage", async () => {
    const seen: Usage[] = [];
    const callModel = makeClaudeCallModel(
      fakeClient({
        stop_reason: "end_turn",
        parsed_output: reply({ type: "rest" }),
        usage,
      }),
      (u) => seen.push(u),
    );

    const result = await callModel("system", "user");

    expect(result.kind).toBe("reply");
    expect(seen).toEqual([
      { inputTokens: 1200, outputTokens: 300, cacheWriteTokens: 50, cacheReadTokens: 900 },
    ]);
  });

  test("a refusal is still billed, so it's still reported", async () => {
    const seen: Usage[] = [];
    const callModel = makeClaudeCallModel(
      fakeClient({ stop_reason: "refusal", parsed_output: null, usage }),
      (u) => seen.push(u),
    );

    const result = await callModel("system", "user");

    expect(result).toEqual({ kind: "failure", reason: "refusal" });
    expect(seen).toHaveLength(1);
  });

  test("missing cache fields count as 0", async () => {
    const seen: Usage[] = [];
    const callModel = makeClaudeCallModel(
      fakeClient({
        stop_reason: "end_turn",
        parsed_output: reply({ type: "rest" }),
        usage: { input_tokens: 10, output_tokens: 5, cache_creation_input_tokens: null, cache_read_input_tokens: null },
      }),
      (u) => seen.push(u),
    );

    await callModel("system", "user");

    expect(seen[0]).toEqual({ inputTokens: 10, outputTokens: 5, cacheWriteTokens: 0, cacheReadTokens: 0 });
  });
});
