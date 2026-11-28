import type { TeamAppearance } from '../types';
import { RINK } from '../geometry';
import { ICE_THEME } from '../theme';

const TAU = Math.PI * 2;

export function pathRink(ctx: CanvasRenderingContext2D, inset = 0): void {
  const l = RINK.halfLength - inset;
  const w = RINK.halfWidth - inset;
  const r = Math.max(1, RINK.cornerRadius - inset);
  ctx.beginPath();
  ctx.moveTo(-l + r, -w);
  ctx.lineTo(l - r, -w);
  ctx.arcTo(l, -w, l, -w + r, r);
  ctx.lineTo(l, w - r);
  ctx.arcTo(l, w, l - r, w, r);
  ctx.lineTo(-l + r, w);
  ctx.arcTo(-l, w, -l, w - r, r);
  ctx.lineTo(-l, -w + r);
  ctx.arcTo(-l, -w, -l + r, -w, r);
  ctx.closePath();
}

function line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Zeichnet die komplette Eisfläche in Weltkoordinaten. */
export function paintRink(ctx: CanvasRenderingContext2D, home: TeamAppearance): void {
  // weicher äußerer Schein (Bande / Glas)
  ctx.save();
  pathRink(ctx, -0.55);
  ctx.strokeStyle = 'rgba(170,214,255,0.14)';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  pathRink(ctx, -0.15);
  ctx.strokeStyle = 'rgba(120,180,255,0.20)';
  ctx.lineWidth = 0.5;
  ctx.stroke();
  ctx.restore();

  // Schlagschatten unter dem Spielfeld
  ctx.save();
  ctx.translate(0, 1.1);
  pathRink(ctx, 0);
  ctx.fillStyle = 'rgba(1,6,16,0.62)';
  ctx.filter = 'blur(12px)';
  ctx.fill();
  ctx.restore();

  ctx.save();
  pathRink(ctx, 0);
  ctx.clip();

  // Eisfläche
  const grad = ctx.createLinearGradient(0, -RINK.halfWidth, 0, RINK.halfWidth);
  grad.addColorStop(0, ICE_THEME.iceTop);
  grad.addColorStop(0.45, ICE_THEME.iceMid);
  grad.addColorStop(1, ICE_THEME.iceBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(-RINK.halfLength - 2, -RINK.halfWidth - 2, RINK.length + 4, RINK.width + 4);

  // Lichtreflexe / Bande
  const sheen = ctx.createRadialGradient(-10, -12, 2, -6, -8, 46);
  sheen.addColorStop(0, 'rgba(255,255,255,0.55)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.12)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(-RINK.halfLength, -RINK.halfWidth, RINK.length, RINK.width);

  ctx.save();
  ctx.globalAlpha = 0.05;
  ctx.fillStyle = '#ffffff';
  for (let i = -3; i <= 3; i++) {
    ctx.save();
    ctx.translate(i * 9, 0);
    ctx.rotate(-0.55);
    ctx.fillRect(-1.4, -30, 2.8, 60);
    ctx.restore();
  }
  ctx.restore();

  // Laufspuren im Eis
  const rnd = mulberry32(4711);
  ctx.save();
  ctx.lineWidth = 0.07;
  ctx.strokeStyle = ICE_THEME.scuff;
  for (let i = 0; i < 120; i++) {
    const x = (rnd() - 0.5) * 54;
    const y = (rnd() - 0.5) * 26;
    const r = 1 + rnd() * 5;
    const a0 = rnd() * TAU;
    ctx.beginPath();
    ctx.arc(x, y, r, a0, a0 + 0.4 + rnd() * 1.1);
    ctx.stroke();
  }
  ctx.restore();

  drawMarkings(ctx);
  drawCenterEmblem(ctx);
  drawGoalFrames(ctx);

  // leichter Abdunkler zum Rand (Eiswölbung)
  const edge = ctx.createRadialGradient(0, 0, 12, 0, 0, 36);
  edge.addColorStop(0, 'rgba(20,50,90,0)');
  edge.addColorStop(1, 'rgba(16,42,78,0.16)');
  ctx.fillStyle = edge;
  ctx.fillRect(-RINK.halfLength, -RINK.halfWidth, RINK.length, RINK.width);
  ctx.restore();

  // Bande
  pathRink(ctx, 0);
  ctx.lineWidth = RINK.boardWidth;
  ctx.strokeStyle = ICE_THEME.boards;
  ctx.stroke();
  pathRink(ctx, RINK.boardWidth / 2 + 0.04);
  ctx.lineWidth = 0.08;
  ctx.strokeStyle = 'rgba(90,130,170,0.35)';
  ctx.stroke();
  pathRink(ctx, 0.12);
  ctx.lineWidth = 0.09;
  ctx.strokeStyle = `${home.primary}55`;
  ctx.stroke();
}

function drawMarkings(ctx: CanvasRenderingContext2D): void {
  const hw = RINK.halfWidth;

  // Torlinien
  ctx.strokeStyle = ICE_THEME.redMark;
  ctx.lineWidth = 0.14;
  line(ctx, -RINK.goalLineX, -hw, -RINK.goalLineX, hw);
  line(ctx, RINK.goalLineX, -hw, RINK.goalLineX, hw);

  // blaue Linien
  ctx.strokeStyle = ICE_THEME.blueLine;
  ctx.lineWidth = 0.36;
  line(ctx, -RINK.blueLineX, -hw, -RINK.blueLineX, hw);
  line(ctx, RINK.blueLineX, -hw, RINK.blueLineX, hw);

  // Mittellinie
  ctx.strokeStyle = ICE_THEME.redLine;
  ctx.lineWidth = 0.3;
  line(ctx, 0, -hw, 0, hw);

  // Mittelkreis
  ctx.beginPath();
  ctx.arc(0, 0, RINK.centerCircleRadius, 0, TAU);
  ctx.lineWidth = 0.13;
  ctx.strokeStyle = ICE_THEME.blueLine;
  ctx.stroke();
  dot(ctx, 0, 0, 0.34, ICE_THEME.blueLine);

  // Bullykreise
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const x = sx * RINK.endFaceoffX;
      const y = sy * RINK.faceoffY;
      ctx.beginPath();
      ctx.arc(x, y, RINK.faceoffRadius, 0, TAU);
      ctx.lineWidth = 0.13;
      ctx.strokeStyle = ICE_THEME.redMark;
      ctx.stroke();
      dot(ctx, x, y, 0.3, ICE_THEME.redLine);
    }
  }

  // neutrale Bullypunkte
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      dot(ctx, sx * RINK.neutralFaceoffX, sy * RINK.faceoffY, 0.26, ICE_THEME.redLine);
    }
  }

  // Torräume
  for (const sx of [-1, 1]) {
    const cx = sx * RINK.goalLineX;
    ctx.beginPath();
    if (sx > 0) {
      ctx.arc(cx, 0, RINK.creaseRadius, Math.PI / 2, Math.PI * 1.5, false);
    } else {
      ctx.arc(cx, 0, RINK.creaseRadius, -Math.PI / 2, Math.PI / 2, false);
    }
    ctx.closePath();
    ctx.fillStyle = ICE_THEME.crease;
    ctx.fill();
    ctx.lineWidth = 0.1;
    ctx.strokeStyle = ICE_THEME.redMark;
    ctx.stroke();
  }
}

