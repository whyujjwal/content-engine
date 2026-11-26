// Content items: one planned/rendered piece = brand + template + props (+ format).
// Stored in data/content.json. Renders run in a detached worker (engine/cli.mjs
// render-job) that writes its progress back here, so a render survives the MCP
// server or the Claude session that started it.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { z } from 'zod';
import { DATA, ROOT, WORK, readJson, writeJson, shortId, today, merge } from './util.mjs';
import { TEMPLATES, FORMATS } from './templates.mjs';
import { getBrand } from './brands.mjs';

const FILE = path.join(DATA, 'content.json');

export const ContentInput = z.object({
  brand: z.string().describe('Brand id'),
  template: z.string().describe('Template id (list_templates)'),
  props: z.record(z.any()).describe("The template's props"),
  formats: z.array(z.enum(Object.keys(FORMATS))).default(['vertical']),
  fps: z.union([z.literal(30), z.literal(60)]).default(30).describe('60 for extra-smooth motion (renders take about twice as long)'),
  title: z.string().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Planned publish date'),
  notes: z.string().optional(),
});

const load = () => readJson(FILE, []);
const save = (items) => writeJson(FILE, items);

export function validateProps(brandId, templateId, props) {
  const t = TEMPLATES[templateId];
  if (!t) throw new Error(`unknown template "${templateId}". Templates: ${Object.keys(TEMPLATES).join(', ')}`);
  const brand = getBrand(brandId);
  const parsed = t.schema.safeParse(props);
  if (!parsed.success) throw new Error(`props for ${templateId}: ${parsed.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ')}`);
  if (parsed.data.itemId && !brand.items.some((i) => i.id === parsed.data.itemId)) {
    throw new Error(`brand ${brandId} has no item "${parsed.data.itemId}". Items: ${brand.items.map((i) => i.id).join(', ') || 'none'}`);
  }
  return parsed.data;
}

export function createContent(input) {
  const c = ContentInput.parse(input);
  const props = validateProps(c.brand, c.template, c.props);
  const now = new Date().toISOString();
  const item = {
    id: `${today()}-${c.brand}-${shortId()}`, brand: c.brand, template: c.template, props, formats: c.formats, fps: c.fps,
    title: c.title ?? (props.hook || props.title || props.label || props.quote || c.template).slice(0, 60),
    date: c.date, notes: c.notes, status: 'draft', outputs: {}, createdAt: now, updatedAt: now,
  };
  save([...load(), item]);
  return item;
}

export function listContent({ brand, status } = {}) {
  return load().filter((c) => (!brand || c.brand === brand) && (!status || c.status === status));
}

export function getContent(id) {
  const c = load().find((x) => x.id === id);
  if (!c) throw new Error(`no content "${id}"`);
  return c;
}

export function updateContent(id, patch) {
  const items = load();
  const i = items.findIndex((x) => x.id === id);
  if (i < 0) throw new Error(`no content "${id}"`);
  const cur = items[i];
  if (cur.status === 'rendering' && (patch.props || patch.template || patch.brand)) throw new Error('it is rendering; wait or duplicate it');
  const next = { ...cur, ...patch, props: patch.props ? merge(cur.props, patch.props) : cur.props, updatedAt: new Date().toISOString() };
  if (patch.props || patch.template || patch.brand) {
    next.props = validateProps(next.brand, next.template, next.props);
    if (cur.status === 'ready') next.status = 'draft';
  }
  items[i] = next;
  save(items);
  return next;
}

export function deleteContent(id) {
  const items = load();
  if (!items.some((x) => x.id === id)) throw new Error(`no content "${id}"`);
  save(items.filter((x) => x.id !== id));
  return { deleted: id };
}

/** Internal: the worker records progress without touching props. */
export function setStatus(id, fields) {
  const items = load();
  const i = items.findIndex((x) => x.id === id);
  if (i < 0) return;
  items[i] = { ...items[i], ...fields, updatedAt: new Date().toISOString() };
  save(items);
}

/** Start a render in a detached worker; returns at once. Poll with getContent/render_status. */
export function startRender(id, { formats } = {}) {
  const c = getContent(id);
  if (c.status === 'rendering') throw new Error('already rendering');
  const want = formats?.length ? formats : c.formats;
  fs.mkdirSync(path.join(WORK, 'logs'), { recursive: true });
  const log = path.join(WORK, 'logs', `${id}.log`);
  const out = fs.openSync(log, 'w');
  setStatus(id, { status: 'rendering', progress: 0, error: undefined, renderLog: log });
  const child = spawn(process.execPath, [path.join(ROOT, 'engine', 'cli.mjs'), 'render-job', id, '--formats', want.join(',')], {
    cwd: ROOT, detached: true, stdio: ['ignore', out, out],
  });
  child.unref();
  return { id, status: 'rendering', formats: want, log };
}
