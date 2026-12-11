import type { Sql } from '../projects/db.js';
import type { Actor } from '../projects/store.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../projects/store.js';
import type { WorkshopStatus } from './schema.js';

export const MAX_OPEN_SUBMISSIONS = 5;

/** What a visitor sees of a published item (and what its author sees of their own, with the review state). */
export interface WorkshopItem {
  authorId: string;
  createdAt: string;
  description: string;
  id: string;
  name: string;
  parts: number;
  publishedAt: string | null;
  rejectReason: string;
  status: WorkshopStatus;
  tags: string[];
  termsVersion: string;
  thumb: string;
}
export interface WorkshopDetail extends WorkshopItem { manifest: unknown }
export interface WorkshopTerms { bodyEn: string; bodyZh: string; publishedAt: string; version: string }
export interface SubmitInput {
  description: string;
  id: string;
  name: string;
  original: boolean;
  projectId: string;
  projectVersion?: number;
  tags: string[];
  termsVersion: string;
}
export interface ReportInput { contact: string; itemId: string; reason: string; reporterId: string | null }

export class UploadBannedError extends Error {
  constructor(public readonly reason: string) {
    super('Uploading to the workshop is switched off for this account');
  }
}

const iso = (v: unknown) => new Date(v as string).toISOString();
const toItem = (r: Record<string, unknown>): WorkshopItem => ({
  authorId: r.owner_id as string,
  createdAt: iso(r.created_at),
  description: (r.description as string) ?? '',
  id: r.id as string,
  name: r.name as string,
  parts: Number(r.parts),
  publishedAt: r.published_at ? iso(r.published_at) : null,
  rejectReason: (r.reject_reason as string) ?? '',
  status: r.status as WorkshopStatus,
  tags: (r.tags as string[]) ?? [],
  termsVersion: r.terms_version as string,
  thumb: r.thumb as string,
});

