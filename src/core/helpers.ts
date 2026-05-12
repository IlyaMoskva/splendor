/**
 * Small pure helpers used by the reducer and the bot.
 * Everything here is referentially transparent.
 */

import type { ChipBag, ChipColor, Card, GemBag, Noble, Player } from './types';
import { CHIP_COLORS, GEM_COLORS } from './types';

// --- Chip bag arithmetic --------------------------------------------------

export function chipCount(bag: ChipBag, color: ChipColor): number {
  return bag[color] ?? 0;
}

export function totalChips(bag: ChipBag): number {
  let n = 0;
  for (const c of CHIP_COLORS) n += chipCount(bag, c);
  return n;
}

export function addChips(a: ChipBag, b: ChipBag): ChipBag {
  const out: ChipBag = { ...a };
  for (const c of CHIP_COLORS) {
    const sum = chipCount(out, c) + chipCount(b, c);
    if (sum !== 0) out[c] = sum;
    else delete out[c];
  }
  return out;
}

export function subChips(a: ChipBag, b: ChipBag): ChipBag {
  const out: ChipBag = { ...a };
  for (const c of CHIP_COLORS) {
    const diff = chipCount(out, c) - chipCount(b, c);
    if (diff !== 0) out[c] = diff;
    else delete out[c];
  }
  return out;
}

/** True iff every entry in `b` is ≤ the corresponding entry in `a`. */
export function bagContains(a: ChipBag, b: ChipBag): boolean {
  for (const c of CHIP_COLORS) {
    if (chipCount(b, c) > chipCount(a, c)) return false;
  }
  return true;
}

// --- Discounts & payment --------------------------------------------------

/** A player's permanent discount equals the count of bought cards per bonus color. */
export function discountOf(player: Player): GemBag {
  const out: GemBag = {};
  for (const card of player.bought) {
    out[card.bonus] = (out[card.bonus] ?? 0) + 1;
  }
  return out;
}

/**
 * Effective cost of a card for a player after applying their discounts.
 * Negative entries are clamped to zero (cards cannot give chips back).
 */
export function effectiveCost(card: Card, discount: GemBag): GemBag {
  const out: GemBag = {};
  for (const color of GEM_COLORS) {
    const need = (card.cost[color] ?? 0) - (discount[color] ?? 0);
    if (need > 0) out[color] = need;
  }
  return out;
}

/**
 * Can `player` afford `card`? Returns the minimum gold required if yes,
 * or null if no payment combination works.
 *
 * Strategy: for each gem color, if the player has fewer chips of that color
 * than the discounted cost requires, the shortfall must come from gold.
 * The player must have at least `sum(shortfalls)` gold chips.
 */
export function affordability(
  player: Player,
  card: Card,
): { goldNeeded: number; payment: ChipBag } | null {
  const discount = discountOf(player);
  const need = effectiveCost(card, discount);

  let goldNeeded = 0;
  const payment: ChipBag = {};

  for (const color of GEM_COLORS) {
    const required = need[color] ?? 0;
    if (required === 0) continue;
    const have = player.chips[color] ?? 0;
    if (have >= required) {
      payment[color] = required;
    } else {
      payment[color] = have;
      goldNeeded += required - have;
    }
  }

  const goldHave = player.chips.gold ?? 0;
  if (goldNeeded > goldHave) return null;
  if (goldNeeded > 0) payment.gold = goldNeeded;
  return { goldNeeded, payment };
}

// --- Player scoring -------------------------------------------------------

export function playerPoints(player: Player): number {
  let pts = 0;
  for (const card of player.bought) pts += card.points;
  for (const noble of player.nobles) pts += noble.points;
  return pts;
}

// --- Nobles ---------------------------------------------------------------

/** Does the player meet this noble's bonus-color requirement? */
export function qualifiesForNoble(player: Player, noble: Noble): boolean {
  const discount = discountOf(player);
  for (const color of GEM_COLORS) {
    if ((discount[color] ?? 0) < (noble.requirement[color] ?? 0)) return false;
  }
  return true;
}

/** All nobles in `nobles` that the player currently qualifies for. */
export function qualifyingNobles(player: Player, nobles: readonly Noble[]): Noble[] {
  return nobles.filter((n) => qualifiesForNoble(player, n));
}
