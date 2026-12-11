/**
 * Tables of the workshop: models people submit, how they were reviewed, complaints about published ones, who may review, and the terms
 * people agreed to. The review console (a separate private application) reads and writes the same tables; this file is the one place
 * that defines them. Statements are separated by `;`, so none of the text below may contain one.
 */
export const WORKSHOP_SCHEMA = `
CREATE TABLE IF NOT EXISTS live2d_workshop_terms (
  version      text PRIMARY KEY,
  body_zh      text NOT NULL,
  body_en      text NOT NULL,
  is_current   boolean NOT NULL DEFAULT false,
  published_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS live2d_workshop_terms_current_idx ON live2d_workshop_terms (is_current) WHERE is_current;
CREATE TABLE IF NOT EXISTS live2d_workshop_users (
  user_id       text PRIMARY KEY,
  role          text NOT NULL DEFAULT 'user',
  upload_banned boolean NOT NULL DEFAULT false,
  ban_reason    text NOT NULL DEFAULT '',
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS live2d_workshop_items (
  id             text PRIMARY KEY,
  owner_id       text NOT NULL,
  project_id     text,
  project_version integer,
  name           text NOT NULL,
  description    text NOT NULL DEFAULT '',
  tags           text[] NOT NULL DEFAULT '{}',
  manifest       jsonb NOT NULL,
  hashes         text[] NOT NULL DEFAULT '{}',
  thumb          text NOT NULL,
  parts          integer NOT NULL DEFAULT 0,
  status         text NOT NULL DEFAULT 'pending',
  reject_reason  text NOT NULL DEFAULT '',
  precheck       jsonb,
  original       boolean NOT NULL,
  terms_version  text NOT NULL,
  consented_at   timestamptz NOT NULL DEFAULT now(),
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  published_at   timestamptz
);
CREATE INDEX IF NOT EXISTS live2d_workshop_items_status_idx ON live2d_workshop_items (status, updated_at DESC);
CREATE INDEX IF NOT EXISTS live2d_workshop_items_owner_idx ON live2d_workshop_items (owner_id, created_at DESC);
CREATE TABLE IF NOT EXISTS live2d_workshop_reviews (
  id          bigserial PRIMARY KEY,
  item_id     text NOT NULL REFERENCES live2d_workshop_items(id) ON DELETE CASCADE,
  reviewer_id text NOT NULL,
  action      text NOT NULL,
  reason      text NOT NULL DEFAULT '',
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS live2d_workshop_reviews_item_idx ON live2d_workshop_reviews (item_id, created_at DESC);
CREATE TABLE IF NOT EXISTS live2d_workshop_reports (
  id          bigserial PRIMARY KEY,
  item_id     text NOT NULL REFERENCES live2d_workshop_items(id) ON DELETE CASCADE,
  reporter_id text,
  contact     text NOT NULL DEFAULT '',
  reason      text NOT NULL,
  status      text NOT NULL DEFAULT 'open',
  resolution  text NOT NULL DEFAULT '',
  resolved_by text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
CREATE INDEX IF NOT EXISTS live2d_workshop_reports_status_idx ON live2d_workshop_reports (status, created_at DESC);
CREATE TABLE IF NOT EXISTS live2d_workshop_audit (
  id         bigserial PRIMARY KEY,
  actor_id   text NOT NULL,
  action     text NOT NULL,
  target     text NOT NULL DEFAULT '',
  detail     jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
`;

/** What an item can be: waiting for a reviewer, sent back to the author, refused, public, removed by the platform, or withdrawn by the author. */
export const WORKSHOP_STATUSES = ['pending', 'needs_changes', 'rejected', 'published', 'taken_down', 'withdrawn'] as const;
export type WorkshopStatus = (typeof WORKSHOP_STATUSES)[number];
export type WorkshopRole = 'user' | 'reviewer' | 'admin';
