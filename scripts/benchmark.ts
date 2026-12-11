/**
 * Gap benchmark: reads the pro-model numbers from docs/pro-model-gap.md (section 1 table), measures the same
 * numbers on the bundled sample (public/sample/moon-pianist-ultra) with the same pipeline the web app uses, and writes a score table.
 *
 *   pnpm benchmark [--label "before: baseline"]
 *
 * Writes docs/benchmark/latest.md, latest.json and appends one line to docs/benchmark/history.jsonl.
 * Re-run it after every change that touches splitting, rigging, physics, expressions or motions.
 */
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { EXPRESSIONS, MOTION_DURATION } from '../src/core/controller.ts';
import { buildRig } from '../src/core/rig.ts';
import { assembleLayered } from '../src/core/zip.ts';
import { layoutFromParts } from '../src/core/zip.ts';

const SAMPLE = 'public/sample/moon-pianist-ultra/';
const OUT = 'docs/benchmark';
const labelArg = process.argv.indexOf('--label');
const label = labelArg > 0 ? process.argv[labelArg + 1] : 'run';

interface Row {
  key: string;
  zh: string;
  /** reference column name -> number */
  ref: Record<string, number>;
  /** the sample's number as written in the doc (for drift detection) */
  docOurs: number;
}
const KEYS: { key: string; zh: string; match: RegExp }[] = [
  { key: 'artMesh', zh: '美术网格', match: /^美术网格/ },
  { key: 'deformers', zh: '变形器', match: /^变形器/ },
  { key: 'params', zh: '参数', match: /^参数/ },
  { key: 'physics', zh: '物理链', match: /^物理链/ },
  { key: 'expressions', zh: '表情', match: /^表情/ },
  { key: 'motions', zh: '动作', match: /^动作/ },
];

function firstInt(cell: string): number {
  const m = /\d[\d,]*/.exec(cell.replace(/\*/g, ''));
  return m ? Number(m[0].replace(/,/g, '')) : NaN;
}

function parseDoc(md: string): { cols: string[]; rows: Row[] } {
  const lines = md.split('\n');
  const head = lines.findIndex((l) => /^\|\s*项目/.test(l));
  if (head < 0) throw new Error('table not found in docs/pro-model-gap.md');
  const split = (l: string) => l.split('|').slice(1, -1).map((c) => c.trim());
  const header = split(lines[head]);
  const cols = header.slice(1, -1).map((c) => c.replace(/（.*$/, '').trim());
  const rows: Row[] = [];
  for (let i = head + 2; i < lines.length && lines[i].startsWith('|'); i++) {
    const cells = split(lines[i]);
    const k = KEYS.find((x) => x.match.test(cells[0]));
    if (!k) continue;
    const ref: Record<string, number> = {};
    cols.forEach((c, j) => (ref[c] = firstInt(cells[1 + j])));
    rows.push({ key: k.key, zh: k.zh, ref, docOurs: firstInt(cells[cells.length - 1]) });
  }
  if (rows.length !== KEYS.length) throw new Error(`expected ${KEYS.length} rows, parsed ${rows.length}`);
  return { cols, rows };
}

async function measure() {
  const manifest = JSON.parse(readFileSync(SAMPLE + 'manifest.json', 'utf8'));
  const entries = (manifest.parts as { file: string }[]).map((m) => {
    const png = PNG.sync.read(readFileSync(SAMPLE + m.file));
    return { name: m.file, image: { width: png.width, height: png.height, data: new Uint8ClampedArray(png.data) } };
  });
  const res = assembleLayered(entries, manifest);
  const layout = res.layout ?? layoutFromParts(res.parts, res.canvas);
  const rig = buildRig(res.parts, layout, res.canvas);
  const verts = rig.parts.reduce((s, p) => s + p.mesh.vertices.length / 2, 0);
  const tris = rig.parts.reduce((s, p) => s + p.mesh.triangles.length / 3, 0);
  const deformerTypes = new Set(rig.deformers.map((d) => d.type)).size;
  return {
    artMesh: rig.parts.length,
    deformers: rig.deformers.length,
    params: rig.parameters.length,
    physics: rig.physics.length,
    expressions: Object.keys(EXPRESSIONS).length,
    motions: Object.keys(MOTION_DURATION).length,
    extra: { meshVertices: verts, meshTriangles: tris, deformerTypes, textures: entries.length, warnings: res.warnings.length, canvas: res.canvas },
  };
}

