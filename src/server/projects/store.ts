import type { Sql } from './db.js';

/** Where a project lives: one person's own space, or one workspace they belong to. */
export interface Actor {
  userId: string;
  /** null = the personal space */
  workspaceId: string | null;
}

export interface ProjectRow {
  createdAt: string;
  id: string;
  name: string;
  parts: number;
  /** hash of the thumbnail picture of the current version, or null */
  thumb: string | null;
  updatedAt: string;
  /** the current version number */
  version: number;
}

export interface ProjectDetail extends ProjectRow {
  manifest: unknown;
}

export interface VersionRow {
  createdAt: string;
  note: string;
  parts: number;
  pinned: boolean;
  thumb: string | null;
  version: number;
}

export interface SaveInput {
  id: string;
  manifest: unknown;
  name: string;
  note: string;
  /** every picture hash the manifest and thumbnail use */
  hashes: string[];
  parts: number;
  thumb: string | null;
  /** an autosave of a saved work: it takes the place of the previous autosave instead of adding to the history */
  auto?: boolean;
}

/** The note an autosaved version carries (also how the next autosave recognises it). */
export const AUTO_NOTE = 'Autosave';

/** How many versions a project keeps; pinned ones are never dropped. */
export const MAX_VERSIONS = 20;
export interface GalleryRow {
  bytes: number;
  createdAt: string;
  description: string;
  hash: string;
  height: number;
  id: string;
  name: string;
  /** `generated` with Nano Banana 3 here, or `uploaded` by the person */
  origin: 'generated' | 'uploaded';
  thumb: string | null;
  width: number;
}
export interface GalleryInput {
  bytes: number;
  description: string;
  hash: string;
  height: number;
  id: string;
  name: string;
  origin: 'generated' | 'uploaded';
  /** the id of what produced the picture (a generation), so adding it twice stores it once */
  sourceId: string | null;
  thumb: string | null;
  width: number;
}
/** How many unsaved drafts one person keeps in one space; the oldest are dropped. */
export const MAX_DRAFTS = 20;

export interface DraftRow {
  id: string;
  name: string;
  parts: number;
  thumb: string | null;
  updatedAt: string;
}
export interface DraftDetail extends DraftRow {
  manifest: unknown;
}
export interface DraftInput {
  hashes: string[];
  id: string;
  manifest: unknown;
  name: string;
  parts: number;
  thumb: string | null;
}

export class ForbiddenError extends Error {
  constructor() {
    super('Not your project');
  }
}
export class NotFoundError extends Error {
  constructor() {
    super('Not found');
  }
}
export class ConflictError extends Error {}

const iso = (v: unknown) => new Date(v as string).toISOString();
const toRow = (r: Record<string, unknown>): ProjectRow => ({
  createdAt: iso(r.created_at),
  id: r.id as string,
  name: r.name as string,
  parts: Number(r.parts),
  thumb: (r.thumb as string | null) ?? null,
  updatedAt: iso(r.updated_at),
  version: Number(r.current_version),
});
const toGallery = (r: Record<string, unknown>): GalleryRow => ({ bytes: Number(r.bytes), createdAt: iso(r.created_at), description: (r.description as string) ?? '', hash: r.hash as string, height: Number(r.height), id: r.id as string, name: r.name as string, origin: r.origin as GalleryRow['origin'], thumb: (r.thumb as string | null) ?? null, width: Number(r.width) });
const toVersion = (r: Record<string, unknown>): VersionRow => ({ createdAt: iso(r.created_at), note: (r.note as string) ?? '', parts: Number(r.parts), pinned: Boolean(r.pinned), thumb: (r.thumb as string | null) ?? null, version: Number(r.version) });

/**
 * A project belongs to the person who made it, in the space it was made in, and every query says so. Saving never overwrites: it adds a
 * version, so an earlier state can always be looked at or restored. `live2d_blob_refs` records which pictures each version uses, which
 * is what lets a picture be deleted only when no version of any of the owner's projects still needs it.
 */
