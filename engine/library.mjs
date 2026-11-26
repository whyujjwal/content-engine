// The open parts of the library besides brands:
//   inspirations/<id>/inspiration.json (+ files, notes.md): references to learn from
//   playbooks/<id>.md: know-how ("skills") with front matter saying when to use it
//   media/<source>/<file> + <file>.json: stock media with licence and attribution
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { INSPIRATIONS, PLAYBOOKS, MEDIA, LIBRARY, readJson, writeJson, slugify, copyInto, parseFrontMatter, frontMatter, today, inside } from './util.mjs';

// ---------- inspirations ----------

export const InspirationInput = z.object({
  title: z.string().min(1),
  url: z.string().url().optional().describe('Where it lives (a post, video, site). Stored as a link, not downloaded.'),
  files: z.array(z.string()).optional().describe('Local files to copy in (screenshots, clips, PDFs).'),
  takeaway: z.string().min(1).describe('What to take from it: the pacing, a layout, a hook pattern, a colour move.'),
  avoid: z.string().optional().describe('What not to copy from it.'),
  tags: z.array(z.string()).default([]),
  brands: z.array(z.string()).default([]).describe('Brand ids it applies to; empty = any brand.'),
  notes: z.string().optional(),
});

export function addInspiration(input) {
  const i = InspirationInput.parse(input);
  let id = slugify(i.title);
  while (fs.existsSync(path.join(INSPIRATIONS, id))) id = `${slugify(i.title)}-${Math.random().toString(36).slice(2, 6)}`;
  const dir = path.join(INSPIRATIONS, id);
  fs.mkdirSync(dir, { recursive: true });
  const files = (i.files ?? []).map((f) => copyInto(f, dir));
  const record = { id, title: i.title, url: i.url, files, takeaway: i.takeaway, avoid: i.avoid, tags: i.tags, brands: i.brands, added: today() };
  writeJson(path.join(dir, 'inspiration.json'), record);
  if (i.notes) fs.writeFileSync(path.join(dir, 'notes.md'), i.notes);
  return record;
}

export function listInspirations({ brand, tag } = {}) {
  if (!fs.existsSync(INSPIRATIONS)) return [];
  return fs.readdirSync(INSPIRATIONS)
    .filter((d) => fs.existsSync(path.join(INSPIRATIONS, d, 'inspiration.json')))
    .map((d) => readJson(path.join(INSPIRATIONS, d, 'inspiration.json')))
    .filter((r) => !brand || !r.brands?.length || r.brands.includes(brand))
    .filter((r) => !tag || r.tags?.includes(tag));
}

export function getInspiration(id) {
  const dir = inside(INSPIRATIONS, id);
  const rec = readJson(path.join(dir, 'inspiration.json'));
  const notes = fs.existsSync(path.join(dir, 'notes.md')) ? fs.readFileSync(path.join(dir, 'notes.md'), 'utf8') : '';
  return { ...rec, notes, fileUrls: rec.files.map((f) => `inspirations/${id}/${f}`), dir };
}

// ---------- playbooks ----------

export const PlaybookInput = z.object({
  name: z.string().min(1),
  description: z.string().min(1).describe('One line: what this playbook teaches.'),
  when: z.string().min(1).describe('When to reach for it, so a future session can decide from the list alone.'),
  tags: z.array(z.string()).default([]),
  brands: z.array(z.string()).default([]),
  body: z.string().min(1).describe('The know-how itself, in Markdown.'),
});

export function addPlaybook(input, { overwrite = false } = {}) {
  const p = PlaybookInput.parse(input);
  const id = slugify(p.name);
  const file = path.join(PLAYBOOKS, `${id}.md`);
  if (fs.existsSync(file) && !overwrite) throw new Error(`playbook "${id}" exists; pass overwrite to replace it`);
  fs.mkdirSync(PLAYBOOKS, { recursive: true });
  fs.writeFileSync(file, frontMatter({ name: p.name, description: p.description, when: p.when, tags: p.tags, brands: p.brands, updated: today() }) + '\n' + p.body.trim() + '\n');
  return { id, file };
}

export function listPlaybooks({ brand } = {}) {
  if (!fs.existsSync(PLAYBOOKS)) return [];
  return fs.readdirSync(PLAYBOOKS).filter((f) => f.endsWith('.md')).map((f) => {
    const { meta } = parseFrontMatter(fs.readFileSync(path.join(PLAYBOOKS, f), 'utf8'));
    return { id: f.replace(/\.md$/, ''), name: meta.name, description: meta.description, when: meta.when, tags: meta.tags ?? [], brands: meta.brands ?? [] };
  }).filter((p) => !brand || !p.brands.length || p.brands.includes(brand));
}

export function getPlaybook(id) {
  return fs.readFileSync(inside(PLAYBOOKS, `${slugify(id)}.md`), 'utf8');
}

// ---------- media (stock with attribution) ----------

export function listMedia({ source } = {}) {
  if (!fs.existsSync(MEDIA)) return [];
  const out = [];
  for (const src of fs.readdirSync(MEDIA)) {
    if (source && src !== source) continue;
    const dir = path.join(MEDIA, src);
    if (!fs.statSync(dir).isDirectory()) continue;
    for (const f of fs.readdirSync(dir)) {
      if (f.endsWith('.json')) continue;
      const meta = readJson(path.join(dir, `${f}.json`), {});
      out.push({ path: `media/${src}/${f}`, title: meta.title, license: meta.license, attribution: meta.attribution });
    }
  }
  return out;
}

/** Attribution lines for any library paths a piece uses (sidecar <file>.json). */
export function attributionsFor(libraryPaths) {
  const lines = new Set();
  for (const p of libraryPaths) {
    if (!p || /^https?:/.test(p)) continue;
    const meta = readJson(path.join(LIBRARY, `${p}.json`), null);
    if (meta?.attribution) lines.add(meta.attribution);
  }
  return [...lines];
}
