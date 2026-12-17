import type { ArenaDefinition, Edge, HazardDefinition, ZoneId } from "./types";
import { SUDDEN_DEATH_STEP } from "./rules";

// Not in any arena's hazards list: sim fires it itself once only the final zone is open,
// with damage SUDDEN_DEATH_STEP x rounds since then. Listed here so hazardName finds it.
export const suddenDeathHazard: HazardDefinition = {
  hazardId: "sudden-death",
  name: "sudden death",
  damage: SUDDEN_DEATH_STEP,
  resistedBy: null,
  schedule: { every: 1, from: 1 },
  scope: "map",
};

// Both directions of an edge, with the same cost. Every edge in the real arenas is two-way.
function twoWay(a: ZoneId, b: ZoneId, cost: number): Edge[] {
  return [
    { from: a, to: b, cost },
    { from: b, to: a, cost },
  ];
}

// PLACEHOLDER arenas (the first two): small graphs that many tests rely on, event for event.
// Keep them as they are; the real arenas follow.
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
      },
      {
        zoneId: "forest",
        name: "Forest",
        food: 3,
        water: 1,
        cover: 3,
      },
      {
        zoneId: "river",
        name: "River",
        food: 2,
        water: 5,
        cover: 1,
      },
      {
        zoneId: "ridge",
        name: "Ridge",
        food: 1,
        water: 0,
        cover: 2,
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
    closuresFrom: 1,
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
      },
      {
        zoneId: "forest",
        name: "Forest",
        food: 3,
        water: 1,
        cover: 3,
      },
      {
        zoneId: "river",
        name: "River",
        food: 2,
        water: 5,
        cover: 1,
      },
      {
        zoneId: "ridge",
        name: "Ridge",
        food: 1,
        water: 0,
        cover: 2,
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
    closuresFrom: 1,
  },
  // ---------------------------------------------------------------------------
  // The four real arenas (Phase 1 step 12). Starting values: step 14 tunes them.
  //
  // Every real arena is a hub and a ring: one central zone (the final zone, which
  // never closes) and the outer zones around it. Starting zones are outer zones
  // next to the hub (brief §2). Zone ids are the ones the Phase 2/5 visual
  // configs will use (brief §3 rule 9), so don't rename them casually.
  // Each arena leans on different stats through its hazards' resistedBy.
  // ---------------------------------------------------------------------------

  // GLASS FLATS (desert, 5 zones). The MVP arena. Ids from the cheat sheet; layout
  // from the Glass Flats prototype: Ground Zero in the middle, Dune Sea north,
  // Wreck Yard east, Sinkfield south, Mirror Basin west. Favours endurance (heat)
  // and agility (sinkholes). The Sinkfield has the most water: a risky lure.
  {
    arenaId: "glass-flats",
    name: "Glass Flats",
    zones: [
      { zoneId: "gz", name: "Ground Zero", food: 6, water: 4, cover: 0 },
      { zoneId: "dune", name: "Dune Sea", food: 3, water: 2, cover: 2 },
      { zoneId: "wreck", name: "Wreck Yard", food: 7, water: 3, cover: 3 },
      { zoneId: "sink", name: "Sinkfield", food: 2, water: 8, cover: 1 },
      { zoneId: "mirror", name: "Mirror Basin", food: 2, water: 3, cover: 0 },
    ],
    edges: [
      // spokes: every outer zone opens onto the crater
      ...twoWay("gz", "dune", 1),
      ...twoWay("gz", "wreck", 1),
      ...twoWay("gz", "sink", 1),
      ...twoWay("gz", "mirror", 1),
      // the ring: open sand, slower going
      ...twoWay("dune", "wreck", 2),
      ...twoWay("wreck", "sink", 2),
      ...twoWay("sink", "mirror", 2),
      ...twoWay("mirror", "dune", 2),
    ],
    startingZoneIds: ["dune", "wreck", "sink", "mirror"],
    closureOrder: ["mirror", "dune", "sink", "wreck", "gz"],
    hazards: [
      {
        hazardId: "glass-flats-heat",
        name: "midday heat",
        scope: "map",
        damage: 6,
        resistedBy: "endurance",
        schedule: { phase: "day" },
      },
      {
        hazardId: "glass-flats-sinkholes",
        name: "sinkholes",
        scope: "zone",
        zoneId: "sink",
        damage: 20,
        resistedBy: "agility",
        schedule: { every: 2, from: 2 },
      },
    ],
    closuresFrom: 5,
  },

  // SECTOR NINE (city, 7 zones). Layout from the design boards: The Spire in the
  // middle, ringed clockwise by Tenements, Glass Row, Flooded Metro, Foundry,
  // Dead Park and the Overpass. Signature mood is night, so its map-wide hazard
  // is a night one. Favours stealth (drones) and agility (collapsing towers).
  {
    arenaId: "sector-nine",
    name: "Sector Nine",
    zones: [
      { zoneId: "spire", name: "The Spire", food: 7, water: 5, cover: 1 },
      { zoneId: "tenements", name: "Tenements", food: 5, water: 3, cover: 3 },
      { zoneId: "glass-row", name: "Glass Row", food: 6, water: 2, cover: 2 },
      { zoneId: "metro", name: "Flooded Metro", food: 2, water: 7, cover: 2 },
      { zoneId: "foundry", name: "Foundry", food: 3, water: 2, cover: 2 },
      { zoneId: "park", name: "Dead Park", food: 5, water: 3, cover: 2 },
      { zoneId: "overpass", name: "Overpass", food: 2, water: 2, cover: 1 },
    ],
    edges: [
      ...twoWay("spire", "tenements", 1),
      ...twoWay("spire", "glass-row", 1),
      ...twoWay("spire", "metro", 1),
      ...twoWay("spire", "foundry", 1),
      ...twoWay("spire", "park", 1),
      ...twoWay("spire", "overpass", 1),
      ...twoWay("tenements", "glass-row", 1),
      ...twoWay("glass-row", "metro", 1),
      ...twoWay("metro", "foundry", 2), // wading through the flooded tunnels
      ...twoWay("foundry", "park", 1),
      ...twoWay("park", "overpass", 1),
      ...twoWay("overpass", "tenements", 1),
    ],
    startingZoneIds: ["tenements", "glass-row", "metro", "foundry", "park", "overpass"],
    closureOrder: ["foundry", "glass-row", "park", "metro", "overpass", "tenements", "spire"],
    hazards: [
      {
        hazardId: "sector-nine-drones",
        name: "a drone sweep",
        scope: "map",
        damage: 5,
        resistedBy: "stealth",
        schedule: { phase: "night" },
      },
      {
        hazardId: "sector-nine-towers",
        name: "a collapsing tower",
        scope: "zone",
        zoneId: "glass-row",
        damage: 20,
        resistedBy: "agility",
        schedule: { every: 3, from: 3 },
      },
    ],
    closuresFrom: 5,
  },

  // THE VERDANCE (jungle, 6 zones). Layout from the design boards: The Altar in the
  // middle, ringed clockwise by Canopy Rise, Fern Hollow, Mangrove Delta, Waterfall
  // Gorge and Rotwood. Rich in food, water and cover, but the undergrowth makes the
  // ring slow. Favours endurance (venom) and strength (flash floods).
  {
    arenaId: "verdance",
    name: "The Verdance",
    zones: [
      { zoneId: "altar", name: "The Altar", food: 7, water: 5, cover: 1 },
      { zoneId: "canopy", name: "Canopy Rise", food: 6, water: 3, cover: 3 },
      { zoneId: "fern", name: "Fern Hollow", food: 6, water: 4, cover: 3 },
      { zoneId: "delta", name: "Mangrove Delta", food: 4, water: 8, cover: 2 },
      { zoneId: "gorge", name: "Waterfall Gorge", food: 3, water: 7, cover: 2 },
      { zoneId: "rotwood", name: "Rotwood", food: 5, water: 2, cover: 3 },
    ],
    edges: [
      ...twoWay("altar", "canopy", 1),
      ...twoWay("altar", "fern", 1),
      ...twoWay("altar", "delta", 1),
      ...twoWay("altar", "gorge", 1),
      ...twoWay("altar", "rotwood", 1),
      ...twoWay("canopy", "fern", 2),
      ...twoWay("fern", "delta", 2),
      ...twoWay("delta", "gorge", 2),
      ...twoWay("gorge", "rotwood", 2),
      ...twoWay("rotwood", "canopy", 2),
    ],
    startingZoneIds: ["canopy", "fern", "delta", "gorge", "rotwood"],
    closureOrder: ["rotwood", "delta", "fern", "gorge", "canopy", "altar"],
    hazards: [
      {
        hazardId: "verdance-fauna",
        name: "venomous fauna",
        scope: "map",
        damage: 5,
        resistedBy: "endurance",
        schedule: { phase: "night" },
      },
      {
        hazardId: "verdance-flood",
        name: "a flash flood",
        scope: "zone",
        zoneId: "delta",
        damage: 25,
        resistedBy: "strength",
        schedule: { every: 4, from: 3 },
      },
    ],
    closuresFrom: 5,
  },

  // WHITEOUT (glacier, 9 zones). Layout from the design boards: The Beacon in the
  // middle, ringed clockwise by Old Station, Seal Cove, Black Lake, Icefall,
  // Crevasse Field, Drift Plains, Frostback and Pressure Ridge. Sparse: the Beacon
  // only links to the four "cardinal" zones, so the corner zones (Seal Cove,
  // Icefall, Drift Plains, Pressure Ridge) are a walk round the ring. Favours endurance (exposure) and agility
  // (thin ice).
  {
    arenaId: "whiteout",
    name: "Whiteout",
    zones: [
      { zoneId: "beacon", name: "The Beacon", food: 6, water: 4, cover: 1 },
      { zoneId: "station", name: "Old Station", food: 6, water: 3, cover: 3 },
      { zoneId: "cove", name: "Seal Cove", food: 6, water: 4, cover: 1 },
      { zoneId: "lake", name: "Black Lake", food: 3, water: 7, cover: 0 },
      { zoneId: "icefall", name: "Icefall", food: 2, water: 4, cover: 2 },
      { zoneId: "crevasse", name: "Crevasse Field", food: 2, water: 3, cover: 2 },
      { zoneId: "drift", name: "Drift Plains", food: 2, water: 3, cover: 0 },
      { zoneId: "frostback", name: "Frostback", food: 3, water: 2, cover: 2 },
      { zoneId: "pressure-ridge", name: "Pressure Ridge", food: 2, water: 2, cover: 3 },
    ],
    edges: [
      ...twoWay("beacon", "station", 1),
      ...twoWay("beacon", "lake", 1),
      ...twoWay("beacon", "crevasse", 1),
      ...twoWay("beacon", "frostback", 1),
      ...twoWay("station", "cove", 2),
      ...twoWay("cove", "lake", 2),
      ...twoWay("lake", "icefall", 2),
      ...twoWay("icefall", "crevasse", 2),
      ...twoWay("crevasse", "drift", 2),
      ...twoWay("drift", "frostback", 2),
      ...twoWay("frostback", "pressure-ridge", 2),
      ...twoWay("pressure-ridge", "station", 2),
    ],
    startingZoneIds: ["station", "lake", "crevasse", "frostback"],
    closureOrder: ["icefall", "drift", "pressure-ridge", "cove", "lake", "crevasse", "frostback", "station", "beacon"],
    hazards: [
      {
        hazardId: "whiteout-exposure",
        name: "exposure",
        scope: "map",
        damage: 5,
        resistedBy: "endurance",
        schedule: { phase: "night" },
      },
      {
        hazardId: "whiteout-thin-ice",
        name: "thin ice",
        scope: "zone",
        zoneId: "crevasse",
        damage: 20,
        resistedBy: "agility",
        schedule: { every: 3, from: 3 },
      },
    ],
    closuresFrom: 5,
  },
];

// A zone's display name, for the prompt ("Ground Zero (gz)"). Looked up by id alone across
// every arena: safe because a zone id means the same zone name everywhere (arenas.test.ts).
export function zoneName(zoneId: ZoneId): string {
  const zone = arenaDefinitions.flatMap((a) => a.zones).find((z) => z.zoneId === zoneId);
  if (!zone) throw new Error(`Unknown zoneId: ${zoneId}`);
  return zone.name;
}

export function hazardName(hazardId: string): string {
  const hazard = [...arenaDefinitions.flatMap((a) => a.hazards), suddenDeathHazard].find(
    (h) => h.hazardId === hazardId,
  );
  if (!hazard) throw new Error(`Unknown hazardId: ${hazardId}`);
  return hazard.name;
}