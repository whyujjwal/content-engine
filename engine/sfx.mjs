// Turn a template's cue moments into placed SFX Kit sounds, following the kit's rule:
// start each sound at (moment - sync.at). The brand's sound.sfx sets how many fire
// ('full' every cue, 'subtle' only the structural ones, 'off' none) and style.energy
// picks soft/medium/hard variants.
import fs from 'node:fs';
import path from 'node:path';
import { SFX_KIT, readJson } from './util.mjs';

let cache;
export function kit() {
  if (cache !== undefined) return cache;
  const file = path.join(SFX_KIT, 'sounds.json');
  cache = fs.existsSync(file) ? Object.fromEntries(readJson(file).sounds.map((s) => [s.id, s])) : null;
  return cache;
}

const BY_ENERGY = {
  calm: { 'text-in': 'pop-small-in', land: 'impact-light-soft', slide: 'whoosh-medium-soft', count: 'data-countup-medium', success: 'notification-success-soft', sting: 'sting-minimal-short' },
  balanced: { 'text-in': 'pop-medium-in', land: 'impact-light-firm', slide: 'whoosh-medium-soft', count: 'data-countup-medium', success: 'notification-success-clear', sting: 'sting-warm-short' },
  punchy: { 'text-in': 'pop-large-in', land: 'impact-light-hard', slide: 'whoosh-medium-medium', count: 'data-countup-medium', success: 'notification-success-fanfare', sting: 'sting-bold-short' },
};
// 'subtle' keeps the cues that mark structure and drops the decorative ones.
const SUBTLE = new Set(['logo', 'count', 'land', 'step-1', 'step-2', 'step-3', 'step-4', 'step-5']);

/** @returns {{src:string, start:number, volume:number, id:string}[]} src is served under /sfx-kit/ */
export function placeCues(cues, brand) {
  const k = kit();
  const mode = brand.sound?.sfx ?? 'subtle';
  if (!k || mode === 'off') return [];
  const table = BY_ENERGY[brand.style?.energy ?? 'balanced'];
  const out = [];
  for (const { at, moment } of cues) {
    if (mode === 'subtle' && !SUBTLE.has(moment)) continue;
    let id;
    if (moment === 'logo') id = brand.sound?.sting ?? table.sting;
    else if (moment.startsWith('step-')) id = `tone-step-${Math.min(5, Number(moment.slice(5)))}`;
    else if (moment === 'count') id = table.count;
    else id = table[moment];
    const s = id && k[id];
    if (!s) continue;
    const start = Math.max(0, at - (s.sync?.at ?? 0));
    // land after a count: the kit pairs data-countup with data-number-land
    if (moment === 'land' && cues.some((c) => c.moment === 'count')) {
      const land = k['data-number-land'];
      if (land) { out.push({ id: land.id, src: `sfx-kit/${land.file}`, start: Math.max(0, at - land.sync.at), volume: 0.8 }); continue; }
    }
    out.push({ id, src: `sfx-kit/${s.file}`, start, volume: moment === 'logo' ? 0.9 : 0.7 });
  }
  return out;
}
