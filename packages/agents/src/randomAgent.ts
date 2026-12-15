import type { Action, AgentDecision, Decide, Perception, Rng } from "@arena/shared";
import { legalActions } from "./legalActions";

export function makeRandomDecide(agentRng: Rng): Decide {
  return async (perception) => ({
    source: "random",
    action: randomAgent(perception, agentRng),
    line: "",
    tagUpdates: {},
  });
}

export function randomAgent(perception: Perception, agentRng: Rng): Action {
  // every legal action is equally likely, so hunts and proposals scale with the number of visible tributes
  return agentRng.pick(legalActions(perception));
}
