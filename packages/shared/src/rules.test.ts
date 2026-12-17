import { describe, expect, test } from "vitest";
import {
  BADLY_HURT_AT_HP,
  conditionOf,
  HEALTH_PER_REST,
  HUNGER_HEALTH_COST,
  WOUNDED_AT_HP,
} from "./rules";

describe("rules", () => {
  test("starving costs more hp than resting heals, so resting can't cancel starvation", () => {
    expect(HUNGER_HEALTH_COST).toBeGreaterThan(HEALTH_PER_REST);
  });

  test.each([
    [100, "healthy"],
    [WOUNDED_AT_HP + 1, "healthy"],
    [WOUNDED_AT_HP, "wounded"],
    [BADLY_HURT_AT_HP + 1, "wounded"],
    [BADLY_HURT_AT_HP, "badly hurt"],
    [1, "badly hurt"],
  ] as const)("conditionOf(%i) is %s", (hp, condition) => {
    expect(conditionOf(hp)).toBe(condition);
  });

  test("the condition bands are in order", () => {
    expect(BADLY_HURT_AT_HP).toBeLessThan(WOUNDED_AT_HP);
  });
});
