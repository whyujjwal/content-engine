// The sound designer: turns the moments a video has (typed cues) into a placed, levelled,
// explainable set of sounds, using media-studio's unified sound index (`ms sounds build`).
//
// Rules, in order:
//  1. Palette: per video, one family of sounds per moment type, picked from the index by the
//     brand's mood and energy (so a video sounds like one piece, and a brand sounds like itself).
//  2. Variation: repeated moments rotate through 2-3 close siblings (no machine-gun repeats);
//     the choice is seeded by the content id, so a re-render sounds the same.
//  3. Sync: every sound starts at (moment - sync_at), so its designed hit lands on the frame.
//  4. Fit: moves (slides, count-ups, risers) get a sound whose fits_seconds covers the move;
//     sounds far shorter than the move are not considered.
//  5. Priority and density: cues within 0.12 s of a stronger cue are dropped; a riser owns its
//     span (no other moves inside it); at most N sounds start in any 1 s (full 4, subtle 2);
//     'subtle' keeps only structural cues.
//     Under narration, minor (weight 1) non-structural hits are left out.
//  6. Level: each sound is gain-matched from its measured loudness (loudest 150 ms, LUFS) to a
//     target by role and intensity, then lowered by its under_voiceover_db under narration.
//  7. Music: the bed ducks under narration and dips around the end-card sting.
import fs from 'node:fs';
import path from 'node:path';
import { MEDIA_STUDIO } from './util.mjs';

const INDEX = path.join(MEDIA_STUDIO, 'models', 'sound-index', 'index.json');
let cached;
export function soundIndex() {
  if (cached !== undefined) return cached;
  cached = fs.existsSync(INDEX) ? JSON.parse(fs.readFileSync(INDEX, 'utf8')) : null;
  return cached;
}

// Role of each moment: priority (higher wins collisions) and target level, as the loudest
// 150 ms K-weighted (LUFS, the SFX Kit's level.lufs scale; index field measured.lufs150).
// Targets sit a few dB over a music bed at its usual 0.35 volume; the whole mix is then
// normalised to -14 LUFS, so only these relative levels matter. Intensity shifts them by ±2 dB
// so a soft and a hard take of the same moment still sound different.
const ROLE = {
  'logo-sting': { p: 5, target: -19, structural: true },
  'title-slam': { p: 4, target: -18, structural: true },
  'number-land': { p: 4, target: -18, structural: true },
  // A count-up should sound like one, and stop when the number lands (trimmed, short fade).
  'count-up': { p: 3, target: -24, structural: true, move: true, hint: /count|tally|statistic/i, trimToMove: true },
  'list-step': { p: 3, target: -21, structural: true },
  transition: { p: 3, target: -20, structural: true, move: true },
  'build-up': { p: 3, target: -22, structural: true, move: true },
  impact: { p: 2, target: -20 },
  slide: { p: 2, target: -21, move: true },
  highlight: { p: 2, target: -22 },
  'text-in': { p: 1, target: -23 },
  'element-out': { p: 1, target: -24 },
  click: { p: 1, target: -23 },
};
const INTENSITY_DB = { soft: -2, medium: 0, hard: 2 };
// The index's own loudness for a sound (falls back to the older RMS measure, ~3.4 dB lower).
const levelOf = (s) => s.measured?.lufs150 ?? (s.measured?.loud150_db ?? -23.4) + 3.4;
const INTENSITY = { calm: 'soft', balanced: 'medium', punchy: 'hard' };
const SOFTER = { hard: 'medium', medium: 'soft', soft: 'soft' };

