import { describe, expect, test } from "vitest";
import { phaseOf } from "./phase";

describe("phaseOf", () => {
  test("round 1 (the first round played) is day", () => {
    expect(phaseOf(1)).toBe("day");
  });

  test("day and night alternate: odd rounds day, even rounds night", () => {
    expect([1, 2, 3, 4, 5, 6].map(phaseOf)).toEqual([
      "day",
      "night",
      "day",
      "night",
      "day",
      "night",
    ]);
  });
});
