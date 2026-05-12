/**
 * Game store.
 *
 * Wraps the core reducer with two layers of UI-only state:
 *  - `selection`: what the current player is in the middle of doing
 *    (e.g. picking 3 chips, choosing chips to return after a TAKE_3 that
 *    pushed them past 10).
 *  - `log`: a small audit log of moves for the side panel.
 *
 * Bots: each player slot can be marked as a bot. After every state change,
 * if the next player is a bot, the store schedules its move with a small
 * delay (so the UI can render the change first).
 *
 * The core never mutates; we always replace `state` wholesale.
 */

import { create } from 'zustand';
import { apply } from '../core/reducer';
import { setupGame } from '../core/setup';
import type {
  Action,
  BuyAction,
  Card,
  ChipColor,
  GameState,
  GemColor,
  Noble,
  Player,
} from '../core/types';
import { GEM_COLORS } from '../core/types';
import { Bot, createGreedyBot } from '../ai/bot';

export type Phase =
  | { kind: 'idle' }
  /** Player has clicked chips but hasn't confirmed. */
  | { kind: 'picking-chips'; picked: GemColor[] }
  /** A TAKE / RESERVE went through but the resulting hand > 10. Must return. */
  | { kind: 'returning-chips'; pending: Action; overflow: number; returns: Partial<Record<ChipColor, number>> }
  /** Buying a card that has multiple qualifying nobles — must choose. */
  | { kind: 'choosing-noble'; pending: Action; nobleIds: string[] };

export interface LogEntry {
  readonly turn: number;
  readonly playerId: string;
  readonly playerName: string;
  readonly summary: string;
}

interface Store {
  state: GameState;
  phase: Phase;
  log: LogEntry[];
  error: string | null;
  /** Map of playerId → bot. Players without an entry are human. */
  bots: Record<string, Bot>;
  /** True while a bot's move is scheduled. UI uses this to dim the board. */
  botThinking: boolean;

  newGame(playerNames: string[], botFlags: boolean[]): void;
  submit(action: Action): void;

  // Chip-picking sub-state
  toggleChip(color: GemColor): void;
  clearPicking(): void;
  confirmPicking(): void;

  // Chip-returning sub-state
  toggleReturn(color: ChipColor): void;
  confirmReturns(): void;

  // Noble-choice sub-state
  chooseNoble(nobleIndex: number): void;
  cancelPending(): void;

  clearError(): void;
}

const INITIAL_SEED = () => Math.floor(Math.random() * 0xffffffff);

function describeAction(action: Action, state: GameState): string {
  switch (action.kind) {
    case 'TAKE_3':
      return `took ${action.colors.join(', ')}`;
    case 'TAKE_2':
      return `took 2× ${action.color}`;
    case 'TAKE_FEWER':
      return `took ${action.colors.join(', ')} (limited supply)`;
    case 'RESERVE': {
      const src = action.source;
      if (src.from === 'row') {
        const card = state.rows[src.tier][src.index];
        return `reserved tier-${src.tier} ${card?.bonus ?? '?'}`;
      }
      return `reserved blind from tier-${src.tier}`;
    }
    case 'BUY': {
      const src = action.source;
      if (src.from === 'row') {
        const card = state.rows[src.tier][src.index];
        return `bought tier-${src.tier} ${card?.bonus ?? '?'} (+${card?.points ?? 0})`;
      }
      return `bought reserved card ${src.cardId}`;
    }
    case 'PASS':
      return 'passed (no legal move)';
  }
}

const BOT_DELAY_MS = 700;

