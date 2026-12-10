import { describe, expect, it } from 'vitest';

import { resolveActorFromLobehub } from '../src/server/projects/actor.ts';
import { handleProjectFile, handleProjects } from '../src/server/projects/handlers.ts';
import { type Actor, ForbiddenError, type ProjectDetail, type ProjectStore } from '../src/server/projects/store.ts';
import superjson from 'superjson';

const A: Actor = { userId: 'user_a', workspaceId: null };
const manifest = { canvas: { height: 20, width: 10 }, format: 'x', parts: [{ file: 'face.png', id: 'face', x: 0, y: 0, z: 1 }, { file: 'body.png', id: 'body', x: 0, y: 0, z: 0 }] };

/** An in-memory stand-in with the same ownership rules as the SQL one: a project is its owner's, in its own space. */
const fakes = () => {
  const rows = new Map<string, ProjectDetail & { owner: string; ws: string | null }>();
  const blobs = new Map<string, ArrayBuffer>();
  const same = (a: Actor, r: { owner: string; ws: string | null }) => r.owner === a.userId && r.ws === a.workspaceId;
  const store: ProjectStore = {
    async get(a, id) { const r = rows.get(id); return r && same(a, r) ? r : null; },
    async list(a) { return [...rows.values()].filter((r) => same(a, r)); },
    async remove(a, id) { const r = rows.get(id); if (!r || !same(a, r)) return false; rows.delete(id); return true; },
    async save(a, i) {
      const prev = rows.get(i.id);
      if (prev && !same(a, prev)) throw new ForbiddenError();
      const row = { createdAt: 'c', id: i.id, manifest: i.manifest, name: i.name, owner: a.userId, parts: i.parts, thumb: i.thumb, updatedAt: 'u', ws: a.workspaceId };
      rows.set(i.id, row);
      return row;
    },
  };
  const files = {
    async get(u: string, p: string, n: string) { const b = blobs.get(`${u}/${p}/${n}`); return b ? { body: new Blob([b]).stream(), type: 'image/png' } : null; },
    async put(u: string, p: string, n: string, b: ArrayBuffer) { blobs.set(`${u}/${p}/${n}`, b); },
    async removeProject(u: string, p: string, names: string[]) { for (const n of names) blobs.delete(`${u}/${p}/${n}`); },
  };
  return { blobs, files, rows, store };
};
const as = (actor: Actor | null) => async () => actor;
const req = (url: string, init: RequestInit = {}) => new Request(`https://live2d.lobehub.com${url}`, { ...init, headers: { origin: 'https://live2d.lobehub.com', ...(init.headers as Record<string, string>) } });
const post = (body: unknown) => req('/api/projects', { body: JSON.stringify(body), method: 'POST' });

describe('projects API', () => {
  it('needs a signed-in actor and a same-origin write', async () => {
    const f = fakes();
    expect((await handleProjects(req('/api/projects'), { ...f, resolveActor: as(null) })).status).toBe(401);
    const cross = new Request('https://live2d.lobehub.com/api/projects', { body: '{}', headers: { origin: 'https://evil.test' }, method: 'POST' });
    expect((await handleProjects(cross, { ...f, resolveActor: as(A) })).status).toBe(403);
  });

  it('saves, lists, reads and deletes a project, and a repeated save with the same id replaces it', async () => {
    const f = fakes();
    const d = { ...f, resolveActor: as(A) };
    const saved = await (await handleProjects(post({ manifest, name: '  My witch ', thumb: 'face.png' }), d)).json() as { id: string; name: string; thumb: string };
    expect(saved.id).toMatch(/^prj_[a-z0-9]{12}$/);
    expect(saved.name).toBe('My witch');
    expect(saved.thumb).toBe('face.png');
    const again = await (await handleProjects(post({ id: saved.id, manifest, name: 'Renamed' }), d)).json() as { name: string };
    expect(again.name).toBe('Renamed');
    expect(((await (await handleProjects(req('/api/projects'), d)).json()) as { projects: unknown[] }).projects).toHaveLength(1);
    expect((await handleProjects(req(`/api/projects?id=${saved.id}`), d)).status).toBe(200);
    await f.files.put('user_a', saved.id, 'face.png', new ArrayBuffer(3));
    expect((await handleProjects(req(`/api/projects?id=${saved.id}`, { method: 'DELETE' }), d)).status).toBe(200);
    expect(f.rows.size).toBe(0);
    expect(f.blobs.size).toBe(0);
  });

  it('refuses a manifest that is not plain parts, and an id that is not ours to choose', async () => {
    const d = { ...fakes(), resolveActor: as(A) };
    for (const bad of [{ name: 'x' }, { manifest: { ...manifest, parts: [] }, name: 'x' }, { manifest: { ...manifest, parts: [{ file: '../x.png', id: 'a', x: 0, y: 0 }] }, name: 'x' }, { manifest, name: '' }, { id: 'nope', manifest, name: 'x' }]) {
      expect((await handleProjects(post(bad), d)).status).toBe(400);
    }
  });

  it("keeps projects apart: another account cannot read, replace, delete or fetch the files of someone else's, and a workspace is its own space", async () => {
    const f = fakes();
    const saved = await (await handleProjects(post({ manifest, name: 'mine' }), { ...f, resolveActor: as(A) })).json() as { id: string };
    await f.files.put('user_a', saved.id, 'face.png', new ArrayBuffer(3));
    const other = { ...f, resolveActor: as({ userId: 'user_b', workspaceId: null }) };
    expect((await handleProjects(req(`/api/projects?id=${saved.id}`), other)).status).toBe(404);
    expect((await handleProjects(post({ id: saved.id, manifest, name: 'stolen' }), other)).status).toBe(403);
    expect((await handleProjects(req(`/api/projects?id=${saved.id}`, { method: 'DELETE' }), other)).status).toBe(404);
    expect((await handleProjectFile(req(`/api/project-file?id=${saved.id}&name=face.png`), other)).status).toBe(404);
    expect(((await (await handleProjects(req('/api/projects'), other)).json()) as { projects: unknown[] }).projects).toHaveLength(0);
    const inWorkspace = { ...f, resolveActor: as({ userId: 'user_a', workspaceId: 'ws_1' }) };
    expect(((await (await handleProjects(req('/api/projects'), inWorkspace)).json()) as { projects: unknown[] }).projects).toHaveLength(0);
    expect((await handleProjectFile(req(`/api/project-file?id=${saved.id}&name=face.png`), inWorkspace)).status).toBe(404);
  });

  it('stores and serves a part picture for its owner only, within the size limit', async () => {
    const f = fakes();
    const d = { ...f, resolveActor: as(A) };
    const saved = await (await handleProjects(post({ manifest, name: 'p' }), d)).json() as { id: string };
    const put = (body: BodyInit, type = 'image/png', name = 'face.png') => handleProjectFile(req(`/api/project-file?id=${saved.id}&name=${name}`, { body, headers: { 'content-type': type }, method: 'PUT' }), d);
    expect((await put(new Uint8Array([1, 2, 3]))).status).toBe(200);
    expect((await put(new Uint8Array([1]), 'text/html')).status).toBe(415);
    expect((await put(new Uint8Array(0))).status).toBe(400);
    expect((await put(new Uint8Array([1]), 'image/png', '..%2Fx.png')).status).toBe(400);
    expect((await put(new Uint8Array(4 * 1024 * 1024 + 1))).status).toBe(413);
    const got = await handleProjectFile(req(`/api/project-file?id=${saved.id}&name=face.png`), d);
    expect(got.status).toBe(200);
    expect(got.headers.get('cache-control')).toMatch(/private/);
    expect((await handleProjectFile(req(`/api/project-file?id=${saved.id}&name=missing.png`), d)).status).toBe(404);
  });
});

