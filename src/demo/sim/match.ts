import type { MatchFrame, RinkEffect, RinkEffectKind, SkaterFrame, TeamId, Vec2 } from '../../rink/types';
import { RINK, attackGoalX, otherTeam, ownGoalX, clampToPlayArea } from '../../rink/geometry';
import { AWAY_TEAM, HOME_TEAM } from '../teams';
import {
  add,
  clamp,
  clamp01,
  dist,
  easeInOut,
  lerpVec,
  makeRng,
  mul,
  norm,
  sub,
  wrapAngle,
  type Rng,
} from './math';
import { PLAYS, type Beat, type Formation, type PlayDef, type PuckAction, type Role } from './plays';

/* ------------------------------------------------------------------ */
/* Interne Simulationsmodelle                                          */
/* ------------------------------------------------------------------ */

interface SimSkater {
  id: string;
  teamId: TeamId;
  number: number;
  role: 'F' | 'D' | 'G';
  pos: Vec2;
  vel: Vec2;
  /** Laufrichtung (bestimmt Bewegung) */
  facing: number;
  /** sichtbare Körper-/Schlägerausrichtung (kann zum Puck aufdrehen) */
  viewFacing: number;
  stridePhase: number;
  effort: number;
  target: Vec2;
  handedness: 1 | -1;
  maxSpeed: number;
  accel: number;
  phaseOffset: number;
  /** kurzfristige Blickrichtung (Passgeber/Empfänger), überschreibt die Laufrichtung */
  lookAt: Vec2 | null;
  lookUntil: number;
  lookRate: number;
}

interface PassFlight {
  kind: 'pass';
  t: number;
  dur: number;
  start: Vec2;
  /** beim Abspielen fixierter Zielpunkt (geradlinige Bahn) */
  aim: Vec2;
  receiverId: string;
  arc: number;
}

interface ShotFlight {
  kind: 'shot';
  t: number;
  dur: number;
  start: Vec2;
  aim: Vec2;
  shooterId: string;
  team: TeamId;
  outcome: 'goal' | 'rebound' | 'freeze';
}

type Flight = PassFlight | ShotFlight;

interface PuckSim {
  pos: Vec2;
  vel: Vec2;
  height: number;
  owner: string | null;
  flight: Flight | null;
  visible: boolean;
}

interface CompiledBeat {
  label: string;
  duration: number;
  targets: { skaterId: string; point: Vec2 }[];
  action?: PuckAction;
  faceoffWinner?: string;
}

export type MatchPhase = 'live' | 'celebrate' | 'stoppage';

export interface FeedEntry {
  id: number;
  text: string;
  tone: TeamId | 'neutral';
  clock: string;
}

export interface MatchHud {
  homeScore: number;
  awayScore: number;
  homeShots: number;
  awayShots: number;
  clock: number;
  period: number;
  phase: MatchPhase;
  playName: string;
  scene: number;
  sceneCount: number;
  attacker: TeamId;
  feed: FeedEntry[];
}

/* ------------------------------------------------------------------ */
/* Kader                                                               */
/* ------------------------------------------------------------------ */

const ROSTER: Record<TeamId, { role: Role | 'G'; number: number }[]> = {
  home: [
    { role: 'F1', number: 11 },
    { role: 'F2', number: 22 },
    { role: 'F3', number: 88 },
    { role: 'D1', number: 4 },
    { role: 'D2', number: 5 },
    { role: 'G', number: 31 },
  ],
  away: [
    { role: 'F1', number: 9 },
    { role: 'F2', number: 17 },
    { role: 'F3', number: 44 },
    { role: 'D1', number: 7 },
    { role: 'D2', number: 52 },
    { role: 'G', number: 35 },
  ],
};

const PERIOD_LENGTH = 20 * 60;
const MIRROR = (p: Vec2, mirrored: boolean): Vec2 => ({ x: mirrored ? -p.x : p.x, y: p.y });

/* ------------------------------------------------------------------ */
/* Simulation                                                          */
/* ------------------------------------------------------------------ */

export class MatchSimulation {
  private skaters: SimSkater[] = [];
  private byId = new Map<string, SimSkater>();
  private roles = {
    attacker: {} as Record<Role, SimSkater>,
    defender: {} as Record<Role, SimSkater>,
  };
  private puck: PuckSim = {
    pos: { x: 0, y: 0 },
    vel: { x: 0, y: 0 },
    height: 0,
    owner: null,
    flight: null,
    visible: false,
  };
  private targets = new Map<string, Vec2>();
  private hover = new Map<string, number>();
  private effects: RinkEffect[] = [];
  private effectId = 0;
  private feed: FeedEntry[] = [];
  private feedId = 0;
  private rng: Rng = makeRng(0x5eed1);