export const useGame = create<Store>((set, get) => ({
  state: setupGame({
    seed: INITIAL_SEED(),
    players: [
      { id: 'p1', name: 'Player 1' },
      { id: 'p2', name: 'Player 2' },
    ],
  }),
  phase: { kind: 'idle' },
  log: [],
  error: null,
  bots: {},
  botThinking: false,

  newGame(playerNames: string[], botFlags: boolean[]) {
    const players = playerNames.map((name, i) => ({ id: `p${i + 1}`, name }));
    const bots: Record<string, Bot> = {};
    for (let i = 0; i < botFlags.length; i++) {
      if (botFlags[i]) bots[players[i]!.id] = createGreedyBot();
    }
    set({
      state: setupGame({ seed: INITIAL_SEED(), players }),
      phase: { kind: 'idle' },
      log: [],
      error: null,
      bots,
      botThinking: false,
    });
    // Maybe schedule first move if seat 1 is a bot.
    setTimeout(() => maybeRunBot(get, set), BOT_DELAY_MS);
  },

  submit(action: Action) {
    const { state } = get();
    const currentPlayer = state.players[state.currentPlayer]!;

    // Pre-check: a RESERVE may push the hand past 10 because the player
    // receives 1 gold chip from the supply. Detect this BEFORE calling the
    // reducer and route the user through the returning-chips UI phase
    // instead of just bouncing the action.
    if (action.kind === 'RESERVE' && action.returns === undefined) {
      const goldGain = (state.chips.gold ?? 0) > 0 ? 1 : 0;
      const handAfter = totalHandSize(currentPlayer.chips) + goldGain;
      if (handAfter > 10) {
        set({
          phase: {
            kind: 'returning-chips',
            pending: action,
            overflow: handAfter - 10,
            returns: {},
          },
          error: null,
        });
        return;
      }
    }

    // Pre-check: a BUY may qualify for 2+ nobles simultaneously, in which
    // case the player must pick one. The reducer enforces this with an error
    // if nobleChoice is missing — but here we intercept BEFORE that, find
    // the candidates, and route the user through choosing-noble.
    if (action.kind === 'BUY' && action.nobleChoice === undefined) {
      const card = locatePurchasedCard(state, currentPlayer, action);
      if (card) {
        const candidates = noblesQualifyingAfterBuy(state, currentPlayer, card);
        if (candidates.length >= 2) {
          set({
            phase: {
              kind: 'choosing-noble',
              pending: action,
              nobleIds: candidates.map((n) => n.id),
            },
            error: null,
          });
          return;
        }
      }
    }

    const result = apply(state, action, currentPlayer.id);
    if (!result.ok) {
      set({ error: result.error });
      return;
    }
    const entry: LogEntry = {
      turn: state.turnNumber + 1,
      playerId: currentPlayer.id,
      playerName: currentPlayer.name,
      summary: describeAction(action, state),
    };
    set({
      state: result.state,
      phase: { kind: 'idle' },
      log: [entry, ...get().log].slice(0, 30),
      error: null,
      botThinking: false,
    });
    // After a human move, the next player might be a bot.
    setTimeout(() => maybeRunBot(get, set), BOT_DELAY_MS);
  },

  toggleChip(color: GemColor) {
    const { phase, state } = get();
    const supply = state.chips[color] ?? 0;
    if (supply === 0) return;
    const current = phase.kind === 'picking-chips' ? phase.picked : [];

    // Splendor: either 3 distinct OR 2 of the same (only if supply ≥ 4).
    const idx = current.indexOf(color);
    let next: GemColor[];
    if (idx >= 0) {
      // Deselect.
      next = current.filter((_, i) => i !== idx);
    } else {
      // Add. Validate as we go.
      if (current.length >= 3) return;
      if (current.includes(color)) {
        // Selecting same color a second time → only allowed if exactly 1 selected and supply ≥ 4.
        if (current.length !== 1 || supply < 4) return;
        next = [...current, color];
      } else {
        // Adding a new distinct color. Can't add a third distinct if a duplicate already exists.
        const isDuplicateSelection = current.length === 2 && current[0] === current[1];
        if (isDuplicateSelection) return;
        next = [...current, color];
      }
    }
    set({ phase: next.length === 0 ? { kind: 'idle' } : { kind: 'picking-chips', picked: next } });
  },

  clearPicking() {
    set({ phase: { kind: 'idle' } });
  },

  confirmPicking() {
    const { phase, submit, state } = get();
    if (phase.kind !== 'picking-chips') return;
    const picked = phase.picked;

    let action: Action | null = null;
    if (picked.length === 2 && picked[0] === picked[1]) {
      action = { kind: 'TAKE_2', color: picked[0]! };
    } else if (picked.length === 3 && new Set(picked).size === 3) {
      action = {
        kind: 'TAKE_3',
        colors: [picked[0]!, picked[1]!, picked[2]!],
      };
    } else if (picked.length === 3 && new Set(picked).size < 3) {
      // Invalid combo
      set({ error: 'Pick 3 different colors, or 2 of the same.' });
      return;
    } else {
      // Allow partial TAKE_3 if not enough distinct colors in supply (Splendor rule).
      const distinct = [...new Set(picked)];
      const totalInSupply = distinct.reduce((n, c) => n + (state.chips[c] ?? 0), 0);
      // Edge case: if fewer than 3 colors remain in supply, player may take fewer.
      // We allow it here for usability; the reducer treats it as a 3-pick anyway,
      // so we synthesize a TAKE_3 with whatever they picked.
      if (picked.length >= 1 && totalInSupply > 0) {
        // For now: require exactly 2 same or exactly 3 distinct.
        set({ error: 'Pick 3 different colors, or 2 of the same.' });
        return;
      }
      set({ error: 'Pick 3 different colors, or 2 of the same.' });
      return;
    }

    // Check if this would push hand > 10 → need to return some chips.
    const currentPlayer = state.players[state.currentPlayer]!;
    const handAfter = totalHandSize(currentPlayer.chips) + picked.length;
    if (handAfter > 10) {
      set({
        phase: {
          kind: 'returning-chips',
          pending: action,
          overflow: handAfter - 10,
          returns: {},
        },
      });
      return;
    }
    submit(action);
  },

  toggleReturn(color: ChipColor) {
    const { phase, state } = get();
    if (phase.kind !== 'returning-chips') return;
    const currentPlayer = state.players[state.currentPlayer]!;

    // The chips actually available to return are the player's CURRENT chips
    // plus whatever the pending action would add. For RESERVE that's +1 gold
    // (if any in supply); for TAKE_3 it's the 3 colors; for TAKE_2 it's 2.
    const postTake = computePostTakeChips(currentPlayer.chips, phase.pending, state);
    const haveInHand = postTake[color] ?? 0;
    const currentReturn = phase.returns[color] ?? 0;
    const totalSoFar = sumValues(phase.returns);

    // One click cycles: 0 → 1 → 2 → ... → max → 0
    // Max for this color = min(haveInHand, overflow - (otherReturns)).
    const otherReturns = totalSoFar - currentReturn;
    const maxForColor = Math.min(haveInHand, phase.overflow - otherReturns);

    let nextReturn: number;
    if (currentReturn >= maxForColor) {
      nextReturn = 0;
    } else {
      nextReturn = currentReturn + 1;
    }

    const newReturns: Partial<Record<ChipColor, number>> = { ...phase.returns };
    if (nextReturn === 0) delete newReturns[color];
    else newReturns[color] = nextReturn;

    set({ phase: { ...phase, returns: newReturns }, error: null });
  },

  confirmReturns() {
    const { phase, submit } = get();
    if (phase.kind !== 'returning-chips') return;
    const totalReturn = Object.values(phase.returns).reduce((a, b) => a + (b ?? 0), 0);
    if (totalReturn !== phase.overflow) {
      set({ error: `Return exactly ${phase.overflow} chip(s).` });
      return;
    }
    const pending = phase.pending;
    let withReturns: Action;
    if (
      pending.kind === 'TAKE_3' ||
      pending.kind === 'TAKE_2' ||
      pending.kind === 'TAKE_FEWER' ||
      pending.kind === 'RESERVE'
    ) {
      withReturns = { ...pending, returns: phase.returns };
    } else {
      withReturns = pending;
    }
    submit(withReturns);
  },

  chooseNoble(nobleIndex: number) {
    const { phase } = get();
    if (phase.kind !== 'choosing-noble') return;
    const pending = phase.pending;
    if (pending.kind !== 'BUY') return;
    // Replay the buy with the chosen noble index.
    get().submit({ ...pending, nobleChoice: nobleIndex });
  },

  cancelPending() {
    set({ phase: { kind: 'idle' }, error: null });
  },

  clearError() {
    set({ error: null });
  },
}));

