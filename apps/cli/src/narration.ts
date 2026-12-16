// Runs the narrator alongside a match (docs/narrator.md). Builds what the broadcast knows after each
// round and chains one narration call per round, so each call sees the earlier rounds' lines and
// narration never blocks the next round's decisions. Nothing here can change the match.
import type {
  AgentDecision,
  ArenaId,
  GameState,
  NarrationLine,
  NarrationResult,
  NarratorRosterEntry,
  TributeId,
} from "@arena/shared";
import { allyOf } from "@arena/sim";
import type { Narrate } from "@arena/agents";
import type { OnRound } from "./matchLoop";

export function narratorRoster(state: GameState): NarratorRosterEntry[] {
  return state.tributes.map((t) => ({
    tributeId: t.tributeId,
    name: t.name,
    hp: t.hp,
    zoneId: t.position,
    alive: t.alive,
    allyId: t.alive ? allyOf(state, t.tributeId) : null,
  }));
}

// What tributes said out loud this round. Only the line: never the intent.
export function spokenLines(
  decisions: Record<TributeId, AgentDecision>,
): { tributeId: TributeId; line: string }[] {
  return Object.entries(decisions)
    .filter(([, d]) => d.line.trim().length > 0)
    .map(([tributeId, d]) => ({ tributeId, line: d.line }));
}

// Returns the onRound hook to pass to runMatch, and done() to await every narration call.
export function narrateAlongside(
  narrate: Narrate,
  arenaId: ArenaId,
): { onRound: OnRound; done: () => Promise<NarrationResult[]> } {
  const lines: NarrationLine[] = [];
  const results: NarrationResult[] = [];
  let chain: Promise<void> = Promise.resolve();

  const onRound: OnRound = ({ state, events, decisions }) => {
    // Capture this round's input now: the chain runs later, after the match has moved on.
    const round = state.round;
    const roster = narratorRoster(state);
    const spoken = spokenLines(decisions);
    chain = chain.then(async () => {
      const result = await narrate({
        arenaId,
        round,
        events,
        spoken,
        roster,
        previous: [...lines],
      });
      lines.push(...result.lines);
      results.push(result);
    });
  };

  return {
    onRound,
    done: async () => {
      await chain;
      return results;
    },
  };
}
