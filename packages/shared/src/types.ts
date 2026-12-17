// Transcribed from docs/data-model.md. Keep the two in sync.

import type { GAME_GATE_REASONS, MODEL_FAILURE_REASONS } from "./reasons";

export type PlayerId = string;

// Another tribute's hp as seen from the outside (conditionOf in rules.ts).
export type Condition = "healthy" | "wounded" | "badly hurt";
export type TributeId = string;
export type ZoneId = string;
export type MatchId = string;
export type ArenaId = string;

export type District =
  "Saltworks" | "Glassmouth" | "Blackfenn" | "The Quaries" | "Hollow Pines";

export type Stats = {
  strength: number;
  agility: number;
  charisma: number;
  endurance: number;
  intelligence: number;
  stealth: number;
};

// What the caller provides: fixed for the whole match
export type TributeConfig = {
  tributeId: TributeId;
  stats: Stats;
  name: string;
  origin: District;
  personality: string;
  startingWeaponDefId: string;
  owner: PlayerId | null; // null = AI-controlled
};

// What the engine creates at setup and changes during play
export type TributeState = {
  hp: number;
  hunger: number;
  position: ZoneId;
  alive: boolean;
  memory: string[];
  inventory: InventoryItem[];
  hiding: boolean;
  kills: number;
  diedInRound: number | null;
  // No allyId here: GameState.alliances is the single source of truth (use allyOf in sim).
};

export type Tribute = TributeConfig & TributeState;

export type WeaponDefinition = {
  weaponDefinitionId: string | null;
  name: string;
  power: number;
  foragingBonus: number;
  scalesWith: keyof Stats;
  startingAmmunition: number | null;
  ranged: boolean; // a target hit by a ranged weapon can't fight back that round
};

export type WeaponInstance = {
  kind: "weapon";
  itemId: string;
  definitionId: string | null; // weaponDefinitionId
  ammunition: number | null;
};

export type InventoryItem = WeaponInstance;

export type Zone = {
  zoneId: ZoneId;
  name: string;
  food: number;
  water: number;
  cover: number;
};

// Edges are {from, to}: allows one-way edges and per-edge cost
export type Edge = {
  from: ZoneId;
  to: ZoneId;
  cost: number;
};

// Day and night alternate by round (see phaseOf in shared). No state: derived from the round.
export type Phase = "day" | "night";

// When a hazard fires. Either every round of one phase, or every `every` rounds starting at round `from`.
export type HazardSchedule =
  | { phase: Phase }
  | { every: number; from: number };

// A hazard in an arena's rules data. Map-wide hazards hit every living tribute (no zoneId);
// zone hazards hit only tributes in their zone, and never fire once that zone has closed.
export type HazardDefinition = {
  hazardId: string;
  name: string; // shown in the prompt and event lines, e.g. "midday heat"
  damage: number; // before resistance
  resistedBy: keyof Stats | null; // this stat softens the damage (see hazardDamage in sim)
  schedule: HazardSchedule;
} & ({ scope: "map" } | { scope: "zone"; zoneId: ZoneId });

export type ArenaDefinition = {
  arenaId: ArenaId;
  name: string;
  zones: Zone[];
  edges: Edge[];
  startingZoneIds: ZoneId[];
  // Zones close in this order; the last one is the final zone and never closes.
  // Empty means this arena has no closures (the original placeholder arena).
  closureOrder: ZoneId[];
  hazards: HazardDefinition[];
  closuresFrom: number;
};

export type Alliance = {
  allianceId: string;
  memberIds: [TributeId, TributeId];
};

export type PendingProposal = {
  proposalId: string;
  proposerId: TributeId;
  targetId: TributeId;
  round: number;
};

export type MatchConfig = {
  matchId: MatchId;
  seed: number;
  arenaId: ArenaId;
  tributes: TributeConfig[];
};

