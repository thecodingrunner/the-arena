# Time Log

Budget: **~265 hours**, MVP live by **Fri 9 Jan 2027** (backstop Mon 19 Jan). Re-planned on 2026-12-15; the original target was 250 hours by 2026-12-31.

## MVP checkpoints (planned 2026-11-12, superseded on 2026-12-15)

Check this against the log at the end of each week. The **hours** column is the real check; the dates assume the remaining hours are spread evenly to the end of December.

| Part | Est. hours | Running total by end | Aim to finish by | Actual date | Actual total |
| ---- | ---------- | -------------------- | ---------------- | ----------- | ------------ |
| P1 step 9: LLM loop | 14 | ~104 | Mon 17 Nov | Tue 18 Nov | 125.5 |
| P1 step 10: alliances | 10 | ~114 | Thu 20 Nov | Mon 15 Dec | 146.5 |
| P1 step 11: arena events and hazards | 9 | ~123 | Sun 23 Nov | | |
| P1 step 12: four arenas as rules data | 4 | ~127 | Mon 24 Nov | | |
| P1 step 13: narrator | 6 | ~133 | Wed 26 Nov | | |
| P1 step 14: playtest, tuning, cost per match | 7 | ~140 | **Sat 29 Nov (Phase 1 done)** | | |
| P2a: Glass Flats scene and playback | 27 | ~167 | Sun 7 Dec | | |
| P2b: console look, hazards, performance | 16 | ~183 | Thu 11 Dec | | |
| P3: creator | 10 | ~193 | Sun 14 Dec | | |
| P4a: live solo match | 22 | ~215 | Fri 19 Dec | | |
| P4b: sponsoring and round buffer | 10 | ~225 | Mon 22 Dec | | |
| P4c: protection and deploy | 12 | ~237 | **Fri 26 Dec (MVP live)** | | |
| Buffer | ~13 | 250 | 27–31 Dec | | |

