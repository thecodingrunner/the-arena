import type { Action, Perception } from "@arena/shared";

// Every action this tribute may take this round, given only what it can perceive.
// The menu, decide's game gate and the random agent all use this list.
export function legalActions(perception: Perception): Action[] {
  const actions: Action[] = [
    { type: "forage" },
    { type: "hide" },
    { type: "rest" },
  ];

  const hasAlly = perception.self.allyId !== null;

  for (const zoneId of perception.adjacentZoneIds) {
    actions.push({
      type: "move_to",
      zoneId: zoneId,
    });
  }

  for (const visibleTribute of perception.visibleTributes) {
    if (perception.self.allyId === visibleTribute.tributeId) continue;

    actions.push({
      type: "hunt",
      targetId: visibleTribute.tributeId,
    });
  }

  for (const visibleTribute of perception.visibleTributes) {
    if (hasAlly || visibleTribute.allyId !== null) continue;

    actions.push({
      type: "propose_alliance",
      tributeId: visibleTribute.tributeId,
    });
  }

  for (const pendingOffer of perception.pendingOffers) {
    const proposer = perception.visibleTributes.find(
      (tribute) => tribute.tributeId === pendingOffer,
    );

    if (hasAlly || !proposer || proposer.allyId !== null) continue;

    actions.push({
      type: "accept_alliance",
      proposerId: pendingOffer,
    });
  }

  const ally = perception.visibleTributes.find(
    (t) => t.tributeId === perception.self.allyId,
  );
  if (ally) {
    actions.push({
      type: "betray",
      allyId: ally.tributeId,
    });
  }

  return actions;
}

export function actionTarget(action: Action): string | null {
  switch (action.type) {
    case "hunt": return action.targetId;
    case "move_to": return action.zoneId;
    case "propose_alliance": return action.tributeId;
    case "accept_alliance": return action.proposerId;
    case "betray": return action.allyId;
    case "forage": case "hide": case "rest": return null;
    default: { const unhandled: never = action; return unhandled; }
  }
}