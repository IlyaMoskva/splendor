/**
 * Chip — a "seal" rendered as SVG.
 *
 * Visual: a circular medallion with a fine concentric ring and a faint
 * crosshatch texture, sized in three variants. The count badge is a small
 * monospaced number in the corner.
 */

import type { ChipColor } from '../core/types';
import './Chip.css';

interface ChipProps {
  color: ChipColor;
  count?: number;
  size?: 'sm' | 'md' | 'lg';
  selected?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
}

const PX: Record<NonNullable<ChipProps['size']>, number> = {
  sm: 28,
  md: 44,
  lg: 60,
};

export function Chip({
  color,
  count,
  size = 'md',
  selected,
  disabled,
  onClick,
  ariaLabel,
}: ChipProps) {
  const px = PX[size];
  const clickable = !!onClick && !disabled;
  const cls = [
    'chip',
    `chip--${color}`,
    `chip--${size}`,
    selected && 'chip--selected',
    disabled && 'chip--disabled',
    clickable && 'chip--clickable',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      className={cls}
      onClick={clickable ? onClick : undefined}
      disabled={disabled || !onClick}
      aria-label={ariaLabel ?? `${color}${count != null ? ` ${count}` : ''}`}
      style={{ width: px, height: px }}
    >
      <svg viewBox="0 0 60 60" className="chip__svg" aria-hidden="true">
        <defs>
          <radialGradient id={`grad-${color}`} cx="40%" cy="35%" r="65%">
            <stop offset="0%" stopColor="var(--hl)" />
            <stop offset="60%" stopColor="var(--base)" />
            <stop offset="100%" stopColor="var(--shadow)" />
          </radialGradient>
          <pattern
            id={`hatch-${color}`}
            patternUnits="userSpaceOnUse"
            width="3"
            height="3"
            patternTransform="rotate(45)"
          >
            <line x1="0" y1="0" x2="0" y2="3" stroke="var(--ink-overlay)" strokeWidth="0.4" />
          </pattern>
        </defs>
        {/* Outer ring (ink) */}
        <circle cx="30" cy="30" r="28" fill="var(--base)" stroke="var(--shadow)" strokeWidth="1.2" />
        {/* Gem body */}
        <circle cx="30" cy="30" r="25" fill={`url(#grad-${color})`} />
        {/* Hatch overlay for texture */}
        <circle cx="30" cy="30" r="25" fill={`url(#hatch-${color})`} opacity="0.35" />
        {/* Inner ring */}
        <circle
          cx="30"
          cy="30"
          r="20"
          fill="none"
          stroke="var(--ink-text)"
          strokeWidth="0.8"
          opacity="0.4"
        />
        {/* Center motif: simple inscribed mark per color (alchemical glyph feel) */}
        <ChipGlyph color={color} />
      </svg>
      {count != null && count > 0 && (
        <span className="chip__count num">{count}</span>
      )}
    </button>
  );
}

function ChipGlyph({ color }: { color: ChipColor }) {
  const stroke = 'var(--ink-text)';
  const sw = 1.4;
  switch (color) {
    case 'diamond':
      return (
        <g stroke={stroke} strokeWidth={sw} fill="none" opacity="0.7">
          <path d="M30 18 L40 30 L30 42 L20 30 Z" />
        </g>
      );
    case 'sapphire':
      return (
        <g stroke={stroke} strokeWidth={sw} fill="none" opacity="0.7">
          <circle cx="30" cy="30" r="9" />
          <line x1="30" y1="21" x2="30" y2="39" />
        </g>
      );
    case 'emerald':
      return (
        <g stroke={stroke} strokeWidth={sw} fill="none" opacity="0.7">
          <rect x="22" y="22" width="16" height="16" />
          <line x1="22" y1="30" x2="38" y2="30" />
        </g>
      );
    case 'ruby':
      return (
        <g stroke={stroke} strokeWidth={sw} fill="none" opacity="0.75">
          <path d="M30 20 L38 28 L34 40 L26 40 L22 28 Z" />
        </g>
      );
    case 'onyx':
      return (
        <g stroke={stroke} strokeWidth={sw} fill="none" opacity="0.8">
          <circle cx="30" cy="30" r="9" />
          <circle cx="30" cy="30" r="3" fill={stroke} />
        </g>
      );
    case 'gold':
      return (
        <g stroke={stroke} strokeWidth={sw} fill="none" opacity="0.75">
          <path d="M22 22 L38 22 L30 40 Z" />
          <line x1="22" y1="30" x2="38" y2="30" />
        </g>
      );
  }
}
