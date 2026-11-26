// Review a render before calling it done: one PNG (a contact sheet of frames over the
// waveform, with every placed sound marked), the audio stats, the sound sheet, and automatic
// checks (loudness, true peak, voiceover overrun, sounds masked by the mix).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { OUTPUT, WORK, readJson } from './util.mjs';
import { getContent } from './content.mjs';

const ff = (args) => {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-v', 'error', '-y', ...args], { encoding: 'utf8', maxBuffer: 64 << 20 });
  if (r.status !== 0) throw new Error(`ffmpeg: ${(r.stderr || '').trim().split('\n').slice(-3).join(' ')}`);
  return r;
};
const probe = (file) => {
  const j = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,width,height,r_frame_rate:format=duration', '-of', 'json', file], { encoding: 'utf8' }));
  const v = j.streams.find((s) => s.codec_type === 'video');
  const [a, b] = (v?.r_frame_rate ?? '30/1').split('/').map(Number);
  return { width: v?.width, height: v?.height, fps: +(a / b).toFixed(2), duration: Number(j.format.duration), audio: j.streams.some((s) => s.codec_type === 'audio') };
};

/** Level in dB of each 50 ms of the mix (mono RMS at 8 kHz): [{t, db}]. Short enough to see a hit. */
function envelope(file) {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-vn', '-ac', '1', '-ar', '8000', '-f', 'f32le', '-'], { maxBuffer: 256 << 20 });
  const x = new Float32Array(raw.buffer, raw.byteOffset, Math.floor(raw.length / 4));
  const n = 400; // 50 ms
  const out = [];
  for (let i = 0; i + n <= x.length; i += n) {
    let e = 0;
    for (let j = i; j < i + n; j++) e += x[j] * x[j];
    out.push({ t: i / 8000, db: 10 * Math.log10(e / n + 1e-12) });
  }
  return out;
}

/** Integrated loudness (LUFS) and true peak (dBTP). */
function loudness(file) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 64 << 20 });
  const sum = (r.stderr ?? '').slice((r.stderr ?? '').lastIndexOf('Summary'));
  const I = /I:\s+(-?[\d.]+) LUFS/.exec(sum);
  const P = /Peak:\s+(-?[\d.]+) dBFS/.exec(sum);
  return { lufs: I ? Number(I[1]) : null, truePeak: P ? Number(P[1]) : null };
}

/**
 * Review a rendered template video by content id (reads its render.json and sound-design.txt).
 * @returns { image, text, file } image is a PNG path; text is the report
 */
export function reviewRender(id, { format } = {}) {
  const c = getContent(id);
  const fmt = format ?? Object.keys(c.outputs ?? {})[0] ?? c.formats?.[0];
  const dir = path.join(OUTPUT, c.brand, c.id);
  const file = path.join(dir, `${fmt}.mp4`);
  if (!fs.existsSync(file)) throw new Error(`no render at ${file}: render it first`);
  const meta = readJson(path.join(dir, 'render.json'), {});
  const sheet = fs.existsSync(path.join(dir, 'sound-design.txt')) ? fs.readFileSync(path.join(dir, 'sound-design.txt'), 'utf8').trim().split('\n') : meta.soundSheet ?? [];
  return reviewVideo(file, { ...meta, sheet, label: `${c.id} ${fmt}`, name: `${c.id}-${fmt}`, target: -14 });
}

/**
 * Review any video file. meta (all optional): sfx (placed sounds), sheet (lines), audio
 * ({lufs, truePeak}; measured when absent), voice, hold, endCardAt, captions, loudnorm,
 * target (LUFS to check against; null = report only), label, name.
 */
