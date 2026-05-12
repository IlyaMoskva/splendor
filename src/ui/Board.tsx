/**
 * Board — central play area.
 *
 *   ┌─ Nobles row ─────────────────────────────────┐
 *   ├─ Tier 3 row (deck + 4 cards) ────────────────┤
 *   ├─ Tier 2 row ─────────────────────────────────┤
 *   ├─ Tier 1 row ─────────────────────────────────┤
 *   └─ Chip supply ────────────────────────────────┘
 *
 * Hover a card → Buy / Reserve buttons. Clicking chips below selects them
 * for a TAKE action; a "Confirm" button appears when the selection is valid.
 */

import { Chip } from './Chip';
import { CardView } from './CardView';
import { NobleView } from './NobleView';
import { useGame } from '../store/gameStore';
import { affordability } from '../core/helpers';
import type { Card, GemColor, Tier } from '../core/types';
import { GEM_COLORS } from '../core/types';
import './Board.css';

export function Board() {
  const state = useGame((s) => s.state);
  const phase = useGame((s) => s.phase);
  const submit = useGame((s) => s.submit);
  const toggleChip = useGame((s) => s.toggleChip);
  const clearPicking = useGame((s) => s.clearPicking);
  const confirmPicking = useGame((s) => s.confirmPicking);
  const confirmReturns = useGame((s) => s.confirmReturns);
  const chooseNoble = useGame((s) => s.chooseNoble);
  const cancelPending = useGame((s) => s.cancelPending);
  const bots = useGame((s) => s.bots);

  const currentPlayer = state.players[state.currentPlayer]!;
  const currentIsBot = !!bots[currentPlayer.id];
  const canReserve = currentPlayer.reserved.length < 3;

  const picked = phase.kind === 'picking-chips' ? phase.picked : [];
  const pickingDisabled = phase.kind === 'returning-chips' || currentIsBot;

  function isAffordable(card: Card | null): boolean {
    if (!card) return false;
    return affordability(currentPlayer, card) !== null;
  }

  function handleBuy(tier: Tier, index: number) {
    if (currentIsBot) return;
    submit({ kind: 'BUY', source: { from: 'row', tier, index } });
  }

  function handleReserve(tier: Tier, index: number) {
    if (currentIsBot) return;
    submit({ kind: 'RESERVE', source: { from: 'row', tier, index } });
  }

  function handleReserveDeck(tier: Tier) {
    if (currentIsBot) return;
    submit({ kind: 'RESERVE', source: { from: 'deck', tier } });
  }

  return (
    <main className={['board', currentIsBot && 'board--locked'].filter(Boolean).join(' ')}>
      <section className="board__nobles">
        {state.nobles.map((n, idx) => {
          const isChoosing = phase.kind === 'choosing-noble';
          const isCandidate = isChoosing && phase.nobleIds.includes(n.id);
          return (
            <NobleView
              key={n.id}
              noble={n}
              highlighted={isCandidate}
              dimmed={isChoosing && !isCandidate}
              {...(isCandidate ? { onSelect: () => chooseNoble(idx) } : {})}
            />
          );
        })}
      </section>

      {([3, 2, 1] as Tier[]).map((tier) => (
        <section key={tier} className="board__row">
          <DeckPile
            tier={tier}
            remaining={state.decks[tier].length}
            canReserve={canReserve && state.decks[tier].length > 0}
            onReserve={() => handleReserveDeck(tier)}
          />
          {state.rows[tier].map((card, idx) => (
            <CardView
              key={card?.id ?? `empty-${tier}-${idx}`}
              card={card}
              affordable={isAffordable(card)}
              reservable={canReserve}
              {...(card ? { onBuy: () => handleBuy(tier, idx) } : {})}
              {...(card && canReserve ? { onReserve: () => handleReserve(tier, idx) } : {})}
            />
          ))}
        </section>
      ))}

      <section className="board__supply">
        <div className="board__supply-chips">
          {(['diamond', 'sapphire', 'emerald', 'ruby', 'onyx', 'gold'] as const).map((color) => {
            const count = state.chips[color] ?? 0;
            const isGem = color !== 'gold';
            const pickedCount = picked.filter((c) => c === color).length;
            const selected = pickedCount > 0;
            return (
              <div key={color} className="board__supply-slot">
                <Chip
                  color={color}
                  size="lg"
                  count={count}
                  disabled={count === 0 || pickingDisabled || !isGem}
                  selected={selected}
                  {...(isGem && !pickingDisabled && count > 0
                    ? { onClick: () => toggleChip(color as GemColor) }
                    : {})}
                />
                {pickedCount > 1 && (
                  <span className="board__supply-multi num">×{pickedCount}</span>
                )}
              </div>
            );
          })}
        </div>

        <div className="board__pick-actions">
          {phase.kind === 'picking-chips' ? (
            <>
              <button className="btn btn--ghost" onClick={clearPicking}>
                Cancel
              </button>
              <button
                className="btn btn--primary"
                onClick={confirmPicking}
                disabled={!isValidPick(picked)}
              >
                {pickActionLabel(picked)}
              </button>
            </>
          ) : phase.kind === 'returning-chips' ? (
            <>
              <div className="board__hint label">
                Return {phase.overflow} chip(s) — click chips in your panel
              </div>
              <button className="btn btn--ghost" onClick={cancelPending}>
                Cancel
              </button>
              <button
                className="btn btn--primary"
                onClick={confirmReturns}
                disabled={sumReturns(phase.returns) !== phase.overflow}
              >
                Confirm return
              </button>
            </>
          ) : phase.kind === 'choosing-noble' ? (
            <>
              <div className="board__hint label">
                Multiple nobles qualify — click the one whose visit you accept
              </div>
              <button className="btn btn--ghost" onClick={cancelPending}>
                Cancel purchase
              </button>
            </>
          ) : (
            <div className="board__hint label">
              Click chips to take • Click cards to buy or reserve
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

function isValidPick(picked: GemColor[]): boolean {
  if (picked.length === 2 && picked[0] === picked[1]) return true;
  if (picked.length === 3 && new Set(picked).size === 3) return true;
  return false;
}

function pickActionLabel(picked: GemColor[]): string {
  if (picked.length === 2 && picked[0] === picked[1]) return `Take 2× ${picked[0]}`;
  if (picked.length === 3) return 'Take 3';
  return 'Take chips';
}

function sumReturns(returns: Record<string, number | undefined>): number {
  let n = 0;
  for (const v of Object.values(returns)) n += v ?? 0;
  return n;
}

function DeckPile({
  tier,
  remaining,
  canReserve,
  onReserve,
}: {
  tier: Tier;
  remaining: number;
  canReserve: boolean;
  onReserve: () => void;
}) {
  return (
    <div className={['deck', `deck--tier-${tier}`].join(' ')}>
      <div className="deck__stack">
        <CardView card={null} faceDown />
      </div>
      <div className="deck__meta">
        <div className="deck__tier">Tier {tier}</div>
        <div className="deck__count num">{remaining} left</div>
        <button
          className="btn btn--small"
          disabled={!canReserve}
          onClick={onReserve}
          title="Reserve top card (+1 gold)"
        >
          Reserve top
        </button>
      </div>
    </div>
  );
}

// Suppress unused warning for GEM_COLORS while we don't iterate it here.
void GEM_COLORS;
