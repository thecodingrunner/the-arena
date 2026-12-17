# Event log (v1, frozen 2026-12-17)

The event log is the contract between the engine and everything that reads a match: the CLI, the Phase 2 playback client, the Phase 4 live stream and the Phase 9 multiplayer stream. The client never computes game outcomes; it only draws what the log says happened (brief §3 rule 4).

Source of truth: `packages/shared/src/types.ts` (`GameEvent`). This page describes it; if the two disagree, the types win and this page is the bug.

## Freeze rule

From Phase 1's end the format is frozen at `v: 1`.

- **Allowed without a version bump:** adding a new event type, adding an optional field, or adding a new value to a `reason`/`outcome`/`cause` union. Readers must ignore event types they don't know and treat unknown union values as "other".
- **Needs `v: 2`:** renaming or removing a field or event type, changing a field's meaning or units, or making an optional field required.
- A stored match keeps the `v` it was written with. Replays of old matches must still play.

## Common fields (`EventBase`)

Every event has:

| Field | Meaning |
| --- | --- |
| `type` | The event name (the union tag) |
| `matchId` | The match this event belongs to |
| `round` | The round it happened in (1-based) |
| `seq` | Position in the match's log. Strictly increasing, no gaps. Sort and resume by this |
| `location` | Where it happened: a zone id, or `"arena"` for map-wide things (map hazards, sudden death) |
| `v` | Format version, `1` |

## Order within a round

Events are emitted in the order the engine resolves the round:

1. **Actions:** moves, forage, hide, rest, attacks, betrayals, alliance offers and answers, plus the health, hunger, ammo, item and zone food/water changes they cause
2. **Hazards:** arena hazards, then sudden death once the final zone is reached
3. **Closures:** `ZoneClosed`, then forced moves (`TributeChangedZone` with `forced: true`)
4. **Hunger tick:** `TributeHungerChanged` for everyone alive, and hunger damage
5. **Proposal cleanup:** offers whose proposer or target died fail, then ignored offers expire
6. **Alliances:** alliances with a dead member are removed; if only two allies remain, `AllianceDissolved`
7. **`MatchEnded`** if the match is over (always the last event of the log)

A death (`TributeDied`) always follows the `TributeHealthChanged` that caused it.

## Visibility

The full log is the server's record. Tributes (and later, players in a fog-of-war view) only see part of it. `witnessed()` in `packages/sim/src/witnessed.ts` decides that:

- **Own events:** a tribute always sees events about itself.
- **Public events**, seen by anyone alive in a zone that can see the event's `location`: `TributeAttacked`, `TributeDied`, `TributeForaged`, `TributeRested`, `TributeGainedItem`, `TributeChangedZone`, `AllianceBetrayed`, `AllianceFormed`, `ZoneFoodChanged`, `ZoneWaterChanged`, `ZoneClosed`, `HazardStruck`.
- **Map-wide hazards** (`HazardStruck` with `scope: "map"`) are seen by everyone alive.
- **Private events**, seen only by those involved: `TributeHid`, `TributeHealthChanged`, `TributeHungerChanged`, `TributeAmmunitionChanged`, alliance proposals, `AllianceDissolved`, sponsor gift events.
- **Ranged attacks on you** arrive as `UnseenAttack` (`attackerId: null`). Attacks that never registered (`notFound`, `targetGone`) are dropped for the victim.
- `MatchEnded` is not in any tribute's view; spectators see it.

The spectator playback in Phase 2 shows the whole log. It must never show a tribute's personality (brief §3 rule 10); none of these events carry one.

## Event types

### Tributes

