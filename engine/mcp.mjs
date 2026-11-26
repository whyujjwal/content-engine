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
import { voiceover, cloneVoiceover, findSfx, findSound, makeSfx, makeMusic, searchOpenverse, downloadOpenverse, startLipsync, lipsyncStatus } from './media.mjs';
import { runDoctor, formatDoctor } from './doctor.mjs';
import { reviewRender, reviewVideo } from './review.mjs';
import { startSoundDesign, soundDesignStatus, soundDesignInfo } from './auto-sound.mjs';

const server = new McpServer(
  { name: 'content-engine', version: '0.3.0' },
  {
    instructions: [
      'Brand-independent video content engine (Remotion templates + brand packs + a library of inspirations and playbooks + local audio tools).',
      'Call `guide` once per session before making content: it says which tool, template, playbook or audio source to use for what.',
      'Typical flow: get_brand → (list_playbooks / list_inspirations) → create_content → preview (look at the PNG) → update_content → render → render_status → review (always, before calling it done).',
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
tool('create_content', 'Create a content item (brand + template + props + formats). Validates props. Then call preview to look at it. Optional: fps 60 for extra-smooth motion; with a `voiceover` prop, word-timed captions are burned in (props.captions false turns them off; props.captionText sets the caption wording when it differs from what is spoken, e.g. a brand name spelled out for the voice). Sound effects are placed automatically by the sound designer from the template\'s moments and the brand\'s mood.', ContentInput.shape,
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
const reviewResult = (r) => ({ content: [{ type: 'image', data: fs.readFileSync(r.image).toString('base64'), mimeType: 'image/png' }, { type: 'text', text: r.text }] });
tool('review', 'ALWAYS run before calling a video done. Returns one image (6 frames over the waveform, every placed sound marked) plus checks: loudness (-14 LUFS), true peak, voiceover cut off or held, sounds masked or buried, dead air; and the sound sheet explaining every sound. Give `id` for a rendered content item, or `file` for any video (e.g. a sound_design_video output). Look at the frames for safe zones and captions.',
  { id: z.string().optional(), format: z.enum(Object.keys(FORMATS)).optional(), file: z.string().optional() },
  async ({ id, format, file }) => {
    if (!id && !file) throw new Error('give id or file');
    return reviewResult(file ? reviewVideo(file, { ...(soundDesignInfo(file) ?? {}) }) : reviewRender(id, { format }));
  });

// ---------- audio and media sources ----------
tool('find_sfx', 'Search SFX Kit (320 designed CC0 sounds with sync points) by what happens on screen. Start a sound at moment - sync_at.', { query: z.string(), n: z.number().optional() },
  async ({ query, n }) => ok(await findSfx(query, n)));
tool('find_sound', 'Search every sound the toolkit has (1249: SFX Kit + earshot + sfx-synth, measured and classified) by what happens on screen. Moments: text-in, element-out, slide, transition, impact, title-slam, logo-sting, build-up, count-up, number-land, list-step, highlight, click, ... Start a sound at (moment - sync_at). Templates do this for you; use it for bespoke edits.',
  { query: z.string(), moment: z.string().optional(), intensity: z.enum(['soft', 'medium', 'hard']).optional(), mood: z.string().optional(), dur: z.number().optional().describe('Length of the on-screen move in seconds'), n: z.number().optional() },
  async ({ query, ...o }) => ok(await findSound(query, o)));
tool('sound_design_video', 'Sound-design ANY video (a HeyGen or lip-synced clip, a screen recording, an edit): detects scene cuts and speech, places sounds on the cuts plus any moments you give (look at frames first to find them), ducks under speech, keeps the original audio, copies the video. Runs detached; poll sound_design_status, then review with file=<out>.',
  {
    video: z.string(), brand: z.string().optional().describe('Brand id for mood, energy and sting'),
    moments: z.array(z.object({ at: z.number(), moment: z.string(), dur: z.number().optional(), weight: z.number().min(1).max(3).optional(), note: z.string().optional() })).optional(),
    cuts: z.boolean().optional().describe('Detect scene cuts (default true)'), endSting: z.boolean().optional().describe('Logo sting on the last second'),
    sfx: z.enum(['off', 'subtle', 'full']).optional().describe('Override the brand density'),
    master: z.boolean().optional().describe('Master to -14 LUFS (default: only when the video has no audio of its own)'),
    speech: z.array(z.object({ start: z.number(), end: z.number() })).optional().describe('Known speech spans (e.g. from the narration) instead of detection, when the video also has music'),
    out: z.string().optional(),
  },
  async (a) => ok(startSoundDesign(a)));
tool('sound_design_status', 'Status of a sound_design_video job by its output path.', { out: z.string() }, async ({ out }) => ok(soundDesignStatus(out)));
tool('make_sfx', 'Render a sound effect from words with earshot (922 designs: UI, foley, ambience, game, film). Use when SFX Kit has nothing that fits.', { description: z.string(), out: z.string().optional() },
  async (a) => ok(await makeSfx(a.description, { out: a.out })));
tool('make_voiceover', 'Speak text locally. Default: Kokoro (fast; voices like af_heart, am_michael, bf_emma, hf_alpha Hindi). With `ref` (a recording of a voice whose owner agreed) it clones that voice; with `design` ("a warm, calm baritone") it designs one; both use VoxCPM2 (Apache-2.0, 30 languages, about real time). For a brand voice used in every template, set the brand\'s sound.voiceClone instead. Returns the wav path.',
  {
    text: z.string(), voice: z.string().optional(), speed: z.number().optional(), out: z.string().optional(),
    ref: z.string().optional().describe('Reference recording to clone (5-20 s clean speech; consent required)'),
    refText: z.string().optional().describe('What the reference says'), design: z.string().optional().describe('Describe a voice to design'),
    seed: z.number().int().optional(),
  },
  async (a) => ok({ file: a.ref || a.design ? await cloneVoiceover(a.text, a) : await voiceover(a.text, a) }));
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
