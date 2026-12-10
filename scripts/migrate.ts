// Creates the tables the projects API needs (safe to run again). Needs LIVE2D_DATABASE_URL (or DATABASE_URL) in the environment.
import { getSql, SCHEMA } from '../src/server/projects/db.ts';

const sql = getSql();
for (const statement of SCHEMA.split(';').map((s) => s.trim()).filter(Boolean)) await sql.query(statement);
console.log('live2d_projects is ready');
