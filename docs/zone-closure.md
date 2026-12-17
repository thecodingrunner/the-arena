# Arena events: zone closures and hazards (Phase 1 step 11)

Rough design notes from the step 11 /arch. The tests (`sim/src/arenaEvents.test.ts`, `hazards.test.ts`, `shared/src/phase.test.ts`, plus additions in `perceive`, `witnessed`, `arenas` and `prompt` tests) are the detailed spec.

## Round order

actions -> hazards -> closures (with forced moves) -> hunger tick

- Hazards hit the zone you were in during the round (where you chose to be counts). A tribute pushed into a hazard zone gets hit by that hazard's next scheduled round.
- Hazard deaths happen before the closure check, so `alive / openZones` already counts them.
- Closures after actions means a forced move never uses up the tribute's action.

## Zone closures

- Each arena has `closureOrder: ZoneId[]` in its rules data. The last zone is the final zone and never closes. Empty means the arena has no closures (the original placeholder arena, which the older tests rely on).
- At the end of each round: if `alive / openZones < CLOSURE_THRESHOLD` (2) and the next zone in `closureOrder` isn't the final zone, close it. At most one closure per round (if still below the threshold, the next round closes the next one).
- Closing: emit `ZoneClosed`, add it to `GameState.closedZoneIds` (sealed for the rest of the match, in closing order).
- Threshold reasoning: below 2 alive per open zone, most zones have nobody to fight.
- Closure clock (added 2026-12-16): a zone also closes when closures fall behind the clock, i.e. fewer than `floor((round - closuresFrom) / CLOSURE_INTERVAL)` zones have closed (`CLOSURE_INTERVAL` = 2, in shared rules). So by round `closuresFrom + k * CLOSURE_INTERVAL`, at least k zones are closed. Still at most one closure per round. Why: the crowding rule alone stalls when deaths slow down. In a narrated Glass Flats run, 4 tributes in 2 open zones sat at exactly 2 from round 13 to 22 and nothing closed. Stateless: it reads only the round and `closedZoneIds`, so no new GameState field.
- Concerns to check in step 14 batch runs (random agents, 8 and 24 tributes): at 8 tributes on 5 zones the ratio starts below 2, so a zone closes after round 1; at 24 nothing closes until ~9 are left. Closures are driven only by deaths, so cautious matches shrink slowly. Tuning options if needed: a grace period (no closures before round N) and a time floor (a closure at least every K rounds after round R).
- Closed zones aren't move targets: `perceive` leaves them out of `adjacentZoneIds` (so `legalActions` and the menu never offer them), and `sim` throws on a `move_to` into a closed zone.

## Forced moves

