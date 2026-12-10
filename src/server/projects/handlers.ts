import { isSameOriginRequest, json } from '../lobehub/cookies.js';
import { FILE_NAME, type FileStore, MAX_FILE_BYTES, PROJECT_ID } from './files.js';
import { type Actor, ForbiddenError, type ProjectStore } from './store.js';

export interface Deps {
  files: FileStore;
  /** the signed-in user and, for a workspace, whether they belong to it (null = not signed in or not a member) */
  resolveActor: (request: Request) => Promise<Actor | null>;
  store: ProjectStore;
}

const newId = (): string => {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return `prj_${[...bytes].map((b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('')}`;
};

const MAX_PARTS = 64;

interface ManifestPart { file: string; id: string }

/** The manifest is data the page sends back later, so only a plain description of parts is accepted. */
const readManifest = (value: unknown): { parts: ManifestPart[]; raw: Record<string, unknown> } | null => {
  if (!value || typeof value !== 'object') return null;
  const m = value as Record<string, unknown>;
  if (!Array.isArray(m.parts) || m.parts.length === 0 || m.parts.length > MAX_PARTS) return null;
  const canvas = m.canvas as { height?: unknown; width?: unknown } | undefined;
  if (!canvas || typeof canvas.width !== 'number' || typeof canvas.height !== 'number') return null;
  const parts: ManifestPart[] = [];
  for (const p of m.parts as Record<string, unknown>[]) {
    if (typeof p?.id !== 'string' || typeof p.file !== 'string' || !FILE_NAME.test(p.file) || typeof p.x !== 'number' || typeof p.y !== 'number') return null;
    parts.push({ file: p.file, id: p.id });
  }
  return { parts, raw: m };
};

const unauthorized = (actor: Actor | null): Response | null => (actor ? null : json({ error: 'Not signed in to LobeHub, or not a member of this workspace' }, 401));

/** `GET /api/projects` lists, `POST` saves (create or replace), `DELETE ?id=` removes one. */
export const handleProjects = async (request: Request, deps: Deps): Promise<Response> => {
  const mutating = request.method !== 'GET';
  if (mutating && !isSameOriginRequest(request)) return json({ error: 'Cross-origin request refused' }, 403);
  const actor = await deps.resolveActor(request);
  const denied = unauthorized(actor);
  if (denied) return denied;
  const me = actor!;
  const url = new URL(request.url);

  if (request.method === 'GET') {
    const id = url.searchParams.get('id');
    if (id) {
      if (!PROJECT_ID.test(id)) return json({ error: 'Invalid project id' }, 400);
      const project = await deps.store.get(me, id);
      return project ? json(project) : json({ error: 'Not found' }, 404);
    }
    return json({ projects: await deps.store.list(me) });
  }

  if (request.method === 'POST') {
    let body: { id?: unknown; manifest?: unknown; name?: unknown; thumb?: unknown };
    try {
      body = (await request.json()) as typeof body;
    } catch {
      return json({ error: 'Invalid JSON' }, 400);
    }
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
    const manifest = readManifest(body.manifest);
    if (!name || !manifest) return json({ error: 'A name and a manifest with parts are required' }, 400);
    const id = typeof body.id === 'string' ? body.id : newId();
    if (!PROJECT_ID.test(id)) return json({ error: 'Invalid project id' }, 400);
    const thumb = typeof body.thumb === 'string' && FILE_NAME.test(body.thumb) ? body.thumb : null;
    try {
      return json(await deps.store.save(me, { id, manifest: manifest.raw, name, parts: manifest.parts.length, thumb }));
    } catch (e) {
      if (e instanceof ForbiddenError) return json({ error: 'Not your project' }, 403);
      throw e;
    }
  }

  if (request.method === 'DELETE') {
    const id = url.searchParams.get('id') ?? '';
    if (!PROJECT_ID.test(id)) return json({ error: 'Invalid project id' }, 400);
    const project = await deps.store.get(me, id);
    if (!project) return json({ error: 'Not found' }, 404);
    const names = [...(readManifest(project.manifest)?.parts.map((p) => p.file) ?? []), ...(project.thumb ? [project.thumb] : [])];
    await deps.store.remove(me, id);
    await deps.files.removeProject(me.userId, id, names).catch(() => undefined);
    return json({ ok: true });
  }

  return json({ error: 'Method not allowed' }, 405);
};

/** `PUT /api/project-file?id=&name=` stores one part picture; `GET` serves it back to its owner. */
export const handleProjectFile = async (request: Request, deps: Deps): Promise<Response> => {
  if (request.method !== 'GET' && !isSameOriginRequest(request)) return json({ error: 'Cross-origin request refused' }, 403);
  const actor = await deps.resolveActor(request);
  const denied = unauthorized(actor);
  if (denied) return denied;
  const me = actor!;
  const url = new URL(request.url);
  const id = url.searchParams.get('id') ?? '';
  const name = url.searchParams.get('name') ?? '';
  if (!PROJECT_ID.test(id) || !FILE_NAME.test(name)) return json({ error: 'Invalid project or file name' }, 400);

  if (request.method === 'PUT') {
    if ((request.headers.get('content-type') ?? '').split(';')[0].trim() !== 'image/png') return json({ error: 'Only PNG pictures can be stored' }, 415);
    const bytes = await request.arrayBuffer();
    if (bytes.byteLength === 0) return json({ error: 'Empty file' }, 400);
    if (bytes.byteLength > MAX_FILE_BYTES) return json({ error: 'The picture is larger than 4 MB' }, 413);
    await deps.files.put(me.userId, id, name, bytes);
    return json({ ok: true });
  }

  if (request.method === 'GET') {
    // the file is named by its owner, and the project must also exist in the space the page is working in
    if (!(await deps.store.get(me, id))) return json({ error: 'Not found' }, 404);
    const file = await deps.files.get(me.userId, id, name);
    if (!file) return json({ error: 'Not found' }, 404);
    return new Response(file.body, { headers: { 'cache-control': 'private, max-age=300', 'content-type': file.type } });
  }
  return json({ error: 'Method not allowed' }, 405);
};
