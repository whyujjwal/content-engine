// Brand packs: library/brands/<id>/brand.json + assets/ + notes.md.
// A brand is data only: colours, fonts, logo, voice, sound and items. Templates never
// name a brand; they read whatever pack the content points at.
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { BRANDS, readJson, writeJson, slugify, merge, copyInto, inside } from './util.mjs';

export { slugify };

const color = z.string().regex(/^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/, 'hex colour like #1A2B3C');
const fontSpec = z.union([
  z.object({ google: z.string().describe('Google Fonts family, e.g. "Sora"'), weights: z.array(z.string()).optional() }),
  z.object({ family: z.string(), files: z.array(z.object({ src: z.string(), weight: z.number().optional(), style: z.string().optional() })).min(1) }),
]);

export const BrandSchema = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/),
  name: z.string().min(1),
  tagline: z.string().optional(),
  description: z.string().optional().describe('What the brand is and who it serves, in a few lines.'),
  website: z.string().optional(),
  colors: z.object({
    background: color, surface: color, text: color, muted: color.optional(),
    primary: color, onPrimary: color, accent: color,
  }),
  gradient: z.string().optional().describe('Optional CSS gradient used for highlights, e.g. "linear-gradient(135deg,#7C6AFF,#2DD4BF)"'),
  style: z.object({
    mode: z.enum(['light', 'dark']).default('light'),
    radius: z.number().min(0).max(80).default(24),
    texture: z.enum(['none', 'grain', 'grid', 'dots']).default('none'),
    energy: z.enum(['calm', 'balanced', 'punchy']).default('balanced').describe('Motion speed and sound intensity.'),
  }).default({}),
  fonts: z.object({ display: fontSpec, body: fontSpec }),
  logo: z.string().optional().describe('Path inside the brand folder, e.g. assets/logo.png. Without it the name is set as a wordmark.'),
  cta: z.object({ default: z.string(), url: z.string().optional(), badges: z.array(z.string()).optional() }).optional(),
  voice: z.object({
    tone: z.string().optional(), audience: z.string().optional(),
    do: z.array(z.string()).optional(), dont: z.array(z.string()).optional(), examples: z.array(z.string()).optional(),
  }).optional(),
  sound: z.object({
    sfx: z.enum(['full', 'subtle', 'off']).default('subtle'),
    sting: z.string().optional().describe('SFX Kit sting id for the end card, e.g. sting-playful-short'),
    music: z.string().optional().describe('Path inside the brand folder to a music bed'),
    musicVolume: z.number().min(0).max(1).default(0.35),
    voice: z.string().optional().describe('Kokoro voice for voiceovers, e.g. am_michael, af_heart, hf_alpha'),
    voiceClone: z.object({
      ref: z.string().optional().describe('Path inside the brand folder to 5-20 s of clean speech by a voice whose owner agreed to cloning'),
      refText: z.string().optional().describe('What the reference recording says (improves the match)'),
      design: z.string().optional().describe('Or: describe a voice to design, e.g. "a warm, calm baritone in his 30s"'),
      seed: z.number().int().optional(),
      consent: z.string().optional().describe('Who agreed and how (required with ref), e.g. "founder, written OK 2026-11-26"'),
    }).optional().describe('Brand voice for voiceovers via VoxCPM2 (ms clone) instead of a Kokoro voice. Slower (about real time).'),
    mood: z.enum(['playful', 'premium', 'tech', 'calm', 'energetic', 'cinematic', 'organic']).optional()
      .describe('Sound character the designer favours (else inferred from energy and light/dark).'),
  }).default({}),
  items: z.array(z.object({
    id: z.string(), name: z.string(), description: z.string().optional(),
    image: z.string().optional().describe('Path inside the brand folder'), tag: z.string().optional(),
  })).default([]),
});

function brandDir(id) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(String(id))) throw new Error(`bad brand id: ${id} (lowercase letters, digits, hyphens)`);
  return path.join(BRANDS, id);
}

export function listBrands() {
  if (!fs.existsSync(BRANDS)) return [];
  return fs.readdirSync(BRANDS).filter((d) => fs.existsSync(path.join(BRANDS, d, 'brand.json'))).map((d) => {
    const b = readJson(path.join(BRANDS, d, 'brand.json'));
    return { id: b.id, name: b.name, tagline: b.tagline, items: (b.items ?? []).length, mode: b.style?.mode };
  });
}

