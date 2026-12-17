# Alliances (Phase 1 step 10)

How alliances work, as built: how they form, how they end, and where each rule lives. The tests are the detailed spec; this doc is the reasoning behind them.

**Definition of done (brief):** an alliance only forms when both sides agree, allies can't attack each other, and a betrayal shows up in the betrayed tribute's memory.

## Decisions

| Decision | Choice |
| -------- | ------ |
| Members | Pairs, at most one ally each (for now). Stored as pairs, so lifting the limit later is one validation rule, not a redesign |
| Propose / accept | Proposing uses round N's action, accepting uses round N+1's |
| Offer lifetime | One round. Any other action in N+1 ignores it. Several offers: accept one, the rest fail |
| Accept conditions (sim) | Checked when the accept resolves: proposer alive and in the same zone, **proposer** not already allied, **accepter** not already allied. Either side can become allied earlier in the same round |
| Accept conditions (gate) | The game gate also rejects accepting an offer from a proposer who isn't visible or already has an ally, since the tribute can see both |
| Mutual proposals | Form immediately in round N, when the second proposal resolves (same alive, same-zone and not-allied checks) |
| Proposing | Fails at once with `targetGone` if the target has already left, `targetAllied` if the target is allied, `proposerAllied` if the proposer is (checked on every path, because either side can become allied earlier in the round) |
| Hunting your target | Withdraws your offer, independent of initiative order: decided from the round's actions before anything resolves, and marked by `proposalId` |
| Visibility | Public: `allyId` in perception, and `AllianceFormed` / `AllianceBetrayed` are public events |
| Storage | `GameState.alliances` and `GameState.pendingProposals`. There is no `allyId` on `Tribute`: `allyOf(state, id)` in `sim` reads `GameState.alliances`, the single source of truth, and `perceive` uses it |
| Member order | `memberIds: [proposer, accepter]` |
| Shared sightings | Cut: a hunt needs the same zone, so seeing someone in another zone through an ally isn't actionable |
| Betray | Ends the alliance and attacks the ally, with a surprise hit bonus reduced by the victim's charisma |
| Same zone | The ally must be in the same zone (and visible) for a betrayal, like a hunt |
| Surprise bonus | `Math.max(0, SURPRISE_HIT_BONUS - charisma × CHARISMA_BETRAYAL_FORESIGHT)`, in a pure `surpriseBonus(charisma)` helper. Charisma 10 brings it to about 0. The final hit chance still goes through `MIN_HIT_CHANCE` / `MAX_HIT_CHANCE` |
| No fighting back | A betrayal that **hits** pins the victim, like a ranged hit (reuses the existing `pinned` set). A miss doesn't |
| Spotting applies | Same as a hunt, so a hiding ally still has to be found |
| Betrayal finds nobody | The ally has left: the alliance survives, and `AllianceBetrayed` is emitted with `outcome: "targetGone"` and no attack. The betrayer remembers the attempt; bystanders in the zone see it; the absent victim doesn't |
| A pinned betrayer | The betrayal fails and the alliance survives (`outcome: "pinnedDown"`) |
| Two betrayals in one round | Both resolve as attacks with the surprise bonus. Only the first emits `AllianceBetrayed`; the second resolves after the alliance has ended (found through a snapshot of the round's starting alliances) |
| No peaceful exit | An alliance only ends by betrayal or death |
| Death ends it | One sweep at the end of the round removes any alliance with a dead member, whatever the cause of death. No separate event: `TributeDied` is enough |
| Prompt numbers | The prompt gives the base surprise bonus (20%) but describes charisma's effect qualitatively ("makes betrayals against you less likely to land"), like the other stats |

## Events

| Event | Visibility | Notes |
| ----- | ---------- | ----- |
| `AllianceProposed` | Private: proposer **and** target | |
| `AllianceFormed` | Public (zone) | |
| `AllianceProposalFailed` | Private: proposer **and** target | `reason: "ignored" \| "withdrawn" \| "targetAllied" \| "targetGone" \| "proposerGone" \| "proposerAllied"`. `proposerGone` means dead **or** not in your zone, like `targetGone` for hunts |
| `AllianceBetrayed` | Public (zone) | `outcome: "success" \| "targetGone" \| "pinnedDown"`. Counts as the victim's own event only when `outcome` is `success`, like an attack that never reached its victim |

A betrayal **also** emits the normal combat events (`TributeAttacked`, `TributeHealthChanged`, and `TributeDied` / `TributeGainedItem` on a kill). Facts, `describeEvent` and weapon pickup then work without new code.

"Private" means `isOwn` is true for **both** the proposer and the target, the same way attacks count for attacker and victim.

## Invariants in `sim` (throw, like hunting yourself)

With the game gate and the withdraw rule, `sim` should never receive or produce these, so they're bugs:

- `accept_alliance` with no matching pending proposal
- `hunt` on a current ally
- **A tribute in more than one alliance** (checked at the end of every round)

The last one was added after a replay of 500 random matches found three alliance paths that could give a tribute two allies. With the guard, the same replay (12,150 rounds, 2,272 alliances, 1,158 betrayals) ran with zero problems.

## Types

- `Alliance.memberIds: [TributeId, TributeId]`: the tuple makes "exactly two" a compile-time guarantee
- `PendingProposal: { proposalId, proposerId, targetId, round }`
- After round N+1, every proposal from round N is removed from `pendingProposals`, whatever happened to it
- Facts: `alliedWith?: TributeId[]`, `betrayedYou?: number`, `youBetrayed?: number`, `betrayed?: TributeId[]` (successful betrayals only)

## Outside `sim`

- **Perception:** `allyId` for self and for each visible tribute (from `allyOf`), plus `pendingOffers`: the proposers whose offers are waiting for you
- **`legalActions(perception)`** in `agents` is the single source of truth for what a tribute may do. Three users share it:
  - the **menu** in the user message (grouped by type, e.g. `- hunt: t2, t4`)
  - **`decide`'s game gate** (is the model's action in the list? compared by `actionKey`; the fallback reason comes from the action type)
  - the **random agent**, which picks uniformly from the list, so hunts and proposals scale with the number of visible tributes