/**
 * If the current player is a bot, run its move. Called via setTimeout so the
 * UI renders the previous state first; this prevents the screen from "blinking"
 * through bot turns in two-bot setups.
 *
 * Defensive checks:
 *  - game over → no-op
 *  - current player is human → no-op
 *  - game state changed since we were scheduled → no-op (race-safe)
 *  - bot throws → caught and surfaced as an error
 */function maybeRunBot(
  get: () => Store,
  set: (partial: Partial<Store>) => void,
): void {
  const { state, bots } = get();
  if (state.gameOver) return;
  const currentId = state.players[state.currentPlayer]?.id;
  if (!currentId) return;
  const bot = bots[currentId];
  if (!bot) return;

  set({ botThinking: true });
  // Capture turn number for race detection.
  const expectedTurn = state.turnNumber;
  try {
    const action = bot.chooseAction(state, currentId);
    // Verify nothing else moved the state in the meantime (e.g. New Game).
    const fresh = get().state;
    if (fresh.turnNumber !== expectedTurn) return;
    get().submit(action);
  } catch (err) {
    set({
      botThinking: false,
      error: `Bot error: ${err instanceof Error ? err.message : String(err)}`,
    });
  }
}

// --- Pure helpers --------------------------------------------------------

function totalHandSize(chips: Partial<Record<ChipColor, number>>): number {
  let n = 0;
  for (const v of Object.values(chips)) n += v ?? 0;
  return n;
}

