/**
 * App — the page itself.
 *
 *   ┌─ Header ────────────────────────────────────────┐
 *   ├─ Players (left) │ Board (center) │ Log (right) ─┤
 *   └─ Footer hints ──────────────────────────────────┘
 *
 * Hot-seat mode: all players play on the same device. The current player
 * gets the highlighted side panel; other panels hide their reserved cards
 * to keep things honest (toggleable via the "Reveal all" switch).
 */

import { useState } from 'react';
import { Board } from './Board';
import { PlayerPanel } from './PlayerPanel';
import { ReturnChipsOverlay } from './ReturnChipsOverlay';
import { useGame } from '../store/gameStore';
import { affordability, playerPoints } from '../core/helpers';
import './App.css';

export function App() {
  const state = useGame((s) => s.state);
  const log = useGame((s) => s.log);
  const error = useGame((s) => s.error);
  const clearError = useGame((s) => s.clearError);
  const newGame = useGame((s) => s.newGame);
  const submit = useGame((s) => s.submit);
  const bots = useGame((s) => s.bots);
  const botThinking = useGame((s) => s.botThinking);

  const [revealAll, setRevealAll] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);

  const currentPlayer = state.players[state.currentPlayer]!;
  const currentIsBot = !!bots[currentPlayer.id];

  function canBuyReserved(cardId: string): boolean {
    const card = currentPlayer.reserved.find((c) => c.id === cardId);
    if (!card) return false;
    return affordability(currentPlayer, card) !== null;
  }

  function onBuyReserved(cardId: string) {
    submit({ kind: 'BUY', source: { from: 'reserve', cardId } });
  }

  return (
    <div className={['app', currentIsBot && 'app--bot-turn'].filter(Boolean).join(' ')}>
      <Header
        currentName={currentPlayer.name}
        currentIsBot={currentIsBot}
        botThinking={botThinking}
        turnNumber={state.turnNumber}
        gameOver={state.gameOver}
        onNewGame={() => setSetupOpen(true)}
        revealAll={revealAll}
        onToggleReveal={() => setRevealAll((v) => !v)}
      />

      {state.gameOver && (
        <GameOverBanner
          winnerName={
            state.players.find((p) => p.id === state.winner)?.name ?? 'Unknown'
          }
          winnerPoints={
            state.players.find((p) => p.id === state.winner)
              ? playerPoints(state.players.find((p) => p.id === state.winner)!)
              : 0
          }
          onNewGame={() => setSetupOpen(true)}
        />
      )}

      <div className="app__main">
        <div className="app__players">
          {state.players.map((p, i) => (
            <PlayerPanel
              key={p.id}
              player={p}
              seatIndex={i}
              isCurrent={i === state.currentPlayer && !state.gameOver}
              isBot={!!bots[p.id]}
              revealReserved={revealAll || (i === state.currentPlayer && !bots[p.id])}
              {...(i === state.currentPlayer && !bots[p.id]
                ? { onBuyReserved, canBuyReserved }
                : {})}
            />
          ))}
        </div>

        <div className="app__board">
          <Board />
        </div>

        <aside className="app__log">
          <h3 className="app__log-title">Move log</h3>
          {log.length === 0 ? (
            <p className="app__log-empty label">No moves yet</p>
          ) : (
            <ol className="app__log-list">
              {log.map((entry, i) => (
                <li key={`${entry.turn}-${i}`} className="app__log-entry">
                  <span className="num app__log-turn">#{entry.turn}</span>
                  <span className="app__log-player">{entry.playerName}</span>
                  <span className="app__log-summary">{entry.summary}</span>
                </li>
              ))}
            </ol>
          )}
        </aside>
      </div>

      {error && (
        <div className="toast" role="alert" onClick={clearError}>
          {error}
        </div>
      )}

      <ReturnChipsOverlay />

      {setupOpen && (
        <SetupDialog
          defaultNames={state.players.map((p) => p.name)}
          onCancel={() => setSetupOpen(false)}
          onStart={(names, botFlags) => {
            newGame(names, botFlags);
            setSetupOpen(false);
          }}
        />
      )}
    </div>
  );
}

