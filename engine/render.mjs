// Rendering: bundle the Remotion code once (cached by a hash of src/ and the template
// registry), serve the library over loopback, and render a video or a still.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { bundle } from '@remotion/bundler';
import { renderMedia, renderStill, selectComposition } from '@remotion/renderer';
import { ROOT, WORK, OUTPUT, LIBRARY, writeJson } from './util.mjs';
import { FORMATS, FPS, durationSeconds, endCardStart, cuesFor, holdFor } from './templates.mjs';
import { resolvedBrand } from './brands.mjs';
import { designSound } from './sound-design.mjs';
import { startAssetServer } from './server.mjs';
import { voiceover, transcribeWords, alignScript } from './media.mjs';
import { attributionsFor } from './library.mjs';
import { execFileSync, spawnSync } from 'node:child_process';

const ffmpegErr = (args) => spawnSync('ffmpeg', ['-hide_banner', ...args], { encoding: 'utf8', maxBuffer: 64 << 20 }).stderr ?? '';

/**
 * Bring the mix to social-platform loudness (-14 LUFS integrated, -1.5 dBTP). Measure first, then
 * apply the gain linearly (two-pass loudnorm, so short pieces are not pumped). When that gain would
 * push a transient past the ceiling (sparse mixes: a few hits and silence), the gain goes through
 * a 4x-oversampled peak limiter instead, so the piece still reaches -14. Video is copied as is.
 */
function normaliseLoudness(file) {
  const tmp = file.replace(/\.mp4$/, '.loudnorm.mp4');
  const target = 'I=-14:TP=-1.5:LRA=11';
  const out = ffmpegErr(['-i', file, '-af', `loudnorm=${target}:print_format=json`, '-f', 'null', '-']);
  let st = null;
  try { st = JSON.parse(out.slice(out.lastIndexOf('{'), out.lastIndexOf('}') + 1)); } catch {}
  const I = Number(st?.input_i);
  const TP = Number(st?.input_tp);
  let filter;
  let mode;
  if (!Number.isFinite(I) || I < -70) { filter = `loudnorm=${target}`; mode = 'one-pass'; }
  else if (TP + (-14 - I) <= -1.5) {
    filter = `loudnorm=${target}:measured_I=${st.input_i}:measured_TP=${st.input_tp}:measured_LRA=${st.input_lra}:measured_thresh=${st.input_thresh}:offset=${st.target_offset}:linear=true`;
    mode = 'two-pass';
  } else {
    // At most 4 dB of limiting: past that a sting or hit audibly loses its punch, and a quieter
    // master is the better trade (the review says so and suggests a music bed).
    const gain = Math.min(-14 - I, -2 - TP + 4);
    filter = `aresample=192000,volume=${gain.toFixed(2)}dB,alimiter=limit=${Math.pow(10, -2 / 20).toFixed(4)}:attack=1:release=50:level=0:latency=1,aresample=48000`;
    mode = `limited (+${gain.toFixed(1)} dB through a limiter, at most 4 dB of peak reduction${gain < -14 - I - 0.05 ? `; ${(-14 - I - gain).toFixed(1)} dB short of -14 to keep the transients` : ''})`;
  }
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', file, '-c:v', 'copy', '-af', filter, '-ar', '48000', '-c:a', 'aac', '-b:a', '320k', tmp]);
  if (r.status !== 0) { fs.rmSync(tmp, { force: true }); return false; }
  fs.renameSync(tmp, file);
  return mode;
}

/** Integrated loudness (LUFS) and true peak (dBTP) of a file. */
export function audioStats(file) {
  const s = ffmpegErr(['-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-']);
  const sum = s.slice(s.lastIndexOf('Summary'));
  const I = /I:\s+(-?[\d.]+) LUFS/.exec(sum);
  const P = /Peak:\s+(-?[\d.]+) dBFS/.exec(sum);
  return { lufs: I ? Number(I[1]) : null, truePeak: P ? Number(P[1]) : null };
}

const probeDuration = (file) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' }).trim());

function codeHash() {
  const h = crypto.createHash('sha1');
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).forEach((e) => {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p); else { const s = fs.statSync(p); h.update(`${p}:${s.size}:${s.mtimeMs}`); }
  });
  walk(path.join(ROOT, 'src'));
  for (const f of ['engine/templates.mjs', 'package.json']) { const s = fs.statSync(path.join(ROOT, f)); h.update(`${f}:${s.size}:${s.mtimeMs}`); }
  return h.digest('hex').slice(0, 12);
}

export async function getBundle(log = () => {}) {
  const hash = codeHash();
  const dir = path.join(WORK, 'bundles', hash);
  if (fs.existsSync(path.join(dir, 'index.html'))) return dir;
  log(`bundling the video code (${hash})...`);
  const empty = path.join(WORK, 'empty-public');
  fs.mkdirSync(empty, { recursive: true });
  // Remove older bundles so .work does not grow forever.
  fs.rmSync(path.join(WORK, 'bundles'), { recursive: true, force: true });
  await bundle({ entryPoint: path.join(ROOT, 'src', 'index.ts'), outDir: dir, publicDir: empty });
  return dir;
}

