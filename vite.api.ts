import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

/**
 * Serves `api/*.ts` (Vercel functions written as Web `Request` → `Response` handlers) in `vite dev`, so the studio runs
 * the same code locally as on Vercel. Resolution mirrors Vercel's: `api/a/b.ts`, or a `[param].ts` in the last folder.
 */
export function apiRoutes(root = process.cwd()): Plugin {
  const resolve = (pathname: string): string | null => {
    const rel = pathname.replace(/^\/api\//, '').replace(/\/$/, '');
    const direct = join(root, 'api', `${rel}.ts`);
    if (existsSync(direct)) return direct;
    const parts = rel.split('/');
    const last = parts.pop()!;
    const dyn = readDyn(join(root, 'api', ...parts));
    return dyn && last ? dyn : null;
  };
  const readDyn = (dir: string): string | null => {
    try {
      const name = readdirSync(dir).find((f: string) => /^\[.+\]\.ts$/.test(f));
      return name ? join(dir, name) : null;
    } catch {
      return null;
    }
  };
  return {
    name: 'live2d-studio-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next();
        const url = new URL(req.url, `http://${req.headers.host}`);
        const file = resolve(url.pathname);
        if (!file) return next();
        try {
          const mod = (await server.ssrLoadModule(file)) as Record<string, (r: Request) => Response | Promise<Response>>;
          const handler = mod[req.method ?? 'GET'];
          if (!handler) {
            res.statusCode = 405;
            return res.end();
          }
          const chunks: Buffer[] = [];
          for await (const c of req) chunks.push(c as Buffer);
          const body = chunks.length && req.method !== 'GET' && req.method !== 'HEAD' ? Buffer.concat(chunks) : undefined;
          const response = await handler(new Request(url, { body, headers: req.headers as Record<string, string>, method: req.method }));
          res.statusCode = response.status;
          response.headers.forEach((v, k) => k !== 'set-cookie' && res.setHeader(k, v));
          const cookies = response.headers.getSetCookie();
          if (cookies.length) res.setHeader('set-cookie', cookies);
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (e) {
          server.ssrFixStacktrace(e as Error);
          res.statusCode = 500;
          res.end(String((e as Error).message));
        }
      });
    },
  };
}
