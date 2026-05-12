/**
 * Tests for the Splendor core reducer.
 *
 * These are unit tests, not integration tests — each one constructs a state
 * directly (sometimes via setup, sometimes by handcrafting) to exercise one
 * specific rule.
 */

import { describe, it, expect } from 'vitest';
import { apply } from '../reducer';
import { setupGame } from '../setup';
import type { Action, Card, GameState, Player } from '../types';
import { ALL_CARDS, ALL_NOBLES } from '../data';
import { playerPoints, discountOf } from '../helpers';

const PLAYERS_2 = [
  { id: 'p1', name: 'Alice' },
  { id: 'p2', name: 'Bob' },
];

function freshGame(seed = 42): GameState {
  return setupGame({ seed, players: PLAYERS_2 });
}

describe('setup', () => {
  it('creates a valid 2-player game', () => {
    const state = freshGame();
    expect(state.players).toHaveLength(2);
    expect(state.currentPlayer).toBe(0);
    expect(state.chips.diamond).toBe(4);
    expect(state.chips.gold).toBe(5);
    expect(state.nobles).toHaveLength(3); // numPlayers + 1
    expect(state.rows[1]).toHaveLength(4);
    expect(state.rows[2]).toHaveLength(4);
    expect(state.rows[3]).toHaveLength(4);
    expect(state.decks[1].length).toBe(40 - 4);
    expect(state.decks[2].length).toBe(30 - 4);
    expect(state.decks[3].length).toBe(20 - 4);
    expect(state.gameOver).toBe(false);
  });

  it('uses 5 chips per color for 3 players', () => {
    const state = setupGame({
      seed: 1,
      players: [...PLAYERS_2, { id: 'p3', name: 'Carol' }],
    });
    expect(state.chips.diamond).toBe(5);
    expect(state.nobles).toHaveLength(4);
  });

  it('uses 7 chips per color for 4 players', () => {
    const state = setupGame({
      seed: 1,
      players: [
        ...PLAYERS_2,
        { id: 'p3', name: 'Carol' },
        { id: 'p4', name: 'Dan' },
      ],
    });
    expect(state.chips.diamond).toBe(7);
    expect(state.nobles).toHaveLength(5);
  });

  it('rejects fewer than 2 or more than 4 players', () => {
    expect(() => setupGame({ seed: 1, players: [PLAYERS_2[0]!] })).toThrow();
    expect(() =>
      setupGame({
        seed: 1,
        players: [PLAYERS_2[0]!, PLAYERS_2[1]!, PLAYERS_2[0]!, PLAYERS_2[1]!, PLAYERS_2[0]!],
      }),
    ).toThrow();
  });

  it('is deterministic for a given seed', () => {
    const a = freshGame(1234);
    const b = freshGame(1234);
    expect(a.rows[1].map((c) => c?.id)).toEqual(b.rows[1].map((c) => c?.id));
  });

  it('produces different shuffles for different seeds', () => {
    const a = freshGame(1);
    const b = freshGame(2);
    expect(a.rows[1].map((c) => c?.id)).not.toEqual(b.rows[1].map((c) => c?.id));
  });
});

describe('TAKE_3', () => {
  it('grants 3 different chips and advances turn', () => {
    const state = freshGame();
    const action: Action = {
      kind: 'TAKE_3',
      colors: ['diamond', 'sapphire', 'emerald'],
    };
    const r = apply(state, action, 'p1');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const p1 = r.state.players[0]!;
    expect(p1.chips.diamond).toBe(1);
    expect(p1.chips.sapphire).toBe(1);
    expect(p1.chips.emerald).toBe(1);
    expect(r.state.chips.diamond).toBe(3);
    expect(r.state.currentPlayer).toBe(1);
    expect(r.state.turnNumber).toBe(1);
  });

  it('rejects duplicate colors', () => {
    const state = freshGame();
    const r = apply(
      state,
      { kind: 'TAKE_3', colors: ['diamond', 'diamond', 'emerald'] },
      'p1',
    );
    expect(r.ok).toBe(false);
  });

  it("rejects another player's move on the current player's turn", () => {
    const state = freshGame();
    const r = apply(
      state,
      { kind: 'TAKE_3', colors: ['diamond', 'sapphire', 'emerald'] },
      'p2',
    );
    expect(r.ok).toBe(false);
  });

  it('rejects taking from an empty color', () => {
    let state = freshGame();
    // Drain diamonds: take 2 twice (supply 4 -> 2 -> 0). But TAKE_2 requires >=4.
    // Easier: handcraft a depleted state.
    state = { ...state, chips: { ...state.chips, diamond: 0 } };
    const r = apply(
      state,
      { kind: 'TAKE_3', colors: ['diamond', 'sapphire', 'emerald'] },
      'p1',
    );
    expect(r.ok).toBe(false);
  });
});

