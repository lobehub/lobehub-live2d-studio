import { resolveActorFromLobehub } from '../src/server/projects/actor.js';
import { getSql } from '../src/server/projects/db.js';
import { blobFileStore } from '../src/server/projects/files.js';
import { handleProjects } from '../src/server/projects/handlers.js';
import { createProjectStore } from '../src/server/projects/store.js';

const deps = () => ({ files: blobFileStore, resolveActor: (r: Request) => resolveActorFromLobehub(r), store: createProjectStore(getSql()) });

export const GET = (request: Request): Promise<Response> => handleProjects(request, deps());
export const POST = GET;
export const DELETE = GET;
