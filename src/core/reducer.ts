/**
 * Pure game reducer.
 *
 *   apply(state, action, playerId) -> { ok: true, state } | { ok: false, error }
 *
 * The reducer NEVER mutates the input. It validates the action against current
 * rules and either returns a new state or a structured error explaining why
 * the move was illegal. The caller (host) decides what to do with errors
 * (typically: ignore + tell the offending client).
 */

import { CONFIG } from './setup';
import type {
  Action,
  BuyAction,
  Card,
  ChipBag,
  GameState,
  Noble,
  Player,
  ReserveAction,
  TakeFewerAction,
  TakeThreeAction,
  TakeTwoAction,
} from './types';
import { GEM_COLORS } from './types';
import {
  addChips,
  affordability,
  bagContains,
  chipCount,
  discountOf,
  playerPoints,
  qualifyingNobles,
  subChips,
  totalChips,
} from './helpers';

export type ApplyResult =
  | { readonly ok: true; readonly state: GameState }
  | { readonly ok: false; readonly error: string };

/** Apply an action submitted by `playerId`. */
export function apply(state: GameState, action: Action, playerId: string): ApplyResult {
  if (state.gameOver) return fail('Game is already over');

  const current = state.players[state.currentPlayer];
  if (!current) return fail('Invalid current player index');
  if (current.id !== playerId) {
    return fail(`Not ${playerId}'s turn (current: ${current.id})`);
  }

  switch (action.kind) {
    case 'TAKE_3':
      return applyTakeThree(state, action, current);
    case 'TAKE_2':
      return applyTakeTwo(state, action, current);
    case 'TAKE_FEWER':
      return applyTakeFewer(state, action, current);
    case 'RESERVE':
      return applyReserve(state, action, current);
    case 'BUY':
      return applyBuy(state, action, current);
    case 'PASS':
      return applyPass(state, current);
  }
}

// --- PASS ----------------------------------------------------------------

function applyPass(state: GameState, player: Player): ApplyResult {
  // PASS is only legal if no other action is possible:
  //  - supply has 0 chips of every gem color (can't take)
  //  - reserve is full (can't reserve)
  //  - no affordable card is on the row or in our reserve
  const supplyEmpty = GEM_COLORS.every((c) => (state.chips[c] ?? 0) === 0);
  const reserveFull = player.reserved.length >= CONFIG.RESERVE_LIMIT;
  const noDeck =
    state.decks[1].length === 0 && state.decks[2].length === 0 && state.decks[3].length === 0;
  const allRowsEmpty =
    state.rows[1].every((c) => c === null) &&
    state.rows[2].every((c) => c === null) &&
    state.rows[3].every((c) => c === null);

  let canBuy = false;
  for (const tier of [1, 2, 3] as const) {
    for (const card of state.rows[tier]) {
      if (card && affordability(player, card)) {
        canBuy = true;
        break;
      }
    }
    if (canBuy) break;
  }
  if (!canBuy) {
    for (const card of player.reserved) {
      if (affordability(player, card)) {
        canBuy = true;
        break;
      }
    }
  }

  const canReserve = !reserveFull && (!noDeck || !allRowsEmpty);

  if (!supplyEmpty || canBuy || canReserve) {
    return fail('PASS is illegal: another action is still possible');
  }

  return advance(state, replacePlayer(state, player), {});
}

// --- TAKE_FEWER ----------------------------------------------------------
// Only legal when the supply has fewer than 3 non-empty gem colors.

function applyTakeFewer(
  state: GameState,
  action: TakeFewerAction,
  player: Player,
): ApplyResult {
  const available = GEM_COLORS.filter((c) => (state.chips[c] ?? 0) > 0);
  if (available.length >= 3) {
    return fail('TAKE_FEWER illegal: 3 distinct colors are available — use TAKE_3');
  }
  if (action.colors.length === 0 || action.colors.length > 2) {
    return fail('TAKE_FEWER must take 1 or 2 chips');
  }
  if (action.colors.length > available.length) {
    return fail(`TAKE_FEWER: only ${available.length} color(s) available`);
  }
  // Must be distinct colors, all non-empty in supply.
  const distinct = new Set(action.colors);
  if (distinct.size !== action.colors.length) {
    return fail('TAKE_FEWER colors must be distinct');
  }
  for (const c of action.colors) {
    if (!GEM_COLORS.includes(c)) return fail(`Invalid gem color: ${c}`);
    if (chipCount(state.chips, c) < 1) return fail(`No ${c} chips in supply`);
  }

  const gained: ChipBag = {};
  for (const c of action.colors) gained[c] = 1;
  return finalizeChipTake(state, player, gained, action.returns);
}

