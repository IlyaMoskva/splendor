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
}

// Stable monogram letter per noble id (purely decorative).
const MONOGRAMS = ['M', 'C', 'I', 'L', 'F', 'T', 'A', 'V', 'B', 'E'];

function monogramFor(id: string): string {
  // id is like "n-7" — derive index.
  const m = /n-(\d+)/.exec(id);
  const idx = m ? parseInt(m[1]!, 10) : 0;
  return MONOGRAMS[idx % MONOGRAMS.length]!;
}

export function NobleView({ noble, compact }: NobleViewProps) {
  const reqs: [GemColor, number][] = GEM_COLORS
    .map((c): [GemColor, number] => [c, noble.requirement[c] ?? 0])
    .filter(([, n]) => n > 0);

  return (
    <div className={['noble', compact && 'noble--compact'].filter(Boolean).join(' ')}>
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
