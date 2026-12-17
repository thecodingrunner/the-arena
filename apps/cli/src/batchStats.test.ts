import { describe, expect, test } from "vitest";
import type { AgentDecision, GameEvent, MatchResults } from "@arena/shared";
import { createMatch } from "@arena/sim";
import {
  costOf,
  makeUsageMeter,
  matchStats,
  meetingsAfterRound,
  percentages,
  PRICES_PER_MTOK,
  summarise,
  emptyStats,
} from "./batchStats";
import { makeCliTributes } from "./cliTributes";

const base = { matchId: "m", v: 1 as const };
let seq = 0;
function ev<T extends Omit<GameEvent, "matchId" | "v" | "seq">>(e: T): GameEvent {
  return { ...base, seq: seq++, ...e } as unknown as GameEvent;
}

const result: MatchResults = { rounds: 12, winnerId: "t1", placements: ["t1", "t2", "t3"], kind: "lastStanding" };

const events: GameEvent[] = [
  ev({ type: "TributeAttacked", round: 2, attackerId: "t1", victimId: "t2", outcome: "hit", location: "gz", weaponDefinitionId: null }),
  ev({ type: "TributeAttacked", round: 3, attackerId: "t1", victimId: "t2", outcome: "notFound", location: "gz", weaponDefinitionId: null }),
  ev({ type: "TributeDied", round: 4, victimId: "t3", cause: { kind: "hazard", hazardId: "glass-flats-sinkholes" }, location: "sink" }),
  ev({ type: "AllianceProposed", round: 5, proposerId: "t1", targetId: "t2", proposalId: "p", location: "gz" }),
  ev({ type: "AllianceFormed", round: 6, memberIds: ["t1", "t2"], allianceId: "a", location: "gz" }),
  ev({ type: "AllianceBetrayed", round: 7, betrayerId: "t1", victimId: "t2", allianceId: "a", outcome: "pinnedDown", location: "gz" }),
  ev({ type: "HazardStruck", round: 10, hazardId: "sudden-death", scope: "map", zoneId: null, damage: 5, location: "arena" }),
  ev({ type: "HazardStruck", round: 11, hazardId: "sudden-death", scope: "map", zoneId: null, damage: 10, location: "arena" }),
  ev({ type: "TributeDied", round: 12, victimId: "t2", cause: { kind: "attack", killerId: "t1" }, location: "gz" }),
];

const rest: AgentDecision = { source: "llm", action: { type: "rest" }, line: "", tagUpdates: {} };
const hide: AgentDecision = { source: "fallback", reason: "illegalMove", action: { type: "hide" }, line: "", tagUpdates: {} };

function stats() {
  return matchStats({
    arenaId: "glass-flats",
    tributes: 3,
    seed: 1,
    result,
    events,
    decisions: [{ t1: rest, t2: hide }, { t1: rest }],
    meetings: { tributeRounds: 10, withEnemy: 4 },
  });
}

describe("matchStats", () => {
  test("rounds, ending and the first death", () => {
    const s = stats();
    expect(s.rounds).toBe(12);
    expect(s.end).toBe("lastStanding");
    expect(s.tiebreakRule).toBeNull();
    expect(s.firstDeathRound).toBe(4);
  });

  test("death causes by kind, hazards by name", () => {
    expect(stats().deaths).toEqual({ "hazard: sinkholes": 1, attack: 1 });
  });

  test("sudden death: the first round it struck and how many rounds it lasted", () => {
    const s = stats();
    expect(s.suddenDeathFrom).toBe(10);
    expect(s.suddenDeathRounds).toBe(2);
  });

  test("attack outcomes and alliance counts (only successful betrayals count)", () => {
    const s = stats();
    expect(s.attacks).toEqual({ hit: 1, notFound: 1 });
    expect(s.alliances).toEqual({ proposed: 1, formed: 1, betrayed: 0, dissolved: 0 });
  });

  test("actions and fallbacks from the decisions", () => {
    const s = stats();
    expect(s.decisions).toBe(3);
    expect(s.actions).toEqual({ rest: 2, hide: 1 });
    expect(s.fallbacks).toEqual({ illegalMove: 1 });
  });

  test("a draw records its tiebreak rule", () => {
    const s = matchStats({
      arenaId: "glass-flats",
      tributes: 3,
      seed: 1,
      result: { ...result, kind: "tiebreak", cause: "draw", tiedIds: ["t1", "t2"], rule: "lastToDie" },
      events: [],
      decisions: [],
      meetings: { tributeRounds: 0, withEnemy: 0 },
    });
    expect(s.end).toBe("draw");
    expect(s.tiebreakRule).toBe("lastToDie");
  });
});

describe("cost", () => {
  test("costOf uses the per-million-token prices", () => {
    expect(
      costOf({ inputTokens: 1_000_000, outputTokens: 1_000_000, cacheWriteTokens: 0, cacheReadTokens: 1_000_000 }),
    ).toBeCloseTo(PRICES_PER_MTOK.input + PRICES_PER_MTOK.output + PRICES_PER_MTOK.cacheRead);
  });

  test("a usage meter sums every call and counts them", () => {
    const meter = makeUsageMeter();
    meter.onUsage({ inputTokens: 100, outputTokens: 10, cacheWriteTokens: 1, cacheReadTokens: 50 });
    meter.onUsage({ inputTokens: 200, outputTokens: 20, cacheWriteTokens: 0, cacheReadTokens: 50 });
    expect(meter.total()).toEqual({ inputTokens: 300, outputTokens: 30, cacheWriteTokens: 1, cacheReadTokens: 100 });
    expect(meter.calls()).toBe(2);
  });
});

describe("meetingsAfterRound", () => {
  test("counts living tributes sharing a zone with a living non-ally", () => {
    const state = createMatch({ matchId: "m", seed: 1, arenaId: "glass-flats", tributes: makeCliTributes(4) });
    state.tributes[0]!.position = "gz";
    state.tributes[1]!.position = "gz"; // t1 and t2: enemies together
    state.tributes[2]!.position = "dune";
    state.tributes[3]!.position = "dune"; // t3 and t4: allies together, so not a meeting
    state.alliances = [{ allianceId: "a", memberIds: ["t3", "t4"] }];
    expect(meetingsAfterRound(state)).toEqual({ tributeRounds: 4, withEnemy: 2 });

    state.tributes[1]!.alive = false;
    expect(meetingsAfterRound(state)).toEqual({ tributeRounds: 3, withEnemy: 0 });
  });
});

describe("summaries", () => {
  test("percentages: largest first, rounded", () => {
    expect(percentages({ a: 1, b: 3 })).toBe("b 75% · a 25%");
    expect(percentages({})).toBe("none");
  });

  test("a group summary reports crashes with their seed, and the rounds line", () => {
    const lines = summarise([stats(), emptyStats("glass-flats", 3, 2, "boom")]);
    expect(lines[0]).toBe("== glass-flats × 3: 2 matches, 1 CRASHED");
    expect(lines).toContain("   crash (seed 2): boom");
    expect(lines.some((l) => l.startsWith("   rounds: mean 12.0"))).toBe(true);
  });

  test("cost lines only appear when the matches were billed", () => {
    expect(summarise([stats()]).some((l) => l.includes("cost"))).toBe(false);
    const billed = { ...stats(), usage: { inputTokens: 3000, outputTokens: 300, cacheWriteTokens: 0, cacheReadTokens: 0 } };
    expect(summarise([billed]).some((l) => l.startsWith("   decision cost:"))).toBe(true);
  });
});
