import { describe, expect, test } from "vitest";
import {
  filterEvents,
  findEvent,
  makeConfig,
  makeTributes,
  markDead,
  placeAll,
} from "./testFixtures";
import { createMatch } from "./createMatch";
import { resolveRound } from "./resolveRound";
import {
  arenaDefinitions,
  CLOSURE_INTERVAL,
  SUDDEN_DEATH_STEP,
  suddenDeathHazard,
  type GameState,
  type RoundActions,
} from "@arena/shared";
import { HAZARD_RESISTANCE_PER_POINT, MIN_HAZARD_DAMAGE } from "./rules";

// Step 11: hazards and zone closures, at the end of each round.
// Order: actions -> hazards -> closures (with forced moves) -> hunger tick.
//
// All tests use the "placeholder-events" test arena (shared/src/arenas.ts):
//   closureOrder: ridge -> river -> forest -> centre (final, never closes)
//   placeholder-heat:     map-wide, 6 damage, resisted by endurance, every day round (odd rounds)
//   placeholder-rockfall: zone "ridge", 20 damage, resisted by agility, rounds 3, 6, 9, ...
//
// createMatch starts at round 0, so resolveRound plays round state.round + 1.
// Setting state.round = N - 1 makes the next resolveRound play round N.

const ARENA = "placeholder-events";

function eventsMatch(tributeCount = 3, seed = 42): GameState {
  return createMatch(
    makeConfig({ arenaId: ARENA, seed, tributes: makeTributes(tributeCount) }),
  );
}

function allRest(state: GameState): RoundActions {
  const actions: RoundActions = {};
  for (const t of state.tributes) {
    if (t.alive) actions[t.tributeId] = { type: "rest" };
  }
  return actions;
}

// The damage the formula in sim/src/hazards.ts should give, computed independently here.
function expectedDamage(base: number, stat: number): number {
  return Math.max(
    MIN_HAZARD_DAMAGE,
    Math.round(base - stat * HAZARD_RESISTANCE_PER_POINT),
  );
}

// Every tribute in makeTributes has 5 in every stat.
const HEAT_DAMAGE = expectedDamage(6, 5);
const ROCKFALL_DAMAGE = expectedDamage(20, 5);

