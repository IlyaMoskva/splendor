# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.4.1] — 2026-05-12

### Fixed

- **Noble selection during a multi-qualifying purchase.** When a single
  purchase qualified the player for two or more nobles, the UI submitted the
  buy without `nobleChoice` and the reducer rejected it. The store now
  intercepts the buy, enters a `choosing-noble` phase, highlights the
  candidate nobles, and dims the rest until the player clicks one.
- **Reserving a card with a 10-chip hand.** The reserve action gives the
  player +1 gold, which pushed the hand to 11 and produced
  `"must return exactly 1 chip"`. The store now detects this case and routes
  through the existing `returning-chips` phase. Worked for `TAKE_3` /
  `TAKE_2` already; now also works for `RESERVE`.

### Added

- New `src/store/__tests__/store.test.ts` suite (6 tests) covering the
  routing logic for both fixes above.
- 4 new reducer tests for `RESERVE` with overflow returns.

### Tests

- 49 tests passing (30 reducer + 13 bot + 6 store).

---

## [0.4.0] — Phase 3 — AI bot

### Added

- **Greedy heuristic bot** (`src/ai/bot.ts`). Implements the `Bot` interface
  (`chooseAction(state, playerId) → Action`) by enumerating every legal move
  with `generateLegalMoves`, applying each through the core reducer, and
  picking the highest-scoring successor state per the heuristic.
- **Legal-move generator** (`src/ai/moves.ts`) covering all action kinds,
  including:
  - `TAKE_3` with automatic `returns` when the hand would exceed 10
  - `TAKE_FEWER` (1 or 2 chips) when the supply has < 3 non-empty colors
  - `PASS` as a last resort when no other action is legal
  - `nobleChoice` expansion when a purchase qualifies for 2+ nobles
- **State evaluation** (`src/ai/heuristic.ts`): weighted sum of prestige
  points, bonus engine value, noble proximity, chip economy, reserved-card
  value, and opponent-threat penalty. Default weights tuned for a
  thoughtful-but-beatable opponent.
- **Random baseline bot** for benchmarking.
- **UI integration:** bot checkbox per seat in the New Game dialog,
  pulsing "deliberating…" badge during bot turns, 700 ms delay between
  bot moves for readability, board interactivity suppressed during bot turn.

### Changed

- **Core action set** expanded with `TAKE_FEWER` and `PASS` to cover edge
  cases surfaced by bot-vs-bot simulation. Both have strict validation:
  `TAKE_FEWER` only when < 3 colors available; `PASS` only when nothing
  else is legal.

### Performance

- Greedy bot averages **~0.3 ms per move** on a modern laptop.
- 50/50 wins vs. random baseline across 50 alternating-seat games.
- Self-play averages 58 turns per game; winner finishes at ~16 points —
  close to typical human two-player play.

### Tests

- 13 new tests in `src/ai/__tests__/bot.test.ts` (unit + integration).
- 39 tests passing in total.

---

## [0.3.0] — Phase 2 — UI and hot-seat play

### Added

- React + Vite frontend with full hot-seat play for 2–4 players.
- Six core components: `App`, `Board`, `PlayerPanel`, `CardView`,
  `NobleView`, `Chip`. Each is a small focused unit with its own CSS module.
- **Zustand store** (`src/store/gameStore.ts`) wrapping the core reducer.
  Adds UI-only sub-state for chip-picking and the chip-return flow that
  triggers when a take pushes the hand past 10.
- **New Game dialog** with player count (2–4), per-seat name fields.
- **Move log** in the side panel, last 30 moves with brief summaries.
- **Reveal-all-reserves toggle** for honest hot-seat play (reserves are
  hidden from non-current players by default).
- **Game-over banner** with winner name and final score.

### Visual design

- "Renaissance treatise" aesthetic: cream paper texture, ink rules,
  jewel-colored chip seals with alchemical glyphs, gold-leaf accents on
  Tier-3 cards and noble tiles.
- Typography: Cormorant Garamond (display), Inter Tight (UI body),
  IBM Plex Mono (numeric badges).

### Build

- Production build: 184 KB JS / 18 KB CSS, ~57 KB gzipped.

---

## [0.2.0] — Phase 1 — Game core

### Added

- **Rules engine** (`src/core/`) — pure functions, no UI or network.
  - `types.ts` — `GameState`, `Action`, `Card`, `Player`, etc., as
    JSON-safe plain data.
  - `data.ts` — all 90 development cards and 10 nobles from the official
    base game, encoded with stable ids.
  - `rng.ts` — seedable mulberry32 PRNG and Fisher-Yates shuffle, so
    shuffles are reproducible for replay and desync debugging.
  - `setup.ts` — `setupGame(opts) → GameState` with correct chip counts
    and noble counts for 2/3/4 players.
  - `helpers.ts` — chip arithmetic, discount calculation, affordability,
    noble qualification.
  - `reducer.ts` — `apply(state, action, playerId) → { ok, state | error }`.
    Validates every action; never throws.
- 26 unit tests covering setup, take/reserve/buy actions, chip-hand limit,
  noble visits with multi-qualification choice, and end-of-game trigger
  with tiebreak rules.

### Architectural decisions

- `GameState` is plain serializable data — no class instances, no
  `Map`/`Set`. This is what later enables the bot to clone and simulate
  cheaply, and (in a future phase) enables network sync over WebRTC
  without a custom serializer.
- Authoritative-host model planned for networking: clients will submit
  `Action`s, host runs the reducer, broadcasts new state. No deterministic
  lockstep needed for a turn-based game.

---

[Unreleased]: #
[0.4.1]: #041--2026-05-12
[0.4.0]: #040--phase-3--ai-bot
[0.3.0]: #030--phase-2--ui-and-hot-seat-play
[0.2.0]: #020--phase-1--game-core
