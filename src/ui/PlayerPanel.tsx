/**
 * PlayerPanel — sidebar for each player.
 *
 * Shows:
 *  - Name + total prestige (large)
 *  - Chip holdings (one row of 6 chips with counts)
 *  - Bonus tally (discounts from bought cards, grouped by color)
 *  - Reserved cards (face-up for current player, face-down for others)
 *  - Acquired nobles (compact)
 */

import { CardView } from './CardView';
import { Chip } from './Chip';
import { NobleView } from './NobleView';
import type { ChipColor, GemColor, Player } from '../core/types';
import { CHIP_COLORS, GEM_COLORS } from '../core/types';
import { discountOf, playerPoints } from '../core/helpers';
import { useGame } from '../store/gameStore';
import './PlayerPanel.css';

interface PlayerPanelProps {
  player: Player;
  seatIndex: number;
  isCurrent: boolean;
  isBot?: boolean;
  /** Whether to reveal this player's reserved cards. In hot-seat we reveal all. */
  revealReserved: boolean;
  /** If current player and can buy this reserved card, this callback handles it. */
  onBuyReserved?: (cardId: string) => void;
  canBuyReserved?: (cardId: string) => boolean;
}

export function PlayerPanel({
  player,
  seatIndex,
  isCurrent,
  isBot,
  revealReserved,
  onBuyReserved,
  canBuyReserved,
}: PlayerPanelProps) {
  const points = playerPoints(player);
  const discount = discountOf(player);

  // In the returning-chips phase, the CURRENT player's own chips become
  // clickable so they can choose what to give back. We read the phase here
  // because PlayerPanel owns the chip row.
  const phase = useGame((s) => s.phase);
  const toggleReturn = useGame((s) => s.toggleReturn);
  const returning =
    isCurrent && !isBot && phase.kind === 'returning-chips' ? phase : null;

  function returnCountFor(color: ChipColor): number {
    if (!returning) return 0;
    return returning.returns[color] ?? 0;
  }

  return (
    <aside
      className={['playerpanel', isCurrent && 'playerpanel--current'].filter(Boolean).join(' ')}
      style={{ '--seat-color': `var(--seat-${seatIndex + 1})` } as React.CSSProperties}
    >
      <header className="playerpanel__head">
        <div className="playerpanel__seat-mark" aria-hidden="true" />
        <div className="playerpanel__name-block">
          <div className="label">
            Seat {seatIndex + 1}
            {isBot && <span className="playerpanel__bot-tag"> · Bot</span>}
          </div>
          <h2 className="playerpanel__name">{player.name}</h2>
        </div>
        <div className="playerpanel__points">
          <span className="playerpanel__points-num">{points}</span>
          <span className="label">pts</span>
        </div>
      </header>

      <section className="playerpanel__chips">
        <div className="label">
          Chips
          {returning && (
            <span className="playerpanel__return-hint">
              {' — click to return '}
              <strong>
                {sumReturns(returning.returns)}/{returning.overflow}
              </strong>
            </span>
          )}
        </div>
        <div className="playerpanel__chips-row">
          {CHIP_COLORS.map((color) => {
            const held = player.chips[color] ?? 0;
            const returnCount = returnCountFor(color);
            const clickable = !!returning && held > 0;
            return (
              <div key={color} className="playerpanel__chip-slot">
                <Chip
                  color={color}
                  size="sm"
                  count={held}
                  disabled={held === 0 && !clickable}
                  selected={returnCount > 0}
                  {...(clickable ? { onClick: () => toggleReturn(color) } : {})}
                />
                {returnCount > 0 && (
                  <span className="playerpanel__return-badge num">−{returnCount}</span>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="playerpanel__bonuses">
        <div className="label">Bonuses</div>
        <div className="playerpanel__bonuses-row">
          {GEM_COLORS.map((color: GemColor) => {
            const n = discount[color] ?? 0;
            return (
              <div key={color} className="playerpanel__bonus">
                <Chip color={color} size="sm" disabled={n === 0} />
                <span className="num playerpanel__bonus-num">{n}</span>
              </div>
            );
          })}
        </div>
      </section>

      {player.reserved.length > 0 && (
        <section className="playerpanel__reserved">
          <div className="label">Reserved ({player.reserved.length}/3)</div>
          <div className="playerpanel__reserved-row">
            {player.reserved.map((c) => (
              <div key={c.id} className="playerpanel__reserved-item">
                <CardView
                  card={revealReserved ? c : null}
                  faceDown={!revealReserved}
                  affordable={canBuyReserved?.(c.id) ?? false}
                  {...(revealReserved && onBuyReserved
                    ? { onBuy: () => onBuyReserved(c.id) }
                    : {})}
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {player.nobles.length > 0 && (
        <section className="playerpanel__nobles">
          <div className="label">Nobles</div>
          <div className="playerpanel__nobles-row">
            {player.nobles.map((n) => (
              <NobleView key={n.id} noble={n} compact />
            ))}
          </div>
        </section>
      )}
    </aside>
  );
}

function sumReturns(returns: Partial<Record<ChipColor, number>>): number {
  let n = 0;
  for (const v of Object.values(returns)) n += v ?? 0;
  return n;
}
