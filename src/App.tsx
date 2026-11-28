import { RinkView } from './rink';
import { TEAMS, HOME_TEAM, AWAY_TEAM } from './demo/teams';
import { useDemoMatch } from './demo/useDemoMatch';
import { formatClock, type MatchHud } from './demo/sim/match';
import { PLAYS } from './demo/sim/plays';
import type { TeamAppearance } from './rink/types';

const PHASE_LABEL: Record<MatchHud['phase'], string> = {
  live: 'Live',
  celebrate: 'Tor',
  stoppage: 'Unterbrechung',
};

function TeamScore({ team, score, shots, attacking }: { team: TeamAppearance; score: number; shots: number; attacking: boolean }) {
  return (
    <div className={`team-score team-score--${team.id}${attacking ? ' is-attacking' : ''}`}>
      <span className="team-score__bar" style={{ background: team.primary }} />
      <div className="team-score__meta">
        <span className="team-score__abbr">{team.shortName}</span>
        <span className="team-score__sub">{shots} Schüsse</span>
      </div>
      <span className="team-score__goals">{score}</span>
    </div>
  );
}

function Scoreboard({ hud }: { hud: MatchHud }) {
  return (
    <div className="scoreboard">
      <TeamScore team={HOME_TEAM} score={hud.homeScore} shots={hud.homeShots} attacking={hud.attacker === 'home'} />
      <div className="scoreboard__center">
        <span className="scoreboard__period">{hud.period}. Drittel</span>
        <span className="scoreboard__clock">{formatClock(hud.clock)}</span>
        <span className="scoreboard__phase">
          <i className={`dot dot--${hud.phase}`} />
          {PHASE_LABEL[hud.phase]}
        </span>
      </div>
      <TeamScore team={AWAY_TEAM} score={hud.awayScore} shots={hud.awayShots} attacking={hud.attacker === 'away'} />
    </div>
  );
}

function SpeedButton({ value, active, onClick }: { value: number; active: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`pill${active ? ' is-active' : ''}`} onClick={onClick}>
      {value}×
    </button>
  );
}

export function App() {
  const { frameRef, hud, paused, speed, togglePause, setSpeed, nextScene } = useDemoMatch();

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <div className="brand__mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20">
              <rect x="2.5" y="6.5" width="19" height="11" rx="5.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
              <path d="M12 6.5v11" stroke="currentColor" strokeWidth="1.1" strokeDasharray="2 2" />
              <circle cx="12" cy="12" r="1.5" fill="currentColor" />
            </svg>
          </div>
          <div>
            <h1>Live-Spielfeld</h1>
            <p>Eishockey-Simulator · Darstellungs-Prototyp</p>
          </div>
        </div>
        <Scoreboard hud={hud} />
      </header>

      <main className="stage">
        <section className="board-area">
          <div className="board">
            <RinkView frameRef={frameRef} teams={TEAMS} className="rink-view" />
            <div className="board__badge">
              <span>{hud.playName}</span>
            </div>
            {paused && <div className="board__paused">Pausiert</div>}
          </div>

          <div className="controls">
            <button type="button" className="control-main" onClick={togglePause}>
              {paused ? '▶' : '❚❚'} <span>{paused ? 'Weiter' : 'Pause'}</span>
            </button>
            <div className="speed">
              {[0.5, 1, 2].map((v) => (
                <SpeedButton key={v} value={v} active={speed === v} onClick={() => setSpeed(v)} />
              ))}
            </div>
            <button type="button" className="control-ghost" onClick={nextScene}>
              Nächste Szene →
            </button>
            <span className="controls__hint">Demo läuft automatisch · 5-gegen-5</span>
          </div>
        </section>

        <aside className="panel">
          <div className="card">
            <div className="card__head">
              <h2>Szene {hud.scene} / {hud.sceneCount}</h2>
              <span className={`tag tag--${hud.attacker}`}>
                Angriff {hud.attacker === 'home' ? HOME_TEAM.shortName : AWAY_TEAM.shortName}
              </span>
            </div>
            <p className="card__lead">{hud.playName}</p>
            <ul className="scene-list">
              {PLAYS.map((play, i) => (
                <li key={play.id} className={hud.scene === i + 1 ? 'is-active' : ''}>
                  <span className="scene-list__num">{String(i + 1).padStart(2, '0')}</span>
                  <span>{play.name.split(': ').slice(-1)[0]}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="card">
            <div className="card__head">
              <h2>Spielverlauf</h2>
              <span className="muted">letzte Aktionen</span>
            </div>
            <ul className="feed">
              {hud.feed.map((entry) => (
                <li key={entry.id}>
                  <span className={`feed__dot feed__dot--${entry.tone}`} />
                  <span className="feed__clock">{entry.clock}</span>
                  <span className="feed__text">{entry.text}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="card card--quiet">
            <h2>Datenvertrag</h2>
            <p>
              Die Ansicht erhält pro Frame Spieler, Puck und Effekte in Metern – Rink-Ursprung in der Mitte,
              x = Länge, y = Breite. Keine Spiellogik in der Komponente.
            </p>
            <p className="muted mono">src/rink · RinkView + MatchFrame</p>
          </div>
        </aside>
      </main>
    </div>
  );
}
