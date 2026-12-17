import type { Action, Perception } from "@arena/shared";
import { describe, expect, test } from "vitest";
import { legalActions } from "./legalActions";
import { makePerception } from "./testFixtures";

// legalActions(perception) is the single source of truth for what a tribute may do this round.
// The menu in the user message, decide's game gate and the random agent all use it, so these
// rules mirror the gate rules in docs/alliances.md and the old checks in decide.

// Self is t1 (from makePerception). Helpers to build visible tributes and a perception
// where self has an ally, so each test changes only what it is about.
function visible(tributeId: string, allyId: string | null = null) {
  return {
    tributeId,
    name: `Tribute ${tributeId}`,
    hidLastRound: false,
    condition: "healthy" as const,
    allyId,
  };
}

function withSelfAlly(
  allyId: string | null,
  overrides: Partial<Perception> = {},
) {
  return makePerception({
    ...overrides,
    self: { ...makePerception().self, allyId },
  });
}

function ofType<T extends Action["type"]>(actions: Action[], type: T) {
  return actions.filter((a) => a.type === type);
}

describe("legalActions", () => {
  // Always available

  test("forage, hide and rest are always legal, even with nothing around", () => {
    const actions = legalActions(
      makePerception({
        visibleTributes: [],
        adjacentZoneIds: [],
        pendingOffers: [],
        zone: { zoneId: "forest", food: 0, water: 0, cover: 0 },
      }),
    );

    expect(actions).toContainEqual({ type: "forage" });
    expect(actions).toContainEqual({ type: "hide" });
    expect(actions).toContainEqual({ type: "rest" });
  });

  test("with nothing around, forage, hide and rest are the only legal actions", () => {
    const actions = legalActions(
      makePerception({
        visibleTributes: [],
        adjacentZoneIds: [],
        pendingOffers: [],
      }),
    );

    expect(actions).toHaveLength(3);
  });

  // move_to

  test("one move_to per adjacent zone, and no others", () => {
    const actions = legalActions(
      makePerception({ adjacentZoneIds: ["centre", "ridge"] }),
    );

    expect(ofType(actions, "move_to")).toEqual([
      { type: "move_to", zoneId: "centre" },
      { type: "move_to", zoneId: "ridge" },
    ]);
  });

  // hunt

  test("one hunt per visible tribute", () => {
    const actions = legalActions(
      makePerception({ visibleTributes: [visible("t2"), visible("t3")] }),
    );

    expect(ofType(actions, "hunt")).toEqual([
      { type: "hunt", targetId: "t2" },
      { type: "hunt", targetId: "t3" },
    ]);
  });

  test("no hunt on a tribute who isn't visible", () => {
    const actions = legalActions(
      makePerception({ visibleTributes: [visible("t2")] }),
    );

    expect(actions).not.toContainEqual({ type: "hunt", targetId: "t3" });
  });

  test("no hunt on your own ally (you must betray first)", () => {
    const actions = legalActions(
      withSelfAlly("t2", {
        visibleTributes: [visible("t2", "t1"), visible("t3")],
      }),
    );

    expect(actions).not.toContainEqual({ type: "hunt", targetId: "t2" });
    expect(actions).toContainEqual({ type: "hunt", targetId: "t3" });
  });

  test("you can hunt a tribute who is allied with someone else", () => {
    const actions = legalActions(
      makePerception({ visibleTributes: [visible("t2", "t3")] }),
    );

    expect(actions).toContainEqual({ type: "hunt", targetId: "t2" });
  });

  // propose_alliance

  test("one proposal per visible tribute with no ally, when you have no ally", () => {
    const actions = legalActions(
      makePerception({ visibleTributes: [visible("t2"), visible("t3")] }),
    );

    expect(ofType(actions, "propose_alliance")).toEqual([
      { type: "propose_alliance", tributeId: "t2" },
      { type: "propose_alliance", tributeId: "t3" },
    ]);
  });

  test("no proposal to a visible tribute who already has an ally", () => {
    const actions = legalActions(
      makePerception({ visibleTributes: [visible("t2", "t4"), visible("t3")] }),
    );

    expect(actions).not.toContainEqual({
      type: "propose_alliance",
      tributeId: "t2",
    });
    expect(actions).toContainEqual({
      type: "propose_alliance",
      tributeId: "t3",
    });
  });

  test("no proposals at all while you already have an ally", () => {
    const actions = legalActions(
      withSelfAlly("t3", {
        visibleTributes: [visible("t2"), visible("t3", "t1")],
      }),
    );

    expect(ofType(actions, "propose_alliance")).toEqual([]);
  });

  test("no proposal to a tribute who isn't visible", () => {
    const actions = legalActions(makePerception({ visibleTributes: [] }));

    expect(ofType(actions, "propose_alliance")).toEqual([]);
  });

  // accept_alliance

  test("one accept per offer waiting for you, when you have no ally", () => {
    const actions = legalActions(
      makePerception({
        visibleTributes: [visible("t2"), visible("t3")],
        pendingOffers: ["t2", "t3"],
      }),
    );

    expect(ofType(actions, "accept_alliance")).toEqual([
      { type: "accept_alliance", proposerId: "t2" },
      { type: "accept_alliance", proposerId: "t3" },
    ]);
  });

  test("no accept from a tribute with no offer waiting for you", () => {
    const actions = legalActions(
      makePerception({ visibleTributes: [visible("t2")], pendingOffers: [] }),
    );

    expect(ofType(actions, "accept_alliance")).toEqual([]);
  });

  test("no accepts at all while you already have an ally", () => {
    const actions = legalActions(
      withSelfAlly("t3", {
        visibleTributes: [visible("t2"), visible("t3", "t1")],
        pendingOffers: ["t2"],
      }),
    );

    expect(ofType(actions, "accept_alliance")).toEqual([]);
  });

  // Open decisions (the current gate allows these; sim would fail them with
  // proposerGone / proposerAllied). Decide, then write the test.
  test("no accept from a proposer who isn't visible (dead or moved away)", () => {
    const actions = legalActions(
      makePerception({
        visibleTributes: [],
        pendingOffers: ["t2", "t3"],
      }),
    );

    expect(ofType(actions, "accept_alliance")).toEqual([]);
  });
  test("no accept from a proposer who is now allied with someone else", () => {
    const actions = legalActions(
      makePerception({
        visibleTributes: [visible("t2", "t3")],
        pendingOffers: ["t2", "t3"],
      }),
    );

    expect(ofType(actions, "accept_alliance")).toEqual([]);
  });

  // betray

  test("betray is legal on your ally when they're visible", () => {
    const actions = legalActions(
      withSelfAlly("t2", { visibleTributes: [visible("t2", "t1")] }),
    );

    expect(ofType(actions, "betray")).toEqual([
      { type: "betray", allyId: "t2" },
    ]);
  });

  test("no betray when your ally isn't visible", () => {
    const actions = legalActions(
      withSelfAlly("t2", { visibleTributes: [visible("t3")] }),
    );

    expect(ofType(actions, "betray")).toEqual([]);
  });

  test("no betray when you have no ally", () => {
    const actions = legalActions(
      makePerception({ visibleTributes: [visible("t2")] }),
    );

    expect(ofType(actions, "betray")).toEqual([]);
  });

  test("no betray on a visible tribute who isn't your ally", () => {
    const actions = legalActions(
      withSelfAlly("t3", {
        visibleTributes: [visible("t2"), visible("t3", "t1")],
      }),
    );

    expect(actions).not.toContainEqual({ type: "betray", allyId: "t2" });
  });

  // Determinism

  test("the same perception always gives the same list in the same order", () => {
    // The random agent picks from this list with a seeded RNG, so the order must not vary.
    const perception = makePerception({
      visibleTributes: [visible("t2"), visible("t3")],
      pendingOffers: ["t2"],
    });

    expect(legalActions(perception)).toEqual(legalActions(perception));
  });
});
