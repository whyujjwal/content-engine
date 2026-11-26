// Health check shared by the CLI (scripts/doctor.mjs), the MCP `doctor` tool and setup.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT, MS, SFX_KIT, MEDIA_STUDIO, LIBRARY } from './util.mjs';
import { listBrands } from './brands.mjs';
import { listPlaybooks, listInspirations } from './library.mjs';

const has = (cmd) => { try { execFileSync('/bin/sh', ['-c', `command -v ${cmd}`], { stdio: 'ignore' }); return true; } catch { return false; } };

async function openverseCheck() {
  try {
    const r = await fetch('https://api.openverse.org/v1/images/?q=test&page_size=1', { signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'content-engine/0.2 (doctor)' } });
    if (r.ok) return ['ok', 'reachable'];
    const body = await r.text();
    if (r.status === 403) return ['warn', /Just a moment|challenge/i.test(body) ? 'answered with a bot-check/block page' : '403 forbidden', 'A firewall or proxy filters openverse.org: try another network or a VPN, or add API credentials to .env.local'];
    return ['warn', `HTTP ${r.status}`, 'Try again later'];
  } catch (e) {
    const code = String(e?.cause?.code ?? e?.name ?? e.message);
    if (/CERT|SELF_SIGNED|UNABLE_TO_VERIFY/i.test(code)) return ['warn', `TLS intercepted (${code})`, 'A network firewall is intercepting openverse.org: use another network or a VPN'];
    return ['warn', `unreachable (${code})`, 'Check the internet connection or VPN'];
  }
}

export async function runDoctor() {
  const out = [];
  const add = (check, status, detail, fix) => out.push({ check, status, detail, ...(fix ? { fix } : {}) });
  const major = Number(process.versions.node.split('.')[0]);
  add('node', major >= 22 ? 'ok' : 'fail', process.versions.node, major >= 22 ? undefined : 'Install Node 22 or newer');
  add('ffmpeg', has('ffmpeg') ? 'ok' : 'fail', has('ffmpeg') ? 'found' : 'missing', 'brew install ffmpeg');
  const deps = fs.existsSync(path.join(ROOT, 'node_modules', 'remotion')) && fs.existsSync(path.join(ROOT, 'node_modules', '@modelcontextprotocol'));
  add('dependencies', deps ? 'ok' : 'fail', deps ? 'installed' : 'missing', `cd ${ROOT} && npm run setup`);
  const chrome = fs.existsSync(path.join(ROOT, 'node_modules', '.remotion', 'chrome-headless-shell'));
  add('renderer browser', chrome ? 'ok' : 'warn', chrome ? 'Chrome Headless Shell present' : 'not downloaded yet (first render downloads ~94 MB)', `cd ${ROOT} && npm run setup`);
  const ms = fs.existsSync(MS);
  add('media-studio', ms ? 'ok' : 'warn', ms ? MEDIA_STUDIO : `not found at ${MEDIA_STUDIO}`, ms ? undefined : 'Set MEDIA_STUDIO_ROOT; without it there is no SFX, voiceover or music');
  if (ms) {
    add('sfx-kit', fs.existsSync(path.join(SFX_KIT, 'sounds.json')) ? 'ok' : 'warn', 'template sound effects', `${MS} install sfx-kit`);
    add('sound index', fs.existsSync(path.join(MEDIA_STUDIO, 'models', 'sound-index', 'index.json')) ? 'ok' : 'warn', 'the sound designer (template SFX, sound_design_video, find_sound)', `${MS} install sound-index   (after sfx-kit and earshot)`);
    add('earshot', fs.existsSync(path.join(MEDIA_STUDIO, 'envs', 'earshot', 'bin', 'earshot')) ? 'ok' : 'warn', 'make_sfx', `${MS} install earshot`);
    add('kokoro voice', fs.existsSync(path.join(MEDIA_STUDIO, 'envs', 'speech', 'bin', 'python')) ? 'ok' : 'warn', 'voiceovers', `${MS} install kokoro-tts`);
    const voxcpm = fs.existsSync(path.join(MEDIA_STUDIO, 'envs', 'clone', 'bin', 'python')) && fs.existsSync(path.join(MEDIA_STUDIO, 'models', 'hf', 'hub', 'models--mlx-community--VoxCPM2-8bit', 'snapshots'));
    add('voice cloning', voxcpm ? 'ok' : 'warn', 'brand sound.voiceClone, make_voiceover ref/design (VoxCPM2)', `${MS} install voxcpm2`);
    add('musetalk lip-sync', fs.existsSync(path.join(MEDIA_STUDIO, 'envs', 'musetalk', 'bin', 'python')) ? 'ok' : 'warn', 'lipsync', `${MS} install musetalk`);
    add('ace-step music', fs.existsSync(path.join(MEDIA_STUDIO, 'envs', 'music', 'bin', 'python')) ? 'ok' : 'warn', 'make_music (heavy)', `${MS} install ace-step`);
  }
  const brands = listBrands();
  add('library', brands.length ? 'ok' : 'warn', `${LIBRARY}: ${brands.length} brands, ${listPlaybooks().length} playbooks, ${listInspirations().length} inspirations`, brands.length ? undefined : 'Add a brand (/content-engine:brand)');
  const [s, d, f] = await openverseCheck();
  add('openverse', s, d, f);
  return out;
}

export function formatDoctor(rows) {
  const icon = { ok: 'ok  ', warn: 'warn', fail: 'FAIL' };
  return rows.map((r) => `${icon[r.status]} ${r.check.padEnd(17)} ${r.detail}${r.fix && r.status !== 'ok' ? `\n     fix: ${r.fix}` : ''}`).join('\n');
}
