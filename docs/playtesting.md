# Playtesting (Phase 1, step 14)

## The batch runner
`apps/cli/src/batch.ts` runs every arena × tribute count × seed through the same `runMatch` as the CLI and prints one summary per arena and tribute count.

```
# free: random agents
npx tsx apps/cli/src/batch.ts --agent random --arena all --tributes 8,24 --seeds 50 --out playtests/random.json
# billed: Claude (from the repo root, so the key comes from .env)
npx tsx --env-file=.env apps/cli/src/batch.ts --agent claude --arena all --tributes 8 --seeds 3
# add --narrate to also run and price the narrator
```

- `--arena all` means the four real arenas. You can also give a comma list.
- `--seed-start` (default 1) sets the first seed. The agent seed is seed + 1, as in the CLI.
- `--concurrency` defaults to 1 for random agents and 2 for Claude.
- `--out` saves every match's raw stats, to compare before and after a tuning change.
- A crash is recorded with its seed and the batch carries on. Timeouts (`MAX_ROUNDS`) are counted.
- Costs are recorded through an optional `onUsage` hook on `makeClaudeCallModel` and `makeClaudeNarratorCallModel`. `AgentDecision` never carries billing data. Phase 4's `startMatch` usage record can use the same hook.
- Prices are in `PRICES_PER_MTOK` (`apps/cli/src/batchStats.ts`): Haiku 5.5's input and output prices, with cache writes at 1.25× input and cache reads at 0.1× input (checked 2026-12-17).

## What each summary line means
| Line | Meaning |
|---|---|
| rounds | match length: mean, median, min, max |
| endings | last standing, draw (everyone died in the same round) or timeout, with the tiebreak rule that decided it |
| first death | the mean round of the first death |
| sudden death | how often it was reached, from which round, and how many rounds it lasted |
| deaths | causes as a share of all deaths. Hazards are listed by name, and sudden death is one of them |
| meeting | the share of tribute-rounds (after each round) spent in a zone with a living non-ally |
| attacks | `TributeAttacked` per match (hunts and betrayals) by outcome |
| alliances | proposed, formed, successful betrayals, and dissolved at the last two, per match |
| actions, fallbacks | the action mix, and the fallback rate by reason |
| cost (Claude only) | cost per match and per decision, tokens per call by type, and the narrator separately |

## Results

### Random agents, 50 seeds per group (2026-12-17)
Saved in `playtests/random-baseline.json`. 400 matches: 0 crashes, 0 timeouts.

| Arena × tributes | Rounds (mean, range) | Draws | Top death causes |
|---|---|---|---|
| Glass Flats × 8 | 16.0 (13–18) | 28% | hunger 34%, sudden death 25%, attack 22% |
| Glass Flats × 24 | 16.7 (15–19) | 40% | attack 38%, hunger 26%, sudden death 15% |
| Sector Nine × 8 | 19.3 (16–22) | 24% | hunger 53%, attack 21%, sudden death 17% |
| Sector Nine × 24 | 19.9 (18–22) | 38% | hunger 50%, attack 32% |
| The Verdance × 8 | 18.1 (15–20) | 20% | hunger 41%, attack 27%, sudden death 24% |
| The Verdance × 24 | 18.2 (17–20) | 26% | attack 38%, hunger 37% |
| Whiteout × 8 | 19.6 (16–24) | 12% | hunger 54%, attack 23% |
| Whiteout × 24 | 22.1 (19–25) | 28% | hunger 51%, attack 30% |

Random agents forage, rest and hide at random, so their hunger deaths are inflated. They are good for checking that matches always end, how often tributes meet, and how deadly hazards are, not for balance.

### Claude (Haiku 5.5), 3 seeds per arena at 8 tributes (2026-12-17)
Saved in `playtests/claude-12.json` and `playtests/claude-12.txt`. 12 matches: 0 crashes, 0 timeouts, 0 fallbacks. The whole batch took 159 s.

| Arena | Rounds (mean, range) | Draws | Deaths | Alliances formed / match | Hide share | Cost / match |
|---|---|---|---|---|---|---|
| Glass Flats | 18.0 (17–19) | 2 of 3 | attack 48%, sudden death 39%, hunger 13% | 0.7 | 24% | $0.022 |
| Sector Nine | 21.3 (21–22) | 1 of 3 | attack 59%, sudden death 23%, hunger 14% | 1.3 | 26% | $0.022 |
| The Verdance | 20.7 (20–21) | 2 of 3 | attack 43%, sudden death 39%, hunger 13% | 0.7 | 30% | $0.022 |
| Whiteout | 24.7 (24–26) | 1 of 3 | attack 55%, sudden death 18%, hunger 18% | 1.7 | 33% | $0.021 |

