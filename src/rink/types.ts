import type { RefObject } from 'react';

/**
 * Datenvertrag der Live-Spielfeldansicht.
 *
 * Alle Koordinaten sind in Metern und beziehen sich auf ein Spielfeld
 * (60 x 30 m), das im Ursprung zentriert ist:
 *   x: -30 (linke Bande) .. +30 (rechte Bande)
 *   y: -15 (obere Bande) .. +15 (untere Bande)
 * Blickrichtung von oben. `facing` ist der Winkel in Radiant, 0 = +x.
 */

export type TeamId = 'home' | 'away';

export interface Vec2 {
  x: number;
  y: number;
}

export type SkaterRole = 'F' | 'D' | 'G';

export interface TeamAppearance {
  id: TeamId;
  /** Anzeigename, z. B. "EHC Nordstadt" */
  name: string;
  /** Kürzel für Scoreboard, z. B. "NOR" */
  shortName: string;
  /** Trikot-Grundfarbe */
  primary: string;
  /** Sekundärfarbe (Streifen, Nummern) */
  secondary: string;
  /** Akzentfarbe für Effekte (z. B. Puckführer-Ring) */
  accent: string;
}

export interface SkaterFrame {
  id: string;
  teamId: TeamId;
  number: number;
  role: SkaterRole;
  handedness: 'left' | 'right';
  position: Vec2;
  velocity: Vec2;
  /** Blickrichtung in Radiant, 0 = +x */
  facing: number;
  /** Animationsphase der Schritte (Radiant) */
  stridePhase: number;
  /** 0 = steht, 1 = volle Fahrt */
  effort: number;
  hasPuck: boolean;
}

export interface PuckFrame {
  position: Vec2;
  velocity: Vec2;
  /** Höhe über dem Eis in Metern (Pässe, Schüsse) */
  height: number;
  visible: boolean;
  ownerId: string | null;
}

export type RinkEffectKind = 'pass' | 'shot' | 'goal' | 'save' | 'whistle';

/** Kurzlebige Overlays (Passlinie, Schussstrahl, Tor-Impuls). */
export interface RinkEffect {
  id: string;
  kind: RinkEffectKind;
  teamId?: TeamId;
  from: Vec2;
  to: Vec2;
  /** Simulationszeit in Sekunden, zu der der Effekt begann */
  born: number;
  /** Sichtbarkeitsdauer in Sekunden */
  duration: number;
}

export interface MatchFrame {
  /** Simulationszeit in Sekunden (für Effekt-Alterung und Animationen) */
  time: number;
  skaters: SkaterFrame[];
  puck: PuckFrame;
  effects: RinkEffect[];
}

export interface RinkViewOptions {
  /** Puck-Spur anzeigen (Standard: true) */
  trails?: boolean;
  /** Rückennummern anzeigen (Standard: true) */
  numbers?: boolean;
  /** Effekte (Passlinien, Tor-Impulse) anzeigen (Standard: true) */
  effects?: boolean;
}

export interface RinkViewProps {
  /** Fertiger Frame. Für hochfrequente Demos alternativ `frameRef` nutzen. */
  frame?: MatchFrame | null;
  /** Mutable Ref auf den aktuellen Frame – vermeidet React-Renders pro Frame. */
  frameRef?: RefObject<MatchFrame | null>;
  teams: TeamAppearance[];
  options?: RinkViewOptions;
  className?: string;
}