// --- TAKE_3 ---------------------------------------------------------------

function applyTakeThree(
  state: GameState,
  action: TakeThreeAction,
  player: Player,
): ApplyResult {
  const colors = action.colors;
  // Must be exactly 3 distinct gem colors.
  const distinct = new Set(colors);
  if (distinct.size !== 3) return fail('TAKE_3 requires 3 distinct colors');
  for (const c of colors) {
    if (!GEM_COLORS.includes(c)) return fail(`Invalid gem color: ${c}`);
    if (chipCount(state.chips, c) < 1) return fail(`No ${c} chips left in supply`);
  }

  const gained: ChipBag = {};
  for (const c of colors) gained[c] = (gained[c] ?? 0) + 1;

  return finalizeChipTake(state, player, gained, action.returns);
}

// --- TAKE_2 ---------------------------------------------------------------

function applyTakeTwo(
  state: GameState,
  action: TakeTwoAction,
  player: Player,
): ApplyResult {
  if (!GEM_COLORS.includes(action.color)) {
    return fail(`Invalid gem color: ${action.color}`);
  }
  if (chipCount(state.chips, action.color) < CONFIG.TAKE_TWO_MIN_SUPPLY) {
    return fail(
      `TAKE_2 requires ≥${CONFIG.TAKE_TWO_MIN_SUPPLY} ${action.color} chips in supply`,
    );
  }

  const gained: ChipBag = { [action.color]: 2 };
  return finalizeChipTake(state, player, gained, action.returns);
}

/**
 * Common path for both TAKE_3 and TAKE_2:
 *   - Player receives `gained` chips.
 *   - If holdings exceed 10, player must specify `returns` summing to the overflow.
 *   - Returns must come from the player's actual holdings AFTER receiving `gained`
 *     (you can return chips you just took).
 */
function finalizeChipTake(
  state: GameState,
  player: Player,
  gained: ChipBag,
  returns: ChipBag | undefined,
): ApplyResult {
  const afterTake = addChips(player.chips, gained);
  const overflow = totalChips(afterTake) - CONFIG.CHIP_HAND_LIMIT;
  const ret = returns ?? {};
  const retTotal = totalChips(ret);

  if (overflow > 0) {
    if (retTotal !== overflow) {
      return fail(
        `Must return exactly ${overflow} chip(s); got ${retTotal}`,
      );
    }
    if (!bagContains(afterTake, ret)) {
      return fail('Cannot return chips you do not hold');
    }
  } else if (retTotal > 0) {
    return fail('Returned chips but no overflow');
  }

  const newPlayerChips = subChips(afterTake, ret);
  // Supply: minus gained, plus returns.
  const newSupply = addChips(subChips(state.chips, gained), ret);

  return advance(state, replacePlayer(state, { ...player, chips: newPlayerChips }), {
    chips: newSupply,
  });
}

// --- RESERVE --------------------------------------------------------------