export type GameState = {
  matchId: MatchId;
  arenaId: ArenaId;
  round: number;
  seq: number; // the seq the next event will get
  nextItemId: number; // the id number the next created item will get
  rngState: number;
  tributes: Tribute[];
  alliances: Alliance[]; // live here, not on Tribute: single source of truth
  zones: Zone[]; // per-match copy, since food and water change during play
  result: MatchResults | null;
  pendingProposals: PendingProposal[];
  closedZoneIds: ZoneId[]; // sealed for the rest of the match, in the order they closed
  // The round the last closable zone closed, leaving only the final zone. Sudden death
  // starts the round after. null until then (and always for arenas without closures).
  finalZoneFrom: number | null;
};

// Intent: what a tribute tries to do. The engine decides what actually happens.
export type Action =
  | { type: "forage" }
  | { type: "hide" }
  | { type: "rest" }
  | { type: "hunt"; targetId: TributeId }
  | { type: "move_to"; zoneId: ZoneId }
  | { type: "betray"; allyId: TributeId }
  | { type: "propose_alliance"; tributeId: TributeId }
  | { type: "accept_alliance"; proposerId: TributeId };

type LlmAction = Action;

// Engine input (not an Action): applied at the first round that hasn't been simulated yet
export type SponsorGift = {
  giftId: string; // idempotency key
  from: PlayerId | null;
  to: TributeId;
  itemDefinitionId: string;
  appliesInRound: number;
};

export type SponsorItemEffect =
  | { kind: "hunger"; amount: number }
  | { kind: "health"; amount: number }
  | { kind: "ammunition"; weaponDefinitionId: string; amount: number };

export type SponsorItemDefinition = {
  itemDefinitionId: string;
  name: string;
  cost: number;
  effects: SponsorItemEffect[];
};

// Outcomes: past tense, versioned. "Changed" events carry the delta and the new value.
type EventBase = {
  matchId: MatchId;
  seq: number;
  round: number;
  location: ZoneId;
  v: 1;
};

export type DeathCause =
  | { kind: "attack"; killerId: TributeId }
  | { kind: "hunger" }
  | { kind: "hazard"; hazardId: string };

export type TributeDied = EventBase & {
  type: "TributeDied";
  victimId: TributeId;
  cause: DeathCause;
};

export type TributeHungerChanged = EventBase & {
  type: "TributeHungerChanged";
  tributeId: TributeId;
  delta: number; // positive = hungrier
  hunger: number;
};

// Why hp changed. Wider than DeathCause because healing (rest, sponsor items) has causes too.
export type HealthCause =
  | { kind: "attack"; attackerId: TributeId }
  | { kind: "hunger" }
  | { kind: "hazard"; hazardId: string }
  | { kind: "rest" }
  | { kind: "gift"; itemDefinitionId: string };

export type TributeHealthChanged = EventBase & {
  type: "TributeHealthChanged";
  tributeId: TributeId;
  delta: number; // positive = healed
  hp: number;
  cause: HealthCause;
};

export type TributeForaged = EventBase & {
  type: "TributeForaged";
  tributeId: TributeId;
  success: boolean;
};

export type TributeHid = EventBase & {
  type: "TributeHid";
  tributeId: TributeId;
};

export type TributeRested = EventBase & {
  type: "TributeRested";
  tributeId: TributeId;
};

export type TributeChangedZone = EventBase & {
  type: "TributeChangedZone";
  tributeId: TributeId;
  previousZoneId: ZoneId;
  currentZoneId: ZoneId;
  forced?: true; // pushed out of a closing zone, not the tribute's own action
};

// One event per hazard firing, followed by a TributeHealthChanged for each tribute hit
// (and TributeDied with cause { kind: "hazard", hazardId } if it kills).
// location is the zone for a zone hazard, "arena" for a map-wide one.
export type HazardStruck = EventBase & {
  type: "HazardStruck";
  hazardId: string;
  scope: "map" | "zone";
  zoneId: ZoneId | null;
  damage: number; // the hazard's base damage, before each tribute's resistance
};

