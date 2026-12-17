import {
  arenaDefinitions,
  conditionOf,
  type GameState,
  type Perception,
  type TributeId,
} from "@arena/shared";
import { allyOf } from "./alliances";
import { canSee } from "./visibility";

export function perceive(state: GameState, tributeId: TributeId): Perception {
  const tribute = state.tributes.find((t) => t.tributeId === tributeId);

  if (!tribute)
    throw new Error(`tribute ${tributeId} is not in state.tributes`);

  const zone = state.zones.find((z) => z.zoneId === tribute.position);

  if (!zone) throw new Error(`zone ${tribute.position} is not in state.zones`);

  const arena = arenaDefinitions.find((a) => a.arenaId === state.arenaId);

  if (!arena) throw new Error("arena is missing from arenaDefinitions");

  const tributesInSameZone = state.tributes.filter(
    (t) =>
      canSee(tribute, t.position) &&
      t.tributeId !== tribute.tributeId &&
      t.alive,
  );

  const visibleTributes = tributesInSameZone.map((t) => {
    return {
      tributeId: t.tributeId,
      name: t.name,
      hidLastRound: t.hiding,
      allyId: allyOf(state, t.tributeId),
      condition: conditionOf(t.hp),
    };
  });

  const adjacentZoneIds = arena.edges
    .filter((e) => e.from === zone.zoneId)
    .filter((e) => !state.closedZoneIds.includes(e.to))
    .map((e) => e.to);

  return {
    round: state.round,
    self: {
      tributeId: tribute.tributeId,
      hp: tribute.hp,
      hunger: tribute.hunger,
      stats: { ...tribute.stats },
      position: tribute.position,
      inventory: tribute.inventory.map((i) => ({ ...i })),
      allyId: allyOf(state, tribute.tributeId),
    },
    zone: {
      zoneId: zone.zoneId,
      food: zone.food,
      water: zone.water,
      cover: zone.cover,
    },
    adjacentZoneIds: adjacentZoneIds, // → valid move_to targets
    visibleTributes: visibleTributes, // same zone, alive, hidLastRound → valid hunt targets
    pendingOffers: state.pendingProposals
      .filter((p) => p.targetId === tribute.tributeId)
      .map((p) => p.proposerId),
    // later (step 9): recent events this tribute witnessed, memory, relationship tags
  };
}