- **Cost:** about $0.0002 per decision. Each call is about 600 uncached input tokens, about 150 output tokens (including thinking) and about 2,700 cache-read tokens. The system prompt cache hits on almost every call.

### Narration cost, 1 seed per arena (seed 42, 2026-12-17)
Saved in `playtests/claude-narrated-4.json`.

| Arena | Rounds | Decisions | Narration | Lines |
|---|---|---|---|---|
| Glass Flats | 18 | $0.020 | $0.009 | 65 |
| Sector Nine | 23 | $0.020 | $0.012 | 80 |
| The Verdance | 21 | $0.023 | $0.011 | 77 |
| Whiteout | 19 | $0.018 | $0.010 | 67 |

- Narration adds about $0.01 per match, roughly half the cost of the decisions. A narrated 8-tribute match costs about **$0.03**.
- Each narrator call is about 2,000 uncached input tokens. Only about 850 are cached, because the system prompt is short and the events change every round.

### Tuning: SUDDEN_DEATH_STEP 5 → 3 (2026-12-17)
Same 12 seeds as the first Claude batch. Saved in `playtests/claude-12-step3.json`.

| Arena | Rounds, step 5 → 3 | Draws, step 5 → 3 | Sudden-death share of deaths, step 5 → 3 |
|---|---|---|---|
| Glass Flats | 18.0 → 18.3 | 2 → 0 of 3 | 39% → 14% |
| Sector Nine | 21.3 → 23.7 | 1 → 0 of 3 | 23% → 19% |
| The Verdance | 20.7 → 22.0 | 2 → 0 of 3 | 39% → 14% |
| Whiteout | 24.7 → 25.7 | 1 → 0 of 3 | 18% → 5% |

- Draws went from 6 of 12 to 0 of 12. Matches got 0.3–2.4 rounds longer. Attacks now cause most deaths (38–67%).
- Kept at 3. The brief's match-length target was changed to about 18–26 rounds (5–8 minutes) at the same time.
- Still to watch: Whiteout is the longest (about 26 rounds, with sudden death from about round 21), alliances are rare (0.7–1.7 formed per match, no betrayals), and hiding is the most common action in three of the four arenas.

### Test cast: two cooperative personalities (2026-12-17)
t3 became "Charming dealmaker" and t6 "Loyal" (`apps/cli/src/cliTributes.ts`). Same 12 seeds, step 3. Saved in `playtests/claude-12-coop.json`.

| Arena | Proposed / match | Formed / match | Betrayals (3 matches) | Rounds | Draws |
|---|---|---|---|---|---|
| Glass Flats | 2.0 → 5.0 | 1.0 → 2.7 | 0 → 3 | 18.3 → 19.7 | 0 → 2 of 3 |
| Sector Nine | 3.0 → 3.3 | 1.3 → 3.0 | 0 → 0 | 23.7 → 24.7 | 0 → 2 of 3 |
| The Verdance | 1.0 → 4.3 | 0.7 → 3.0 | 0 → 1 | 22.0 → 22.3 | 0 → 1 of 3 |
| Whiteout | 1.7 → 12.7 | 1.7 → 4.0 | 0 → 1 | 25.7 → 26.7 | 0 → 0 of 3 |

- Alliances formed went up 2–4×, and betrayals went from 0 to 5. The mechanics were fine; the all-loner cast was the problem.
- Side effects: resting rose (17–19% → 23–35% of actions) and hunting fell. Draws came back (0 → 5 of 12) and sudden death caused more deaths again (up to 30%). Pairs guarding each other survive longer and reach sudden death together.

### Parked (2026-12-17)
- **Sudden death hits one tribute per round** (the healthiest, or a random tribute) instead of everyone at once. This would remove most draws, which came back with a more cooperative cast (5 of 12). Parked: draws are decided fairly by "last to die", and the current numbers are good enough to move on. Revisit if real players' matches draw often.

## Cost per match (2026-12-17)
| Tributes | Decisions | Narration | Total | Source |
|---|---|---|---|---|
| 8 | ~$0.022 | ~$0.010 | ~$0.03 | measured: 28 Claude matches, 4 narrated |
| 24 | ~$0.05–0.07 | ~$0.015 | ~$0.07–0.09 | estimate, below |

The 24-tribute estimate:
- **More decisions.** Random-agent batches show 24-tribute matches last about as long as 8-tribute ones (16–22 rounds), but with about 3× as many tributes alive early on. That's roughly 2.5–3× the decisions.
- **Longer prompts.** Each prompt lists more visible tributes and has a longer memory, which adds roughly 10–20% per call.
- **Narration** sees more events per round, but it's still one call per round, so about 1.5×.

To measure it instead of estimating, run one seed per arena at `--tributes 24` (about $0.25).
