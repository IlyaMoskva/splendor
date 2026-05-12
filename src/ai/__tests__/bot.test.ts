/**
 * Bot tests.
 *
 * Three layers:
 *   1. Unit: move generator produces legal moves the reducer accepts.
 *   2. Unit: heuristic prefers obviously-better states.
 *   3. Integration: greedy bot crushes random bot in head-to-head play.
 */

import { describe, it, expect } from 'vitest';
import { apply } from '../../core/reducer';
import { setupGame } from '../../core/setup';
import { ALL_CARDS, ALL_NOBLES } from '../../core/data';
import { playerPoints } from '../../core/helpers';
import type { Card, GameState } from '../../core/types';
import { generateLegalMoves } from '../moves';
import { evaluate, DEFAULT_WEIGHTS } from '../heuristic';
import { createGreedyBot, createRandomBot, Bot } from '../bot';

const PLAYERS_2 = [
  { id: 'p1', name: 'Alice' },
  { id: 'p2', name: 'Bob' },
];

function freshGame(seed = 42): GameState {
  return setupGame({ seed, players: PLAYERS_2 });
}

// --- Move generation -----------------------------------------------------

describe('generateLegalMoves', () => {
  it('produces only moves the reducer accepts', () => {
    const state = freshGame();
    const moves = generateLegalMoves(state, 'p1');
    expect(moves.length).toBeGreaterThan(0);
    for (const m of moves) {
      const r = apply(state, m, 'p1');
      if (!r.ok) {
        throw new Error(`Illegal move produced: ${JSON.stringify(m)} — ${r.error}`);
      }
    }
  });

  it('includes TAKE_3 combinations of 3 distinct colors', () => {
    const state = freshGame();
    const moves = generateLegalMoves(state, 'p1');
    const take3 = moves.filter((m) => m.kind === 'TAKE_3');
    // 5 gem colors choose 3 = 10 combinations, all available on opening.
    expect(take3).toHaveLength(10);
  });

  it('includes TAKE_2 only when supply >= 4', () => {
    let state = freshGame();
    const moves1 = generateLegalMoves(state, 'p1');
    // Opening 2-player game: 4 of each gem color → all 5 TAKE_2 moves legal.
    expect(moves1.filter((m) => m.kind === 'TAKE_2')).toHaveLength(5);

    // Deplete diamonds: now no TAKE_2 diamond should appear.
    state = { ...state, chips: { ...state.chips, diamond: 3 } };
    const moves2 = generateLegalMoves(state, 'p1');
    expect(
      moves2.filter((m) => m.kind === 'TAKE_2' && (m as any).color === 'diamond'),
    ).toHaveLength(0);
  });

  it('excludes RESERVE when player already has 3 reserved', () => {
    let state = freshGame();
    state = {
      ...state,
      players: [
        { ...state.players[0]!, reserved: ALL_CARDS.slice(0, 3) },
        state.players[1]!,
      ],
    };
    const moves = generateLegalMoves(state, 'p1');
    expect(moves.filter((m) => m.kind === 'RESERVE')).toHaveLength(0);
  });

  it('includes BUY when player can afford a row card', () => {
    let state = freshGame();
    const card = state.rows[1][0]!;
    state = {
      ...state,
      players: [{ ...state.players[0]!, chips: { ...card.cost } }, state.players[1]!],
    };
    const moves = generateLegalMoves(state, 'p1');
    const buyAction = moves.find(
      (m) =>
        m.kind === 'BUY' && m.source.from === 'row' && m.source.tier === 1 && m.source.index === 0,
    );
    expect(buyAction).toBeDefined();
  });

  it('attaches returns when a take would exceed the 10-chip limit', () => {
    let state = freshGame();
    state = {
      ...state,
      players: [
        { ...state.players[0]!, chips: { diamond: 3, sapphire: 3, emerald: 2 } },
        state.players[1]!,
      ],
    };
    // p1 has 8 chips. TAKE_3 would push to 11. The generator should attach
    // a returns:{ 1 chip } so the reducer accepts.
    const moves = generateLegalMoves(state, 'p1');
    const take3 = moves.filter((m) => m.kind === 'TAKE_3');
    expect(take3.length).toBeGreaterThan(0);
    for (const m of take3) {
      const r = apply(state, m, 'p1');
      expect(r.ok).toBe(true);
    }
  });
});

// --- Heuristic -----------------------------------------------------------

