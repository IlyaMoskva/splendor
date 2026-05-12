/**
 * Legal move generation.
 *
 * Given a state and a player, enumerate every legal Action. The bot scores
 * each one with the heuristic and picks the highest.
 *
 * For TAKE_3 / TAKE_2 we generate the action WITHOUT a `returns` field;
 * if the resulting hand would exceed 10 chips, we compute the best chips
 * to return as a follow-up (least-valuable colors first, with gold protected).
 */

import { apply } from '../core/reducer';
import { CONFIG } from '../core/setup';
import { affordability } from '../core/helpers';
import type { Action, ChipBag, GameState, GemColor, Player, Tier } from '../core/types';
import { GEM_COLORS } from '../core/types';

const TIERS: readonly Tier[] = [1, 2, 3] as const;

export function generateLegalMoves(state: GameState, playerId: string): Action[] {
  const playerIndex = state.players.findIndex((p) => p.id === playerId);
  if (playerIndex === -1 || playerIndex !== state.currentPlayer) return [];

  const player = state.players[playerIndex]!;
  const out: Action[] = [];

  // --- BUY actions ---
  // Row cards
  for (const tier of TIERS) {
    const row = state.rows[tier];
    for (let i = 0; i < row.length; i++) {
      const card = row[i];
      if (!card) continue;
      if (affordability(player, card) !== null) {
        // We may also need to specify nobleChoice; only one will work if multiple
        // qualify, but for the bot we'll let the heuristic try the first match
        // and rely on the reducer to error out if ambiguous. To keep things
        // simple we generate the action with each candidate index when needed.
        out.push(...withNobleChoices(state, player, card, {
          kind: 'BUY',
          source: { from: 'row', tier, index: i },
        }));
      }
    }
  }

  // Reserved cards
  for (const card of player.reserved) {
    if (affordability(player, card) !== null) {
      out.push(...withNobleChoices(state, player, card, {
        kind: 'BUY',
        source: { from: 'reserve', cardId: card.id },
      }));
    }
  }

  // --- RESERVE actions (only if reserve slot available) ---
  if (player.reserved.length < CONFIG.RESERVE_LIMIT) {
    for (const tier of TIERS) {
      // Reserve from row
      const row = state.rows[tier];
      for (let i = 0; i < row.length; i++) {
        if (row[i] === null) continue;
        const action: Action = { kind: 'RESERVE', source: { from: 'row', tier, index: i } };
        out.push(addReturnsIfNeeded(state, player, action));
      }
      // Reserve blind from deck
      if (state.decks[tier].length > 0) {
        const action: Action = { kind: 'RESERVE', source: { from: 'deck', tier } };
        out.push(addReturnsIfNeeded(state, player, action));
      }
    }
  }

  // --- TAKE_3 actions ---
  // Enumerate all combinations of 3 distinct colors with at least 1 in supply.
  const availableForThree = GEM_COLORS.filter((c) => (state.chips[c] ?? 0) > 0);
  if (availableForThree.length >= 3) {
    for (let i = 0; i < availableForThree.length; i++) {
      for (let j = i + 1; j < availableForThree.length; j++) {
        for (let k = j + 1; k < availableForThree.length; k++) {
          const colors: [GemColor, GemColor, GemColor] = [
            availableForThree[i]!,
            availableForThree[j]!,
            availableForThree[k]!,
          ];
          const action: Action = { kind: 'TAKE_3', colors };
          out.push(addReturnsIfNeeded(state, player, action));
        }
      }
    }
  } else if (availableForThree.length === 2) {
    // TAKE_FEWER: 1 of each of the 2 available, or 1 of one of them.
    out.push(
      addReturnsIfNeeded(state, player, {
        kind: 'TAKE_FEWER',
        colors: [...availableForThree],
      }),
    );
    for (const c of availableForThree) {
      out.push(
        addReturnsIfNeeded(state, player, { kind: 'TAKE_FEWER', colors: [c] }),
      );
    }
  } else if (availableForThree.length === 1) {
    out.push(
      addReturnsIfNeeded(state, player, {
        kind: 'TAKE_FEWER',
        colors: [availableForThree[0]!],
      }),
    );
  }

  // --- TAKE_2 actions ---
  for (const color of GEM_COLORS) {
    if ((state.chips[color] ?? 0) >= CONFIG.TAKE_TWO_MIN_SUPPLY) {
      const action: Action = { kind: 'TAKE_2', color };
      out.push(addReturnsIfNeeded(state, player, action));
    }
  }

  // --- PASS (last resort) ---
  // Only add if no other action is possible. We check by seeing whether the
  // out list (before filtering) is empty.
  // We do a quick PASS validity check by calling apply with it.
  if (out.length === 0) {
    out.push({ kind: 'PASS' });
  }

  // Filter to only actions that the reducer accepts. This catches edge cases
  // (e.g. RESERVE that requires returns we computed wrong).
  return out.filter((a) => apply(state, a, playerId).ok);
}