**If a checkpoint slips** by more than 2 days or about 10% of its hours: move the next non-core part into shipping mode (Phase 3 first, then 2b polish such as wobble and haze, then 4b's UI). **If Phase 1 isn't done by about 3 Dec:** discuss moving the date into early January or cutting 2b to flat shading.

## Re-plan (2026-12-15)

After step 10: 146.5 hours used. Learning work has been running at about 2× the original estimates (step 10: ~21h against 10), so learn parts are re-estimated at ~1.5× and ship parts (Claude writes, Finn reviews) at ~0.5×. Pace: **~30 hours a week** (dates assume about 4.3h a day, every day; the holidays will probably cost some of that, which is what the backstop is for).

**Learn vs ship rule for the rest of the MVP:** ship whatever has the least learning value and is most repetitive.

| Part | Mode | Est. hours | Running total by end | Aim to finish by | Actual date | Actual total |
| ---- | ---- | ---------- | -------------------- | ---------------- | ----------- | ------------ |
| P1 step 11: arena events and hazards | Learn zone closing and forced moves; ship hazard data | 13 | ~160 | Thu 18 Dec | Tue 16 Dec | 152.5 (steps 11–13) |
| P1 step 12: four arenas as rules data | Ship | 2 | ~162 | Fri 19 Dec | Tue 16 Dec | 152.5 |
| P1 step 13: narrator | Ship, learn only the design (what it sees, no spoilers) | 4 | ~166 | Sat 20 Dec | Tue 16 Dec | 152.5 |
| P1 step 14: playtest, tuning, cost per match | Ship the batch runner and stats; tuning decisions are Finn's | 5 | ~171 | **Sun 21 Dec (Phase 1 done)** | **Wed 17 Dec** | **156.5** |
| P2a: Glass Flats scene and playback | Learn the scene and playback; ship R3F setup and camera presets | 30 | ~201 | Sun 28 Dec | | |
| P2b: console look, hazards, performance | Ship | 8 | ~209 | Tue 30 Dec | | |
| P3: creator | Ship | 5 | ~214 | Wed 31 Dec | | |
| P4a: live solo match | Learn WebSockets and the server loop; ship the UI | 28 | ~242 | Tue 6 Jan | | |
| P4b: sponsoring and round buffer | Mostly ship | 6 | ~248 | Thu 8 Jan | | |
| P4c: protection and deploy | Ship | 8 | ~256 | **Fri 9 Jan (MVP live)** | | |
| Buffer | | ~10 | ~266 | Mon 19 Jan (backstop) | | |

**If a checkpoint slips** by more than 2 days: move the next learn part's boilerplate into shipping first (P2a's scene setup, then P4a's UI), before cutting features. **If Phase 1 isn't done by about Tue 23 Dec:** discuss cutting P2b to flat shading.

## Daily log

- **Hours:** total time worked that day, tracked manually (start/end or a rough total). This is the number that counts against the budget.
- **With Claude:** lower-bound estimate of time spent in Claude Code sessions, from `npm run time` (gaps over 15 min count as breaks). It misses time coding, reading or thinking without messaging.
- **Progress:** phase and step reached by the end of the day.

| Date       | Hours | With Claude | Progress                                          | Notes |
| ---------- | ----- | ----------- | ------------------------------------------------- | ----- |
| 2026-10-16 |   8   | 3.7         | Phase 1 design: invariants, data model            |       |
| 2026-10-17 |   7   | 3.0         | Phase 0 scaffold, sanitisePersonality             |       |
| 2026-10-28 |   7   | 2.3         | Data model aligned with multiplayer               |       |
| 2026-10-30 |   8   | 3.2         | Seeded RNG                                        |       |
| 2026-11-02 |   10  | 7.0         | RNG fixes, match setup /arch                      |       |
| 2026-11-04 |   7   | 3.1         | createMatch done (step 3), step 4 /arch           |       |
| 2026-11-05 |   6.5 | 2.5         | resolveRound: initiative + forage                 |       |
| 2026-11-06 |   7   | 2.4         | resolveRound: check + weapon                      |       |
| 2026-11-07 |   0   | 0.0         | resolveRound: hit + damage                        |       |
| 2026-11-08 |   4   | 1.4         | resolveRound: death + safety                      |       |
| 2026-11-09 |   8   | 3.9         | random agents arch and perceive tests             |       |
| 2026-11-10 |   9.5 | 5.6         | match end and match loop                          |       |
| 2026-11-11 |   8   | 3.4         | match end and match loop                          |       |
| 2026-11-12 |   7   | 3.7         | fallback                                          |       |
| 2026-11-13 |   7   | 3.5         | visibility and witnessed                          |       |
| 2026-11-14 |   3   | 0.9         | Long-term memory facts (buildFacts)               |       |
| 2026-11-16 |   8.5 | 2.4         | Step 9: remember(), system prompt, user message   |       |
| 2026-11-17 |   1   | 1.0         | Step 9: Claude call design (structured outputs, CallModel, ModelResult) | |
| 2026-11-18 |   9   | 3.9         | Step 9: decide with gates, Claude adapter, smoke test, parallel runMatch (step 9 code done) | |
| 2026-11-19 |   4   | 1.4         | Step 9: first real Claude match (0% fallbacks, ~3p), playtest notes; step 10 /arch begins | |
| 2026-11-20 |   10  | 2.0         | Step 10: alliance design doc, types, sim propose/accept/betray, describeEvent lines | |
| 2026-11-21 |   1   | 0.6         | Step 10: pinned betrayer, witnessed alliance rules, surpriseBonus tests | |
| 2026-11-25 |   1   | 0.2         | Step 10: decide game gate for alliances, pendingOffers in perceive | |
| 2026-12-15 |   6.5   | 4.2         | Step 10: legalActions, prompt alliance menu and rules, random agent, alliance facts, one-ally fixes, hunt schema fix (step 10 done) | Back after Vietnam and another project |
| 2026-12-16 |   6     | 4.1         | Steps 11–13 done: zone closures, forced moves and hazards; four arenas as data; closuresFrom; narrator; first tuning (HealthCause, hunger outpaces rest, more food, closure clock, cover-based hiding) | |
| 2026-12-17 |   4     | 1.8         | Step 14 done (**Phase 1 done**): condition, spoils, sudden death, last-two alliances, ally guard, last-to-die tiebreak, batch runner with cost per match, playtests, event-log freeze | Cost: ~$0.02 per 8-tribute match (~$0.03 narrated) |

**Running total:** 156.5 / 265 hours (to 2026-12-17)
**With Claude total:** 71.6 hours (from `npm run time`, which recalculates earlier days slightly)
**Ratio (with Claude / total):** 46%

**Phase 1 checkpoint (2026-12-17):** done 4 days early and about 14.5 hours under the re-plan (156.5 against ~171). Steps 11–14 took about 10 hours against 24 estimated, because steps 12–14 were mostly shipped and step 11's learning was concentrated in closures. No cuts needed. P2a can start with its full 30 hours.
