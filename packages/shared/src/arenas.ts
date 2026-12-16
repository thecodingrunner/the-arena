import type { ArenaDefinition } from "./types";

// PLACEHOLDER arena: a small graph to build setup and movement against.
// Replace it with the real Phase 1 arena once the map is designed.
export const arenaDefinitions: ArenaDefinition[] = [
  {
    arenaId: "placeholder",
    name: "Placeholder Arena",
    zones: [
      {
        zoneId: "centre",
        name: "Centre",
        food: 5,
        water: 5,
        cover: 1,
        hazardLevel: 1,
      },
      {
        zoneId: "forest",
        name: "Forest",
        food: 3,
        water: 1,
        cover: 3,
        hazardLevel: 1,
      },
      {
        zoneId: "river",
        name: "River",
        food: 2,
        water: 5,
        cover: 1,
        hazardLevel: 2,
      },
      {
        zoneId: "ridge",
        name: "Ridge",
        food: 1,
        water: 0,
        cover: 2,
        hazardLevel: 3,
      },
    ],
    edges: [
      { from: "centre", to: "forest", cost: 1 },
      { from: "forest", to: "centre", cost: 1 },
      { from: "centre", to: "river", cost: 1 },
      { from: "river", to: "centre", cost: 1 },
      { from: "forest", to: "ridge", cost: 2 },
      { from: "ridge", to: "forest", cost: 2 },
    ],
    startingZoneIds: ["forest", "river"],
    // No closures or hazards: the existing tests (and their exact event lists) rely on that.
    closureOrder: [],
    hazards: [],
  },
  // TEST ARENA for step 11: the placeholder's graph plus a closing order and hazards, so arena
  // events can be tested on a known map. The four real arenas arrive in step 12.
  // Closure order ridge -> river -> forest -> centre (final): every closing zone has an exit
  // to a zone that closes later (ridge->forest, river->centre, forest->centre).
  {
    arenaId: "placeholder-events",
    name: "Placeholder Arena (arena events)",
    zones: [
      {
        zoneId: "centre",
        name: "Centre",
        food: 5,
        water: 5,
        cover: 1,
        hazardLevel: 1,
      },
      {
        zoneId: "forest",
        name: "Forest",
        food: 3,
        water: 1,
        cover: 3,
        hazardLevel: 1,
      },
      {
        zoneId: "river",
        name: "River",
        food: 2,
        water: 5,
        cover: 1,
        hazardLevel: 2,
      },
      {
        zoneId: "ridge",
        name: "Ridge",
        food: 1,
        water: 0,
        cover: 2,
        hazardLevel: 3,
      },
    ],
    edges: [
      { from: "centre", to: "forest", cost: 1 },
      { from: "forest", to: "centre", cost: 1 },
      { from: "centre", to: "river", cost: 1 },
      { from: "river", to: "centre", cost: 1 },
      { from: "forest", to: "ridge", cost: 2 },
      { from: "ridge", to: "forest", cost: 2 },
    ],
    startingZoneIds: ["forest", "river"],
    closureOrder: ["ridge", "river", "forest", "centre"],
    hazards: [
      {
        hazardId: "placeholder-heat",
        name: "midday heat",
        scope: "map",
        damage: 6,
        resistedBy: "endurance",
        schedule: { phase: "day" },
      },
      {
        hazardId: "placeholder-rockfall",
        name: "rockfall",
        scope: "zone",
        zoneId: "ridge",
        damage: 20,
        resistedBy: "agility",
        schedule: { every: 3, from: 3 },
      },
    ],
  },
];

export function hazardName(hazardId: string): string {
  const hazard = arenaDefinitions.flatMap((a) => a.hazards).find((h) => h.hazardId === hazardId);
  if (!hazard) throw new Error(`Unknown hazardId: ${hazardId}`);
  return hazard.name;
}