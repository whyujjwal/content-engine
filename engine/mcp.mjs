#!/usr/bin/env node
// MCP server: the content engine as tools for any Claude session.
// Registered at user scope (claude mcp add --scope user content-engine -- node <this file>).
// stdout carries the MCP protocol, so anything a library logs goes to stderr instead.
for (const k of ['log', 'info', 'warn', 'debug']) console[k] = (...a) => console.error(...a);
import fs from 'node:fs';
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { ROOT } from './util.mjs';
import { listBrands, getBrand, brandNotes, brandAssets, createBrand, updateBrand, addBrandAsset, BrandSchema } from './brands.mjs';
import { addInspiration, listInspirations, getInspiration, InspirationInput, addPlaybook, listPlaybooks, getPlaybook, PlaybookInput, listMedia } from './library.mjs';
import { templateInfo, FORMATS } from './templates.mjs';
import { createContent, listContent, getContent, updateContent, deleteContent, startRender, ContentInput } from './content.mjs';
import { renderPreview } from './render.mjs';
import { voiceover, findSfx, makeSfx, makeMusic, searchOpenverse, downloadOpenverse, startLipsync, lipsyncStatus } from './media.mjs';
import { runDoctor, formatDoctor } from './doctor.mjs';

const server = new McpServer(
  { name: 'content-engine', version: '0.2.0' },
  {
    instructions: [
      'Brand-independent video content engine (Remotion templates + brand packs + a library of inspirations and playbooks + local audio tools).',
      'Call `guide` once per session before making content: it says which tool, template, playbook or audio source to use for what.',
      'Typical flow: get_brand → (list_playbooks / list_inspirations) → create_content → preview (look at the PNG) → update_content → render → render_status.',
    ].join(' '),
  },
);

const ok = (data) => ({ content: [{ type: 'text', text: typeof data === 'string' ? data : JSON.stringify(data, null, 2) }] });
const tool = (name, description, shape, fn) => server.tool(name, description, shape, async (args) => {
  try { return await fn(args); } catch (e) { return { isError: true, content: [{ type: 'text', text: `${name}: ${e.message}` }] }; }
});

// ---------- orientation ----------
tool('guide', 'READ FIRST. The routing guide: what to use where (templates vs bespoke HyperFrames/Remotion, which audio tool, Openverse, playbooks, inspirations), plus what is in the library right now.', {}, async () => {
  const guide = fs.readFileSync(path.join(ROOT, 'GUIDE.md'), 'utf8');
  const snapshot = {
    brands: listBrands(), templates: templateInfo().map((t) => `${t.id}: ${t.description}`),
    playbooks: listPlaybooks().map((p) => `${p.id}: ${p.when}`), inspirations: listInspirations().map((i) => `${i.id}: ${i.takeaway}`),
    formats: Object.fromEntries(Object.entries(FORMATS).map(([k, v]) => [k, `${v.width}x${v.height} ${v.label}`])),
  };
  return ok(`${guide}\n\n## Library right now\n\n\`\`\`json\n${JSON.stringify(snapshot, null, 2)}\n\`\`\``);
});

tool('doctor', 'Check the engine setup: node, ffmpeg, dependencies, renderer browser, media-studio audio tools, library, Openverse reachability. Each problem comes with its fix.', {},
  async () => ok(formatDoctor(await runDoctor())));

// ---------- brands ----------
tool('list_brands', 'List brand packs.', {}, async () => ok(listBrands()));
tool('get_brand', 'Full brand pack: colours, fonts, logo, voice (tone, do/dont, example lines), sound, items, plus notes.md and the asset list. Read before writing copy for a brand.', { id: z.string() },
  async ({ id }) => ok({ ...getBrand(id), notes: brandNotes(id), assets: brandAssets(id) }));
tool('create_brand', 'Create a brand pack. `files` maps a path inside the brand folder (e.g. "assets/logo.png", "assets/fonts/X.ttf") to a local file to copy in; reference those paths in logo/fonts/items. Fonts can instead be {google:"Family"}.',
  { brand: BrandSchema.partial({ id: true }).extend({ notes: z.string().optional() }), files: z.record(z.string()).optional() },
  async ({ brand, files }) => ok(createBrand(brand, files)));
tool('update_brand', 'Patch a brand pack (deep merge; arrays replace; null deletes a key). `files` copies local files in first, as in create_brand. `notes` replaces notes.md.',
  { id: z.string(), patch: z.record(z.any()), files: z.record(z.string()).optional() },
  async ({ id, patch, files }) => ok(updateBrand(id, patch, files)));
tool('add_brand_asset', 'Copy one local file (photo, logo, font, music bed, clip) into a brand\'s assets/<folder>/. Returns the brand-relative path to use in items or update_brand.',
  { id: z.string(), file: z.string(), folder: z.string().optional(), name: z.string().optional() },
  async ({ id, file, folder, name }) => ok({ path: addBrandAsset(id, file, { folder, name }) }));

// ---------- library: inspirations, playbooks, media ----------
tool('add_inspiration', 'Save a reference to learn from (a post, video, site, screenshot): what to take from it and what to avoid. Local files are copied in; URLs are stored as links.', InspirationInput.shape,
  async (input) => ok(addInspiration(input)));
tool('list_inspirations', 'List saved inspirations, optionally for one brand or tag.', { brand: z.string().optional(), tag: z.string().optional() }, async (a) => ok(listInspirations(a)));
tool('get_inspiration', 'One inspiration with its notes and file paths.', { id: z.string() }, async ({ id }) => ok(getInspiration(id)));
tool('add_playbook', 'Save know-how as a playbook (a reusable skill in Markdown: hook formulas, a series format, a brand\'s posting rules, a technique). `when` decides when future sessions pick it up.',
  { ...PlaybookInput.shape, overwrite: z.boolean().optional() }, async ({ overwrite, ...p }) => ok(addPlaybook(p, { overwrite })));