function sumValues(bag: Partial<Record<ChipColor, number>>): number {
  let n = 0;
  for (const v of Object.values(bag)) n += v ?? 0;
  return n;
}

/**
 * Returns the chip bag the player WILL have right after `action` takes its
 * chips, but before they pay any returns. Used by the returning-chips UI so
 * that the player can choose to return chips they just received (including
 * the gold from a RESERVE).
 */
function computePostTakeChips(
  currentChips: Partial<Record<ChipColor, number>>,
  action: Action,
  state: GameState,
): Partial<Record<ChipColor, number>> {
  const out: Partial<Record<ChipColor, number>> = { ...currentChips };
  const add = (c: ChipColor, n: number) => {
    out[c] = (out[c] ?? 0) + n;
  };
  switch (action.kind) {
    case 'TAKE_3':
      for (const c of action.colors) add(c, 1);
      break;
    case 'TAKE_2':
      add(action.color, 2);
      break;
    case 'TAKE_FEWER':
      for (const c of action.colors) add(c, 1);
      break;
    case 'RESERVE':
      if ((state.chips.gold ?? 0) > 0) add('gold', 1);
      break;
    case 'BUY':
    case 'PASS':
      // no chip change
      break;
  }
  return out;
}

/**
 * Look up the actual Card that a BUY action targets. The action only carries
 * a location reference (tier+index or reserved cardId), so the UI layer
 * resolves it here to inspect properties like the bonus color.
 */
function locatePurchasedCard(
  state: GameState,
  player: Player,
  action: BuyAction,
): Card | null {
  const src = action.source;
  if (src.from === 'row') {
    return state.rows[src.tier][src.index] ?? null;
  }
  return player.reserved.find((c) => c.id === src.cardId) ?? null;
}

/**
 * Compute which nobles will qualify for `player` AFTER buying `card`.
 * Doesn't mutate state; just adds card.bonus to the player's discount
 * and checks each available noble's requirement.
 */
function noblesQualifyingAfterBuy(
  state: GameState,
  player: Player,
  card: Card,
): Noble[] {
  // Build the post-purchase discount bag.
  const discount: Partial<Record<GemColor, number>> = {};
  for (const b of player.bought) {
    discount[b.bonus] = (discount[b.bonus] ?? 0) + 1;
  }
  discount[card.bonus] = (discount[card.bonus] ?? 0) + 1;

  return state.nobles.filter((noble) => {
    for (const color of GEM_COLORS) {
      if ((discount[color] ?? 0) < (noble.requirement[color] ?? 0)) return false;
    }
    return true;
  });
}
