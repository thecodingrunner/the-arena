// Step 14: per-match stats and per-group summaries for the batch runner (docs/playtesting.md).
// Pure functions over a finished match: the event log, the decisions and the measured usage.
// Nothing here can change a match.
import type {
  AgentDecision,
  ArenaId,
  GameEvent,
  GameState,
  MatchResults,
  TributeId,
} from "@arena/shared";
import { hazardName } from "@arena/shared";
import { allyOf } from "@arena/sim";
import type { Usage } from "@arena/agents";

// Claude Haiku 5.5 prices in USD per million tokens (checked 2026-12-17): cache writes are
// 1.25x input and cache reads 0.1x input.
export const PRICES_PER_MTOK = {
  input: 0.1,
  output: 0.5,
  cacheWrite: 0.125,
  cacheRead: 0.01,
} as const;

export const ZERO_USAGE: Usage = {
  inputTokens: 0,
  outputTokens: 0,
  cacheWriteTokens: 0,
  cacheReadTokens: 0,
};

export function addUsage(a: Usage, b: Usage): Usage {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    cacheWriteTokens: a.cacheWriteTokens + b.cacheWriteTokens,
    cacheReadTokens: a.cacheReadTokens + b.cacheReadTokens,
  };
}

export function costOf(usage: Usage): number {
  return (
    (usage.inputTokens * PRICES_PER_MTOK.input +
      usage.outputTokens * PRICES_PER_MTOK.output +
      usage.cacheWriteTokens * PRICES_PER_MTOK.cacheWrite +
      usage.cacheReadTokens * PRICES_PER_MTOK.cacheRead) /
    1_000_000
  );
}

// Sums every call's usage. One meter per match (and a separate one for the narrator).
export function makeUsageMeter(): { onUsage: (u: Usage) => void; total: () => Usage; calls: () => number } {
  let total = ZERO_USAGE;
  let calls = 0;
  return {
    onUsage: (u) => {
      total = addUsage(total, u);
      calls++;
    },
    total: () => total,
    calls: () => calls,
  };
}

// After a round: how many living tributes there are, and how many share a zone with a living
// tribute who isn't their ally (so they could hunt or be hunted next round).
export function meetingsAfterRound(state: GameState): { tributeRounds: number; withEnemy: number } {
  const alive = state.tributes.filter((t) => t.alive);
  let withEnemy = 0;
  for (const t of alive) {
    const ally = allyOf(state, t.tributeId);
    if (alive.some((o) => o.tributeId !== t.tributeId && o.tributeId !== ally && o.position === t.position)) {
      withEnemy++;
    }
  }
  return { tributeRounds: alive.length, withEnemy };
}

export type EndKind = "lastStanding" | "draw" | "timeout";

export type MatchStats = {
  arenaId: ArenaId;
  tributes: number;
  seed: number;
  error: string | null; // a crash: the rest of the fields are empty
  rounds: number;
  end: EndKind | null;
  tiebreakRule: string | null;
  firstDeathRound: number | null;
  suddenDeathFrom: number | null; // the first round sudden death struck
  suddenDeathRounds: number;
  deaths: Record<string, number>; // "attack", "hunger", "hazard: <name>"
  meetings: { tributeRounds: number; withEnemy: number };
  attacks: Record<string, number>; // TributeAttacked outcome -> count (hunts and betrayals)
  alliances: { proposed: number; formed: number; betrayed: number; dissolved: number };
  actions: Record<string, number>;
  decisions: number;
  fallbacks: Record<string, number>;
  usage: Usage | null; // decisions (null for random agents)
  narratorUsage: Usage | null;
  narratorCalls: number;
  narrationLines: number;
};

export function emptyStats(arenaId: ArenaId, tributes: number, seed: number, error: string): MatchStats {
  return {
    arenaId,
    tributes,
    seed,
    error,
    rounds: 0,
    end: null,
    tiebreakRule: null,
    firstDeathRound: null,
    suddenDeathFrom: null,
    suddenDeathRounds: 0,
    deaths: {},
    meetings: { tributeRounds: 0, withEnemy: 0 },
    attacks: {},
    alliances: { proposed: 0, formed: 0, betrayed: 0, dissolved: 0 },
    actions: {},
    decisions: 0,
    fallbacks: {},
    usage: null,
    narratorUsage: null,
    narratorCalls: 0,
    narrationLines: 0,
  };
}

