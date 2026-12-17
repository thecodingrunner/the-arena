// Types and static game data shared between sim, agents and the web client.
export type * from "./types";
export { arenaDefinitions, hazardName, suddenDeathHazard, zoneName } from "./arenas";
export { weaponDefinitions } from "./weapons";
export { sponsorItemDefinitions } from "./sponsorItems";
export { sanitisePersonality } from "./sanitisePersonality";
export { phaseOf } from "./phase";
export * from "./rules";
export * from "./reasons";