- Everyone alive in the closing zone moves to the open neighbour (outgoing edge) that closes latest in `closureOrder`, so tributes are pushed together towards the final zone.
- Emits `TributeChangedZone` with `forced: true` (normal moves leave it out). `witnessed` already updates your position from your own `TributeChangedZone`, and bystanders see it like any move.
- Costs hunger like a normal move (the move's `TributeHungerChanged` follows straight after), doesn't use an action.
- No trapping: the arena data test checks that every zone in `closureOrder` (except the final one) has an exit to a zone that closes later. That also means closures can never split the map into parts that can't reach each other.
- Considered and rejected: killing tributes trapped in a closing zone. With the data guaranteeing an exit it can't happen, and a death caused by the shape of the graph isn't a choice anyone made.

## Hazards

- Every hazard damages health. Two scopes: map-wide (lower damage, every living tribute) and zone (higher damage, only tributes in that zone).
- Hazards are data in each arena (`HazardDefinition`): `hazardId`, `name`, `scope` (+ `zoneId` for zone hazards), `damage`, `resistedBy`, `schedule`.
- Schedules, not chance: `{ phase: "day" | "night" }` (every round of that phase) or `{ every, from }` (rounds from, from + every, ...). Reason: tributes and players can plan around them, and tests are exact. (Random would be just as deterministic with the seeded RNG; that's not the reason.)
- Zone hazards are tied to a specific zone in the data, giving each arena its identity. A zone hazard never fires once its zone has closed.
- Resistance: each hazard names the stat that softens it (`resistedBy`, or null). Damage = `max(MIN_HAZARD_DAMAGE, round(damage - stat * HAZARD_RESISTANCE_PER_POINT))`, with 0.3 per point to start. This lets arenas favour different builds (brief: "each arena favours certain stats through its zones and hazards") and stops endurance (already hunger + attack damage) from becoming the only survival stat.
- Hiding doesn't protect: hiding's job is avoiding other tributes, and it's already the most chosen action in playtests; protecting from hazards too would make it the default in every hazard round.
- Starting values (Glass Flats, step 12): midday heat -6 hp per day round (map-wide, resisted by endurance), sinkholes -20 hp (zone `sink`, resisted by agility, on a schedule).

## Events

- `ZoneClosed { zoneId }`: public in that zone.
- `TributeChangedZone { ..., forced: true }`: as above.
- `HazardStruck { hazardId, scope, zoneId | null, damage }`: one event per hazard firing (location = the zone, or "arena" for map-wide), followed by a `TributeHealthChanged` per tribute hit (resisted damage), and `TributeDied` with `cause: { kind: "hazard", hazardId }` if it kills. Same pattern as attacks, so health, death and memory need no new code.
- Visibility: a zone hazard is public within its zone. A map-wide hazard is seen by everyone alive (new: `canSee` works by location, so `witnessed` needs a special case for `scope: "map"`).
- Forced moves charge hunger exactly like a chosen move along the same edge (`edge.cost * HUNGER_PER_MOVE_COST`), with the `TributeHungerChanged` straight after the forced `TributeChangedZone`.
- Implementation: `resolveHazard` / `applyHazardDamage` (one path for both scopes; only the targets and the event location differ) and `resolveClosures` in `sim/src/resolveRound.ts`; `hazardIsDue` / `hazardDamage` in `sim/src/hazards.ts`.
- `ZoneFlooded` removed (flooding would just be a zone hazard).

## Day and night

- Derived, not stored: `phaseOf(round)` in `shared`, odd rounds day, even rounds night (round 1 is day). Used by `sim` for hazard schedules and later by the client for lighting, so they always agree.

## Prompt

- Event lines: "midday heat struck everywhere.", "rockfall struck Ridge (ridge).", "you had to leave Ridge (ridge) for Forest (forest) as it closed." ("had" works for "you" and others), "Mara (t2) died of rockfall."
- Hazard schedule: **not told to tributes for MVP** (decided 2026-12-16). They learn a hazard exists by witnessing it (`HazardStruck` in recent events), and closed zones simply drop out of `adjacentZoneIds`. Reasons: perception stays "what the tribute has seen", discovery is more dramatic to watch, and no prompt change is needed. Revisit in step 14: if batch runs show tributes repeatedly dying to a hazard they had already seen (e.g. staying on the ridge through rockfall), add a "known hazards" line built from witnessed `HazardStruck` events, not from the arena data.

## Data

- Test arena `placeholder-events` in `shared/src/arenas.ts`: the placeholder's graph, `closureOrder` ridge -> river -> forest -> centre, `placeholder-heat` (map, 6, endurance, day) and `placeholder-rockfall` (zone ridge, 20, agility, every 3 from 3).
- The four real arenas (step 12) are in `shared/src/arenas.ts`. All are a hub and a ring: the central zone is the final zone, starting zones sit next to it, and every outer zone has an exit to the hub. Starting values, tuned in step 14:

| Arena | Zones | Final zone | Map-wide hazard | Zone hazard |
| ----- | ----- | ---------- | --------------- | ----------- |
| Glass Flats | 5 | `gz` | midday heat, 6, endurance, day | sinkholes in `sink`, 20, agility, every 2 from 2 |
| Sector Nine | 7 | `spire` | drone sweep, 5, stealth, night | collapsing tower in `glass-row`, 20, agility, every 3 from 3 |
| The Verdance | 6 | `altar` | venomous fauna, 5, endurance, night | flash flood in `delta`, 25, strength, every 4 from 3 |
| Whiteout | 9 | `beacon` | exposure, 5, endurance, night | thin ice in `crevasse`, 20, agility, every 3 from 3 |

- Zone names and hazards come from the design boards and the Glass Flats prototype. Whiteout follows the design board (9 zones, including Pressure Ridge); the brief was updated to match.
- Random agents, 8 tributes, 20 seeds each (2026-12-16): Glass Flats is the harshest (about 18 rounds, roughly a third of deaths from hazards); the others last about 21 to 22 rounds, with hazards causing 8 to 15% of deaths. Random agents forage badly, so hunger deaths are inflated.

## Sudden death (added 2026-12-17)
- When the last closable zone closes, `GameState.finalZoneFrom` is set to that round. From the next round on, the hazards step also fires `sudden-death` (map-wide, nothing resists it): `SUDDEN_DEATH_STEP` (5) × rounds since `finalZoneFrom`, so 5, 10, 15, ...
- `suddenDeathHazard` lives in shared `arenas.ts`, outside every arena's `hazards` list, so `hazardName` and the `HealthCause` / `TributeDied` hazard causes work unchanged.
- Why: in the endgame, resting (+10 a round) let full-hp tributes wait forever. Two full-hp tributes who only rest are both dead about 8 rounds after the last closure.
- Arenas with an empty `closureOrder` never reach it.
