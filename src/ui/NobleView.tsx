/**
 * NobleView — a noble tile. Square, with the requirement and 3-point badge.
 *
 * The aesthetic is "monogrammed seal": initial letter in the center, with
 * the gem requirement chips arrayed at the bottom.
 */

import { Chip } from './Chip';
import type { GemColor, Noble } from '../core/types';
import { GEM_COLORS } from '../core/types';
import './NobleView.css';

interface NobleViewProps {
  noble: Noble;
  compact?: boolean;
  /** Tile pulses to invite a click (e.g. when this noble is a choice option). */
  highlighted?: boolean;
  /** Tile is faded to push attention to the highlighted ones. */
  dimmed?: boolean;
  /** If provided, the tile is clickable and calls this on click. */
  onSelect?: () => void;
}

// Stable monogram letter per noble id (purely decorative).
const MONOGRAMS = ['M', 'C', 'I', 'L', 'F', 'T', 'A', 'V', 'B', 'E'];

function monogramFor(id: string): string {
  // id is like "n-7" — derive index.
  const m = /n-(\d+)/.exec(id);
  const idx = m ? parseInt(m[1]!, 10) : 0;
  return MONOGRAMS[idx % MONOGRAMS.length]!;
}

export function NobleView({ noble, compact, highlighted, dimmed, onSelect }: NobleViewProps) {
  const reqs: [GemColor, number][] = GEM_COLORS
    .map((c): [GemColor, number] => [c, noble.requirement[c] ?? 0])
    .filter(([, n]) => n > 0);

  const cls = [
    'noble',
    compact && 'noble--compact',
    highlighted && 'noble--highlighted',
    dimmed && 'noble--dimmed',
    onSelect && 'noble--clickable',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className={cls}
      onClick={onSelect}
      role={onSelect ? 'button' : undefined}
      tabIndex={onSelect ? 0 : undefined}
      onKeyDown={
        onSelect
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect();
              }
            }
          : undefined
      }
    >
      <div className="noble__points">{noble.points}</div>
      {!compact && <div className="noble__monogram">{monogramFor(noble.id)}</div>}
      <div className="noble__reqs">
        {reqs.map(([color, n]) => (
          <div key={color} className="noble__req">
            <Chip color={color} size="sm" />
            <span className="noble__req-num num">{n}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
