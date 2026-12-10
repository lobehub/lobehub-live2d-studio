import { neon } from '@neondatabase/serverless';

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
`;