  private time = 0;
  private clock = 12 * 60 + 41;
  private period = 2;
  private score = { home: 2, away: 1 };
  private shots = { home: 14, away: 9 };

  private playDef: PlayDef = PLAYS[0];
  private beats: CompiledBeat[] = [];
  private beatIndex = 0;
  private beatElapsed = 0;
  private sequenceIndex = -1;
  private attackerTeam: TeamId = 'home';
  private mirrored = false;
  private formation = { attacker: {} as Formation, defender: {} as Formation };

  private phase: MatchPhase = 'live';
  private phaseTimer = 0;
  private chaserId: string | null = null;
  private chaserAt = 0;
  private pendingPass: { passer: SimSkater; receiver: SimSkater; speed: number; arc: number; at: number } | null = null;
  private goalieDive: { teamId: TeamId; y: number; until: number } | null = null;

  constructor() {
    this.createSkaters();
    this.startNextPlay();
  }

  /* ---------------------------- Aufbau ---------------------------- */

  private createSkaters(): void {
    for (const teamId of ['home', 'away'] as TeamId[]) {
      const dir = teamId === 'home' ? 1 : -1;
      ROSTER[teamId].forEach((entry, i) => {
        const isGoalie = entry.role === 'G';
        const role = isGoalie ? 'G' : (entry.role.startsWith('F') ? 'F' : 'D');
        const id = `${teamId}-${entry.number}`;
        const lane = (i - 2) * 4.5;
        const pos = isGoalie
          ? { x: ownGoalX(teamId) + dir * 1.2, y: 0 }
          : { x: dir * (-4 - i * 2.4), y: lane * 0.9 };
        const skater: SimSkater = {
          id,
          teamId,
          number: entry.number,
          role,
          pos,
          vel: { x: 0, y: 0 },
          facing: teamId === 'home' ? 0 : Math.PI,
          viewFacing: teamId === 'home' ? 0 : Math.PI,
          stridePhase: this.rng.range(0, Math.PI * 2),
          effort: 0,
          target: { ...pos },
          handedness: isGoalie ? 1 : i % 2 === 0 ? 1 : -1,
          maxSpeed: isGoalie ? 4.2 : role === 'D' ? 8.0 : 8.6,
          accel: isGoalie ? 10 : 9.5,
          phaseOffset: this.rng.range(0, Math.PI * 2),
          lookAt: null,
          lookUntil: 0,
          lookRate: 8,
        };
        this.skaters.push(skater);
        this.byId.set(id, skater);
        this.targets.set(id, { ...pos });
      });
    }
  }

  private roleMap(teamId: TeamId): Record<Role, SimSkater> {
    const map = {} as Record<Role, SimSkater>;
    for (const entry of ROSTER[teamId]) {
      if (entry.role === 'G') continue;
      map[entry.role as Role] = this.byId.get(`${teamId}-${entry.number}`)!;
    }
    return map;
  }

  private startNextPlay(): void {
    this.sequenceIndex++;
    const def = PLAYS[this.sequenceIndex % PLAYS.length];
    this.playDef = def;
    this.attackerTeam = this.sequenceIndex % 2 === 0 ? 'home' : 'away';
    this.mirrored = this.attackerTeam === 'away';
    this.roles = {
      attacker: this.roleMap(this.attackerTeam),
      defender: this.roleMap(otherTeam(this.attackerTeam)),
    };
    this.formation = {
      attacker: { ...def.faceoff.attacker },
      defender: { ...def.faceoff.defender },
    };
    this.beats = this.compileBeats(def);
    this.phase = 'live';
    this.phaseTimer = 0;
    this.chaserId = null;
    this.beatIndex = 0;
    this.beatElapsed = 0;
    this.puck.owner = null;
    this.puck.flight = null;
    this.puck.vel = { x: 0, y: 0 };
    this.puck.height = 0;
    this.puck.visible = false;
    const spot = MIRROR(def.faceoff.spot, this.mirrored);
    this.puck.pos = { ...spot };
    this.applyBeat(this.beats[0]);
  }

