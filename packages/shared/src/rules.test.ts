import { describe, expect, test } from "vitest";
import { HEALTH_PER_REST, HUNGER_HEALTH_COST } from "./rules";

describe("rules", () => {
  test("starving costs more hp than resting heals, so resting can't cancel starvation", () => {
    expect(HUNGER_HEALTH_COST).toBeGreaterThan(HEALTH_PER_REST);
  });
});
