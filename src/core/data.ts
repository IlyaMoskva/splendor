/**
 * Splendor base game data: 90 development cards + 10 nobles.
 *
 * Cards are taken from the official Marc André / Space Cowboys ruleset.
 * Each card's id encodes tier + bonus color + index within that group,
 * so ids are stable across shuffles and easy to read in logs.
 *
 *   Color shorthand for ids: d=diamond, s=sapphire, e=emerald, r=ruby, o=onyx
 */

import type { Card, GemBag, Noble, Tier } from './types';

type CardSpec = {
  readonly tier: Tier;
  readonly bonus: Card['bonus'];
  readonly points: number;
  readonly cost: GemBag;
};

const COLOR_CODE: Record<Card['bonus'], string> = {
  diamond: 'd',
  sapphire: 's',
  emerald: 'e',
  ruby: 'r',
  onyx: 'o',
};

function buildCards(specs: readonly CardSpec[]): Card[] {
  // Numbering is per (tier, color) so that ids remain stable even if we
  // reorder this file.
  const counters: Record<string, number> = {};
  return specs.map((s) => {
    const key = `t${s.tier}-${COLOR_CODE[s.bonus]}`;
    const idx = (counters[key] ??= 0);
    counters[key]! += 1;
    return {
      id: `${key}-${idx}`,
      tier: s.tier,
      bonus: s.bonus,
      points: s.points,
      cost: s.cost,
    };
  });
}

// --- Tier 1 (40 cards) ----------------------------------------------------
// 8 cards per bonus color. Points: mostly 0, a few 1.

const TIER_1: readonly CardSpec[] = [
  // Diamond bonus
  { tier: 1, bonus: 'diamond', points: 0, cost: { sapphire: 1, emerald: 1, ruby: 1, onyx: 1 } },
  { tier: 1, bonus: 'diamond', points: 0, cost: { sapphire: 1, emerald: 2, ruby: 1, onyx: 1 } },
  { tier: 1, bonus: 'diamond', points: 0, cost: { sapphire: 2, emerald: 2, onyx: 1 } },
  { tier: 1, bonus: 'diamond', points: 0, cost: { emerald: 1, ruby: 3, onyx: 1 } },
  { tier: 1, bonus: 'diamond', points: 0, cost: { ruby: 2, onyx: 1 } },
  { tier: 1, bonus: 'diamond', points: 0, cost: { sapphire: 2, onyx: 2 } },
  { tier: 1, bonus: 'diamond', points: 0, cost: { emerald: 3 } },
  { tier: 1, bonus: 'diamond', points: 1, cost: { sapphire: 4 } },

  // Sapphire bonus
  { tier: 1, bonus: 'sapphire', points: 0, cost: { diamond: 1, emerald: 1, ruby: 1, onyx: 1 } },
  { tier: 1, bonus: 'sapphire', points: 0, cost: { diamond: 1, emerald: 1, ruby: 2, onyx: 1 } },
  { tier: 1, bonus: 'sapphire', points: 0, cost: { diamond: 1, emerald: 2, ruby: 2 } },
  { tier: 1, bonus: 'sapphire', points: 0, cost: { diamond: 1, onyx: 2 } },
  { tier: 1, bonus: 'sapphire', points: 0, cost: { sapphire: 0, emerald: 2, onyx: 2 } },
  { tier: 1, bonus: 'sapphire', points: 0, cost: { diamond: 3, sapphire: 1, onyx: 1 } },
  { tier: 1, bonus: 'sapphire', points: 0, cost: { onyx: 3 } },
  { tier: 1, bonus: 'sapphire', points: 1, cost: { ruby: 4 } },

  // Emerald bonus
  { tier: 1, bonus: 'emerald', points: 0, cost: { diamond: 1, sapphire: 1, ruby: 1, onyx: 1 } },
  { tier: 1, bonus: 'emerald', points: 0, cost: { diamond: 1, sapphire: 1, ruby: 1, onyx: 2 } },
  { tier: 1, bonus: 'emerald', points: 0, cost: { sapphire: 1, ruby: 2, onyx: 2 } },
  { tier: 1, bonus: 'emerald', points: 0, cost: { diamond: 2, sapphire: 1 } },
  { tier: 1, bonus: 'emerald', points: 0, cost: { sapphire: 2, ruby: 2 } },
  { tier: 1, bonus: 'emerald', points: 0, cost: { diamond: 1, ruby: 3, onyx: 1 } },
  { tier: 1, bonus: 'emerald', points: 0, cost: { ruby: 3 } },
  { tier: 1, bonus: 'emerald', points: 1, cost: { onyx: 4 } },

  // Ruby bonus
  { tier: 1, bonus: 'ruby', points: 0, cost: { diamond: 1, sapphire: 1, emerald: 1, onyx: 1 } },
  { tier: 1, bonus: 'ruby', points: 0, cost: { diamond: 2, sapphire: 1, emerald: 1, onyx: 1 } },
  { tier: 1, bonus: 'ruby', points: 0, cost: { diamond: 2, emerald: 1, onyx: 2 } },
  { tier: 1, bonus: 'ruby', points: 0, cost: { emerald: 2, onyx: 1 } },
  { tier: 1, bonus: 'ruby', points: 0, cost: { diamond: 1, sapphire: 0, onyx: 2 } },
  { tier: 1, bonus: 'ruby', points: 0, cost: { sapphire: 3, ruby: 1, onyx: 1 } },
  { tier: 1, bonus: 'ruby', points: 0, cost: { diamond: 3 } },
  { tier: 1, bonus: 'ruby', points: 1, cost: { diamond: 4 } },

  // Onyx bonus
  { tier: 1, bonus: 'onyx', points: 0, cost: { diamond: 1, sapphire: 1, emerald: 1, ruby: 1 } },
  { tier: 1, bonus: 'onyx', points: 0, cost: { diamond: 1, sapphire: 2, emerald: 1, ruby: 1 } },
  { tier: 1, bonus: 'onyx', points: 0, cost: { diamond: 2, sapphire: 2, emerald: 1 } },
  { tier: 1, bonus: 'onyx', points: 0, cost: { sapphire: 1, emerald: 3, ruby: 1 } },
  { tier: 1, bonus: 'onyx', points: 0, cost: { diamond: 2, emerald: 1 } },
  { tier: 1, bonus: 'onyx', points: 0, cost: { emerald: 2, ruby: 2 } },
  { tier: 1, bonus: 'onyx', points: 0, cost: { sapphire: 3 } },
  { tier: 1, bonus: 'onyx', points: 1, cost: { emerald: 4 } },
];

