import { describe, expect, test } from "vitest";
import { ev, makeConfig } from "./testFixtures";
import type {
  AllianceBetrayed,
  AllianceFormed,
  GameEvent,
  TributeAttacked,
  TributeChangedZone,
  TributeDied,
  TributeForaged,
  TributeRested,
  WitnessedEvent,
} from "@arena/shared";
import { witnessed } from "./witnessed";
import { buildFacts } from "./facts";
import { createMatch } from "./createMatch";

// Facts
// - two melee hits from t4 → attackedYou: 2, lastAttackedYou is the later round
// - a ranged hit → no attack entry for the attacker
// - t4 is seen dying → the death fact is set
// - lastSeen is the most recent event involving t4
// - a tribute with no events → no entry at all
// - no zero values: a tribute you've only seen resting has no attackedYou key

describe("facts", () => {
  test("two melee hits from t4 → attackedYou: 2, lastAttackedYou is the later round", () => {
    const events: WitnessedEvent[] = [
      ev(
        {
          type: "TributeAttacked",
          attackerId: "t4",
          victimId: "t1",
          location: "centre",
          outcome: "hit",
          weaponDefinitionId: "crowbar",
        },
        2,
        1,
      ) as TributeAttacked,
      ev(
        {
          type: "TributeAttacked",
          attackerId: "t4",
          victimId: "t1",
          location: "centre",
          outcome: "hit",
          weaponDefinitionId: "crowbar",
        },
        20,
        3,
      ) as TributeAttacked,
    ];

    const facts = buildFacts(events, "t1");

    expect(facts["t4"]).toBeDefined();

    expect(facts["t4"]!.attackedYou).toEqual(2);

    expect(facts["t4"]!.lastAttackedYou).toEqual(3);
  });

  test("a ranged hit → no attack entry for the attacker", () => {
    const match = createMatch(makeConfig());

    const events: GameEvent[] = [
      ev({
        type: "TributeAttacked",
        attackerId: "t4",
        victimId: "t1",
        location: "centre",
        outcome: "hit",
        weaponDefinitionId: "bow",
      }) as TributeAttacked,
    ];

    const facts = buildFacts(witnessed(match, events, "t1"), "t1");

    expect(facts).toEqual({});

    expect(facts["t4"]).toBeUndefined();
  });

  test("t4 is seen dying → the death fact is set", () => {
    const events: WitnessedEvent[] = [
      ev(
        {
          type: "TributeDied",
          victimId: "t4",
          location: "centre",
          cause: { kind: "hunger" },
        },
        10,
        2,
      ) as TributeDied,
    ];

    const facts = buildFacts(events, "t1");

    expect(facts["t4"]).toBeDefined();
    expect(facts["t4"]!.diedRound).toEqual(2);
  });

  test("lastSeen is the most recent event involving t4", () => {
    const events: WitnessedEvent[] = [
      ev(
        {
          type: "TributeAttacked",
          attackerId: "t4",
          victimId: "t1",
          location: "centre",
          outcome: "hit",
          weaponDefinitionId: "crowbar",
        },
        2,
        1,
      ) as TributeAttacked,
      ev(
        {
          type: "TributeForaged",
          tributeId: "t4",
          location: "centre",
          success: true,
        },
        20,
        3,
      ) as TributeForaged,
    ];

    const facts = buildFacts(events, "t1");

    expect(facts["t4"]).toBeDefined();
    expect(facts["t4"]!.lastSeen).toEqual({ position: "centre", round: 3 });
  });

  test("a tribute with no events → no entry at all", () => {
    const events: WitnessedEvent[] = [];

    const facts = buildFacts(events, "t1");

    expect(facts).toEqual({});
  });

  test("no zero values: a tribute you've only seen resting has no attackedYou key", () => {
    const events: WitnessedEvent[] = [
      ev(
        {
          type: "TributeRested",
          tributeId: "t4",
          location: "centre",
        },
        20,
        3,
      ) as TributeRested,
    ];

    const facts = buildFacts(events, "t1");

    expect(facts["t4"]).toBeDefined();
    expect(facts["t4"]!.attackedYou).toBeUndefined();
  });

  test("a tribute seen changing zone -> heading value of currentZoneId", () => {
    const events: WitnessedEvent[] = [
      ev(
        {
          type: "TributeChangedZone",
          tributeId: "t4",
          previousZoneId: "river",
          currentZoneId: "centre",
          location: "river",
        },
        20,
        3,
      ) as TributeChangedZone,
    ];

    const facts = buildFacts(events, "t1");

    expect(facts["t4"]).toBeDefined();
    expect(facts["t4"]!.heading).toEqual("centre");
  });

  test("observed a tribute killing 3 times -> killed equal to 3 and contains valid victims", () => {
    const events: WitnessedEvent[] = [
      ev(
        {
          type: "TributeDied",
          victimId: "t2",
          location: "centre",
          cause: { kind: "attack", killerId: "t4" },
        },
        10,
        2,
      ) as TributeDied,
      ev(
        {
          type: "TributeDied",
          victimId: "t3",
          location: "centre",
          cause: { kind: "attack", killerId: "t4" },
        },
        10,
        3,
      ) as TributeDied,
      ev(
        {
          type: "TributeDied",
          victimId: "t5",
          location: "centre",
          cause: { kind: "attack", killerId: "t4" },
        },
        10,
        4,
      ) as TributeDied,
    ];

    const facts = buildFacts(events, "t1");

    expect(facts["t4"]).toBeDefined();
    expect(facts["t4"]!.killed).toEqual(["t2", "t3", "t5"]);
  });

  test("observed a tribute attacking 3 times -> attacked equal to 3 and contains valid victims", () => {
    const events: WitnessedEvent[] = [
      ev(
        {
          type: "TributeAttacked",
          attackerId: "t4",
          victimId: "t2",
          location: "centre",
          outcome: "hit",
          weaponDefinitionId: "crowbar",
        },
        2,
        1,
      ) as TributeAttacked,
      ev(
        {
          type: "TributeAttacked",
          attackerId: "t4",
          victimId: "t3",
          location: "centre",
          outcome: "hit",
          weaponDefinitionId: "crowbar",
        },
        2,
        2,
      ) as TributeAttacked,
      ev(
        {
          type: "TributeAttacked",
          attackerId: "t4",
          victimId: "t5",
          location: "centre",
          outcome: "hit",
          weaponDefinitionId: "crowbar",
        },
        2,
        3,
      ) as TributeAttacked,
    ];

    const facts = buildFacts(events, "t1");

    expect(facts["t4"]).toBeDefined();
    expect(facts["t4"]!.attacked).toEqual(["t2", "t3", "t5"]);
  });

  test("seen a tribute attacking with different weapons -> weaponsSeen equal to 2 and contains valid weapons", () => {
    const events: WitnessedEvent[] = [
      ev(
        {
          type: "TributeAttacked",
          attackerId: "t4",
          victimId: "t2",
          location: "centre",
          outcome: "hit",
          weaponDefinitionId: "crowbar",
        },
        2,
        1,
      ) as TributeAttacked,
      ev(
        {
          type: "TributeAttacked",
          attackerId: "t4",
          victimId: "t3",
          location: "centre",
          outcome: "hit",
          weaponDefinitionId: "bow",
        },
        2,
        2,
      ) as TributeAttacked,
    ];

    const facts = buildFacts(events, "t1");

    expect(facts["t4"]).toBeDefined();
    expect(facts["t4"]!.weaponsSeen).toEqual(["crowbar", "bow"]);
  });

  test("a move, then a rest -> no heading", () => {
    const events: WitnessedEvent[] = [
      ev(
        {
          type: "TributeChangedZone",
          tributeId: "t4",
          previousZoneId: "river",
          currentZoneId: "centre",
          location: "river",
        },
        20,
        3,
      ) as TributeChangedZone,
      ev(
        {
          type: "TributeRested",
          tributeId: "t4",
          location: "centre",
        },
        30,
        5,
      ) as TributeRested,
    ];

    const facts = buildFacts(events, "t1");

    expect(facts["t4"]).toBeDefined();
    expect(facts["t4"]!.heading).toBeUndefined();
  });

  test("attacks does not include attackedYou: an attack on the observer counts in attackedYou, not in attacked", () => {
    const events: WitnessedEvent[] = [
      ev(
        {
          type: "TributeAttacked",
          attackerId: "t4",
          victimId: "t2",
          location: "centre",
          outcome: "hit",
          weaponDefinitionId: "crowbar",
        },
        2,
        1,
      ) as TributeAttacked,
      ev(
        {
          type: "TributeAttacked",
          attackerId: "t4",
          victimId: "t1",
          location: "centre",
          outcome: "hit",
          weaponDefinitionId: "crowbar",
        },
        2,
        1,
      ) as TributeAttacked,
    ];

    const facts = buildFacts(events, "t1");

    expect(facts["t4"]).toBeDefined();
    expect(facts["t4"]!.attackedYou).toEqual(1);
    expect(facts["t4"]!.attacked!.length).toEqual(1);
    expect(facts["t4"]!.attacked).toEqual(["t2"]);
  });

  test("attacked t4 2 times -> youAttacked equal to 2, youLastAttacked is the later round", () => {
    const events: WitnessedEvent[] = [
      ev(
        {
          type: "TributeAttacked",
          attackerId: "t1",
          victimId: "t4",
          location: "centre",
          outcome: "hit",
          weaponDefinitionId: "crowbar",
        },
        2,
        1,
      ) as TributeAttacked,
      ev(
        {
          type: "TributeAttacked",
          attackerId: "t1",
          victimId: "t4",
          location: "centre",
          outcome: "hit",
          weaponDefinitionId: "crowbar",
        },
        10,
        2,
      ) as TributeAttacked,
    ];

    const facts = buildFacts(events, "t1");

    expect(facts["t4"]).toBeDefined();
    expect(facts["t4"]!.youAttacked).toEqual(2);
    expect(facts["t4"]!.youLastAttacked).toEqual(2);
  });

  test("duplicates: t4 hits t2 twice -> attacked: ['t2'], not two entries", () => {
    const events: WitnessedEvent[] = [
      ev(
        {
          type: "TributeAttacked",
          attackerId: "t4",
          victimId: "t2",
          location: "centre",
          outcome: "hit",
          weaponDefinitionId: "crowbar",
        },
        2,
        1,
      ) as TributeAttacked,
      ev(
        {
          type: "TributeAttacked",
          attackerId: "t4",
          victimId: "t2",
          location: "centre",
          outcome: "hit",
          weaponDefinitionId: "crowbar",
        },
        7,
        2,
      ) as TributeAttacked,
    ];

    const facts = buildFacts(events, "t1");

    expect(facts["t4"]).toBeDefined();
    expect(facts["t4"]!.attacked).toEqual(["t2"]);
  });

  test("unarmed: weaponDefinitionId: null -> no weaponsSeen entry", () => {
    const events: WitnessedEvent[] = [
      ev(
        {
          type: "TributeAttacked",
          attackerId: "t4",
          victimId: "t2",
          location: "centre",
          outcome: "hit",
          weaponDefinitionId: null,
        },
        2,
        1,
      ) as TributeAttacked,
    ];

    const facts = buildFacts(events, "t1");

    expect(facts["t4"]).toBeDefined();
    expect(facts["t4"]!.weaponsSeen).toBeUndefined();
  });

  test("the observer never gets an entry about itself: t1 rests -> facts is {}", () => {
    const events: WitnessedEvent[] = [
      ev(
        {
          type: "TributeRested",
          tributeId: "t1",
          location: "river",
        },
        30,
        5,
      ) as TributeRested,
    ];

    const facts = buildFacts(events, "t1");

    expect(facts).toEqual({});
    expect(facts["t1"]).toBeUndefined();
  });
  // Alliance facts. Proposed new optional fields on Facts (rename freely, then update these tests):
  //   alliedWith?: TributeId[]  tributes this one was seen forming an alliance with (can include the observer)
  //   betrayedYou?: number      round this tribute betrayed the observer
  //   youBetrayed?: number      round the observer betrayed this tribute
  //   betrayed?: TributeId[]    other tributes this one was seen betraying (never the observer)
  // Only successful betrayals count; a failed attempt is an open decision (todo below).

  describe("alliance facts", () => {
    function formed(memberIds: [string, string], seq = 0, round = 1) {
      return ev(
        {
          type: "AllianceFormed",
          allianceId: `a-${memberIds.join("-")}`,
          memberIds,
          location: "centre",
        },
        seq,
        round,
      ) as AllianceFormed;
    }

    function betrayed(
      betrayerId: string,
      victimId: string,
      outcome: AllianceBetrayed["outcome"] = "success",
      seq = 0,
      round = 1,
    ) {
      return ev(
        {
          type: "AllianceBetrayed",
          betrayerId,
          victimId,
          allianceId: "a1",
          outcome,
          location: "centre",
        },
        seq,
        round,
      ) as AllianceBetrayed;
    }

    test("you form an alliance with t2 -> t2's alliedWith contains you", () => {
      const facts = buildFacts([formed(["t2", "t1"])], "t1");

      expect(facts["t2"]!.alliedWith).toEqual(["t1"]);
    });

    test("you form an alliance -> no entry about yourself", () => {
      const facts = buildFacts([formed(["t1", "t2"])], "t1");

      expect(facts["t1"]).toBeUndefined();
    });

    test("you see t2 and t4 form an alliance -> each one's alliedWith contains the other", () => {
      const facts = buildFacts([formed(["t2", "t4"])], "t1");

      expect(facts["t2"]!.alliedWith).toEqual(["t4"]);
      expect(facts["t4"]!.alliedWith).toEqual(["t2"]);
    });

    test("an alliance formed in round 6 updates both members' lastSeen", () => {
      const facts = buildFacts([formed(["t2", "t4"], 30, 6)], "t1");

      expect(facts["t2"]!.lastSeen).toEqual({ position: "centre", round: 6 });
      expect(facts["t4"]!.lastSeen).toEqual({ position: "centre", round: 6 });
    });

    test("t2 allies with t4, later with t3 -> alliedWith keeps both, in order, no duplicates", () => {
      const facts = buildFacts(
        [
          formed(["t2", "t4"], 0, 1),
          formed(["t2", "t4"], 5, 2),
          formed(["t2", "t3"], 10, 4),
        ],
        "t1",
      );

      expect(facts["t2"]!.alliedWith).toEqual(["t4", "t3"]);
    });

    test("t2 betrays you in round 7 -> betrayedYou: 7", () => {
      const facts = buildFacts([betrayed("t2", "t1", "success", 40, 7)], "t1");

      expect(facts["t2"]!.betrayedYou).toEqual(7);
    });

    test("t2 betrays you -> you are not in t2's betrayed list", () => {
      const facts = buildFacts([betrayed("t2", "t1")], "t1");

      expect(facts["t2"]!.betrayed).toBeUndefined();
    });

    test("you betray t2 in round 5 -> t2's youBetrayed: 5", () => {
      const facts = buildFacts([betrayed("t1", "t2", "success", 25, 5)], "t1");

      expect(facts["t2"]!.youBetrayed).toEqual(5);
    });

    test("you see t2 betray t4 -> t2's betrayed list contains t4", () => {
      const facts = buildFacts([betrayed("t2", "t4")], "t1");

      expect(facts["t2"]!.betrayed).toEqual(["t4"]);
    });

    test("you see t2 betray t4 -> t4 gets an entry (lastSeen) but no betrayal fact of its own", () => {
      const facts = buildFacts([betrayed("t2", "t4")], "t1");

      expect(facts["t4"]).toBeDefined();
      expect(facts["t4"]!.betrayed).toBeUndefined();
      expect(facts["t4"]!.betrayedYou).toBeUndefined();
    });

    test("no zero values: a tribute only seen resting has no alliance keys", () => {
      const facts = buildFacts(
        [
          ev({
            type: "TributeRested",
            tributeId: "t2",
            location: "centre",
          }) as TributeRested,
        ],
        "t1",
      );

      expect(facts["t2"]).not.toHaveProperty("alliedWith");
      expect(facts["t2"]).not.toHaveProperty("betrayedYou");
      expect(facts["t2"]).not.toHaveProperty("youBetrayed");
      expect(facts["t2"]).not.toHaveProperty("betrayed");
    });

    test.todo(
      "a failed betrayal (targetGone / pinnedDown) you witnessed -> recorded as an attempt? (open decision)",
    );
  });
});
