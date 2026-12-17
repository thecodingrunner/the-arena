import type { Action, AgentDecision, TributeId } from "@arena/shared";

// One line per fallback decision, so a playtest shows *why* the model's action was refused.
// decisions[i] holds round i + 1 (as runMatch returns them).
//   Round 7, t3: illegalMove, tried move_to wreck. Legal move_to: gz, dune
//   Round 9, t5: invalidOutput
export function fallbackReport(decisions: Record<TributeId, AgentDecision>[]): string[] {
  const lines: string[] = [];
  for (const [i, round] of decisions.entries()) {
    for (const [tributeId, decision] of Object.entries(round)) {
      if (decision.source !== "fallback") continue;
      const head = `Round ${i + 1}, ${tributeId}: ${decision.reason}`;
      if (!decision.rejected) {
        lines.push(head);
        continue;
      }
      const { action, legal } = decision.rejected;
      const sameType = legal.filter((a) => a.type === action.type).map(targetOf);
      const options =
        sameType.length > 0
          ? `Legal ${action.type}: ${sameType.join(", ")}`
          : `No legal ${action.type} this round`;
      lines.push(`${head}, tried ${describeAction(action)}. ${options}`);
    }
  }
  return lines;
}

function targetOf(action: Action): string {
  switch (action.type) {
    case "move_to":
      return action.zoneId;
    case "hunt":
      return action.targetId;
    case "propose_alliance":
      return action.tributeId;
    case "accept_alliance":
      return action.proposerId;
    case "betray":
      return action.allyId;
    case "forage":
    case "rest":
    case "hide":
      return "";
  }
}

function describeAction(action: Action): string {
  const target = targetOf(action);
  return target === "" ? action.type : `${action.type} ${target}`;
}
