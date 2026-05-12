/**
 * Bot interface and implementations.
 *
 * All bots:
 *   - take a (state, playerId) pair,
 *   - return an Action that the reducer will accept,
 *   - never mutate the state.
 *
 * The greedy bot evaluates every legal move and picks the highest-scoring
 * successor state. Despite its name it's not actually short-sighted: the
 * heuristic already values long-term assets (bonus engine, noble proximity).
 *
 * Tiebreaks deterministically by action kind, so test outcomes are stable.
 */

import { apply } from '../core/reducer';
import type { Action, GameState } from '../core/types';
import { generateLegalMoves } from './moves';
import { DEFAULT_WEIGHTS, EvalWeights, evaluate } from './heuristic';

export interface Bot {
  chooseAction(state: GameState, playerId: string): Action;
  /** Optional human-readable name for the UI. */
  readonly name: string;
}

/**
 * Greedy bot.
 *
 * Strategy:
 *   1. Generate all legal actions.
 *   2. For each: apply it, evaluate the resulting state from our POV.
 *   3. Pick the highest score.
 *   4. Ties broken by stable order from generateLegalMoves.
 *
 * Complexity: ~30-100 moves per turn × O(state.size) evaluation = sub-millisecond.
 */
export function createGreedyBot(weights: EvalWeights = DEFAULT_WEIGHTS): Bot {
  return {
    name: 'Greedy',
    chooseAction(state: GameState, playerId: string): Action {
      const moves = generateLegalMoves(state, playerId);
      if (moves.length === 0) {
        // Should never happen in a normal game — TAKE_3 with empty supply is
        // still legal as a "take fewer" variant, but we error out for safety.
        throw new Error(`No legal moves for ${playerId}`);
      }

      let bestAction = moves[0]!;
      let bestScore = -Infinity;
      for (const move of moves) {
        const result = apply(state, move, playerId);
        if (!result.ok) continue; // shouldn't happen, but defensive
        const score = evaluate(result.state, playerId, weights);
        if (score > bestScore) {
          bestScore = score;
          bestAction = move;
        }
      }
      return bestAction;
    },
  };
}

/**
 * Random bot — useful as a baseline for evaluating the greedy bot's strength
 * in tests. Plays legal moves uniformly at random.
 */
export function createRandomBot(rngSeed = 1): Bot {
  let state = rngSeed >>> 0;
  if (state === 0) state = 0x9e3779b9;
  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    name: 'Random',
    chooseAction(state: GameState, playerId: string): Action {
      const moves = generateLegalMoves(state, playerId);
      if (moves.length === 0) throw new Error(`No legal moves for ${playerId}`);
      return moves[Math.floor(next() * moves.length)]!;
    },
  };
}
