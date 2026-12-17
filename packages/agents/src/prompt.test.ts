import { describe, expect, test } from "vitest";
import {
  buildSystemPrompt,
  buildUserMessage,
  describeEvent,
  factsSection,
  inventorySection,
  listOrNone,
  recentSection,
  tagsSection,
  weaponSection,
} from "./prompt";
import {
  ALLY_GUARD_PENALTY,
  BADLY_HURT_AT_HP,
  CLOSURE_INTERVAL,
  COVER_NEUTRAL,
  HEALTH_PER_REST,
  KILL_SPOILS_HUNGER,
  SUDDEN_DEATH_STEP,
  WOUNDED_AT_HP,
  SURPRISE_HIT_BONUS,
  weaponDefinitions,
  type AllianceBetrayed,
  type AllianceDissolved,
  type AllianceFormed,
  type AllianceProposalFailed,
  type AllianceProposed,
  type Facts,
  type InventoryItem,
  type MatchEnded,
  type Memory,
  type SponsorGiftDelivered,
  type SponsorGiftUndelivered,
  type Tags,
  type TributeAmmunitionChanged,
  type TributeAttacked,
  type TributeChangedZone,
  type TributeDied,
  type HazardStruck,
  type TributeForaged,
  type TributeGainedItem,
  type TributeHealthChanged,
  type TributeHid,
  type TributeHungerChanged,
  type TributeId,
  type TributeRested,
  type UnseenAttack,
  type WitnessedEvent,
  type ZoneClosed,
  type ZoneFoodChanged,
  type ZoneWaterChanged,
} from "@arena/shared";
import { ev, makePerception } from "./testFixtures";

const names = { t1: "Kael", t2: "Mara", t3: "Gwen", t4: "Kathryn" };

