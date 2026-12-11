import { resolveActorFromLobehub } from '../src/server/projects/actor.js';
import { getSql, withSchema } from '../src/server/projects/db.js';
import { getObjectStore } from '../src/server/projects/files.js';
import { handleWorkshopReport, createWorkshopStore } from '../src/server/workshop/handlers.js';

const attempt = (request: Request): Promise<Response> => handleWorkshopReport(request, { objects: getObjectStore(), resolveActor: (r: Request) => resolveActorFromLobehub(r), store: createWorkshopStore(getSql()) });

// A request body can be read only once, so a copy is kept for the retry after the tables have been created.
const run = (request: Request): Promise<Response> => {
  const again = request.clone();
  let first = true;
  return withSchema(() => attempt(first ? ((first = false), request) : again));
};

export function POST(request: Request): Promise<Response> {
  return run(request);
}
