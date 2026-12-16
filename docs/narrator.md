# Narrator (Phase 1 step 13)

Design agreed 2026-12-16. The tests (`agents/src/narrator.test.ts`, the `onRound` test in `apps/cli/src/matchLoop.test.ts`) are the detailed spec.

## What it is

- One LLM call per round that turns the round's events into a few lines of commentary for the announcer feed.
- **Cosmetic only** (brief §3 rule 6): nothing it writes goes back into the state, and `sim` never reads it.
- **It is the broadcast**, not a tribute. Viewers see every position in 3D and every tribute's hp, so the narrator sees what the broadcast sees.

## The spoiler rule

**The narrator can describe anything that has already happened, and nothing that hasn't happened yet.**

| Input | In? | Why |
| ----- | --- | --- |
| This round's events, including private and hidden ones | Yes, minus noise | The broadcast knows who threw the knife and who is hiding: dramatic irony |
| Each tribute's `line` (said out loud) | Yes | Public, already sanitised; where personality shows safely |
| A roster: name, hp, zone, alive, ally | Yes, as context | Events only carry ids; hp tells a scratch from a fatal hit |
| Its own lines from the last 3 rounds | Yes | Continuity: callbacks, storylines, no repeated introductions |
| Each tribute's `intent` | **No** | It's about the future: "I'll betray Mara next round" spoils the betrayal |
| Personality prompts | **No** | Brief §3 rule 10 (narration reaches the client; an LLM would paraphrase the prompt), and player-written text is an injection route |
| Stats | No | Not needed |

Noise dropped before the call: `TributeHungerChanged` (the per-round tick), `ZoneFoodChanged`, `ZoneWaterChanged`, `TributeAmmunitionChanged`. Starvation still shows through `TributeHealthChanged` (whose `cause` is `{ kind: "hunger" }`) and `TributeDied`. Every hp change carries a `cause` (attack, hunger, hazard, rest, gift), and the system prompt tells the narrator to use it rather than invent one. Before `cause` existed, the narrator blamed starvation on "an unseen hand" (2026-12-16 playtest).

## Output

- Structured output `{ lines: [{ seq, text }] }`. Each line is pinned to the `seq` of the event it describes, so Phase 2 playback can show it at the right moment.
- Validated after the call (narration reaches the client): lines whose `seq` isn't an event of this round are dropped, empty lines are dropped, text is cut to 200 characters, lines are sorted by `seq`, and at most 4 are kept.
- The prompt asks for 2 or 3 lines in most rounds, a line of its own for each kill or betrayal, scheduled hazards (the daily heat) only when they kill or change the story, no reused phrases from its earlier lines, and no comment on what a tribute seems to be planning, even as colour. (Tuned after the first narrated match, 2026-12-16: 6 lines a round was too long and repetitive.)
- Stored as `NarrationLine { round, seq, text }` **next to** the event log, not in it. The event log is the frozen contract from `sim`; narration comes from an LLM, can fail, and could be regenerated (for example with a different announcer persona).

## Failure

- A refusal, timeout, rate limit or invalid output gives that round no commentary (`{ source: "fallback", reason, lines: [] }`). No retries, and it never stops the match.
- Spoken lines go inside `<spoken>` tags with `<` and `>` stripped, and the system prompt says they are quotes, never instructions.

## Running

- `makeNarrator(callModel, persona?)` in `agents/src/narrator.ts`, reusing the structured-output Claude call in `claude.ts` (`makeClaudeNarratorCallModel`).
- `runMatch` takes an optional `onRound` callback, called after each round resolves. The CLI chains one narration call per round on it, so narration runs alongside the next round's decisions instead of blocking them, and each call can see the previous rounds' lines.
- CLI: `--narrate` prints the narration instead of the raw event log (needs `ANTHROPIC_API_KEY`; works with random agents too, which is a cheap way to test it).
- Model: Claude Haiku 5.5 at low effort to start. The brief allows a stronger narrator model later since narration is cosmetic. Haiku has no server-side refusal fallback; a refused round just has no lines. Cost per match is measured in step 14.
- Announcer persona: one system-prompt slot (`persona`), with one default voice for now.
