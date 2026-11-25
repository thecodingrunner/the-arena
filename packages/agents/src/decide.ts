import {
    MAX_LINE_LENGTH,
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
    const fallback = (reason: FallbackReason): AgentDecision => ({
      source: "fallback",
      reason: reason,
      action: fallbackAction(perception),
      line: "",
      tagUpdates: {},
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

    if (action.type === "hunt") {
      if (
        // Not in visible tributes
        !perception.visibleTributes.some((t) => t.tributeId === action.targetId) ||
        // target is an ally
        perception.visibleTributes.some((t) => (t.tributeId === action.targetId) && (perception.self.allyId === action.targetId))
      ) {
        return fallback("illegalHunt");
      }
    }

    if (action.type === "move_to") {
      if (!perception.adjacentZoneIds.includes(action.zoneId)) {
        return fallback("illegalMove");
      }
    }

    if (action.type === "propose_alliance") {
      if (perception.self.allyId !== null) {
        return fallback("illegalProposal");
      }

      const targetTribute = perception.visibleTributes.filter((t) => t.tributeId === action.tributeId)[0];
      if (!targetTribute) {
        return fallback("illegalProposal");
      } 
      if (targetTribute!.allyId !== null) {
        return fallback("illegalProposal");
      }
    }

    if (action.type === "betray") {
      const hasTargetTribute = perception.visibleTributes.some((t) => t.tributeId === action.allyId);

      if (!hasTargetTribute) {
        return fallback("illegalBetray");
      }
      if (action.allyId !== perception.self.allyId) {
        return fallback("illegalBetray");
      }
    }

    if (action.type === "accept_alliance") {
      const hasOffer = perception.pendingOffers.includes(action.proposerId);

      // check if the proposer id exists in pending offers
      if (!hasOffer) {
        return fallback("illegalAccept");
      }

      // check whether the tribute already has an ally
      if (perception.self.allyId !== null) {
        return fallback("illegalAccept");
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