/** The user side of the workshop. Review, take-down and ban decisions are made by the private console, directly on the same tables. */
export const createWorkshopStore = (sql: Sql) => ({
  async termsCurrent(): Promise<WorkshopTerms | null> {
    const rows = (await sql`SELECT version, body_zh, body_en, published_at FROM live2d_workshop_terms WHERE is_current`) as Record<string, unknown>[];
    const r = rows[0];
    return r ? { bodyEn: r.body_en as string, bodyZh: r.body_zh as string, publishedAt: iso(r.published_at), version: r.version as string } : null;
  },

  async listPublished(tag?: string, limit = 60): Promise<WorkshopItem[]> {
    const rows = (await sql`SELECT id, owner_id, name, description, tags, thumb, parts, status, reject_reason, terms_version, created_at, published_at
      FROM live2d_workshop_items WHERE status = 'published' AND (${tag ?? null}::text IS NULL OR ${tag ?? null} = ANY(tags))
      ORDER BY published_at DESC LIMIT ${limit}`) as Record<string, unknown>[];
    return rows.map(toItem);
  },

  /** A published item with its manifest (anyone), or the author's own item in any state. */
  async get(id: string, viewer: string | null): Promise<WorkshopDetail | null> {
    const rows = (await sql`SELECT id, owner_id, name, description, tags, thumb, parts, status, reject_reason, terms_version, created_at, published_at, manifest
      FROM live2d_workshop_items WHERE id = ${id} AND (status = 'published' OR owner_id = ${viewer})`) as Record<string, unknown>[];
    return rows[0] ? { ...toItem(rows[0]), manifest: rows[0].manifest } : null;
  },

  async mine(actor: Actor): Promise<WorkshopItem[]> {
    const rows = (await sql`SELECT id, owner_id, name, description, tags, thumb, parts, status, reject_reason, terms_version, created_at, published_at
      FROM live2d_workshop_items WHERE owner_id = ${actor.userId} ORDER BY created_at DESC LIMIT 100`) as Record<string, unknown>[];
    return rows.map(toItem);
  },

  /**
   * Submits a snapshot of one of the author's own models. The snapshot (manifest and picture hashes) is copied, so editing or deleting
   * the project later changes nothing about what the reviewers saw; the pictures stay protected from clean-up while the item lives.
   */
  async submit(actor: Actor, input: SubmitInput): Promise<WorkshopItem> {
    const user = (await sql`SELECT upload_banned, ban_reason FROM live2d_workshop_users WHERE user_id = ${actor.userId}`) as { ban_reason: string; upload_banned: boolean }[];
    if (user[0]?.upload_banned) throw new UploadBannedError(user[0].ban_reason);
    const terms = await this.termsCurrent();
    if (!terms || terms.version !== input.termsVersion) throw new ConflictError('The terms changed, read and accept the current version');
    const open = (await sql`SELECT count(*)::int AS n FROM live2d_workshop_items WHERE owner_id = ${actor.userId} AND status IN ('pending', 'needs_changes')`) as { n: number }[];
    if (open[0].n >= MAX_OPEN_SUBMISSIONS) throw new ConflictError(`At most ${MAX_OPEN_SUBMISSIONS} submissions can wait for review at a time`);
    const project = (await sql`SELECT current_version, thumb, manifest, parts FROM live2d_projects WHERE id = ${input.projectId} AND owner_id = ${actor.userId} AND workspace_id IS NOT DISTINCT FROM ${actor.workspaceId}`) as Record<string, unknown>[];
    if (!project[0]) throw new NotFoundError();
    const version = input.projectVersion ?? Number(project[0].current_version);
    let snapshot = project[0];
    if (version !== Number(project[0].current_version)) {
      const v = (await sql`SELECT manifest, parts, thumb FROM live2d_project_versions WHERE project_id = ${input.projectId} AND version = ${version}`) as Record<string, unknown>[];
      if (!v[0]) throw new NotFoundError();
      snapshot = v[0];
    }
    const thumb = snapshot.thumb as string | null;
    if (!thumb) throw new ConflictError('The model needs a preview picture');
    const parts = (snapshot.manifest as { parts: { hash: string }[] }).parts;
    const hashes = [...new Set([...parts.map((p) => p.hash), thumb])];
    const rows = (await sql`INSERT INTO live2d_workshop_items (id, owner_id, project_id, project_version, name, description, tags, manifest, hashes, thumb, parts, original, terms_version)
      VALUES (${input.id}, ${actor.userId}, ${input.projectId}, ${version}, ${input.name}, ${input.description}, ${input.tags}, ${JSON.stringify(snapshot.manifest)}::jsonb, ${hashes}, ${thumb}, ${parts.length}, ${input.original}, ${input.termsVersion})
      RETURNING id, owner_id, name, description, tags, thumb, parts, status, reject_reason, terms_version, created_at, published_at`) as Record<string, unknown>[];
    return toItem(rows[0]);
  },

  /** The author takes their item back (waiting, refused, or already public). Returns the pictures nothing else holds on to. */
  async withdraw(actor: Actor, id: string): Promise<{ hashes: string[] }> {
    const rows = (await sql`UPDATE live2d_workshop_items SET status = 'withdrawn', updated_at = now() WHERE id = ${id} AND owner_id = ${actor.userId} AND status IN ('pending', 'needs_changes', 'rejected', 'published') RETURNING hashes`) as { hashes: string[] }[];
    if (!rows[0]) throw new NotFoundError();
    return { hashes: rows[0].hashes };
  },

  /** Anyone may complain about a published item; the console shows the complaint and the reviewer takes the item down first, then checks. */
  async report(input: ReportInput): Promise<void> {
    const item = (await sql`SELECT owner_id FROM live2d_workshop_items WHERE id = ${input.itemId} AND status = 'published'`) as { owner_id: string }[];
    if (!item[0]) throw new NotFoundError();
    if (input.reporterId && input.reporterId === item[0].owner_id) throw new ForbiddenError();
    await sql`INSERT INTO live2d_workshop_reports (item_id, reporter_id, contact, reason) VALUES (${input.itemId}, ${input.reporterId}, ${input.contact}, ${input.reason})`;
  },
});

export type WorkshopStore = ReturnType<typeof createWorkshopStore>;
