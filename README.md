# Splendor (web)

Browser-based implementation of the Splendor board game (2014, Marc André).
Plays 2–4 players locally (hot-seat) and against a built-in AI bot. P2P
network play is on the roadmap.

See [CHANGELOG.md](./CHANGELOG.md) for what's been built so far, and
[CLAUDE.md](./CLAUDE.md) for project rules if you use Claude Code on this
repo.

## Status

**Phase 1 — Game Core ✓**  rules, data, validators, 30 unit tests
**Phase 2 — UI & hot-seat ✓**  full React UI, classical paper aesthetic
**Phase 3 — AI bot ✓**  greedy heuristic, beats random 50/50 in benchmarks
**Phase 4 — P2P networking**  not started

## Quick start

```bash
npm install
npm run dev          # http://localhost:5173
npm run test         # 49 tests
npm run build        # production build to dist/
```

## Visual design

The aesthetic is "Renaissance treatise" — aged paper, ink rules, gem-colored
seals, and gold-leaf accents. Display type is Cormorant Garamond (an antiqua
serif with character), body type is Inter Tight, and numeric badges are set
in IBM Plex Mono for tabular alignment.

The choice was deliberate: a generic "casino" treatment (black velvet, neon
gold) would have signaled the wrong genre for a thoughtful engine-building
game. The treatise style lets the gems pop as the only saturated elements
on the page.

## Architecture


```
src/
├── core/              Rules engine — no UI, no network. Pure functions.
│   ├── types.ts       GameState, Action, Card, Player, …
│   ├── data.ts        All 90 cards + 10 nobles from the base game
│   ├── rng.ts         Seedable PRNG for reproducible shuffles
│   ├── setup.ts       setupGame(opts) → initial GameState
│   ├── helpers.ts     Chip math, discounts, noble qualification
│   ├── reducer.ts     apply(state, action, playerId) → result
│   └── __tests__/     26 unit tests
├── ai/                Bot — uses the same reducer to simulate moves.
│   ├── moves.ts       Legal-move generator (incl. TAKE_FEWER, PASS)
│   ├── heuristic.ts   State evaluation function
│   ├── bot.ts         Greedy bot + random baseline
│   └── __tests__/     13 unit + integration tests
├── store/
│   └── gameStore.ts   Zustand store, wires bots and UI together
├── ui/
│   ├── App.tsx        Top-level layout, header, log, dialogs
│   ├── Board.tsx      Center play area
│   ├── PlayerPanel.tsx
│   ├── CardView.tsx
│   ├── Chip.tsx
│   ├── NobleView.tsx
│   └── *.css
└── net/               (next phase)
```

## Bot

Greedy heuristic bot. Considers every legal move (typically 30–80 per turn),
applies each with the same reducer, scores the resulting state, and picks
the highest. Latency is ~0.3 ms per move.

Heuristic components (weighted sum):
- Prestige points already secured (heaviest)
- Bonus cards owned, with diminishing returns (engine value)
- Proximity to each noble (partial credit, since 3 points each)
- Chip economy (penalty for hoarding to the cap)
- Reserved high-value cards (banked deals)
- Threat from opponents near victory

**Benchmark (50 games vs. random):** 50 wins, 0 losses. Average game length
~58 turns, winner finishes at ~16 points. Both numbers are close to typical
two-human play.

A stronger search-based bot (minimax / MCTS) can be plugged in via the same
`Bot` interface in `bot.ts`; the heuristic already provides leaf-evaluation
for that.

### Key design decisions

- **Plain serializable state.** `GameState` is JSON-safe — no class instances,
  no `Map`/`Set`. This lets us send it over WebRTC unchanged and snapshot
  freely for the bot's search.
- **Authoritative host model.** When networking, the room creator runs the
  reducer; clients send `Action`s and receive new `GameState`s. Avoids the
  complexity of deterministic lockstep for a turn-based game.
- **Seedable RNG.** Shuffles are reproducible given a seed, which makes
  desync debugging trivial and enables replays.
- **Strict validation.** The reducer never trusts the action. Illegal moves
  return `{ ok: false, error: '…' }` instead of throwing.

## Development

```bash
npm install
npm run test           # Run all tests
npm run test:watch     # Watch mode
npm run dev            # Vite dev server (HMR)
npm run build          # Production build
```

## UI controls

- **Take chips**: click chips in the supply at the bottom; click "Take 3" /
  "Take 2× …" to confirm. Either 3 different colors or 2 of the same (when
  ≥4 of that color remain in supply).
- **Reserve a card**: hover any face-up card and click "Reserve" — you also
  get 1 gold chip if any remain. Or click "Reserve top" next to a deck pile
  to reserve a card blind from the top of that tier.
- **Buy a card**: hover a card you can afford and click "Buy". A green border
  marks cards your current chips can pay for. Reserved cards appear in your
  player panel and are bought from there.
- **Reveal all reserves**: in hot-seat play, reserves are hidden from the
  non-current player by default. Toggle the header switch if everyone is
  okay with full information.

## Game rules implemented

- Setup for 2/3/4 players (4/5/7 chips per color, +1 noble vs player count)
- TAKE_3 (3 distinct chips), TAKE_2 (same color, ≥4 in supply)
- 10-chip hand limit with explicit return
- RESERVE from row or blind from deck top; gain 1 gold if available
- BUY from row or own reserve, with gold-as-wildcard payment
- Permanent bonus-color discounts from bought cards
- Noble visits (with player choice if multiple qualify)
- Game-end trigger at 15 prestige points, round completes, tiebreak by
  fewest bought cards