describe("hazards", () => {
  test("map-wide heat fires on a day round (round 1): one HazardStruck, scope map, no zone, location 'arena'", () => {
    const before = eventsMatch(8); // 8 tributes in 4 zones: no closure noise
    const { events } = resolveRound(before, allRest(before));

    const heat = filterEvents(
      events,
      "HazardStruck",
      (e) => e.hazardId === "placeholder-heat",
    );
    expect(heat).toHaveLength(1);
    expect(heat[0]).toMatchObject({
      scope: "map",
      zoneId: null,
      location: "arena",
      damage: 6,
    });
  });

  test("map-wide heat hits every living tribute, wherever they are, for the resisted damage", () => {
    const before = eventsMatch(8);
    before.tributes[0]!.position = "ridge";
    before.tributes[1]!.position = "river";
    const { events } = resolveRound(before, allRest(before));

    const heat = findEvent(
      events,
      "HazardStruck",
      (e) => e.hazardId === "placeholder-heat",
    )!;
    const afterHeat = events.filter((e) => e.seq > heat.seq);
    for (const t of before.tributes) {
      expect(
        findEvent(
          afterHeat,
          "TributeHealthChanged",
          (e) => e.tributeId === t.tributeId && e.delta === -HEAT_DAMAGE,
        ),
      ).toBeDefined();
    }
  });

  test("heat doesn't fire on a night round (round 2)", () => {
    const before = eventsMatch(8);
    before.round = 1;
    const { events } = resolveRound(before, allRest(before));

    expect(
      findEvent(
        events,
        "HazardStruck",
        (e) => e.hazardId === "placeholder-heat",
      ),
    ).toBeUndefined();
  });

  test("rockfall fires on its schedule (round 6, a night round) and hits only tributes in the ridge", () => {
    const before = eventsMatch(8);
    before.round = 5;
    placeAll(before, "centre");
    before.tributes[0]!.position = "ridge";
    const { events } = resolveRound(before, allRest(before));

    const rockfall = findEvent(
      events,
      "HazardStruck",
      (e) => e.hazardId === "placeholder-rockfall",
    );
    expect(rockfall).toMatchObject({
      scope: "zone",
      zoneId: "ridge",
      location: "ridge",
      damage: 20,
    });

    const hits = filterEvents(
      events.filter((e) => e.seq > rockfall!.seq),
      "TributeHealthChanged",
      (e) => e.delta < 0,
    );
    expect(hits.map((e) => e.tributeId)).toEqual(["t1"]);
    expect(hits[0]!.delta).toBe(-ROCKFALL_DAMAGE);
    expect(hits[0]!.cause).toEqual({ kind: "hazard", hazardId: rockfall!.hazardId });
  });

  test("rockfall doesn't fire off its schedule (round 4), and fires again on round 9", () => {
    const off = eventsMatch(8);
    off.round = 3;
    off.tributes[0]!.position = "ridge";
    expect(
      findEvent(
        resolveRound(off, allRest(off)).events,
        "HazardStruck",
        (e) => e.hazardId === "placeholder-rockfall",
      ),
    ).toBeUndefined();

    const on = eventsMatch(8);
    on.round = 8;
    on.tributes[0]!.position = "ridge";
    expect(
      findEvent(
        resolveRound(on, allRest(on)).events,
        "HazardStruck",
        (e) => e.hazardId === "placeholder-rockfall",
      ),
    ).toBeDefined();
  });

  test("a zone hazard never fires in a closed zone", () => {
    const before = eventsMatch(8);
    before.round = 5;
    before.closedZoneIds = ["ridge"];
    placeAll(before, "centre");
    const { events } = resolveRound(before, allRest(before));

    expect(
      findEvent(
        events,
        "HazardStruck",
        (e) => e.hazardId === "placeholder-rockfall",
      ),
    ).toBeUndefined();
  });

  test("resistance: a higher resisting stat takes less damage (agility vs rockfall)", () => {
    const before = eventsMatch(8);
    before.round = 5;
    placeAll(before, "centre");
    before.tributes[0]!.position = "ridge";
    before.tributes[1]!.position = "ridge";
    before.tributes[0]!.stats.agility = 10;
    before.tributes[1]!.stats.agility = 1;
    const { events } = resolveRound(before, allRest(before));

    const rockfall = findEvent(
      events,
      "HazardStruck",
      (e) => e.hazardId === "placeholder-rockfall",
    )!;
    const after = events.filter((e) => e.seq > rockfall.seq);
    const hitT1 = findEvent(
      after,
      "TributeHealthChanged",
      (e) => e.tributeId === "t1" && e.delta < 0,
    )!;
    const hitT2 = findEvent(
      after,
      "TributeHealthChanged",
      (e) => e.tributeId === "t2" && e.delta < 0,
    )!;

    expect(hitT1.delta).toBe(-expectedDamage(20, 10));
    expect(hitT2.delta).toBe(-expectedDamage(20, 1));
  });

  test("a hazard can kill: TributeDied with cause { kind: 'hazard', hazardId }", () => {
    const before = eventsMatch(8);
    before.round = 5;
    placeAll(before, "centre");
    before.tributes[0]!.position = "ridge";
    before.tributes[0]!.hp = 1;
    const { state: after, events } = resolveRound(before, allRest(before));

    expect(events).toContainEqual(
      expect.objectContaining({
        type: "TributeDied",
        victimId: "t1",
        cause: { kind: "hazard", hazardId: "placeholder-rockfall" },
      }),
    );
    expect(after.tributes[0]!.alive).toBe(false);
  });

  test("dead tributes aren't hit", () => {
    const before = eventsMatch(8);
    markDead(before, 1, 0);
    const { events } = resolveRound(before, allRest(before));

    const heat = findEvent(
      events,
      "HazardStruck",
      (e) => e.hazardId === "placeholder-heat",
    )!;
    expect(
      findEvent(
        events.filter((e) => e.seq > heat.seq),
        "TributeHealthChanged",
        (e) => e.tributeId === "t2",
      ),
    ).toBeUndefined();
  });

  test("hiding doesn't protect against a hazard", () => {
    const before = eventsMatch(8);
    const actions = allRest(before);
    actions["t1"] = { type: "hide" };
    const { events } = resolveRound(before, actions);

    const heat = findEvent(
      events,
      "HazardStruck",
      (e) => e.hazardId === "placeholder-heat",
    )!;
    expect(
      findEvent(
        events.filter((e) => e.seq > heat.seq),
        "TributeHealthChanged",
        (e) => e.tributeId === "t1" && e.delta === -HEAT_DAMAGE,
      ),
    ).toBeDefined();
  });
});

