import type { Vec2 } from '../../rink/types';

/**
 * Demo-Choreografien.
 *
 * Alle Plays sind im "Angriff nach rechts"-System notiert:
 * das angreifende Team schießt auf das Tor bei x = +25.9, sein eigenes Tor
 * liegt bei x = -25.9. Für die andere Seite wird die Szene gespiegelt.
 *
 * Ein Beat beschreibt Ziele für die Rollen und (optional) die Puck-Aktion,
 * die beim Start des Beats ausgelöst wird. Die Spieler fahren diese Ziele
 * mit Beschleunigung/Tempo an, statt zu teleportieren.
 */

export type Role = 'F1' | 'F2' | 'F3' | 'D1' | 'D2';
export type Side = 'attacker' | 'defender';

export type Formation = Partial<Record<Role, Vec2>>;

export type PuckAction =
  | { kind: 'faceoff'; winner: Role }
  | { kind: 'carry'; by: Role }
  | { kind: 'pass'; from: Role; to: Role; speed?: number; arc?: number }
  | { kind: 'shot'; by: Role; speed?: number }
  | { kind: 'pickup'; by: Role; after?: number }
  | { kind: 'whistle'; hide?: boolean };

export interface Beat {
  label: string;
  duration: number;
  attacker: Formation;
  defender: Formation;
  puck?: PuckAction;
}

export interface PlayDef {
  id: string;
  name: string;
  summary: string;
  faceoff: {
    spot: Vec2;
    winner: Role;
    attacker: Formation;
    defender: Formation;
  };
  beats: Beat[];
}

const p = (x: number, y: number): Vec2 => ({ x, y });