// --- Tier 2 (30 cards) ----------------------------------------------------
// 6 cards per bonus color. Points: 1, 2, or 3.

const TIER_2: readonly CardSpec[] = [
  // Diamond bonus
  { tier: 2, bonus: 'diamond', points: 1, cost: { emerald: 3, ruby: 2, onyx: 2 } },
  { tier: 2, bonus: 'diamond', points: 1, cost: { sapphire: 3, emerald: 3, onyx: 2 } },
  { tier: 2, bonus: 'diamond', points: 2, cost: { emerald: 1, ruby: 4, onyx: 2 } },
  { tier: 2, bonus: 'diamond', points: 2, cost: { ruby: 5, onyx: 3 } },
  { tier: 2, bonus: 'diamond', points: 2, cost: { diamond: 5 } },
  { tier: 2, bonus: 'diamond', points: 3, cost: { diamond: 6 } },

  // Sapphire bonus
  { tier: 2, bonus: 'sapphire', points: 1, cost: { sapphire: 2, emerald: 2, ruby: 3 } },
  { tier: 2, bonus: 'sapphire', points: 1, cost: { sapphire: 2, emerald: 3, onyx: 3 } },
  { tier: 2, bonus: 'sapphire', points: 2, cost: { sapphire: 5 } },
  { tier: 2, bonus: 'sapphire', points: 2, cost: { diamond: 5, sapphire: 3 } },
  { tier: 2, bonus: 'sapphire', points: 2, cost: { diamond: 2, ruby: 1, onyx: 4 } },
  { tier: 2, bonus: 'sapphire', points: 3, cost: { sapphire: 6 } },

  // Emerald bonus
  { tier: 2, bonus: 'emerald', points: 1, cost: { diamond: 3, emerald: 2, ruby: 3 } },
  { tier: 2, bonus: 'emerald', points: 1, cost: { diamond: 2, sapphire: 3, onyx: 2 } },
  { tier: 2, bonus: 'emerald', points: 2, cost: { diamond: 4, sapphire: 2, onyx: 1 } },
  { tier: 2, bonus: 'emerald', points: 2, cost: { emerald: 5, ruby: 3 } },
  { tier: 2, bonus: 'emerald', points: 2, cost: { emerald: 5 } },
  { tier: 2, bonus: 'emerald', points: 3, cost: { emerald: 6 } },

  // Ruby bonus
  { tier: 2, bonus: 'ruby', points: 1, cost: { diamond: 2, ruby: 2, onyx: 3 } },
  { tier: 2, bonus: 'ruby', points: 1, cost: { sapphire: 3, ruby: 2, onyx: 3 } },
  { tier: 2, bonus: 'ruby', points: 2, cost: { diamond: 1, sapphire: 4, emerald: 2 } },
  { tier: 2, bonus: 'ruby', points: 2, cost: { diamond: 3, onyx: 5 } },
  { tier: 2, bonus: 'ruby', points: 2, cost: { ruby: 5 } },
  { tier: 2, bonus: 'ruby', points: 3, cost: { ruby: 6 } },

  // Onyx bonus
  { tier: 2, bonus: 'onyx', points: 1, cost: { diamond: 3, sapphire: 2, emerald: 2 } },
  { tier: 2, bonus: 'onyx', points: 1, cost: { diamond: 3, emerald: 3, onyx: 2 } },
  { tier: 2, bonus: 'onyx', points: 2, cost: { diamond: 1, emerald: 4, ruby: 2 } },
  { tier: 2, bonus: 'onyx', points: 2, cost: { sapphire: 5, emerald: 3 } },
  { tier: 2, bonus: 'onyx', points: 2, cost: { onyx: 5 } },
  { tier: 2, bonus: 'onyx', points: 3, cost: { onyx: 6 } },
];

