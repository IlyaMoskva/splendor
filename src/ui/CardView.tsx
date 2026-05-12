/**
 * CardView — one development card.
 *
 * Visual: rectangular paper card, top-left shows prestige points (large display
 * serif), top-right shows the bonus gem (a small chip), bottom edge shows the
 * cost as a vertical stack of small chips with required counts.
 *
 * Tier-3 cards get a decorative ornamental corner to feel weightier.
 */

import { Chip } from './Chip';
import type { Card, GemColor } from '../core/types';
import { GEM_COLORS } from '../core/types';
import './CardView.css';

interface CardViewProps {
  card: Card | null;
  /** Compact = used inside a player's "bought" stack. */
  compact?: boolean;
  /** Show face-down (e.g. opponent's reserved). */
  faceDown?: boolean;
  /** Highlight as currently affordable. */
  affordable?: boolean;
  /** Highlight as reservable. */
  reservable?: boolean;
  onBuy?: () => void;
  onReserve?: () => void;
  /** Click without explicit action button (used in panels). */
  onClick?: () => void;
}

export function CardView({
  card,
  compact,
  faceDown,
  affordable,
  reservable,
  onBuy,
  onReserve,
  onClick,
}: CardViewProps) {
  // Empty slot
  if (!card && !faceDown) {
    return <div className="cardview cardview--empty" aria-label="empty slot" />;
  }

  if (faceDown || !card) {
    return (
      <div className="cardview cardview--facedown" aria-label="face-down card">
        <div className="cardview__back">
          <svg viewBox="0 0 100 140" aria-hidden="true">
            <rect x="6" y="6" width="88" height="128" fill="none" stroke="currentColor" strokeWidth="1" />
            <rect x="12" y="12" width="76" height="116" fill="none" stroke="currentColor" strokeWidth="0.6" />
            <g transform="translate(50 70)" stroke="currentColor" fill="none" strokeWidth="0.8">
              <circle r="18" />
              <circle r="12" />
              <path d="M-18 0 L18 0 M0 -18 L0 18" opacity="0.4" />
            </g>
          </svg>
        </div>
      </div>
    );
  }

  const costEntries: [GemColor, number][] = GEM_COLORS
    .map((c): [GemColor, number] => [c, card.cost[c] ?? 0])
    .filter(([, n]) => n > 0);

  return (
    <div
      className={[
        'cardview',
        compact && 'cardview--compact',
        affordable && 'cardview--affordable',
        reservable && 'cardview--reservable',
        `cardview--tier-${card.tier}`,
      ]
        .filter(Boolean)
        .join(' ')}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
    >
      {/* Decorative corner ornament for tier 3 */}
      {card.tier === 3 && !compact && (
        <svg className="cardview__ornament" viewBox="0 0 40 40" aria-hidden="true">
          <path
            d="M2 2 L18 2 M2 2 L2 18 M2 2 Q8 8 14 14"
            fill="none"
            stroke="currentColor"
            strokeWidth="0.8"
          />
          <circle cx="6" cy="6" r="1.5" fill="currentColor" />
        </svg>
      )}

      <header className="cardview__header">
        <div className="cardview__points">{card.points > 0 ? card.points : ''}</div>
        <div className="cardview__bonus">
          <Chip color={card.bonus} size={compact ? 'sm' : 'md'} />
        </div>
      </header>

      {!compact && (
        <>
          <div className="cardview__divider" aria-hidden="true" />
          <footer className="cardview__cost">
            {costEntries.map(([color, n]) => (
              <div key={color} className="cardview__cost-row">
                <Chip color={color} size="sm" />
                <span className="cardview__cost-num num">{n}</span>
              </div>
            ))}
          </footer>

          {(onBuy || onReserve) && (
            <div className="cardview__actions">
              {onBuy && (
                <button
                  className="cardview__btn cardview__btn--buy"
                  disabled={!affordable}
                  onClick={(e) => {
                    e.stopPropagation();
                    onBuy();
                  }}
                >
                  Buy
                </button>
              )}
              {onReserve && (
                <button
                  className="cardview__btn cardview__btn--reserve"
                  disabled={!reservable}
                  onClick={(e) => {
                    e.stopPropagation();
                    onReserve();
                  }}
                >
                  Reserve
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
