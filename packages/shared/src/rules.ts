import type { Condition } from "./types";

export const MAX_HP = 100;
export const MAX_HUNGER = 100;
export const STARTING_HP = MAX_HP; // tributes start at full health
export const STARTING_HUNGER = 0;
export const RECENT_ROUNDS = 3;

export const MAX_LINE_LENGTH = 200;

export const HEALTH_PER_REST = 10;
export const HUNGER_VALUE = { food: 30, water: 15 } as const;
export const HUNGER_TICK = 10;
export const HUNGER_HEALTH_COST = 15; // hunger costs health; must stay above HEALTH_PER_REST or resting cancels starvation
export const HUNGER_PER_MOVE_COST = 3;

// In shared (not sim) because the tribute prompt states them.
// Hiding uses the zone's cover: each point above COVER_NEUTRAL helps the hider by
// COVER_HIDING_BONUS, each point below hurts. Cover 0 (a bare crater) makes hiding weak.
export const COVER_NEUTRAL = 2;
export const COVER_HIDING_BONUS = 2;
// Closures also run on a clock: by round closuresFrom + k * CLOSURE_INTERVAL, at least
// k zones have closed. Stops closures stalling when deaths slow down.
export const CLOSURE_INTERVAL = 2;

// Spoils: a kill lets the killer take the victim's supplies, lowering their hunger by this much
// (the same as a food forage). Makes hunting a way to eat once the zones run dry.
export const KILL_SPOILS_HUNGER = 30;

// Sudden death: once only the final zone is open, every living tribute takes
// SUDDEN_DEATH_STEP damage the next round, 2x the round after, and so on. No stat resists it.
// A hard deadline that resting can't outlast (rest heals HEALTH_PER_REST a round).
export const SUDDEN_DEATH_STEP = 3;

// Allies guard each other: an attack on a tribute whose ally is alive in the same zone
// has this much less chance to hit. Never applies to the ally themself (a betrayal).
export const ALLY_GUARD_PENALTY = 0.15;

// What another tribute's hp looks like from the outside: exact hp stays private,
// but "Tributes here" shows a rough condition. hp at or below each line.
export const WOUNDED_AT_HP = 60;
export const BADLY_HURT_AT_HP = 30;

export function conditionOf(hp: number): Condition {
  if (hp <= BADLY_HURT_AT_HP) return "badly hurt";
  if (hp <= WOUNDED_AT_HP) return "wounded";
  return "healthy";
}

export const SURPRISE_HIT_BONUS = 0.2;
export const CHARISMA_BETRAYAL_FORESIGHT = 0.02;