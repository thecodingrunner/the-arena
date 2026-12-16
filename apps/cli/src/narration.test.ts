import type { AgentDecision, MatchConfig, NarratorInput } from "@arena/shared";
import { createMatch, createRng } from "@arena/sim";
import { makeRandomDecide, type Narrate } from "@arena/agents";
import { describe, expect, test } from "vitest";
import { makeCliTributes } from "./cliTributes";
import { runMatch } from "./matchLoop";
import { narrateAlongside, narratorRoster, spokenLines } from "./narration";

// docs/narrator.md: the CLI chains one narration call per round alongside the match.

const config: MatchConfig = {
  matchId: "match-1",
  arenaId: "glass-flats",
  seed: 5,
  tributes: makeCliTributes(8),
};

const decision = (line: string): AgentDecision => ({
  source: "random",
  action: { type: "rest" },
  line,
  tagUpdates: {},
});

describe("narratorRoster", () => {
  test("one entry per tribute: name, hp, zone, alive, ally (from allyOf)", () => {
    const state = createMatch(config);
    state.alliances = [{ allianceId: "a-1", memberIds: ["t1", "t2"] }];
    const roster = narratorRoster(state);

    expect(roster).toHaveLength(8);
    expect(roster[0]).toEqual({
      tributeId: "t1",
      name: state.tributes[0]!.name,
      hp: state.tributes[0]!.hp,
      zoneId: state.tributes[0]!.position,
      alive: true,
      allyId: "t2",
    });
    expect(roster[2]!.allyId).toBeNull();
  });

  test("never carries personality or stats", () => {
    const entry = narratorRoster(createMatch(config))[0]!;
    expect(Object.keys(entry).sort()).toEqual([
      "alive",
      "allyId",
      "hp",
      "name",
      "tributeId",
      "zoneId",
    ]);
  });
});

describe("spokenLines", () => {
  test("keeps each tribute's non-empty line, and only the line", () => {
    expect(
      spokenLines({
        t1: decision("Come and get me."),
        t2: decision("  "),
        t3: decision(""),
      }),
    ).toEqual([{ tributeId: "t1", line: "Come and get me." }]);
  });
});

describe("narrateAlongside", () => {
  test("narrates every round in order, each call seeing the earlier rounds' lines", async () => {
    const inputs: NarratorInput[] = [];
    const narrate: Narrate = async (input) => {
      inputs.push(input);
      const seq = input.events[0]!.seq;
      return {
        source: "llm",
        lines: [{ round: input.round, seq, text: `round ${input.round}` }],
      };
    };
    const narration = narrateAlongside(narrate, config.arenaId);

    const { events } = await runMatch(
      createMatch(config),
      makeRandomDecide(createRng(5)),
      [],
      narration.onRound,
    );
    const results = await narration.done();
    const rounds = events.at(-1)!.round;

    expect(results).toHaveLength(rounds);
    expect(inputs.map((i) => i.round)).toEqual(
      Array.from({ length: rounds }, (_, i) => i + 1),
    );
    expect(inputs[2]!.previous.map((l) => l.text)).toEqual([
      "round 1",
      "round 2",
    ]);
    expect(
      inputs.every((i) => i.events.every((e) => e.round === i.round)),
    ).toBe(true);
    expect(inputs.every((i) => i.arenaId === "glass-flats")).toBe(true);
  });

  test("a failed round adds no lines and doesn't stop the later rounds", async () => {
    const narrate: Narrate = async (input) =>
      input.round === 1
        ? { source: "fallback", reason: "timeout", lines: [] }
        : {
            source: "llm",
            lines: [
              { round: input.round, seq: input.events[0]!.seq, text: "ok" },
            ],
          };
    const narration = narrateAlongside(narrate, config.arenaId);

    await runMatch(
      createMatch(config),
      makeRandomDecide(createRng(5)),
      [],
      narration.onRound,
    );
    const results = await narration.done();

    expect(results[0]).toEqual({
      source: "fallback",
      reason: "timeout",
      lines: [],
    });
    expect(results.slice(1).every((r) => r.source === "llm")).toBe(true);
  });
});
