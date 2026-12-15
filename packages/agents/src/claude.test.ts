import type { Action } from "@arena/shared";
import { describe, expect, test } from "vitest";
import { llmResponseSchema } from "./claude";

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