/** Everything a template needs at render time. */
export async function buildInputProps(content, { format, assetBase }) {
  const brand = resolvedBrand(content.brand);
  let props = content.props;
  let vo;
  if (props.voiceover) {
    const file = path.join(WORK, 'vo', `${content.id}-${crypto.createHash('sha1').update(props.voiceover + (brand.sound.voice ?? '')).digest('hex').slice(0, 8)}.wav`);
    if (!fs.existsSync(file)) await voiceover(props.voiceover, { voice: brand.sound.voice, out: file });
    vo = `work/${path.relative(WORK, file)}`;
  }
  let captions;
  if (vo && props.captions !== false) {
    const file = path.join(WORK, path.relative('work', vo));
    const cache = file.replace(/\.wav$/, `.captions-${crypto.createHash('sha1').update(props.captionText ?? props.voiceover).digest('hex').slice(0, 8)}.json`);
    if (fs.existsSync(cache)) captions = JSON.parse(fs.readFileSync(cache, 'utf8'));
    else {
      try {
        captions = alignScript(props.captionText ?? props.voiceover, await transcribeWords(file)).map((w) => ({ ...w, start: w.start + 0.3, end: w.end + 0.3 }));
        fs.writeFileSync(cache, JSON.stringify(captions));
      } catch (e) { captions = undefined; console.error(`captions skipped: ${e.message}`); }
    }
  }
  const voice = vo ? { start: 0.3, end: 0.3 + probeDuration(path.join(WORK, path.relative('work', vo))) } : null;
  // A voiceover longer than the template's pacing holds the main beat instead of being cut off.
  const hold = voice ? holdFor(content.template, props, voice.end) : 0;
  if (hold) props = { ...props, hold };
  const duration = durationSeconds(content.template, props);
  const design = designSound({ cues: cuesFor(content.template, props), brand, duration, seed: content.id ?? 'adhoc', voice });
  if (hold) design.sheet.unshift(`voiceover (${(voice.end - voice.start).toFixed(2)} s) is longer than the template's pacing: main beat held ${hold.toFixed(2)} s longer; a shorter script would feel tighter`);
  return {
    brand, template: content.template, props, format, assetBase,
    sfx: design.sfx, musicDucks: design.music.ducks, soundSheet: design.sheet,
    voiceover: vo, voice, captions, captionsUntil: endCardStart(content.template, props), fps: content.fps ?? FPS,
  };
}

function libraryPathsUsed(input) {
  const item = input.props.itemId ? input.brand.items.find((i) => i.id === input.props.itemId) : input.props.item;
  return [item?.image, input.brand.sound.music].filter(Boolean);
}

function writeCredits(file, input) {
  const lines = attributionsFor(libraryPathsUsed(input));
  if (input.voiceover) lines.push('Voice: Kokoro-82M (Apache-2.0), rendered locally.');
  if (input.sfx.some((s) => s.id.startsWith('kit:'))) lines.push('Sound effects: SFX Kit by Wyzowl (CC0; credit optional).');
  if (input.sfx.some((s) => s.id.startsWith('earshot:'))) lines.push('Sound effects rendered with earshot (output free for any use).');
  if (lines.length) fs.writeFileSync(file, lines.join('\n') + '\n');
  return lines;
}

/** Render one format of a content item to output/<brand>/<id>/<format>.mp4. */
export async function renderVideo(content, format, { onProgress = () => {}, log = () => {} } = {}) {
  if (!FORMATS[format]) throw new Error(`unknown format ${format}`);
  const serveUrl = await getBundle(log);
  const server = await startAssetServer();
  try {
    const inputProps = await buildInputProps(content, { format, assetBase: server.base });
    const composition = await selectComposition({ serveUrl, id: content.template, inputProps });
    const dir = path.join(OUTPUT, content.brand, content.id);
    fs.mkdirSync(dir, { recursive: true });
    const outputLocation = path.join(dir, `${format}.mp4`);
    await renderMedia({
      composition, serveUrl, codec: 'h264', outputLocation, inputProps,
      // Quality: near-lossless frames, BT.709 colour, and a low CRF so the platforms'
      // own recompression starts from a clean master.
      crf: 16, imageFormat: 'jpeg', jpegQuality: 95, colorSpace: 'bt709', pixelFormat: 'yuv420p',
      audioCodec: 'aac', audioBitrate: '320k',
      onProgress: ({ progress }) => onProgress(progress), chromiumOptions: { gl: 'angle' },
    });
    const loudnorm = normaliseLoudness(outputLocation);
    const credits = writeCredits(path.join(dir, 'credits.txt'), inputProps);
    const stats = audioStats(outputLocation);
    fs.writeFileSync(path.join(dir, 'sound-design.txt'), inputProps.soundSheet.join('\n') + '\n');
    writeJson(path.join(dir, 'render.json'), {
      content, format, sfx: inputProps.sfx, soundSheet: inputProps.soundSheet, audio: stats, credits, loudnorm,
      voice: inputProps.voice, hold: inputProps.props.hold ?? 0, endCardAt: inputProps.captionsUntil, captions: inputProps.captions?.length ?? null,
      renderedAt: new Date().toISOString(),
    });
    return outputLocation;
  } finally { server.close(); }
}

/** Render a PNG at `at` seconds (default: middle of the main beat). Fast check of a design. */
export async function renderPreview(content, { format, at } = {}) {
  const fmt = format ?? content.formats?.[0] ?? 'vertical';
  const serveUrl = await getBundle();
  const server = await startAssetServer();
  try {
    const inputProps = await buildInputProps({ ...content, props: { ...content.props, voiceover: undefined } }, { format: fmt, assetBase: server.base });
    const composition = await selectComposition({ serveUrl, id: content.template, inputProps });
    const total = durationSeconds(content.template, content.props);
    const t = Math.min(total - 0.05, Math.max(0, at ?? total * 0.3));
    const FPS = composition.fps;
    const dir = path.join(WORK, 'previews');
    fs.mkdirSync(dir, { recursive: true });
    const output = path.join(dir, `${content.id ?? 'adhoc'}-${fmt}-${t.toFixed(1)}s.png`);
    await renderStill({ composition, serveUrl, output, inputProps, frame: Math.round(t * FPS), chromiumOptions: { gl: 'angle' } });
    return { file: output, at: t, duration: total };
  } finally { server.close(); }
}

export { LIBRARY };
