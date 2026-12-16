import { describe, expect, test } from "vitest";
import { hazardDamage, hazardIsDue } from "./hazards";
import { HAZARD_RESISTANCE_PER_POINT, MIN_HAZARD_DAMAGE } from "./rules";

describe("hazardIsDue", () => {
  test("{ phase: 'day' } fires on odd rounds (day), not even rounds (night)", () => {
    expect(hazardIsDue({ phase: "day" }, 1)).toBe(true);
    expect(hazardIsDue({ phase: "day" }, 2)).toBe(false);
    expect(hazardIsDue({ phase: "day" }, 3)).toBe(true);
  });

  test("{ phase: 'night' } fires on even rounds", () => {
    expect(hazardIsDue({ phase: "night" }, 1)).toBe(false);
    expect(hazardIsDue({ phase: "night" }, 2)).toBe(true);
  });

  test("{ every: 3, from: 3 } fires on rounds 3, 6, 9 and nowhere else", () => {
    const fired = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter((round) =>
      hazardIsDue({ every: 3, from: 3 }, round),
    );
    expect(fired).toEqual([3, 6, 9]);
  });

  test("{ every: 2, from: 5 } never fires before round 5", () => {
    const fired = [1, 2, 3, 4, 5, 6, 7].filter((round) =>
      hazardIsDue({ every: 2, from: 5 }, round),
    );
    expect(fired).toEqual([5, 7]);
  });

  test("{ every: 1, from: 1 } fires every round", () => {
    expect(
      [1, 2, 3].every((round) => hazardIsDue({ every: 1, from: 1 }, round)),
    ).toBe(true);
  });
});

describe("hazardDamage", () => {
  test("no resistance (stat 0) -> the full damage", () => {
    expect(hazardDamage(20, 0)).toBe(20);
  });

  test("resistance removes HAZARD_RESISTANCE_PER_POINT per stat point, rounded", () => {
    expect(hazardDamage(20, 10)).toBe(
      Math.round(20 - 10 * HAZARD_RESISTANCE_PER_POINT),
    );
    expect(hazardDamage(6, 5)).toBe(
      Math.round(6 - 5 * HAZARD_RESISTANCE_PER_POINT),
    );
  });

  test("a higher stat never takes more damage than a lower one", () => {
    for (let stat = 0; stat < 10; stat++) {
      expect(hazardDamage(20, stat + 1)).toBeLessThanOrEqual(
        hazardDamage(20, stat),
      );
    }
  });

  test("resistance softens but never cancels: at least MIN_HAZARD_DAMAGE", () => {
    expect(hazardDamage(2, 10)).toBe(MIN_HAZARD_DAMAGE);
  });
});