export type TributeAttacked = EventBase & {
  type: "TributeAttacked";
  attackerId: TributeId;
  victimId: TributeId;
  outcome: "hit" | "missed" | "notFound" | "targetGone" | "pinnedDown";
  weaponDefinitionId: string | null;
};

export type TributeAmmunitionChanged = EventBase & {
  type: "TributeAmmunitionChanged";
  tributeId: TributeId;
  itemId: string;
  delta: number;
  ammunition: number;
};

export type TributeGainedItem = EventBase & {
  type: "TributeGainedItem";
  tributeId: TributeId;
  item: InventoryItem;
};

export type SponsorGiftDelivered = EventBase & {
  type: "SponsorGiftDelivered";
  to: TributeId;
  senderId: PlayerId | null;
  itemDefinitionId: string;
  giftId: string;
  appliedInRound: number;
};
export type SponsorGiftUndelivered = EventBase & {
  type: "SponsorGiftUndelivered";
  giftId: string;
  to: TributeId;
  reason: "recipientDead" | "noMatchingWeapon" | "noMatchingTribute";
};

export type AllianceBetrayed = EventBase & {
  type: "AllianceBetrayed";
  betrayerId: TributeId;
  victimId: TributeId;
  allianceId: string;
  outcome: "success" | "targetGone" | "pinnedDown"
};

export type AllianceProposed = EventBase & {
  type: "AllianceProposed";
  proposerId: TributeId;
  targetId: TributeId;
  proposalId: string;
};

export type AllianceProposalFailed = EventBase & {
  type: "AllianceProposalFailed";
  proposerId: TributeId;
  targetId: TributeId;
  proposalId: string;
  reason:
    | "ignored"
    | "withdrawn"
    | "targetAllied"
    | "proposerGone"
    | "proposerAllied"
    | "targetGone";
};

export type AllianceFormed = EventBase & {
  type: "AllianceFormed";
  memberIds: [TributeId, TributeId];
  allianceId: string;
};

// The engine ended an alliance. "lastTwo": the allies are the last two alive, so they must fight.
export type AllianceDissolved = EventBase & {
  type: "AllianceDissolved";
  memberIds: [TributeId, TributeId];
  allianceId: string;
  reason: "lastTwo";
};

export type ZoneFoodChanged = EventBase & {
  type: "ZoneFoodChanged";
  zoneId: ZoneId;
  delta: number;
  food: number;
};

export type ZoneWaterChanged = EventBase & {
  type: "ZoneWaterChanged";
  zoneId: ZoneId;
  delta: number;
  water: number;
};

export type ZoneClosed = EventBase & {
  type: "ZoneClosed";
  zoneId: ZoneId;
};

export type MatchEnded = EventBase & {
  type: "MatchEnded";
  result: MatchResults;
};

export type GameEvent =
  | TributeDied
  | TributeHungerChanged
  | TributeHealthChanged
  | TributeForaged
  | TributeHid
  | TributeRested
  | TributeChangedZone
  | TributeAttacked
  | TributeAmmunitionChanged
  | TributeGainedItem
  | AllianceBetrayed
  | AllianceProposed
  | AllianceProposalFailed
  | AllianceFormed
  | SponsorGiftDelivered
  | SponsorGiftUndelivered
  | ZoneFoodChanged
  | ZoneWaterChanged
  | ZoneClosed
  | AllianceDissolved
  | HazardStruck
  | MatchEnded;

export type MatchResults = {
  rounds: number;
  winnerId: TributeId;
  placements: TributeId[];
} & (
  | { kind: "lastStanding" }
  | {
      kind: "tiebreak";
      cause: "draw" | "timeout";
      tiedIds: TributeId[];
      // lastToDie: a draw where everyone died this round; whoever died later (higher seq) wins
      rule: "lastToDie" | "hp" | "kills" | "roll";
    }
);