  private compileBeats(def: PlayDef): CompiledBeat[] {
    const resetTargets = this.formationTargets(def.faceoff.attacker, def.faceoff.defender);
    const spot = MIRROR(def.faceoff.spot, this.mirrored);
    const winner = this.roles.attacker[def.faceoff.winner];
    const beats: CompiledBeat[] = [
      {
        label: 'Unterbrechung',
        duration: 1.6,
        targets: resetTargets,
        action: { kind: 'whistle', hide: true },
      },
      {
        label: 'Bully',
        duration: 0.9,
        targets: resetTargets,
        action: { kind: 'faceoff', winner: def.faceoff.winner },
        faceoffWinner: winner?.id,
      },
    ];

    for (const beat of def.beats) {
      this.formation.attacker = { ...this.formation.attacker, ...beat.attacker };
      this.formation.defender = { ...this.formation.defender, ...beat.defender };
      beats.push({
        label: beat.label,
        duration: beat.duration,
        targets: this.formationTargets(this.formation.attacker, this.formation.defender),
        action: beat.puck,
      });
    }
    return beats;
  }

  private formationTargets(attacker: Formation, defender: Formation): CompiledBeat['targets'] {
    const targets: CompiledBeat['targets'] = [];
    for (const role of Object.keys(attacker) as Role[]) {
      const sk = this.roles.attacker[role];
      const point = attacker[role];
      if (sk && point) targets.push({ skaterId: sk.id, point: MIRROR(point, this.mirrored) });
    }
    for (const role of Object.keys(defender) as Role[]) {
      const sk = this.roles.defender[role];
      const point = defender[role];
      if (sk && point) targets.push({ skaterId: sk.id, point: MIRROR(point, this.mirrored) });
    }
    return targets;
  }

  private applyBeat(beat: CompiledBeat): void {
    for (const t of beat.targets) this.targets.set(t.skaterId, t.point);
    if (!beat.action) return;
    const action = beat.action;
    switch (action.kind) {
      case 'faceoff': {
        this.puck.owner = null;
        this.puck.flight = null;
        this.puck.vel = { x: 0, y: 0 };
        this.puck.pos = MIRROR(this.playDef.faceoff.spot, this.mirrored);
        this.puck.visible = true;
        break;
      }
      case 'whistle': {
        this.puck.owner = null;
        this.puck.flight = null;
        this.puck.vel = { x: 0, y: 0 };
        // beim Pfiff bleibt der Puck zunächst liegen; erst zur neuen Szene
        // wird er unsichtbar zum Bullypunkt gelegt
        if (action.hide) this.puck.visible = false;
        break;
      }
      case 'carry': {
        const sk = this.roles.attacker[action.by];
        // nie mitten im Flug an einen Spieler hängen
        if (sk && !this.puck.flight && (this.puck.owner === null || this.puck.owner === sk.id)) {
          this.puck.owner = sk.id;
          this.puck.visible = true;
        }
        break;
      }
      case 'pickup': {
        const sk = this.roles.attacker[action.by];
        if (sk) {
          this.chaserId = sk.id;
          this.chaserAt = this.time + (action.after ?? 0.35);
        }
        break;
      }
      case 'pass':
        this.beginPass(action);
        break;
      case 'shot':
        this.beginShot(action);
        break;
    }
  }

  private pushEffect(kind: RinkEffectKind, teamId: TeamId | undefined, from: Vec2, to: Vec2, duration: number): void {
    this.effects.push({
      id: `fx-${this.effectId++}`,
      kind,
      teamId,
      from: { ...from },
      to: { ...to },
      born: this.time,
      duration,
    });
    if (this.effects.length > 24) this.effects.splice(0, this.effects.length - 24);
  }

  private addFeed(text: string, tone: TeamId | 'neutral'): void {
    this.feed.unshift({ id: this.feedId++, text, tone, clock: formatClock(this.clock) });
    if (this.feed.length > 8) this.feed.length = 8;
  }

  private teamName(team: TeamId): string {
    return team === 'home' ? HOME_TEAM.name : AWAY_TEAM.name;
  }

  private goalieOf(team: TeamId): SimSkater {
    return this.skaters.find((s) => s.teamId === team && s.role === 'G')!;
  }

  /* --------------------------- Puckaktionen --------------------------- */

