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
  setRig(rig: Rig | null, textures: Map<string, HTMLCanvasElement>): void;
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
