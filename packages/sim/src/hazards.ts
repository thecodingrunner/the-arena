import { phaseOf, type HazardSchedule } from "@arena/shared";
import { HAZARD_RESISTANCE_PER_POINT, MIN_HAZARD_DAMAGE } from "./rules";

// Does a hazard with this schedule fire in this round?
//   { phase }        -> every round whose phaseOf(round) matches
//   { every, from }  -> rounds from, from + every, from + 2*every, ... (never before `from`)
export function hazardIsDue(schedule: HazardSchedule, round: number): boolean {
  if ("phase" in schedule) {
    return schedule.phase === phaseOf(round);
  } else {
    if (round < schedule.from) {
      return false;
    }
    return (round - schedule.from) % schedule.every === 0;
  }
}

// Damage one tribute takes from a hazard, after resistance:
//   max(MIN_HAZARD_DAMAGE, round(damage - resistStat * HAZARD_RESISTANCE_PER_POINT))
// resistStat is the tribute's value of the hazard's resistedBy stat, or 0 when resistedBy is null.
export function hazardDamage(damage: number, resistStat: number): number {
  return Math.max(MIN_HAZARD_DAMAGE, Math.round(damage - resistStat * HAZARD_RESISTANCE_PER_POINT));
}