  private beginPass(action: Extract<PuckAction, { kind: 'pass' }>): void {
    const passer = this.roles.attacker[action.from];
    const receiver = this.roles.attacker[action.to];
    if (!passer || !receiver || this.puck.owner !== passer.id || this.puck.flight) return;
    this.flushPendingPass();
    // Ausholen: Körper/Schläger zum Empfänger öffnen, der Puck löst sich kurz danach
    this.lookAt(passer, this.stickPos(receiver), 0.45, 10);
    this.lookAt(receiver, this.puck.pos, 0.55, 8);
    this.pendingPass = {
      passer,
      receiver,
      speed: action.speed ?? 24,
      arc: action.arc ?? 0.2,
      at: this.time + 0.14,
    };
  }

  private flushPendingPass(): void {
    if (this.pendingPass) this.releasePass();
  }

  private releasePass(): void {
    const pass = this.pendingPass;
    if (!pass) return;
    this.pendingPass = null;
    if (this.puck.owner !== pass.passer.id) return;

    // Puck löst sich dort, wo er gerade am Schläger liegt (kein Nachsetzen)
    const start = { ...this.puck.pos };
    this.puck.owner = null;

    // Treffpunkt mit der Bewegung des Empfängers vorausberechnen
    let aim = this.stickPos(pass.receiver);
    for (let i = 0; i < 3; i++) {
      const flight = Math.max(0.2, dist(start, aim) / pass.speed);
      aim = add(this.stickPos(pass.receiver), mul(pass.receiver.vel, flight * 0.85));
    }
    const dur = Math.max(0.2, dist(start, aim) / pass.speed);
    this.puck.flight = {
      kind: 'pass',
      t: 0,
      dur,
      start,
      aim,
      receiverId: pass.receiver.id,
      arc: pass.arc,
    };
    this.pushEffect('pass', pass.passer.teamId, start, aim, 0.4);
    this.addFeed(`Pass #${pass.passer.number} → #${pass.receiver.number}`, pass.passer.teamId);
  }

  private lookAt(sk: SimSkater, point: Vec2, seconds: number, rate = 8): void {
    sk.lookAt = { x: point.x, y: point.y };
    sk.lookUntil = this.time + seconds;
    sk.lookRate = rate;
  }

  private beginShot(action: Extract<PuckAction, { kind: 'shot' }>): void {
    this.flushPendingPass();
    const shooter = this.roles.attacker[action.by];
    if (!shooter || this.puck.owner !== shooter.id || this.puck.flight) return;
    const attackingTeam = shooter.teamId;
    const defending = otherTeam(attackingTeam);
    const goalie = this.goalieOf(defending);
    const goalX = attackGoalX(attackingTeam);
    const start = { ...this.puck.pos };
    const distance = Math.hypot(goalX - start.x, goalie.pos.y - start.y);
    const saveChance = clamp(0.8 - Math.abs(goalie.pos.y) * 0.012 - (distance > 16 ? 0.05 : 0), 0.52, 0.86);
    const saved = this.rng.chance(saveChance);
    const goalieY = goalie.pos.y;
    let aimY: number;
    if (saved) {
      aimY = clamp(goalieY + this.rng.range(-0.45, 0.45), -0.84, 0.84);
    } else {
      const far = goalieY > 0 ? -1 : 1;
      aimY = clamp(goalieY + far * this.rng.range(1.0, 1.75), -0.88, 0.88);
      if (Math.abs(aimY - goalieY) < 0.65) aimY = clamp(goalieY + far * 0.85, -0.88, 0.88);
    }
    const aim = { x: goalX, y: aimY };
    const outcome: ShotFlight['outcome'] = !saved ? 'goal' : this.rng.chance(0.7) ? 'rebound' : 'freeze';
    const dur = clamp(distance / (action.speed ?? 34), 0.14, 0.55);
    this.puck.flight = {
      kind: 'shot',
      t: 0,
      dur,
      start,
      aim,
      shooterId: shooter.id,
      team: attackingTeam,
      outcome,
    };
    this.puck.owner = null;
    this.shots[attackingTeam]++;
    this.goalieDive = { teamId: defending, y: aimY, until: this.time + dur + 0.4 };
    this.pushEffect('shot', attackingTeam, start, aim, 0.5);
    this.addFeed(`Schuss #${shooter.number} (${this.teamName(attackingTeam)})`, attackingTeam);
  }