describe("zone closures", () => {
  test("below the threshold (3 alive / 4 open): the first zone in closureOrder closes", () => {
    const before = eventsMatch(3);
    const { state: after, events } = resolveRound(before, allRest(before));

    expect(events).toContainEqual(
      expect.objectContaining({ type: "ZoneClosed", zoneId: "ridge" }),
    );
    expect(after.closedZoneIds).toEqual(["ridge"]);
  });

  test("at the threshold (8 alive / 4 open = 2): nothing closes", () => {
    const before = eventsMatch(8);
    const { state: after, events } = resolveRound(before, allRest(before));

    expect(findEvent(events, "ZoneClosed")).toBeUndefined();
    expect(after.closedZoneIds).toEqual([]);
  });

  test("at most one zone closes per round, even if still below the threshold afterwards", () => {
    const before = eventsMatch(3);
    const { state: after, events } = resolveRound(before, allRest(before));

    expect(filterEvents(events, "ZoneClosed")).toHaveLength(1);
    expect(after.closedZoneIds).toHaveLength(1);
  });

  test("the next round closes the next zone in order (river)", () => {
    const before = eventsMatch(3);
    const { state: afterOne } = resolveRound(before, allRest(before));
    const { state: afterTwo, events } = resolveRound(
      afterOne,
      allRest(afterOne),
    );

    expect(events).toContainEqual(
      expect.objectContaining({ type: "ZoneClosed", zoneId: "river" }),
    );
    expect(afterTwo.closedZoneIds).toEqual(["ridge", "river"]);
  });

  test("the final zone never closes", () => {
    const before = eventsMatch(3);
    before.closedZoneIds = ["ridge", "river", "forest"];
    placeAll(before, "centre");
    const { state: after, events } = resolveRound(before, allRest(before));

    expect(findEvent(events, "ZoneClosed")).toBeUndefined();
    expect(after.closedZoneIds).toEqual(["ridge", "river", "forest"]);
  });

  test("an arena with an empty closureOrder never closes zones (the original placeholder)", () => {
    const before = createMatch(makeConfig()); // placeholder arena, 3 tributes
    const { state: after, events } = resolveRound(before, allRest(before));

    expect(findEvent(events, "ZoneClosed")).toBeUndefined();
    expect(after.closedZoneIds).toEqual([]);
  });

  test("hazard deaths count before the closure check", () => {
    // 8 alive in 4 open zones = 2 (no closure), until rockfall kills t1 -> 7 / 4 < 2 -> closure
    const before = eventsMatch(8);
    before.round = 5;
    placeAll(before, "centre");
    before.tributes[0]!.position = "ridge";
    before.tributes[0]!.hp = 1;
    const { events } = resolveRound(before, allRest(before));

    expect(findEvent(events, "ZoneClosed")).toBeDefined();
  });

  test("hazards resolve before closures: a tribute in the closing zone is hit by its hazard first", () => {
    const before = eventsMatch(3);
    before.round = 5;
    placeAll(before, "centre");
    before.tributes[0]!.position = "ridge";
    const { events } = resolveRound(before, allRest(before));

    const rockfall = findEvent(
      events,
      "HazardStruck",
      (e) => e.hazardId === "placeholder-rockfall",
    )!;
    const closed = findEvent(
      events,
      "ZoneClosed",
      (e) => e.zoneId === "ridge",
    )!;
    expect(rockfall.seq).toBeLessThan(closed.seq);
  });
});