export function reviewVideo(file, meta = {}) {
  if (!fs.existsSync(file)) throw new Error(`not found: ${file}`);
  const sheet = meta.sheet ?? [];
  const label = meta.label ?? path.basename(file);
  const p = probe(file);
  const tmp = fs.mkdtempSync(path.join(WORK, 'review-'));
  try {
    // 1. Contact sheet: 6 frames, evenly spaced (the last lands on the end card).
    const tall = p.height > p.width;
    const cols = tall ? 6 : 3;
    const cellH = tall ? 480 : 300;
    const cellW = Math.round((cellH * p.width) / p.height / 2) * 2;
    const W = cellW * cols;
    const times = Array.from({ length: 6 }, (_, i) => +(p.duration * (i + 0.5) / 6).toFixed(2));
    const frames = times.map((t, i) => {
      const f = path.join(tmp, `f${i}.png`);
      ff(['-ss', String(t), '-i', file, '-frames:v', '1', '-vf', `scale=${cellW}:${cellH},pad=${cellW}:${cellH + 6}:0:0:0x111111`, f]);
      return f;
    });
    const grid = path.join(tmp, 'grid.png');
    ff([...frames.flatMap((f) => ['-i', f]), '-filter_complex', `${frames.map((_, i) => `[${i}]`).join('')}xstack=inputs=6:layout=${frames.map((_, i) => `${(i % cols) * cellW}_${Math.floor(i / cols) * (cellH + 6)}`).join('|')}`, grid]);

    // 2. Waveform with each placed sound marked at the moment it is synced to (start + sync).
    const wave = path.join(tmp, 'wave.png');
    const marks = (meta.sfx ?? []).map((s) => {
      const x = Math.round(((s.start + (s.sync ?? 0)) / p.duration) * W);
      const col = s.moment === 'logo-sting' ? 'orange' : s.moment === 'build-up' ? 'magenta' : 'cyan';
      return `drawbox=x=${x}:y=0:w=2:h=160:color=${col}@0.9:t=fill`;
    });
    const tick = times.map((t) => `drawbox=x=${Math.round((t / p.duration) * W)}:y=150:w=2:h=10:color=white@0.8:t=fill`);
    if (p.audio) ff(['-i', file, '-filter_complex', `[0:a]aformat=channel_layouts=mono,showwavespic=s=${W}x160:colors=0x9aa4b2:scale=sqrt[w];[w]${['format=rgba', ...marks, ...tick].join(',')}`, '-frames:v', '1', wave]);
    const image = path.join(WORK, 'reviews', `${meta.name ?? path.parse(file).name}.png`);
    fs.mkdirSync(path.dirname(image), { recursive: true });
    if (p.audio) ff(['-i', grid, '-i', wave, '-filter_complex', '[0]format=rgba[a];[1]format=rgba[b];[a][b]vstack=inputs=2', image]);
    else fs.copyFileSync(grid, image);

    // 3. Checks.
    const checks = [];
    const a = meta.audio ?? (p.audio ? loudness(file) : {});
    const limited = /short of -14/.test(meta.loudnorm ?? '');
    if (a.lufs != null && meta.target == null) checks.push(`ok loudness ${a.lufs} LUFS (kept as the source had it)`);
    else if (a.lufs != null) checks.push(Math.abs(a.lufs + 14) <= 1 ? `ok loudness ${a.lufs} LUFS (target -14)`
      : limited ? `WARN loudness ${a.lufs} LUFS: a sparse mix (a few hits, little else) cannot reach -14 without crushing the hits; a music bed or voiceover fixes it`
      : `WARN loudness ${a.lufs} LUFS, target -14`);
    if (a.truePeak != null) checks.push(a.truePeak <= -1 ? `ok true peak ${a.truePeak} dBTP` : `WARN true peak ${a.truePeak} dBTP (over -1)`);
    if (meta.voice && meta.endCardAt != null && meta.voice.end > meta.endCardAt + 0.6) checks.push(`WARN voiceover runs to ${meta.voice.end.toFixed(2)}s, over the logo (end card at ${meta.endCardAt.toFixed(2)}s)`);
    if (meta.hold > 1.5) checks.push(`WARN the script is long for this template: the main beat was held ${meta.hold.toFixed(2)} s on a still frame; shorten the voiceover or use a template with more beats (steps)`);
    else if (meta.hold > 0) checks.push(`ok main beat held ${meta.hold.toFixed(2)} s for the voiceover`);
    if (meta.voice && meta.voice.end > p.duration - 0.1) checks.push(`WARN voiceover (${meta.voice.end.toFixed(2)}s) is cut off by the video end (${p.duration.toFixed(2)}s)`);
    if (meta.captions != null) checks.push(`ok captions: ${meta.captions} words`);
    if (p.audio) {
      const env = envelope(file);
      // Dead air: digital silence over 1.2 s inside the piece reads as broken, not calm.
      let from = null;
      for (const e of env) {
        const quiet = e.db < -60 && e.t > 0.3 && e.t < p.duration - 0.5;
        if (quiet && from === null) from = e.t;
        if (!quiet && from !== null) {
          if (e.t - from > 1.2) checks.push(`WARN silence from ${from.toFixed(1)} to ${e.t.toFixed(1)} s: add a music bed (brand sound.music) or a voiceover`);
          from = null;
        }
      }
      // A hit should stand at least 2 dB over the bed it lands in (the median 50 ms level of
      // the second before it; the median ignores the gaps between ticks and the odd peak).
      for (const s of meta.sfx ?? []) {
        if (['build-up', 'count-up'].includes(s.moment)) continue;
        const hit = s.start + (s.sync ?? 0);
        const before = env.filter((e) => e.t > hit - 1 && e.t < hit - 0.1).map((e) => e.db).sort((x, y) => x - y);
        const bed = before.length ? before[before.length >> 1] : -90;
        const peak = Math.max(-90, ...env.filter((e) => e.t >= hit - 0.05 && e.t <= hit + 0.3).map((e) => e.db));
        const lift = peak - bed;
        // Under narration a sound is meant to sit back; it is only a problem once it is buried.
        if (bed > -60 && s.underVoice && lift < -6) checks.push(`WARN ${s.moment} at ${hit.toFixed(2)}s (${s.id}) is buried ${(-lift).toFixed(1)} dB under the voice: drop it or move the moment to a pause`);
        else if (bed > -60 && !s.underVoice && lift < 2) checks.push(`WARN ${s.moment} at ${hit.toFixed(2)}s (${s.id}) stands only ${lift.toFixed(1)} dB over the mix: it may be masked`);
      }
    }
    if (!p.audio) checks.push('WARN no audio track');
    if (!checks.some((x) => x.startsWith('WARN'))) checks.push('no warnings');

    const text = [
      `${label}: ${p.width}x${p.height} ${p.fps} fps, ${p.duration.toFixed(2)} s`,
      `frames at ${times.map((t) => `${t}s`).join(', ')} (white ticks on the waveform); cyan = sound effect, orange = logo sting, magenta = riser`,
      '', 'Checks:', ...checks.map((x) => `- ${x}`),
      '', 'Sound sheet:', ...sheet.map((x) => `- ${x}`),
      '', 'Look for: text inside the safe zone (nothing in the top 240 px or bottom 340 px of a vertical frame), captions readable and in the lower third, the end card clean.',
    ].join('\n');
    return { image, text, file };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
