// Thin wrappers over the media-studio toolkit (ms) and the Openverse API.
// Every generated file lands under .work/ (scratch) or library/ (kept).
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { MS, MEDIA, WORK, writeJson, slugify, setting } from './util.mjs';

const run = promisify(execFile);

async function ms(args, opts = {}) {
  if (!fs.existsSync(MS)) throw new Error(`media-studio not found at ${MS} (set MEDIA_STUDIO_ROOT)`);
  const { stdout, stderr } = await run(MS, args, { maxBuffer: 16 << 20, timeout: opts.timeout ?? 600_000 });
  return (stdout + (stderr ? `\n${stderr}` : '')).trim();
}

/** Narration with Kokoro. Returns the absolute wav path. */
export async function voiceover(text, { voice, out, speed } = {}) {
  const file = out ?? path.join(WORK, 'vo', `${slugify(text).slice(0, 32)}-${Date.now()}.wav`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const args = ['tts', text, '--out', file];
  if (voice) args.push('--voice', voice);
  if (speed) args.push('--speed', String(speed));
  await ms(args);
  return file;
}

/**
 * Speech in a cloned (ref) or designed (design) voice with VoxCPM2 (ms clone). Clone only a voice
 * whose owner agreed. About real time on Apple Silicon. Returns the absolute wav path.
 */
export async function cloneVoiceover(text, { ref, refText, design, seed, out } = {}) {
  const file = out ?? path.join(WORK, 'vo', `${slugify(text).slice(0, 32)}-clone-${Date.now()}.wav`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const args = ['clone', text, '--out', file];
  if (ref) args.push('--ref', ref);
  if (refText) args.push('--ref-text', refText);
  if (design) args.push('--design', design);
  if (seed !== undefined) args.push('--seed', String(seed));
  await ms(args, { timeout: 1_800_000 });
  return file;
}

/** Word timings of a speech file: [{text, start, end}] (Parakeet via ms transcribe --json). */
export async function transcribeWords(file) {
  const out = await ms(['transcribe', '--json', file]);
  const json = out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1);
  return JSON.parse(json).words ?? [];
}

/**
 * Caption words: the script's own words (correct spelling) laid onto the recogniser's timeline.
 * Each script word is placed by its character position, mapped through the recognised words'
 * character positions to time, so a misheard word still gets the right moment.
 */
export function alignScript(script, asr) {
  const sw = script.split(/\s+/).filter(Boolean);
  if (!asr.length || !sw.length) return [];
  const asrChars = asr.map((w) => w.text.length + 1);
  const totalA = asrChars.reduce((a, b) => a + b, 0);
  const at = (frac) => { // char fraction -> time on the ASR timeline
    let pos = frac * totalA;
    for (let i = 0; i < asr.length; i++) {
      if (pos <= asrChars[i]) return asr[i].start + (asr[i].end - asr[i].start) * Math.min(1, pos / asrChars[i]);
      pos -= asrChars[i];
    }
    return asr.at(-1).end;
  };
  const totalS = sw.reduce((a, w) => a + w.length + 1, 0);
  let c = 0;
  return sw.map((w) => {
    const start = at(c / totalS); c += w.length + 1;
    return { text: w, start: +start.toFixed(3), end: +at((c - 1) / totalS).toFixed(3) };
  });
}

export async function findSfx(query, n = 8) {
  return JSON.parse(await ms(['sfxkit', 'find', query, '--n', String(n), '--json']));
}

/**
 * Search every sound the toolkit has (SFX Kit + earshot + sfx-synth: ms sounds) by on-screen
 * moment. Each result has its path, sync point, intensity, character, moods and what it suits.
 */
export async function findSound(query, { moment, intensity, mood, dur, n = 8 } = {}) {
  const args = ['sounds', 'find', query, '--n', String(n), '--json'];
  if (moment) args.push('--moment', moment);
  if (intensity) args.push('--intensity', intensity);
  if (mood) args.push('--mood', mood);
  if (dur) args.push('--dur', String(dur));
  const out = await ms(args);
  return JSON.parse(out.slice(out.indexOf('['), out.lastIndexOf(']') + 1));
}

export async function makeSfx(description, { out } = {}) {
  const file = out ?? path.join(WORK, 'sfx', `${slugify(description).slice(0, 40)}-${Date.now()}.wav`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const log = await ms(['earshot', 'make', description, '-o', file]);
  return { file, log };
}

export async function makeMusic(prompt, { dur = 20, out, seed, bpm } = {}) {
  const file = out ?? path.join(WORK, 'music', `${slugify(prompt).slice(0, 40)}-${Date.now()}.wav`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const args = ['music', 'gen', '--prompt', prompt, '--dur', String(dur), '--out', file];
  if (seed !== undefined) args.push('--seed', String(seed));
  if (bpm) args.push('--bpm', String(bpm));
  const log = await ms(args, { timeout: 3_600_000 });
  return { file, log };
}

// ---------- Openverse (openly licensed images and audio) ----------
// Anonymous API access is rate limited; results are filtered to licences that allow
// commercial use and modification unless asked otherwise.
const OV = 'https://api.openverse.org/v1';
const UA = { 'User-Agent': 'content-engine/0.1 (local tool)' };

// Optional API credentials (higher limits, and needed when anonymous requests are
// challenged). Register an app per https://api.openverse.org/v1/#tag/auth, then put
//   OPENVERSE_CLIENT_ID=... and OPENVERSE_CLIENT_SECRET=...
// in the environment or in <repo>/.env.local (git-ignored).
function credentials() {
  const id = setting('OPENVERSE_CLIENT_ID');
  const secret = setting('OPENVERSE_CLIENT_SECRET');
  return id && secret ? { id, secret } : null;
}

let token;
async function ovHeaders() {
  const creds = credentials();
  if (!creds) return UA;
  if (!token || token.expires < Date.now() + 60_000) {
    const r = await fetch(`${OV}/auth_tokens/token/`, { method: 'POST', headers: { ...UA, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'client_credentials', client_id: creds.id, client_secret: creds.secret }) });
    if (!r.ok) throw new Error(`Openverse token request failed (${r.status})`);
    const j = await r.json();
    token = { value: j.access_token, expires: Date.now() + j.expires_in * 1000 };
  }
  return { ...UA, Authorization: `Bearer ${token.value}` };
}

async function ovFetch(url) {
  let r;
  try { r = await fetch(url, { headers: await ovHeaders() }); } catch (e) {
    const cause = String(e?.cause?.code ?? e?.cause?.message ?? e.message);
    throw new Error(`could not reach Openverse (${cause}). If a network firewall intercepts openverse.org (a self-signed certificate), use another network or a VPN.`);
  }
  if (r.ok) return r;
  const body = await r.text();
  if (r.status === 403 && /Just a moment|cf-chl|challenge/i.test(body)) {
    throw new Error('Openverse answered with a bot-check/block page, so access is filtered on this network (a firewall or proxy; try another network or a VPN). '
      + (credentials() ? 'The configured credentials did not get past it either; try again later or from another network.'
        : 'Register API credentials (https://api.openverse.org/v1/#tag/auth) and set OPENVERSE_CLIENT_ID / OPENVERSE_CLIENT_SECRET in .env.local, or search openverse.org in a browser and add_brand_asset the file with its licence noted.'));
  }
  throw new Error(`Openverse ${r.status}: ${body.slice(0, 200)}`);
}

export async function searchOpenverse(q, { type = 'images', commercial = true, pageSize = 12, aspect, extra = {} } = {}) {
  const params = new URLSearchParams({ q, page_size: String(pageSize), mature: 'false', ...extra });
  if (commercial) params.set('license_type', 'commercial,modification');
  if (aspect && type === 'images') params.set('aspect_ratio', aspect);
  const j = await (await ovFetch(`${OV}/${type}/?${params}`)).json();
  return {
    total: j.result_count,
    results: j.results.map((x) => ({
      id: x.id, title: x.title, creator: x.creator, license: `${x.license} ${x.license_version ?? ''}`.trim(),
      source: x.source, width: x.width, height: x.height, duration: x.duration,
      thumbnail: x.thumbnail, url: x.url, page: x.foreign_landing_url, attribution: x.attribution,
    })),
  };
}

/** Download one Openverse result into library/media/openverse with a licence sidecar. */
export async function downloadOpenverse(id, { type = 'images' } = {}) {
  const x = await (await ovFetch(`${OV}/${type}/${encodeURIComponent(id)}/`)).json();
  const ext = (path.extname(new URL(x.url).pathname) || (type === 'audio' ? '.mp3' : '.jpg')).toLowerCase();
  const name = `${slugify(x.title || id).slice(0, 40)}-${id.slice(0, 8)}${ext}`;
  const dir = path.join(MEDIA, 'openverse');
  fs.mkdirSync(dir, { recursive: true });
  const file = await fetch(x.url, { headers: UA });
  if (!file.ok) throw new Error(`download failed (${file.status}) from ${x.url}`);
  fs.writeFileSync(path.join(dir, name), Buffer.from(await file.arrayBuffer()));
  writeJson(path.join(dir, `${name}.json`), {
    source: 'openverse', id, title: x.title, creator: x.creator, creator_url: x.creator_url,
    license: x.license, license_version: x.license_version, license_url: x.license_url,
    page: x.foreign_landing_url, attribution: x.attribution, downloaded: new Date().toISOString(),
  });
  return { path: `media/openverse/${name}`, license: `${x.license} ${x.license_version ?? ''}`.trim(), attribution: x.attribution };
}

// ---------- lip-sync (MuseTalk via ms lipsync) ----------
// Minutes per clip, so it runs detached and is polled, like renders.
import { spawn } from 'node:child_process';

export function startLipsync({ video, audio, out, fp16 = false }) {
  for (const f of [video, audio]) if (!fs.existsSync(f)) throw new Error(`not found: ${f}`);
  const file = out ?? path.join(WORK, 'lipsync', `${path.parse(video).name}-${Date.now()}.mp4`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const log = `${file}.log`;
  const fd = fs.openSync(log, 'w');
  const args = ['lipsync', '--video', video, '--audio', audio, '--out', file, ...(fp16 ? ['--fp16'] : [])];
  const child = spawn(MS, args, { detached: true, stdio: ['ignore', fd, fd] });
  child.unref();
  return { out: file, log, note: 'First use of a base clip spends ~4 min on face tracking (cached after). Poll lipsync_status.' };
}

export function lipsyncStatus(out) {
  const log = `${out}.log`;
  if (!fs.existsSync(log)) throw new Error(`no lip-sync job for ${out}`);
  const text = fs.readFileSync(log, 'utf8').replace(/\r/g, '\n');
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const done = lines.some((l) => l.startsWith('wrote ')) && fs.existsSync(out);
  const failed = !done && /Traceback|ms lipsync:|Error/.test(text) && !/generating \d+\/\d+ frames$/.test(lines.at(-1) ?? '');
  const progress = [...text.matchAll(/generating (\d+)\/(\d+)/g)].at(-1);
  return {
    status: done ? 'ready' : failed ? 'failed' : 'running',
    out: done ? out : undefined,
    stage: lines.filter((l) => /^(device|models loaded|face tracking|generated|wrote)/.test(l)).at(-1),
    progress: progress ? `${progress[1]}/${progress[2]} frames` : undefined,
    tail: failed ? lines.slice(-6).join('\n') : undefined,
  };
}
