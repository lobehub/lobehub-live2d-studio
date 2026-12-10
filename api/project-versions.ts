import { resolveActorFromLobehub } from '../src/server/projects/actor.js';
import { getSql } from '../src/server/projects/db.js';
import { getObjectStore } from '../src/server/projects/files.js';
import { handleProjectVersions } from '../src/server/projects/handlers.js';
import { createProjectStore } from '../src/server/projects/store.js';

const run = (request: Request): Promise<Response> => handleProjectVersions(request, { objects: getObjectStore(), resolveActor: (r: Request) => resolveActorFromLobehub(r), store: createProjectStore(getSql()) });

export function GET(request: Request): Promise<Response> {
  return run(request);
}

export function POST(request: Request): Promise<Response> {
  return run(request);
}

export function DELETE(request: Request): Promise<Response> {
  return run(request);
}
