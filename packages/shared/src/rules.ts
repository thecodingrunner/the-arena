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

export const SURPRISE_HIT_BONUS = 0.2;
export const CHARISMA_BETRAYAL_FORESIGHT = 0.02;