tool('list_playbooks', 'List playbooks with when to use each.', { brand: z.string().optional() }, async (a) => ok(listPlaybooks(a)));
tool('get_playbook', 'Read one playbook.', { id: z.string() }, async ({ id }) => ok(getPlaybook(id)));
tool('list_media', 'Stock media already downloaded into library/media (with licence and attribution).', { source: z.string().optional() }, async (a) => ok(listMedia(a)));

// ---------- templates and content ----------
tool('list_templates', 'Templates with their props, what each is best for, and an example.', {}, async () => ok(templateInfo()));
tool('create_content', 'Create a content item (brand + template + props + formats). Validates props. Then call preview to look at it.', ContentInput.shape,
  async (input) => ok(createContent(input)));
tool('list_content', 'List content items, optionally by brand or status (draft, rendering, ready, failed).', { brand: z.string().optional(), status: z.string().optional() }, async (a) => ok(listContent(a)));
tool('get_content', 'One content item with status and output paths.', { id: z.string() }, async ({ id }) => ok(getContent(id)));
tool('update_content', 'Patch a content item: props merge, other fields replace (title, formats, date, notes, template, brand).', { id: z.string(), patch: z.record(z.any()) },
  async ({ id, patch }) => ok(updateContent(id, patch)));
tool('delete_content', 'Delete a content item record (rendered files stay in output/).', { id: z.string() }, async ({ id }) => ok(deleteContent(id)));

tool('preview', 'Render one frame to PNG and return it as an image so you can check layout, type and colour before a full render. `at` in seconds (default about 30% in); the end card is the last ~3 s.',
  { id: z.string(), at: z.number().optional(), format: z.enum(Object.keys(FORMATS)).optional() },
  async ({ id, at, format }) => {
    const r = await renderPreview(getContent(id), { at, format });
    return { content: [{ type: 'image', data: fs.readFileSync(r.file).toString('base64'), mimeType: 'image/png' }, { type: 'text', text: JSON.stringify(r) }] };
  });
tool('render', 'Render the MP4(s) in the background (detached; survives this session). Returns at once; poll render_status. Output: output/<brand>/<id>/<format>.mp4 + credits.txt.',
  { id: z.string(), formats: z.array(z.enum(Object.keys(FORMATS))).optional() }, async ({ id, formats }) => ok(startRender(id, { formats })));
tool('render_status', 'Status, progress %, outputs or error of a render.', { id: z.string() }, async ({ id }) => {
  const c = getContent(id);
  return ok({ id, status: c.status, progress: c.progress, outputs: c.outputs, error: c.error, log: c.renderLog });
});

// ---------- audio and media sources ----------
tool('find_sfx', 'Search SFX Kit (320 designed CC0 sounds with sync points) by what happens on screen. Start a sound at moment - sync_at.', { query: z.string(), n: z.number().optional() },
  async ({ query, n }) => ok(await findSfx(query, n)));
tool('make_sfx', 'Render a sound effect from words with earshot (922 designs: UI, foley, ambience, game, film). Use when SFX Kit has nothing that fits.', { description: z.string(), out: z.string().optional() },
  async (a) => ok(await makeSfx(a.description, { out: a.out })));
tool('make_voiceover', 'Speak text with Kokoro (local). Voices like af_heart, am_michael, bf_emma, hf_alpha (Hindi). Returns the wav path.', { text: z.string(), voice: z.string().optional(), speed: z.number().optional(), out: z.string().optional() },
  async (a) => ok({ file: await voiceover(a.text, a) }));
tool('make_music', 'Generate an instrumental bed with ACE-Step (local). HEAVY: 45-66 GB memory, run alone, never during a render. Prefer an existing brand music bed.', { prompt: z.string(), seconds: z.number().min(10).max(120), seed: z.number().optional(), bpm: z.number().optional(), out: z.string().optional() },
  async (a) => ok(await makeMusic(a.prompt, { dur: a.seconds, seed: a.seed, bpm: a.bpm, out: a.out })));
tool('search_openverse', 'Search Openverse for openly licensed images or audio (defaults to licences allowing commercial use and modification). Returns thumbnails, licences and attribution.',
  { query: z.string(), type: z.enum(['images', 'audio']).optional(), commercial: z.boolean().optional(), aspect: z.enum(['tall', 'wide', 'square']).optional(), pageSize: z.number().max(40).optional() },
  async ({ query, ...o }) => ok(await searchOpenverse(query, o)));
tool('download_openverse', 'Download one Openverse result into library/media/openverse with a licence sidecar; renders that use it list the attribution in credits.txt.',
  { id: z.string(), type: z.enum(['images', 'audio']).optional() }, async ({ id, type }) => ok(await downloadOpenverse(id, { type })));

tool('lipsync', 'Re-voice an existing talking-head clip with new speech (MuseTalk 1.5, local, free). Inputs: a base clip of ONE consenting person or an AI avatar you have rights to (e.g. a paid HeyGen custom-avatar export; never a real person without consent) and an audio file (make_voiceover). Runs in the background for minutes; poll lipsync_status. If the audio is longer than the clip, the clip ping-pongs.',
  { video: z.string(), audio: z.string(), out: z.string().optional(), fp16: z.boolean().optional() },
  async (a) => ok(startLipsync(a)));
tool('lipsync_status', 'Status of a lipsync job by its output path.', { out: z.string() }, async ({ out }) => ok(lipsyncStatus(out)));

await server.connect(new StdioServerTransport());