function bump(counts: Record<string, number>, key: string): void {
  counts[key] = (counts[key] ?? 0) + 1;
}

export function matchStats(input: {
  arenaId: ArenaId;
  tributes: number;
  seed: number;
  result: MatchResults;
  events: GameEvent[];
  decisions: Record<TributeId, AgentDecision>[];
  meetings: { tributeRounds: number; withEnemy: number };
  usage?: Usage | null;
  narratorUsage?: Usage | null;
  narratorCalls?: number;
  narrationLines?: number;
}): MatchStats {
  const stats = emptyStats(input.arenaId, input.tributes, input.seed, "");
  stats.error = null;
  stats.rounds = input.result.rounds;
  stats.end = input.result.kind === "lastStanding" ? "lastStanding" : input.result.cause;
  stats.tiebreakRule = input.result.kind === "tiebreak" ? input.result.rule : null;
  stats.meetings = input.meetings;
  stats.usage = input.usage ?? null;
  stats.narratorUsage = input.narratorUsage ?? null;
  stats.narratorCalls = input.narratorCalls ?? 0;
  stats.narrationLines = input.narrationLines ?? 0;

  const suddenDeathRounds = new Set<number>();
  for (const e of input.events) {
    switch (e.type) {
      case "TributeDied":
        stats.firstDeathRound ??= e.round;
        bump(stats.deaths, e.cause.kind === "hazard" ? `hazard: ${hazardName(e.cause.hazardId)}` : e.cause.kind);
        break;
      case "HazardStruck":
        if (e.hazardId === "sudden-death") {
          stats.suddenDeathFrom ??= e.round;
          suddenDeathRounds.add(e.round);
        }
        break;
      case "TributeAttacked":
        bump(stats.attacks, e.outcome);
        break;
      case "AllianceProposed":
        stats.alliances.proposed++;
        break;
      case "AllianceFormed":
        stats.alliances.formed++;
        break;
      case "AllianceBetrayed":
        if (e.outcome === "success") stats.alliances.betrayed++;
        break;
      case "AllianceDissolved":
        stats.alliances.dissolved++;
        break;
    }
  }
  stats.suddenDeathRounds = suddenDeathRounds.size;

  for (const round of input.decisions) {
    for (const decision of Object.values(round)) {
      stats.decisions++;
      bump(stats.actions, decision.action.type);
      if (decision.source === "fallback") bump(stats.fallbacks, decision.reason);
    }
  }
  return stats;
}

// ---- Summaries ---------------------------------------------------------------------------

export function groupKey(s: { arenaId: ArenaId; tributes: number }): string {
  return `${s.arenaId} × ${s.tributes}`;
}

function mean(xs: number[]): number {
  return xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length;
}