const md = readFileSync('docs/pro-model-gap.md', 'utf8');
const { cols, rows } = parseDoc(md);
const m = await measure();
const refCols = cols.filter((c) => c !== '我们的 sample' && c !== '');
const HD = refCols[0];
const MID = refCols.find((c) => /Hiyori/.test(c)) ?? refCols[refCols.length - 1];
const pct = (a: number, b: number) => Math.min(100, Math.round((a / b) * 100));

const table = rows.map((r) => {
  const ours = m[r.key as keyof typeof m] as number;
  return { key: r.key, zh: r.zh, ours, docOurs: r.docOurs, ref: r.ref, vsHD: pct(ours, r.ref[HD]), vsMid: pct(ours, r.ref[MID]) };
});
const avg = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) / xs.length);
const total = { vsHD: avg(table.map((t) => t.vsHD)), vsMid: avg(table.map((t) => t.vsMid)) };

let commit = 'unknown';
try { commit = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim(); } catch { /* not a git checkout */ }
const date = new Date().toISOString();

const lines: string[] = [];
lines.push(`# 对标评分表（自动生成）`, '');
lines.push(`- 标签：${label}`, `- 提交：${commit}`, `- 时间：${date}`, `- 生成：\`pnpm benchmark\`（读 \`docs/pro-model-gap.md\` 第 1 节表格 + \`${SAMPLE}\` 实测）`, '');
lines.push(`评分 = min(100, 我们 ÷ 参照 × 100)。总分取六项平均。`, '');
lines.push(`| 项目 | 实测（sample） | 文档里写的 | ${refCols.join(' | ')} | 差距（${HD}） | 对 ${HD} 得分 | 对 ${MID} 得分 |`);
lines.push(`| --- | ---: | ---: | ${refCols.map(() => '---:').join(' | ')} | ---: | ---: | ---: |`);
for (const t of table) lines.push(`| ${t.zh} | **${t.ours}** | ${t.docOurs}${t.docOurs !== t.ours ? ' ⚠' : ''} | ${refCols.map((c) => t.ref[c]).join(' | ')} | ${t.ref[HD] - t.ours} | ${t.vsHD} | ${t.vsMid} |`);
lines.push(`| **总分** | | | ${refCols.map(() => '').join(' | ')} | | **${total.vsHD}** | **${total.vsMid}** |`, '');
lines.push(`补充实测：网格顶点 ${m.extra.meshVertices}、三角形 ${m.extra.meshTriangles}、变形器类型 ${m.extra.deformerTypes} 种、贴图 ${m.extra.textures} 张、装配警告 ${m.extra.warnings} 条、画布 ${m.extra.canvas.width}×${m.extra.canvas.height}。`);
lines.push('', '说明：「变形器」实测是 `rig.deformers` 的条数（每个零件各自一条链上的节点），文档里写的「约 10 条链」是人工估计，二者口径不同，⚠ 表示实测与文档数字不一致。关键形顶点数据、贴图图集等无法自动量化的项目不计分。');
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'latest.md'), lines.join('\n') + '\n');
const record = { label, commit, date, scores: total, measured: Object.fromEntries(table.map((t) => [t.key, t.ours])), extra: m.extra };
writeFileSync(join(OUT, 'latest.json'), JSON.stringify({ ...record, table }, null, 2) + '\n');
appendFileSync(join(OUT, 'history.jsonl'), JSON.stringify(record) + '\n');
console.log(lines.join('\n'));
