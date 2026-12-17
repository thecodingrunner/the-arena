import {
  MAX_LINE_LENGTH,
  type Action,
  type AgentDecision,
  type FallbackReason,
  type Memory,
  type Perception,
  type Tags,
  type TributeConfig,
  type TributeId,
} from "@arena/shared";
import type { CallModel } from "./modelResult";
import { buildSystemPrompt, buildUserMessage } from "./prompt";
import { convertTagUpdates } from "./convertTagUpdates";
import { fallbackAction } from "./fallback";
import { actionTarget, legalActions } from "./legalActions";

export function makeDecide(
  callModel: CallModel,
  tributes: TributeConfig[],
  names: Record<TributeId, string>,
): (
  perception: Perception,
  memory: Memory,
  tags: Record<TributeId, Tags>,
) => Promise<AgentDecision> {
  return async (perception, memory, tags) => {
    const fallback = (
      reason: FallbackReason,
      rejected?: { action: Action; legal: Action[] },
    ): AgentDecision => ({
      source: "fallback",
      reason: reason,
      action: fallbackAction(perception),
      line: "",
      tagUpdates: {},
      ...(rejected ? { rejected } : {}),
    });

    const tribute = tributes.find(
      (tribute) => tribute.tributeId === perception.self.tributeId,
    );
    if (!tribute) {
      throw new Error(`Tribute ${perception.self.tributeId} not found`);
    }
    const system = buildSystemPrompt(tribute);
    const user = buildUserMessage(perception, memory, tags, names);
    const result = await callModel(system, user);

    // schema gate
    if (result.kind === "failure") {
      return fallback(result.reason);
    }

    const action = result.llmResponse.action;

    // game gate

    const legal: Action[] = legalActions(perception);

    if (!legal.some((a) => actionKey(a) === actionKey(action))) {
      const rejected = { action, legal };
      switch (action.type) {
        case "hunt":
          return fallback("illegalHunt", rejected);
        case "move_to":
          return fallback("illegalMove", rejected);
        case "propose_alliance":
          return fallback("illegalProposal", rejected);
        case "betray":
          return fallback("illegalBetray", rejected);
        case "accept_alliance":
          return fallback("illegalAccept", rejected);
        case "forage":
        case "rest":
        case "hide":
          throw new Error(`${action.type} should always be legal`);
        default: {
          const unhandled: never = action;
          return unhandled;
        }
      }
    }

    const seenIds = new Set<TributeId>([
      ...perception.visibleTributes.map((t) => t.tributeId),
      ...Object.keys(memory.facts),
    ]);

    return {
      source: "llm",
      action: action,
      line: result.llmResponse.line.slice(0, MAX_LINE_LENGTH),
      tagUpdates: convertTagUpdates(
        result.llmResponse.tagUpdates,
        perception.self.tributeId,
        seenIds,
      ),
    };
  };
}

function actionKey(action: Action): string {
  const t = actionTarget(action);
  return t === null ? action.type : `${action.type}:${t}`;
}