describe('evaluate (heuristic)', () => {
  it('prefers having more points', () => {
    const base = freshGame();
    const fakeCard: Card = {
      id: 'fake-points',
      tier: 3,
      bonus: 'diamond',
      points: 5,
      cost: {},
    };
    const withPoints: GameState = {
      ...base,
      players: [{ ...base.players[0]!, bought: [fakeCard] }, base.players[1]!],
    };
    expect(evaluate(withPoints, 'p1')).toBeGreaterThan(evaluate(base, 'p1'));
  });

  it('prefers more bonus cards (engine value)', () => {
    const base = freshGame();
    const fakeBonus: Card = {
      id: 'fake-bonus',
      tier: 1,
      bonus: 'diamond',
      points: 0,
      cost: {},
    };
    const withBonus: GameState = {
      ...base,
      players: [{ ...base.players[0]!, bought: [fakeBonus] }, base.players[1]!],
    };
    expect(evaluate(withBonus, 'p1')).toBeGreaterThan(evaluate(base, 'p1'));
  });

  it('values proximity to a noble', () => {
    const base = freshGame();
    // Set up p1 with cards matching part of a noble's requirement.
    const noble = ALL_NOBLES.find((n) => n.id === 'n-7')!; // 4 diamond + 4 sapphire
    const diamondCards = ALL_CARDS.filter((c) => c.bonus === 'diamond').slice(0, 3);
    const stateWithProgress: GameState = {
      ...base,
      players: [{ ...base.players[0]!, bought: diamondCards }, base.players[1]!],
      nobles: [noble],
    };
    const stateWithoutNoble: GameState = {
      ...base,
      players: [{ ...base.players[0]!, bought: diamondCards }, base.players[1]!],
      nobles: [],
    };
    // Same hand, but only one has a relevant noble to chase.
    expect(evaluate(stateWithProgress, 'p1')).toBeGreaterThan(
      evaluate(stateWithoutNoble, 'p1'),
    );
  });

  it('penalizes opponents near victory', () => {
    const base = freshGame();
    const bigCard: Card = {
      id: 'fake-big',
      tier: 3,
      bonus: 'diamond',
      points: 14,
      cost: {},
    };
    const opponentClose: GameState = {
      ...base,
      players: [base.players[0]!, { ...base.players[1]!, bought: [bigCard] }],
    };
    // Same p1 state, but in `opponentClose` Bob has 14 points.
    expect(evaluate(opponentClose, 'p1')).toBeLessThan(evaluate(base, 'p1'));
  });
});

// --- Integration: bot vs bot --------------------------------------------

/** Play one full game with two bots; return final state. */
function playGame(
  seedGame: number,
  botA: Bot,
  botB: Bot,
  maxTurns = 400,
): GameState {
  let state = setupGame({ seed: seedGame, players: PLAYERS_2 });
  let safety = 0;
  while (!state.gameOver && safety < maxTurns) {
    const currentId = state.players[state.currentPlayer]!.id;
    const bot = currentId === 'p1' ? botA : botB;
    const action = bot.chooseAction(state, currentId);
    const result = apply(state, action, currentId);
    if (!result.ok) {
      throw new Error(
        `Bot ${bot.name} (${currentId}) produced illegal action: ${result.error}`,
      );
    }
    state = result.state;
    safety++;
  }
  return state;
}

describe('Bot integration', () => {
  it('greedy bot finishes games (no infinite loop)', () => {
    const result = playGame(1, createGreedyBot(), createGreedyBot());
    expect(result.gameOver).toBe(true);
    expect(result.winner).not.toBeNull();
  });

  it('greedy bot beats random bot in a series', () => {
    // 10 games, alternating sides to control for first-move advantage.
    let greedyWins = 0;
    const N = 10;
    for (let i = 0; i < N; i++) {
      const greedy = createGreedyBot();
      const random = createRandomBot(i + 1);
      const finalState =
        i % 2 === 0
          ? playGame(100 + i, greedy, random)
          : playGame(100 + i, random, greedy);
      const greedyId = i % 2 === 0 ? 'p1' : 'p2';
      if (finalState.winner === greedyId) greedyWins++;
    }
    // Greedy should win clearly more often than random. Allow some variance.
    expect(greedyWins).toBeGreaterThanOrEqual(8);
  });

  it('greedy bot reaches the win threshold within a reasonable number of turns', () => {
    // Self-play. A typical Splendor game is ~25-35 turns per player.
    // We allow a generous ceiling so we test "terminates", not "is optimal".
    const result = playGame(42, createGreedyBot(), createGreedyBot(), 300);
    expect(result.gameOver).toBe(true);
    const winner = result.players.find((p) => p.id === result.winner)!;
    expect(playerPoints(winner)).toBeGreaterThanOrEqual(15);
    // Both players together usually take ~60-100 turns to finish.
    expect(result.turnNumber).toBeLessThan(250);
  });
});

// --- Re-export defaults for downstream consumers -------------------------
void DEFAULT_WEIGHTS;
