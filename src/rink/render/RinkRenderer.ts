import type { MatchFrame, RinkViewOptions, TeamAppearance, Vec2 } from '../types';
import { RINK } from '../geometry';
import { paintRink } from './ice';
import { drawCarrierRing, drawSkater, drawSkaterShadow, type StickAim } from './skater';

interface Layout {
  scale: number;
  ox: number;
  oy: number;
}

const TAU = Math.PI * 2;

export class RinkRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private dpr = 1;
  private cssW = 0;
  private cssH = 0;
  private layout: Layout = { scale: 1, ox: 0, oy: 0 };
  private ice: HTMLCanvasElement | null = null;
  private iceDirty = true;
  private iceKey = '';
  private puckTrail: Vec2[] = [];
  private lastFrameTime = -1;
  private stickBlend = new Map<string, number>();

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: true })!;
  }

  resize(cssW: number, cssH: number, dpr: number): void {
    if (cssW <= 0 || cssH <= 0) return;
    if (this.cssW === cssW && this.cssH === cssH && this.dpr === dpr) return;
    this.cssW = cssW;
    this.cssH = cssH;
    this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.round(cssW * dpr));
    this.canvas.height = Math.max(1, Math.round(cssH * dpr));
    this.iceDirty = true;

    const viewW = RINK.length + RINK.margin * 2;
    const viewH = RINK.width + RINK.margin * 2;
    const scale = Math.min(cssW / viewW, cssH / viewH);
    this.layout = { scale, ox: cssW / 2, oy: cssH / 2 };
  }

  private ensureIce(teams: TeamAppearance[]): void {
    const key = `${this.cssW}x${this.cssH}@${this.dpr}:${teams[0]?.primary ?? ''}`;
    if (!this.iceDirty && this.iceKey === key && this.ice) return;
    const ice = this.ice ?? document.createElement('canvas');
    this.ice = ice;
    ice.width = this.canvas.width;
    ice.height = this.canvas.height;
    const ctx = ice.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, ice.width, ice.height);

    // Hintergrund (Arena-Dunkel) in CSS-Pixeln
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const bg = ctx.createLinearGradient(0, 0, 0, this.cssH);
    bg.addColorStop(0, '#0a1322');
    bg.addColorStop(1, '#060a12');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, this.cssW, this.cssH);
    const glow = ctx.createRadialGradient(
      this.cssW * 0.5,
      this.cssH * 0.42,
      10,
      this.cssW * 0.5,
      this.cssH * 0.42,
      Math.max(this.cssW, this.cssH) * 0.62,
    );
    glow.addColorStop(0, 'rgba(66,132,208,0.16)');
    glow.addColorStop(1, 'rgba(6,10,18,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, this.cssW, this.cssH);

    // Spielfeld in Weltkoordinaten
    const s = this.layout.scale;
    ctx.setTransform(this.dpr * s, 0, 0, this.dpr * s, this.dpr * this.layout.ox, this.dpr * this.layout.oy);
    paintRink(ctx, teams[0]);

    this.iceKey = key;
    this.iceDirty = false;
  }

  render(frame: MatchFrame | null, teams: TeamAppearance[], options: RinkViewOptions = {}): void {
    const { ctx } = this;
    if (!this.cssW || !this.cssH) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.cssW, this.cssH);
    this.ensureIce(teams);
    if (this.ice) ctx.drawImage(this.ice, 0, 0, this.cssW, this.cssH);

    if (!frame) return;
    const s = this.layout.scale;
    ctx.save();
    ctx.translate(this.layout.ox, this.layout.oy);
    ctx.scale(s, s);
    this.drawScene(frame, teams, options);
    ctx.restore();
  }

  private drawScene(frame: MatchFrame, teams: TeamAppearance[], options: RinkViewOptions): void {
    const ctx = this.ctx;
    const teamOf = (id: string | undefined) => teams.find((t) => t.id === id) ?? teams[0];
    const showEffects = options.effects !== false;

    if (showEffects) this.drawEffects(frame, teams);
    this.drawGoalGlow(frame, teams);

    const skaters = [...frame.skaters].sort((a, b) => a.position.y - b.position.y);
    const time = frame.time;
    const dt = this.lastFrameTime >= 0 ? Math.min(Math.max(time - this.lastFrameTime, 0), 0.05) : 0.016;
    const puck = frame.puck;
    const aims = new Map<string, StickAim | null>();
    for (const s of skaters) {
      const team = teamOf(s.teamId);
      drawSkaterShadow(ctx, s);
      if (s.hasPuck) drawCarrierRing(ctx, s, team, time);

      // Schläger streckt sich zum Puck, wenn er in Reichweite ist
      const near = puck.visible && !s.hasPuck && s.role !== 'G' && Math.hypot(puck.position.x - s.position.x, puck.position.y - s.position.y) < 2.4;
      const prev = this.stickBlend.get(s.id) ?? 0;
      const blend = prev + ((near ? 0.8 : 0) - prev) * (1 - Math.exp(-11 * dt));
      this.stickBlend.set(s.id, blend);
      if (blend < 0.02) {
        aims.set(s.id, null);
        continue;
      }
      const dx = puck.position.x - s.position.x;
      const dy = puck.position.y - s.position.y;
      const cos = Math.cos(s.facing);
      const sin = Math.sin(s.facing);
      aims.set(s.id, { lx: dx * cos + dy * sin, ly: -dx * sin + dy * cos, blend });
    }
    for (const s of skaters) {
      const team = teamOf(s.teamId);
      drawSkater(ctx, s, team, { numbers: options.numbers !== false, time, puckAim: aims.get(s.id) ?? null });
    }

    this.updatePuckTrail(frame);
    if (options.trails !== false) this.drawPuckTrail();
    this.drawPuck(frame);
  }

  private updatePuckTrail(frame: MatchFrame): void {
    if (frame.time === this.lastFrameTime) return;
    this.lastFrameTime = frame.time;
    if (!frame.puck.visible) {
      this.puckTrail = [];
      return;
    }
    const last = this.puckTrail[this.puckTrail.length - 1];
    if (last && Math.hypot(last.x - frame.puck.position.x, last.y - frame.puck.position.y) > 2.2) {
      // kein Trail über Positionssprünge (z. B. neue Szene)
      this.puckTrail = [];
    }
    this.puckTrail.push({ x: frame.puck.position.x, y: frame.puck.position.y });
    if (this.puckTrail.length > 16) this.puckTrail.shift();
  }

  private drawPuckTrail(): void {
    const ctx = this.ctx;
    const pts = this.puckTrail;
    if (pts.length < 3) return;
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 1; i < pts.length; i++) {
      const a = i / pts.length;
      ctx.beginPath();
      ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
      ctx.lineTo(pts[i].x, pts[i].y);
      ctx.strokeStyle = `rgba(228,244,255,${(a * 0.35).toFixed(3)})`;
      ctx.lineWidth = 0.05 + a * 0.09;
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawPuck(frame: MatchFrame): void {
    const p = frame.puck;
    if (!p.visible) return;
    const ctx = this.ctx;
    const lift = p.height * 1.15;
    const x = p.position.x;
    const y = p.position.y - lift;

    // Schatten
    ctx.beginPath();
    ctx.ellipse(x + 0.1 + lift * 0.2, p.position.y + 0.24, 0.28, 0.18, 0, 0, TAU);
    ctx.fillStyle = 'rgba(6,16,30,0.28)';
    ctx.fill();

    // Glow
    const glow = ctx.createRadialGradient(x, y, 0.02, x, y, 0.72);
    glow.addColorStop(0, 'rgba(200,235,255,0.22)');
    glow.addColorStop(1, 'rgba(200,235,255,0)');
    ctx.beginPath();
    ctx.arc(x, y, 0.72, 0, TAU);
    ctx.fillStyle = glow;
    ctx.fill();

    // Puck
    ctx.beginPath();
    ctx.arc(x, y, 0.28, 0, TAU);
    ctx.fillStyle = '#0b0f16';
    ctx.fill();
    ctx.lineWidth = 0.045;
    ctx.strokeStyle = 'rgba(150,180,215,0.65)';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x - 0.08, y - 0.09, 0.085, 0, TAU);
    ctx.fillStyle = 'rgba(190,215,240,0.45)';
    ctx.fill();
  }

  private drawEffects(frame: MatchFrame, teams: TeamAppearance[]): void {
    const ctx = this.ctx;
    for (const e of frame.effects) {
      const p = (frame.time - e.born) / e.duration;
      if (p < 0 || p >= 1) continue;
      const fade = 1 - p;
      ctx.save();
      if (e.kind === 'pass') {
        const team = teams.find((t) => t.id === e.teamId);
        ctx.strokeStyle = team ? team.accent : '#cfe6ff';
        ctx.globalAlpha = fade * 0.5;
        ctx.lineWidth = 0.06;
        ctx.setLineDash([0.5, 0.32]);
        ctx.lineDashOffset = -p * 1.6;
        ctx.beginPath();
        ctx.moveTo(e.from.x, e.from.y);
        ctx.lineTo(e.to.x, e.to.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(e.to.x, e.to.y, 0.22, 0, TAU);
        ctx.fillStyle = team ? team.accent : '#ffffff';
        ctx.globalAlpha = fade * 0.55;
        ctx.fill();
      } else if (e.kind === 'shot') {
        const g = ctx.createLinearGradient(e.from.x, e.from.y, e.to.x, e.to.y);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(1, 'rgba(235,248,255,0.95)');
        ctx.strokeStyle = g;
        ctx.globalAlpha = fade;
        ctx.lineWidth = 0.11;
        ctx.lineCap = 'round';
        ctx.beginPath();
        const t = 0.25 + p * 0.75;
        ctx.moveTo(e.from.x + (e.to.x - e.from.x) * (1 - t), e.from.y + (e.to.y - e.from.y) * (1 - t));
        ctx.lineTo(e.to.x, e.to.y);
        ctx.stroke();
      } else if (e.kind === 'save') {
        ctx.strokeStyle = 'rgba(235,248,255,0.9)';
        ctx.lineWidth = 0.09;
        ctx.globalAlpha = fade * 0.9;
        ctx.beginPath();
        ctx.arc(e.to.x, e.to.y, 0.5 + p * 1.8, 0, TAU);
        ctx.stroke();
      } else if (e.kind === 'goal') {
        const team = teams.find((t) => t.id === e.teamId);
        const color = team ? team.primary : '#ffffff';
        ctx.globalAlpha = fade * 0.9;
        ctx.strokeStyle = color;
        ctx.lineWidth = 0.14;
        ctx.beginPath();
        ctx.arc(e.to.x, e.to.y, 0.6 + p * 5.2, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = fade * 0.3;
        ctx.lineWidth = 0.3;
        ctx.beginPath();
        ctx.arc(e.to.x, e.to.y, 0.3 + p * 3.4, 0, TAU);
        ctx.stroke();
      } else if (e.kind === 'whistle') {
        ctx.strokeStyle = 'rgba(210,225,240,0.5)';
        ctx.lineWidth = 0.06;
        ctx.globalAlpha = fade * 0.5;
        ctx.beginPath();
        ctx.arc(e.to.x, e.to.y, 0.4 + p * 0.9, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawGoalGlow(frame: MatchFrame, teams: TeamAppearance[]): void {
    const goal = frame.effects.find((e) => e.kind === 'goal' && frame.time - e.born < e.duration);
    if (!goal) return;
    const p = (frame.time - goal.born) / goal.duration;
    const team = teams.find((t) => t.id === goal.teamId);
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = (1 - p) * 0.5;
    const g = ctx.createRadialGradient(goal.to.x, goal.to.y, 0.3, goal.to.x, goal.to.y, 9);
    g.addColorStop(0, team?.primary ?? '#ffffff');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(goal.to.x, goal.to.y, 9, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}