function median(xs: number[]): number {
  if (xs.length === 0) return 0;
  const sorted = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function sumCounts(records: Record<string, number>[]): Record<string, number> {
  const total: Record<string, number> = {};
  for (const r of records) for (const [k, v] of Object.entries(r)) total[k] = (total[k] ?? 0) + v;
  return total;
}

// "attack 52% · hunger 30% · hazard: sinkholes 18%", largest first.
export function percentages(counts: Record<string, number>): string {
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  if (total === 0) return "none";
  return Object.entries(counts)
    .sort(([, a], [, b]) => b - a)
    .map(([k, v]) => `${k} ${Math.round((v / total) * 100)}%`)
    .join(" · ");
}

function dollars(x: number): string {
  return `$${x.toFixed(4)}`;
}

function tokens(u: Usage, n: number): string {
  const per = (x: number) => Math.round(x / n).toLocaleString("en-GB");
  return `in ${per(u.inputTokens)}, out ${per(u.outputTokens)}, cache write ${per(u.cacheWriteTokens)}, cache read ${per(u.cacheReadTokens)}`;
}

// One block of lines for one arena × tribute-count group.
export function summarise(matches: MatchStats[]): string[] {
  const label = groupKey(matches[0]!);
  const ok = matches.filter((m) => m.error === null);
  const crashed = matches.filter((m) => m.error !== null);
  const lines = [`== ${label}: ${matches.length} matches${crashed.length > 0 ? `, ${crashed.length} CRASHED` : ""}`];
  for (const m of crashed) lines.push(`   crash (seed ${m.seed}): ${m.error}`);
  if (ok.length === 0) return lines;

  const rounds = ok.map((m) => m.rounds);
  const ends = sumCounts(ok.map((m) => ({ [m.end!]: 1 })));
  const rules = sumCounts(ok.filter((m) => m.tiebreakRule).map((m) => ({ [m.tiebreakRule!]: 1 })));
  const firstDeaths = ok.flatMap((m) => (m.firstDeathRound === null ? [] : [m.firstDeathRound]));
  const sudden = ok.filter((m) => m.suddenDeathFrom !== null);
  const meetings = ok.reduce(
    (acc, m) => ({
      tributeRounds: acc.tributeRounds + m.meetings.tributeRounds,
      withEnemy: acc.withEnemy + m.meetings.withEnemy,
    }),
    { tributeRounds: 0, withEnemy: 0 },
  );
  const attacks = sumCounts(ok.map((m) => m.attacks));
  const attackTotal = Object.values(attacks).reduce((a, b) => a + b, 0);
  const decisions = ok.reduce((a, m) => a + m.decisions, 0);
  const fallbacks = sumCounts(ok.map((m) => m.fallbacks));
  const fallbackTotal = Object.values(fallbacks).reduce((a, b) => a + b, 0);
  const perMatch = (f: (m: MatchStats) => number) => mean(ok.map(f)).toFixed(1);

  lines.push(
    `   rounds: mean ${mean(rounds).toFixed(1)}, median ${median(rounds)}, min ${Math.min(...rounds)}, max ${Math.max(...rounds)}`,
    `   endings: ${percentages(ends)}${Object.keys(rules).length > 0 ? ` (tiebreak rules: ${percentages(rules)})` : ""}`,
    `   first death: round ${mean(firstDeaths).toFixed(1)} on average`,
    `   sudden death: reached in ${Math.round((sudden.length / ok.length) * 100)}% of matches${sudden.length > 0 ? `, from round ${mean(sudden.map((m) => m.suddenDeathFrom!)).toFixed(1)}, lasting ${mean(sudden.map((m) => m.suddenDeathRounds)).toFixed(1)} rounds` : ""}`,
    `   deaths: ${percentages(sumCounts(ok.map((m) => m.deaths)))}`,
    `   meeting: ${meetings.tributeRounds === 0 ? 0 : Math.round((meetings.withEnemy / meetings.tributeRounds) * 100)}% of tribute-rounds next to an enemy`,
    `   attacks: ${(attackTotal / ok.length).toFixed(1)} per match · ${percentages(attacks)}`,
    `   alliances per match: proposed ${perMatch((m) => m.alliances.proposed)}, formed ${perMatch((m) => m.alliances.formed)}, betrayed ${perMatch((m) => m.alliances.betrayed)}, dissolved at last two ${perMatch((m) => m.alliances.dissolved)}`,
    `   actions: ${percentages(sumCounts(ok.map((m) => m.actions)))}`,
    `   fallbacks: ${decisions === 0 ? 0 : ((fallbackTotal / decisions) * 100).toFixed(1)}%${fallbackTotal > 0 ? ` (${percentages(fallbacks)})` : ""}`,
  );

  const priced = ok.filter((m) => m.usage !== null);
  if (priced.length > 0) {
    const usage = priced.map((m) => m.usage!).reduce(addUsage, ZERO_USAGE);
    const pricedDecisions = priced.reduce((a, m) => a + m.decisions, 0);
    lines.push(
      `   decision cost: ${dollars(costOf(usage) / priced.length)} per match, ${dollars(costOf(usage) / pricedDecisions)} per decision`,
      `   decision tokens per call: ${tokens(usage, pricedDecisions)}`,
    );
  }
  const narrated = ok.filter((m) => m.narratorUsage !== null);
  if (narrated.length > 0) {
    const usage = narrated.map((m) => m.narratorUsage!).reduce(addUsage, ZERO_USAGE);
    const calls = narrated.reduce((a, m) => a + m.narratorCalls, 0);
    lines.push(
      `   narration cost: ${dollars(costOf(usage) / narrated.length)} per match (${(narrated.reduce((a, m) => a + m.narrationLines, 0) / narrated.length).toFixed(0)} lines)`,
      `   narration tokens per call: ${tokens(usage, Math.max(1, calls))}`,
    );
  }
  return lines;
}