export type Perception = {
  round: number;
  self: {
    tributeId: TributeId;
    hp: number;
    hunger: number;
    stats: Stats;
    position: ZoneId;
    inventory: InventoryItem[];
    allyId: TributeId | null;
  };
  zone: { zoneId: ZoneId; food: number; water: number; cover: number };
  adjacentZoneIds: ZoneId[]; // → valid move_to targets
  visibleTributes: {
    tributeId: TributeId;
    name: string;
    hidLastRound: boolean;
    allyId: TributeId | null;
    condition: Condition; // rough hp from the outside (conditionOf in rules.ts); exact hp stays private
  }[]; // same zone, alive, hidLastRound → valid hunt targets
  pendingOffers: TributeId[];
  // later (step 9): recent events this tribute witnessed, memory, relationship tags
};

export type Rng = {
  next: () => number;
  int: (min: number, max: number) => number;
  chance: (p: number) => boolean;
  pick: <T>(arr: T[]) => T;
  shuffle: <T>(arr: T[]) => T[];
  getState: () => number;
};

export type RoundActions = Record<TributeId, Action>;

export type Tags = string[];

export type Facts = {
  attackedYou?: number;
  lastAttackedYou?: number;
  lastSeen: { position: ZoneId; round: number };
  heading?: ZoneId;
  killed?: TributeId[];
  attacked?: TributeId[];
  youAttacked?: number;
  youLastAttacked?: number;
  diedRound?: number;
  weaponsSeen?: NonNullable<WeaponDefinition["weaponDefinitionId"]>[];
  alliedWith?: TributeId[];
  betrayedYou?: number;
  youBetrayed?: number;
  betrayed?: TributeId[];
};

export type UnseenAttack = Omit<TributeAttacked, "attackerId"> & {
  attackerId: null;
};
export type WitnessedEvent = GameEvent | UnseenAttack;

export type Memory = {
  recent: WitnessedEvent[];
  facts: Record<TributeId, Facts>;
};

export type LlmResponse = {
  intent: string;
  action: LlmAction;
  tagUpdates: { tributeId: string; tags: string[] }[];
  line: string;
};

export type GameGateReason = (typeof GAME_GATE_REASONS)[number];
export type FallbackReason = ModelFailureReason | GameGateReason;

export type AgentDecision =
  | {
      source: "llm";
      action: Action;
      line: string;
      tagUpdates: Record<TributeId, Tags>;
    }
  | {
      source: "fallback";
      reason: FallbackReason;
      action: Action;
      line: string;
      tagUpdates: Record<TributeId, Tags>;
      // For an illegal action (game gate): what the model tried and what it could have done.
      // Debugging only: never read by sim.
      rejected?: { action: Action; legal: Action[] };
    }
  | {
      source: "random";
      action: Action;
      line: string;
      tagUpdates: Record<TributeId, Tags>;
    };

export type ModelFailureReason = (typeof MODEL_FAILURE_REASONS)[number];

export type Decide = (
  perception: Perception,
  memory: Memory,
  tags: Record<TributeId, Tags>,
) => Promise<AgentDecision>;

// Narrator (Phase 1 step 13, docs/narrator.md). Cosmetic: stored next to the event log, never read by sim.

// One line of commentary, pinned to the event it describes so playback can show it at the right moment.
export type NarrationLine = { round: number; seq: number; text: string };

// What the broadcast knows about a tribute after the round: context for the narrator, not narrated as is.
export type NarratorRosterEntry = {
  tributeId: TributeId;
  name: string;
  hp: number;
  zoneId: ZoneId;
  alive: boolean;
  allyId: TributeId | null;
};

// Everything the narrator sees for one round. Deliberately no intents and no personality prompts.
export type NarratorInput = {
  arenaId: ArenaId;
  round: number;
  events: GameEvent[]; // this round's events, unfiltered (the narrator drops the noise)
  spoken: { tributeId: TributeId; line: string }[]; // what tributes said out loud this round
  roster: NarratorRosterEntry[];
  previous: NarrationLine[]; // earlier narration (the narrator keeps only the last few rounds)
};

export type NarrationResult =
  | { source: "llm"; lines: NarrationLine[] }
  | { source: "fallback"; reason: ModelFailureReason; lines: [] };
