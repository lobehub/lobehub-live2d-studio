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
  thumb: string | null;
  updatedAt: string;
}

export interface ProjectDetail extends ProjectRow {
  manifest: unknown;
}

const toRow = (r: Record<string, unknown>): ProjectRow => ({
  createdAt: new Date(r.created_at as string).toISOString(),
  id: r.id as string,
  name: r.name as string,
  parts: Number(r.parts),
  thumb: (r.thumb as string | null) ?? null,
  updatedAt: new Date(r.updated_at as string).toISOString(),
});

/**
 * A project belongs to the person who made it, in the space it was made in. Every query names both, so one account can never read or
 * change another's project, and a workspace's projects never show up in the personal space (or the other way round).
 */
export const createProjectStore = (sql: Sql) => ({
  async list(actor: Actor): Promise<ProjectRow[]> {
    const rows = (await sql`SELECT id, name, parts, thumb, created_at, updated_at FROM live2d_projects
      WHERE owner_id = ${actor.userId} AND workspace_id IS NOT DISTINCT FROM ${actor.workspaceId}
      ORDER BY updated_at DESC LIMIT 100`) as Record<string, unknown>[];
    return rows.map(toRow);
  },

  async get(actor: Actor, id: string): Promise<ProjectDetail | null> {
    const rows = (await sql`SELECT id, name, parts, thumb, manifest, created_at, updated_at FROM live2d_projects
      WHERE id = ${id} AND owner_id = ${actor.userId} AND workspace_id IS NOT DISTINCT FROM ${actor.workspaceId}`) as Record<string, unknown>[];
    return rows[0] ? { ...toRow(rows[0]), manifest: rows[0].manifest } : null;
  },

  /** Creates the project, or replaces the saved version of one that already exists for this actor. */
  async save(actor: Actor, input: { id: string; manifest: unknown; name: string; parts: number; thumb: string | null }): Promise<ProjectRow> {
    const rows = (await sql`INSERT INTO live2d_projects (id, owner_id, workspace_id, name, manifest, parts, thumb)
      VALUES (${input.id}, ${actor.userId}, ${actor.workspaceId}, ${input.name}, ${JSON.stringify(input.manifest)}::jsonb, ${input.parts}, ${input.thumb})
      ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, manifest = EXCLUDED.manifest, parts = EXCLUDED.parts, thumb = EXCLUDED.thumb, updated_at = now()
        WHERE live2d_projects.owner_id = ${actor.userId} AND live2d_projects.workspace_id IS NOT DISTINCT FROM ${actor.workspaceId}
      RETURNING id, name, parts, thumb, created_at, updated_at`) as Record<string, unknown>[];
    // an id that exists for somebody else matches nothing in the DO UPDATE, so nothing is returned
    if (!rows[0]) throw new ForbiddenError();
    return toRow(rows[0]);
  },

  async remove(actor: Actor, id: string): Promise<boolean> {
    const rows = (await sql`DELETE FROM live2d_projects WHERE id = ${id} AND owner_id = ${actor.userId} AND workspace_id IS NOT DISTINCT FROM ${actor.workspaceId} RETURNING id`) as unknown[];
    return rows.length > 0;
  },
});

export class ForbiddenError extends Error {
  constructor() {
    super('Not your project');
  }
}

export type ProjectStore = ReturnType<typeof createProjectStore>;
