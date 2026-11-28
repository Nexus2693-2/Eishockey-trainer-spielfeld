import type { TeamId, Vec2 } from './types';

/** Spielfeldmaße in Metern (IIHF-nah, leicht stilisiert). */
export const RINK = {
  length: 60,
  width: 30,
  halfLength: 30,
  halfWidth: 15,
  cornerRadius: 8.2,
  boardWidth: 0.5,
  goalLineX: 25.9,
  goalHalfWidth: 0.92,
  goalDepth: 1.5,
  creaseRadius: 1.9,
  blueLineX: 8.6,
  centerCircleRadius: 4.5,
  faceoffRadius: 4.5,
  endFaceoffX: 19.4,
  neutralFaceoffX: 7.4,
  faceoffY: 7,
  /** visueller Rand um das Spielfeld */
  margin: 3.4,
} as const;

/** Bereich, in dem sich Spieler aufhalten dürfen. */
export const PLAY_BOUNDS = { x: 29.0, y: 14.0 } as const;

/** Angriffsziel eines Teams (das Tor, auf das es schießt). */
export function attackGoalX(team: TeamId): number {
  return team === 'home' ? RINK.goalLineX : -RINK.goalLineX;
}

/** Eigenes Tor eines Teams. */
export function ownGoalX(team: TeamId): number {
  return -attackGoalX(team);
}

export function otherTeam(team: TeamId): TeamId {
  return team === 'home' ? 'away' : 'home';
}

export function clampToPlayArea(p: Vec2, margin = 0.75): Vec2 {
  return {
    x: Math.max(-PLAY_BOUNDS.x + margin, Math.min(PLAY_BOUNDS.x - margin, p.x)),
    y: Math.max(-PLAY_BOUNDS.y + margin, Math.min(PLAY_BOUNDS.y - margin, p.y)),
  };
}
