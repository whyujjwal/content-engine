// Sound design for any video (a HeyGen or lip-synced clip, a screen recording, your own edit):
// find its moments, let the sound designer place sounds, and mix them under the original audio.
//
// Moments come from three places:
//   - cuts: ffmpeg scene-change detection (each cut gets a 'transition' moment)
//   - speech: where the existing audio is loud enough to be talk, so sounds duck under it
//   - you (or Claude after looking at frames): extra moments [{at, moment, dur?, weight?, note?}]
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { OUTPUT, ROOT, slugify, readJson, writeJson } from './util.mjs';
import { designSound, soundIndex } from './sound-design.mjs';
import { resolvedBrand } from './brands.mjs';
import { MEDIA_STUDIO } from './util.mjs';
import { normaliseLoudness } from './master.mjs';

const err = (args) => spawnSync('ffmpeg', ['-hide_banner', ...args], { encoding: 'utf8', maxBuffer: 256 << 20 }).stderr ?? '';

export function probe(file) {
  const j = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type,width,height,r_frame_rate', '-of', 'json', file], { encoding: 'utf8' }));
  const v = j.streams.find((s) => s.codec_type === 'video');
  return { duration: Number(j.format.duration), hasAudio: j.streams.some((s) => s.codec_type === 'audio'), width: v?.width, height: v?.height, fps: v ? ((n, d) => (Number(d) ? Number(n) / Number(d) : Number(n)))(...String(v.r_frame_rate).split('/')) : null };
}

export function integratedLufs(file) {
  const m = /I:\s+(-?[\d.]+) LUFS/.exec(err(['-i', file, '-vn', '-af', 'ebur128', '-f', 'null', '-']).split('Summary').pop());
  return m ? Number(m[1]) : null;
}

/** Scene cuts (seconds). threshold 0.3 suits edits; raise it for noisy footage. */
export function detectCuts(file, threshold = 0.32) {
  const out = err(['-i', file, '-filter:v', `select='gt(scene,${threshold})',showinfo`, '-an', '-f', 'null', '-']);
  return [...out.matchAll(/pts_time:([\d.]+)/g)].map((m) => Number(m[1])).filter((t, i, a) => t > 0.3 && (i === 0 || t - a[i - 1] > 0.4));
}

/** Spans where the existing audio is loud enough to be talk (or a music bed), at least 0.6 s long. */
export function detectSpeech(file, duration) {
  const out = err(['-i', file, '-af', 'silencedetect=noise=-35dB:d=0.35', '-vn', '-f', 'null', '-']);
  const starts = [...out.matchAll(/silence_start: ([\d.]+)/g)].map((m) => Number(m[1]));
  const ends = [...out.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]));
  const silences = starts.map((s, i) => [s, ends[i] ?? duration]);
  const spans = [];
  let cur = 0;
  for (const [s, e] of silences) { if (s - cur > 0.25) spans.push({ start: cur, end: s }); cur = e; }
  if (duration - cur > 0.25) spans.push({ start: cur, end: duration });
  // Short bursts (a tone, a hit) are not talk: a spoken phrase lasts at least ~0.6 s.
  return spans.filter((s) => s.end - s.start >= 0.6);
}

/**
 * @param video    path to the input video
 * @param brand    optional brand id (mood, energy, sting); default: neutral, balanced, subtle
 * @param moments  extra moments [{at, moment, dur?, weight?, note?}]
 * @param cuts     detect cuts (default true)
 * @param endSting add a logo sting on the last second (default false)
 * @param master   master the result to -14 LUFS (default: only when the source had no audio of its own)
 * @param gain     dB added to every sound (a dense edit over a loud music bed wants +2 to +4)
 * @param speech   known speech spans [{start, end}] (e.g. a narration track); skips detection, which
 *                 cannot tell a voice from a music bed
 */
