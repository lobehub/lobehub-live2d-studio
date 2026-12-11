import type { Values } from '../core/params.ts';
import type { Rig } from '../core/types.ts';

export interface View {
  scale: number;
  tx: number;
  ty: number;
}

export interface DrawOptions {
  view: View;
  mesh: boolean;
  hidden: Set<string>;
  /** per-layer opacity multipliers (default 1) */
  opacity?: ReadonlyMap<string, number>;
  /** show only this layer */
  solo?: string | null;
}

export interface MeshRenderer {
  readonly canvas: HTMLCanvasElement;
  readonly kind: 'webgl2' | 'canvas2d';
  triangleCount: number;
  setRig(rig: Rig, textures: Map<string, HTMLCanvasElement>): void;
  fitView(cssW: number, cssH: number): View;
  render(values: Values, phys: Record<string, number>, opt: DrawOptions): void;
}

export function fitViewFor(rig: Rig | null, cssW: number, cssH: number): View {
  if (!rig) return { scale: 1, tx: 0, ty: 0 };
  const b = rig.layout.bounds;
  const pad = 0.86;
  const scale = Math.min((cssW * pad) / b.w, (cssH * pad) / b.h);
  return { scale, tx: cssW / 2 - (b.x + b.w / 2) * scale, ty: cssH / 2 - (b.y + b.h / 2) * scale };
}

/** soft round blush sprite used for the extra cheek intensity */
export function makeBlushSprite(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,110,140,1)');
  g.addColorStop(1, 'rgba(255,110,140,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return c;
}

/** a tear streak (upright, 1:4): a pale-blue ribbon that is brightest at the eye, thins and fades towards the chin, with a glint */
export function makeTearSprite(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, 'rgba(170,215,255,0.95)');
  g.addColorStop(0.7, 'rgba(150,200,255,0.8)');
  g.addColorStop(1, 'rgba(150,200,255,0.55)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(8, 0);
  ctx.lineTo(24, 0);
  ctx.bezierCurveTo(26, 70, 24, 100, 16, 126);
  ctx.bezierCurveTo(8, 100, 6, 70, 8, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(110,160,230,0.9)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.ellipse(12, 40, 2, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  return c;
}

/** where the two tear streaks go, in rig space: [x, y, w, h] per eye (top-left origin), or none when there are no tears */
export function tearQuads(rig: Rig, v: Values): [number, number, number, number][] {
  const k = Math.max(0, Math.min(1, v.ParamTears ?? 0));
  if (k < 0.02) return [];
  const { eyeL, eyeR, face } = rig.layout;
  const w = face.w * 0.095;
  const h = face.h * 0.36 * k;
  return [eyeL, eyeR].map((e) => [e.x + e.w / 2 - w / 2, e.y + e.h * 0.5, w, h] as [number, number, number, number]);
}
