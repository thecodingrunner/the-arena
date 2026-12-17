import type { Facts, TributeId, WitnessedEvent } from "@arena/shared";

export function buildFacts(
  witnessedEvents: WitnessedEvent[],
  observerId: TributeId,
): Record<TributeId, Facts> {
  const facts: Record<TributeId, Facts> = {};

  function entry(id: TributeId | null, e: WitnessedEvent): Facts | undefined {
    if (id === null || id === observerId) return undefined;
    const f = (facts[id] ??= {
      lastSeen: { position: e.location, round: e.round },
    });
    delete f.heading;
    f.lastSeen = { position: e.location, round: e.round };
    return f;
  }

  function addUnique<T>(list: T[] | undefined, item: T): T[] {
    const current = list ?? [];
    return current.includes(item) ? current : current.concat(item);
  }

  for (const e of witnessedEvents) {
    switch (e.type) {
      case "TributeAttacked": {
        if (e.attackerId === observerId) {
          const victim = entry(e.victimId, e);
          if (victim) {
            victim.youAttacked = (victim.youAttacked ?? 0) + 1;
            victim.youLastAttacked = e.round;
          }
        }
        if (e.victimId === observerId) {
          const attacker = entry(e.attackerId, e);
          if (attacker) {
            attacker.attackedYou = (attacker.attackedYou ?? 0) + 1;
            attacker.lastAttackedYou = e.round;
          }
        }
        const attacker = entry(e.attackerId, e);
        if (attacker) {
          if (e.victimId !== observerId) {
            attacker.attacked = addUnique(attacker.attacked, e.victimId);
          }

          if (e.weaponDefinitionId !== null) {
            attacker.weaponsSeen = addUnique(
              attacker.weaponsSeen,
              e.weaponDefinitionId,
            );
          }
        }
        break;
      }
      case "TributeDied": {
        const victim = entry(e.victimId, e);
        if (victim) {
          victim.diedRound = e.round;
        }
        if (e.cause.kind === "attack") {
          const killer = entry(e.cause.killerId, e);
          if (killer) {
            killer.killed = (killer.killed ?? []).concat(e.victimId);
          }
        }
        break;
      }
      case "SponsorGiftDelivered":
      case "SponsorGiftUndelivered": {
        entry(e.to, e);
        break;
      }
      case "AllianceBetrayed": {
        if (e.betrayerId === observerId) {
          const victim = entry(e.victimId, e);
          if (victim) {
            victim.youBetrayed = e.round;
          }
        } else {
          const betrayer = entry(e.betrayerId, e);
          const victim = entry(e.victimId, e);

          if (betrayer) {
            if (e.victimId === observerId) {
              betrayer.betrayedYou = e.round;
            } else {
              betrayer.betrayed = addUnique(betrayer.betrayed, e.victimId);
            }
            betrayer.lastSeen = { position: e.location, round: e.round };
          }

          if (victim) {
            victim.lastSeen = { position: e.location, round: e.round };
          }
        }
        break;
      }
      case "TributeHid":
      case "TributeRested":
      case "TributeHealthChanged":
      case "TributeAmmunitionChanged":
      case "TributeHungerChanged":
      case "TributeForaged":
      case "TributeGainedItem": {
        // only reach buildFacts when observers own, entry(observedId) returns undefined
        entry(e.tributeId, e);
        break;
      }
      case "TributeChangedZone": {
        const tribute = entry(e.tributeId, e);
        if (tribute) {
          tribute.heading = e.currentZoneId;
        }
        break;
      }
      case "AllianceFormed": {
        const [a, b] = e.memberIds;
        const first = entry(a, e);
        if (first) first.alliedWith = addUnique(first.alliedWith, b);
        const second = entry(b, e);
        if (second) second.alliedWith = addUnique(second.alliedWith, a);
        break;
      }
      case "AllianceDissolved": // alliedWith is history: who they were allied with stays true
      case "AllianceProposed":
      case "AllianceProposalFailed":
      case "ZoneWaterChanged":
      case "ZoneFoodChanged":
      case "MatchEnded":
      case "ZoneClosed":
      case "HazardStruck":
        break;
      default: {
        const unhandled: never = e; // compile error if a case is missing
        return unhandled;
      }
    }
  }

  return facts;
}