| Type | Fields | Notes |
| --- | --- | --- |
| `TributeChangedZone` | `tributeId`, `previousZoneId`, `currentZoneId`, `forced?: true` | `forced` means pushed out of a closing zone |
| `TributeForaged` | `tributeId`, `success` | Followed by hunger and zone food/water changes on success |
| `TributeHid` | `tributeId` | Private |
| `TributeRested` | `tributeId` | Followed by a `TributeHealthChanged` with cause `rest` |
| `TributeHealthChanged` | `tributeId`, `delta` (+ = healed), `hp` (after), `cause` | `cause` is `HealthCause`, below |
| `TributeHungerChanged` | `tributeId`, `delta` (+ = hungrier), `hunger` (after) | |
| `TributeAttacked` | `attackerId`, `victimId`, `outcome`, `weaponDefinitionId` (`null` = unarmed) | `outcome`: `hit`, `missed`, `notFound` (target hid), `targetGone` (moved or died first), `pinnedDown` |
| `TributeAmmunitionChanged` | `tributeId`, `itemId`, `delta`, `ammunition` (after) | |
| `TributeGainedItem` | `tributeId`, `item` (`InventoryItem`) | |
| `TributeDied` | `victimId`, `cause` | `cause` is `DeathCause`, below |

`HealthCause` (why hp changed):

- `{ kind: "attack", attackerId }`
- `{ kind: "hunger" }`
- `{ kind: "hazard", hazardId }` (`"sudden-death"` for sudden death)
- `{ kind: "rest" }`
- `{ kind: "gift", itemDefinitionId }`

`DeathCause`: `attack` (`killerId`), `hunger`, or `hazard` (`hazardId`).

### Alliances

| Type | Fields | Notes |
| --- | --- | --- |
| `AllianceProposed` | `proposerId`, `targetId`, `proposalId` | Private |
| `AllianceProposalFailed` | `proposerId`, `targetId`, `proposalId`, `reason` | `reason`: `ignored`, `withdrawn`, `targetAllied`, `proposerAllied`, `proposerGone`, `targetGone` |
| `AllianceFormed` | `memberIds` (pair), `allianceId` | Public |
| `AllianceBetrayed` | `betrayerId`, `victimId`, `allianceId`, `outcome` | `outcome`: `success`, `targetGone`, `pinnedDown` |
| `AllianceDissolved` | `memberIds` (pair), `allianceId`, `reason` | `reason`: `lastTwo` (the last two alive were allies). Private to the members |

### Sponsors

| Type | Fields | Notes |
| --- | --- | --- |
| `SponsorGiftDelivered` | `giftId`, `senderId` (`null` when no player sent it), `to`, `itemDefinitionId`, `appliedInRound` | |
| `SponsorGiftUndelivered` | `giftId`, `to`, `reason` | `reason`: `recipientDead`, `noMatchingWeapon`, `noMatchingTribute` |

### Arena

| Type | Fields | Notes |
| --- | --- | --- |
| `ZoneFoodChanged` | `zoneId`, `delta`, `food` (after) | |
| `ZoneWaterChanged` | `zoneId`, `delta`, `water` (after) | |
| `ZoneClosed` | `zoneId` | Forced moves follow |
| `HazardStruck` | `hazardId`, `scope` (`map` or `zone`), `zoneId` (`null` for map), `damage` (base, before resistance) | One per firing, followed by a `TributeHealthChanged` per tribute hit |

### Match

| Type | Fields | Notes |
| --- | --- | --- |
| `MatchEnded` | `result` (`MatchResults`) | Last event |

`MatchResults`: `rounds`, `winnerId`, `placements` (winner first), and either `{ kind: "lastStanding" }` or `{ kind: "tiebreak", cause: "draw" \| "timeout", tiedIds, rule }` where `rule` is `lastToDie`, `hp`, `kills` or `roll`.

## What the client can rebuild from the log

With the arena data and the starting state, the playback client can rebuild every frame from events alone:

- **Positions:** start positions plus `TributeChangedZone`
- **hp and hunger bars:** `hp`/`hunger` (after) on the change events, so a client can jump to any `seq` without replaying deltas
- **Deaths and placements:** `TributeDied`, `MatchEnded`
- **Terrain:** `ZoneClosed`, `HazardStruck`, food and water levels
- **Day and night:** not in v1. The brief (§ data model) says events carry the day or night phase; no event has it yet. Phase 2a decides whether the client derives it from `round` or the engine adds it (an additive change, so still `v: 1`)

The narrator and announcer feed read the same events; they never add facts the log doesn't contain.
