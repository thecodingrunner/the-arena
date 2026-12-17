import { describe, expect, test } from "vitest";
import type { AgentDecision } from "@arena/shared";
import { fallbackReport } from "./fallbackReport";

const llm: AgentDecision = { source: "llm", action: { type: "rest" }, line: "", tagUpdates: {} };

function fallback(extra: Partial<Extract<AgentDecision, { source: "fallback" }>>): AgentDecision {
  return {
    source: "fallback",
    reason: "illegalMove",
    action: { type: "hide" },
    line: "",
    tagUpdates: {},
    ...extra,
  };
}

describe("fallbackReport", () => {
  test("no fallbacks: no lines", () => {
    expect(fallbackReport([{ t1: llm }, { t1: llm }])).toEqual([]);
  });

  test("an illegal move shows the round, tribute, what was tried and the legal moves", () => {
    const decisions = [
      { t1: llm },
      {
        t3: fallback({
          rejected: {
            action: { type: "move_to", zoneId: "wreck" },
            legal: [
              { type: "forage" },
              { type: "move_to", zoneId: "gz" },
              { type: "move_to", zoneId: "dune" },
            ],
          },
        }),
      },
    ];
    expect(fallbackReport(decisions)).toEqual([
      "Round 2, t3: illegalMove, tried move_to wreck. Legal move_to: gz, dune",
    ]);
  });

  test("an illegal action with no legal options of that type says so", () => {
    const decisions = [
      {
        t2: fallback({
          reason: "illegalHunt",
          rejected: { action: { type: "hunt", targetId: "t5" }, legal: [{ type: "rest" }] },
        }),
      },
    ];
    expect(fallbackReport(decisions)).toEqual([
      "Round 1, t2: illegalHunt, tried hunt t5. No legal hunt this round",
    ]);
  });

  test("a model failure (no rejected action) shows just the reason", () => {
    expect(fallbackReport([{ t4: fallback({ reason: "invalidOutput" }) }])).toEqual([
      "Round 1, t4: invalidOutput",
    ]);
  });
});