export function soundDesignVideo({ video, brand, moments = [], cuts = true, endSting = false, sfx, master, speech: knownSpeech, gain = 0, out } = {}) {
  if (!fs.existsSync(video)) throw new Error(`not found: ${video}`);
  if (!soundIndex()) throw new Error('no sound index: run `ms sounds build` in media-studio');
  const info = probe(video);
  const b = brand ? resolvedBrand(brand) : { sound: { sfx: 'full' }, style: { energy: 'balanced', mode: 'light' } };
  if (sfx) b.sound = { ...b.sound, sfx };
  const cutTimes = cuts ? detectCuts(video) : [];
  const speech = knownSpeech ?? (info.hasAudio ? detectSpeech(video, info.duration) : []);
  const cues = [
    ...cutTimes.map((t) => ({ at: t, moment: 'transition', dur: 0.4, weight: 2, note: 'scene cut' })),
    ...moments,
    ...(endSting ? [{ at: Math.max(0, info.duration - 1.6), moment: 'logo-sting', weight: 3, note: 'end sting' }] : []),
  ];
  // The designer ducks under (and leaves minor hits out of) every detected speech span.
  const design = designSound({ cues, brand: b, duration: info.duration, seed: path.basename(video), voice: speech });
  // The designer's levels assume speech at about -19.5 LUFS (Kokoro narration before mastering).
  // A finished clip is usually louder, so every sound moves with it to keep the same balance.
  const srcLufs = info.hasAudio ? integratedLufs(video) : null;
  const offset = (srcLufs != null && srcLufs > -60 ? Math.max(-10, Math.min(10, srcLufs + 19.5)) : 0) + gain;
  const placed = design.sfx.map((x) => ({ ...x, volume: +(x.volume * Math.pow(10, offset / 20)).toFixed(3), file: path.join(MEDIA_STUDIO, x.src.replace(/^ms\//, '')) }));
  if (offset) design.sheet.unshift(`source audio at ${srcLufs.toFixed(1)} LUFS: every sound moved ${offset >= 0 ? '+' : ''}${offset.toFixed(1)} dB to keep its balance with it`);

  const dest = out ?? path.join(OUTPUT, '_sound-designed', `${slugify(path.parse(video).name)}-${Date.now()}.mp4`);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  if (!placed.length) { fs.copyFileSync(video, dest); return { out: dest, cuts: cutTimes, speech, sfx: [], sheet: design.sheet }; }

  // Mix: original audio (or silence) + each sound delayed to its start, levelled, trimmed.
  // Each distinct sound file is opened once and split for every use (a long film reuses a few dozen files).
  const files = [...new Set(placed.map((p) => p.file))];
  const inputs = ['-i', video, ...files.flatMap((f) => ['-i', f])];
  const base = info.hasAudio ? '[0:a]aresample=48000,aformat=channel_layouts=stereo[a0]' : `anullsrc=r=48000:cl=stereo,atrim=0:${info.duration}[a0]`;
  const uses = files.map((f) => placed.map((p, i) => (p.file === f ? i : -1)).filter((i) => i >= 0));
  const splits = files.map((_, k) => `[${k + 1}:a]aresample=48000,aformat=channel_layouts=stereo,asplit=${uses[k].length}${uses[k].map((i) => `[u${i}]`).join('')}`);
  const chains = placed.map((p, i) => `[u${i}]atrim=0:${p.trim},${p.fadeOut ? `afade=t=out:st=${(p.trim - p.fadeOut).toFixed(3)}:d=${p.fadeOut},` : ''}volume=${p.volume},adelay=${Math.round(p.start * 1000)}|${Math.round(p.start * 1000)}[s${i}]`);
  const mix = `[a0]${placed.map((_, i) => `[s${i}]`).join('')}amix=inputs=${placed.length + 1}:duration=first:normalize=0,aresample=192000,alimiter=limit=0.79:level=0,aresample=48000[mix]`;
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...inputs, '-filter_complex', [base, ...splits, ...chains, mix].join(';'), '-map', '0:v', '-map', '[mix]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '320k', '-shortest', dest], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`mix failed: ${r.stderr.slice(-400)}`);
  const sheet = [`cuts: ${cutTimes.map((t) => t.toFixed(2)).join(', ') || 'none'}`, `speech: ${speech.map((s) => `${s.start.toFixed(1)}-${s.end.toFixed(1)}`).join(', ') || 'none'}`, ...design.sheet];
  // A render with no audio of its own (Opuscar, HyperFrames picture-only) gets mastered like a template render.
  const doMaster = master ?? !info.hasAudio;
  const loudnorm = doMaster ? normaliseLoudness(dest) : null;
  if (loudnorm) sheet.push(`mastered to -14 LUFS: ${loudnorm}`);
  fs.writeFileSync(dest.replace(/\.mp4$/, '.sound-design.txt'), sheet.join('\n') + '\n');
  const result = { out: dest, cuts: cutTimes, speech, sfx: placed.map(({ file, ...x }) => x), sheet, ...(loudnorm ? { loudnorm, target: -14 } : {}) };
  writeJson(sidecar(dest), { status: 'ready', ...result });
  return result;
}

const sidecar = (out) => out.replace(/\.mp4$/, '.sound-design.json');

/** What soundDesignVideo recorded next to an output (sfx, sheet, status), or null. */
export function soundDesignInfo(out) {
  return readJson(sidecar(out), null);
}

/** Run soundDesignVideo in a detached worker (scene detection takes minutes on long clips). */
export function startSoundDesign(opts) {
  if (!fs.existsSync(opts.video ?? '')) throw new Error(`not found: ${opts.video}`);
  const out = opts.out ?? path.join(OUTPUT, '_sound-designed', `${slugify(path.parse(opts.video).name)}-${Date.now()}.mp4`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const spec = { ...opts, out };
  writeJson(sidecar(out), { status: 'running', spec, startedAt: new Date().toISOString() });
  const fd = fs.openSync(`${out}.log`, 'w');
  const child = spawn(process.execPath, [path.join(ROOT, 'engine', 'cli.mjs'), 'sound-design-job', JSON.stringify(spec)], { cwd: ROOT, detached: true, stdio: ['ignore', fd, fd] });
  child.unref();
  return { out, status: 'running', note: 'Poll sound_design_status; then review the output.' };
}

export function soundDesignStatus(out) {
  const info = soundDesignInfo(out);
  if (!info) throw new Error(`no sound-design job for ${out}`);
  if (info.status === 'running' && fs.existsSync(`${out}.log`) && /Error|failed/.test(fs.readFileSync(`${out}.log`, 'utf8'))) {
    return { status: 'failed', error: fs.readFileSync(`${out}.log`, 'utf8').trim().split('\n').slice(-4).join('\n') };
  }
  return info.status === 'ready' ? { status: 'ready', out, sheet: info.sheet } : { status: info.status, out, error: info.error };
}

