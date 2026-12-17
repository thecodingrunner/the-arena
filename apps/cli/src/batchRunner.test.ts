import { describe, expect, test } from "vitest";
import { createRng } from "@arena/sim";
import { makeRandomDecide } from "@arena/agents";
import { matchSpecs, runBatch, type BatchAgents } from "./batchRunner";

const randomAgents: BatchAgents = {
  billed: false,
  makeDecide: (_config, agentSeed) => makeRandomDecide(createRng(agentSeed)),
};

describe("batch runner", () => {
  test("one spec per arena × tribute count × seed", () => {
    const specs = matchSpecs({ arenas: ["glass-flats", "whiteout"], tributeCounts: [8, 24], seeds: [1, 2, 3], concurrency: 1 });
    expect(specs).toHaveLength(12);
    expect(specs[0]).toEqual({ arenaId: "glass-flats", tributes: 8, seed: 1 });
  });

  test("random-agent matches finish with stats, in spec order, whatever the concurrency", async () => {
    const options = { arenas: ["glass-flats"], tributeCounts: [8], seeds: [1, 2, 3], concurrency: 3 };
    const results = await runBatch(options, randomAgents);

    expect(results.map((r) => r.seed)).toEqual([1, 2, 3]);
    for (const r of results) {
      expect(r.error).toBeNull();
      expect(r.rounds).toBeGreaterThan(0);
      expect(r.usage).toBeNull(); // random agents aren't billed
      expect(r.decisions).toBeGreaterThan(0);
    }
  });

  test("the same seeds give the same stats (the batch is reproducible)", async () => {
    const options = { arenas: ["sector-nine"], tributeCounts: [8], seeds: [5], concurrency: 1 };
    const [first] = await runBatch(options, randomAgents);
    const [second] = await runBatch(options, randomAgents);
    expect(second).toEqual(first);
  });

  test("a crash is recorded with its seed, and the batch carries on", async () => {
    const crashy: BatchAgents = {
      billed: false,
      makeDecide: (config, agentSeed) => {
        if (config.seed === 2) throw new Error("boom");
        return makeRandomDecide(createRng(agentSeed));
      },
    };
    const results = await runBatch({ arenas: ["glass-flats"], tributeCounts: [8], seeds: [1, 2, 3], concurrency: 1 }, crashy);

    expect(results.map((r) => r.error)).toEqual([null, "boom", null]);
  });

  test("billed agents report the usage their calls heard about", async () => {
    const billedAgents: BatchAgents = {
      billed: true,
      makeDecide: (_config, agentSeed, onUsage) => {
        const random = makeRandomDecide(createRng(agentSeed));
        return async (perception, memory, tags) => {
          onUsage({ inputTokens: 100, outputTokens: 10, cacheWriteTokens: 0, cacheReadTokens: 0 });
          return random(perception, memory, tags);
        };
      },
    };
    const [stats] = await runBatch({ arenas: ["glass-flats"], tributeCounts: [8], seeds: [1], concurrency: 1 }, billedAgents);

    expect(stats!.usage!.inputTokens).toBe(100 * stats!.decisions);
  });
});