function Header({
  currentName,
  currentIsBot,
  botThinking,
  turnNumber,
  gameOver,
  onNewGame,
  revealAll,
  onToggleReveal,
}: {
  currentName: string;
  currentIsBot: boolean;
  botThinking: boolean;
  turnNumber: number;
  gameOver: boolean;
  onNewGame: () => void;
  revealAll: boolean;
  onToggleReveal: () => void;
}) {
  return (
    <header className="header">
      <div className="header__brand">
        <h1 className="header__title">Splendor</h1>
        <div className="header__sub label">A treatise on prestige</div>
      </div>
      <div className="header__status">
        {gameOver ? (
          <span className="label">Game complete</span>
        ) : (
          <div className="header__turn-line">
            <div className="label">Turn {turnNumber + 1}</div>
            <div className="header__current">
              {currentIsBot ? (
                <>
                  {currentName} <em>(bot)</em>
                  {botThinking && <span className="header__thinking">deliberating…</span>}
                </>
              ) : (
                <>{currentName} — your move</>
              )}
            </div>
          </div>
        )}
      </div>
      <div className="header__actions">
        <label className="header__toggle">
          <input type="checkbox" checked={revealAll} onChange={onToggleReveal} />
          <span className="label">Reveal all reserves</span>
        </label>
        <button className="btn btn--ghost" onClick={onNewGame}>
          New game
        </button>
      </div>
    </header>
  );
}

function GameOverBanner({
  winnerName,
  winnerPoints,
  onNewGame,
}: {
  winnerName: string;
  winnerPoints: number;
  onNewGame: () => void;
}) {
  return (
    <div className="banner">
      <div className="banner__inner">
        <div className="label">Final</div>
        <h2 className="banner__title">
          {winnerName} prevails with {winnerPoints} prestige
        </h2>
        <button className="btn btn--primary" onClick={onNewGame}>
          Begin again
        </button>
      </div>
    </div>
  );
}

function SetupDialog({
  defaultNames,
  onCancel,
  onStart,
}: {
  defaultNames: string[];
  onCancel: () => void;
  onStart: (names: string[], botFlags: boolean[]) => void;
}) {
  const [count, setCount] = useState(defaultNames.length);
  const [names, setNames] = useState<string[]>(() => {
    const arr = [...defaultNames];
    while (arr.length < 4) arr.push(`Player ${arr.length + 1}`);
    return arr;
  });
  const [isBot, setIsBot] = useState<boolean[]>([false, false, false, false]);

  function setName(i: number, v: string) {
    setNames((prev) => prev.map((n, j) => (i === j ? v : n)));
  }

  function setBot(i: number, v: boolean) {
    setIsBot((prev) => prev.map((b, j) => (i === j ? v : b)));
    // Auto-rename to "Greedy" / restore default when flipping.
    setNames((prev) =>
      prev.map((n, j) => {
        if (j !== i) return n;
        if (v && !n.toLowerCase().includes('bot')) return `Bot ${i + 1}`;
        if (!v && n.toLowerCase().includes('bot')) return `Player ${i + 1}`;
        return n;
      }),
    );
  }

  return (
    <div className="dialog-overlay" onClick={onCancel}>
      <div className="dialog" onClick={(e) => e.stopPropagation()}>
        <h2 className="dialog__title">New game</h2>
        <div className="dialog__row">
          <div className="label">Players</div>
          <div className="dialog__count">
            {[2, 3, 4].map((n) => (
              <button
                key={n}
                className={['dialog__count-btn', count === n && 'is-active']
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => setCount(n)}
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        {Array.from({ length: count }).map((_, i) => (
          <div key={i} className="dialog__seat-row">
            <label className="label dialog__seat-label">Seat {i + 1}</label>
            <input
              className="dialog__input"
              value={names[i]}
              onChange={(e) => setName(i, e.target.value)}
              maxLength={24}
            />
            <label className="dialog__bot-toggle">
              <input
                type="checkbox"
                checked={isBot[i]}
                onChange={(e) => setBot(i, e.target.checked)}
              />
              <span className="label">Bot</span>
            </label>
          </div>
        ))}

        <div className="dialog__actions">
          <button className="btn btn--ghost" onClick={onCancel}>
            Cancel
          </button>
          <button
            className="btn btn--primary"
            onClick={() =>
              onStart(
                names.slice(0, count).map((n) => n.trim() || 'Anonymous'),
                isBot.slice(0, count),
              )
            }
          >
            Deal cards
          </button>
        </div>
      </div>
    </div>
  );
}
