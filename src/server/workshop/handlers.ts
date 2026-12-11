import { isSameOriginRequest, json } from '../lobehub/cookies.js';
import { HASH, type ObjectStore, PROJECT_ID } from '../projects/files.js';
import type { Actor } from '../projects/store.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../projects/store.js';
import { createWorkshopStore, UploadBannedError, type WorkshopStore } from './store.js';

export interface WorkshopDeps {
  objects: ObjectStore;
  /** the signed-in account, or null (visitors may browse, only signed-in accounts may submit or complain) */
  resolveActor: (request: Request) => Promise<Actor | null>;
  store: WorkshopStore;
}
export { createWorkshopStore };

export const WORKSHOP_ID = /^wsh_[a-z0-9]{12,32}$/;
const NAME_MAX = 60;
const DESCRIPTION_MAX = 1000;
const TAG_MAX = 8;
const TAG_LEN = 24;
const REASON_MAX = 2000;

const newId = (): string => {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return `wsh_${[...bytes].map((b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('')}`;
};

const readTags = (value: unknown): string[] | null => {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > TAG_MAX) return null;
  const tags: string[] = [];
  for (const t of value) {
    if (typeof t !== 'string') return null;
    const tag = t.trim().toLowerCase();
    if (!tag || tag.length > TAG_LEN || /[\n\r,]/.test(tag)) return null;
    if (!tags.includes(tag)) tags.push(tag);
  }
  return tags;
};

const fail = (e: unknown): Response => {
  if (e instanceof UploadBannedError) return json({ code: 'upload_banned', error: e.message, reason: e.reason }, 403);
  if (e instanceof ForbiddenError) return json({ error: 'Not allowed' }, 403);
  if (e instanceof NotFoundError) return json({ error: 'Not found' }, 404);
  if (e instanceof ConflictError) return json({ error: e.message }, 409);
  throw e;
};

