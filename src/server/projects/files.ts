import { del, get, put } from '@vercel/blob';

/** Part pictures are stored privately under `projects/<owner>/<project>/<name>.png` and only ever served by our own function. */
const pathFor = (userId: string, projectId: string, name: string) => `projects/${userId}/${projectId}/${name}`;

export const PROJECT_ID = /^prj_[A-Za-z0-9]{10,32}$/;
export const FILE_NAME = /^[A-Za-z0-9_.-]{1,80}\.png$/;
export const MAX_FILE_BYTES = 4 * 1024 * 1024;

export interface FileStore {
  get(userId: string, projectId: string, name: string): Promise<{ body: ReadableStream<Uint8Array>; type: string } | null>;
  put(userId: string, projectId: string, name: string, bytes: ArrayBuffer): Promise<void>;
  removeProject(userId: string, projectId: string, names: string[]): Promise<void>;
}

export const blobFileStore: FileStore = {
  async get(userId, projectId, name) {
    const res = await get(pathFor(userId, projectId, name), { access: 'private', useCache: false });
    if (!res || res.statusCode !== 200) return null;
    return { body: res.stream, type: res.blob.contentType ?? 'image/png' };
  },
  async put(userId, projectId, name, bytes) {
    await put(pathFor(userId, projectId, name), bytes, { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'image/png' });
  },
  async removeProject(userId, projectId, names) {
    if (names.length) await del(names.map((n) => pathFor(userId, projectId, n)));
  },
};