// Grace period: no zone closes before the arena's closuresFrom round, whatever the ratio.
// Uses Glass Flats (5 zones): 8 alive / 5 open = 1.6, below the threshold from round 1.
// Reads closuresFrom from the data, so these tests survive step 14 tuning.
describe("closuresFrom (grace period)", () => {
  const glassFlats = arenaDefinitions.find((a) => a.arenaId === "glass-flats")!;
  const from = glassFlats.closuresFrom;

  function glassFlatsMatch(round: number): GameState {
    const state = createMatch(
      makeConfig({
        arenaId: "glass-flats",
        seed: 42,
        tributes: makeTributes(8),
      }),
    );
    state.round = round - 1; // the next resolveRound plays `round`
    return state;
  }

  test("round 1, below the threshold: nothing closes", () => {
    const before = glassFlatsMatch(1);
    const { state, events } = resolveRound(before, allRest(before));

    expect(filterEvents(events, "ZoneClosed")).toHaveLength(0);
    expect(state.closedZoneIds).toEqual([]);
  });

  test("the round before closuresFrom, still below the threshold: nothing closes", () => {
    const before = glassFlatsMatch(from - 1);
    const { state, events } = resolveRound(before, allRest(before));

    expect(filterEvents(events, "ZoneClosed")).toHaveLength(0);
    expect(state.closedZoneIds).toEqual([]);
  });

  test("in the closuresFrom round: the first zone in closureOrder closes", () => {
    const before = glassFlatsMatch(from);
    const { state, events } = resolveRound(before, allRest(before));

    const closed = filterEvents(events, "ZoneClosed");
    expect(closed).toHaveLength(1);
    expect(closed[0]!.zoneId).toBe(glassFlats.closureOrder[0]);
    expect(state.closedZoneIds).toEqual([glassFlats.closureOrder[0]]);
  });

  test("the skipped rounds don't pile up: still only one closure in the closuresFrom round", () => {
    const before = glassFlatsMatch(from);
    for (let i = 2; i < 8; i++) markDead(before, i, from - 1); // 2 alive / 5 open: far below
    const { state } = resolveRound(before, allRest(before));

    expect(state.closedZoneIds).toHaveLength(1);
  });

  test("closuresFrom 1 (the test arena) can close in round 1", () => {
    const placeholderEvents = arenaDefinitions.find(
      (a) => a.arenaId === ARENA,
    )!;
    expect(placeholderEvents.closuresFrom).toBe(1);

    const before = eventsMatch(3); // 3 alive / 4 open
    const { events } = resolveRound(before, allRest(before));
    expect(filterEvents(events, "ZoneClosed")).toHaveLength(1);
  });
});

