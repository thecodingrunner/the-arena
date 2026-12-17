// Step 14: runs many matches (arena × tribute count × seed) and collects MatchStats for each.
// The agent and narrator are passed in, so tests run it with free random agents and the
// batch entry point (batch.ts) plugs in Claude. A crash is recorded, not thrown, so one bad
// seed doesn't stop the batch.
import type { ArenaId, Decide, MatchConfig } from "@arena/shared";
import { createMatch } from "@arena/sim";
import type { Narrate, OnUsage } from "@arena/agents";
import { runMatch } from "./matchLoop";
import { narrateAlongside } from "./narration";
import { makeCliTributes } from "./cliTributes";
import {
  emptyStats,
  makeUsageMeter,
  matchStats,
  meetingsAfterRound,
  type MatchStats,
} from "./batchStats";

export type BatchOptions = {
  arenas: ArenaId[];
  tributeCounts: number[];
  seeds: number[];
  concurrency: number;
};

export type BatchAgents = {
  // onUsage hears about every billed call; free agents (random) just never call it.
  makeDecide: (config: MatchConfig, agentSeed: number, onUsage: OnUsage) => Decide;
  billed: boolean; // whether makeDecide's calls cost money (report usage)
  makeNarrate?: (onUsage: OnUsage) => Narrate; // present only with --narrate
};

export type MatchSpec = { arenaId: ArenaId; tributes: number; seed: number };

export function matchSpecs(options: BatchOptions): MatchSpec[] {
  return options.arenas.flatMap((arenaId) =>
    options.tributeCounts.flatMap((tributes) =>
      options.seeds.map((seed) => ({ arenaId, tributes, seed })),
    ),
  );
}

export async function runOne(spec: MatchSpec, agents: BatchAgents): Promise<MatchStats> {
  const { arenaId, tributes, seed } = spec;
  try {
    const config: MatchConfig = {
      matchId: `batch-${arenaId}-${tributes}-${seed}`,
      seed,
      arenaId,
      tributes: makeCliTributes(tributes),
    };
    const decideMeter = makeUsageMeter();
    const narratorMeter = makeUsageMeter();
    // Same convention as the CLI: the agent seed is seed + 1, separate from the engine's.
    const decide = agents.makeDecide(config, seed + 1, decideMeter.onUsage);
    const narration = agents.makeNarrate
      ? narrateAlongside(agents.makeNarrate(narratorMeter.onUsage), arenaId)
      : null;

    const meetings = { tributeRounds: 0, withEnemy: 0 };
    const { state, events, decisions } = await runMatch(createMatch(config), decide, [], (round) => {
      const m = meetingsAfterRound(round.state);
      meetings.tributeRounds += m.tributeRounds;
      meetings.withEnemy += m.withEnemy;
      narration?.onRound(round);
    });
    const narrated = narration ? await narration.done() : null;

    return matchStats({
      arenaId,
      tributes,
      seed,
      result: state.result!, // runMatch only returns once the match has a result
      events,
      decisions,
      meetings,
      usage: agents.billed ? decideMeter.total() : null,
      narratorUsage: narrated ? narratorMeter.total() : null,
      narratorCalls: narratorMeter.calls(),
      narrationLines: narrated ? narrated.reduce((n, r) => n + r.lines.length, 0) : 0,
    });
  } catch (error) {
    return emptyStats(arenaId, tributes, seed, error instanceof Error ? error.message : String(error));
  }
}

// Runs every spec, at most `concurrency` at a time, calling onDone as each finishes.
// Results come back in spec order, whatever order they finish in.
export async function runBatch(
  options: BatchOptions,
  agents: BatchAgents,
  onDone: (stats: MatchStats, done: number, total: number) => void = () => {},
): Promise<MatchStats[]> {
  const specs = matchSpecs(options);
  const results: MatchStats[] = new Array(specs.length);
  let next = 0;
  let done = 0;

  async function worker(): Promise<void> {
    while (next < specs.length) {
      const index = next++;
      const stats = await runOne(specs[index]!, agents);
      results[index] = stats;
      onDone(stats, ++done, specs.length);
    }
  }

  await Promise.all(
    Array.from({ length: Math.max(1, Math.min(options.concurrency, specs.length)) }, worker),
  );
  return results;
}
