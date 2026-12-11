import { Text } from '@lobehub/ui';
import { useEffect, useRef, useState } from 'react';

import { Controller, type ExpressionId, type MotionId } from '../../core/controller.ts';
import { PhysicsSimulator } from '../../core/physics.ts';
import type { SampleEntry } from '../../lib/samples.ts';
import { GLRenderer } from '../../render/gl.ts';
import { Renderer } from '../../render/renderer.ts';
import type { MeshRenderer, View } from '../../render/types.ts';
import { t } from '../i18n.ts';
import { loadLayeredFromUrl, type Model } from '../model.ts';

/** The fixed loop of the stage: one expression and one motion at a time, a few seconds each. */
const SCRIPT: { expression: ExpressionId; motion: MotionId }[] = [
  { expression: 'normal', motion: 'nod' },
  { expression: 'happy', motion: 'cheer' },
  { expression: 'shy', motion: 'tilt' },
  { expression: 'wink', motion: 'sway' },
  { expression: 'surprised', motion: 'jump' },
  { expression: 'smug', motion: 'lookaround' },
];
const STEP_SECONDS = 2.6;

/** Models already loaded, so going back to a character is instant. */
const cache = new Map<string, Promise<Model>>();
const load = (s: SampleEntry): Promise<Model> => {
  let p = cache.get(s.id);
  if (!p) {
    p = loadLayeredFromUrl(s.id, s.base);
    p.catch(() => cache.delete(s.id));
    cache.set(s.id, p);
  }
  return p;
};

/**
 * A small stage that shows one character moving: it has its own renderer and animation state (nothing to do with the main
 * canvas) and plays a fixed loop of expressions and motions, so a character can be judged by how it moves before it is opened.
 * The pointer over the stage is followed by the eyes and head.
 */
export function CharacterStage({ sample }: { sample: SampleEntry | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const live = useRef<{ model: Model | null }>({ model: null });
  const [state, setState] = useState<'empty' | 'error' | 'loading' | 'ready'>('empty');
  const [step, setStep] = useState(0);
  const sampleRef = useRef(sample);
  sampleRef.current = sample;

  // the renderer, the animation state and the loop live as long as the stage does
  const parts = useRef<{ controller: Controller; physics: PhysicsSimulator; renderer: MeshRenderer; view: View } | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current!;
    let renderer: MeshRenderer;
    try {
      renderer = new GLRenderer(canvas);
    } catch {
      renderer = new Renderer(canvas);
    }
    const controller = new Controller();
    const physics = new PhysicsSimulator();
    const p = { controller, physics, renderer, view: { scale: 1, tx: 0, ty: 0 } as View };
    parts.current = p;
    let raf = 0;
    let last = performance.now();
    let clock = 0;
    let at = -1;
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const dpr = window.devicePixelRatio || 1;
      const w = Math.round(canvas.clientWidth * dpr);
      const h = Math.round(canvas.clientHeight * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        if (live.current.model) p.view = renderer.fitView(canvas.clientWidth, canvas.clientHeight);
      }
      const m = live.current.model;
      if (m) {
        clock += dt;
        const i = Math.floor(clock / STEP_SECONDS) % SCRIPT.length;
        if (i !== at) {
          at = i;
          controller.setExpression(SCRIPT[i].expression);
          controller.triggerMotion(SCRIPT[i].motion);
          setStep(i);
        }
        const v = controller.update(dt);
        const ph = physics.step(dt, m.rig.physics, v, controller.toggles.physics, controller.settings);
        renderer.render(v, ph, { view: p.view, mesh: false, hidden: new Set(), opacity: new Map(), solo: null });
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      parts.current = null;
    };
  }, []);

  // a new character: load it (or take it from the cache) and start the loop from its first step
  useEffect(() => {
    live.current.model = null;
    if (!sample) { setState('empty'); return; }
    setState('loading');
    let cancelled = false;
    load(sample).then(
      (m) => {
        if (cancelled || sampleRef.current?.id !== sample.id) return;
        const p = parts.current;
        const canvas = canvasRef.current;
        if (!p || !canvas) return;
        p.renderer.setRig(m.rig, m.textures);
        p.physics.reset();
        p.controller.reset();
        p.view = p.renderer.fitView(canvas.clientWidth, canvas.clientHeight);
        live.current.model = m;
        setState('ready');
      },
      () => { if (!cancelled) setState('error'); },
    );
    return () => { cancelled = true; };
  }, [sample]);

  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    if (parts.current) parts.current.controller.pointer = { x: Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2)), y: Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height - 0.5) * 2)) };
  };
  const cur = SCRIPT[step];
  return (
    <div data-state={state} data-testid="character-stage" style={{ background: 'linear-gradient(160deg, rgba(120,140,255,.16), rgba(255,160,200,.10))', borderRadius: 14, height: '100%', minHeight: 420, overflow: 'hidden', position: 'relative', width: '100%' }}>
      <canvas onPointerLeave={() => { if (parts.current) parts.current.controller.pointer = null; }} onPointerMove={move} ref={canvasRef} style={{ display: 'block', height: '100%', visibility: state === 'ready' ? 'visible' : 'hidden', width: '100%' }} />
      {state !== 'ready' && (
        <div style={{ alignItems: 'center', display: 'flex', inset: 0, justifyContent: 'center', position: 'absolute' }}>
          <Text type={state === 'error' ? 'danger' : 'secondary'}>{state === 'loading' ? t('stage.loading') : state === 'error' ? t('stage.error') : t('stage.empty')}</Text>
        </div>
      )}
      {state === 'ready' && (
        <div style={{ background: 'rgba(0,0,0,.45)', borderRadius: 999, bottom: 12, color: '#fff', fontSize: 12, left: '50%', padding: '4px 12px', position: 'absolute', transform: 'translateX(-50%)', whiteSpace: 'nowrap' }}>
          {t(`expr.${cur.expression}`)} · {t(`motion.${cur.motion}`)}
        </div>
      )}
    </div>
  );
}
