import { resolveActorFromLobehub } from '../src/server/projects/actor.js';
import { getSql, withSchema } from '../src/server/projects/db.js';
import { getObjectStore } from '../src/server/projects/files.js';
import { handleProjectVersions } from '../src/server/projects/handlers.js';
import { createProjectStore } from '../src/server/projects/store.js';

const attempt = (request: Request): Promise<Response> => handleProjectVersions(request, { objects: getObjectStore(), resolveActor: (r: Request) => resolveActorFromLobehub(r), store: createProjectStore(getSql()) });

// A request body can be read only once, so a copy is kept for the retry after the tables have been created.
const run = (request: Request): Promise<Response> => {
  const again = request.clone();
  let first = true;
  return withSchema(() => attempt(first ? ((first = false), request) : again));
};

export function GET(request: Request): Promise<Response> {
  return run(request);
}

export function POST(request: Request): Promise<Response> {
  return run(request);
}

export function DELETE(request: Request): Promise<Response> {
  return run(request);
}
