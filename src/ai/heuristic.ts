/**
 * Heuristic state evaluation.
 *
 * Returns a score for `playerId` from THEIR perspective. Higher is better.
 * The number isn't bounded; only relative comparisons matter.
 *
 * Components, in rough priority order:
 *   1. Prestige points already secured        (HEAVY — closest to winning)
 *   2. Bonus cards owned (engine)             (decays as game ends)
 *   3. Progress toward a noble                (3 free points each)
 *   4. Chip economy                           (avoid hoarding to the cap)
 *   5. Reserved high-value cards              (deals locked in)
 *   6. Opponent-proximity penalty             (if rivals are about to win)
 *
 * Weights were tuned by hand against the heuristic itself; the goal is a
 * bot that plays "like a thoughtful new player" — competent but beatable.
 */

import { CONFIG } from '../core/setup';
import {
  affordability,
  discountOf,
  playerPoints,
} from '../core/helpers';
import type { Card, GameState, Noble, Player } from '../core/types';
import { GEM_COLORS } from '../core/types';

export interface EvalWeights {
  points: number;
  bonus: number;
  nobleProgress: number;
  chipEconomy: number;
  reservedDeal: number;
  threatPenalty: number;
  cardPointPotential: number;
}

export const DEFAULT_WEIGHTS: EvalWeights = {
  points: 100,
  bonus: 14,
  nobleProgress: 8,
  chipEconomy: 1.2,
  reservedDeal: 4,
  threatPenalty: 12,
  cardPointPotential: 2.5,
};

export function evaluate(
  state: GameState,
  playerId: string,
  weights: EvalWeights = DEFAULT_WEIGHTS,
): number {
  const me = state.players.find((p) => p.id === playerId);
  if (!me) return 0;

  // Terminal: if game is over, return a huge swing for win/loss.
  if (state.gameOver) {
    return state.winner === playerId ? 100_000 : -100_000;
  }

  // Near-victory: if we already hit 15 points the trigger has fired; that's
  // a strong position even before the round ends.
  const myPoints = playerPoints(me);
  let score = myPoints * weights.points;

  // Bonus count (engine), with diminishing returns: a 6th card of the same
  // color rarely matters since costs cap at 7. We use sqrt to taper.
  const discount = discountOf(me);
  let bonusScore = 0;
  for (const color of GEM_COLORS) {
    const n = discount[color] ?? 0;
    bonusScore += Math.sqrt(n);
  }
  score += bonusScore * weights.bonus;

  // Noble progress: for each available noble, how close are we?
  // Score = sum over nobles of (matched colors / total required colors).
  // Reaching it fully gives +3 prestige; near-misses are still valuable.
  let nobleScore = 0;
  for (const noble of state.nobles) {
    nobleScore += nobleProximity(me, noble);
  }
  score += nobleScore * weights.nobleProgress;

  // Chip economy: small bonus per chip held, but with a soft cap. The hand
  // limit is 10; holding 10 is wasted potential. We reward roughly 4–6 chips.
  const chipCount = totalChips(me);
  // Penalize being at the cap; reward being at the sweet spot.
  const chipScore =
    chipCount <= 6
      ? chipCount
      : chipCount <= 8
        ? 6 + (chipCount - 6) * 0.4
        : 6 + 0.8 - (chipCount - 8) * 0.6;
  score += chipScore * weights.chipEconomy;

  // Reserved cards: each reserved card you can already afford is essentially
  // banked points; even unaffordable ones are slightly valuable as denials.
  let reservedScore = 0;
  for (const card of me.reserved) {
    if (affordability(me, card)) reservedScore += 1.5 + card.points;
    else reservedScore += 0.5 + card.points * 0.4;
  }
  score += reservedScore * weights.reservedDeal;

  // Card-point potential on the table: if there's a 5-point card sitting in
  // tier 3 that we're close to affording, give us credit for the option.
  let potential = 0;
  for (const tier of [1, 2, 3] as const) {
    for (const card of state.rows[tier]) {
      if (!card || card.points === 0) continue;
      const dist = costGap(me, card);
      // dist in [0, 20+]; 0 means we can buy now.
      potential += (card.points + 1) / (1 + dist * 0.6);
    }
  }
  score += potential * weights.cardPointPotential;

  // Threat: any opponent ahead of us in points reduces our score.
  let threat = 0;
  for (const opp of state.players) {
    if (opp.id === playerId) continue;
    const oppPoints = playerPoints(opp);
    if (oppPoints >= myPoints) {
      threat += (oppPoints - myPoints) * 0.8 + 0.3;
    }
    // Heavy penalty if any opponent is at the trigger threshold.
    if (oppPoints >= CONFIG.POINTS_TO_WIN - 2) threat += 4;
    if (oppPoints >= CONFIG.POINTS_TO_WIN) threat += 10;
  }
  score -= threat * weights.threatPenalty;

  return score;
}

// --- internals ------------------------------------------------------------

function totalChips(player: Player): number {
  let n = 0;
  for (const c of GEM_COLORS) n += player.chips[c] ?? 0;
  n += player.chips.gold ?? 0;
  return n;
}

/**
 * Fraction of the noble's requirement we've already covered.
 * 1.0 = qualified now. Linear partial credit.
 */
function nobleProximity(player: Player, noble: Noble): number {
  const discount = discountOf(player);
  let needed = 0;
  let have = 0;
  for (const color of GEM_COLORS) {
    const req = noble.requirement[color] ?? 0;
    needed += req;
    have += Math.min(req, discount[color] ?? 0);
  }
  if (needed === 0) return 0;
  return have / needed;
}

/**
 * Distance (in "missing gems") between this player and being able to buy
 * `card`. Counts chip + gold availability against the discounted cost.
 * Returns 0 if affordable now.
 */
function costGap(player: Player, card: Card): number {
  const aff = affordability(player, card);
  if (aff) return 0;
  // Compute total shortfall ignoring gold.
  const discount = discountOf(player);
  let shortfall = 0;
  for (const color of GEM_COLORS) {
    const need = (card.cost[color] ?? 0) - (discount[color] ?? 0);
    if (need <= 0) continue;
    const have = player.chips[color] ?? 0;
    if (have < need) shortfall += need - have;
  }
  const gold = player.chips.gold ?? 0;
  return Math.max(0, shortfall - gold);
}

/** Convenience exports for tests. */
export const _internals = { nobleProximity, costGap };
