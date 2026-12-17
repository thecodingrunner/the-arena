import { describe, expect, test } from "vitest";
import { arenaDefinitions, hazardName, suddenDeathHazard } from "./arenas";

// Validates every built-in arena, so new arenas are checked automatically.
test("there is at least one arena (guards against the loop below running zero times)", () => {
  expect(arenaDefinitions.length).toBeGreaterThan(0);
});

describe.each(arenaDefinitions)("arena $arenaId", (arena) => {
  const zoneIds = arena.zones.map((z) => z.zoneId);

  test("has at least one zone", () => {
    expect(arena.zones.length).toBeGreaterThan(0);
  });

  test("zone ids are unique", () => {
    expect(new Set(zoneIds).size).toBe(zoneIds.length);
  });

  test("every edge's from and to is a real zone", () => {
    for (const edge of arena.edges) {
      expect(zoneIds).toContain(edge.from);
      expect(zoneIds).toContain(edge.to);
    }
  });

  test("every edge has a positive cost", () => {
    for (const edge of arena.edges) {
      expect(edge.cost).toBeGreaterThan(0);
    }
  });

  test("has at least one starting zone, and every starting zone is a real zone", () => {
    expect(arena.startingZoneIds.length).toBeGreaterThan(0);
    for (const id of arena.startingZoneIds) {
      expect(zoneIds).toContain(id);
    }
  });

  test("every zone can be reached from every starting zone", () => {
    for (const start of arena.startingZoneIds) {
      const reached = new Set([start]);
      const queue = [start];
      while (queue.length > 0) {
        const current = queue.shift()!; // safe: loop only runs while the queue is non-empty
        for (const edge of arena.edges) {
          if (edge.from === current && !reached.has(edge.to)) {
            reached.add(edge.to);
            queue.push(edge.to);
          }
        }
      }
      expect([...reached].sort()).toEqual([...zoneIds].sort());
    }
  });

  // Arena events (step 11)

  test("closureOrder is empty (no closures) or lists every zone exactly once", () => {
    if (arena.closureOrder.length === 0) return;
    expect([...arena.closureOrder].sort()).toEqual([...zoneIds].sort());
  });

  test("every zone in closureOrder except the final one has an exit to a zone that closes later", () => {
    // Guarantees a forced move always has somewhere to go, and closures never split the map.
    const order = arena.closureOrder;
    for (let i = 0; i < order.length - 1; i++) {
      const later = order.slice(i + 1);
      const exits = arena.edges.filter(
        (e) => e.from === order[i] && later.includes(e.to),
      );
      expect(
        exits.length,
        `${order[i]} has no exit to a later zone`,
      ).toBeGreaterThan(0);
    }
  });

  test("every hazard has positive damage, a valid schedule, and a real zone if it's a zone hazard", () => {
    for (const hazard of arena.hazards) {
      expect(hazard.damage).toBeGreaterThan(0);
      if ("every" in hazard.schedule) {
        expect(hazard.schedule.every).toBeGreaterThanOrEqual(1);
        expect(hazard.schedule.from).toBeGreaterThanOrEqual(1);
      }
      if (hazard.scope === "zone") expect(zoneIds).toContain(hazard.zoneId);
    }
  });

  test("edges are two-way with the same cost, and there are no duplicate edges", () => {
    const keys = arena.edges.map((e) => `${e.from}->${e.to}`);
    expect(new Set(keys).size).toBe(keys.length);
    for (const edge of arena.edges) {
      const back = arena.edges.find(
        (e) => e.from === edge.to && e.to === edge.from,
      );
      expect(back, `${edge.from}->${edge.to} has no way back`).toBeDefined();
      expect(back!.cost).toBe(edge.cost);
    }
  });

  test("closuresFrom is a whole round, 1 or later", () => {
    expect(Number.isInteger(arena.closuresFrom)).toBe(true);
    expect(arena.closuresFrom).toBeGreaterThanOrEqual(1);
  });

  test("hazard ids are unique within the arena", () => {
    const ids = arena.hazards.map((h) => h.hazardId);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

test("hazard ids are unique across all arenas (events and visuals look hazards up by id alone)", () => {
  const ids = arenaDefinitions.flatMap((a) => a.hazards.map((h) => h.hazardId));
  expect(new Set(ids).size).toBe(ids.length);
});

// The four real arenas (step 12). The checks above run on them too; these add what only
// the real arenas promise.
const REAL_ARENAS: { arenaId: string; zoneCount: number }[] = [
  { arenaId: "sector-nine", zoneCount: 7 },
  { arenaId: "verdance", zoneCount: 6 },
  { arenaId: "whiteout", zoneCount: 9 },
  { arenaId: "glass-flats", zoneCount: 5 },
];

describe.each(REAL_ARENAS)("real arena $arenaId", ({ arenaId, zoneCount }) => {
  const arena = arenaDefinitions.find((a) => a.arenaId === arenaId)!;
  const finalZone = arena?.closureOrder.at(-1);

  test("exists, with the zone count from the brief", () => {
    expect(arena).toBeDefined();
    expect(arena.zones).toHaveLength(zoneCount);
  });

  test("has a grace period before the first closure (closuresFrom > 1)", () => {
    expect(arena.closuresFrom).toBeGreaterThan(1);
  });

  test("has zone closures", () => {
    expect(arena.closureOrder.length).toBe(zoneCount);
  });

  test("has at least one map-wide hazard and one zone hazard", () => {
    expect(arena.hazards.some((h) => h.scope === "map")).toBe(true);
    expect(arena.hazards.some((h) => h.scope === "zone")).toBe(true);
  });

  test("every starting zone is the final zone or next to it (brief: in or next to a central zone)", () => {
    for (const id of arena.startingZoneIds) {
      const nextToFinal = arena.edges.some(
        (e) => e.from === id && e.to === finalZone,
      );
      expect(
        id === finalZone || nextToFinal,
        `${id} is not next to ${finalZone}`,
      ).toBe(true);
    }
  });

  test("no zone hazard sits in the final zone (it never closes, so the endgame would be a permanent hazard)", () => {
    for (const hazard of arena.hazards) {
      if (hazard.scope === "zone") expect(hazard.zoneId).not.toBe(finalZone);
    }
  });

  test("hazard ids start with the arena id (keeps them unique as arenas are added)", () => {
    for (const hazard of arena.hazards) {
      expect(hazard.hazardId.startsWith(`${arenaId}-`)).toBe(true);
    }
  });
});

test("Glass Flats uses the cheat sheet's zone ids, so the Phase 2 visual config lines up", () => {
  const glassFlats = arenaDefinitions.find((a) => a.arenaId === "glass-flats")!;
  expect(glassFlats.zones.map((z) => z.zoneId).sort()).toEqual([
    "dune",
    "gz",
    "mirror",
    "sink",
    "wreck",
  ]);
});

test("a zone id has the same name in every arena that uses it (zoneName looks zones up by id alone)", () => {
  const nameById = new Map<string, string>();
  for (const zone of arenaDefinitions.flatMap((a) => a.zones)) {
    const seen = nameById.get(zone.zoneId);
    if (seen !== undefined) expect(zone.name, zone.zoneId).toBe(seen);
    nameById.set(zone.zoneId, zone.name);
  }

});

test("sudden death has a name, and its id doesn't clash with any arena hazard", () => {
  expect(hazardName(suddenDeathHazard.hazardId)).toBe("sudden death");
  const arenaHazardIds = arenaDefinitions.flatMap((a) => a.hazards).map((h) => h.hazardId);
  expect(arenaHazardIds).not.toContain(suddenDeathHazard.hazardId);
});
