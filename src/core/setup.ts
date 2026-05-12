/**
 * Game initialization: deal cards, set up chip supply, choose nobles.
 *
 * Setup rules (per official ruleset, base game):
 *   - 2 players: 4 chips of each gem color, 5 gold,    3 nobles
 *   - 3 players: 5 chips of each gem color, 5 gold,    4 nobles
 *   - 4 players: 7 chips of each gem color, 5 gold,    5 nobles
 *   - 4 face-up cards per tier, rest face down as decks
 *   - Each player starts with no chips, no cards, no reserves
 */

import { ALL_NOBLES, CARDS_BY_TIER } from './data';
import { createRng, shuffleInPlace } from './rng';
import type { GameState, Player, Tier } from './types';
import { GEM_COLORS } from './types';

export interface SetupOptions {
  readonly seed: number;
  readonly players: ReadonlyArray<{ id: string; name: string }>;
}

const ROW_SIZE = 4;

function chipsPerColor(numPlayers: number): number {
  if (numPlayers === 2) return 4;
  if (numPlayers === 3) return 5;
  return 7; // 4 players (or, by extension, capped at 4)
}

function nobleCount(numPlayers: number): number {
  return numPlayers + 1;
}

export function setupGame(opts: SetupOptions): GameState {
  const numPlayers = opts.players.length;
  if (numPlayers < 2 || numPlayers > 4) {
    throw new Error(`Splendor requires 2-4 players, got ${numPlayers}`);
  }

  const rng = createRng(opts.seed);

  // Shuffle each tier deck independently. We treat the array as a stack and
  // pop from the end, so we shuffle then draw the first ROW_SIZE for the row.
  const decks = {
    1: shuffleInPlace([...CARDS_BY_TIER[1]], rng),
    2: shuffleInPlace([...CARDS_BY_TIER[2]], rng),
    3: shuffleInPlace([...CARDS_BY_TIER[3]], rng),
  };

  const rows = {
    1: dealRow(decks[1]),
    2: dealRow(decks[2]),
    3: dealRow(decks[3]),
  };

  // Shuffle nobles and pick (players + 1).
  const shuffledNobles = shuffleInPlace([...ALL_NOBLES], rng);
  const nobles = shuffledNobles.slice(0, nobleCount(numPlayers));

  // Set up chip supply.
  const perColor = chipsPerColor(numPlayers);
  const chips: GameState['chips'] = { gold: 5 };
  for (const color of GEM_COLORS) chips[color] = perColor;

  const players: Player[] = opts.players.map((p) => ({
    id: p.id,
    name: p.name,
    chips: {},
    bought: [],
    reserved: [],
    nobles: [],
  }));

  return {
    players,
    currentPlayer: 0,
    chips,
    rows,
    decks,
    nobles,
    lastRoundTriggeredBy: null,
    gameOver: false,
    winner: null,
    turnNumber: 0,
  };
}

function dealRow(deck: GameState['decks'][Tier]): (GameState['rows'][Tier][number])[] {
  const row: (GameState['rows'][Tier][number])[] = [];
  for (let i = 0; i < ROW_SIZE; i++) {
    row.push(deck.pop() ?? null);
  }
  return row;
}

export const CONFIG = {
  ROW_SIZE,
  CHIP_HAND_LIMIT: 10,
  RESERVE_LIMIT: 3,
  POINTS_TO_WIN: 15,
  TAKE_TWO_MIN_SUPPLY: 4,
} as const;
