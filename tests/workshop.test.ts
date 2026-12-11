import { describe, expect, it } from 'vitest';

import type { ObjectStore } from '../src/server/projects/files.ts';
import { type Actor, ConflictError, NotFoundError } from '../src/server/projects/store.ts';
import { handleWorkshop, handleWorkshopFile, handleWorkshopReport } from '../src/server/workshop/handlers.ts';
import { UploadBannedError, type WorkshopDetail, type WorkshopStore } from '../src/server/workshop/store.ts';

const ME: Actor = { userId: 'user_a', workspaceId: null };
const H = 'a'.repeat(64);
const PROJECT = 'prj_abcdefghij1234';
const ITEM_ID = 'wsh_abcdefghij12';
const post = (url: string, body: unknown, method = 'POST') => new Request(`https://studio.test${url}`, { body: JSON.stringify(body), headers: { origin: 'https://studio.test' }, method });

const make = (actor: Actor | null = ME) => {
  const calls: { report: unknown[]; submit: unknown[]; withdraw: string[] } = { report: [], submit: [], withdraw: [] };
  const item = (status: WorkshopDetail['status']): WorkshopDetail => ({ authorId: 'user_a', createdAt: 'c', description: '', id: ITEM_ID, manifest: { parts: [{ file: 'hair.png', hash: H }] }, name: 'n', parts: 1, publishedAt: null, rejectReason: '', status, tags: [], termsVersion: 'v1', thumb: H });
  let behaviour: 'ok' | 'banned' | 'stale' = 'ok';
  const store = {
    async get(id: string, viewer: string | null) { const i = item(id === ITEM_ID ? 'pending' : 'published'); return i.status === 'published' || i.authorId === viewer ? i : null; },
    async listPublished(tag?: string) { return tag === 'none' ? [] : [item('published')]; },
    async mine() { return [item('pending')]; },
    async report(i: unknown) { calls.report.push(i); },
    async submit(_a: Actor, input: unknown) {
      calls.submit.push(input);
      if (behaviour === 'banned') throw new UploadBannedError('repeat infringement');
      if (behaviour === 'stale') throw new ConflictError('The terms changed, read and accept the current version');
      return item('pending');
    },
    async termsCurrent() { return { bodyEn: 'e', bodyZh: 'z', publishedAt: 'p', version: 'v1' }; },
    async withdraw(_a: Actor, id: string) { if (id !== ITEM_ID) throw new NotFoundError(); calls.withdraw.push(id); return { hashes: [H] }; },
  } as unknown as WorkshopStore;
  const objects = { async get() { return { body: new Response('x').body!, type: 'image/png' }; } } as unknown as ObjectStore;
  return { calls, deps: { objects, resolveActor: async () => actor, store }, set: (b: typeof behaviour) => (behaviour = b) };
};
const good = { name: ' My model ', original: true, projectId: PROJECT, tags: ['Girl', 'girl', 'cat'], termsVersion: 'v1' };

describe('workshop submit', () => {
  it('needs a signed-in account', async () => {
    expect((await handleWorkshop(post('/api/workshop', good), make(null).deps)).status).toBe(401);
  });
  it('refuses a submission without the originality declaration or the terms', async () => {
    const { deps } = make();
    expect((await handleWorkshop(post('/api/workshop', { ...good, original: false }), deps)).status).toBe(400);
    expect((await handleWorkshop(post('/api/workshop', { ...good, termsVersion: '' }), deps)).status).toBe(400);
  });
  it('trims the name and de-duplicates tags', async () => {
    const m = make();
    const res = await handleWorkshop(post('/api/workshop', good), m.deps);
    expect(res.status).toBe(201);
    expect(m.calls.submit[0]).toMatchObject({ name: 'My model', projectId: PROJECT, tags: ['girl', 'cat'] });
  });
  it('answers a banned account with 403 and the reason, and a stale terms version with 409', async () => {
    const m = make();
    m.set('banned');
    const banned = await handleWorkshop(post('/api/workshop', good), m.deps);
    expect(banned.status).toBe(403);
    expect(await banned.json()).toMatchObject({ code: 'upload_banned' });
    m.set('stale');
    expect((await handleWorkshop(post('/api/workshop', good), m.deps)).status).toBe(409);
  });
  it('refuses a request from another origin', async () => {
    const req = new Request('https://studio.test/api/workshop', { body: JSON.stringify(good), headers: { origin: 'https://evil.test' }, method: 'POST' });
    expect((await handleWorkshop(req, make().deps)).status).toBe(403);
  });
});

describe('workshop browsing', () => {
  it('lets a visitor list and read published items but not read the author-only list', async () => {
    const { deps } = make(null);
    expect((await handleWorkshop(new Request('https://studio.test/api/workshop'), deps)).status).toBe(200);
    expect((await handleWorkshop(new Request('https://studio.test/api/workshop?id=wsh_zzzzzzzzzzzz'), deps)).status).toBe(200);
    expect((await handleWorkshop(new Request(`https://studio.test/api/workshop?id=${ITEM_ID}`), deps)).status).toBe(404);
    expect((await handleWorkshop(new Request('https://studio.test/api/workshop?mine=1'), deps)).status).toBe(401);
  });
  it('shows an author their own pending item and its picture, but serves only snapshot files', async () => {
    const { deps } = make();
    expect((await handleWorkshop(new Request(`https://studio.test/api/workshop?id=${ITEM_ID}`), deps)).status).toBe(200);
    expect((await handleWorkshopFile(new Request(`https://studio.test/api/workshop-file?id=${ITEM_ID}&name=hair.png`), deps)).status).toBe(200);
    expect((await handleWorkshopFile(new Request(`https://studio.test/api/workshop-file?id=${ITEM_ID}&name=other.png`), deps)).status).toBe(404);
  });
  it('withdraws only an item that is the caller\'s', async () => {
    const m = make();
    expect((await handleWorkshop(post(`/api/workshop?id=${ITEM_ID}`, {}, 'DELETE'), m.deps)).status).toBe(200);
    expect((await handleWorkshop(post('/api/workshop?id=wsh_zzzzzzzzzzzz', {}, 'DELETE'), m.deps)).status).toBe(404);
  });
});

describe('workshop complaints', () => {
  it('needs a reason, and a contact from a visitor', async () => {
    const visitor = make(null);
    expect((await handleWorkshopReport(post('/api/workshop-report', { itemId: ITEM_ID, reason: 'short' }), visitor.deps)).status).toBe(400);
    expect((await handleWorkshopReport(post('/api/workshop-report', { itemId: ITEM_ID, reason: 'this is my own artwork' }), visitor.deps)).status).toBe(400);
    expect((await handleWorkshopReport(post('/api/workshop-report', { contact: 'a@b.c', itemId: ITEM_ID, reason: 'this is my own artwork' }), visitor.deps)).status).toBe(201);
    expect(visitor.calls.report).toHaveLength(1);
  });
});
