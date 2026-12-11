import { neon } from '@neondatabase/serverless';

import { WORKSHOP_SCHEMA } from '../workshop/schema.js';

/**
 * One shared SQL client per function instance. The connection string is `LIVE2D_DATABASE_URL` when set (a variable the team adds itself,
 * so it can point at any Postgres), otherwise `DATABASE_URL`, which the Neon integration writes and Vercel does not let anyone edit.
 */
export type Sql = ReturnType<typeof neon>;
let client: Sql | null = null;
export const getSql = (): Sql => {
  const url = process.env.LIVE2D_DATABASE_URL || process.env.DATABASE_URL;
  if (!url) throw new Error('LIVE2D_DATABASE_URL (or DATABASE_URL) is not set');
  return (client ??= neon(url));
};

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS live2d_projects (
  id          text PRIMARY KEY,
  owner_id    text NOT NULL,
  workspace_id text,
  name        text NOT NULL,
  manifest    jsonb NOT NULL,
  parts       integer NOT NULL DEFAULT 0,
  thumb       text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS live2d_projects_owner_idx ON live2d_projects (owner_id, workspace_id, updated_at DESC);
ALTER TABLE live2d_projects ADD COLUMN IF NOT EXISTS current_version integer NOT NULL DEFAULT 1;
CREATE TABLE IF NOT EXISTS live2d_project_versions (
  project_id  text NOT NULL REFERENCES live2d_projects(id) ON DELETE CASCADE,
  version     integer NOT NULL,
  manifest    jsonb NOT NULL,
  parts       integer NOT NULL,
  thumb       text,
  note        text NOT NULL DEFAULT '',
  pinned      boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, version)
);
CREATE TABLE IF NOT EXISTS live2d_blob_refs (
  owner_id    text NOT NULL,
  hash        text NOT NULL,
  project_id  text NOT NULL REFERENCES live2d_projects(id) ON DELETE CASCADE,
  version     integer NOT NULL,
  PRIMARY KEY (owner_id, hash, project_id, version)
);
CREATE INDEX IF NOT EXISTS live2d_blob_refs_hash_idx ON live2d_blob_refs (owner_id, hash);
CREATE TABLE IF NOT EXISTS live2d_drafts (
  id          text PRIMARY KEY,
  owner_id    text NOT NULL,
  workspace_id text,
  name        text NOT NULL,
  manifest    jsonb NOT NULL,
  parts       integer NOT NULL,
  thumb       text,
  hashes      text[] NOT NULL DEFAULT '{}',
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS live2d_drafts_owner_idx ON live2d_drafts (owner_id, workspace_id, updated_at DESC);
CREATE TABLE IF NOT EXISTS live2d_gallery (
  id          text PRIMARY KEY,
  owner_id    text NOT NULL,
  workspace_id text,
  origin      text NOT NULL,
  name        text NOT NULL,
  description text NOT NULL DEFAULT '',
  hash        text NOT NULL,
  thumb       text,
  width       integer NOT NULL DEFAULT 0,
  height      integer NOT NULL DEFAULT 0,
  bytes       integer NOT NULL DEFAULT 0,
  source_id   text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS live2d_gallery_owner_idx ON live2d_gallery (owner_id, workspace_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS live2d_gallery_source_idx ON live2d_gallery (owner_id, source_id) WHERE source_id IS NOT NULL;
`;

/** Creates the tables (safe to repeat). One statement per call, as the HTTP driver takes. */
export const migrate = async (sql: Sql = getSql()): Promise<void> => {
  for (const statement of `${SCHEMA}${WORKSHOP_SCHEMA}`.split(';').map((x) => x.trim()).filter(Boolean)) await sql.query(statement);
};

const MISSING_TABLE = '42P01';

/**
 * Runs `fn`; if the database says a table is missing (a new database, or one the migration never reached) the tables are created and
 * `fn` runs once more. A fresh deployment against an empty database therefore works without a manual step.
 */
export async function withSchema<T>(fn: () => Promise<T>, create: () => Promise<void> = () => migrate()): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if ((e as { code?: string })?.code !== MISSING_TABLE) throw e;
    await create();
    return fn();
  }
}
