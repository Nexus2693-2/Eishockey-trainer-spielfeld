import type { SkaterFrame, TeamAppearance } from '../types';

const DARK = '#141c28';

function ellipse(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  fill: string,
  rotation = 0,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

/** Schlagschatten in Weltkoordinaten (vor der Rotation gezeichnet). */
export function drawSkaterShadow(ctx: CanvasRenderingContext2D, s: SkaterFrame): void {
  ctx.save();
  ctx.translate(s.position.x + 0.19, s.position.y + 0.4);
  ctx.scale(1, 0.72);
  ctx.beginPath();
  ctx.arc(0, 0, s.role === 'G' ? 0.92 : 0.8, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(6,18,34,0.20)';
  ctx.fill();
  ctx.restore();
}

/** Puckführer-Markierung (Weltkoordinaten). */
export function drawCarrierRing(
  ctx: CanvasRenderingContext2D,
  s: SkaterFrame,
  team: TeamAppearance,
  time: number,
): void {
  const pulse = 0.5 + 0.5 * Math.sin(time * 5);
  const r = 1.12 + pulse * 0.14;
  const g = ctx.createRadialGradient(s.position.x, s.position.y, 0.15, s.position.x, s.position.y, r);
  g.addColorStop(0, `${team.accent}00`);
  g.addColorStop(0.65, `${team.accent}2b`);
  g.addColorStop(1, `${team.accent}00`);
  ctx.beginPath();
  ctx.arc(s.position.x, s.position.y, r, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(s.position.x, s.position.y, r * 0.82, 0, Math.PI * 2);
  ctx.strokeStyle = `${team.accent}${pulse > 0.5 ? '99' : '66'}`;
  ctx.lineWidth = 0.055;
  ctx.stroke();
}

/** Zeichnet einen Spieler in Weltkoordinaten (Draufsicht). */
export interface StickAim {
  /** Puckposition in Spieler-Koordinaten (x = vorwärts, y = seitlich) */
  lx: number;
  ly: number;
  blend: number;
}

export function drawSkater(
  ctx: CanvasRenderingContext2D,
  s: SkaterFrame,
  team: TeamAppearance,
  opts: { numbers: boolean; time: number; puckAim?: StickAim | null },
): void {
  const goalie = s.role === 'G';
  const side = s.handedness === 'left' ? -1 : 1;
  const strideAmp = goalie ? 0.15 : 0.3 + s.effort * 0.55;
  const stride = Math.sin(s.stridePhase) * strideAmp;
  const bob = Math.cos(s.stridePhase * 2) * 0.02 * s.effort;

  ctx.save();
  ctx.translate(s.position.x, s.position.y);
  ctx.scale(1.22, 1.22);
  ctx.rotate(s.facing);

  // Schlittschuhe
  const skateColor = '#0d1219';
  roundedRect(ctx, -0.42 + stride, -0.33, 0.58, 0.19, 0.09, skateColor);
  roundedRect(ctx, -0.42 - stride, 0.14, 0.58, 0.19, 0.09, skateColor);
  ctx.fillStyle = 'rgba(225,240,255,0.55)';
  roundedRect(ctx, 0.08 + stride, -0.29, 0.1, 0.11, 0.04, 'rgba(210,232,252,0.6)');
  roundedRect(ctx, 0.08 - stride, 0.18, 0.1, 0.11, 0.04, 'rgba(210,232,252,0.6)');

  // Schläger – greift in Richtung Puck, wenn er in Reichweite ist
  const gripX = 0.3;
  const gripY = side * 0.26;
  let bladeX = 1.24;
  let bladeY = side * (0.6 + stride * 0.12);
  const aim = opts.puckAim;
  if (aim && aim.blend > 0.01) {
    const reach = Math.hypot(aim.lx, aim.ly);
    const k = reach > 1.9 ? 1.9 / reach : 1;
    const targetX = aim.lx * k;
    const targetY = aim.ly * k;
    if (targetX > 0.2) {
      bladeX += (targetX - bladeX) * aim.blend;
      bladeY += (targetY - bladeY) * aim.blend;
    }
  }
  const ctrlX = (gripX + bladeX) * 0.5 + 0.05;
  const ctrlY = (gripY + bladeY) * 0.5 + side * 0.1;
  ctx.save();
  ctx.strokeStyle = 'rgba(20,26,36,0.6)';
  ctx.lineWidth = 0.12;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(gripX, gripY);
  ctx.quadraticCurveTo(ctrlX, ctrlY, bladeX, bladeY);
  ctx.stroke();
  ctx.strokeStyle = goalie ? '#e9dcc0' : '#f2e2c4';
  ctx.lineWidth = 0.075;
  ctx.stroke();
  // Schlägerblatt (quer zur Schaftrichtung)
  const shaftAngle = Math.atan2(bladeY - ctrlY, bladeX - ctrlX);
  ctx.save();
  ctx.translate(bladeX, bladeY);
  ctx.rotate(shaftAngle + Math.PI / 2);
  roundedRect(ctx, goalie ? -0.22 : -0.18, -0.06, goalie ? 0.44 : 0.36, 0.13, 0.05, '#101722');
  ctx.restore();
  ctx.restore();

  // Körper
  const bodyW = goalie ? 0.7 : 0.62;
  const bodyH = goalie ? 0.48 : 0.4;
  if (goalie) {
    // Torwartschoner
    roundedRect(ctx, -0.3, -0.52, 0.82, 0.36, 0.16, '#eef5fc');
    roundedRect(ctx, -0.3, 0.16, 0.82, 0.36, 0.16, '#eef5fc');
  }
  ellipse(ctx, -0.02, bob, bodyW, bodyH, team.primary);
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(-0.02, bob, bodyW, bodyH, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = team.secondary;
  ctx.globalAlpha = 0.85;
  ctx.fillRect(-0.26, -0.6, 0.13, 1.2);
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-0.62, -0.5, 0.55, 1.0);
  ctx.restore();
  ctx.beginPath();
  ctx.ellipse(-0.02, bob, bodyW, bodyH, 0, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(10,16,26,0.55)';
  ctx.lineWidth = 0.05;
  ctx.stroke();

  // Schultern
  ellipse(ctx, 0.0, -0.3, goalie ? 0.2 : 0.16, goalie ? 0.19 : 0.15, 'rgba(8,14,24,0.28)');
  ellipse(ctx, 0.0, 0.3, goalie ? 0.2 : 0.16, goalie ? 0.19 : 0.15, 'rgba(8,14,24,0.28)');

  // Handschuhe
  if (goalie) {
    roundedRect(ctx, 0.24, -0.5, 0.26, 0.28, 0.08, team.secondary);
    ellipse(ctx, 0.36, 0.46, 0.16, 0.15, '#eef5fc');
  } else {
    ellipse(ctx, 0.3, -0.3, 0.105, 0.1, '#1b2432');
    ellipse(ctx, 0.3, 0.3, 0.105, 0.1, '#1b2432');
  }

  // Helm
  ellipse(ctx, 0.32, bob, goalie ? 0.3 : 0.27, goalie ? 0.29 : 0.26, DARK);
  ctx.beginPath();
  ctx.arc(0.32, bob, goalie ? 0.22 : 0.2, -1.05, 1.05);
  ctx.strokeStyle = goalie ? 'rgba(230,244,255,0.8)' : 'rgba(205,238,255,0.75)';
  ctx.lineWidth = 0.06;
  if (goalie) {
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0.32, bob, 0.15, -0.8, 0.8);
    ctx.stroke();
  } else {
    ctx.stroke();
  }

  // Rückennummer
  if (opts.numbers) {
    ctx.save();
    ctx.translate(-0.04, bob);
    const up = Math.cos(s.facing) >= 0;
    ctx.rotate(-s.facing + (up ? 0 : Math.PI));
    ctx.fillStyle = team.secondary;
    ctx.font = '800 0.54px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(s.number), 0, 0.02);
    ctx.restore();
  }

  ctx.restore();
}
