import type { Phase } from "./types";

// Day and night by round number: odd rounds are day, even rounds are night (round 1 is day).
// Pure and derived, so sim (hazard schedules) and the client (lighting) always agree.
export function phaseOf(round: number): Phase {
  return round % 2 === 0 ? "night" : "day";
}
