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
import type { GemColor, Player } from '../core/types';
import { CHIP_COLORS, GEM_COLORS } from '../core/types';
import { discountOf, playerPoints } from '../core/helpers';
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
        <div className="label">Chips</div>
        <div className="playerpanel__chips-row">
          {CHIP_COLORS.map((color) => (
            <Chip
              key={color}
              color={color}
              size="sm"
              count={player.chips[color] ?? 0}
              disabled={(player.chips[color] ?? 0) === 0}
            />
          ))}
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