/**
 * If applying `action` would push the player past the 10-chip hand limit,
 * attach a `returns` bag that drops the lowest-value chips first.
 *
 * Heuristic: discard order is gem colors with the largest holdings (and least
 * useful for upcoming purchases). For the bot we use a simple rule: discard
 * the most-held non-gold color first. Gold is always kept.
 */
function addReturnsIfNeeded(state: GameState, player: Player, action: Action): Action {
  // Compute hand size after the action's gains.
  let gained: ChipBag = {};
  switch (action.kind) {
    case 'TAKE_3':
      for (const c of action.colors) gained[c] = (gained[c] ?? 0) + 1;
      break;
    case 'TAKE_2':
      gained[action.color] = 2;
      break;
    case 'TAKE_FEWER':
      for (const c of action.colors) gained[c] = (gained[c] ?? 0) + 1;
      break;
    case 'RESERVE':
      if ((state.chips.gold ?? 0) > 0) gained.gold = 1;
      break;
    case 'BUY':
    case 'PASS':
      return action; // no chip gain
  }

  let total = 0;
  for (const c of [...GEM_COLORS, 'gold'] as const) {
    total += (player.chips[c] ?? 0) + (gained[c] ?? 0);
  }
  if (total <= CONFIG.CHIP_HAND_LIMIT) return action;

  const overflow = total - CONFIG.CHIP_HAND_LIMIT;
  // Build a "post-take" bag and discard from it.
  const afterTake: ChipBag = { ...player.chips };
  for (const c of [...GEM_COLORS, 'gold'] as const) {
    const sum = (afterTake[c] ?? 0) + (gained[c] ?? 0);
    if (sum > 0) afterTake[c] = sum;
  }

  // Discard preference: most-held gem color first, gold absolutely last.
  const returns: ChipBag = {};
  let remaining = overflow;
  // Sort gems by holdings, descending.
  const gemsByHoldings = [...GEM_COLORS].sort(
    (a, b) => (afterTake[b] ?? 0) - (afterTake[a] ?? 0),
  );
  for (const color of gemsByHoldings) {
    if (remaining === 0) break;
    const have = afterTake[color] ?? 0;
    if (have === 0) continue;
    const take = Math.min(have, remaining);
    returns[color] = take;
    remaining -= take;
  }
  // If still overflow, dip into gold (rare).
  if (remaining > 0 && (afterTake.gold ?? 0) > 0) {
    returns.gold = Math.min(afterTake.gold ?? 0, remaining);
    remaining -= returns.gold;
  }

  if (
    action.kind === 'TAKE_3' ||
    action.kind === 'TAKE_2' ||
    action.kind === 'TAKE_FEWER' ||
    action.kind === 'RESERVE'
  ) {
    return { ...action, returns };
  }
  return action;
}

/**
 * If purchasing this card would qualify for ≥2 nobles, expand into one action
 * per qualifying noble (the bot will score each option and pick).
 *
 * Almost all the time this returns just `[baseAction]` since multi-noble
 * qualification is rare.
 */
function withNobleChoices(
  state: GameState,
  player: Player,
  card: Parameters<typeof affordability>[1],
  baseAction: Action,
): Action[] {
  // Quickly simulate purchase to see how many nobles qualify.
  // We don't need full simulation here — just count nobles whose requirement
  // is met by player.bought + card.bonus.
  const discountAfter: Partial<Record<GemColor, number>> = {};
  for (const b of player.bought) {
    discountAfter[b.bonus] = (discountAfter[b.bonus] ?? 0) + 1;
  }
  discountAfter[card.bonus] = (discountAfter[card.bonus] ?? 0) + 1;

  const qualifyingIndices: number[] = [];
  for (let i = 0; i < state.nobles.length; i++) {
    const noble = state.nobles[i]!;
    let ok = true;
    for (const color of GEM_COLORS) {
      if ((discountAfter[color] ?? 0) < (noble.requirement[color] ?? 0)) {
        ok = false;
        break;
      }
    }
    if (ok) qualifyingIndices.push(i);
  }

  if (qualifyingIndices.length <= 1) return [baseAction];
  // Expand into one variant per qualifying noble.
  if (baseAction.kind !== 'BUY') return [baseAction];
  return qualifyingIndices.map((idx) => ({ ...baseAction, nobleChoice: idx }));
}