// Closure timer: closures can't fall behind the clock. By round closuresFrom + k * CLOSURE_INTERVAL
// at least k zones have closed, even when the arena is still crowded.
// Uses Glass Flats with 24 tributes: 24 / 5 open = 4.8, far above the crowding threshold,
// so any closure here comes from the timer.
describe("closure timer (CLOSURE_INTERVAL)", () => {
  const glassFlats = arenaDefinitions.find((a) => a.arenaId === "glass-flats")!;
  const from = glassFlats.closuresFrom;

  function crowdedMatch(round: number, closed: number): GameState {
    const state = createMatch(
      makeConfig({ arenaId: "glass-flats", seed: 42, tributes: makeTributes(24) }),
    );
    state.round = round - 1; // the next resolveRound plays `round`
    state.closedZoneIds = glassFlats.closureOrder.slice(0, closed);
    const open = glassFlats.closureOrder.at(-1)!;
    for (const t of state.tributes) {
      if (state.closedZoneIds.includes(t.position)) t.position = open;
    }
    return state;
  }

  test("crowded, in the closuresFrom round: nothing closes yet", () => {
    const before = crowdedMatch(from, 0);
    const { events } = resolveRound(before, allRest(before));
    expect(filterEvents(events, "ZoneClosed")).toHaveLength(0);
  });

  test("crowded, one round before the first deadline: nothing closes", () => {
    const before = crowdedMatch(from + CLOSURE_INTERVAL - 1, 0);
    const { events } = resolveRound(before, allRest(before));
    expect(filterEvents(events, "ZoneClosed")).toHaveLength(0);
  });

  test("crowded, at the first deadline with nothing closed: the first zone closes", () => {
    const before = crowdedMatch(from + CLOSURE_INTERVAL, 0);
    const { state, events } = resolveRound(before, allRest(before));

    const closed = filterEvents(events, "ZoneClosed");
    expect(closed).toHaveLength(1);
    expect(closed[0]!.zoneId).toBe(glassFlats.closureOrder[0]);
    expect(state.closedZoneIds).toEqual([glassFlats.closureOrder[0]]);
  });

  test("crowded, at the second deadline with one closed: the second zone closes", () => {
    const before = crowdedMatch(from + 2 * CLOSURE_INTERVAL, 1);
    const { state } = resolveRound(before, allRest(before));
    expect(state.closedZoneIds).toEqual(glassFlats.closureOrder.slice(0, 2));
  });

  test("crowded, already caught up (two closed at the second deadline): nothing closes", () => {
    const before = crowdedMatch(from + 2 * CLOSURE_INTERVAL, 2);
    const { events } = resolveRound(before, allRest(before));
    expect(filterEvents(events, "ZoneClosed")).toHaveLength(0);
  });

  test("a crowded match of resters still closes every zone but the final one on schedule", () => {
    let state = crowdedMatch(from, 0);
    const closable = glassFlats.closureOrder.length - 1;
    const lastDeadline = from + closable * CLOSURE_INTERVAL;
    while (state.round < lastDeadline) {
      state = resolveRound(state, allRest(state)).state;
    }
    expect(state.closedZoneIds).toEqual(glassFlats.closureOrder.slice(0, closable));
  });
});

describe("forced moves", () => {
  test("a tribute in the closing zone is pushed to the open neighbour that closes latest (ridge -> forest)", () => {
    const before = eventsMatch(3);
    placeAll(before, "centre");
    before.tributes[0]!.position = "ridge";
    const { state: after, events } = resolveRound(before, allRest(before));

    expect(events).toContainEqual(
      expect.objectContaining({
        type: "TributeChangedZone",
        tributeId: "t1",
        previousZoneId: "ridge",
        currentZoneId: "forest",
        forced: true,
      }),
    );
    expect(after.tributes[0]!.position).toBe("forest");
  });

  test("from the forest, it picks the centre (closes latest), never the already-closed ridge", () => {
    const before = eventsMatch(3); // 3 alive / 2 open < 2 -> forest closes
    before.closedZoneIds = ["ridge", "river"];
    placeAll(before, "centre");
    before.tributes[0]!.position = "forest";
    const { state: after, events } = resolveRound(before, allRest(before));

    expect(events).toContainEqual(
      expect.objectContaining({
        type: "TributeChangedZone",
        tributeId: "t1",
        previousZoneId: "forest",
        currentZoneId: "centre",
        forced: true,
      }),
    );
    expect(after.tributes[0]!.position).toBe("centre");
  });

  test("a forced move costs hunger: the next event is the tribute's TributeHungerChanged", () => {
    const before = eventsMatch(3);
    placeAll(before, "centre");
    before.tributes[0]!.position = "ridge";
    const { events } = resolveRound(before, allRest(before));

    const forced = findEvent(
      events,
      "TributeChangedZone",
      (e) => e.tributeId === "t1" && e.forced === true,
    )!;
    const next = events[events.indexOf(forced) + 1];
    expect(next).toMatchObject({
      type: "TributeHungerChanged",
      tributeId: "t1",
    });
    expect((next as { delta: number }).delta).toBeGreaterThan(0);

    // t1 is first in the tick order, so the end-of-round hunger tick alone could
    // satisfy the check above. A forced move must add a SECOND hunger event.
    const hungerT1 = filterEvents(
      events,
      "TributeHungerChanged",
      (e) => e.tributeId === "t1",
    );
    expect(hungerT1).toHaveLength(2);
  });

  test("a forced move doesn't use the tribute's action: it still forages, then is pushed", () => {
    const before = eventsMatch(3);
    placeAll(before, "centre");
    before.tributes[0]!.position = "ridge";
    const actions = allRest(before);
    actions["t1"] = { type: "forage" };
    const { events } = resolveRound(before, actions);

    const foraged = findEvent(
      events,
      "TributeForaged",
      (e) => e.tributeId === "t1",
    )!;
    const forced = findEvent(
      events,
      "TributeChangedZone",
      (e) => e.tributeId === "t1" && e.forced === true,
    )!;
    expect(foraged).toBeDefined();
    expect(foraged.seq).toBeLessThan(forced.seq);
  });

  test("the forced move happens before the end-of-round hunger tick", () => {
    const before = eventsMatch(3);
    placeAll(before, "centre");
    before.tributes[0]!.position = "ridge";
    const { events } = resolveRound(before, allRest(before));

    const forced = findEvent(
      events,
      "TributeChangedZone",
      (e) => e.tributeId === "t1" && e.forced === true,
    )!;
    const hungerT1 = filterEvents(
      events,
      "TributeHungerChanged",
      (e) => e.tributeId === "t1",
    );
    expect(hungerT1.at(-1)!.seq).toBeGreaterThan(forced.seq);
  });

  test("dead tributes in a closing zone aren't moved", () => {
    const before = eventsMatch(3);
    placeAll(before, "centre");
    before.tributes[1]!.position = "ridge";
    markDead(before, 1, 0);
    const { events } = resolveRound(before, allRest(before));

    expect(
      findEvent(events, "TributeChangedZone", (e) => e.tributeId === "t2"),
    ).toBeUndefined();
  });

  test("a normal move doesn't have forced set", () => {
    const before = eventsMatch(8);
    placeAll(before, "centre");
    const actions = allRest(before);
    actions["t1"] = { type: "move_to", zoneId: "forest" };
    const { events } = resolveRound(before, actions);

    const move = findEvent(
      events,
      "TributeChangedZone",
      (e) => e.tributeId === "t1",
    )!;
    expect(move.forced).toBeUndefined();
  });

  test("move_to a closed zone throws (the game gate never offers it)", () => {
    const before = eventsMatch(8);
    before.closedZoneIds = ["ridge"];
    placeAll(before, "forest");
    const actions = allRest(before);
    actions["t1"] = { type: "move_to", zoneId: "ridge" };

    expect(() => resolveRound(before, actions)).toThrow("ridge");
  });
});