export const createProjectStore = (sql: Sql) => {
  const own = (actor: Actor, id: string) => sql`SELECT id, name, parts, thumb, manifest, current_version, created_at, updated_at FROM live2d_projects
    WHERE id = ${id} AND owner_id = ${actor.userId} AND workspace_id IS NOT DISTINCT FROM ${actor.workspaceId}`;

  const requireOwn = async (actor: Actor, id: string) => {
    const rows = (await own(actor, id)) as Record<string, unknown>[];
    if (!rows[0]) throw new NotFoundError();
    return rows[0];
  };

  /** The hashes among `hashes` that no version of any of this owner's projects uses any more. */
  const unreferenced = async (actor: Actor, hashes: string[]): Promise<string[]> => {
    if (!hashes.length) return [];
    const used = (await sql`SELECT hash FROM live2d_blob_refs WHERE owner_id = ${actor.userId} AND hash = ANY(${hashes})
      UNION SELECT h AS hash FROM live2d_drafts, unnest(hashes) AS h WHERE owner_id = ${actor.userId} AND h = ANY(${hashes})
      UNION SELECT hash FROM live2d_gallery WHERE owner_id = ${actor.userId} AND hash = ANY(${hashes})
      UNION SELECT thumb AS hash FROM live2d_gallery WHERE owner_id = ${actor.userId} AND thumb = ANY(${hashes})
      UNION SELECT h AS hash FROM live2d_workshop_items, unnest(hashes) AS h WHERE owner_id = ${actor.userId} AND status <> 'withdrawn' AND h = ANY(${hashes})`) as { hash: string }[];
    const keep = new Set(used.map((r) => r.hash));
    return [...new Set(hashes)].filter((h) => !keep.has(h));
  };

  return {
    async list(actor: Actor): Promise<ProjectRow[]> {
      const rows = (await sql`SELECT id, name, parts, thumb, current_version, created_at, updated_at FROM live2d_projects
        WHERE owner_id = ${actor.userId} AND workspace_id IS NOT DISTINCT FROM ${actor.workspaceId}
        ORDER BY updated_at DESC LIMIT 100`) as Record<string, unknown>[];
      return rows.map(toRow);
    },

    async get(actor: Actor, id: string, version?: number): Promise<ProjectDetail | null> {
      const rows = (await own(actor, id)) as Record<string, unknown>[];
      if (!rows[0]) return null;
      if (version === undefined || version === Number(rows[0].current_version)) return { ...toRow(rows[0]), manifest: rows[0].manifest };
      const v = (await sql`SELECT manifest, parts, thumb, version FROM live2d_project_versions WHERE project_id = ${id} AND version = ${version}`) as Record<string, unknown>[];
      if (!v[0]) return null;
      return { ...toRow(rows[0]), manifest: v[0].manifest, parts: Number(v[0].parts), thumb: (v[0].thumb as string | null) ?? null, version };
    },

    async versions(actor: Actor, id: string): Promise<VersionRow[]> {
      await requireOwn(actor, id);
      const rows = (await sql`SELECT version, parts, thumb, note, pinned, created_at FROM live2d_project_versions WHERE project_id = ${id} ORDER BY version DESC`) as Record<string, unknown>[];
      return rows.map(toVersion);
    },

    /**
     * Adds a version (the first one creates the project). Returns the project and the pictures that dropped out of use because old
     * versions beyond the limit were removed, for the caller to delete from storage.
     */
    async save(actor: Actor, input: SaveInput): Promise<{ project: ProjectRow; released: string[] }> {
      const existing = (await sql`SELECT owner_id, workspace_id, current_version FROM live2d_projects WHERE id = ${input.id}`) as Record<string, unknown>[];
      if (existing[0] && (existing[0].owner_id !== actor.userId || (existing[0].workspace_id ?? null) !== actor.workspaceId)) throw new ForbiddenError();
      const version = existing[0] ? Number(existing[0].current_version) + 1 : 1;
      // an autosave replaces the autosave before it, so the explicit versions stay and the history does not fill with autosaves
      const prior = input.auto && existing[0]
        ? ((await sql`SELECT note, pinned FROM live2d_project_versions WHERE project_id = ${input.id} AND version = ${Number(existing[0].current_version)}`) as Record<string, unknown>[])[0]
        : undefined;
      const replaces = prior && prior.note === AUTO_NOTE && prior.pinned === false ? Number(existing[0].current_version) : null;
      const manifest = JSON.stringify(input.manifest);
      const hashes = [...new Set(input.hashes)];
      const queries = [
        existing[0]
          ? sql`UPDATE live2d_projects SET name = ${input.name}, manifest = ${manifest}::jsonb, parts = ${input.parts}, thumb = ${input.thumb}, current_version = ${version}, updated_at = now() WHERE id = ${input.id}`
          : sql`INSERT INTO live2d_projects (id, owner_id, workspace_id, name, manifest, parts, thumb, current_version) VALUES (${input.id}, ${actor.userId}, ${actor.workspaceId}, ${input.name}, ${manifest}::jsonb, ${input.parts}, ${input.thumb}, ${version})`,
        sql`INSERT INTO live2d_project_versions (project_id, version, manifest, parts, thumb, note) VALUES (${input.id}, ${version}, ${manifest}::jsonb, ${input.parts}, ${input.thumb}, ${input.note})`,
        // an explicit save replaces the autosaved draft of the same model
        sql`DELETE FROM live2d_drafts WHERE id = ${input.id} AND owner_id = ${actor.userId} AND workspace_id IS NOT DISTINCT FROM ${actor.workspaceId}`,
        ...hashes.map((h) => sql`INSERT INTO live2d_blob_refs (owner_id, hash, project_id, version) VALUES (${actor.userId}, ${h}, ${input.id}, ${version}) ON CONFLICT DO NOTHING`),
      ];
      await sql.transaction(queries);
      const released = replaces !== null ? await this.removeVersion(actor, input.id, replaces, true) : [];
      released.push(...(await this.prune(actor, input.id)));
      return { project: toRow((await requireOwn(actor, input.id)) as Record<string, unknown>), released };
    },

    /** Drops the oldest unpinned versions beyond the limit (never the current one); returns the pictures no longer used by anything. */
    async prune(actor: Actor, id: string, keep = MAX_VERSIONS): Promise<string[]> {
      const rows = (await sql`SELECT version FROM live2d_project_versions WHERE project_id = ${id} AND pinned = false ORDER BY version DESC`) as { version: number }[];
      const current = Number((await requireOwn(actor, id)).current_version);
      const drop = rows.map((r) => Number(r.version)).filter((v) => v !== current).slice(Math.max(0, keep - 1));
      const gone: string[] = [];
      for (const v of drop) gone.push(...(await this.removeVersion(actor, id, v, true)));
      return gone;
    },

    async setPinned(actor: Actor, id: string, version: number, pinned: boolean): Promise<void> {
      await requireOwn(actor, id);
      const rows = (await sql`UPDATE live2d_project_versions SET pinned = ${pinned} WHERE project_id = ${id} AND version = ${version} RETURNING version`) as unknown[];
      if (!rows.length) throw new NotFoundError();
    },

    async setNote(actor: Actor, id: string, version: number, note: string): Promise<void> {
      await requireOwn(actor, id);
      const rows = (await sql`UPDATE live2d_project_versions SET note = ${note} WHERE project_id = ${id} AND version = ${version} RETURNING version`) as unknown[];
      if (!rows.length) throw new NotFoundError();
    },

    /** Removes one version (not the current one) and returns the pictures nothing uses any more. */
    async removeVersion(actor: Actor, id: string, version: number, internal = false): Promise<string[]> {
      const p = await requireOwn(actor, id);
      if (Number(p.current_version) === version && !internal) throw new ConflictError('The current version cannot be removed');
      const refs = (await sql`SELECT hash FROM live2d_blob_refs WHERE owner_id = ${actor.userId} AND project_id = ${id} AND version = ${version}`) as { hash: string }[];
      await sql.transaction([
        sql`DELETE FROM live2d_blob_refs WHERE owner_id = ${actor.userId} AND project_id = ${id} AND version = ${version}`,
        sql`DELETE FROM live2d_project_versions WHERE project_id = ${id} AND version = ${version}`,
      ]);
      return unreferenced(actor, refs.map((r) => r.hash));
    },

    async draftList(actor: Actor): Promise<DraftRow[]> {
      const rows = (await sql`SELECT id, name, parts, thumb, updated_at FROM live2d_drafts WHERE owner_id = ${actor.userId} AND workspace_id IS NOT DISTINCT FROM ${actor.workspaceId} ORDER BY updated_at DESC LIMIT 50`) as Record<string, unknown>[];
      return rows.map((r) => ({ id: r.id as string, name: r.name as string, parts: Number(r.parts), thumb: (r.thumb as string | null) ?? null, updatedAt: iso(r.updated_at) }));
    },

    async draftGet(actor: Actor, id: string): Promise<DraftDetail | null> {
      const rows = (await sql`SELECT id, name, parts, thumb, manifest, updated_at FROM live2d_drafts WHERE id = ${id} AND owner_id = ${actor.userId} AND workspace_id IS NOT DISTINCT FROM ${actor.workspaceId}`) as Record<string, unknown>[];
      const r = rows[0];
      return r ? { id: r.id as string, manifest: r.manifest, name: r.name as string, parts: Number(r.parts), thumb: (r.thumb as string | null) ?? null, updatedAt: iso(r.updated_at) } : null;
    },

    /** Replaces the draft of this model (there is one per model) and returns the pictures nothing uses any more. */
    async draftSave(actor: Actor, input: DraftInput): Promise<{ draft: DraftRow; released: string[] }> {
      const existing = (await sql`SELECT owner_id, workspace_id, hashes FROM live2d_drafts WHERE id = ${input.id}`) as Record<string, unknown>[];
      if (existing[0] && (existing[0].owner_id !== actor.userId || (existing[0].workspace_id ?? null) !== actor.workspaceId)) throw new ForbiddenError();
      const manifest = JSON.stringify(input.manifest);
      const hashes = [...new Set(input.hashes)];
      await sql`INSERT INTO live2d_drafts (id, owner_id, workspace_id, name, manifest, parts, thumb, hashes)
        VALUES (${input.id}, ${actor.userId}, ${actor.workspaceId}, ${input.name}, ${manifest}::jsonb, ${input.parts}, ${input.thumb}, ${hashes})
        ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, manifest = EXCLUDED.manifest, parts = EXCLUDED.parts, thumb = EXCLUDED.thumb, hashes = EXCLUDED.hashes, updated_at = now()`;
      const gone = new Set<string>(((existing[0]?.hashes as string[] | undefined) ?? []));
      // keep the newest drafts only
      const old = (await sql`SELECT id, hashes FROM live2d_drafts WHERE owner_id = ${actor.userId} AND workspace_id IS NOT DISTINCT FROM ${actor.workspaceId} ORDER BY updated_at DESC OFFSET ${MAX_DRAFTS}`) as { hashes: string[]; id: string }[];
      for (const d of old) {
        d.hashes.forEach((h) => gone.add(h));
        await sql`DELETE FROM live2d_drafts WHERE id = ${d.id}`;
      }
      const released = await unreferenced(actor, [...gone]);
      return { draft: (await this.draftGet(actor, input.id)) as DraftRow, released };
    },

    async draftRemove(actor: Actor, id: string): Promise<{ released: string[]; removed: boolean }> {
      const rows = (await sql`DELETE FROM live2d_drafts WHERE id = ${id} AND owner_id = ${actor.userId} AND workspace_id IS NOT DISTINCT FROM ${actor.workspaceId} RETURNING hashes`) as { hashes: string[] }[];
      if (!rows[0]) return { released: [], removed: false };
      return { released: await unreferenced(actor, rows[0].hashes), removed: true };
    },

    async galleryList(actor: Actor, origin?: GalleryRow['origin']): Promise<GalleryRow[]> {
      const rows = (await sql`SELECT id, origin, name, description, hash, thumb, width, height, bytes, created_at FROM live2d_gallery
        WHERE owner_id = ${actor.userId} AND workspace_id IS NOT DISTINCT FROM ${actor.workspaceId} AND (${origin ?? null}::text IS NULL OR origin = ${origin ?? null})
        ORDER BY created_at DESC LIMIT 200`) as Record<string, unknown>[];
      return rows.map(toGallery);
    },

    async galleryGet(actor: Actor, id: string): Promise<GalleryRow | null> {
      const rows = (await sql`SELECT id, origin, name, description, hash, thumb, width, height, bytes, created_at FROM live2d_gallery
        WHERE id = ${id} AND owner_id = ${actor.userId} AND workspace_id IS NOT DISTINCT FROM ${actor.workspaceId}`) as Record<string, unknown>[];
      return rows[0] ? toGallery(rows[0]) : null;
    },

    /** Adds a picture; one that came from the same generation is returned as it already is instead of being stored twice. */
    async galleryAdd(actor: Actor, input: GalleryInput): Promise<{ created: boolean; item: GalleryRow }> {
      const rows = (await sql`INSERT INTO live2d_gallery (id, owner_id, workspace_id, origin, name, description, hash, thumb, width, height, bytes, source_id)
        VALUES (${input.id}, ${actor.userId}, ${actor.workspaceId}, ${input.origin}, ${input.name}, ${input.description}, ${input.hash}, ${input.thumb}, ${input.width}, ${input.height}, ${input.bytes}, ${input.sourceId})
        ON CONFLICT DO NOTHING RETURNING id, origin, name, description, hash, thumb, width, height, bytes, created_at`) as Record<string, unknown>[];
      if (rows[0]) return { created: true, item: toGallery(rows[0]) };
      // nothing inserted: the same generation was added before (or the id is taken by somebody else)
      const same = (await sql`SELECT id, origin, name, description, hash, thumb, width, height, bytes, created_at, workspace_id FROM live2d_gallery WHERE owner_id = ${actor.userId} AND source_id = ${input.sourceId}`) as Record<string, unknown>[];
      if (same[0] && (same[0].workspace_id ?? null) === actor.workspaceId) return { created: false, item: toGallery(same[0]) };
      throw new ForbiddenError();
    },

    async galleryRemove(actor: Actor, id: string): Promise<{ released: string[]; removed: boolean }> {
      const rows = (await sql`DELETE FROM live2d_gallery WHERE id = ${id} AND owner_id = ${actor.userId} AND workspace_id IS NOT DISTINCT FROM ${actor.workspaceId} RETURNING hash, thumb`) as { hash: string; thumb: string | null }[];
      if (!rows[0]) return { released: [], removed: false };
      return { released: await unreferenced(actor, [rows[0].hash, ...(rows[0].thumb ? [rows[0].thumb] : [])]), removed: true };
    },

    /** Removes the project with every version; returns the pictures nothing uses any more. */
    async remove(actor: Actor, id: string): Promise<{ released: string[]; removed: boolean }> {
      const rows = (await own(actor, id)) as Record<string, unknown>[];
      if (!rows[0]) return { released: [], removed: false };
      const refs = (await sql`SELECT hash FROM live2d_blob_refs WHERE owner_id = ${actor.userId} AND project_id = ${id}`) as { hash: string }[];
      await sql`DELETE FROM live2d_projects WHERE id = ${id} AND owner_id = ${actor.userId} AND workspace_id IS NOT DISTINCT FROM ${actor.workspaceId}`;
      return { released: await unreferenced(actor, refs.map((r) => r.hash)), removed: true };
    },
  };
};

export type ProjectStore = ReturnType<typeof createProjectStore>;
