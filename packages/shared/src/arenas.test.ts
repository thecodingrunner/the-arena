import { describe, expect, test } from "vitest";
import { arenaDefinitions } from "./arenas";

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

  test("hazard ids are unique within the arena", () => {
    const ids = arena.hazards.map((h) => h.hazardId);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

test("hazard ids are unique across all arenas (events and visuals look hazards up by id alone)", () => {
  const ids = arenaDefinitions.flatMap((a) => a.hazards.map((h) => h.hazardId));
  expect(new Set(ids).size).toBe(ids.length);
});