// Sudden death: once only the final zone is open, SUDDEN_DEATH_STEP x (rounds since) damage
// to every living tribute each round, in the hazards step. No stat resists it.
describe("sudden death", () => {
  // placeholder-events: closureOrder ridge -> river -> forest -> centre (final).
  function finalZoneMatch(tributeCount = 3): GameState {
    const state = eventsMatch(tributeCount);
    state.round = 9; // next resolveRound plays round 10
    state.closedZoneIds = ["ridge", "river", "forest"];
    state.finalZoneFrom = 9;
    placeAll(state, "centre");
    return state;
  }

  function suddenDeathHits(events: ReturnType<typeof resolveRound>["events"]) {
    return filterEvents(
      events,
      "TributeHealthChanged",
      (e) => e.cause.kind === "hazard" && e.cause.hazardId === suddenDeathHazard.hazardId,
    );
  }

  test("finalZoneFrom is set in the round the last closable zone closes", () => {
    const before = eventsMatch(3);
    before.round = 6; // plays round 7
    before.closedZoneIds = ["ridge", "river"];
    placeAll(before, "centre");
    const { state } = resolveRound(before, allRest(before));

    expect(state.closedZoneIds).toEqual(["ridge", "river", "forest"]);
    expect(state.finalZoneFrom).toBe(7);
  });

  test("no sudden death in the round the final zone is reached (it starts the round after)", () => {
    const before = eventsMatch(3);
    before.round = 6;
    before.closedZoneIds = ["ridge", "river"];
    placeAll(before, "centre");
    const { events } = resolveRound(before, allRest(before));

    expect(suddenDeathHits(events)).toHaveLength(0);
  });

  test("no sudden death while finalZoneFrom is null", () => {
    const before = eventsMatch(3);
    const { events } = resolveRound(before, allRest(before));
    expect(findEvent(events, "HazardStruck", (e) => e.hazardId === suddenDeathHazard.hazardId)).toBeUndefined();
  });

  test("the first round after: every living tribute takes SUDDEN_DEATH_STEP, with a map-wide HazardStruck", () => {
    const before = finalZoneMatch(3);
    const { events } = resolveRound(before, allRest(before));

    const struck = findEvent(events, "HazardStruck", (e) => e.hazardId === suddenDeathHazard.hazardId);
    expect(struck).toMatchObject({ scope: "map", zoneId: null, damage: SUDDEN_DEATH_STEP });
    const hits = suddenDeathHits(events);
    expect(hits.map((e) => e.tributeId)).toEqual(["t1", "t2", "t3"]);
    for (const hit of hits) expect(hit.delta).toBe(-SUDDEN_DEATH_STEP);
  });

  test("the damage grows each round: 3 rounds in, it's 3 x SUDDEN_DEATH_STEP", () => {
    const before = finalZoneMatch(3);
    before.finalZoneFrom = 7; // round 10 is 3 rounds in
    const { events } = resolveRound(before, allRest(before));

    for (const hit of suddenDeathHits(events)) expect(hit.delta).toBe(-3 * SUDDEN_DEATH_STEP);
  });

  test("it can kill, with a hazard death cause", () => {
    const before = finalZoneMatch(3);
    before.tributes[0]!.hp = 1;
    const { events } = resolveRound(before, { ...allRest(before), t1: { type: "hide" } });

    expect(findEvent(events, "TributeDied", (e) => e.victimId === "t1")!.cause).toEqual({
      kind: "hazard",
      hazardId: suddenDeathHazard.hazardId,
    });
  });

  test("resters can't outlast it: two full-hp tributes who only rest are both dead within 10 rounds", () => {
    let state = finalZoneMatch(2);
    for (let i = 0; i < 10 && state.result === null; i++) {
      state = resolveRound(state, allRest(state)).state;
    }
    expect(state.result).not.toBeNull();
  });
});

