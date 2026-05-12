/**
 * Tests for the Zustand store's higher-level routing logic.
 *
 * These tests check the *flow* between the reducer and the UI — specifically
 * that the store intercepts BUY/RESERVE actions that would require an
 * interactive choice (which noble to take, which chip to return) and routes
 * the player through the appropriate phase instead of bouncing the action.
 *
 * The store is normally bound to a React component, but Zustand exposes a
 * direct getState/setState API that makes testing trivial.
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { useGame } from '../../store/gameStore';
import { ALL_CARDS, ALL_NOBLES } from '../../core/data';
import { setupGame } from '../../core/setup';
import type { Card, GameState, Player } from '../../core/types';

const PLAYERS_2 = [
  { id: 'p1', name: 'Alice' },
  { id: 'p2', name: 'Bob' },
];

/** Re-seed the store with a deterministic state and no bots. */
function resetStore(state: GameState): void {
  useGame.setState({
    state,
    phase: { kind: 'idle' },
    log: [],
    error: null,
    bots: {},
    botThinking: false,
  });
}

describe('Store: noble-choice routing', () => {
  beforeEach(() => {
    resetStore(setupGame({ seed: 1, players: PLAYERS_2 }));
  });

  it('enters choosing-noble phase when a BUY qualifies for 2+ nobles', () => {
    // Set up: p1 has 4 diamond + 3 sapphire bonuses already, two identical
    // (diamond:4, sapphire:4) nobles in play, and a free sapphire card.
    const diamondCards = ALL_CARDS.filter((c) => c.bonus === 'diamond').slice(0, 4);
    const sapphireCards = ALL_CARDS.filter((c) => c.bonus === 'sapphire').slice(0, 3);
    const nobleA = ALL_NOBLES.find((n) => n.id === 'n-7')!;
    const nobleB = { ...nobleA, id: 'n-7-alt' };
    const cheapSapphire: Card = {
      id: 'cheap-sapphire',
      tier: 1,
      bonus: 'sapphire',
      points: 0,
      cost: {},
    };
    const base = useGame.getState().state;
    resetStore({
      ...base,
      players: [
        { ...base.players[0]!, bought: [...diamondCards, ...sapphireCards] },
        base.players[1]!,
      ],
      rows: { ...base.rows, 1: [cheapSapphire, ...base.rows[1].slice(1)] },
      nobles: [nobleA, nobleB],
    });

    // Submit a BUY without nobleChoice — store should route to choosing-noble.
    useGame.getState().submit({
      kind: 'BUY',
      source: { from: 'row', tier: 1, index: 0 },
    });

    const phase = useGame.getState().phase;
    expect(phase.kind).toBe('choosing-noble');
    if (phase.kind !== 'choosing-noble') return;
    expect(phase.nobleIds).toHaveLength(2);
    expect(phase.nobleIds).toContain('n-7');
    expect(phase.nobleIds).toContain('n-7-alt');

    // State must NOT have advanced.
    expect(useGame.getState().state.turnNumber).toBe(0);
    expect(useGame.getState().error).toBeNull();
  });

  it('auto-applies when only one noble qualifies (no routing)', () => {
    // Same setup but with a single noble in play.
    const diamondCards = ALL_CARDS.filter((c) => c.bonus === 'diamond').slice(0, 4);
    const sapphireCards = ALL_CARDS.filter((c) => c.bonus === 'sapphire').slice(0, 3);
    const noble = ALL_NOBLES.find((n) => n.id === 'n-7')!;
    const cheapSapphire: Card = {
      id: 'cheap-sapphire-2',
      tier: 1,
      bonus: 'sapphire',
      points: 0,
      cost: {},
    };
    const base = useGame.getState().state;
    resetStore({
      ...base,
      players: [
        { ...base.players[0]!, bought: [...diamondCards, ...sapphireCards] },
        base.players[1]!,
      ],
      rows: { ...base.rows, 1: [cheapSapphire, ...base.rows[1].slice(1)] },
      nobles: [noble],
    });

    useGame.getState().submit({
      kind: 'BUY',
      source: { from: 'row', tier: 1, index: 0 },
    });

    // No choosing-noble phase; state has advanced, p1 has the noble.
    expect(useGame.getState().phase.kind).toBe('idle');
    const after = useGame.getState().state;
    expect(after.turnNumber).toBe(1);
    expect(after.players[0]!.nobles).toHaveLength(1);
  });

  it('chooseNoble(index) submits the buy with that nobleChoice', () => {
    const diamondCards = ALL_CARDS.filter((c) => c.bonus === 'diamond').slice(0, 4);
    const sapphireCards = ALL_CARDS.filter((c) => c.bonus === 'sapphire').slice(0, 3);
    const nobleA = ALL_NOBLES.find((n) => n.id === 'n-7')!;
    const nobleB = { ...nobleA, id: 'n-7-alt' };
    const cheap: Card = {
      id: 'cheap-3',
      tier: 1,
      bonus: 'sapphire',
      points: 0,
      cost: {},
    };
    const base = useGame.getState().state;
    resetStore({
      ...base,
      players: [
        { ...base.players[0]!, bought: [...diamondCards, ...sapphireCards] },
        base.players[1]!,
      ],
      rows: { ...base.rows, 1: [cheap, ...base.rows[1].slice(1)] },
      nobles: [nobleA, nobleB],
    });

    useGame.getState().submit({
      kind: 'BUY',
      source: { from: 'row', tier: 1, index: 0 },
    });

    // Confirm we're in choosing-noble phase.
    expect(useGame.getState().phase.kind).toBe('choosing-noble');

    // Player chooses index 1 (nobleB).
    useGame.getState().chooseNoble(1);

    const after = useGame.getState().state;
    expect(useGame.getState().phase.kind).toBe('idle');
    expect(after.players[0]!.nobles).toHaveLength(1);
    expect(after.players[0]!.nobles[0]!.id).toBe('n-7-alt');
  });

  it('cancelPending exits choosing-noble without applying the buy', () => {
    const diamondCards = ALL_CARDS.filter((c) => c.bonus === 'diamond').slice(0, 4);
    const sapphireCards = ALL_CARDS.filter((c) => c.bonus === 'sapphire').slice(0, 3);
    const nobleA = ALL_NOBLES.find((n) => n.id === 'n-7')!;
    const nobleB = { ...nobleA, id: 'n-7-alt' };
    const cheap: Card = {
      id: 'cheap-4',
      tier: 1,
      bonus: 'sapphire',
      points: 0,
      cost: {},
    };
    const base = useGame.getState().state;
    resetStore({
      ...base,
      players: [
        { ...base.players[0]!, bought: [...diamondCards, ...sapphireCards] },
        base.players[1]!,
      ],
      rows: { ...base.rows, 1: [cheap, ...base.rows[1].slice(1)] },
      nobles: [nobleA, nobleB],
    });

    useGame.getState().submit({
      kind: 'BUY',
      source: { from: 'row', tier: 1, index: 0 },
    });
    expect(useGame.getState().phase.kind).toBe('choosing-noble');

    useGame.getState().cancelPending();
    expect(useGame.getState().phase.kind).toBe('idle');
    // Buy was not applied; turn 0 still, target card was NOT bought.
    expect(useGame.getState().state.turnNumber).toBe(0);
    const bought = useGame.getState().state.players[0]!.bought;
    expect(bought.find((c) => c.id === 'cheap-4')).toBeUndefined();
  });
});