  private resolveShot(flight: ShotFlight): void {
    const shooter = this.byId.get(flight.shooterId)!;
    const defending = otherTeam(shooter.teamId);
    const goalie = this.goalieOf(defending);
    this.puck.flight = null;
    this.puck.height = 0;
    this.goalieDive = null;

    if (flight.outcome === 'goal') {
      this.puck.pos = { x: flight.aim.x + (flight.aim.x > 0 ? 0.45 : -0.45), y: flight.aim.y };
      this.puck.vel = { x: 0, y: 0 };
      this.score[shooter.teamId]++;
      this.pushEffect('goal', shooter.teamId, flight.aim, flight.aim, 3.0);
      this.addFeed(`TOR! #${shooter.number} trifft für ${this.teamName(shooter.teamId)}`, shooter.teamId);
      this.startCelebration(shooter.teamId);
      return;
    }

    if (flight.outcome === 'rebound') {
      this.puck.pos = { ...flight.aim };
      const dir = norm({ x: flight.aim.x > 0 ? -1 : 1, y: this.rng.range(-0.9, 0.9) });
      this.puck.vel = mul(dir, this.rng.range(7, 12));
      this.pushEffect('save', defending, goalie.pos, goalie.pos, 0.8);
      this.addFeed(`Save #${goalie.number} (${this.teamName(defending)})`, defending);
      return;
    }

    this.puck.pos = { ...flight.aim };
    this.puck.vel = { x: 0, y: 0 };
    this.pushEffect('save', defending, goalie.pos, goalie.pos, 1.0);
    this.addFeed(`#${goalie.number} friert den Puck ein`, defending);
    this.startStoppage(1.2);
  }

  private startCelebration(team: TeamId): void {
    this.phase = 'celebrate';
    this.phaseTimer = 3.0;
    this.chaserId = null;
    const goalX = attackGoalX(team);
    for (const s of this.skaters) {
      if (s.role === 'G') continue;
      if (s.teamId === team) {
        this.targets.set(s.id, {
          x: goalX + (goalX > 0 ? -2.5 : 2.5) + this.rng.range(-2.5, 2.5),
          y: clamp(s.pos.y * 0.6 + this.rng.range(-2, 2), -11, 11),
        });
      } else {
        this.targets.set(s.id, { x: this.rng.range(-6, 6), y: this.rng.range(-9, 9) });
      }
    }
  }

  private startStoppage(seconds: number): void {
    this.phase = 'stoppage';
    this.phaseTimer = seconds;
    this.chaserId = null;
    this.pushEffect('whistle', undefined, this.puck.pos, this.puck.pos, 0.9);
  }

  /* ----------------------------- Tick ----------------------------- */

  advance(dt: number): void {
    const step = 1 / 120;
    let remaining = Math.min(dt, 0.12);
    while (remaining > 0) {
      const d = Math.min(step, remaining);
      this.tick(d);
      remaining -= d;
    }
  }

  private tick(dt: number): void {
    this.time += dt;
    if (this.effects.length > 0 && this.effects[0].born + this.effects[0].duration + 1 < this.time - 6) {
      this.effects = this.effects.filter((e) => this.time - e.born < e.duration + 1);
    }

    if (this.phase === 'live') {
      this.clock -= dt * 7.5;
      if (this.clock <= 0) {
        this.period = this.period >= 3 ? 1 : this.period + 1;
        this.clock = PERIOD_LENGTH;
        if (this.period === 1) {
          this.score = { home: 0, away: 0 };
          this.shots = { home: 0, away: 0 };
        }
      }
      this.advanceBeats(dt);
    } else {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) this.startNextPlay();
    }

