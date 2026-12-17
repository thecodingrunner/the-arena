hypothesis: with more food, early fights, then drawn out by spreading
hypothesis: expect zone closing (step 11) to fix it

Playtest 15/12/2026
The missing hunt in the schema made tributes hide for whole matches, it was found through the intent and action mismatch
Tributes do propose and accept, and alliances form
There was a </reasoning_effort> leak in a line (parked for now)
Starvation still decides most matches (the food-economy point from before, now waiting on zone closing in step 11)

## 2026-12-16: narrated Glass Flats run (claude agents, seed 42)
- Endgame: everyone ended up in Ground Zero (3 food, 2 water, no regrowth) and kept foraging at food 0 / water 0. The prompt only said "foraging can fail". Now: the rules say food never regrows and an empty zone can't be foraged; `forage` stays on the menu (a legal but bad choice).
- Rest (+10) exactly cancelled starvation (−10), so a starving tribute who rests forever never dies. `HUNGER_HEALTH_COST` raised to 15, with a rules test that it stays above `HEALTH_PER_REST`.
- Food and water raised in every real arena, most in the final zone. No regrowth for now. Check endgame length in step 14 batch runs.
- The narrator blamed hunger damage on "an unseen hand": `TributeHealthChanged` had no cause. It now carries `cause` (`HealthCause`).

## 2026-12-16: second narrated Glass Flats run, 29 rounds
- Lively until round 13, then rest and hide until starvation ended it. Causes: closures stalled (4 alive / 2 open = exactly the threshold, rounds 13–22); hiding ignored zone cover, so it worked in Ground Zero (cover 0); resting had no risk.
- Changes: closure clock (`CLOSURE_INTERVAL` = 2), hiding uses cover (`COVER_NEUTRAL` = 2, `COVER_HIDING_BONUS` = 2 per point), rules text explains both.
- Held back for step 14: resting leaves you exposed, a penalty for hiding twice in a row, final-zone hazard escalation.
- Random agents, Glass Flats, seeds 1–8: average 18.1 → 16.6 rounds. Random agents don't hide on purpose, so the cover change mostly shows up with LLM agents.

## 2026-12-16: third narrated Glass Flats run, 25 rounds
- Closure clock worked (Wreck Yard closed round 13, not 22). The endgame was still passive: 4 tributes in Ground Zero for 12 rounds, one attack. Waiting was the best strategy (whoever has the most hp wins by resting), and tributes couldn't see that a rival was nearly dead.
- Changes: G, visible tributes show a rough condition (healthy > 60 hp, wounded 31–60, badly hurt ≤ 30; `conditionOf` in shared rules); H, spoils: a kill lowers the killer's hunger by `KILL_SPOILS_HUNGER` (30, one food forage). Both are in the rules text.
- Tooling: fallback decisions for illegal actions now carry `rejected { action, legal }`, and the CLI prints one line per fallback.
- Random agents, Glass Flats, seeds 1–8: average 16.6 → 19.3 rounds. Spoils keep killers fed, and random agents starve a lot, so the count went up. Random agents don't choose targets by condition, so the real test is an LLM run.

## 2026-12-17: fourth narrated Glass Flats run, 34 rounds
- Condition and spoils worked: hunts went from 22 to 34, and the lone Tribute 5 hunted the badly hurt tributes. The new stall: two allies at 100 hp (2 against 1), then the last two were allies and only a betrayal could end it.
- The fallback report showed the `illegalMove` cause: `move_to gz` from inside Ground Zero, with no open neighbouring zone. The menu now says `move_to: none (...)`.
- Changes: last-two alliances dissolve (`AllianceDissolved`); sudden death once only the final zone is open (`SUDDEN_DEATH_STEP` 5, growing each round).
- Random agents, Glass Flats, seeds 1–8: average 19.3 → 16.0 rounds, longest 24 → 17.
