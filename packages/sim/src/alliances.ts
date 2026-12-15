import type { GameState, TributeId } from "@arena/shared";

// Who this tribute is allied with, read from GameState.alliances (the single source of truth),
// or null. Alliances are pairs and a tribute has at most one, so the first match is the only one.
export function allyOf(
  state: GameState,
  tributeId: TributeId,
): TributeId | null {
  const alliance = state.alliances.find((a) => a.memberIds.includes(tributeId));
  if (!alliance) return null;
  const [first, second] = alliance.memberIds;
  return first === tributeId ? second : first;
}
