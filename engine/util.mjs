import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Settings from the environment, falling back to <repo>/.env.local (git-ignored). */
export function setting(name) {
  if (process.env[name]) return process.env[name];
  const file = path.join(ROOT, '.env.local');
  if (!fs.existsSync(file)) return undefined;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && m[1] === name) return m[2].replace(/^["']|["']$/g, '');
  }
  return undefined;
}
const expandHome = (p) => p.replace(/^~(?=$|\/)/, os.homedir());

// The library (brands, inspirations, playbooks, media). Defaults to the starter library in
// this repo; point CONTENT_ENGINE_LIBRARY at your own folder (e.g. a private git repo) to
// keep real brands out of the engine's repository.
export const LIBRARY = path.resolve(expandHome(setting('CONTENT_ENGINE_LIBRARY') ?? path.join(ROOT, 'library')));
export const BRANDS = path.join(LIBRARY, 'brands');
export const INSPIRATIONS = path.join(LIBRARY, 'inspirations');
export const PLAYBOOKS = path.join(LIBRARY, 'playbooks');
export const MEDIA = path.join(LIBRARY, 'media');
export const DATA = path.join(ROOT, 'data');
export const OUTPUT = path.join(ROOT, 'output');
export const WORK = path.join(ROOT, '.work');

// The shared media toolkit (voice, music, sfx). Override with MEDIA_STUDIO_ROOT.
export const MEDIA_STUDIO = path.resolve(expandHome(setting('MEDIA_STUDIO_ROOT') ?? path.join(os.homedir(), 'Developer', 'media-studio')));
export const MS = path.join(MEDIA_STUDIO, 'bin', 'ms');
export const SFX_KIT = path.join(MEDIA_STUDIO, 'models', 'sfx-kit');

export function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) {
    if (e.code === 'ENOENT' && fallback !== undefined) return fallback;
    throw e;
  }
}

/** Write JSON atomically (temp file + rename) so a crash never leaves half a file. */
export function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n');
  fs.renameSync(tmp, file);
}

export function slugify(s) {
  return String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'item';
}

export const shortId = () => crypto.randomBytes(4).toString('hex');

/** Local calendar date, YYYY-MM-DD. */
export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Deep merge for patches: objects merge, arrays and scalars replace, null deletes. */
export function merge(base, patch) {
  if (patch === null) return undefined;
  if (typeof patch !== 'object' || Array.isArray(patch) || typeof base !== 'object' || base === null || Array.isArray(base)) return patch;
  const out = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    const m = merge(base[k], v);
    if (m === undefined) delete out[k]; else out[k] = m;
  }
  return out;
}

/** Resolve a path given by a caller and refuse anything that escapes `dir`. */
export function inside(dir, rel) {
  const p = path.resolve(dir, rel);
  if (p !== dir && !p.startsWith(dir + path.sep)) throw new Error(`path escapes ${path.relative(ROOT, dir)}: ${rel}`);
  return p;
}

/** Copy a local file into `destDir`, returning its new file name. */
export function copyInto(src, destDir, name) {
  const abs = path.resolve(src.replace(/^~(?=\/)/, os.homedir()));
  if (!fs.statSync(abs).isFile()) throw new Error(`not a file: ${src}`);
  fs.mkdirSync(destDir, { recursive: true });
  const base = name ? `${slugify(path.parse(name).name)}${path.extname(name) || path.extname(abs)}` : `${slugify(path.parse(abs).name)}${path.extname(abs).toLowerCase()}`;
  fs.copyFileSync(abs, path.join(destDir, base));
  return base;
}

/** Minimal front matter: `key: value` lines between --- fences; lists as [a, b]. */
export function parseFrontMatter(text) {
  const m = /^---\n([\s\S]*?)\n---\n?/.exec(text);
  if (!m) return { meta: {}, body: text };
  const meta = {};
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':');
    if (i < 0) continue;
    const k = line.slice(0, i).trim();
    let v = line.slice(i + 1).trim();
    if (/^\[.*\]$/.test(v)) v = v.slice(1, -1).split(',').map((x) => x.trim()).filter(Boolean);
    meta[k] = v;
  }
  return { meta, body: text.slice(m[0].length) };
}

export function frontMatter(meta) {
  const lines = Object.entries(meta).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length))
    .map(([k, v]) => `${k}: ${Array.isArray(v) ? `[${v.join(', ')}]` : String(v).replace(/\n/g, ' ')}`);
  return `---\n${lines.join('\n')}\n---\n`;
}
