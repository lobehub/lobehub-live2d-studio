import { describe, expect, it } from 'vitest';

import type { Model } from '../src/ui/model.ts';
import { Studio } from '../src/ui/runtime.ts';

const fake = { name: 'x', parts: [], rig: { parts: [] }, textures: new Map() } as unknown as Model;

describe('unsaved model', () => {
  it('asks before a new load replaces a model that was never exported, and keeps it on cancel', async () => {
    const studio = new Studio();
    studio.setModel(fake, false, true);
    expect(studio.getSnapshot().unsaved).toBe(true);
    await studio.loadSample();
    expect(studio.getSnapshot().confirmLoad).toBe(true);
    expect(studio.getSnapshot().loading).toBe(false);
    await studio.resolveLoad('cancel');
    expect(studio.getSnapshot().confirmLoad).toBe(false);
    expect(studio.getSnapshot().model).toBe(fake);
    expect(studio.getSnapshot().unsaved).toBe(true);
  });
  it('a pristine model (the built-in sample) is replaced without asking', async () => {
    const studio = new Studio();
    studio.setModel(fake, false, false);
    expect(studio.getSnapshot().unsaved).toBe(false);
    await studio.loadSample().catch(() => undefined);
    expect(studio.getSnapshot().confirmLoad).toBe(false);
  });
});