function applyReserve(
  state: GameState,
  action: ReserveAction,
  player: Player,
): ApplyResult {
  if (player.reserved.length >= CONFIG.RESERVE_LIMIT) {
    return fail(`Cannot hold more than ${CONFIG.RESERVE_LIMIT} reserved cards`);
  }

  let reservedCard: Card | null = null;
  let newRows = state.rows;
  let newDecks = state.decks;

  if (action.source.from === 'row') {
    const { tier, index } = action.source;
    const row = state.rows[tier];
    const card = row[index];
    if (!card) return fail(`No card at tier ${tier} index ${index}`);
    reservedCard = card;
    const refilled = state.decks[tier].length > 0 ? [...state.decks[tier]] : null;
    const replacement = refilled ? refilled.pop() ?? null : null;
    newRows = { ...state.rows, [tier]: replaceAt(row, index, replacement) };
    if (refilled) newDecks = { ...state.decks, [tier]: refilled };
  } else {
    const { tier } = action.source;
    const deck = state.decks[tier];
    if (deck.length === 0) return fail(`Deck for tier ${tier} is empty`);
    const newDeck = [...deck];
    reservedCard = newDeck.pop()!;
    newDecks = { ...state.decks, [tier]: newDeck };
  }

  // Player gains 1 gold if any remain in supply.
  const goldAvailable = (state.chips.gold ?? 0) > 0;
  const gained: ChipBag = goldAvailable ? { gold: 1 } : {};

  const afterTake = addChips(player.chips, gained);
  const overflow = totalChips(afterTake) - CONFIG.CHIP_HAND_LIMIT;
  const ret = action.returns ?? {};
  const retTotal = totalChips(ret);

  if (overflow > 0) {
    if (retTotal !== overflow) {
      return fail(`Must return exactly ${overflow} chip(s) after reserve; got ${retTotal}`);
    }
    if (!bagContains(afterTake, ret)) return fail('Cannot return chips you do not hold');
  } else if (retTotal > 0) {
    return fail('Returned chips but no overflow');
  }

  const newPlayerChips = subChips(afterTake, ret);
  const newSupply = addChips(subChips(state.chips, gained), ret);

  const newPlayer: Player = {
    ...player,
    chips: newPlayerChips,
    reserved: [...player.reserved, reservedCard],
  };

  return advance(state, replacePlayer(state, newPlayer), {
    chips: newSupply,
    rows: newRows,
    decks: newDecks,
  });
}

// --- BUY ------------------------------------------------------------------

function applyBuy(
  state: GameState,
  action: BuyAction,
  player: Player,
): ApplyResult {
  // Locate the card.
  let card: Card | null = null;
  let fromReserveIndex = -1;
  let newRows = state.rows;
  let newDecks = state.decks;

  if (action.source.from === 'row') {
    const { tier, index } = action.source;
    const c = state.rows[tier][index];
    if (!c) return fail(`No card at tier ${tier} index ${index}`);
    card = c;
  } else {
    const { cardId } = action.source;
    fromReserveIndex = player.reserved.findIndex((c) => c.id === cardId);
    if (fromReserveIndex === -1) return fail(`Card ${cardId} not in reserve`);
    card = player.reserved[fromReserveIndex]!;
  }

  // Compute payment.
  const afford = affordability(player, card);
  if (!afford) return fail(`Cannot afford card ${card.id}`);

  // Honor explicit goldSpent only if it matches what's required.
  // (Splendor allows overpaying gold if you want, but that wastes value;
  // we strictly require the optimal payment to keep the protocol simple.)
  if (action.goldSpent !== undefined && action.goldSpent !== afford.goldNeeded) {
    return fail(
      `goldSpent=${action.goldSpent} doesn't match required ${afford.goldNeeded}`,
    );
  }

  // Pay chips: player loses `payment`, supply gains them.
  const newPlayerChips = subChips(player.chips, afford.payment);
  const newSupply = addChips(state.chips, afford.payment);

  // Remove card from its source and refill row if applicable.
  let newReserved = player.reserved;
  if (action.source.from === 'row') {
    const tier = action.source.tier;
    const refilled = state.decks[tier].length > 0 ? [...state.decks[tier]] : null;
    const replacement = refilled ? refilled.pop() ?? null : null;
    newRows = {
      ...state.rows,
      [tier]: replaceAt(state.rows[tier], action.source.index, replacement),
    };
    if (refilled) newDecks = { ...state.decks, [tier]: refilled };
  } else {
    newReserved = [
      ...player.reserved.slice(0, fromReserveIndex),
      ...player.reserved.slice(fromReserveIndex + 1),
    ];
  }

  let newPlayer: Player = {
    ...player,
    chips: newPlayerChips,
    reserved: newReserved,
    bought: [...player.bought, card],
  };

  // Noble visit (if any qualify after this purchase).
  const stateAfterBuy: GameState = {
    ...state,
    players: state.players.map((p) => (p.id === newPlayer.id ? newPlayer : p)),
    chips: newSupply,
    rows: newRows,
    decks: newDecks,
  };
  const qualifying = qualifyingNobles(newPlayer, stateAfterBuy.nobles);
  let nobles = stateAfterBuy.nobles;
  if (qualifying.length > 0) {
    let chosen: Noble;
    if (qualifying.length === 1) {
      chosen = qualifying[0]!;
    } else {
      // Multiple options — player must have picked one.
      const idx = action.nobleChoice;
      if (idx === undefined) return fail('Multiple nobles qualify; nobleChoice required');
      const candidate = stateAfterBuy.nobles[idx];
      if (!candidate || !qualifying.includes(candidate)) {
        return fail(`Invalid nobleChoice ${idx}`);
      }
      chosen = candidate;
    }
    newPlayer = { ...newPlayer, nobles: [...newPlayer.nobles, chosen] };
    nobles = nobles.filter((n) => n.id !== chosen.id);
  }

  return advance(state, replacePlayer(state, newPlayer), {
    chips: newSupply,
    rows: newRows,
    decks: newDecks,
    nobles,
  });
}