// --- Tier 3 (20 cards) ----------------------------------------------------
// 4 cards per bonus color. Points: 3, 4, or 5.

const TIER_3: readonly CardSpec[] = [
  // Diamond bonus
  { tier: 3, bonus: 'diamond', points: 3, cost: { sapphire: 3, emerald: 3, ruby: 5, onyx: 3 } },
  { tier: 3, bonus: 'diamond', points: 4, cost: { ruby: 7 } },
  { tier: 3, bonus: 'diamond', points: 4, cost: { diamond: 3, ruby: 6, onyx: 3 } },
  { tier: 3, bonus: 'diamond', points: 5, cost: { diamond: 3, ruby: 7 } },

  // Sapphire bonus
  { tier: 3, bonus: 'sapphire', points: 3, cost: { diamond: 3, emerald: 3, ruby: 3, onyx: 5 } },
  { tier: 3, bonus: 'sapphire', points: 4, cost: { onyx: 7 } },
  { tier: 3, bonus: 'sapphire', points: 4, cost: { sapphire: 3, ruby: 3, onyx: 6 } },
  { tier: 3, bonus: 'sapphire', points: 5, cost: { sapphire: 3, onyx: 7 } },

  // Emerald bonus
  { tier: 3, bonus: 'emerald', points: 3, cost: { diamond: 5, sapphire: 3, ruby: 3, onyx: 3 } },
  { tier: 3, bonus: 'emerald', points: 4, cost: { diamond: 7 } },
  { tier: 3, bonus: 'emerald', points: 4, cost: { diamond: 6, sapphire: 3, emerald: 3 } },
  { tier: 3, bonus: 'emerald', points: 5, cost: { diamond: 7, emerald: 3 } },

  // Ruby bonus
  { tier: 3, bonus: 'ruby', points: 3, cost: { diamond: 3, sapphire: 5, emerald: 3, onyx: 3 } },
  { tier: 3, bonus: 'ruby', points: 4, cost: { sapphire: 7 } },
  { tier: 3, bonus: 'ruby', points: 4, cost: { sapphire: 6, emerald: 3, ruby: 3 } },
  { tier: 3, bonus: 'ruby', points: 5, cost: { sapphire: 7, ruby: 3 } },

  // Onyx bonus
  { tier: 3, bonus: 'onyx', points: 3, cost: { diamond: 3, sapphire: 3, emerald: 5, ruby: 3 } },
  { tier: 3, bonus: 'onyx', points: 4, cost: { emerald: 7 } },
  { tier: 3, bonus: 'onyx', points: 4, cost: { emerald: 6, ruby: 3, onyx: 3 } },
  { tier: 3, bonus: 'onyx', points: 5, cost: { emerald: 7, onyx: 3 } },
];

export const ALL_CARDS: readonly Card[] = [
  ...buildCards(TIER_1),
  ...buildCards(TIER_2),
  ...buildCards(TIER_3),
];

export const CARDS_BY_TIER: Record<Tier, Card[]> = {
  1: ALL_CARDS.filter((c) => c.tier === 1),
  2: ALL_CARDS.filter((c) => c.tier === 2),
  3: ALL_CARDS.filter((c) => c.tier === 3),
};

// --- Nobles (10 in the base game; we use 1 + player_count per game) -------

export const ALL_NOBLES: readonly Noble[] = [
  { id: 'n-0', points: 3, requirement: { diamond: 3, sapphire: 3, emerald: 3 } },
  { id: 'n-1', points: 3, requirement: { sapphire: 3, emerald: 3, ruby: 3 } },
  { id: 'n-2', points: 3, requirement: { emerald: 3, ruby: 3, onyx: 3 } },
  { id: 'n-3', points: 3, requirement: { diamond: 3, ruby: 3, onyx: 3 } },
  { id: 'n-4', points: 3, requirement: { diamond: 3, sapphire: 3, onyx: 3 } },
  { id: 'n-5', points: 3, requirement: { ruby: 4, onyx: 4 } },
  { id: 'n-6', points: 3, requirement: { diamond: 4, onyx: 4 } },
  { id: 'n-7', points: 3, requirement: { diamond: 4, sapphire: 4 } },
  { id: 'n-8', points: 3, requirement: { sapphire: 4, emerald: 4 } },
  { id: 'n-9', points: 3, requirement: { emerald: 4, ruby: 4 } },
];
