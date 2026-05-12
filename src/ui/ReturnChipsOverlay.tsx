/**
 * ReturnChipsOverlay
 *
 * Modal that appears when a take/reserve pushed the player past the 10-chip
 * hand limit. Shows the player's post-take chips and asks them to click
 * which ones to return until the overflow is satisfied.
 *
 * Renders ONLY when the store is in the `returning-chips` phase.
 */

import { useGame } from '../store/gameStore';
import { Chip } from './Chip';
import type { ChipColor } from '../core/types';
import './ReturnChipsOverlay.css';

const CHIP_ORDER: ChipColor[] = ['diamond', 'sapphire', 'emerald', 'ruby', 'onyx', 'gold'];

export function ReturnChipsOverlay() {
  const phase = useGame((s) => s.phase);
  const state = useGame((s) => s.state);
  const toggleReturn = useGame((s) => s.toggleReturn);
  const confirmReturns = useGame((s) => s.confirmReturns);
  const clearPicking = useGame((s) => s.clearPicking);

  if (phase.kind !== 'returning-chips') return null;

  const currentPlayer = state.players[state.currentPlayer]!;
  const pending = phase.pending;

  // What the player will hold right after the action's chips arrive.
  const postTake: Partial<Record<ChipColor, number>> = { ...currentPlayer.chips };
  const add = (c: ChipColor, n: number) => {
    postTake[c] = (postTake[c] ?? 0) + n;
  };
  switch (pending.kind) {
    case 'TAKE_3':
      for (const c of pending.colors) add(c, 1);
      break;
    case 'TAKE_2':
      add(pending.color, 2);
      break;
    case 'TAKE_FEWER':
      for (const c of pending.colors) add(c, 1);
      break;
    case 'RESERVE':
      if ((state.chips.gold ?? 0) > 0) add('gold', 1);
      break;
    default:
      break;
  }

  const totalSelected = Object.values(phase.returns).reduce((a, b) => a + (b ?? 0), 0);
  const remaining = phase.overflow - totalSelected;

  // Friendly description of what just happened.
  let preamble: string;
  switch (pending.kind) {
    case 'RESERVE':
      preamble = 'Reserving a card grants you 1 gold chip — your hand would exceed the 10-chip limit.';
      break;
    case 'TAKE_3':
      preamble = `Taking 3 chips (${pending.colors.join(', ')}) would push your hand past the 10-chip limit.`;
      break;
    case 'TAKE_2':
      preamble = `Taking 2× ${pending.color} would push your hand past the 10-chip limit.`;
      break;
    case 'TAKE_FEWER':
      preamble = `Taking ${pending.colors.join(', ')} would push your hand past the 10-chip limit.`;
      break;
    default:
      preamble = 'Your hand exceeds the 10-chip limit.';
  }

  return (
    <div className="return-overlay" role="dialog" aria-modal="true">
      <div className="return-overlay__panel">
        <div className="label">Return chips</div>
        <h2 className="return-overlay__title">
          Return <span className="num">{phase.overflow}</span> chip
          {phase.overflow !== 1 ? 's' : ''} to the supply
        </h2>
        <p className="return-overlay__preamble">{preamble}</p>

        <div className="return-overlay__row">
          {CHIP_ORDER.map((color) => {
            const have = postTake[color] ?? 0;
            if (have === 0) return null;
            const chosen = phase.returns[color] ?? 0;
            const isMax = chosen >= have || totalSelected >= phase.overflow;
            return (
              <div key={color} className="return-overlay__slot">
                <Chip
                  color={color}
                  size="lg"
                  count={have - chosen}
                  selected={chosen > 0}
                  onClick={() => toggleReturn(color)}
                  ariaLabel={`Return ${color}${chosen > 0 ? ` (${chosen} selected)` : ''}`}
                />
                {chosen > 0 && (
                  <div className="return-overlay__chosen num">−{chosen}</div>
                )}
                {!isMax && chosen < have && (
                  <div className="return-overlay__hint label">click to return</div>
                )}
              </div>
            );
          })}
        </div>

        <div className="return-overlay__footer">
          <div className="return-overlay__status">
            {remaining > 0 ? (
              <span>
                Select <span className="num">{remaining}</span> more
              </span>
            ) : (
              <span className="return-overlay__ready">Ready to confirm</span>
            )}
          </div>
          <div className="return-overlay__actions">
            <button className="btn btn--ghost" onClick={clearPicking}>
              Cancel action
            </button>
            <button
              className="btn btn--primary"
              disabled={remaining !== 0}
              onClick={confirmReturns}
            >
              Confirm return
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