// The last two alive can't stay allies.
describe("alliances between the last two", () => {
  test("when the last two alive are allies, the alliance is dissolved at the end of the round", () => {
    const before = eventsMatch(3);
    placeAll(before, "centre");
    markDead(before, 2, 0);
    before.alliances = [{ allianceId: "a-1", memberIds: ["t1", "t2"] }];
    const { state, events } = resolveRound(before, allRest(before));

    expect(state.alliances).toEqual([]);
    expect(findEvent(events, "AllianceDissolved")).toMatchObject({
      memberIds: ["t1", "t2"],
      allianceId: "a-1",
      reason: "lastTwo",
    });
  });

  test("with three alive, an alliance stays", () => {
    const before = eventsMatch(3);
    placeAll(before, "centre");
    before.alliances = [{ allianceId: "a-1", memberIds: ["t1", "t2"] }];
    const { state, events } = resolveRound(before, allRest(before));

    expect(state.alliances).toHaveLength(1);
    expect(findEvent(events, "AllianceDissolved")).toBeUndefined();
  });

  test("a death that leaves two allies dissolves the alliance the same round", () => {
    const before = eventsMatch(3);
    placeAll(before, "centre");
    before.alliances = [{ allianceId: "a-1", memberIds: ["t1", "t2"] }];
    before.tributes[2]!.hp = 1;
    before.tributes[2]!.hunger = 100; // starves this round
    const { state } = resolveRound(before, {
      t1: { type: "rest" },
      t2: { type: "rest" },
      t3: { type: "hide" },
    });

    expect(state.tributes[2]!.alive).toBe(false);
    expect(state.alliances).toEqual([]);
  });

  test("after dissolving, the former allies can hunt each other", () => {
    const before = eventsMatch(3);
    placeAll(before, "centre");
    markDead(before, 2, 0);
    before.alliances = [{ allianceId: "a-1", memberIds: ["t1", "t2"] }];
    const { state: afterOne } = resolveRound(before, allRest(before));

    expect(() =>
      resolveRound(afterOne, { t1: { type: "hunt", targetId: "t2" }, t2: { type: "rest" } }),
    ).not.toThrow();
  });
});
