import type { PhysicsDef } from './types.ts';
import type { Values } from './params.ts';

/** user-tunable physics and automatic-animation settings (defaults match the reference studio's panel) */
export interface PhysicsSettings {
  /** gaze overshoot / wobble of the eyes (0 = rigid) */
  eyeJelly: number;
  /** skirt, ribbons and pouch swing */
  clothSway: number;
  /** hair spring stiffness */
  hairSpring: number;
  /** damping of every chain (higher = settles faster) */
  damping: number;
  /** cat ears and ahoge bounce */
  accBounce: number;
  /** breathing speed */
  breathRate: number;
  /** mean seconds between automatic blinks */
  blinkInterval: number;
}

export const DEFAULT_SETTINGS: PhysicsSettings = { eyeJelly: 1.15, clothSway: 1.15, hairSpring: 1, damping: 0.72, accBounce: 1.1, breathRate: 1, blinkInterval: 3.4 };

const isCloth = (id: string) => id === 'skirt' || id === 'ribbon';
const isAcc = (id: string) => id === 'cat_ear' || id === 'ahoge';
const isHair = (id: string) => id.startsWith('hair_') || id.startsWith('tail_');

interface State {
  theta: number;
  omega: number;
}

/**
 * Second-order spring chains driven by the inertia of the head/body root.
 * theta'' = -k·theta - c·theta' - inertia·root_acc + wind
 */
export class PhysicsSimulator {
  private state = new Map<string, State>();
  private prevRoot = 0;
  private prevRootVel = 0;
  private prevY = 0;
  private prevYVel = 0;
  private t = 0;
  private primed = false;

  reset(): void {
    this.state.clear();
    this.primed = false;
  }

  step(dt: number, defs: PhysicsDef[], v: Values, enabled = true, settings: PhysicsSettings = DEFAULT_SETTINGS): Record<string, number> {
    const out: Record<string, number> = {};
    if (!enabled) {
      for (const d of defs) out[d.id] = 0;
      this.reset();
      return out;
    }
    dt = Math.min(dt, 0.05);
    const rootX = (v.ParamAngleX ?? 0) / 30 + (v.ParamBodyAngleX ?? 0) / 10 + (v.ParamAngleZ ?? 0) / 40;
    const rootY = (v.ParamAngleY ?? 0) / 30 + (v._jump ?? 0) * 3 - (v.ParamBreath ?? 0) * 0.3;
    if (!this.primed) {
      this.prevRoot = rootX;
      this.prevY = rootY;
      this.prevRootVel = 0;
      this.prevYVel = 0;
      this.primed = true;
    }
    const velX = dt > 0 ? (rootX - this.prevRoot) / dt : 0;
    const velY = dt > 0 ? (rootY - this.prevY) / dt : 0;
    const accX = dt > 0 ? Math.max(-40, Math.min(40, (velX - this.prevRootVel) / dt)) : 0;
    const accY = dt > 0 ? Math.max(-40, Math.min(40, (velY - this.prevYVel) / dt)) : 0;
    this.prevRoot = rootX;
    this.prevY = rootY;
    this.prevRootVel = velX;
    this.prevYVel = velY;

    const wind = v.ParamWind ?? 0;
    const sub = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / sub;
    for (let s = 0; s < sub; s++) {
      this.t += h;
      for (const d of defs) {
        let st = this.state.get(d.id);
        if (!st) {
          st = { theta: 0, omega: 0 };
          this.state.set(d.id, st);
        }
        const isBust = d.id === 'bust';
        const acc = isBust ? accY : accX;
        const phase = d.id.length * 1.7;
        const windForce = isBust ? 0 : wind * (d.stiffness * 6 + Math.sin(this.t * 3.1 + phase) * d.stiffness * 2);
        const idleForce = d.stiffness * d.idle * Math.sin(this.t * (isBust ? 3.3 : 1.1) + phase);
        const stiff = d.stiffness * (isHair(d.id) ? settings.hairSpring : 1);
        const damp = d.damping * (settings.damping / DEFAULT_SETTINGS.damping);
        // a tip segment is pulled toward its root's swing (not toward rest) and feels the root's acceleration: it follows with a lag
        const parentTheta = d.parent ? (this.state.get(d.parent)?.theta ?? 0) : 0;
        const parentOmega = d.parent ? (this.state.get(d.parent)?.omega ?? 0) : 0;
        const force = -stiff * (st.theta - parentTheta) - damp * (st.omega - parentOmega * 0.4) - d.inertia * acc + windForce + idleForce;
        st.omega += force * h;
        st.theta += st.omega * h;
        const lim = isBust ? 2 : 28;
        if (st.theta > lim) {
          st.theta = lim;
          st.omega *= 0.5;
        } else if (st.theta < -lim) {
          st.theta = -lim;
          st.omega *= 0.5;
        }
      }
    }
    for (const d of defs) {
      const gain = d.id === 'bust' ? (v.ParamBustSway ?? 0) / 0.15 : v[d.gainParam] ?? 1;
      const base = d.gainParam === 'ParamTwintailSway' ? (v.ParamPhysicsGain ?? 1) * (gain / 0.15) : gain;
      const extra = isCloth(d.id) ? settings.clothSway / DEFAULT_SETTINGS.clothSway : isAcc(d.id) ? settings.accBounce / DEFAULT_SETTINGS.accBounce : 1;
      // a tip reports only how far it lags behind its root: the root's own rotation is applied through the sway chain
      const rel = (this.state.get(d.id)?.theta ?? 0) - (d.parent ? (this.state.get(d.parent)?.theta ?? 0) : 0);
      out[d.id] = rel * base * extra;
    }
    return out;
  }
}