/** The brand as stored (asset paths relative to the brand folder). */
export function getBrand(id) {
  const file = path.join(brandDir(id), 'brand.json');
  if (!fs.existsSync(file)) throw new Error(`no brand "${id}". Brands: ${listBrands().map((b) => b.id).join(', ') || 'none yet'}`);
  return BrandSchema.parse(readJson(file));
}

export function brandNotes(id) {
  const f = path.join(brandDir(id), 'notes.md');
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
}

export function brandAssets(id) {
  const dir = path.join(brandDir(id), 'assets');
  if (!fs.existsSync(dir)) return [];
  const out = [];
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p); else if (!e.name.startsWith('.')) out.push(path.relative(brandDir(id), p));
  });
  walk(dir);
  return out;
}

/** Brand with every asset path made library-relative (brands/<id>/...), ready for rendering. */
export function resolvedBrand(id) {
  const b = getBrand(id);
  const lib = (p) => (p && !/^https?:/.test(p) ? `brands/${id}/${p}` : p);
  const font = (f) => ('files' in f ? { ...f, files: f.files.map((x) => ({ ...x, src: lib(x.src) })) } : f);
  return {
    ...b,
    logo: lib(b.logo),
    fonts: { display: font(b.fonts.display), body: font(b.fonts.body) },
    sound: { ...b.sound, music: lib(b.sound.music), ...(b.sound.voiceClone ? { voiceClone: { ...b.sound.voiceClone, ref: lib(b.sound.voiceClone.ref) } } : {}) },
    items: b.items.map((i) => ({ ...i, image: lib(i.image) })),
  };
}

/**
 * Create a brand. `files` maps a path inside the brand folder (e.g. "assets/logo.png")
 * to a local file to copy there, so callers can hand over a logo, fonts or photos.
 */
export function createBrand(input, files = {}) {
  const id = input.id ?? slugify(input.name);
  const dir = path.join(BRANDS, id);
  if (fs.existsSync(path.join(dir, 'brand.json'))) throw new Error(`brand "${id}" already exists; use update_brand`);
  const brand = BrandSchema.parse({ ...input, id });
  copyFiles(dir, files);
  checkAssetsExist(id, brand);
  writeJson(path.join(dir, 'brand.json'), brand);
  if (input.notes) fs.writeFileSync(path.join(dir, 'notes.md'), input.notes);
  return brand;
}

export function updateBrand(id, patch, files = {}) {
  const current = getBrand(id);
  const { notes, ...rest } = patch;
  const next = BrandSchema.parse(merge(current, { ...rest, id }));
  copyFiles(brandDir(id), files);
  checkAssetsExist(id, next);
  writeJson(path.join(brandDir(id), 'brand.json'), next);
  if (notes !== undefined) fs.writeFileSync(path.join(brandDir(id), 'notes.md'), notes);
  return next;
}

/** Copy one local file into the brand's assets; returns the brand-relative path. */
export function addBrandAsset(id, src, { folder = '', name } = {}) {
  getBrand(id);
  const dest = inside(path.join(brandDir(id), 'assets'), folder || '.');
  const file = copyInto(src, dest, name);
  return path.relative(brandDir(id), path.join(dest, file));
}

function copyFiles(dir, files) {
  for (const [rel, src] of Object.entries(files ?? {})) {
    const dest = inside(dir, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(path.resolve(src), dest);
  }
}

function checkAssetsExist(id, b) {
  if (b.sound?.voiceClone?.ref && !b.sound.voiceClone.consent) throw new Error(`brand "${id}": sound.voiceClone.ref needs sound.voiceClone.consent (who agreed to their voice being cloned, and how)`);
  const paths = [b.logo, b.sound?.music, b.sound?.voiceClone?.ref, ...b.items.map((i) => i.image),
    ...['display', 'body'].flatMap((k) => ('files' in b.fonts[k] ? b.fonts[k].files.map((f) => f.src) : []))];
  const missing = paths.filter((p) => p && !/^https?:/.test(p) && !fs.existsSync(path.join(BRANDS, id, p)));
  if (missing.length) throw new Error(`brand "${id}" points at files that do not exist: ${missing.join(', ')}`);
}
