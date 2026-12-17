// Step 14 batch runner: many matches, one summary per arena × tribute count (docs/playtesting.md).
//
// Free (random agents):
//   npx tsx apps/cli/src/batch.ts --agent random --arena all --tributes 8,24 --seeds 50
// Billed (Claude; run from the repo root so the key comes from .env, never from a file in git):
//   npx tsx --env-file=.env apps/cli/src/batch.ts --agent claude --arena all --tributes 8 --seeds 3
//   add --narrate to also run (and price) the narrator
// --out results.json saves every match's stats, to compare before and after a tuning change.
import { writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import Anthropic from "@anthropic-ai/sdk";
import { arenaDefinitions } from "@arena/shared";
import { createRng } from "@arena/sim";
import {
  makeClaudeCallModel,
  makeClaudeNarratorCallModel,
  makeDecide,
  makeNarrator,
  makeRandomDecide,
  MODEL_NAME,
} from "@arena/agents";
import { runBatch, type BatchAgents } from "./batchRunner";
import { groupKey, summarise, type MatchStats } from "./batchStats";

const { values } = parseArgs({
  options: {
    agent: { type: "string", default: "random" },
    arena: { type: "string", default: "all" }, // "all" = the four real arenas, or a comma list
    tributes: { type: "string", default: "8" }, // comma list, e.g. 8,24
    seeds: { type: "string", default: "10" }, // how many seeds per arena × tribute count
    "seed-start": { type: "string", default: "1" },
    concurrency: { type: "string" }, // default: 1 for random, 2 for claude
    narrate: { type: "boolean", default: false },
    out: { type: "string" },
  },
});

const realArenas = arenaDefinitions.map((a) => a.arenaId).filter((id) => !id.startsWith("placeholder"));
const arenas = values.arena === "all" ? realArenas : values.arena.split(",");
for (const id of arenas) {
  if (!arenaDefinitions.some((a) => a.arenaId === id)) throw new Error(`unknown arena "${id}"`);
}
const tributeCounts = values.tributes.split(",").map((s) => toInt(s, "--tributes"));
const seedCount = toInt(values.seeds, "--seeds");
const seedStart = toInt(values["seed-start"], "--seed-start");
const seeds = Array.from({ length: seedCount }, (_, i) => seedStart + i);

const billed = values.agent === "claude" || values.narrate;
if (billed && !process.env.ANTHROPIC_API_KEY) {
  throw new Error("--agent claude and --narrate need ANTHROPIC_API_KEY (run with --env-file=.env from the repo root)");
}
const client = billed ? new Anthropic() : null;

const agents: BatchAgents = {
  billed: values.agent === "claude",
  makeDecide: (config, agentSeed, onUsage) => {
    if (values.agent === "random") return makeRandomDecide(createRng(agentSeed));
    if (values.agent === "claude") {
      const names = Object.fromEntries(config.tributes.map((t) => [t.tributeId, t.name]));
      return makeDecide(makeClaudeCallModel(client!, onUsage), config.tributes, names);
    }
    throw new Error(`--agent must be "random" or "claude", got "${values.agent}"`);
  },
  ...(values.narrate
    ? { makeNarrate: (onUsage) => makeNarrator(makeClaudeNarratorCallModel(client!, onUsage)) }
    : {}),
};

const concurrency = values.concurrency ? toInt(values.concurrency, "--concurrency") : values.agent === "claude" ? 2 : 1;
const total = arenas.length * tributeCounts.length * seeds.length;
console.error(
  `Running ${total} matches: arenas ${arenas.join(", ")} · tributes ${tributeCounts.join(", ")} · seeds ${seedStart}–${seedStart + seedCount - 1} · agent ${values.agent}${values.narrate ? " + narrator" : ""}${billed ? ` (${MODEL_NAME})` : ""} · concurrency ${concurrency}`,
);

const started = Date.now();
const results = await runBatch({ arenas, tributeCounts, seeds, concurrency }, agents, (s, done, all) => {
  const outcome = s.error ? `CRASH: ${s.error}` : `${s.rounds} rounds, ${s.end}`;
  console.error(`  [${done}/${all}] ${s.arenaId} × ${s.tributes} seed ${s.seed}: ${outcome}`);
});

const groups = new Map<string, MatchStats[]>();
for (const r of results) groups.set(groupKey(r), [...(groups.get(groupKey(r)) ?? []), r]);
console.log("");
for (const group of groups.values()) console.log(summarise(group).join("\n") + "\n");

const crashes = results.filter((r) => r.error !== null).length;
const timeouts = results.filter((r) => r.end === "timeout").length;
console.log(
  `Done in ${((Date.now() - started) / 1000).toFixed(0)}s: ${results.length} matches, ${crashes} crashes, ${timeouts} timeouts.`,
);
if (values.out) {
  writeFileSync(values.out, JSON.stringify(results, null, 2));
  console.log(`Saved every match's stats to ${values.out}`);
}

function toInt(value: string, flag: string): number {
  const n = Number(value);
  if (!Number.isInteger(n)) throw new Error(`${flag} must be a whole number, got "${value}"`);
  return n;
}