export const PLAYS: PlayDef[] = [
  {
    id: 'cycle',
    name: 'Angriffsdrittel: Zyklus & Blauer-Linien-Schuss',
    summary: 'Bullygewinn, Umlauf hinter dem Tor, Pass an die blaue Linie, Verkehr vor dem Tor.',
    faceoff: {
      spot: p(19.4, -7),
      winner: 'F1',
      attacker: { F1: p(18.2, -6.2), F2: p(16.6, -1.6), F3: p(20.6, 4.4), D1: p(11.8, 5.8), D2: p(11.8, -3.2) },
      defender: { F1: p(20.8, -4.2), F2: p(19.4, 0.6), F3: p(16.2, -4.0), D1: p(24.0, -1.4), D2: p(23.8, 2.6) },
    },
    beats: [
      {
        label: 'F1 nimmt Tempo auf',
        duration: 1.8,
        attacker: { F1: p(23.4, -4.6), F2: p(19.2, 1.0), F3: p(21.0, 5.8), D1: p(12.6, 4.0), D2: p(12.6, -4.4) },
        defender: { F1: p(22.4, -5.2), F2: p(21.2, 0.2), F3: p(17.4, -6.4), D1: p(24.4, -1.6), D2: p(24.2, 3.0) },
        puck: { kind: 'carry', by: 'F1' },
      },
      {
        label: 'Umlauf hinter dem Tor',
        duration: 1.6,
        attacker: { F1: p(27.2, -0.4), F2: p(23.0, -1.2), F3: p(20.2, 4.6), D1: p(13.0, 3.2), D2: p(13.4, -4.2) },
        defender: { F1: p(24.4, -4.0), F2: p(23.2, -0.2), F3: p(18.6, -6.6), D1: p(24.8, 1.6), D2: p(23.0, 4.6) },
        puck: { kind: 'carry', by: 'F1' },
      },
      {
        label: 'Pass an die blaue Linie',
        duration: 1.6,
        attacker: { F1: p(26.0, 1.4), F2: p(23.6, -0.8), F3: p(19.6, 4.2), D1: p(13.6, 5.2), D2: p(14.6, -2.6) },
        defender: { F1: p(23.6, -3.4), F2: p(22.8, 0.8), F3: p(17.4, -2.2), D1: p(24.6, -0.8), D2: p(24.4, 2.6) },
        puck: { kind: 'pass', from: 'F1', to: 'D2', speed: 25, arc: 0.35 },
      },
      {
        label: 'D2 geht an der Linie',
        duration: 1.5,
        attacker: { D2: p(17.0, -4.8), F1: p(25.2, 2.2), F2: p(23.8, -0.4), F3: p(20.2, 4.4), D1: p(15.2, 4.6) },
        defender: { F1: p(23.0, -3.2), F2: p(23.2, 1.2), F3: p(19.2, -1.8), D1: p(24.8, -0.4), D2: p(24.6, 2.8) },
        puck: { kind: 'carry', by: 'D2' },
      },
      {
        label: 'Schuss von der blauen Linie',
        duration: 2.1,
        attacker: { D2: p(17.0, -4.8), F1: p(24.8, 2.6), F2: p(24.0, 0.4), F3: p(21.6, 3.8), D1: p(16.4, 5.2) },
        defender: { F1: p(24.2, -1.6), F2: p(23.4, 1.6), F3: p(21.0, -0.6), D1: p(25.0, -0.6), D2: p(24.8, 2.2) },
        puck: { kind: 'shot', by: 'D2' },
      },
      {
        label: 'Abpraller im Slot',
        duration: 2.4,
        attacker: { F3: p(21.4, -4.6), F2: p(23.4, -1.4), F1: p(24.4, 2.8), D1: p(17.6, 5.4), D2: p(18.0, -3.4) },
        defender: { F1: p(22.8, -6.2), F2: p(23.6, -1.8), F3: p(20.4, 0.8), D1: p(25.0, 0.4), D2: p(24.6, 3.2) },
        puck: { kind: 'pickup', by: 'F3', after: 0.3 },
      },
      {
        label: 'Zweiter Abschluss',
        duration: 2.0,
        attacker: { F3: p(23.4, -3.4), F2: p(24.2, -0.2), F1: p(24.6, 3.0), D1: p(19.0, 5.4), D2: p(19.0, -4.2) },
        defender: { F1: p(24.4, -2.4), F2: p(24.0, 0.8), F3: p(22.0, -1.4), D1: p(25.2, -0.2), D2: p(25.0, 2.8) },
        puck: { kind: 'shot', by: 'F3' },
      },
      {
        label: 'Abschluss',
        duration: 1.4,
        attacker: { F1: p(22.0, 1.0), F2: p(21.0, -2.0), F3: p(20.0, 3.0), D1: p(16.0, 4.0), D2: p(16.0, -3.0) },
        defender: { F1: p(22.0, -1.0), F2: p(22.0, 1.5), F3: p(20.0, -3.0), D1: p(24.0, 1.0), D2: p(24.0, -1.0) },
        puck: { kind: 'whistle' },
      },
    ],
  },
  {
    id: 'breakout',
    name: 'Spielaufbau: Breakout & 2-gegen-1',
    summary: 'Bully im eigenen Drittel, Rückspiel auf den Verteidiger, langer Pass ins Zentrum, Querpass vors Tor.',
    faceoff: {
      spot: p(-19.4, 7),
      winner: 'F1',
      attacker: { F1: p(-18.4, 6.2), F2: p(-16.6, 1.4), F3: p(-13.8, 8.4), D1: p(-22.6, 3.2), D2: p(-23.0, -1.0) },
      defender: { F1: p(-17.0, 4.4), F2: p(-14.2, 2.2), F3: p(-12.0, 5.2), D1: p(8.0, -3.0), D2: p(8.0, 3.0) },
    },
    beats: [
      {
        label: 'Rückspiel auf D1',
        duration: 1.5,
        attacker: { F1: p(-12.0, 4.6), F2: p(-8.0, 1.0), F3: p(-6.0, 7.0), D1: p(-20.6, 5.6), D2: p(-21.0, -2.0) },
        defender: { F1: p(-14.0, 4.2), F2: p(-10.0, 1.6), F3: p(-7.0, 5.0), D1: p(6.0, -3.0), D2: p(6.0, 3.0) },
        puck: { kind: 'pass', from: 'F1', to: 'D1', speed: 21, arc: 0.3 },
      },
      {
        label: 'Aufbau über links',
        duration: 2.6,
        attacker: { D1: p(-8.0, 9.6), F1: p(-2.0, 4.0), F2: p(2.0, -1.0), F3: p(0.0, 8.0), D2: p(-8.0, 0.0) },
        defender: { F1: p(-4.0, 6.0), F2: p(0.0, 2.0), F3: p(3.0, -3.0), D1: p(10.0, -2.0), D2: p(12.0, 4.0) },
        puck: { kind: 'carry', by: 'D1' },
      },
      {
        label: 'Langer Pass ins Zentrum',
        duration: 1.8,
        attacker: { F1: p(7.0, 2.0), F2: p(13.0, -4.0), F3: p(11.0, 6.0), D1: p(0.0, 4.0), D2: p(-3.0, -2.0) },
        defender: { F1: p(3.0, 3.0), F2: p(6.0, 5.0), F3: p(8.0, -2.0), D1: p(15.0, -1.0), D2: p(9.0, -6.0) },
        puck: { kind: 'pass', from: 'D1', to: 'F1', speed: 26, arc: 0.5 },
      },
      {
        label: '2-gegen-1',
        duration: 1.9,
        attacker: { F1: p(18.0, 2.4), F2: p(22.6, -3.6), F3: p(14.0, 7.0), D1: p(10.0, 3.0), D2: p(6.0, -2.0) },
        defender: { F1: p(10.0, 2.0), F2: p(14.0, 6.0), F3: p(12.0, -2.0), D1: p(21.4, 0.6), D2: p(16.0, -5.0) },
        puck: { kind: 'carry', by: 'F1' },
      },
      {
        label: 'Querpass vors Tor',
        duration: 1.2,
        attacker: { F1: p(21.0, 2.8), F2: p(24.0, -3.0), F3: p(18.0, 6.0), D1: p(13.0, 3.0), D2: p(9.0, -2.0) },
        defender: { F1: p(14.0, 2.0), F2: p(18.0, 5.0), F3: p(16.0, -2.0), D1: p(23.4, 0.4), D2: p(20.0, -5.0) },
        puck: { kind: 'pass', from: 'F1', to: 'F2', speed: 27, arc: 0.2 },
      },
      {
        label: 'Direktabnahme',
        duration: 1.9,
        attacker: { F1: p(23.8, 2.6), F2: p(24.0, -3.0), F3: p(20.0, 5.0), D1: p(15.0, 3.0), D2: p(12.0, -2.0) },
        defender: { F1: p(18.0, 1.0), F2: p(20.0, 5.0), F3: p(20.0, -2.0), D1: p(25.0, 0.8), D2: p(23.0, -4.0) },
        puck: { kind: 'shot', by: 'F2' },
      },
      {
        label: 'Nachstossen',
        duration: 2.2,
        attacker: { F1: p(23.0, -6.0), F2: p(23.6, -2.0), F3: p(22.0, 2.0), D1: p(17.0, 3.0), D2: p(15.0, -3.0) },
        defender: { F1: p(21.0, -3.0), F2: p(22.0, 2.0), F3: p(20.0, -6.0), D1: p(25.0, -1.0), D2: p(24.0, 2.0) },
        puck: { kind: 'pickup', by: 'F1', after: 0.4 },
      },
      {
        label: 'Abschluss',
        duration: 1.4,
        attacker: { F1: p(22.0, -4.0), F2: p(22.0, 0.0), F3: p(20.0, 3.0), D1: p(16.0, 2.0), D2: p(16.0, -3.0) },
        defender: { F1: p(22.0, -2.0), F2: p(22.0, 2.0), F3: p(20.0, -5.0), D1: p(25.0, 0.0), D2: p(24.0, 3.0) },
        puck: { kind: 'whistle' },
      },
    ],
  },
  {
    id: 'touchpass',
    name: 'Schnelles Passspiel & Direktabnahme',
    summary: 'Neutrales Bully, Drittel-Eintritt, mehrere Direktpässe an der Bande, Abschluss aus dem Slot.',
    faceoff: {
      spot: p(-7.4, 7),
      winner: 'F1',
      attacker: { F1: p(-6.4, 6.2), F2: p(-4.0, 4.2), F3: p(-2.4, 9.0), D1: p(-13.0, 5.0), D2: p(-13.0, -3.0) },
      defender: { F1: p(-5.2, 4.4), F2: p(-7.0, 9.2), F3: p(-1.6, 5.6), D1: p(6.0, 4.4), D2: p(6.0, -3.0) },
    },
    beats: [
      {
        label: 'Vorstoss durch das Zentrum',
        duration: 2.0,
        attacker: { F1: p(4.0, 7.2), F2: p(8.0, 3.0), F3: p(9.0, -3.0), D1: p(-4.0, 4.0), D2: p(-6.0, -4.0) },
        defender: { F1: p(0.0, 5.0), F2: p(4.0, 9.0), F3: p(6.0, 1.0), D1: p(15.0, 2.0), D2: p(17.0, -3.0) },
        puck: { kind: 'carry', by: 'F1' },
      },
      {
        label: 'Eintritt ins Drittel',
        duration: 1.7,
        attacker: { F1: p(17.0, 8.2), F2: p(20.0, 1.0), F3: p(21.0, -4.0), D1: p(10.0, 3.0), D2: p(9.0, -5.0) },
        defender: { F1: p(12.0, 6.0), F2: p(16.0, 2.0), F3: p(18.0, -3.0), D1: p(22.0, 1.0), D2: p(24.0, -2.0) },
        puck: { kind: 'carry', by: 'F1' },
      },
      {
        label: 'Direktpass an die Grundlinie',
        duration: 1.3,
        attacker: { F1: p(21.0, 7.6), F2: p(22.0, 0.0), F3: p(24.0, -6.0), D1: p(13.0, 3.0), D2: p(12.0, -5.0) },
        defender: { F1: p(19.0, 5.0), F2: p(20.0, 0.0), F3: p(23.0, -4.0), D1: p(24.0, 1.0), D2: p(24.0, -3.0) },
        puck: { kind: 'pass', from: 'F1', to: 'F3', speed: 26, arc: 0.25 },
      },
      {
        label: 'Querpass in den Slot',
        duration: 1.1,
        attacker: { F1: p(22.0, 2.0), F2: p(22.4, -0.8), F3: p(24.0, -5.0), D1: p(14.0, 2.0), D2: p(13.0, -4.0) },
        defender: { F1: p(21.0, 3.0), F2: p(22.0, -1.0), F3: p(23.0, -3.0), D1: p(25.0, 0.0), D2: p(25.0, -2.0) },
        puck: { kind: 'pass', from: 'F3', to: 'F2', speed: 24, arc: 0.15 },
      },
      {
        label: 'Direktabnahme',
        duration: 1.9,
        attacker: { F1: p(23.0, 2.4), F2: p(22.6, -0.8), F3: p(23.0, -4.0), D1: p(15.0, 2.0), D2: p(14.0, -4.0) },
        defender: { F1: p(22.0, 2.0), F2: p(23.0, 0.0), F3: p(23.0, -3.0), D1: p(25.0, 0.4), D2: p(25.0, -1.6) },
        puck: { kind: 'shot', by: 'F2' },
      },
      {
        label: 'Abpraller',
        duration: 2.2,
        attacker: { F1: p(22.0, 3.0), F2: p(23.0, -0.4), F3: p(22.0, -4.0), D1: p(16.0, 2.0), D2: p(15.0, -4.0) },
        defender: { F1: p(22.0, 1.0), F2: p(23.0, -1.0), F3: p(22.0, -3.0), D1: p(25.0, 1.0), D2: p(25.0, -2.0) },
        puck: { kind: 'pickup', by: 'F1', after: 0.35 },
      },
      {
        label: 'Abschluss',
        duration: 1.3,
        attacker: { F1: p(22.0, 1.0), F2: p(22.0, -1.0), F3: p(21.0, -3.0), D1: p(16.0, 2.0), D2: p(16.0, -3.0) },
        defender: { F1: p(22.0, 0.0), F2: p(23.0, -1.0), F3: p(22.0, -3.0), D1: p(25.0, 0.0), D2: p(25.0, -2.0) },
        puck: { kind: 'whistle' },
      },
    ],
  },
];