const readBody = async (request: Request): Promise<Record<string, unknown> | null> => {
  try {
    const body = (await request.json()) as unknown;
    return body && typeof body === 'object' ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

/**
 * The workshop. `GET` lists published models (`?tag=`), reads one (`?id=`), the signed-in author's own with their review state
 * (`?mine=1`) or the current terms (`?terms=1`). `POST` submits a snapshot of one of the author's models, `DELETE ?id=` takes it back.
 */
export const handleWorkshop = async (request: Request, deps: WorkshopDeps): Promise<Response> => {
  const url = new URL(request.url);
  const mutating = request.method !== 'GET';
  if (mutating && !isSameOriginRequest(request)) return json({ error: 'Cross-origin request refused' }, 403);
  const actor = await deps.resolveActor(request);
  try {
    if (request.method === 'GET') {
      if (url.searchParams.get('terms') === '1') {
        const terms = await deps.store.termsCurrent();
        return terms ? json({ terms }) : json({ error: 'No terms published yet' }, 404);
      }
      if (url.searchParams.get('mine') === '1') return actor ? json({ items: await deps.store.mine(actor) }) : json({ error: 'Not signed in' }, 401);
      const id = url.searchParams.get('id');
      if (id) {
        if (!WORKSHOP_ID.test(id)) return json({ error: 'Invalid id' }, 400);
        const item = await deps.store.get(id, actor?.userId ?? null);
        return item ? json({ item }) : json({ error: 'Not found' }, 404);
      }
      const tag = url.searchParams.get('tag')?.trim().toLowerCase() || undefined;
      return json({ items: await deps.store.listPublished(tag) });
    }
    if (!actor) return json({ error: 'Not signed in to LobeHub' }, 401);
    if (request.method === 'POST') {
      const body = await readBody(request);
      if (!body) return json({ error: 'Invalid JSON' }, 400);
      const name = typeof body.name === 'string' ? body.name.trim().slice(0, NAME_MAX) : '';
      const projectId = typeof body.projectId === 'string' && PROJECT_ID.test(body.projectId) ? body.projectId : null;
      const tags = readTags(body.tags);
      const version = body.projectVersion === undefined ? undefined : Number(body.projectVersion);
      if (!name || !projectId || !tags || (version !== undefined && !(Number.isInteger(version) && version >= 1))) return json({ error: 'A name, a model and valid tags are required' }, 400);
      // both are required, and the first is what the author declares about the work, the second which text they agreed to
      if (body.original !== true) return json({ error: 'The author must confirm the work is original or used with permission' }, 400);
      if (typeof body.termsVersion !== 'string' || !body.termsVersion) return json({ error: 'The terms must be accepted' }, 400);
      const item = await deps.store.submit(actor, {
        description: typeof body.description === 'string' ? body.description.trim().slice(0, DESCRIPTION_MAX) : '',
        id: newId(),
        name,
        original: true,
        projectId,
        projectVersion: version,
        tags,
        termsVersion: body.termsVersion,
      });
      return json({ item }, 201);
    }
    if (request.method === 'DELETE') {
      const id = url.searchParams.get('id') ?? '';
      if (!WORKSHOP_ID.test(id)) return json({ error: 'Invalid id' }, 400);
      await deps.store.withdraw(actor, id);
      return json({ ok: true });
    }
    return json({ error: 'Method not allowed' }, 405);
  } catch (e) {
    return fail(e);
  }
};

/** `POST {itemId, reason, contact?}`: a complaint about a published model (for example a copyright claim). A visitor may complain too, with a contact. */
export const handleWorkshopReport = async (request: Request, deps: WorkshopDeps): Promise<Response> => {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  if (!isSameOriginRequest(request)) return json({ error: 'Cross-origin request refused' }, 403);
  const actor = await deps.resolveActor(request);
  const body = await readBody(request);
  if (!body) return json({ error: 'Invalid JSON' }, 400);
  const itemId = typeof body.itemId === 'string' && WORKSHOP_ID.test(body.itemId) ? body.itemId : null;
  const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, REASON_MAX) : '';
  const contact = typeof body.contact === 'string' ? body.contact.trim().slice(0, 200) : '';
  if (!itemId || reason.length < 10) return json({ error: 'The model and a reason of at least 10 characters are required' }, 400);
  if (!actor && !contact) return json({ error: 'Leave a contact so the claim can be followed up' }, 400);
  try {
    await deps.store.report({ contact, itemId, reason, reporterId: actor?.userId ?? null });
    return json({ ok: true }, 201);
  } catch (e) {
    return fail(e);
  }
};

/**
 * `GET ?id=&kind=thumb` or `?id=&name=<part>.png`: the pictures of a published model for anyone, or of the author's own item in any state.
 * The file is found through the item's own snapshot, so nothing outside the snapshot can be read this way.
 */
export const handleWorkshopFile = async (request: Request, deps: WorkshopDeps): Promise<Response> => {
  if (request.method !== 'GET') return json({ error: 'Method not allowed' }, 405);
  const url = new URL(request.url);
  const id = url.searchParams.get('id') ?? '';
  if (!WORKSHOP_ID.test(id)) return json({ error: 'Invalid id' }, 400);
  const actor = await deps.resolveActor(request);
  const item = await deps.store.get(id, actor?.userId ?? null);
  if (!item) return json({ error: 'Not found' }, 404);
  const name = url.searchParams.get('name');
  let hash: string | undefined = item.thumb;
  if (name) hash = (item.manifest as { parts: { file: string; hash: string }[] }).parts.find((p) => p.file === name)?.hash;
  if (!hash || !HASH.test(hash)) return json({ error: 'Not found' }, 404);
  const file = await deps.objects.get(item.authorId, hash);
  if (!file) return json({ error: 'Not found' }, 404);
  const published = item.status === 'published';
  return new Response(file.body, { headers: { 'cache-control': published ? 'public, max-age=300' : 'private, max-age=60', 'content-type': file.type, 'x-content-type-options': 'nosniff' } });
};