describe('Store: RESERVE with overflow routing', () => {
  beforeEach(() => {
    resetStore(setupGame({ seed: 1, players: PLAYERS_2 }));
  });

  it('enters returning-chips phase when reserve would push hand past 10', () => {
    const base = useGame.getState().state;
    const fullHand: Player = {
      ...base.players[0]!,
      chips: { diamond: 2, sapphire: 2, emerald: 2, ruby: 2, onyx: 2 },
    };
    resetStore({ ...base, players: [fullHand, base.players[1]!] });

    useGame.getState().submit({
      kind: 'RESERVE',
      source: { from: 'row', tier: 1, index: 0 },
    });

    const phase = useGame.getState().phase;
    expect(phase.kind).toBe('returning-chips');
    if (phase.kind !== 'returning-chips') return;
    expect(phase.overflow).toBe(1);
    // The pending action is the original reserve.
    expect(phase.pending.kind).toBe('RESERVE');
    // Game state has not advanced.
    expect(useGame.getState().state.turnNumber).toBe(0);
  });

  it('confirmReturns applies the reserve with the chosen returns', () => {
    const base = useGame.getState().state;
    const fullHand: Player = {
      ...base.players[0]!,
      chips: { diamond: 2, sapphire: 2, emerald: 2, ruby: 2, onyx: 2 },
    };
    resetStore({ ...base, players: [fullHand, base.players[1]!] });

    useGame.getState().submit({
      kind: 'RESERVE',
      source: { from: 'row', tier: 1, index: 0 },
    });

    // Player picks a diamond to return.
    useGame.getState().toggleReturn('diamond');
    useGame.getState().confirmReturns();

    expect(useGame.getState().phase.kind).toBe('idle');
    const after = useGame.getState().state;
    expect(after.players[0]!.reserved).toHaveLength(1);
    expect(after.players[0]!.chips.gold).toBe(1);
    expect(after.players[0]!.chips.diamond).toBe(1); // 2 - 1 returned
  });
});