describe('TAKE_2', () => {
  it('grants 2 chips of the same color when supply >= 4', () => {
    const state = freshGame();
    const r = apply(state, { kind: 'TAKE_2', color: 'diamond' }, 'p1');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.players[0]!.chips.diamond).toBe(2);
    expect(r.state.chips.diamond).toBe(2);
  });

  it('rejects TAKE_2 when supply < 4', () => {
    let state = freshGame();
    state = { ...state, chips: { ...state.chips, diamond: 3 } };
    const r = apply(state, { kind: 'TAKE_2', color: 'diamond' }, 'p1');
    expect(r.ok).toBe(false);
  });
});

describe('Chip hand limit (10)', () => {
  it('requires returning chips when hand would exceed 10', () => {
    let state = freshGame();
    const p1 = state.players[0]!;
    state = {
      ...state,
      players: [
        { ...p1, chips: { diamond: 3, sapphire: 3, emerald: 2 } },
        state.players[1]!,
      ],
    };
    // p1 has 8 chips. TAKE_3 would push to 11. Must return 1.
    const ok = apply(
      state,
      {
        kind: 'TAKE_3',
        colors: ['ruby', 'onyx', 'gold' as never], // not actually gold
        returns: { diamond: 1 },
      },
      'p1',
    );
    // Skip the bad colors test — use valid colors:
    const r = apply(
      state,
      {
        kind: 'TAKE_3',
        colors: ['ruby', 'onyx', 'emerald'],
        returns: { diamond: 1 },
      },
      'p1',
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const after = r.state.players[0]!;
    const total =
      (after.chips.diamond ?? 0) +
      (after.chips.sapphire ?? 0) +
      (after.chips.emerald ?? 0) +
      (after.chips.ruby ?? 0) +
      (after.chips.onyx ?? 0);
    expect(total).toBe(10);
    // The earlier action with bad colors should have failed:
    expect(ok.ok).toBe(false);
  });

  it('rejects returning the wrong number of chips', () => {
    let state = freshGame();
    const p1 = state.players[0]!;
    state = {
      ...state,
      players: [{ ...p1, chips: { diamond: 3, sapphire: 3, emerald: 2 } }, state.players[1]!],
    };
    const r = apply(
      state,
      {
        kind: 'TAKE_3',
        colors: ['ruby', 'onyx', 'emerald'],
        returns: { diamond: 2 }, // should be 1
      },
      'p1',
    );
    expect(r.ok).toBe(false);
  });
});

describe('RESERVE', () => {
  it('adds a card to the reserve and grants 1 gold', () => {
    const state = freshGame();
    const r = apply(
      state,
      { kind: 'RESERVE', source: { from: 'row', tier: 1, index: 0 } },
      'p1',
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.players[0]!.reserved).toHaveLength(1);
    expect(r.state.players[0]!.chips.gold).toBe(1);
    expect(r.state.chips.gold).toBe(4);
    // Row slot was refilled from the deck.
    expect(r.state.rows[1][0]).not.toBeNull();
    expect(r.state.decks[1].length).toBe(40 - 4 - 1);
  });

  it('reserves blind from the top of a deck', () => {
    const state = freshGame();
    const topOfDeck1 = state.decks[1][state.decks[1].length - 1]!;
    const r = apply(state, { kind: 'RESERVE', source: { from: 'deck', tier: 1 } }, 'p1');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.players[0]!.reserved[0]).toEqual(topOfDeck1);
    expect(r.state.decks[1].length).toBe(40 - 4 - 1);
  });

  it('rejects reserve when player already has 3 reserved', () => {
    let state = freshGame();
    const p1 = state.players[0]!;
    const cards = ALL_CARDS.slice(0, 3);
    state = {
      ...state,
      players: [{ ...p1, reserved: [...cards] }, state.players[1]!],
    };
    const r = apply(
      state,
      { kind: 'RESERVE', source: { from: 'row', tier: 1, index: 0 } },
      'p1',
    );
    expect(r.ok).toBe(false);
  });

  it('does not grant gold when supply is empty', () => {
    let state = freshGame();
    state = { ...state, chips: { ...state.chips, gold: 0 } };
    const r = apply(
      state,
      { kind: 'RESERVE', source: { from: 'row', tier: 1, index: 0 } },
      'p1',
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.players[0]!.chips.gold).toBeUndefined();
  });

  it('requires returning 1 chip when reserve pushes hand to 11', () => {
    // Player has 10 chips. Reserve gains 1 gold from a non-empty supply.
    // Must return exactly 1 chip.
    let state = freshGame();
    const p1 = state.players[0]!;
    state = {
      ...state,
      players: [
        {
          ...p1,
          chips: { diamond: 2, sapphire: 2, emerald: 2, ruby: 2, onyx: 2 },
        },
        state.players[1]!,
      ],
    };
    // No returns → should fail.
    const r1 = apply(
      state,
      { kind: 'RESERVE', source: { from: 'row', tier: 1, index: 0 } },
      'p1',
    );
    expect(r1.ok).toBe(false);

    // With returning 1 diamond → should succeed.
    const r2 = apply(
      state,
      {
        kind: 'RESERVE',
        source: { from: 'row', tier: 1, index: 0 },
        returns: { diamond: 1 },
      },
      'p1',
    );
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    const after = r2.state.players[0]!;
    // Hand: 10 - 1 (returned diamond) + 1 gold = 10.
    const total =
      (after.chips.diamond ?? 0) +
      (after.chips.sapphire ?? 0) +
      (after.chips.emerald ?? 0) +
      (after.chips.ruby ?? 0) +
      (after.chips.onyx ?? 0) +
      (after.chips.gold ?? 0);
    expect(total).toBe(10);
    expect(after.reserved).toHaveLength(1);
    expect(after.chips.gold).toBe(1);
    expect(after.chips.diamond).toBe(1); // started 2, returned 1
  });

  it('allows returning the just-received gold itself', () => {
    let state = freshGame();
    state = {
      ...state,
      players: [
        {
          ...state.players[0]!,
          chips: { diamond: 2, sapphire: 2, emerald: 2, ruby: 2, onyx: 2 },
        },
        state.players[1]!,
      ],
    };
    // Return the gold we just got — net hand stays at 10.
    const r = apply(
      state,
      {
        kind: 'RESERVE',
        source: { from: 'row', tier: 1, index: 0 },
        returns: { gold: 1 },
      },
      'p1',
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.players[0]!.chips.gold).toBeUndefined();
  });

  it('requires returning 1 chip when hand is full and gold is gained', () => {
    // Regression for the bug where the UI submitted RESERVE without `returns`
    // when the player had 10 chips: gold would push to 11 and reducer rejected.
    let state = freshGame();
    const p1 = state.players[0]!;
    state = {
      ...state,
      players: [
        {
          ...p1,
          chips: { diamond: 2, sapphire: 2, emerald: 2, ruby: 2, onyx: 2 }, // 10
        },
        state.players[1]!,
      ],
    };

    // Without returns → reducer should reject with a clear overflow error.
    const r1 = apply(
      state,
      { kind: 'RESERVE', source: { from: 'row', tier: 1, index: 0 } },
      'p1',
    );
    expect(r1.ok).toBe(false);

    // With returns: 1 chip → accepted, hand stays at 10, gold added.
    const r2 = apply(
      state,
      {
        kind: 'RESERVE',
        source: { from: 'row', tier: 1, index: 0 },
        returns: { diamond: 1 },
      },
      'p1',
    );
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    const after = r2.state.players[0]!;
    const total = Object.values(after.chips).reduce((a, b) => a + (b ?? 0), 0);
    expect(total).toBe(10);
    expect(after.chips.gold).toBe(1);
    expect(after.reserved).toHaveLength(1);
  });

  it('allows returning the just-gained gold itself', () => {
    // Player has 10 chips and chooses to drop the newly-received gold.
    let state = freshGame();
    const p1 = state.players[0]!;
    state = {
      ...state,
      players: [
        {
          ...p1,
          chips: { diamond: 2, sapphire: 2, emerald: 2, ruby: 2, onyx: 2 },
        },
        state.players[1]!,
      ],
    };

    const r = apply(
      state,
      {
        kind: 'RESERVE',
        source: { from: 'row', tier: 1, index: 0 },
        returns: { gold: 1 },
      },
      'p1',
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const after = r.state.players[0]!;
    expect(after.chips.gold ?? 0).toBe(0);
    expect(after.reserved).toHaveLength(1);
  });
});

describe('BUY', () => {
  it('buys a card and pays the discounted cost', () => {
    let state = freshGame();
    // Find a cheap tier-1 card in the row, set the player's chips to exactly cover it.
    const row = state.rows[1];
    const slot = row.findIndex((c) => c !== null);
    const card = row[slot]!;
    const p1 = state.players[0]!;
    state = {
      ...state,
      players: [{ ...p1, chips: { ...card.cost } }, state.players[1]!],
    };

    const r = apply(
      state,
      { kind: 'BUY', source: { from: 'row', tier: 1, index: slot } },
      'p1',
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const after = r.state.players[0]!;
    expect(after.bought).toHaveLength(1);
    expect(after.bought[0]!.id).toBe(card.id);
    // All chips returned to supply.
    expect((after.chips.diamond ?? 0) + (after.chips.sapphire ?? 0)).toBe(0);
  });

  it('uses gold to cover shortfalls', () => {
    let state = freshGame();
    // Tier-1 card costing 4 sapphires (points 1).
    const card = ALL_CARDS.find((c) => c.tier === 1 && c.bonus === 'diamond' && c.points === 1)!;
    // Put it in row[1][0] by force.
    state = {
      ...state,
      rows: { ...state.rows, 1: [card, ...state.rows[1].slice(1)] },
    };
    const p1 = state.players[0]!;
    state = {
      ...state,
      players: [{ ...p1, chips: { sapphire: 2, gold: 2 } }, state.players[1]!],
    };

    const r = apply(
      state,
      { kind: 'BUY', source: { from: 'row', tier: 1, index: 0 } },
      'p1',
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const after = r.state.players[0]!;
    expect(after.bought[0]!.id).toBe(card.id);
    expect(after.chips.sapphire ?? 0).toBe(0);
    expect(after.chips.gold ?? 0).toBe(0);
  });

  it('rejects buying when unaffordable', () => {
    let state = freshGame();
    const card = ALL_CARDS.find((c) => c.tier === 1 && c.points === 1)!;
    state = { ...state, rows: { ...state.rows, 1: [card, ...state.rows[1].slice(1)] } };
    // p1 has no chips.
    const r = apply(
      state,
      { kind: 'BUY', source: { from: 'row', tier: 1, index: 0 } },
      'p1',
    );
    expect(r.ok).toBe(false);
  });

  it('applies bought-card discount on subsequent purchases', () => {
    let state = freshGame();
    // Give p1 one diamond-bonus card already bought.
    const diamondCard = ALL_CARDS.find((c) => c.tier === 1 && c.bonus === 'diamond')!;
    // Target card costs 1 diamond — after discount, it's free.
    const targetCard: Card = {
      id: 'test-target',
      tier: 1,
      bonus: 'emerald',
      points: 0,
      cost: { diamond: 1 },
    };
    state = {
      ...state,
      players: [
        { ...state.players[0]!, bought: [diamondCard] },
        state.players[1]!,
      ],
      rows: { ...state.rows, 1: [targetCard, ...state.rows[1].slice(1)] },
    };
    const r = apply(
      state,
      { kind: 'BUY', source: { from: 'row', tier: 1, index: 0 } },
      'p1',
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.players[0]!.bought).toHaveLength(2);
  });

  it('buys from reserve and removes the card from there', () => {
    let state = freshGame();
    const card = ALL_CARDS.find((c) => c.tier === 1 && c.points === 0)!;
    state = {
      ...state,
      players: [
        {
          ...state.players[0]!,
          reserved: [card],
          chips: { ...card.cost },
        },
        state.players[1]!,
      ],
    };
    const r = apply(
      state,
      { kind: 'BUY', source: { from: 'reserve', cardId: card.id } },
      'p1',
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.players[0]!.reserved).toHaveLength(0);
    expect(r.state.players[0]!.bought).toHaveLength(1);
  });
});

describe('Nobles', () => {
  it('auto-awards a noble when purchase qualifies', () => {
    let state = freshGame();
    // Noble n-7 requires 4 diamond + 4 sapphire bonuses.
    // We'll set p1 to already have 4 diamond and 3 sapphire bonuses, plus a
    // sapphire-bonus card on the table they can buy for nothing.
    const diamondCards = ALL_CARDS.filter((c) => c.bonus === 'diamond').slice(0, 4);
    const sapphireCards = ALL_CARDS.filter((c) => c.bonus === 'sapphire').slice(0, 3);
    const noble = ALL_NOBLES.find((n) => n.id === 'n-7')!;

    const cheap: Card = {
      id: 'test-cheap',
      tier: 1,
      bonus: 'sapphire',
      points: 0,
      cost: {}, // free
    };

    state = {
      ...state,
      players: [
        {
          ...state.players[0]!,
          bought: [...diamondCards, ...sapphireCards],
        },
        state.players[1]!,
      ],
      rows: { ...state.rows, 1: [cheap, ...state.rows[1].slice(1)] },
      nobles: [noble],
    };

    const r = apply(
      state,
      { kind: 'BUY', source: { from: 'row', tier: 1, index: 0 } },
      'p1',
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.players[0]!.nobles).toHaveLength(1);
    expect(r.state.players[0]!.nobles[0]!.id).toBe('n-7');
    expect(r.state.nobles).toHaveLength(0);
    expect(playerPoints(r.state.players[0]!)).toBe(3); // noble only, the cheap card was 0 pts
  });

  it('requires nobleChoice when multiple qualify', () => {
    let state = freshGame();
    // Two nobles both requiring (diamond:4, sapphire:4).
    const nobleA = ALL_NOBLES.find((n) => n.id === 'n-7')!;
    const nobleB = { ...nobleA, id: 'n-7-alt' };

    const diamondCards = ALL_CARDS.filter((c) => c.bonus === 'diamond').slice(0, 4);
    const sapphireCards = ALL_CARDS.filter((c) => c.bonus === 'sapphire').slice(0, 3);
    const cheap: Card = {
      id: 'test-cheap-2',
      tier: 1,
      bonus: 'sapphire',
      points: 0,
      cost: {},
    };
    state = {
      ...state,
      players: [
        { ...state.players[0]!, bought: [...diamondCards, ...sapphireCards] },
        state.players[1]!,
      ],
      rows: { ...state.rows, 1: [cheap, ...state.rows[1].slice(1)] },
      nobles: [nobleA, nobleB],
    };

    // Without nobleChoice — should fail.
    const r1 = apply(
      state,
      { kind: 'BUY', source: { from: 'row', tier: 1, index: 0 } },
      'p1',
    );
    expect(r1.ok).toBe(false);

    // With nobleChoice = 1 — should succeed and grant nobleB.
    const r2 = apply(
      state,
      { kind: 'BUY', source: { from: 'row', tier: 1, index: 0 }, nobleChoice: 1 },
      'p1',
    );
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    expect(r2.state.players[0]!.nobles[0]!.id).toBe('n-7-alt');
  });
});

describe('Discount helper', () => {
  it('counts bonuses by color', () => {
    const player: Player = {
      id: 'p',
      name: 'P',
      chips: {},
      bought: [
        ALL_CARDS.find((c) => c.bonus === 'diamond')!,
        ALL_CARDS.find((c) => c.bonus === 'diamond' && c.points === 1)!,
        ALL_CARDS.find((c) => c.bonus === 'emerald')!,
      ],
      reserved: [],
      nobles: [],
    };
    const d = discountOf(player);
    expect(d.diamond).toBe(2);
    expect(d.emerald).toBe(1);
  });
});
