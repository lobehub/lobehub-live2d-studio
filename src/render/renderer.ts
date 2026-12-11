import { deformPart, makeCtx, transformPoint } from '../core/deform.ts';
import type { Values } from '../core/params.ts';
import { partAlpha, visibility } from '../core/variants.ts';
import type { Rig } from '../core/types.ts';
import { fitViewFor, makeTearSprite, tearQuads, type DrawOptions, type MeshRenderer, type View } from './types.ts';

/** Canvas2D mesh renderer: every triangle of every deformed part is drawn with an affine texture map. */
export class Renderer implements MeshRenderer {
  readonly kind = 'canvas2d' as const;
  readonly ctx: CanvasRenderingContext2D;
  private rig: Rig | null = null;
  private textures = new Map<string, HTMLCanvasElement>();
  private buffers = new Map<string, Float32Array>();
  triangleCount = 0;
  private tearSprite: HTMLCanvasElement | null = null;

  constructor(readonly canvas: HTMLCanvasElement) {
    const c = canvas.getContext('2d');
    if (!c) throw new Error('2D canvas not available');
    this.ctx = c;
  }

  setRig(rig: Rig, textures: Map<string, HTMLCanvasElement>): void {
    this.rig = rig;
    this.textures = textures;
    this.buffers.clear();
  }

  /** scale/translation that fits the character into the canvas (in CSS px) */
  fitView(cssW: number, cssH: number): View {
    return fitViewFor(this.rig, cssW, cssH);
  }

  render(values: Values, phys: Record<string, number>, opt: DrawOptions): void {
    const { canvas, ctx: c } = this;
    const dpr = window.devicePixelRatio || 1;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, canvas.width, canvas.height);
    const rig = this.rig;
    if (!rig) return;
    const fctx = makeCtx(rig, values, phys);
    const { scale, tx, ty } = opt.view;
    const k = scale * dpr;
    const ox = tx * dpr;
    const oy = ty * dpr;
    this.triangleCount = 0;

    const vis = visibility(values, new Set(rig.parts.map((p) => p.id)));
    for (const part of rig.parts) {
      const tex = this.textures.get(part.id);
      if (!tex) continue;
      const alpha = partAlpha(part.id, values, vis) * (opt.opacity?.get(part.id) ?? 1);
      if (alpha < 0.003 || (opt.solo && opt.solo !== part.id)) continue;
      let buf = this.buffers.get(part.id);
      buf = deformPart(fctx, part, buf);
      this.buffers.set(part.id, buf);
      c.globalAlpha = alpha;
      if (!opt.hidden.has(part.id)) this.drawMesh(part.mesh.triangles, part.mesh.uvs, buf, tex, k, ox, oy);
      c.globalAlpha = 1;
      if (part.id === 'face' || part.id === 'face_base') { this.drawBlush(fctx, rig, values, k, ox, oy); this.drawTears(fctx, rig, values, k, ox, oy); }
    }

