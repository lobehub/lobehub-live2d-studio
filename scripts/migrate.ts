// Creates the tables the projects API needs (safe to run again). Needs LIVE2D_DATABASE_URL (or DATABASE_URL) in the environment.
import { migrate } from '../src/server/projects/db.ts';

await migrate();
console.log('live2d tables are ready');
