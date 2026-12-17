import {
  type Memory,
  type Tags,
  type TributeConfig,
  type TributeId,
  type AgentDecision,
  MODEL_FAILURE_REASONS,
  MAX_LINE_LENGTH,
} from "@arena/shared";
import { describe, expect, test } from "vitest";
import { makeDecide } from "./decide";
import {
  failureWith,
  makePerception,
  makeTributeConfig,
  replyWith,
} from "./testFixtures";
import { fallbackAction } from "./fallback";
import { legalActions } from "./legalActions";
import type { CallModel } from "./modelResult";

describe("decide", () => {
  const names = { t1: "Kael", t2: "Tribute Two", t3: "Tribute Three" };
  const tributes: TributeConfig[] = [makeTributeConfig()];
  const memory: Memory = { recent: [], facts: {} };
  const tags: Record<TributeId, Tags> = {};

  test.each(MODEL_FAILURE_REASONS.map((reason) => ({ reason })))(
    "ModelResult failure '$reason' -> fallback action with reason '$reason'",
    async ({ reason }) => {
      const callModel: CallModel = async () => failureWith(reason);
      const decide = makeDecide(callModel, tributes, names);
      const perception = makePerception();

      const decision = await decide(perception, memory, tags);

      const expected: AgentDecision = {
        source: "fallback",
        reason: reason,
        action: fallbackAction(perception),
        line: "",
        tagUpdates: {},
      };

      expect(decision).toEqual(expected);
    },
  );

  // Game Gate
  test("illegal hunt -> fallback action with reason 'illegalHunt' with no line or tagUpdates", async () => {
    const callModel: CallModel = async () =>
      replyWith({
        intent: "hunt",
        action: {
          type: "hunt",
          targetId: "t6",
        },
        tagUpdates: [{ tributeId: "t2", tags: ["a", "b"] }],
      });
    const decide = makeDecide(callModel, tributes, names);
    const perception = makePerception();

    const decision = await decide(perception, memory, tags);

    const expected: AgentDecision = {
      source: "fallback",
      reason: "illegalHunt",
      action: fallbackAction(perception),
      line: "",
      tagUpdates: {},
    };

    expect(decision).toMatchObject(expected);
  });

  test("illegal move -> fallback action with reason 'illegalMove' with no line or tagUpdates", async () => {
    const callModel: CallModel = async () =>
      replyWith({
        intent: "move",
        action: {
          type: "move_to",
          zoneId: "somewhere",
        },
        tagUpdates: [{ tributeId: "t2", tags: ["a", "b"] }],
      });
    const decide = makeDecide(callModel, tributes, names);
    const perception = makePerception();

    const decision = await decide(perception, memory, tags);

    const expected: AgentDecision = {
      source: "fallback",
      reason: "illegalMove",
      action: fallbackAction(perception),
      line: "",
      tagUpdates: {},
    };

    expect(decision).toMatchObject(expected);
  });

  test("line is too long -> same response with line truncated", async () => {
    const callModel: CallModel = async () =>
      replyWith({
        line: "a".repeat(1000),
      });
    const decide = makeDecide(callModel, tributes, names);
    const perception = makePerception();

    const decision = await decide(perception, memory, tags);

    const expected: AgentDecision = {
      source: "llm",
      action: {
        type: "rest",
      },
      line: "a".repeat(MAX_LINE_LENGTH),
      tagUpdates: {},
    };

    expect(decision).toEqual(expected);
  });

  test.todo(
    "line leak (normalised overlap check) -> same response with empty line",
    async () => {
      const callModel: CallModel = async () =>
        replyWith({
          line: "Cautious and observant. And I want to rest",
        });
      const decide = makeDecide(callModel, tributes, names);
      const perception = makePerception();

      const decision = await decide(perception, memory, tags);

      const expected: AgentDecision = {
        source: "llm",
        action: {
          type: "rest",
        },
        line: "",
        tagUpdates: {},
      };

      expect(decision).toEqual(expected);
    },
  );

  test("the same tributeId twice in tagUpdates -> last one wins", async () => {
    const callModel: CallModel = async () =>
      replyWith({
        tagUpdates: [
          { tributeId: "t2", tags: ["a", "b"] },
          { tributeId: "t2", tags: ["c", "d"] },
        ],
      });
    const decide = makeDecide(callModel, tributes, names);
    const perception = makePerception();

    const decision = await decide(perception, memory, tags);

    const expected: AgentDecision = {
      source: "llm",
      action: {
        type: "rest",
      },
      line: "I'll wait here.",
      tagUpdates: { t2: ["c", "d"] },
    };

    expect(decision).toEqual(expected);
  });

  test("a valid reply -> source: 'llm' with action, line and converted tags passed through", async () => {
    const callModel: CallModel = async () => replyWith({});
    const decide = makeDecide(callModel, tributes, names);
    const perception = makePerception();

    const decision = await decide(perception, memory, tags);

    const expected: AgentDecision = {
      source: "llm",
      action: {
        type: "rest",
      },
      line: "I'll wait here.",
      tagUpdates: {},
    };

    expect(decision).toEqual(expected);
  });

  test("a valid hunt on t2 -> source: 'llm' with action, line and converted tags passed through", async () => {
    const callModel: CallModel = async () =>
      replyWith({
        intent: "I want to hunt",
        action: {
          type: "hunt",
          targetId: "t2",
        },
        tagUpdates: [{ tributeId: "t2", tags: ["a", "b"] }],
        line: "I want to hunt",
      });

    const decide = makeDecide(callModel, tributes, names);
    const perception = makePerception();

    const decision = await decide(perception, memory, tags);

    const expected: AgentDecision = {
      source: "llm",
      action: {
        type: "hunt",
        targetId: "t2",
      },
      line: "I want to hunt",
      tagUpdates: { t2: ["a", "b"] },
    };

    expect(decision).toEqual(expected);
  });

  test("perception.self.tributeId isn't in tributes, so it throws", async () => {
    const callModel: CallModel = async () => replyWith({});

    const decide = makeDecide(callModel, tributes, names);
    const perception = makePerception({
      self: {
        ...makePerception().self,
        tributeId: "t3",
      },
    });

    await expect(() => decide(perception, memory, tags)).rejects.toThrow("t3");
  });

  test("the system contains the personality and user contains Round 1.", async () => {
    let received: { system: string; user: string } | undefined;

    const callModel: CallModel = async (system, user) => {
      received = { system, user };
      return replyWith();
    };

    const kael = makeTributeConfig(); // t1, "Cautious and observant."
    const mara = makeTributeConfig({
      tributeId: "t2",
      name: "Mara",
      personality: "Bold and reckless.",
    });

    const perception = makePerception({
      self: { ...makePerception().self, tributeId: "t2" },
    });

    const decide = makeDecide(callModel, [kael, mara], names);
    await decide(perception, memory, tags);

    expect(received?.system).toContain(mara.personality);
    expect(received?.system).not.toContain(kael.personality);
    expect(received?.user).toContain("Round 1.");
  });

  test("the fake throws a TypeError, so decide rejects.", async () => {
    const callModel: CallModel = async () => {
      throw new TypeError("bug in the adapter");
    };

    const decide = makeDecide(callModel, [makeTributeConfig()], names);

    await expect(decide(makePerception(), memory, tags)).rejects.toThrow(
      TypeError,
    );
  });

  // Alliances

  test("proposing to a visible tribute who already has an ally -> illegalProposal", async () => {
    const callModel: CallModel = async () =>
      replyWith({
        intent: "I want to form an alliance",
        action: {
          type: "propose_alliance",
          tributeId: "t2",
        },
        tagUpdates: [{ tributeId: "t2", tags: ["a", "b"] }],
      });
    const decide = makeDecide(callModel, tributes, names);
    const perception = makePerception({
      visibleTributes: [
        {
          tributeId: "t2",
          name: "Tribute Two",
          hidLastRound: false,
          condition: "healthy",
          allyId: "t3",
        },
      ],
    });

    const decision = await decide(perception, memory, tags);

    const expected: AgentDecision = {
      source: "fallback",
      reason: "illegalProposal",
      action: fallbackAction(perception),
      line: "",
      tagUpdates: {},
    };

    expect(decision).toMatchObject(expected);
  });

  test("proposing while you already have an ally -> illegalProposal", async () => {
    const callModel: CallModel = async () =>
      replyWith({
        intent: "I want to form an alliance",
        action: {
          type: "propose_alliance",
          tributeId: "t2",
        },
        tagUpdates: [{ tributeId: "t2", tags: ["a", "b"] }],
      });
    const decide = makeDecide(callModel, tributes, names);
    const perception = makePerception({
      self: {
        ...makePerception().self,
        allyId: "t3",
      },
    });

    const decision = await decide(perception, memory, tags);

    const expected: AgentDecision = {
      source: "fallback",
      reason: "illegalProposal",
      action: fallbackAction(perception),
      line: "",
      tagUpdates: {},
    };

    expect(decision).toMatchObject(expected);
  });

  test("proposing to someone who isn't visible -> illegalProposal", async () => {
    const callModel: CallModel = async () =>
      replyWith({
        intent: "I want to form an alliance",
        action: {
          type: "propose_alliance",
          tributeId: "t2",
        },
        tagUpdates: [{ tributeId: "t2", tags: ["a", "b"] }],
      });
    const decide = makeDecide(callModel, tributes, names);
    const perception = makePerception({
      visibleTributes: [],
    });

    const decision = await decide(perception, memory, tags);

    const expected: AgentDecision = {
      source: "fallback",
      reason: "illegalProposal",
      action: fallbackAction(perception),
      line: "",
      tagUpdates: {},
    };

    expect(decision).toMatchObject(expected);
  });

  test("accepting from someone with no offer waiting for you -> illegalAccept", async () => {
    const callModel: CallModel = async () =>
      replyWith({
        intent: "I want to form an alliance",
        action: {
          type: "accept_alliance",
          proposerId: "t2",
        },
        tagUpdates: [{ tributeId: "t2", tags: ["a", "b"] }],
      });
    const decide = makeDecide(callModel, tributes, names);
    const perception = makePerception({ pendingOffers: [] });

    const decision = await decide(perception, memory, tags);

    const expected: AgentDecision = {
      source: "fallback",
      reason: "illegalAccept",
      action: fallbackAction(perception),
      line: "",
      tagUpdates: {},
    };

    expect(decision).toMatchObject(expected);
  });

  test("accepting when you already have an alliance -> illegalAccept", async () => {

    const callModel: CallModel = async () =>
      replyWith({
        intent: "I want to form an alliance",
        action: {
          type: "accept_alliance",
          proposerId: "t2",
        },
        tagUpdates: [{ tributeId: "t2", tags: ["a", "b"] }],
      });
    const decide = makeDecide(callModel, tributes, names);
    const perception = makePerception({
      visibleTributes: [
        {
          tributeId: "t2",
          name: "Tribute 2",
          hidLastRound: false,
          condition: "healthy",
          allyId: null
        }
      ],
      self: {
        ...makePerception().self,
        allyId: "t3",
      },
      pendingOffers: ["t2"],
    });

    const decision = await decide(perception, memory, tags);

    const expected: AgentDecision = {
      source: "fallback",
      reason: "illegalAccept",
      action: fallbackAction(perception),
      line: "",
      tagUpdates: {},
    };

    expect(decision).toMatchObject(expected);
  });

  test("betraying someone who isn't your ally -> illegalBetray", async () => {
    const callModel: CallModel = async () =>
      replyWith({
        intent: "I want to betray a tribute that's not my ally",
        action: {
          type: "betray",
          allyId: "t2",
        },
        tagUpdates: [{ tributeId: "t2", tags: ["a", "b"] }],
        line: "I want to betray a tribute that's not my ally",
      });
    const decide = makeDecide(callModel, tributes, names);
    const perception = makePerception({
      visibleTributes: [
        {
          tributeId: "t2",
          name: "Tribute Two",
          hidLastRound: false,
          condition: "healthy",
          allyId: null,
        },
      ],
    });

    const decision = await decide(perception, memory, tags);

    const expected: AgentDecision = {
      source: "fallback",
      reason: "illegalBetray",
      action: fallbackAction(perception),
      line: "",
      tagUpdates: {},
    };

    expect(decision).toMatchObject(expected);
  });

  test("betraying someone who is your ally but isn't visible -> illegalBetray", async () => {
    const callModel: CallModel = async () =>
      replyWith({
        intent: "I want to betray a tribute that's not my ally",
        action: {
          type: "betray",
          allyId: "t2",
        },
        tagUpdates: [{ tributeId: "t2", tags: ["a", "b"] }],
        line: "I want to betray a tribute that's not my ally",
      });
    const decide = makeDecide(callModel, tributes, names);
    const perception = makePerception({
      visibleTributes: [],
      self: {
        ...makePerception().self,
        allyId: "t2",
      },
    });

    const decision = await decide(perception, memory, tags);

    const expected: AgentDecision = {
      source: "fallback",
      reason: "illegalBetray",
      action: fallbackAction(perception),
      line: "",
      tagUpdates: {},
    };

    expect(decision).toMatchObject(expected);
  });

  test("hunting your ally -> illegalHunt", async () => {
    const callModel: CallModel = async () =>
      replyWith({
        intent: "I hunt my ally",
        action: {
          type: "hunt",
          targetId: "t2",
        },
        tagUpdates: [{ tributeId: "t2", tags: ["a", "b"] }],
      });
    const decide = makeDecide(callModel, tributes, names);
    const perception = makePerception({
      visibleTributes: [
        {
          tributeId: "t2",
          name: "Tribute Two",
          hidLastRound: false,
          condition: "healthy",
          allyId: "t1",
        },
      ],
      self: {
        ...makePerception().self,
        allyId: "t2",
      },
    });

    const decision = await decide(perception, memory, tags);

    const expected: AgentDecision = {
      source: "fallback",
      reason: "illegalHunt",
      action: fallbackAction(perception),
      line: "",
      tagUpdates: {},
    };

    expect(decision).toMatchObject(expected);
  });

  test("a valid accept passes through with source 'llm'", async () => {
    const callModel: CallModel = async () =>
      replyWith({
        intent: "I want to ally",
        action: {
          type: "accept_alliance",
          proposerId: "t2",
        },
        tagUpdates: [{ tributeId: "t2", tags: ["a", "b"] }],
        line: "I want to ally",
      });
    const decide = makeDecide(callModel, tributes, names);
    const perception = makePerception({
      visibleTributes: [
        {
          tributeId: "t2",
          name: "Tribute Two",
          hidLastRound: false,
          condition: "healthy",
          allyId: null,
        },
      ],
      pendingOffers: ["t2"],
    });

    const decision = await decide(perception, memory, tags);

    const expected: AgentDecision = {
      source: "llm",
      action: { type: "accept_alliance", proposerId: "t2" },
      line: "I want to ally",
      tagUpdates: { t2: ["a", "b"] },
    };

    expect(decision).toEqual(expected);
  });

  test("a valid proposal passes through with source 'llm'", async () => {
    const callModel: CallModel = async () =>
      replyWith({
        intent: "I want to ally",
        action: {
          type: "propose_alliance",
          tributeId: "t2",
        },
        tagUpdates: [{ tributeId: "t2", tags: ["a", "b"] }],
        line: "I want to ally",
      });
    const decide = makeDecide(callModel, tributes, names);
    const perception = makePerception({
      visibleTributes: [
        {
          tributeId: "t2",
          name: "Tribute Two",
          hidLastRound: false,
          condition: "healthy",
          allyId: null,
        },
      ],
    });

    const decision = await decide(perception, memory, tags);

    const expected: AgentDecision = {
      source: "llm",
      action: { type: "propose_alliance", tributeId: "t2" },
      line: "I want to ally",
      tagUpdates: { t2: ["a", "b"] },
    };

    expect(decision).toEqual(expected);
  });

  test("a valid betray passes through with source 'llm'", async () => {
    const callModel: CallModel = async () =>
      replyWith({
        intent: "I want to betray my ally",
        action: {
          type: "betray",
          allyId: "t2",
        },
        tagUpdates: [{ tributeId: "t2", tags: ["a", "b"] }],
        line: "I want to betray my ally",
      });
    const decide = makeDecide(callModel, tributes, names);
    const perception = makePerception({
      self: {
        ...makePerception().self,
        allyId: "t2",
      },
      visibleTributes: [
        {
          tributeId: "t2",
          name: "Tribute Two",
          hidLastRound: false,
          condition: "healthy",
          allyId: "t1",
        },
      ],
    });

    const decision = await decide(perception, memory, tags);

    const expected: AgentDecision = {
      source: "llm",
      action: { type: "betray", allyId: "t2" },
      line: "I want to betray my ally",
      tagUpdates: { t2: ["a", "b"] },
    };

    expect(decision).toEqual(expected);
  });

  test("an illegal action records what the model tried and what was legal (debugging only)", async () => {
    const callModel: CallModel = async () =>
      replyWith({ action: { type: "move_to", zoneId: "somewhere" } });
    const decide = makeDecide(callModel, tributes, names);
    const perception = makePerception();

    const decision = await decide(perception, memory, tags);

    expect(decision.source).toBe("fallback");
    if (decision.source !== "fallback") return;
    expect(decision.rejected).toEqual({
      action: { type: "move_to", zoneId: "somewhere" },
      legal: legalActions(perception),
    });
  });

  test("a model failure (schema gate) has no rejected action", async () => {
    const callModel: CallModel = async () => ({ kind: "failure", reason: "invalidOutput" });
    const decide = makeDecide(callModel, tributes, names);

    const decision = await decide(makePerception(), memory, tags);

    expect(decision).not.toHaveProperty("rejected");
  });
});