describe('who is asking', () => {
  const ok = (data: unknown) => new Response(JSON.stringify([{ result: { data: superjson.serialize(data) } }]), { headers: { 'content-type': 'application/json' } });
  const lobehub = (workspaces: { id: string }[], user: { id: string } | null = { id: 'user_a' }) =>
    (async (url: URL | string) => String(url).includes('get-session') ? new Response(JSON.stringify(user ? { session: { id: 's' }, user } : null), { headers: { 'content-type': 'application/json' } }) : ok(workspaces)) as never;

  it('is nobody without a cookie or a LobeHub session', async () => {
    expect(await resolveActorFromLobehub(req('/x'), lobehub([]), 'https://app.lobehub.com')).toBeNull();
    expect(await resolveActorFromLobehub(req('/x', { headers: { cookie: 'a=b' } }), lobehub([], null), 'https://app.lobehub.com')).toBeNull();
  });
  it('is the personal space without a workspace header, and a workspace only for a member', async () => {
    const withCookie = (h: Record<string, string>) => req('/x', { headers: { cookie: 'a=b', ...h } });
    expect(await resolveActorFromLobehub(withCookie({}), lobehub([]), 'https://app.lobehub.com')).toEqual({ userId: 'user_a', workspaceId: null });
    expect(await resolveActorFromLobehub(withCookie({ 'x-workspace-id': 'ws_1' }), lobehub([{ id: 'ws_1' }]), 'https://app.lobehub.com')).toEqual({ userId: 'user_a', workspaceId: 'ws_1' });
    expect(await resolveActorFromLobehub(withCookie({ 'x-workspace-id': 'ws_2' }), lobehub([{ id: 'ws_1' }]), 'https://app.lobehub.com')).toBeNull();
    expect(await resolveActorFromLobehub(withCookie({ 'x-workspace-id': 'a/../b' }), lobehub([]), 'https://app.lobehub.com')).toBeNull();
    expect(await resolveActorFromLobehub(req('/x?ws=ws_1', { headers: { cookie: 'a=b' } }), lobehub([{ id: 'ws_1' }]), 'https://app.lobehub.com')).toEqual({ userId: 'user_a', workspaceId: 'ws_1' });
    expect(await resolveActorFromLobehub(req('/x?ws=ws_9', { headers: { cookie: 'a=b' } }), lobehub([{ id: 'ws_1' }]), 'https://app.lobehub.com')).toBeNull();
  });
});

describe('which database', () => {
  it('prefers LIVE2D_DATABASE_URL over the integration-managed DATABASE_URL, and fails clearly with neither', async () => {
    const { getSql } = await import('../src/server/projects/db.ts');
    const keep = { a: process.env.LIVE2D_DATABASE_URL, b: process.env.DATABASE_URL };
    try {
      delete process.env.LIVE2D_DATABASE_URL;
      delete process.env.DATABASE_URL;
      expect(() => getSql()).toThrow(/LIVE2D_DATABASE_URL/);
    } finally {
      if (keep.a !== undefined) process.env.LIVE2D_DATABASE_URL = keep.a;
      if (keep.b !== undefined) process.env.DATABASE_URL = keep.b;
    }
  });
});
