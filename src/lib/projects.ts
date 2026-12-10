import { getWorkspaceHeaders, getActiveWorkspaceId } from './workspace.ts';

export interface ProjectRow {
  createdAt: string;
  id: string;
  name: string;
  parts: number;
  thumb: string | null;
  updatedAt: string;
}

export interface ProjectDetail extends ProjectRow {
  manifest: { canvas: { height: number; width: number }; parts: { file: string; id: string }[] } & Record<string, unknown>;
}

export class ProjectError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

const request = async <T>(url: string, init: RequestInit = {}): Promise<T> => {
  const res = await fetch(url, { ...init, credentials: 'same-origin', headers: { ...getWorkspaceHeaders(), ...(init.headers as Record<string, string>) } });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new ProjectError(body?.error ?? `request failed (${res.status})`, res.status);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
};

export const newProjectId = (): string => {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return `prj_${[...bytes].map((b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('')}`;
};

export const listProjects = async (): Promise<ProjectRow[]> => (await request<{ projects: ProjectRow[] }>('/api/projects')).projects;
export const getProject = (id: string): Promise<ProjectDetail> => request<ProjectDetail>(`/api/projects?${new URLSearchParams({ id })}`);
export const deleteProject = (id: string): Promise<void> => request(`/api/projects?${new URLSearchParams({ id })}`, { method: 'DELETE' });

/** A link for a stored picture, usable in an image tag (which cannot send the workspace header, so the link names it). */
export const projectFileUrl = (id: string, name: string): string => {
  const ws = getActiveWorkspaceId();
  return `/api/project-file?${new URLSearchParams({ id, name, ...(ws ? { ws } : {}) })}`;
};

export const fetchProjectFile = async (id: string, name: string): Promise<Blob> => {
  const res = await fetch(projectFileUrl(id, name), { credentials: 'same-origin' });
  if (!res.ok) throw new ProjectError(`file ${name}: ${res.status}`, res.status);
  return res.blob();
};

const putFile = (id: string, name: string, blob: Blob): Promise<void> =>
  request(`/api/project-file?${new URLSearchParams({ id, name })}`, { body: blob, headers: { 'content-type': 'image/png' }, method: 'PUT' });

export interface SaveInput {
  files: { blob: Blob; name: string }[];
  id?: string;
  manifest: unknown;
  name: string;
  onProgress?: (done: number, total: number) => void;
  thumb: Blob;
}

/** Stores the part pictures first and the record last, so a record never points at pictures that are not there yet. */
export async function saveProject(input: SaveInput): Promise<ProjectRow> {
  const id = input.id ?? newProjectId();
  const all = [...input.files, { blob: input.thumb, name: 'thumb.png' }];
  let done = 0;
  let next = 0;
  const work = async () => {
    while (next < all.length) {
      const f = all[next++];
      await putFile(id, f.name, f.blob);
      input.onProgress?.(++done, all.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, all.length) }, work));
  return request<ProjectRow>('/api/projects', { body: JSON.stringify({ id, manifest: input.manifest, name: input.name, thumb: 'thumb.png' }), headers: { 'content-type': 'application/json' }, method: 'POST' });
}

export async function renameProject(id: string, name: string): Promise<ProjectRow> {
  const p = await getProject(id);
  return request<ProjectRow>('/api/projects', { body: JSON.stringify({ id, manifest: p.manifest, name, thumb: p.thumb }), headers: { 'content-type': 'application/json' }, method: 'POST' });
}
