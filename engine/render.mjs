// Rendering: bundle the Remotion code once (cached by a hash of src/ and the template
// registry), serve the library over loopback, and render a video or a still.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { bundle } from '@remotion/bundler';
import { renderMedia, renderStill, selectComposition } from '@remotion/renderer';
import { ROOT, WORK, OUTPUT, LIBRARY, writeJson } from './util.mjs';
import { TEMPLATES, FORMATS, FPS, durationSeconds } from './templates.mjs';
import { resolvedBrand } from './brands.mjs';
import { placeCues } from './sfx.mjs';
import { startAssetServer } from './server.mjs';
import { voiceover } from './media.mjs';
import { attributionsFor } from './library.mjs';
import { execFileSync } from 'node:child_process';

/** Bring the mix to social-platform loudness (-14 LUFS, -1.5 dBTP); video stream copied as is. */
function normaliseLoudness(file) {
  const tmp = file.replace(/\.mp4$/, '.loudnorm.mp4');
  try {
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', file, '-c:v', 'copy', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', tmp]);
    fs.renameSync(tmp, file);
    return true;
  } catch { fs.rmSync(tmp, { force: true }); return false; }
}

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
  const t = TEMPLATES[content.template];
  const props = content.props;
  let vo;
  if (props.voiceover) {
    const file = path.join(WORK, 'vo', `${content.id}-${crypto.createHash('sha1').update(props.voiceover + (brand.sound.voice ?? '')).digest('hex').slice(0, 8)}.wav`);
    if (!fs.existsSync(file)) await voiceover(props.voiceover, { voice: brand.sound.voice, out: file });
    vo = `work/${path.relative(WORK, file)}`;
  }
  return {
    brand, template: content.template, props, format, assetBase,
    sfx: placeCues(t.cues(props), brand),
    voiceover: vo,
  };
}

function libraryPathsUsed(input) {
  const item = input.props.itemId ? input.brand.items.find((i) => i.id === input.props.itemId) : input.props.item;
  return [item?.image, input.brand.sound.music].filter(Boolean);
}

function writeCredits(file, input) {
  const lines = attributionsFor(libraryPathsUsed(input));
  if (input.voiceover) lines.push('Voice: Kokoro-82M (Apache-2.0), rendered locally.');
  if (input.sfx.length) lines.push('Sound effects: SFX Kit by Wyzowl (CC0; credit optional).');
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
      composition, serveUrl, codec: 'h264', outputLocation, inputProps, crf: 18,
      audioCodec: 'aac', onProgress: ({ progress }) => onProgress(progress), chromiumOptions: { gl: 'angle' },
    });
    const loudnorm = normaliseLoudness(outputLocation);
    const credits = writeCredits(path.join(dir, 'credits.txt'), inputProps);
    writeJson(path.join(dir, 'render.json'), { content, format, sfx: inputProps.sfx, credits, loudnorm, renderedAt: new Date().toISOString() });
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
    const dir = path.join(WORK, 'previews');
    fs.mkdirSync(dir, { recursive: true });
    const output = path.join(dir, `${content.id ?? 'adhoc'}-${fmt}-${t.toFixed(1)}s.png`);
    await renderStill({ composition, serveUrl, output, inputProps, frame: Math.round(t * FPS), chromiumOptions: { gl: 'angle' } });
    return { file: output, at: t, duration: total };
  } finally { server.close(); }
}

export { LIBRARY };
