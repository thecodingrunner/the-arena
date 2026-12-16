export const INITIATIVE_DIE = 5;
export const FORAGE_MAX_CHANCE = 0.9;
export const FORAGE_BASE_CHANCE = 0.4;
export const FORAGING_PER_INTELLIGENCE = 0.05;
export const FORAGE_PER_BONUS = 0.05;
export const WEAPON_DAMAGE_BONUS = 2; // stat adds 2–20, so weapon power (20–28) stays the main term
export const ENDURANCE_TOUGHNESS_BONUS = 0.5;
export const BASE_HIT_RATE = 0.2;
export const WEAPON_HIT_RATE_BONUS = 0.1;
export const AGILITY_DODGE_BONUS = 0.05;
export const HIDING_BONUS = 1.5;
export const SPOTTING_DIE = 6;
export const MIN_HIT_CHANCE = 0.1;
export const MAX_HIT_CHANCE = 0.8;
export const MIN_DAMAGE = 1;
export const MAX_ROUNDS = 100;

// Arena events (step 11)
export const CLOSURE_THRESHOLD = 2; // close the next zone when alive / openZones drops below this
export const HAZARD_RESISTANCE_PER_POINT = 0.3; // damage removed per point of the resisting stat
export const MIN_HAZARD_DAMAGE = 1; // resistance softens a hazard, never cancels it
