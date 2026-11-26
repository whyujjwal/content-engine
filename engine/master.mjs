// Mastering: bring a finished video's audio to social-platform loudness. Shared by template
// renders (engine/render.mjs) and sound design for any video (engine/auto-sound.mjs).
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';

const ffmpegErr = (args) => spawnSync('ffmpeg', ['-hide_banner', ...args], { encoding: 'utf8', maxBuffer: 64 << 20 }).stderr ?? '';

/**
 * Bring the mix to social-platform loudness (-14 LUFS integrated, -1.5 dBTP). Measure first, then
 * apply the gain linearly (two-pass loudnorm, so short pieces are not pumped). When that gain would
 * push a transient past the ceiling (sparse mixes: a few hits and silence), the gain goes through
 * a 4x-oversampled peak limiter instead, so the piece still reaches -14. Video is copied as is.
 */
export function normaliseLoudness(file) {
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