function rng(seedText) {
  let h = 2166136261;
  for (const c of String(seedText)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296;
}

const words = (s) => String(s ?? '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

/** Score candidates for one moment, honouring brand mood/intensity and move length. */
// When a moment has few sounds made for it, borrow from a close relative.
const FALLBACK = { 'number-land': 'impact', 'title-slam': 'impact', 'count-up': 'tech', 'list-step': 'text-in', transition: 'slide', 'element-out': 'slide' };

function candidates(index, { moment, intensity, mood, dur, prefer }) {
  const role = ROLE[moment] ?? {};
  const usable = (s) => !s.loop && s.duration && s.duration < 6;
  let pool = index.sounds.filter((s) => usable(s) && (s.primary ?? s.moments[0]) === moment);
  if (pool.length < 3 && FALLBACK[moment]) pool = pool.concat(index.sounds.filter((s) => usable(s) && (s.primary ?? s.moments[0]) === FALLBACK[moment]));
  if (pool.length < 3) pool = pool.concat(index.sounds.filter((s) => usable(s) && s.moments.includes(moment) && !pool.includes(s)));
  // A move needs a sound that lasts: drop anything far shorter than the move when others remain.
  if (dur) {
    const long = pool.filter((s) => s.duration >= 0.4 * dur);
    if (long.length >= 2) pool = long;
  }
  return pool
    .map((s) => {
      let score = (s.primary ?? s.moments[0]) === moment ? 6 : 2;
      score += s.intensity === intensity ? 3 : s.intensity === SOFTER[intensity] || SOFTER[s.intensity] === intensity ? 1 : -2;
      if (mood && s.moods?.includes(mood)) score += 2.5;
      if (dur) {
        // Fit: inside the sound's designed range is best; outside, the penalty grows with distance.
        const [lo, hi0] = s.fits_seconds ?? [s.duration * 0.8, s.duration * 1.2];
        const hi = role.trimToMove ? Infinity : hi0; // longer is fine when it gets trimmed
        score += dur >= lo && dur <= hi ? 3 : -Math.min(5, 4 * Math.abs(Math.log(dur / (dur < lo ? lo : hi))));
      }
      if (role.hint && role.hint.test(`${s.id} ${s.name ?? ''} ${s.description ?? ''} ${(s.use_for ?? []).join(' ')}`)) score += 2;
      if (s.source === 'sfx-kit') score += 1.5;
      if (s.source === 'sfx-synth') score -= 2;
      if (prefer && s.id === prefer) score += 20;
      if ((s.avoid_for || []).some((a) => /speech|voice/i.test(a))) score -= 0.5;
      return { s, score };
    })
    .sort((a, b) => b.score - a.score);
}

/** Siblings: the best candidate plus close relatives (same source and category, similar length). */
function family(cands, n = 3) {
  if (!cands.length) return [];
  const lead = cands[0].s;
  const sib = cands.filter(({ s }) => s.source === lead.source && s.category === lead.category && Math.abs(s.duration - lead.duration) < Math.max(0.15, lead.duration * 0.6));
  return (sib.length ? sib : cands).slice(0, n).map((c) => c.s);
}

const dbToGain = (db) => Math.pow(10, db / 20);

/**
 * @param cues      [{ at, moment, dur?, weight?, note? }]  (from the template registry)
 * @param brand     resolved brand
 * @param duration  video length in seconds
 * @param seed      stable seed (content id)
 * @param voice     where speech plays: { start, end }, an array of them, or null
 * @returns { sfx: [{id, src, start, volume, trim, moment, reason}], music: {ducks:[{at, dur, db}]}, sheet: string[] }
 */
export function designSound({ cues, brand, duration, seed, voice }) {
  const spans = (Array.isArray(voice) ? voice : voice ? [voice] : []).filter((v) => v.end > v.start);
  const inVoice = (t) => spans.some((v) => t >= v.start && t <= v.end);
  const voiceOverlap = (a, b) => spans.reduce((sum, v) => sum + Math.max(0, Math.min(b, v.end) - Math.max(a, v.start)), 0);
  const index = soundIndex();
  const mode = brand.sound?.sfx ?? 'subtle';
  const sheet = [];
  if (!index) return { sfx: [], music: { ducks: [] }, sheet: ['no sound index: run `ms sounds build` in media-studio'] };
  if (mode === 'off') return { sfx: [], music: { ducks: [] }, sheet: ['brand sound.sfx is off'] };
  const energy = brand.style?.energy ?? 'balanced';
  const intensity = INTENSITY[energy];
  const mood = brand.sound?.mood ?? (energy === 'calm' ? 'calm' : brand.style?.mode === 'dark' ? 'tech' : energy === 'punchy' ? 'playful' : undefined);
  const rand = rng(seed);

  // Optional riser into the end card for punchy brands, when there is room.
  const logo = cues.find((c) => c.moment === 'logo-sting');
  const all = [...cues];
  if (logo && energy === 'punchy' && !cues.some((c) => c.moment === 'build-up') && logo.at > 2.5) all.push({ at: logo.at, moment: 'build-up', dur: 1, weight: 2, note: 'riser into the end card' });

  // 1-2. Palette + variation.
  const palette = new Map();
  const pick = (c) => {
    const key = `${c.moment}|${c.dur ? Math.round(c.dur * 4) / 4 : ''}`;
    if (!palette.has(key)) {
      const want = (c.weight ?? 2) <= 1 ? SOFTER[intensity] : intensity;
      const prefer = c.moment === 'logo-sting' ? brand.sound?.sting && `kit:${brand.sound.sting.replace(/^kit:/, '')}` : undefined;
      const fam = c.moment === 'list-step' ? [] : family(candidates(index, { moment: c.moment, intensity: want, mood, dur: c.dur, prefer }));
      palette.set(key, { fam, used: 0 });
    }
    const p = palette.get(key);
    if (c.moment === 'list-step') {
      const n = Math.min(5, Math.max(1, c.step ?? 1));
      return index.sounds.find((s) => s.id === `kit:tone-step-${n}`) ?? family(candidates(index, { moment: 'list-step', intensity, mood }))[0];
    }
    if (!p.fam.length) return null;
    const s = p.used === 0 ? p.fam[0] : p.fam[Math.floor(rand() * p.fam.length)];
    p.used += 1;
    return s;
  };

  // 3-4. Place every cue.
  let placed = [];
  for (const c of all.sort((a, b) => a.at - b.at)) {
    const role = ROLE[c.moment] ?? { p: 1, target: -22 };
    if (mode === 'subtle' && !role.structural) { sheet.push(`${c.at.toFixed(2)}s ${c.moment}: skipped (brand sfx subtle)`); continue; }
    if (!role.structural && (c.weight ?? 2) <= 1 && inVoice(c.at)) { sheet.push(`${c.at.toFixed(2)}s ${c.moment}: skipped (minor hit mid-narration: the voice carries the rhythm)`); continue; }
    const s = pick(c);
    if (!s) { sheet.push(`${c.at.toFixed(2)}s ${c.moment}: no suitable sound in the index`); continue; }
    const start = c.at - (s.sync_at ?? 0);
    if (start < 0 && c.moment !== 'build-up') { /* starts before 0: keep, clipped */ }
    placed.push({ c, s, start: Math.max(0, start), sync: c.at, p: role.p + (c.weight ?? 2) * 0.1, role });
  }

  // 5. Collisions and density.
  placed.sort((a, b) => b.p - a.p);
  const kept = [];
  const cap = mode === 'full' ? 4 : 2;
  for (const x of placed) {
    const clash = kept.find((k) => Math.abs(k.sync - x.sync) < 0.12 && !(k.c.moment === 'number-land' && x.c.moment === 'count-up') && !(x.c.moment === 'build-up' || k.c.moment === 'build-up'));
    if (clash) { sheet.push(`${x.sync.toFixed(2)}s ${x.c.moment}: dropped, collides with ${clash.c.moment} at ${clash.sync.toFixed(2)}s`); continue; }
    // A riser owns its span: other moves (whooshes, slides) inside it would blur the build.
    const riser = kept.find((k) => k.c.moment === 'build-up' && x.c.moment !== 'build-up' && x.role.move && x.sync >= k.start && x.sync < k.sync);
    if (riser) { sheet.push(`${x.sync.toFixed(2)}s ${x.c.moment}: dropped, inside the riser (${riser.start.toFixed(2)}-${riser.sync.toFixed(2)}s)`); continue; }
    const busy = kept.filter((k) => Math.abs(k.start - x.start) < 0.5).length;
    if (busy >= cap) { sheet.push(`${x.sync.toFixed(2)}s ${x.c.moment}: dropped, density cap (${cap}/s)`); continue; }
    kept.push(x);
  }

  // 6. Levels.
  const sfx = kept.sort((a, b) => a.start - b.start).map(({ c, s, start, role }) => {
    const target = role.target + (INTENSITY_DB[s.intensity] ?? 0);
    let db = Math.max(-14, Math.min(6, target - levelOf(s)));
    if ((c.weight ?? 2) <= 1) db -= 2;
    // Under the voice when the sound's lead-in and hit overlap narration by more than 0.15 s.
    const underVoice = voiceOverlap(start, c.at + 0.1) > 0.15;
    if (underVoice) db += s.under_voiceover_db ?? -5;
    let trim = Math.max(0.05, Math.min(s.duration, duration - start));
    let fadeOut;
    if (role.trimToMove && c.dur && trim > c.dur + (s.sync_at ?? 0) + 0.05) { trim = c.dur + (s.sync_at ?? 0) + 0.05; fadeOut = 0.08; }
    const reason = `${c.moment}${c.note ? ` (${c.note})` : ''} at ${c.at.toFixed(2)}s → ${s.id} [${s.intensity}/${s.character}${s.moods?.length ? `, ${s.moods.slice(0, 2).join('/')}` : ''}], starts ${start.toFixed(2)}s so its ${s.sync_meets ?? 'hit'} (${(s.sync_at ?? 0).toFixed(2)}s in) lands on the moment, ${db >= 0 ? '+' : ''}${db.toFixed(1)} dB${underVoice ? ' incl. voice duck' : ''}${fadeOut ? `, trimmed to ${trim.toFixed(2)}s (stops on the land)` : ''}`;
    sheet.push(reason);
    return { id: s.id, src: `ms/${s.file}`, start: +start.toFixed(3), sync: +(c.at - start).toFixed(3), volume: +dbToGain(db).toFixed(3), trim: +trim.toFixed(3), ...(fadeOut ? { fadeOut } : {}), ...(underVoice ? { underVoice: true } : {}), moment: c.moment, reason };
  });

  // 7. Music ducks: under the sting (and any title slam) for its first second.
  const ducks = sfx.filter((x) => ['logo-sting', 'title-slam'].includes(x.moment)).map((x) => ({ at: x.start, dur: 1.2, db: -6 }));
  sheet.sort();
  return { sfx, music: { ducks }, sheet };
}
