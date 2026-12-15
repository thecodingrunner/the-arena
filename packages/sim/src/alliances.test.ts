import { describe, expect, test } from "vitest";
import { allyOf } from "./alliances";
import { createMatch } from "./createMatch";
import { makeConfig } from "./testFixtures";

describe("allyOf", () => {
  test("no alliances -> null", () => {
    const state = createMatch(makeConfig());

    expect(allyOf(state, "t1")).toBeNull();
  });

  test("returns the other member, whichever position you are in", () => {
    const state = createMatch(makeConfig());
    state.alliances = [{ allianceId: "a1", memberIds: ["t1", "t2"] }];

    expect(allyOf(state, "t1")).toBe("t2");
    expect(allyOf(state, "t2")).toBe("t1");
  });

  test("a tribute outside the alliance -> null", () => {
    const state = createMatch(makeConfig());
    state.alliances = [{ allianceId: "a1", memberIds: ["t1", "t2"] }];

    expect(allyOf(state, "t3")).toBeNull();
  });
});
