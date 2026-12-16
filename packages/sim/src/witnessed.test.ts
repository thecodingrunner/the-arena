// t1 moves river → forest before t4 attacks t2 in river in the same round. witnessed(t1) doesn't include the attack, and witnessed(t2) includes it exactly once.
// Arrivals aren't witnessed: t2 moves into t1's zone. t1 doesn't see that TributeChangedZone, because its location is t2's origin.
// Dead observers see nothing more: after t1's TributeDied, later public events in t1's old zone aren't included.
// t1 hides, then sees an attack in its zone, and the attack appears exactly once.

import { beforeEach, describe, expect, test } from "vitest";
import { createMatch } from "./createMatch";
import { ev, makeConfig, placeAll } from "./testFixtures";
import { witnessed } from "./witnessed";
import type {
  AllianceBetrayed,
  AllianceFormed,
  AllianceProposalFailed,
  AllianceProposed,
  GameEvent,
  HazardStruck,
  SponsorGiftDelivered,
  TributeAmmunitionChanged,
  TributeAttacked,
  TributeChangedZone,
  TributeDied,
  TributeForaged,
  TributeHealthChanged,
  TributeHid,
  TributeHungerChanged,
  TributeRested,
  ZoneClosed,
} from "@arena/shared";

describe("witnessed", () => {
  let seq = 0;

  beforeEach(() => {
    seq = 0;
  });

  test("t1 moves river → centre before t2 attacks t3 in river in the same round. witnessed(t1) doesn't include the attack, and witnessed(t3) includes it exactly once.", () => {
    const before = createMatch(makeConfig());

    before.tributes[0]!.position = "river";
    before.tributes[1]!.position = "river";
    before.tributes[2]!.position = "river";

    const events: GameEvent[] = [
      ev({
        type: "TributeChangedZone",
        tributeId: "t1",
        previousZoneId: "river",
        currentZoneId: "centre",
        location: "river",
      }) as TributeChangedZone,
      ev({
        type: "TributeAttacked",
        attackerId: "t2",
        victimId: "t3",
        location: "river",
        outcome: "hit",
        weaponDefinitionId: "crowbar",
      }) as TributeAttacked,
    ];

    const witnessedT1 = witnessed(before, events, "t1");
    const witnessedT3 = witnessed(before, events, "t3");

    expect(witnessedT1).not.toContainEqual(
      expect.objectContaining({
        type: "TributeAttacked",
        attackerId: "t2",
        victimId: "t3",
      }),
    );
    expect(witnessedT3).toContainEqual(
      expect.objectContaining({
        type: "TributeAttacked",
        attackerId: "t2",
        victimId: "t3",
      }),
    );

    expect(witnessedT3.map((e) => e.type)).toEqual([
      "TributeChangedZone",
      "TributeAttacked",
    ]);
  });

  test("Arrivals aren't witnessed: t2 moves into t1's zone. t1 doesn't see that TributeChangedZone, because its location is t2's origin.", () => {
    const before = createMatch(makeConfig());
    before.tributes[0]!.position = "centre";

    const events: GameEvent[] = [
      ev({
        type: "TributeChangedZone",
        tributeId: "t2",
        previousZoneId: "river",
        currentZoneId: "centre",
        location: "river",
      }) as TributeChangedZone,
      ev({
        type: "TributeRested",
        tributeId: "t3",
        location: "centre",
      }) as TributeRested,
    ];

    const witnessedT1 = witnessed(before, events, "t1");

    expect(witnessedT1).not.toContainEqual(
      expect.objectContaining({ type: "TributeChangedZone", tributeId: "t2" }),
    );

    expect(witnessedT1).toContainEqual(
      expect.objectContaining({ type: "TributeRested", tributeId: "t3" }),
    );
  });

  test("Dead observers see nothing more: after t1's TributeDied, later public events in t1's old zone aren't included.", () => {
    const before = createMatch(makeConfig());

    before.tributes[0]!.position = "centre";
    before.tributes[1]!.position = "centre";
    before.tributes[2]!.position = "centre";

    const events: GameEvent[] = [
      ev({
        type: "TributeForaged",
        tributeId: "t2",
        location: "centre",
        success: true,
      }) as TributeForaged,
      ev({
        type: "TributeDied",
        victimId: "t1",
        location: "centre",
        cause: { kind: "hunger" },
      }) as TributeDied,
      ev({
        type: "TributeAttacked",
        attackerId: "t3",
        victimId: "t2",
        location: "centre",
        outcome: "hit",
        weaponDefinitionId: "bow",
      }) as TributeAttacked,
    ];

    const witnessedT1 = witnessed(before, events, "t1");

    expect(witnessedT1).toContainEqual(
      expect.objectContaining({ type: "TributeForaged", tributeId: "t2" }),
    );

    expect(witnessedT1).toContainEqual(
      expect.objectContaining({ type: "TributeDied", victimId: "t1" }),
    );

    expect(witnessedT1).not.toContainEqual(
      expect.objectContaining({
        type: "TributeAttacked",
        attackerId: "t3",
        victimId: "t2",
      }),
    );
  });

  test("t1 hides, then sees an attack in its zone, and the attack appears exactly once.", () => {
    const before = createMatch(makeConfig());

    before.tributes[0]!.position = "centre";
    before.tributes[1]!.position = "centre";
    before.tributes[2]!.position = "centre";

    const events: GameEvent[] = [
      ev({
        type: "TributeHid",
        tributeId: "t1",
        location: "centre",
      }) as TributeHid,
      ev({
        type: "TributeAttacked",
        attackerId: "t2",
        victimId: "t3",
        location: "centre",
        outcome: "hit",
        weaponDefinitionId: "bow",
      }) as TributeAttacked,
      ev({
        type: "TributeRested",
        tributeId: "t3",
        location: "centre",
      }) as TributeRested,
    ];

    const witnessedT1 = witnessed(before, events, "t1");

    expect(witnessedT1.map((e) => e.type)).toEqual([
      "TributeHid",
      "TributeAttacked",
      "TributeRested",
    ]);

    expect(
      witnessedT1.filter((e) => e.type === "TributeAttacked"),
    ).toHaveLength(1);

    expect(witnessedT1).toContainEqual(
      expect.objectContaining({
        type: "TributeAttacked",
        attackerId: "t2",
        victimId: "t3",
      }),
    );
  });

  test("throws if the tribute does not exist in state.tributes", () => {
    const state = createMatch(makeConfig());
    expect(() => witnessed(state, [], "t5")).toThrow(
      "tribute t5 is not in state.tributes",
    );
  });

  test("witnessed does not modify state", () => {
    const before = createMatch(makeConfig());
    before.tributes[0]!.position = "river";

    const snapshot = structuredClone(before);
    const events: GameEvent[] = [
      ev({
        type: "TributeChangedZone",
        tributeId: "t1",
        previousZoneId: "river",
        currentZoneId: "centre",
        location: "river",
      }) as TributeChangedZone,
      ev({
        type: "TributeAttacked",
        attackerId: "t2",
        victimId: "t3",
        location: "centre",
        outcome: "hit",
        weaponDefinitionId: "bow",
      }) as TributeAttacked,
      ev({
        type: "TributeRested",
        tributeId: "t3",
        location: "centre",
      }) as TributeRested,
    ];

    const witnessedT1 = witnessed(before, events, "t1");

    expect(snapshot).toEqual(before);
  });

  test("a tribute can witness its own move", () => {
    const before = createMatch(makeConfig());

    before.tributes[0]!.position = "river";

    const events: GameEvent[] = [
      ev({
        type: "TributeChangedZone",
        tributeId: "t1",
        previousZoneId: "river",
        currentZoneId: "centre",
        location: "river",
      }) as TributeChangedZone,
    ];

    const witnessedT1 = witnessed(before, events, "t1");

    expect(witnessedT1).toContainEqual(
      expect.objectContaining({ type: "TributeChangedZone", tributeId: "t1" }),
    );
  });

  // classification

  test("another tribute's private event in your zone (e.g. t2's TributeHungerChanged) -> excluded", () => {
    const before = createMatch(makeConfig());

    before.tributes[0]!.position = "river";
    before.tributes[1]!.position = "river";
    before.tributes[2]!.position = "river";

    const events: GameEvent[] = [
      ev({
        type: "TributeHungerChanged",
        tributeId: "t2",
        hunger: 50,
        delta: 10,
        location: "river",
      }) as TributeHungerChanged,
      ev({
        type: "TributeForaged",
        tributeId: "t3",
        success: true,
        location: "river",
      }) as TributeForaged,
    ];

    const witnessedT1 = witnessed(before, events, "t1");

    expect(witnessedT1).not.toContainEqual(
      expect.objectContaining({
        type: "TributeHungerChanged",
        tributeId: "t2",
      }),
    );
    expect(witnessedT1).toContainEqual(
      expect.objectContaining({ type: "TributeForaged", tributeId: "t3" }),
    );
  });

  test.each([
    ev({
      type: "TributeHungerChanged",
      tributeId: "t2",
      delta: 5,
      hunger: 50,
      location: "centre",
    }) as TributeHungerChanged,
    ev({
      type: "TributeHealthChanged",
      tributeId: "t2",
      delta: 5,
      cause: { kind: "rest" },
      hp: 50,
      location: "centre",
    }) as TributeHealthChanged,
    ev({
      type: "TributeAmmunitionChanged",
      tributeId: "t2",
      delta: 5,
      ammunition: 50,
      location: "centre",
      itemId: "bow-1",
    }) as TributeAmmunitionChanged,
    ev({
      type: "SponsorGiftDelivered",
      to: "t2",
      itemDefinitionId: "ration_pack",
      giftId: "g1",
      appliedInRound: 1,
      location: "centre",
      senderId: null,
    }) as SponsorGiftDelivered,
  ])("another tribute's $type is not witnessed", (event) => {
    const before = createMatch(makeConfig());

    before.tributes[0]!.position = "centre";
    before.tributes[1]!.position = "centre";
    before.tributes[2]!.position = "centre";

    const events: GameEvent[] = [
      event,
      ev({
        type: "TributeForaged",
        tributeId: "t3",
        success: true,
        location: "centre",
      }) as TributeForaged,
    ];

    const witnessedT1 = witnessed(before, events, "t1");

    expect(witnessedT1).not.toContainEqual(event);
    expect(witnessedT1).toContainEqual(
      expect.objectContaining({ type: "TributeForaged", tributeId: "t3" }),
    );
  });

  test.each([
    ev({
      type: "TributeHungerChanged",
      tributeId: "t1",
      delta: 5,
      hunger: 50,
      location: "centre",
    }) as TributeHungerChanged,
    ev({
      type: "TributeHealthChanged",
      tributeId: "t1",
      delta: 5,
      cause: { kind: "rest" },
      hp: 50,
      location: "centre",
    }) as TributeHealthChanged,
    ev({
      type: "TributeAmmunitionChanged",
      tributeId: "t1",
      delta: 5,
      ammunition: 50,
      location: "centre",
      itemId: "bow-1",
    }) as TributeAmmunitionChanged,
    ev({
      type: "SponsorGiftDelivered",
      to: "t1",
      itemDefinitionId: "ration_pack",
      giftId: "g1",
      appliedInRound: 1,
      location: "centre",
      senderId: null,
    }) as SponsorGiftDelivered,
  ])("a tribute's own $type is witnessed", (event) => {
    const before = createMatch(makeConfig());

    before.tributes[0]!.position = "centre";
    before.tributes[1]!.position = "centre";
    before.tributes[2]!.position = "centre";

    const events: GameEvent[] = [
      event,
      ev({
        type: "TributeForaged",
        tributeId: "t3",
        success: true,
        location: "centre",
      }) as TributeForaged,
    ];

    const witnessedT1 = witnessed(before, events, "t1");

    expect(witnessedT1).toContainEqual(event);
    expect(witnessedT1).toContainEqual(
      expect.objectContaining({ type: "TributeForaged", tributeId: "t3" }),
    );
  });

  test("another tribute's hid in the same zone is excluded", () => {
    const before = createMatch(makeConfig());

    before.tributes[0]!.position = "river";
    before.tributes[1]!.position = "river";
    before.tributes[2]!.position = "river";

    const events: GameEvent[] = [
      ev({
        type: "TributeHid",
        tributeId: "t2",
        location: "river",
      }) as TributeHid,
      ev({
        type: "TributeForaged",
        tributeId: "t3",
        success: true,
        location: "river",
      }) as TributeForaged,
    ];

    const witnessedT1 = witnessed(before, events, "t1");

    expect(witnessedT1).not.toContainEqual(
      expect.objectContaining({ type: "TributeHid", tributeId: "t2" }),
    );
    expect(witnessedT1).toContainEqual(
      expect.objectContaining({ type: "TributeForaged", tributeId: "t3" }),
    );
  });

  test("zone wide events are included, events outside the zone are excluded", () => {
    const before = createMatch(makeConfig());

    before.tributes[0]!.position = "river";
    before.tributes[1]!.position = "river";
    before.tributes[2]!.position = "river";

    const events: GameEvent[] = [
      ev({
        type: "ZoneClosed",
        zoneId: "river",
        location: "river",
      }) as ZoneClosed,
      ev({
        type: "ZoneClosed",
        zoneId: "centre",
        location: "centre",
      }) as ZoneClosed,
    ];

    const witnessedT1 = witnessed(before, events, "t1");

    expect(witnessedT1).toContainEqual(
      expect.objectContaining({ type: "ZoneClosed", zoneId: "river" }),
    );

    expect(witnessedT1).not.toContainEqual(
      expect.objectContaining({ type: "ZoneClosed", zoneId: "centre" }),
    );
  });

  test("when a tribute is hit by a melee attack, the attack is included with the attackerId", () => {
    const before = createMatch(makeConfig());

    before.tributes[0]!.position = "river";
    before.tributes[1]!.position = "river";
    before.tributes[2]!.position = "river";

    const events: GameEvent[] = [
      ev({
        type: "TributeAttacked",
        attackerId: "t2",
        victimId: "t1",
        outcome: "hit",
        location: "river",
        weaponDefinitionId: "crowbar",
      }) as TributeAttacked,
      ev({
        type: "TributeForaged",
        tributeId: "t3",
        success: true,
        location: "river",
      }) as TributeForaged,
    ];

    const witnessedT1 = witnessed(before, events, "t1");

    expect(witnessedT1).toContainEqual(
      expect.objectContaining({
        type: "TributeAttacked",
        victimId: "t1",
        attackerId: "t2",
      }),
    );
    expect(witnessedT1).toContainEqual(
      expect.objectContaining({ type: "TributeForaged", tributeId: "t3" }),
    );
  });

  test("when a tribute is hit by a ranged attack, the attack is included without the attackerId", () => {
    const before = createMatch(makeConfig());

    before.tributes[0]!.position = "river";
    before.tributes[1]!.position = "river";
    before.tributes[2]!.position = "river";

    const events: GameEvent[] = [
      ev({
        type: "TributeAttacked",
        victimId: "t1",
        attackerId: "t2",
        outcome: "hit",
        location: "river",
        weaponDefinitionId: "bow",
      }) as TributeAttacked,
      ev({
        type: "TributeForaged",
        tributeId: "t3",
        success: true,
        location: "river",
      }) as TributeForaged,
    ];

    const witnessedT1 = witnessed(before, events, "t1");

    expect(witnessedT1).toContainEqual(
      expect.objectContaining({
        type: "TributeAttacked",
        victimId: "t1",
        attackerId: null,
      }),
    );
    expect(witnessedT1).not.toContainEqual(
      expect.objectContaining({ type: "TributeAttacked", attackerId: "t2" }),
    );
    expect(witnessedT1).toContainEqual(
      expect.objectContaining({ type: "TributeForaged", tributeId: "t3" }),
    );
  });

  test("throw when the weapon in an attack is undefined", () => {
    const before = createMatch(makeConfig());

    before.tributes[0]!.position = "river";
    before.tributes[1]!.position = "river";
    before.tributes[2]!.position = "river";

    const events: GameEvent[] = [
      ev({
        type: "TributeAttacked",
        victimId: "t1",
        attackerId: "t2",
        outcome: "hit",
        location: "river",
        weaponDefinitionId: "throw",
      }) as TributeAttacked,
      ev({
        type: "TributeForaged",
        tributeId: "t3",
        success: true,
        location: "river",
      }) as TributeForaged,
    ];

    expect(() => witnessed(before, events, "t1")).toThrow(
      "unknown weaponDefinitionId throw",
    );
  });

  test("an attack that's outcome is 'notFound' is not included", () => {
    const before = createMatch(makeConfig());

    before.tributes[0]!.position = "river";
    before.tributes[1]!.position = "river";
    before.tributes[2]!.position = "river";

    const events: GameEvent[] = [
      ev({
        type: "TributeAttacked",
        victimId: "t1",
        attackerId: "t2",
        outcome: "notFound",
        location: "river",
        weaponDefinitionId: "throw",
      }) as TributeAttacked,
      ev({
        type: "TributeForaged",
        tributeId: "t3",
        success: true,
        location: "river",
      }) as TributeForaged,
    ];

    const witnessedT1 = witnessed(before, events, "t1");
    const witnessedT2 = witnessed(before, events, "t2");

    expect(witnessedT1).not.toContainEqual(
      expect.objectContaining({
        type: "TributeAttacked",
        victimId: "t1",
        attackerId: "t2",
      }),
    );
    expect(witnessedT1).toContainEqual(
      expect.objectContaining({ type: "TributeForaged", tributeId: "t3" }),
    );
    expect(witnessedT2).toContainEqual(
      expect.objectContaining({
        type: "TributeAttacked",
        attackerId: "t2",
        victimId: "t1",
      }),
    );
  });

  test("an attack that's outcome is 'targetGone' is not included", () => {
    const before = createMatch(makeConfig());

    before.tributes[0]!.position = "river";
    before.tributes[1]!.position = "river";
    before.tributes[2]!.position = "river";

    const events: GameEvent[] = [
      ev({
        type: "TributeAttacked",
        victimId: "t1",
        attackerId: "t2",
        outcome: "targetGone",
        location: "river",
        weaponDefinitionId: "throw",
      }) as TributeAttacked,
      ev({
        type: "TributeForaged",
        tributeId: "t3",
        success: true,
        location: "river",
      }) as TributeForaged,
    ];

    const witnessedT1 = witnessed(before, events, "t1");
    const witnessedT2 = witnessed(before, events, "t2");

    expect(witnessedT1).not.toContainEqual(
      expect.objectContaining({
        type: "TributeAttacked",
        victimId: "t1",
        attackerId: "t2",
      }),
    );
    expect(witnessedT1).toContainEqual(
      expect.objectContaining({ type: "TributeForaged", tributeId: "t3" }),
    );
    expect(witnessedT2).toContainEqual(
      expect.objectContaining({
        type: "TributeAttacked",
        attackerId: "t2",
        victimId: "t1",
      }),
    );
  });

  // Alliances

  test("AllianceBetrayed and AllianceFormed events are public and will show up in memory for all tributes in that zone", () => {
    const before = createMatch(makeConfig());

    const events: GameEvent[] = [
      ev({
        type: "AllianceBetrayed",
        betrayerId: "t1",
        victimId: "t2",
        allianceId: "a1",
        outcome: "success",
        location: "centre",
      }) as AllianceBetrayed,
      ev({
        type: "AllianceFormed",
        allianceId: "a1",
        memberIds: ["t1", "t2"],
        location: "centre",
      }) as AllianceFormed,
    ];

    placeAll(before, "centre");

    const witnessedT1 = witnessed(before, events, "t1");
    const witnessedT2 = witnessed(before, events, "t2");
    const witnessedT3 = witnessed(before, events, "t3");

    expect(witnessedT1).toContainEqual(
      expect.objectContaining({
        type: "AllianceBetrayed",
        betrayerId: "t1",
        victimId: "t2",
        allianceId: "a1",
        outcome: "success",
        location: "centre",
      }),
    );
    expect(witnessedT2).toContainEqual(
      expect.objectContaining({
        type: "AllianceBetrayed",
        betrayerId: "t1",
        victimId: "t2",
        allianceId: "a1",
        outcome: "success",
        location: "centre",
      }),
    );
    expect(witnessedT3).toContainEqual(
      expect.objectContaining({
        type: "AllianceBetrayed",
        betrayerId: "t1",
        victimId: "t2",
        allianceId: "a1",
        outcome: "success",
        location: "centre",
      }),
    );

    expect(witnessedT1).toContainEqual(
      expect.objectContaining({
        type: "AllianceFormed",
        allianceId: "a1",
        memberIds: ["t1", "t2"],
        location: "centre",
      }),
    );
    expect(witnessedT2).toContainEqual(
      expect.objectContaining({
        type: "AllianceFormed",
        allianceId: "a1",
        memberIds: ["t1", "t2"],
        location: "centre",
      }),
    );
    expect(witnessedT3).toContainEqual(
      expect.objectContaining({
        type: "AllianceFormed",
        allianceId: "a1",
        memberIds: ["t1", "t2"],
        location: "centre",
      }),
    );
  });

  test("the proposer and the target both see AllianceProposed and AllianceProposalFailed, and a bystander in the same zone doesn't", () => {
    const before = createMatch(makeConfig());

    const events: GameEvent[] = [
      ev({
        type: "AllianceProposed",
        proposerId: "t1",
        targetId: "t2",
        proposalId: "p1",
        location: "centre",
      }) as AllianceProposed,
      ev({
        type: "AllianceProposalFailed",
        proposerId: "t1",
        targetId: "t2",
        proposalId: "p1",
        reason: "ignored",
        location: "centre",
      }) as AllianceProposalFailed,
    ];

    placeAll(before, "centre");

    const witnessedT1 = witnessed(before, events, "t1");
    const witnessedT2 = witnessed(before, events, "t2");
    const witnessedT3 = witnessed(before, events, "t3");

    expect(witnessedT1).toContainEqual(
      expect.objectContaining({
        type: "AllianceProposed",
        proposerId: "t1",
        targetId: "t2",
        proposalId: "p1",
        location: "centre",
      }),
    );
    expect(witnessedT1).toContainEqual(
      expect.objectContaining({
        type: "AllianceProposalFailed",
        proposerId: "t1",
        targetId: "t2",
        proposalId: "p1",
        reason: "ignored",
        location: "centre",
      }),
    );
    expect(witnessedT2).toContainEqual(
      expect.objectContaining({
        type: "AllianceProposed",
        proposerId: "t1",
        targetId: "t2",
        proposalId: "p1",
        location: "centre",
      }),
    );
    expect(witnessedT2).toContainEqual(
      expect.objectContaining({
        type: "AllianceProposalFailed",
        proposerId: "t1",
        targetId: "t2",
        proposalId: "p1",
        reason: "ignored",
        location: "centre",
      }),
    );
    expect(witnessedT3).not.toContainEqual(
      expect.objectContaining({
        type: "AllianceProposed",
        proposerId: "t1",
        targetId: "t2",
        proposalId: "p1",
        location: "centre",
      }),
    );
    expect(witnessedT3).not.toContainEqual(
      expect.objectContaining({
        type: "AllianceProposalFailed",
        proposerId: "t1",
        targetId: "t2",
        proposalId: "p1",
        reason: "ignored",
        location: "centre",
      }),
    );
  });

  test("an AllianceBetrayed doesn't register for the victim if it was noy successful ('targetGone' etc.)", () => {
    const before = createMatch(makeConfig());

    const events: GameEvent[] = [
      ev({
        type: "AllianceBetrayed",
        betrayerId: "t1",
        victimId: "t2",
        allianceId: "a1",
        location: "centre",
        outcome: "targetGone",
      }) as AllianceBetrayed,
    ];

    placeAll(before, "centre");
    before.tributes[1]!.position = "forest";

    const witnessedT1 = witnessed(before, events, "t1");
    const witnessedT2 = witnessed(before, events, "t2");

    expect(witnessedT1).toContainEqual(
      expect.objectContaining({
        type: "AllianceBetrayed",
        betrayerId: "t1",
        victimId: "t2",
        allianceId: "a1",
        location: "centre",
        outcome: "targetGone",
      }),
    );

    expect(witnessedT2).not.toContainEqual(
      expect.objectContaining({
        type: "AllianceBetrayed",
        betrayerId: "t1",
        victimId: "t2",
        allianceId: "a1",
        location: "centre",
        outcome: "targetGone",
      }),
    );
  });

  test("a tribute in a different does not see AllianceBetrayed or AllianceFormed", () => {
    const before = createMatch(makeConfig());

    const events: GameEvent[] = [
      ev({
        type: "AllianceBetrayed",
        betrayerId: "t1",
        victimId: "t2",
        allianceId: "a1",
        outcome: "success",
        location: "centre",
      }) as AllianceBetrayed,
      ev({
        type: "AllianceFormed",
        allianceId: "a1",
        memberIds: ["t1", "t2"],
        location: "centre",
      }) as AllianceFormed,
    ];

    placeAll(before, "centre");

    before.tributes[2]!.position = "forest";

    const witnessedT1 = witnessed(before, events, "t1");
    const witnessedT2 = witnessed(before, events, "t2");
    const witnessedT3 = witnessed(before, events, "t3");

    expect(witnessedT1).toContainEqual(
      expect.objectContaining({
        type: "AllianceBetrayed",
        betrayerId: "t1",
        victimId: "t2",
        allianceId: "a1",
        outcome: "success",
        location: "centre",
      }),
    );
    expect(witnessedT2).toContainEqual(
      expect.objectContaining({
        type: "AllianceBetrayed",
        betrayerId: "t1",
        victimId: "t2",
        allianceId: "a1",
        outcome: "success",
        location: "centre",
      }),
    );
    expect(witnessedT3).not.toContainEqual(
      expect.objectContaining({
        type: "AllianceBetrayed",
        betrayerId: "t1",
        victimId: "t2",
        allianceId: "a1",
        outcome: "success",
        location: "centre",
      }),
    );

    expect(witnessedT1).toContainEqual(
      expect.objectContaining({
        type: "AllianceFormed",
        allianceId: "a1",
        memberIds: ["t1", "t2"],
        location: "centre",
      }),
    );
    expect(witnessedT2).toContainEqual(
      expect.objectContaining({
        type: "AllianceFormed",
        allianceId: "a1",
        memberIds: ["t1", "t2"],
        location: "centre",
      }),
    );
    expect(witnessedT3).not.toContainEqual(
      expect.objectContaining({
        type: "AllianceFormed",
        allianceId: "a1",
        memberIds: ["t1", "t2"],
        location: "centre",
      }),
    );
  });

  // Arena events (step 11)

  test("a map-wide HazardStruck (location 'arena') is seen by every living tribute, in any zone", () => {
    const before = createMatch(makeConfig({ arenaId: "placeholder-events" }));
    before.tributes[0]!.position = "forest";
    before.tributes[1]!.position = "river";

    const events: GameEvent[] = [
      ev({
        type: "HazardStruck",
        hazardId: "placeholder-heat",
        scope: "map",
        zoneId: null,
        damage: 6,
        location: "arena",
      }) as HazardStruck,
    ];

    for (const id of ["t1", "t2"]) {
      expect(witnessed(before, events, id)).toContainEqual(
        expect.objectContaining({
          type: "HazardStruck",
          hazardId: "placeholder-heat",
        }),
      );
    }
  });

  test("a dead tribute doesn't see a later map-wide hazard", () => {
    const before = createMatch(makeConfig({ arenaId: "placeholder-events" }));
    before.tributes[0]!.alive = false;
    before.tributes[0]!.hp = 0;

    const events: GameEvent[] = [
      ev({
        type: "HazardStruck",
        hazardId: "placeholder-heat",
        scope: "map",
        zoneId: null,
        damage: 6,
        location: "arena",
      }) as HazardStruck,
    ];

    expect(witnessed(before, events, "t1")).toEqual([]);
  });

  test("a zone HazardStruck is seen only by tributes in that zone", () => {
    const before = createMatch(makeConfig({ arenaId: "placeholder-events" }));
    before.tributes[0]!.position = "ridge";
    before.tributes[1]!.position = "centre";

    const events: GameEvent[] = [
      ev({
        type: "HazardStruck",
        hazardId: "placeholder-rockfall",
        scope: "zone",
        zoneId: "ridge",
        damage: 20,
        location: "ridge",
      }) as HazardStruck,
    ];

    expect(witnessed(before, events, "t1")).toHaveLength(1);
    expect(witnessed(before, events, "t2")).toEqual([]);
  });

  test("a forced move updates your position: you then see events in the zone you were pushed to", () => {
    const before = createMatch(makeConfig({ arenaId: "placeholder-events" }));
    before.tributes[0]!.position = "ridge";
    before.tributes[2]!.position = "forest";

    const events: GameEvent[] = [
      ev(
        {
          type: "TributeChangedZone",
          tributeId: "t1",
          previousZoneId: "ridge",
          currentZoneId: "forest",
          forced: true,
          location: "ridge",
        },
        0,
      ) as TributeChangedZone,
      ev(
        { type: "TributeRested", tributeId: "t3", location: "forest" },
        1,
        2,
      ) as TributeRested,
    ];

    expect(witnessed(before, events, "t1")).toContainEqual(
      expect.objectContaining({ type: "TributeRested", tributeId: "t3" }),
    );
  });
});
