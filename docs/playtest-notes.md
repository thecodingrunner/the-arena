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
