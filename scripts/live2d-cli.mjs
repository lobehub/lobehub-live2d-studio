#!/usr/bin/env node
// live2d-cli: manage the built-in sample characters of a deployed Live2D Studio.
//
//   node scripts/live2d-cli.mjs samples list [--remote]
//   node scripts/live2d-cli.mjs samples hide <id>      (edits public/sample/index.json; hidden entries stay on disk)
//   node scripts/live2d-cli.mjs samples show <id>
//   node scripts/live2d-cli.mjs samples publish [<id>...] [--index]
//
// `publish` copies the packs (and/or the index) that the *deployed* site serves under /sample/ into the storage bucket
// behind /samples/ — so deploy first, then publish. Needs SAMPLES_PUBLISH_TOKEN; the site is LIVE2D_HOST
// (default https://live2d.lobehub.com).
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const indexPath = join(root, 'public/sample/index.json');
const host = (process.env.LIVE2D_HOST || 'https://live2d.lobehub.com').replace(/\/+$/, '');
const readIndex = () => JSON.parse(readFileSync(indexPath, 'utf8'));
const writeIndex = (d) => writeFileSync(indexPath, `${JSON.stringify(d, null, 2)}\n`);
const die = (m) => { console.error(m); process.exit(1); };

const [group, cmd, ...rest] = process.argv.slice(2);
if (group !== 'samples' || !cmd) die('usage: live2d-cli samples <list [--remote] | hide <id> | show <id> | publish [<id>...] [--index]>');

const flags = new Set(rest.filter((a) => a.startsWith('--')));
const ids = rest.filter((a) => !a.startsWith('--'));

const setHidden = (id, hidden) => {
  const d = readIndex();
  const s = d.samples.find((x) => x.id === id);
  if (!s) die(`no sample "${id}" in public/sample/index.json`);
  if (hidden) s.hidden = true; else delete s.hidden;
  writeIndex(d);
  console.log(`${id}: ${hidden ? 'hidden' : 'shown'} (publish --index to apply online)`);
};

const publish = async (query) => {
  const token = process.env.SAMPLES_PUBLISH_TOKEN;
  if (!token) die('set SAMPLES_PUBLISH_TOKEN');
  const res = await fetch(`${host}/api/samples-publish?${query}`, { headers: { authorization: `Bearer ${token}` }, method: 'POST' });
  const body = await res.text();
  if (!res.ok) die(`${query}: ${res.status} ${body}`);
  console.log(`${query}: ${body}`);
};

if (cmd === 'list') {
  const show = (label, d) => { console.log(label); for (const s of d.samples) console.log(`  ${s.hidden ? '·' : '✓'} ${s.id}  ${s.name}${s.hidden ? '  (hidden)' : ''}`); };
  show('local (public/sample/index.json)', readIndex());
  if (flags.has('--remote')) {
    const res = await fetch(`${host}/samples/index.json`, { cache: 'no-store' });
    if (!res.ok) die(`remote index: ${res.status}`);
    show(`remote (${host}/samples/index.json)`, await res.json());
  }
} else if (cmd === 'hide' || cmd === 'show') {
  if (!ids.length) die(`usage: samples ${cmd} <id>...`);
  for (const id of ids) setHidden(id, cmd === 'hide');
} else if (cmd === 'publish') {
  const targets = ids.length ? ids : flags.has('--index') ? [] : die('give sample ids and/or --index');
  for (const id of targets) await publish(`id=${encodeURIComponent(id)}`);
  if (flags.has('--index')) await publish('index=1');
} else die(`unknown command: ${cmd}`);
