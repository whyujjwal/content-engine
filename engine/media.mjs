// Thin wrappers over the media-studio toolkit (ms) and the Openverse API.
// Every generated file lands under .work/ (scratch) or library/ (kept).
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { MS, MEDIA, WORK, ROOT, writeJson, slugify } from './util.mjs';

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

export async function findSfx(query, n = 8) {
  return JSON.parse(await ms(['sfxkit', 'find', query, '--n', String(n), '--json']));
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
  let { OPENVERSE_CLIENT_ID: id, OPENVERSE_CLIENT_SECRET: secret } = process.env;
  const envFile = path.join(ROOT, '.env.local');
  if ((!id || !secret) && fs.existsSync(envFile)) {
    for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
      const m = /^\s*(OPENVERSE_CLIENT_ID|OPENVERSE_CLIENT_SECRET)\s*=\s*(.+?)\s*$/.exec(line);
      if (m) { if (m[1].endsWith('ID')) id ??= m[2]; else secret ??= m[2]; }
    }
  }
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
    throw new Error(`could not reach Openverse (${cause}). On the campus network a Fortinet firewall intercepts openverse.org; connect the VPN and retry.`);
  }
  if (r.ok) return r;
  const body = await r.text();
  if (r.status === 403 && /Just a moment|cf-chl|challenge/i.test(body)) {
    throw new Error('Openverse answered with a bot-check/block page, so access is filtered on this network (the campus Fortinet firewall did this; connect the VPN). '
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