- **Prompt:** the menu entries for the three actions; the rules (one ally, offers last one round, hunting withdraws an offer, an ally can't attack you unless they betray you first, a betrayal is an attack with a surprise bonus that pins on a hit, no peaceful exit, charisma); your ally, each visible tribute's ally, and the offers waiting for you
- **LLM schema:** `actionSchema` has every `Action` type. `claude.test.ts` parses one example of each type, because `satisfies z.ZodType<LlmResponse>` can't catch a *missing* action (a missing `hunt` once made every hunt a hide, with a 0% fallback rate)
- **Facts and `describeEvent`:** "allied with", "betrayed you", "you betrayed them", "betrayed X", and a line for each alliance event, worded so "you" never needs a possessive or "was"

## Open

- **A failed betrayal you witnessed** (`targetGone` / `pinnedDown`): record it as a fact ("tried to betray")? Currently not recorded (`test.todo` in `facts.test.ts`)

## Dead tributes' offers (2026-12-16)

At the end of each round, after every death, a pending offer from a dead tribute fails with `proposerGone`, and an offer to a dead tribute fails with `targetGone`. The event is located in the living party's zone. So nobody is offered an alliance by the dead, and a dead tribute's offer is never later reported as `ignored` (found in the first narrated match: "Tribute 2's offer goes unanswered" a round after Tribute 2 died).

## The last two (2026-12-17)
- At the end of a round, if exactly two tributes are alive and they are allies, the engine dissolves the alliance and emits `AllianceDissolved { memberIds, allianceId, reason: "lastTwo" }`. Only the two members witness it.
- Why: in a playtest the final two were allies and rested for 5 rounds before one betrayed the other. Betrayal is a big step for a loyal personality, and the match needs one winner.
- If the last two re-ally, the same check dissolves the alliance again at the end of that round. The rules text tells tributes this up front.

## Allies guard each other (2026-12-17)
- An attack on a tribute whose ally is alive in the same zone gets `-ALLY_GUARD_PENALTY` (0.15) to hit, via `guardPenalty` in resolveRound. It never applies to the ally themself, so betrayals keep their surprise bonus.
- Why: after condition and spoils made killing rewarding, alliance proposals dropped from about 4–8 a match to 1. Before this, an alliance only gave protection from your own ally. Now a pair is a hard target, so a lone tribute has a reason to want a partner.
- Tributes can already see "allied with X" on visible tributes, so a hunter can tell when a target is guarded.
