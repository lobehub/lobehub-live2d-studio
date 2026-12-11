import { Controller, type ExpressionId } from './core/controller.ts';
import { PhysicsSimulator } from './core/physics.ts';
import type { Rig } from './core/types.ts';
import { GLRenderer } from './render/gl.ts';
import { Renderer } from './render/renderer.ts';
import type { MeshRenderer } from './render/types.ts';

/** What the host passes for one look: where the rig and its layer pictures are. */
export interface FigureLook {
  /** URL of rig.json */
  rig: string;
  /** URL prefix of the folder holding the layer pictures (`part.texture` is appended) */
  base: string;
}

export interface FigureFrame {
  /** seconds, monotonic */
  t: number;
  /** the host's state name (idle, happy, talk, lifted, touch-head …) */
  state: string;
  mood?: string | null;
  talking?: boolean;
}

export interface Figure {
  /** resolves true when the rig and pictures are loaded and drawing started */
  ready: Promise<boolean>;
  draw(frame: FigureFrame): void;
  dispose(): void;
  debug(): Record<string, unknown>;
}

const EXPRESSION_OF_STATE: Record<string, ExpressionId> = {
  happy: 'happy',
  pat: 'happy',
  play: 'happy',
  hatch: 'happy',
  evolve: 'happy',
  eat_rice: 'happy',
  eat_cookie: 'happy',
  eat_fruit: 'happy',
  sad: 'shy',
  hungry: 'shy',
  sleep: 'sleep',
  lifted: 'surprised',
  think: 'smug',
};

export function expressionFor(state: string, mood?: string | null): ExpressionId {
  if (state.startsWith('touch-')) return mood === 'angry' || mood === 'surprised' ? 'surprised' : 'happy';
  return EXPRESSION_OF_STATE[state] ?? 'normal';
}

function loadImage(url: string): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext('2d')!.drawImage(img, 0, 0);
      resolve(c);
    };
    img.onerror = () => reject(new Error(`cannot load ${url}`));
    img.src = url;
  });
}

/** Draws a Studio rig on `canvas`, driven by the host's per-frame state (the same createFigure shape LobePet's other kinds use). */
export function createFigure(canvas: HTMLCanvasElement, look: FigureLook): Figure {
  const controller = new Controller();
  const physics = new PhysicsSimulator();
  let renderer: MeshRenderer | null = null;
  let rig: Rig | null = null;
  let last = -1;
  let prevState = '';
  let disposed = false;

  const ready = (async () => {
    const res = await fetch(look.rig);
    if (!res.ok) throw new Error(`cannot load ${look.rig}`);
    const loaded = (await res.json()) as Rig;
    const base = look.base.replace(/\/$/, '');
    const textures = new Map<string, HTMLCanvasElement>();
    await Promise.all(loaded.parts.map(async (p) => textures.set(p.id, await loadImage(`${base}/${p.texture}`))));
    if (disposed) return false;
    try {
      renderer = new GLRenderer(canvas);
    } catch {
      renderer = new Renderer(canvas);
    }
    renderer.setRig(loaded, textures);
    rig = loaded;
    return true;
  })();

  return {
    ready,
    draw({ t, state, mood = null, talking = false }) {
      if (!renderer || !rig || disposed) return;
      const dt = last < 0 ? 0.016 : Math.min(0.1, Math.max(0, t - last));
      last = t;
      if (state !== prevState) {
        controller.setExpression(expressionFor(state, mood));
        if (state.startsWith('touch-') || state === 'pat') controller.triggerMotion('jump');
        prevState = state;
      }
      if (talking) controller.base.ParamMouthOpenY = Math.max(0, Math.sin(t * 22)) * 0.8;
      else if (controller.base.ParamMouthOpenY > 0) controller.base.ParamMouthOpenY = 0;
      const v = controller.update(dt);
      const ph = physics.step(dt, rig.physics, v, controller.toggles.physics, controller.settings);
      const view = renderer.fitView(canvas.width, canvas.height);
      renderer.render(v, ph, { view, mesh: false, hidden: new Set(), opacity: new Map(), solo: null });
    },
    dispose() {
      disposed = true;
      renderer = null;
      rig = null;
    },
    debug() {
      return { kind: 'studio-rig', parts: rig?.parts.length ?? 0, renderer: renderer?.kind ?? null, expression: prevState };
    },
  };
}