    if (this.pendingPass && this.time >= this.pendingPass.at) this.releasePass();
    this.stepSkaters(dt);
    this.stepPuck(dt);
  }

  private advanceBeats(dt: number): void {
    const beat = this.beats[this.beatIndex];
    if (!beat) {
      this.startStoppage(0.6);
      return;
    }
    this.beatElapsed += dt;
    if (this.beatElapsed < beat.duration) return;
    // Bully erst anpfeifen, wenn die Spieler wirklich in Position sind
    if (beat.faceoffWinner && this.beatElapsed < beat.duration + 4) {
      if (!this.faceoffReady(beat.faceoffWinner)) return;
    }

    if (beat.faceoffWinner) {
      const winner = this.byId.get(beat.faceoffWinner);
      if (winner) {
        this.puck.owner = winner.id;
        this.puck.flight = null;
        this.puck.visible = true;
      }
    }

    this.beatIndex++;
    this.beatElapsed = 0;
    if (this.beatIndex >= this.beats.length) {
      this.startStoppage(1.0);
      return;
    }
    this.applyBeat(this.beats[this.beatIndex]);
  }

  /** Puckposition am Schlägerblatt eines Spielers. */
  private stickPos(s: SimSkater): Vec2 {
    const fx = Math.cos(s.viewFacing);
    const fy = Math.sin(s.viewFacing);
    return {
      x: s.pos.x + fx * 1.24 - fy * 0.6 * s.handedness,
      y: s.pos.y + fy * 1.24 + fx * 0.6 * s.handedness,
    };
  }

  /** Stehen Bully-Teilnehmer bereit? Verhindert, dass der Puck quer zum Bullypunkt springt. */
  private faceoffReady(winnerId: string): boolean {
    const winner = this.byId.get(winnerId);
    if (!winner) return true;
    const winnerTarget = this.targets.get(winner.id);
    if (winnerTarget && dist(winner.pos, winnerTarget) > 1.1) return false;
    let close = 0;
    let total = 0;
    for (const s of this.skaters) {
      if (s.role === 'G') continue;
      const t = this.targets.get(s.id);
      if (!t) continue;
      total++;
      if (dist(s.pos, t) < 3.2) close++;
    }
    return total === 0 || close >= Math.ceil(total * 0.6);
  }

  private stepSkaters(dt: number): void {
    for (const s of this.skaters) {
      let target = this.targets.get(s.id) ?? s.pos;

      if (s.role === 'G') {
        target = this.goalieTarget(s);
      } else if (this.chaserId === s.id) {
        target = this.puck.pos;
        // Puck mit dem Schläger aufnehmen, nicht mit dem Rücken
        if (dist(s.pos, this.puck.pos) < 3.2) this.lookAt(s, this.puck.pos, 0.15, 8);
      } else {
        const phase = (this.hover.get(s.id) ?? s.phaseOffset) + dt * 0.3;
        this.hover.set(s.id, phase);
        const amp = this.puck.owner === s.id ? 0.16 : 0.7;
        target = {
          x: target.x + Math.cos(phase) * amp,
          y: target.y + Math.sin(phase * 1.27) * amp,
        };
      }

      this.moveSkater(s, target, dt);

      // Schultern/Schläger zum Puck aufdrehen, ohne die Laufrichtung zu ändern
      let targetView = s.facing;
      if (s.lookAt) {
        if (this.time < s.lookUntil) {
          const want = Math.atan2(s.lookAt.y - s.pos.y, s.lookAt.x - s.pos.x);
          targetView = wrapAngle(s.facing + clamp(wrapAngle(want - s.facing), -0.55, 0.55));
        } else {
          s.lookAt = null;
        }
      }
      const viewDiff = wrapAngle(targetView - s.viewFacing);
      s.viewFacing = wrapAngle(s.viewFacing + clamp(viewDiff, -9 * dt, 9 * dt));
    }

    this.separate();

    for (const s of this.skaters) {
      if (s.role !== 'G') continue;
      const want = Math.atan2(this.puck.pos.y - s.pos.y, this.puck.pos.x - s.pos.x);
      const diff = wrapAngle(want - s.facing);
      s.facing = wrapAngle(s.facing + clamp(diff, -5.5 * dt, 5.5 * dt));
      s.viewFacing = s.facing;
    }
  }

  private moveSkater(s: SimSkater, target: Vec2, dt: number): void {
    const toTarget = sub(target, s.pos);
    const d = Math.hypot(toTarget.x, toTarget.y);
    const sp = Math.hypot(s.vel.x, s.vel.y);
    const desiredAngle = d > 0.05 ? Math.atan2(toTarget.y, toTarget.x) : s.facing;
    const diff = wrapAngle(desiredAngle - s.facing);

    // Drehrate: im Stand wendig, bei Tempo weite Bögen
    const maxTurn = s.role === 'G' ? 7.5 : clamp(7.4 - sp * 0.55, 3.0, 7.4);
    s.facing = wrapAngle(s.facing + clamp(diff, -maxTurn * dt, maxTurn * dt));

    const arrive = s.role === 'G' ? 1.0 : 2.6;
    let targetSpeed = s.maxSpeed;
    if (d < arrive) targetSpeed *= Math.pow(clamp01(d / arrive), 0.72);
    if (s.role !== 'G') {
      const align = Math.cos(diff);
      if (align < 0.25) targetSpeed *= clamp(0.5 + (align + 1) * 0.32, 0.5, 1);
      // Bremskurve: kein Überschießen und kein Kreisen um den Zielpunkt
      targetSpeed = Math.min(targetSpeed, 3.4 * Math.sqrt(d));
      if (d < 0.4 && sp < 2.5) targetSpeed = 0;
    }

    const fx = Math.cos(s.facing);
    const fy = Math.sin(s.facing);
    const forward = s.vel.x * fx + s.vel.y * fy;
    const accel = clamp((targetSpeed - forward) * 5.5, -s.accel, s.accel);
    s.vel.x += fx * accel * dt;
    s.vel.y += fy * accel * dt;

    // Kante greift: Quergeschwindigkeit wird abgebaut statt zu driften
    const rx = -fy;
    const ry = fx;
    const lateral = s.vel.x * rx + s.vel.y * ry;
    const grip = 1 - Math.exp(-(s.role === 'G' ? 10 : 7) * dt);
    s.vel.x -= rx * lateral * grip;
    s.vel.y -= ry * lateral * grip;

    s.pos = add(s.pos, mul(s.vel, dt));
    const bounded = clampToPlayArea(s.pos, s.role === 'G' ? 1.2 : 0.65);
    if (bounded.x !== s.pos.x) s.vel.x = 0;
    if (bounded.y !== s.pos.y) s.vel.y = 0;
    s.pos = bounded;

    const speed = Math.hypot(s.vel.x, s.vel.y);
    s.stridePhase += dt * (1.4 + speed * 1.25);
    s.effort += (clamp01(speed / 7.8) - s.effort) * (1 - Math.exp(-8 * dt));
  }

  private separate(): void {
    const minDist = 1.55;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < this.skaters.length; i++) {
        for (let j = i + 1; j < this.skaters.length; j++) {
          const a = this.skaters[i];
          const b = this.skaters[j];
          const dx = b.pos.x - a.pos.x;
          const dy = b.pos.y - a.pos.y;
          const d = Math.hypot(dx, dy);
          const limit = a.role === 'G' || b.role === 'G' ? 1.35 : minDist;
          if (d < 1e-4 || d >= limit) continue;
          const nx = dx / d;
          const ny = dy / d;
          const overlap = limit - d;
          // Torhüter bleiben in ihrer Position, Feldspieler weichen aus
          const aShare = a.role === 'G' ? 0 : b.role === 'G' ? 1 : 0.5;
          const bShare = 1 - aShare;
          a.pos = { x: a.pos.x - nx * overlap * aShare, y: a.pos.y - ny * overlap * aShare };
          b.pos = { x: b.pos.x + nx * overlap * bShare, y: b.pos.y + ny * overlap * bShare };
        }
      }
    }
  }

  private goalieTarget(g: SimSkater): Vec2 {
    const ownX = ownGoalX(g.teamId);
    const dive = this.goalieDive;
    if (dive && dive.teamId === g.teamId && this.time < dive.until) {
      return { x: ownX + (ownX < 0 ? 1.0 : -1.0), y: clamp(dive.y, -2.7, 2.7) };
    }
    const threat = clamp01(1 - Math.abs(this.puck.pos.x - ownX) / 24);
    const out = 1.0 + threat * 0.55;
    // weit weg vom eigenen Tor kaum mitschieben, im Drittel konsequent abdecken
    const track = 0.22 + threat * 0.62;
    return {
      x: ownX + (ownX < 0 ? out : -out),
      y: clamp(this.puck.pos.y * track, -2.6, 2.6),
    };
  }

  private stepPuck(dt: number): void {
    const puck = this.puck;

    if (puck.flight) {
      const f = puck.flight;
      f.t += dt / f.dur;
      const t = Math.min(1, f.t);
      const prev = { ...puck.pos };

      if (f.kind === 'pass') {
        const receiver = this.byId.get(f.receiverId);
        if (!receiver) {
          puck.flight = null;
          return;
        }
        // geradliniger Flug zum beim Abspielen berechneten Treffpunkt
        const base = lerpVec(f.start, f.aim, t);
        const stick = this.stickPos(receiver);
        let x = base.x;
        let y = base.y;
        if (t > 0.5) {
          // späte Führung ins Schlägerblatt (der Empfänger justiert mit)
          const k = easeInOut((t - 0.5) / 0.5) * 0.8;
          x += (stick.x - x) * k;
          y += (stick.y - y) * k;
        }
        const dir = norm(sub(f.aim, f.start));
        const arc = Math.sin(t * Math.PI) * f.arc;
        puck.pos = { x: x - dir.y * arc, y: y + dir.x * arc };
        puck.height = Math.sin(t * Math.PI) * (dist(f.start, f.aim) > 14 ? 0.1 : 0.03);
        puck.vel = mul(sub(puck.pos, prev), 1 / Math.max(dt, 1e-4));
        if (dist(receiver.pos, puck.pos) < 5.5) this.lookAt(receiver, puck.pos, 0.16, 10);
        if (t >= 1) {
          puck.flight = null;
          puck.owner = receiver.id;
          puck.height = 0;
          puck.vel = { ...receiver.vel };
          this.lookAt(receiver, puck.pos, 0.22, 9);
        }
      } else {
        const base = lerpVec(f.start, f.aim, t);
        puck.pos = base;
        puck.height = (1 - t) * 0.05;
        puck.vel = mul(sub(base, prev), 1 / Math.max(dt, 1e-4));
        if (t >= 1) this.resolveShot(f);
      }
      return;
    }

    if (puck.owner) {
      const owner = this.byId.get(puck.owner);
      if (!owner) {
        puck.owner = null;
        return;
      }
      // Puck gleitet an den Schläger, statt zu springen (Aufnahme nach Pass/Bully)
      const stick = this.stickPos(owner);
      puck.pos = lerpVec(puck.pos, stick, 1 - Math.exp(-18 * dt));
      puck.vel = { ...owner.vel };
      puck.height = 0;
      return;
    }

    if (this.chaserId && this.time >= this.chaserAt) {
      const chaser = this.byId.get(this.chaserId);
      if (chaser && dist(chaser.pos, puck.pos) < 1.15) {
        puck.owner = chaser.id;
        puck.vel = { ...chaser.vel };
        this.chaserId = null;
        this.addFeed(`Puckkontrolle #${chaser.number}`, chaser.teamId);
        return;
      }
    }

    puck.pos = add(puck.pos, mul(puck.vel, dt));
    puck.vel = mul(puck.vel, Math.exp(-1.35 * dt));
    if (Math.abs(puck.pos.x) > 29.3) {
      puck.pos.x = Math.sign(puck.pos.x) * 29.3;
      puck.vel.x *= -0.55;
      puck.vel.y *= 0.8;
    }
    if (Math.abs(puck.pos.y) > 14.3) {
      puck.pos.y = Math.sign(puck.pos.y) * 14.3;
      puck.vel.y *= -0.55;
      puck.vel.x *= 0.8;
    }
  }

  /* ---------------------------- Ausgabe ---------------------------- */

  getFrame(): MatchFrame {
    const skaters: SkaterFrame[] = this.skaters.map((s) => ({
      id: s.id,
      teamId: s.teamId,
      number: s.number,
      role: s.role,
      handedness: s.handedness === 1 ? 'right' : 'left',
      position: { x: s.pos.x, y: s.pos.y },
      velocity: { x: s.vel.x, y: s.vel.y },
      facing: s.viewFacing,
      stridePhase: s.stridePhase,
      effort: s.effort,
      hasPuck: this.puck.owner === s.id,
    }));

    return {
      time: this.time,
      skaters,
      puck: {
        position: { x: this.puck.pos.x, y: this.puck.pos.y },
        velocity: { x: this.puck.vel.x, y: this.puck.vel.y },
        height: this.puck.height,
        visible: this.puck.visible,
        ownerId: this.puck.owner,
      },
      effects: this.effects.filter((e) => this.time - e.born < e.duration),
    };
  }

  getHud(): MatchHud {
    return {
      homeScore: this.score.home,
      awayScore: this.score.away,
      homeShots: this.shots.home,
      awayShots: this.shots.away,
      clock: this.clock,
      period: this.period,
      phase: this.phase,
      playName: this.playDef.name,
      scene: (this.sequenceIndex % PLAYS.length) + 1,
      sceneCount: PLAYS.length,
      attacker: this.attackerTeam,
      feed: this.feed.slice(0, 6),
    };
  }

  skipToNextPlay(): void {
    this.startNextPlay();
  }
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const rest = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

/** Nur für Debug-Zwecke: Feldgröße als Referenz. */
export const RINK_REFERENCE = RINK;