    if (opt.mesh) {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.lineWidth = Math.max(1, dpr * 0.8);
      for (const part of rig.parts) {
        if (opt.hidden.has(part.id)) continue;
        const buf = this.buffers.get(part.id);
        if (!buf) continue;
        const tri = part.mesh.triangles;
        c.strokeStyle = part.id.startsWith('eye') || part.id === 'mouth' ? 'rgba(120,255,200,0.7)' : 'rgba(255,120,190,0.55)';
        c.beginPath();
        for (let i = 0; i < tri.length; i += 3) {
          const a = tri[i] * 2;
          const b = tri[i + 1] * 2;
          const d = tri[i + 2] * 2;
          c.moveTo(buf[a] * k + ox, buf[a + 1] * k + oy);
          c.lineTo(buf[b] * k + ox, buf[b + 1] * k + oy);
          c.lineTo(buf[d] * k + ox, buf[d + 1] * k + oy);
          c.closePath();
        }
        c.stroke();
      }
    }
  }

  private drawTears(fctx: ReturnType<typeof makeCtx>, rig: Rig, v: Values, k: number, ox: number, oy: number): void {
    const face = rig.parts.find((p) => p.id === 'face' || p.id === 'face_base');
    const quads = face ? tearQuads(rig, v) : [];
    if (!face || !quads.length) return;
    const sprite = (this.tearSprite ??= makeTearSprite());
    const c = this.ctx;
    for (const [x, y, w, h] of quads) {
      const tl = transformPoint(fctx, face, x, y);
      const tr = transformPoint(fctx, face, x + w, y);
      const bl = transformPoint(fctx, face, x, y + h);
      // the sprite's own pixel grid (32 x 128) is mapped onto the deformed quad
      c.setTransform(((tr[0] - tl[0]) * k) / 32, ((tr[1] - tl[1]) * k) / 32, ((bl[0] - tl[0]) * k) / 128, ((bl[1] - tl[1]) * k) / 128, tl[0] * k + ox, tl[1] * k + oy);
      c.globalAlpha = 0.9;
      c.drawImage(sprite, 0, 0);
      c.globalAlpha = 1;
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
  }

  private drawBlush(fctx: ReturnType<typeof makeCtx>, rig: Rig, v: Values, k: number, ox: number, oy: number): void {
    const cheek = v.ParamCheek ?? 0;
    const facePart = rig.parts.find((p) => p.id === 'face' || p.id === 'face_base');
    if (!facePart || cheek <= 0.01) return;
    // the sample/face texture already has a baseline blush; extra intensity is painted on top
    const extra = Math.max(0, cheek - 0.2);
    if (extra <= 0.01) return;
    const b = facePart.bounds;
    const c = this.ctx;
    for (const side of [-1, 1]) {
      const p = transformPoint(fctx, facePart, rig.layout.axisX + side * b.w * 0.27, b.y + b.h * 0.72);
      const r = b.w * 0.17 * k;
      const g = c.createRadialGradient(p[0] * k + ox, p[1] * k + oy, 0, p[0] * k + ox, p[1] * k + oy, r);
      g.addColorStop(0, `rgba(255,110,140,${Math.min(0.75, extra * 1.4)})`);
      g.addColorStop(1, 'rgba(255,110,140,0)');
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.fillStyle = g;
      c.beginPath();
      c.arc(p[0] * k + ox, p[1] * k + oy, r, 0, Math.PI * 2);
      c.fill();
    }
  }

  private drawMesh(tri: number[], uvs: number[], pos: Float32Array, tex: HTMLCanvasElement, k: number, ox: number, oy: number): void {
    const c = this.ctx;
    for (let i = 0; i < tri.length; i += 3) {
      const ia = tri[i] * 2;
      const ib = tri[i + 1] * 2;
      const ic = tri[i + 2] * 2;
      const x0 = pos[ia] * k + ox;
      const y0 = pos[ia + 1] * k + oy;
      const x1 = pos[ib] * k + ox;
      const y1 = pos[ib + 1] * k + oy;
      const x2 = pos[ic] * k + ox;
      const y2 = pos[ic + 1] * k + oy;
      const u0 = uvs[ia];
      const v0 = uvs[ia + 1];
      const u1 = uvs[ib];
      const v1 = uvs[ib + 1];
      const u2 = uvs[ic];
      const v2 = uvs[ic + 1];
      // affine mapping (u,v) -> (x,y)
      const du1 = u1 - u0;
      const dv1 = v1 - v0;
      const du2 = u2 - u0;
      const dv2 = v2 - v0;
      const det = du1 * dv2 - du2 * dv1;
      if (Math.abs(det) < 1e-6) continue;
      const inv = 1 / det;
      const a = ((x1 - x0) * dv2 - (x2 - x0) * dv1) * inv;
      const bb = ((y1 - y0) * dv2 - (y2 - y0) * dv1) * inv;
      const cc = ((x2 - x0) * du1 - (x1 - x0) * du2) * inv;
      const dd = ((y2 - y0) * du1 - (y1 - y0) * du2) * inv;
      const e = x0 - a * u0 - cc * v0;
      const f = y0 - bb * u0 - dd * v0;

      // slightly expanded clip to hide seams
      const mx = (x0 + x1 + x2) / 3;
      const my = (y0 + y1 + y2) / 3;
      const grow = (x: number, y: number): [number, number] => {
        const dx = x - mx;
        const dy = y - my;
        const len = Math.hypot(dx, dy) || 1;
        return [x + (dx / len) * 1.1, y + (dy / len) * 1.1];
      };
      const g0 = grow(x0, y0);
      const g1 = grow(x1, y1);
      const g2 = grow(x2, y2);
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.save();
      c.beginPath();
      c.moveTo(g0[0], g0[1]);
      c.lineTo(g1[0], g1[1]);
      c.lineTo(g2[0], g2[1]);
      c.closePath();
      c.clip();
      c.setTransform(a, bb, cc, dd, e, f);
      const sx = Math.max(0, Math.floor(Math.min(u0, u1, u2)) - 1);
      const sy = Math.max(0, Math.floor(Math.min(v0, v1, v2)) - 1);
      const sw = Math.min(tex.width - sx, Math.ceil(Math.max(u0, u1, u2)) - sx + 1);
      const sh = Math.min(tex.height - sy, Math.ceil(Math.max(v0, v1, v2)) - sy + 1);
      if (sw > 0 && sh > 0) c.drawImage(tex, sx, sy, sw, sh, sx, sy, sw, sh);
      c.restore();
      this.triangleCount++;
    }
  }
}