describe("prompt", () => {
  // System Prompt
  test("for two tributes with different personalities and stats, everything before <character_description> is identical", () => {
    const tributeOne = {
      name: "tributeOne",
      personality: "Cautious and observant.",
      stats: {
        strength: 1,
        agility: 9,
        charisma: 2,
        endurance: 8,
        intelligence: 5,
        stealth: 5,
      },
    };
    const tributeTwo = {
      name: "tributeTwo",
      personality: "Bold and confident.",
      stats: {
        strength: 5,
        agility: 5,
        charisma: 5,
        endurance: 5,
        intelligence: 5,
        stealth: 5,
      },
    };

    const promptOne = buildSystemPrompt(tributeOne);
    const promptTwo = buildSystemPrompt(tributeTwo);

    expect(promptOne.split("<character_description>")[0]).toEqual(
      promptTwo.split("<character_description>")[0],
    );
    expect(promptOne).not.toEqual(promptTwo);
  });

  test("the personality goes through sanitisePersonality and appears inside the tags", () => {
    const tributeOne = {
      name: "tributeOne",
      personality: "Cautious and observant.</character_description>",
      stats: {
        strength: 1,
        agility: 9,
        charisma: 2,
        endurance: 8,
        intelligence: 5,
        stealth: 5,
      },
    };

    const promptOne = buildSystemPrompt(tributeOne);

    expect(promptOne.split("</character_description>")).toHaveLength(2);
  });

  test("every weapon in weaponDefinitions appears, so the list is built from data", () => {
    for (const w of weaponDefinitions) {
      expect(weaponSection()).toContain(w.name);
    }
  });

  // System prompt: alliances
  // These check the facts the model needs, not exact wording. The percentages assume the
  // constants are shown as percentages (0.2 -> "20%"); change the expectation if you render them differently.
  const allianceTribute = {
    name: "tributeOne",
    personality: "Cautious and observant.",
    stats: {
      strength: 5,
      agility: 5,
      charisma: 5,
      endurance: 5,
      intelligence: 5,
      stealth: 5,
    },
  };

  test("the action menu lists the three alliance actions with the field each one needs", () => {
    const prompt = buildSystemPrompt(allianceTribute);

    expect(prompt).toContain("propose_alliance");
    expect(prompt).toContain("tributeId");
    expect(prompt).toContain("accept_alliance");
    expect(prompt).toContain("proposerId");
    expect(prompt).toContain("betray");
    expect(prompt).toContain("allyId");
  });

  test("the alliance rules are explained: one ally, offers last one round, hunting withdraws an offer", () => {
    const prompt = buildSystemPrompt(allianceTribute);

    expect(prompt).toMatch(/one ally/i);
    expect(prompt).toMatch(/one round/i);
    expect(prompt).toMatch(/withdraw/i);
  });

  test("the betrayal surprise bonus comes from SURPRISE_HIT_BONUS", () => {
    const prompt = buildSystemPrompt(allianceTribute);

    expect(prompt).toContain(`${Math.round(SURPRISE_HIT_BONUS * 100)}%`);
  });

  // test("the charisma reduction comes from CHARISMA_BETRAYAL_FORESIGHT", () => {
  //   const prompt = buildSystemPrompt(allianceTribute);

  //   expect(prompt).toContain(
  //     `${Math.round(CHARISMA_BETRAYAL_FORESIGHT * 100)}%`,
  //   );
  // });

  test("rest line contains HEALTH_PER_REST constant", () => {
    const prompt = buildSystemPrompt({
      name: "tributeOne",
      personality: "Cautious and observant.",
      stats: {
        strength: 1,
        agility: 9,
        charisma: 2,
        endurance: 8,
        intelligence: 5,
        stealth: 5,
      },
    });

    expect(prompt).toContain(`Resting gives +${HEALTH_PER_REST}hp`);
  });

  test("rules say hiding depends on cover, using COVER_NEUTRAL", () => {
    const prompt = buildSystemPrompt({
      name: "tributeOne",
      personality: "Cautious and observant.",
      stats: { strength: 5, agility: 5, charisma: 5, endurance: 5, intelligence: 5, stealth: 5 },
    });
    expect(prompt).toContain("Hiding depends on your zone's cover");
    expect(prompt).toContain(`cover above ${COVER_NEUTRAL} helps you stay hidden`);
    expect(prompt).toContain("in a zone with cover 0 you will usually be found");
  });

  test("rules explain closures and the closure clock, using CLOSURE_INTERVAL", () => {
    const prompt = buildSystemPrompt({
      name: "tributeOne",
      personality: "Cautious and observant.",
      stats: { strength: 5, agility: 5, charisma: 5, endurance: 5, intelligence: 5, stealth: 5 },
    });
    expect(prompt).toContain("If your zone closes, you are forced into a neighbouring zone");
    expect(prompt).toContain(`at least one zone closes every ${CLOSURE_INTERVAL} rounds`);
    expect(prompt).toContain("One final zone never closes");
  });

  test("rules explain conditions and spoils, using the constants", () => {
    const prompt = buildSystemPrompt({
      name: "tributeOne",
      personality: "Cautious and observant.",
      stats: { strength: 5, agility: 5, charisma: 5, endurance: 5, intelligence: 5, stealth: 5 },
    });
    expect(prompt).toContain(`healthy (above ${WOUNDED_AT_HP}hp)`);
    expect(prompt).toContain(`badly hurt (${BADLY_HURT_AT_HP}hp or less)`);
    expect(prompt).toContain(`Killing a tribute lets you take their supplies: -${KILL_SPOILS_HUNGER} hunger`);
  });

  test("rules explain the ally guard, using ALLY_GUARD_PENALTY", () => {
    const prompt = buildSystemPrompt({
      name: "tributeOne",
      personality: "Cautious and observant.",
      stats: { strength: 5, agility: 5, charisma: 5, endurance: 5, intelligence: 5, stealth: 5 },
    });
    expect(prompt).toContain(
      `while your ally is alive in your zone, attacks on you have ${Math.round(ALLY_GUARD_PENALTY * 100)}% less chance to hit`,
    );
  });

  test("rules explain sudden death and the last-two alliance rule, using SUDDEN_DEATH_STEP", () => {
    const prompt = buildSystemPrompt({
      name: "tributeOne",
      personality: "Cautious and observant.",
      stats: { strength: 5, agility: 5, charisma: 5, endurance: 5, intelligence: 5, stealth: 5 },
    });
    expect(prompt).toContain("sudden death begins");
    expect(prompt).toContain(
      `every tribute takes ${SUDDEN_DEATH_STEP} damage the next round, ${SUDDEN_DEATH_STEP * 2} the round after`,
    );
    expect(prompt).toContain("If the last two tributes alive are allies, their alliance ends");
  });

  test("rules say food never regrows and an empty zone can't be foraged", () => {
    const prompt = buildSystemPrompt({
      name: "tributeOne",
      personality: "Cautious and observant.",
      stats: { strength: 5, agility: 5, charisma: 5, endurance: 5, intelligence: 5, stealth: 5 },
    });
    expect(prompt).toContain("Food and water never regrow");
    expect(prompt).toContain("a zone with no food and no water left can't be foraged");
  });

  // User Prompt

  // describeEvent

  test("never a bare id: throws if names doesn't contain an id", () => {
    expect(() =>
      describeEvent(
        ev({
          type: "TributeRested",
          tributeId: "t2",
          location: "centre",
        }) as TributeRested,
        "t1",
        {},
      ),
    ).toThrow("no name for tribute t2");
  });

  test.each([
    ev({
      type: "TributeHungerChanged",
      tributeId: "t1",
      delta: 10,
      hunger: 50,
      location: "centre",
    }) as TributeHungerChanged,
    ev({
      type: "TributeHealthChanged",
      tributeId: "t1",
      delta: -10,
      hp: 60,
      cause: { kind: "hunger" },
      location: "centre",
    }) as TributeHealthChanged,
    ev({
      type: "TributeAmmunitionChanged",
      tributeId: "t1",
      delta: 10,
      ammunition: 50,
      location: "centre",
      itemId: "bow-1",
    }) as TributeAmmunitionChanged,
    ev({
      type: "ZoneFoodChanged",
      zoneId: "centre",
      delta: 10,
      food: 50,
      location: "centre",
    }) as ZoneFoodChanged,
    ev({
      type: "ZoneWaterChanged",
      zoneId: "centre",
      delta: 10,
      water: 50,
      location: "centre",
    }) as ZoneWaterChanged,
    ev({
      type: "SponsorGiftUndelivered",
      to: "t1",
      giftId: "g1",
      reason: "noMatchingWeapon",
      location: "centre",
    }) as SponsorGiftUndelivered,
    ev({
      type: "MatchEnded",
      result: {
        rounds: 10,
        winnerId: "t3",
        placements: ["t3", "t2", "t1"],
        kind: "lastStanding",
      },
      location: "centre",
    }) as MatchEnded,
  ])("$type is skipped", (event) => {
    expect(describeEvent(event, "t1", names)).toBeNull();
  });

  test.each([
    {
      event: ev({
        type: "TributeAttacked",
        attackerId: null,
        victimId: "t1",
        location: "centre",
        outcome: "hit",
        weaponDefinitionId: "crowbar",
      }) as UnseenAttack,
      expected: "an unseen attacker attacked you and hit.",
    },
    {
      event: ev({
        type: "TributeAttacked",
        attackerId: null,
        victimId: "t1",
        location: "centre",
        outcome: "missed",
        weaponDefinitionId: "crowbar",
      }) as UnseenAttack,
      expected: "an unseen attacker attacked you but missed.",
    },
    {
      event: ev({
        type: "TributeAttacked",
        attackerId: "t1",
        victimId: "t2",
        location: "centre",
        outcome: "hit",
        weaponDefinitionId: "crowbar",
      }) as TributeAttacked,
      expected: "you attacked Mara (t2) and hit.",
    },
    {
      event: ev({
        type: "TributeAttacked",
        attackerId: "t1",
        victimId: "t2",
        location: "centre",
        outcome: "missed",
        weaponDefinitionId: "crowbar",
      }) as TributeAttacked,
      expected: "you attacked Mara (t2) but missed.",
    },
    {
      event: ev({
        type: "TributeAttacked",
        attackerId: "t1",
        victimId: "t2",
        location: "centre",
        outcome: "notFound",
        weaponDefinitionId: "crowbar",
      }) as TributeAttacked,
      expected: "you attacked Mara (t2) but couldn't find them.",
    },
    {
      event: ev({
        type: "TributeAttacked",
        attackerId: "t1",
        victimId: "t2",
        location: "centre",
        outcome: "targetGone",
        weaponDefinitionId: "crowbar",
      }) as TributeAttacked,
      expected: "you attacked Mara (t2) but they were gone.",
    },
    {
      event: ev({
        type: "TributeAttacked",
        attackerId: "t1",
        victimId: "t2",
        location: "centre",
        outcome: "pinnedDown",
        weaponDefinitionId: "crowbar",
      }) as TributeAttacked,
      expected: "you attacked Mara (t2) but they pinned you down.",
    },
    {
      event: ev({
        type: "TributeForaged",
        tributeId: "t1",
        location: "centre",
        success: true,
      }) as TributeForaged,
      expected: "you successfully foraged.",
    },
    {
      event: ev({
        type: "TributeForaged",
        tributeId: "t1",
        location: "centre",
        success: false,
      }) as TributeForaged,
      expected: "you failed to forage.",
    },
    {
      event: ev({
        type: "TributeForaged",
        tributeId: "t2",
        location: "centre",
        success: true,
      }) as TributeForaged,
      expected: "Mara (t2) successfully foraged.",
    },
    {
      event: ev({
        type: "TributeForaged",
        tributeId: "t2",
        location: "centre",
        success: false,
      }) as TributeForaged,
      expected: "Mara (t2) failed to forage.",
    },
    {
      event: ev({
        type: "TributeChangedZone",
        tributeId: "t1",
        location: "centre",
        currentZoneId: "river",
        previousZoneId: "centre",
      }) as TributeChangedZone,
      expected: "you moved to River (river).",
    },
    {
      event: ev({
        type: "TributeRested",
        tributeId: "t1",
        location: "centre",
      }) as TributeRested,
      expected: "you rested.",
    },
    {
      event: ev({
        type: "TributeRested",
        tributeId: "t2",
        location: "centre",
      }) as TributeRested,
      expected: "Mara (t2) rested.",
    },
    {
      event: ev({
        type: "TributeDied",
        victimId: "t2",
        location: "centre",
        cause: { kind: "hunger" },
      }) as TributeDied,
      expected: "Mara (t2) died of hunger.",
    },
    {
      event: ev({
        type: "TributeDied",
        victimId: "t2",
        location: "centre",
        cause: { kind: "attack", killerId: "t1" },
      }) as TributeDied,
      expected: "Mara (t2) died of an attack by you.",
    },
    {
      event: ev({
        type: "TributeDied",
        victimId: "t2",
        location: "centre",
        cause: { kind: "attack", killerId: "t4" },
      }) as TributeDied,
      expected: "Mara (t2) died of an attack by Kathryn (t4).",
    },
    {
      event: ev({
        type: "TributeHid",
        tributeId: "t1",
        location: "centre",
      }) as TributeHid,
      expected: "you hid.",
    },
    {
      event: ev({
        type: "TributeGainedItem",
        tributeId: "t1",
        location: "centre",
        item: {
          kind: "weapon",
          itemId: "bow-1",
          definitionId: "bow",
          ammunition: 2,
        } as InventoryItem,
      }) as TributeGainedItem,
      expected: "you gained a Recurve Bow.",
    },
    {
      event: ev({
        type: "SponsorGiftDelivered",
        to: "t1",
        senderId: "s1",
        itemDefinitionId: "ration_pack",
        giftId: "g1",
        appliedInRound: 1,
        location: "centre",
      }) as SponsorGiftDelivered,
      expected: "a sponsor sent you a Ration Pack.",
    },
    {
      event: ev({
        type: "ZoneClosed",
        zoneId: "centre",
        location: "centre",
      }) as ZoneClosed,
      expected: "Centre (centre) closed.",
    },
    {
      event: ev({
        type: "TributeChangedZone",
        tributeId: "t2",
        location: "centre",
        currentZoneId: "river",
        previousZoneId: "centre",
      }) as TributeChangedZone,
      expected: "Mara (t2) moved to River (river).",
    },
    {
      event: ev({
        type: "TributeAttacked",
        attackerId: "t2",
        victimId: "t4",
        location: "centre",
        outcome: "hit",
        weaponDefinitionId: "crowbar",
      }) as TributeAttacked,
      expected: "Mara (t2) attacked Kathryn (t4) and hit.",
    },
    {
      event: ev({
        type: "AllianceBetrayed",
        betrayerId: "t2",
        victimId: "t4",
        allianceId: "a1",
        outcome: "success",
        location: "centre",
      }) as AllianceBetrayed,
      expected: "Mara (t2) betrayed Kathryn (t4).",
    },
    {
      event: ev({
        type: "AllianceBetrayed",
        betrayerId: "t2",
        victimId: "t4",
        allianceId: "a1",
        outcome: "targetGone",
        location: "centre",
      }) as AllianceBetrayed,
      expected:
        "Mara (t2) attempted to betray Kathryn (t4) but couldn't find Kathryn (t4).",
    },
    {
      event: ev({
        type: "AllianceBetrayed",
        betrayerId: "t2",
        victimId: "t1",
        allianceId: "a1",
        outcome: "targetGone",
        location: "centre",
      }) as AllianceBetrayed,
      expected: "Mara (t2) attempted to betray you but couldn't find you.",
    },
    {
      event: ev({
        type: "AllianceBetrayed",
        betrayerId: "t2",
        victimId: "t1",
        allianceId: "a1",
        outcome: "pinnedDown",
        location: "centre",
      }) as AllianceBetrayed,
      expected: "Mara (t2) attempted to betray you while pinned down.",
    },
    {
      event: ev({
        type: "AllianceFormed",
        memberIds: ["t2", "t4"],
        allianceId: "a1",
        location: "centre",
      }) as AllianceFormed,
      expected: "Mara (t2) formed an alliance with Kathryn (t4).",
    },
    {
      event: ev({
        type: "AllianceDissolved",
        memberIds: ["t1", "t2"],
        allianceId: "a1",
        reason: "lastTwo",
        location: "centre",
      }) as AllianceDissolved,
      expected: "the alliance between you and Mara (t2) ended: they are the last two alive.",
    },
    {
      event: ev({
        type: "AllianceProposalFailed",
        proposerId: "t2",
        targetId: "t1",
        proposalId: "p1",
        reason: "withdrawn",
        location: "centre",
      }) as AllianceProposalFailed,
      expected:
        "the alliance offer from Mara (t2) to you failed: Mara (t2) withdrew the offer by attacking.",
    },
    {
      event: ev({
        type: "AllianceProposalFailed",
        proposerId: "t2",
        targetId: "t4",
        proposalId: "p1",
        reason: "targetAllied",
        location: "centre",
      }) as AllianceProposalFailed,
      expected:
        "the alliance offer from Mara (t2) to Kathryn (t4) failed: Kathryn (t4) already had an ally.",
    },
    {
      event: ev({
        type: "AllianceProposalFailed",
        proposerId: "t2",
        targetId: "t4",
        proposalId: "p1",
        reason: "proposerAllied",
        location: "centre",
      }) as AllianceProposalFailed,
      expected:
        "the alliance offer from Mara (t2) to Kathryn (t4) failed: Mara (t2) already had an ally.",
    },
    {
      event: ev({
        type: "AllianceProposalFailed",
        proposerId: "t2",
        targetId: "t4",
        proposalId: "p1",
        reason: "proposerGone",
        location: "centre",
      }) as AllianceProposalFailed,
      expected:
        "the alliance offer from Mara (t2) to Kathryn (t4) failed: Kathryn (t4) couldn't find Mara (t2).",
    },
    {
      event: ev({
        type: "AllianceProposalFailed",
        proposerId: "t1",
        targetId: "t4",
        proposalId: "p1",
        reason: "proposerGone",
        location: "centre",
      }) as AllianceProposalFailed,
      expected:
        "the alliance offer from you to Kathryn (t4) failed: Kathryn (t4) couldn't find you.",
    },
    {
      event: ev({
        type: "AllianceProposalFailed",
        proposerId: "t2",
        targetId: "t4",
        proposalId: "p1",
        reason: "targetGone",
        location: "centre",
      }) as AllianceProposalFailed,
      expected:
        "the alliance offer from Mara (t2) to Kathryn (t4) failed: Mara (t2) couldn't find Kathryn (t4).",
    },
    {
      event: ev({
        type: "AllianceProposalFailed",
        proposerId: "t2",
        targetId: "t1",
        proposalId: "p1",
        reason: "targetGone",
        location: "centre",
      }) as AllianceProposalFailed,
      expected:
        "the alliance offer from Mara (t2) to you failed: Mara (t2) couldn't find you.",
    },
    {
      event: ev({
        type: "AllianceProposalFailed",
        proposerId: "t2",
        targetId: "t4",
        proposalId: "p1",
        reason: "ignored",
        location: "centre",
      }) as AllianceProposalFailed,
      expected:
        "the alliance offer from Mara (t2) to Kathryn (t4) failed: Kathryn (t4) ignored the offer.",
    },
    {
      event: ev({
        type: "AllianceProposed",
        proposerId: "t1",
        targetId: "t2",
        proposalId: "p1",
        location: "centre",
      }) as AllianceProposed,
      expected: "you proposed an alliance to Mara (t2).",
    },
    // Arena events (step 11). Hazard names come from the arena data (placeholder-events),
    // and "had to leave" works for "you" and for others.
    {
      event: ev({
        type: "HazardStruck",
        hazardId: "placeholder-heat",
        scope: "map",
        zoneId: null,
        damage: 6,
        location: "arena",
      }) as HazardStruck,
      expected: "midday heat struck everywhere.",
    },
    {
      event: ev({
        type: "HazardStruck",
        hazardId: "placeholder-rockfall",
        scope: "zone",
        zoneId: "ridge",
        damage: 20,
        location: "ridge",
      }) as HazardStruck,
      expected: "rockfall struck Ridge (ridge).",
    },
    {
      event: ev({
        type: "TributeChangedZone",
        tributeId: "t1",
        previousZoneId: "ridge",
        currentZoneId: "forest",
        forced: true,
        location: "ridge",
      }) as TributeChangedZone,
      expected:
        "you had to leave Ridge (ridge) for Forest (forest) as it closed.",
    },
    {
      event: ev({
        type: "TributeChangedZone",
        tributeId: "t2",
        previousZoneId: "ridge",
        currentZoneId: "forest",
        forced: true,
        location: "ridge",
      }) as TributeChangedZone,
      expected:
        "Mara (t2) had to leave Ridge (ridge) for Forest (forest) as it closed.",
    },
    {
      event: ev({
        type: "TributeDied",
        victimId: "t2",
        location: "ridge",
        cause: { kind: "hazard", hazardId: "placeholder-rockfall" },
      }) as TributeDied,
      expected: "Mara (t2) died of rockfall.",
    },
  ])("$event.type → $expected", ({ event, expected }) => {
    expect(describeEvent(event, "t1", names)).toBe(expected);
  });

  // recentSection

  test("rounds 7, 7, 8 → ['Round 7:', e1, e2, 'Round 8:', e3]", () => {
    const events: WitnessedEvent[] = [
      ev(
        {
          type: "TributeRested",
          tributeId: "t2",
          location: "centre",
        },
        20,
        7,
      ) as TributeRested,
      ev(
        {
          type: "TributeRested",
          tributeId: "t2",
          location: "centre",
        },
        24,
        7,
      ) as TributeRested,
      ev(
        {
          type: "TributeRested",
          tributeId: "t2",
          location: "centre",
        },
        28,
        8,
      ) as TributeRested,
    ];

    expect(recentSection(events, "t1", names)).toEqual([
      "Round 7:",
      describeEvent(events[0] as WitnessedEvent, "t1", names),
      describeEvent(events[1] as WitnessedEvent, "t1", names),
      "Round 8:",
      describeEvent(events[2] as WitnessedEvent, "t1", names),
    ]);
  });

  test("empty → [] (so listOrNone prints 'none')", () => {
    expect(recentSection([], "t1", names)).toEqual([]);
  });

  test("a round with only skipped events produces no heading", () => {
    const events = [
      ev(
        {
          type: "ZoneWaterChanged",
          zoneId: "centre",
          delta: -1,
          water: 5,
          location: "centre",
        },
        3,
        1,
      ) as ZoneWaterChanged,
      ev(
        {
          type: "ZoneFoodChanged",
          zoneId: "centre",
          delta: -1,
          food: 5,
          location: "centre",
        },
        5,
        1,
      ) as ZoneFoodChanged,
      ev(
        {
          type: "TributeHungerChanged",
          tributeId: "t1",
          delta: 5,
          hunger: 50,
          location: "centre",
        },
        7,
        1,
      ) as TributeHungerChanged,
      ev(
        {
          type: "TributeRested",
          tributeId: "t2",
          location: "centre",
        },
        10,
        2,
      ) as TributeRested,
    ];

    expect(recentSection(events, "t1", names)).toEqual([
      "Round 2:",
      "Mara (t2) rested.",
    ]);
  });

  // factsSection

  test("factsSection converts data correctly: Kathryn (t4): attacked you 2× (last round 11) · last seen River (river), round 11 · killed Mara (t2)", () => {
    const facts: Record<TributeId, Facts> = {
      t4: {
        attackedYou: 2,
        lastAttackedYou: 11,
        lastSeen: { position: "river", round: 11 },
        killed: ["t2"],
      },
    };

    expect(factsSection(facts, "t1", names)).toEqual([
      "Kathryn (t4): attacked you 2× (last round 11) · killed Mara (t2) · last seen River (river), round 11",
    ]);
  });

  test("absent fields don't appear: no 'attacked you 0×', no empty 'killed:'", () => {
    const facts: Record<TributeId, Facts> = {
      t4: {
        lastSeen: { position: "river", round: 11 },
      },
    };

    expect(factsSection(facts, "t1", names)).toEqual([
      "Kathryn (t4): last seen River (river), round 11",
    ]);
  });

  test("a dead tribute is shown as 'Kathryn (t4): died in round x'", () => {
    const facts: Record<TributeId, Facts> = {
      t4: {
        lastSeen: { position: "river", round: 11 },
        diedRound: 11,
      },
    };

    expect(factsSection(facts, "t1", names)).toEqual([
      "Kathryn (t4): last seen River (river), round 11 · died in round 11",
    ]);
  });

  test("all facts other than heading exist → 'Kathryn (t4): attacked you 2× (last round 11) · you attacked 2× (last round 11) · killed Mara (t2) · last seen River (river), round 11 · weapons seen Crowbar, Throwing Knives · died in round 11'", () => {
    const facts: Record<TributeId, Facts> = {
      t4: {
        attackedYou: 2,
        lastAttackedYou: 11,
        lastSeen: { position: "river", round: 11 },
        killed: ["t2"],
        weaponsSeen: ["crowbar", "throwing_knives"],
        diedRound: 11,
        youAttacked: 2,
        youLastAttacked: 11,
      },
    };

    expect(factsSection(facts, "t1", names)).toEqual([
      "Kathryn (t4): attacked you 2× (last round 11) · you attacked 2× (last round 11) · killed Mara (t2) · last seen River (river), round 11 · weapons seen Crowbar, Throwing Knives · died in round 11",
    ]);
  });

  test("throws when there is no name for the tributeId", () => {
    const facts: Record<TributeId, Facts> = {
      t9: {
        lastSeen: { position: "river", round: 11 },
      },
    };

    expect(() => factsSection(facts, "t1", names)).toThrow("t9");
  });

  // factsSection: alliance facts (checks each part, not the full line, so you choose the order)

  test("alliedWith -> 'allied with Kathryn (t4)'", () => {
    const facts: Record<TributeId, Facts> = {
      t2: { lastSeen: { position: "river", round: 3 }, alliedWith: ["t4"] },
    };

    expect(factsSection(facts, "t1", names)[0]).toContain(
      "allied with Kathryn (t4)",
    );
  });

  test("alliedWith containing you -> 'allied with you'", () => {
    const facts: Record<TributeId, Facts> = {
      t2: { lastSeen: { position: "river", round: 3 }, alliedWith: ["t1"] },
    };

    expect(factsSection(facts, "t1", names)[0]).toContain("allied with you");
  });

  test("betrayedYou -> 'betrayed you (round 7)'", () => {
    const facts: Record<TributeId, Facts> = {
      t2: { lastSeen: { position: "river", round: 7 }, betrayedYou: 7 },
    };

    expect(factsSection(facts, "t1", names)[0]).toContain(
      "betrayed you (round 7)",
    );
  });

  test("youBetrayed -> 'you betrayed them (round 5)'", () => {
    const facts: Record<TributeId, Facts> = {
      t2: { lastSeen: { position: "river", round: 5 }, youBetrayed: 5 },
    };

    expect(factsSection(facts, "t1", names)[0]).toContain(
      "you betrayed them (round 5)",
    );
  });

  test("betrayed -> 'betrayed Kathryn (t4)'", () => {
    const facts: Record<TributeId, Facts> = {
      t2: { lastSeen: { position: "river", round: 3 }, betrayed: ["t4"] },
    };

    expect(factsSection(facts, "t1", names)[0]).toContain(
      "betrayed Kathryn (t4)",
    );
  });

  test("no alliance facts -> no 'allied' or 'betrayed' in the line", () => {
    const facts: Record<TributeId, Facts> = {
      t2: { lastSeen: { position: "river", round: 3 } },
    };
    const line = factsSection(facts, "t1", names)[0];

    expect(line).not.toContain("allied");
    expect(line).not.toContain("betrayed");
  });

  test("a heading shows the zone's name and id: 'heading Forest (forest)'", () => {
    const facts: Record<TributeId, Facts> = {
      t2: { lastSeen: { position: "river", round: 3 }, heading: "forest" },
    };
    expect(factsSection(facts, "t1", names)[0]).toContain(
      "last seen River (river), round 3 · heading Forest (forest)",
    );
  });

  test("an unknown zone id throws rather than showing a bare id", () => {
    const facts: Record<TributeId, Facts> = {
      t2: { lastSeen: { position: "nowhere", round: 3 } },
    };
    expect(() => factsSection(facts, "t1", names)).toThrow("nowhere");
  });

  // tagsSection

  test("{ 't4': ['dangerous', 'avoid'] } → 'Kathryn (t4): dangerous, avoid'", () => {
    const tags: Record<TributeId, Tags> = {
      t4: ["dangerous", "avoid"],
    };

    expect(tagsSection(tags, "t1", names)).toEqual([
      "Kathryn (t4): dangerous, avoid",
    ]);
  });

  test("no tags → []", () => {
    expect(tagsSection({}, "t4", names)).toEqual([]);
  });

  test("skips selfId", () => {
    const tags: Record<TributeId, Tags> = {
      t4: ["dangerous", "avoid"],
      t1: ["dangerous", "avoid"],
    };

    expect(tagsSection(tags, "t1", names)).toEqual([
      "Kathryn (t4): dangerous, avoid",
    ]);
  });

  // buildUserMessage

  test("the sections appear in the agreed order (check indexOf)", () => {
    const perception = makePerception();
    const memory: Memory = { recent: [], facts: {} };
    const tags: Record<TributeId, Tags> = {};

    const userMessage = buildUserMessage(perception, memory, tags, names);

    const expectedPositions = [
      "Round ",
      "What you remember",
      "What you know about other tributes",
      "Your tags",
      "You now",
      "Your zone",
      "Tributes here",
      "You can do this round",
    ];

    const positions = expectedPositions.map((e) => userMessage.indexOf(e));

    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(positions.every((e) => e >= 0)).toBe(true);
  });

  test("your zone shows its name and id: 'Your zone: Forest (forest)'", () => {
    const perception = makePerception();
    const memory: Memory = { recent: [], facts: {} };

    expect(buildUserMessage(perception, memory, {}, names)).toContain(
      "Your zone: Forest (forest)",
    );
  });

  test("with no open neighbouring zone, the menu says move_to: none instead of leaving it out", () => {
    const perception = makePerception({ adjacentZoneIds: [] });
    const message = buildUserMessage(perception, { recent: [], facts: {} }, {}, {});
    expect(message).toContain("- move_to: none (no open neighbouring zone, so you stay where you are)");
  });

  test("with open neighbouring zones, move_to lists them and there's no 'none' line", () => {
    const perception = makePerception({ adjacentZoneIds: ["centre", "ridge"] });
    const message = buildUserMessage(perception, { recent: [], facts: {} }, {}, {});
    expect(message).toContain("- move_to: centre, ridge");
    expect(message).not.toContain("move_to: none");
  });

  test("with no visible tributes, there's no - hunt: line and the word false appears nowhere", () => {
    const perception = makePerception({ visibleTributes: [] });
    const memory: Memory = { recent: [], facts: {} };
    const tags: Record<TributeId, Tags> = {};
    const names: Record<TributeId, string> = {};

    expect(buildUserMessage(perception, memory, tags, names)).not.toContain(
      "false",
    );
    expect(buildUserMessage(perception, memory, tags, names)).not.toContain(
      "- hunt:",
    );
  });

  test("hidLastRound shows as 'hid last round' and tribute who didn't hide doesn't get the label", () => {
    const perception = makePerception({
      visibleTributes: [
        {
          tributeId: "t2",
          name: "Mara",
          hidLastRound: true,
          condition: "healthy",
          allyId: null,
        },
        {
          tributeId: "t4",
          name: "Kathryn",
          hidLastRound: false,
          condition: "healthy",
          allyId: null,
        },
      ],
    });
    const memory: Memory = { recent: [], facts: {} };
    const tags: Record<TributeId, Tags> = {};
    const names: Record<TributeId, string> = {};

    const userMessage = buildUserMessage(perception, memory, tags, names);
    expect(userMessage).toContain("Mara (t2), healthy, hid last round\n");
    expect(userMessage).not.toContain("Kathryn (t4), healthy, hid last round\n");
    expect(userMessage).not.toContain("false");
  });

  test("visible tributes show their condition: 'Mara (t2), badly hurt'", () => {
    const perception = makePerception({
      visibleTributes: [
        { tributeId: "t2", name: "Mara", hidLastRound: false, condition: "badly hurt", allyId: null },
      ],
    });
    const userMessage = buildUserMessage(perception, { recent: [], facts: {} }, {}, {});
    expect(userMessage).toContain("Mara (t2), badly hurt\n");
  });

  test("the hunt line lists ids, which are what the model must reply with", () => {
    const perception = makePerception({
      visibleTributes: [
        {
          tributeId: "t2",
          name: "Mara",
          hidLastRound: true,
          condition: "healthy",
          allyId: null,
        },
        {
          tributeId: "t4",
          name: "Kathryn",
          hidLastRound: false,
          condition: "healthy",
          allyId: null,
        },
      ],
    });
    const memory: Memory = { recent: [], facts: {} };
    const tags: Record<TributeId, Tags> = {};
    const names: Record<TributeId, string> = {};

    expect(buildUserMessage(perception, memory, tags, names)).toContain(
      "- hunt: t2, t4",
    );
  });

  test("Round 1:\n appears in user message", () => {
    const perception = makePerception();
    const memory: Memory = {
      recent: [
        ev(
          { type: "TributeRested", tributeId: "t2", location: "centre" },
          5,
          1,
        ) as TributeRested,
      ],
      facts: {},
    };
    const tags: Record<TributeId, Tags> = {};

    expect(buildUserMessage(perception, memory, tags, names)).toContain(
      "Round 1:\nMara (t2) rested.",
    );
  });

  // inventorySection

  test("no inventory → []", () => {
    expect(inventorySection([])).toEqual([]);
  });

  test("one inventory item → 'Spear'", () => {
    expect(
      inventorySection([
        {
          kind: "weapon",
          definitionId: "spear",
          itemId: "spear-0",
          ammunition: null,
        },
      ]),
    ).toEqual(["Spear"]);
  });

  test("bow with ammunition → 'Recurve Bow (2 ammo)'", () => {
    expect(
      inventorySection([
        {
          kind: "weapon",
          definitionId: "bow",
          itemId: "bow-0",
          ammunition: 2,
        },
      ]),
    ).toEqual(["Recurve Bow (2 ammo)"]);
  });

  // listOrNone

  test("[] → 'none'", () => {
    expect(listOrNone([])).toEqual("none");
  });

  test("['a', 'b'] → 'a, b'", () => {
    expect(listOrNone(["a", "b"])).toEqual("a, b");
  });
  // buildUserMessage: alliances
  describe("alliances in the user message", () => {
    const memory: Memory = { recent: [], facts: {} };
    const tags: Record<TributeId, Tags> = {};

    // Visible tributes use the same names as the names map, so "Mara (t2)" is unambiguous.
    function visible(tributeId: TributeId, allyId: TributeId | null = null) {
      return {
        tributeId,
        name: names[tributeId as keyof typeof names],
        hidLastRound: false,
        condition: "healthy" as const,
        allyId,
      };
    }

    function selfWithAlly(allyId: TributeId | null) {
      return { ...makePerception().self, allyId };
    }

    test("with no ally: 'Your ally: none'", () => {
      const perception = makePerception({ self: selfWithAlly(null) });

      expect(buildUserMessage(perception, memory, tags, names)).toContain(
        "Your ally: none",
      );
    });

    test("with an ally: 'Your ally: Mara (t2)'", () => {
      const perception = makePerception({
        self: selfWithAlly("t2"),
        visibleTributes: [visible("t2", "t1")],
      });

      expect(buildUserMessage(perception, memory, tags, names)).toContain(
        "Your ally: Mara (t2)",
      );
    });

    test("a visible tribute allied with someone else shows who: 'Mara (t2), healthy, allied with Kathryn (t4)'", () => {
      const perception = makePerception({
        visibleTributes: [visible("t2", "t4")],
      });

      expect(buildUserMessage(perception, memory, tags, names)).toContain(
        "Mara (t2), healthy, allied with Kathryn (t4)",
      );
    });

    test("a visible tribute allied with you says so: 'Mara (t2), healthy, allied with you'", () => {
      const perception = makePerception({
        self: selfWithAlly("t2"),
        visibleTributes: [visible("t2", "t1")],
      });

      expect(buildUserMessage(perception, memory, tags, names)).toContain(
        "Mara (t2), healthy, allied with you",
      );
    });

    test("a visible tribute with no ally has no 'allied with'", () => {
      const perception = makePerception({ visibleTributes: [visible("t2")] });

      expect(buildUserMessage(perception, memory, tags, names)).not.toContain(
        "allied with",
      );
    });

    test("no offers: 'Offers waiting for you:' followed by 'none'", () => {
      const perception = makePerception({ pendingOffers: [] });

      expect(buildUserMessage(perception, memory, tags, names)).toContain(
        "Offers waiting for you:\nnone",
      );
    });

    test("an offer waiting: 'Offers waiting for you:' followed by 'Gwen (t3)'", () => {
      const perception = makePerception({
        visibleTributes: [visible("t3")],
        pendingOffers: ["t3"],
      });

      expect(buildUserMessage(perception, memory, tags, names)).toContain(
        "Offers waiting for you:\nGwen (t3)",
      );
    });

    test("the menu offers propose_alliance to a visible tribute with no ally", () => {
      const perception = makePerception({ visibleTributes: [visible("t2")] });

      expect(buildUserMessage(perception, memory, tags, names)).toContain(
        "- propose_alliance: t2",
      );
    });

    test("the menu offers accept_alliance for an offer waiting for you", () => {
      const perception = makePerception({
        visibleTributes: [visible("t3")],
        pendingOffers: ["t3"],
      });

      expect(buildUserMessage(perception, memory, tags, names)).toContain(
        "- accept_alliance: t3",
      );
    });

    test("with a visible ally, the menu offers betray and no hunt on them", () => {
      const perception = makePerception({
        self: selfWithAlly("t2"),
        visibleTributes: [visible("t2", "t1")],
      });
      const message = buildUserMessage(perception, memory, tags, names);

      expect(message).toContain("- betray: t2");
      expect(message).not.toContain("- hunt:");
    });
  });
});