function drawCenterEmblem(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.globalAlpha = 0.1;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#14407e';
  ctx.font = '800 2.4px Inter, system-ui, sans-serif';
  ctx.fillText('EHC', 0, 0.5);
  ctx.font = '600 0.62px Inter, system-ui, sans-serif';
  ctx.fillText('N O R D S T A D T   A R E N A', 0, 2.1);
  ctx.restore();
}

function drawGoalFrames(ctx: CanvasRenderingContext2D): void {
  for (const sx of [-1, 1]) {
    const line_ = sx * RINK.goalLineX;
    const back = line_ + sx * RINK.goalDepth;
    const halfW = RINK.goalHalfWidth;

    // Netzfläche
    ctx.beginPath();
    ctx.moveTo(line_, -halfW);
    ctx.lineTo(back, -halfW * 0.85);
    ctx.quadraticCurveTo(back + sx * 0.25, 0, back, halfW * 0.85);
    ctx.lineTo(line_, halfW);
    ctx.closePath();
    ctx.fillStyle = ICE_THEME.net;
    ctx.fill();

    // Maschen
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = ICE_THEME.netMesh;
    ctx.lineWidth = 0.04;
    for (let x = -RINK.goalDepth; x <= RINK.goalDepth; x += 0.22) {
      line(ctx, line_ + x, -halfW * 1.2, line_ + x, halfW * 1.2);
    }
    for (let y = -halfW; y <= halfW; y += 0.22) {
      line(ctx, line_ - 0.2, y, back + sx * 0.5, y);
    }
    ctx.restore();

    // Pfosten
    ctx.strokeStyle = ICE_THEME.netPost;
    ctx.lineWidth = 0.11;
    ctx.lineCap = 'round';
    line(ctx, line_, -halfW, back, -halfW * 0.85);
    line(ctx, line_, halfW, back, halfW * 0.85);
    line(ctx, back, -halfW * 0.85, back, halfW * 0.85);
    line(ctx, line_, -halfW, line_, halfW);
  }
}