// --- Turn advancement & end-of-game ---------------------------------------

function advance(
  prev: GameState,
  newPlayers: Player[],
  patch: Partial<GameState>,
): ApplyResult {
  const justPlayed = prev.players[prev.currentPlayer]!;
  const updatedJustPlayed = newPlayers[prev.currentPlayer]!;

  // If this player just reached the threshold, arm the last-round trigger.
  let lastRoundTriggeredBy = prev.lastRoundTriggeredBy;
  if (
    lastRoundTriggeredBy === null &&
    playerPoints(updatedJustPlayed) >= CONFIG.POINTS_TO_WIN
  ) {
    lastRoundTriggeredBy = justPlayed.id;
  }

  const nextPlayerIndex = (prev.currentPlayer + 1) % prev.players.length;

  // Game ends when we wrap around back to the trigger player AND they've taken
  // their final turn. The standard rule: every player gets the same number of
  // turns. So game ends when nextPlayer would be the one AFTER the trigger,
  // i.e. when the player who just moved was the last player in the round AND
  // the trigger has fired.
  let gameOver = false;
  let winner: string | null = null;
  if (lastRoundTriggeredBy !== null) {
    // Game ends after the LAST player in turn order has taken their final turn.
    // That happens when we're about to hand control to player 0 again, having
    // started the trigger round at some earlier index.
    // Simpler invariant: end the game when nextPlayerIndex === 0 AND trigger
    // is set (we always start rounds at player 0; the trigger always fires
    // mid-round or at the round's end).
    if (nextPlayerIndex === 0) {
      gameOver = true;
      winner = pickWinner(newPlayers);
    }
  }

  return {
    ok: true,
    state: {
      ...prev,
      ...patch,
      players: newPlayers,
      currentPlayer: nextPlayerIndex,
      turnNumber: prev.turnNumber + 1,
      lastRoundTriggeredBy,
      gameOver,
      winner,
    },
  };
}

/** Winner = most points; tiebreak: fewest bought cards. Returns player id. */
function pickWinner(players: readonly Player[]): string {
  let best = players[0]!;
  let bestPts = playerPoints(best);
  for (let i = 1; i < players.length; i++) {
    const p = players[i]!;
    const pts = playerPoints(p);
    if (pts > bestPts || (pts === bestPts && p.bought.length < best.bought.length)) {
      best = p;
      bestPts = pts;
    }
  }
  return best.id;
}

// --- Utilities ------------------------------------------------------------

function replacePlayer(state: GameState, newPlayer: Player): Player[] {
  return state.players.map((p) => (p.id === newPlayer.id ? newPlayer : p));
}

function replaceAt<T>(arr: readonly T[], index: number, value: T): T[] {
  const out = [...arr];
  out[index] = value;
  return out;
}

function fail(error: string): ApplyResult {
  return { ok: false, error };
}

// --- Re-exports for convenience ------------------------------------------

export { discountOf, playerPoints, qualifyingNobles, affordability };
