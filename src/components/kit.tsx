// Shared building blocks. Everything reads colours, type and motion speed from the
// brand, so a new brand pack restyles every template without code changes.
import React from 'react';
import { AbsoluteFill, Img, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { useBrand, fitSize } from '../brand';

export const useT = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return frame / fps;
};

/** 0→1 spring that starts at `start` seconds. */
export const useEnter = (start: number, damping = 18) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { speed } = useBrand();
  return spring({ frame: frame - start * fps, fps, config: { damping, mass: 0.8 / speed, stiffness: 140 * speed } });
};

export const fade = (t: number, a: number, b: number) => interpolate(t, [a, b], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

export const Background: React.FC<{ tone?: 'base' | 'primary' | 'surface' }> = ({ tone = 'base' }) => {
  const { brand, u } = useBrand();
  const t = useT();
  const bg = tone === 'primary' ? brand.colors.primary : tone === 'surface' ? brand.colors.surface : brand.colors.background;
  const ink = tone === 'primary' ? brand.colors.onPrimary : brand.colors.text;
  const tex = brand.style.texture;
  return (
    <AbsoluteFill style={{ background: bg }}>
      {tex === 'grid' && <AbsoluteFill style={{ opacity: 0.08, backgroundImage: `linear-gradient(${ink} 1px, transparent 1px), linear-gradient(90deg, ${ink} 1px, transparent 1px)`, backgroundSize: `${90 * u}px ${90 * u}px`, backgroundPosition: `0 ${t * 12 * u}px` }} />}
      {tex === 'dots' && <AbsoluteFill style={{ opacity: 0.12, backgroundImage: `radial-gradient(${ink} ${2.2 * u}px, transparent ${2.6 * u}px)`, backgroundSize: `${48 * u}px ${48 * u}px` }} />}
      {tex === 'grain' && <AbsoluteFill style={{ opacity: brand.style.mode === 'dark' ? 0.1 : 0.16, mixBlendMode: brand.style.mode === 'dark' ? 'screen' : 'multiply', backgroundImage: `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' seed='${Math.floor(t * 12) % 8}'/><feColorMatrix values='0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0.9 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>")`, backgroundSize: `${240 * u}px` }} />}
      {brand.gradient && tone === 'base' && (
        <AbsoluteFill style={{ opacity: brand.style.mode === 'dark' ? 0.28 : 0.14, background: brand.gradient, maskImage: 'radial-gradient(ellipse 70% 45% at 50% 0%, black, transparent)', WebkitMaskImage: 'radial-gradient(ellipse 70% 45% at 50% 0%, black, transparent)' }} />
      )}
    </AbsoluteFill>
  );
};

/** Words rise in one by one. */
export const Kinetic: React.FC<{ text: string; start: number; size: number; color?: string; align?: 'center' | 'left'; per?: number; weight?: number; font?: 'display' | 'body'; fit?: number }> = ({ text, start, size, color, align = 'center', per = 0.12, weight = 800, font = 'display', fit = 24 }) => {
  const { brand, display, body, u } = useBrand();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const fs = fitSize(text, size, fit) * u;
  return (
    <div style={{ fontFamily: font === 'display' ? display : body, fontSize: fs, fontWeight: weight, lineHeight: 1.05, letterSpacing: '-0.02em', color: color ?? brand.colors.text, textAlign: align, display: 'flex', flexWrap: 'wrap', justifyContent: align === 'center' ? 'center' : 'flex-start', gap: `0 ${fs * 0.26}px` }}>
      {text.split(/\s+/).filter(Boolean).reduce<{ out: { w: string; hi: boolean }[]; on: boolean }>((acc, tok) => {
        // *word* highlights; the marker may sit inside punctuation: "*cortado*." or "(*now*)"
        const opens = /^[^\w*]*\*/.test(tok);
        const closes = /\*[^\w*]*$/.test(tok);
        const hi = acc.on || opens;
        acc.out.push({ w: tok.replace(/\*/g, ''), hi });
        acc.on = hi && !closes;
        return acc;
      }, { out: [], on: false }).out.map(({ w, hi }, i) => {
        const s = spring({ frame: frame - (start + i * per) * fps, fps, config: { damping: 16, stiffness: 160 } });
        const hiStyle = hi ? (brand.gradient ? { background: brand.gradient, WebkitBackgroundClip: 'text', color: 'transparent' } : { color: brand.colors.primary }) : {};
        return <span key={i} style={{ display: 'inline-block', opacity: s, transform: `translateY(${(1 - s) * fs * 0.45}px) scale(${0.92 + 0.08 * s})`, ...hiStyle }}>{w}</span>;
      })}
    </div>
  );
};

export const Logo: React.FC<{ height: number; onColor?: string }> = ({ height, onColor }) => {
  const { brand, asset, display, u } = useBrand();
  if (brand.logo) return <Img src={asset(brand.logo)!} style={{ height: height * u, width: 'auto', objectFit: 'contain', borderRadius: brand.style.radius * 0.4 * u }} />;
  return <div style={{ fontFamily: display, fontWeight: 800, fontSize: height * 0.62 * u, letterSpacing: '-0.03em', color: onColor ?? brand.colors.text }}>{brand.name}</div>;
};

/** The closing card every template shares: logo, CTA button, link/badges. */
export const EndCard: React.FC<{ start: number; cta?: string }> = ({ start, cta }) => {
  const { brand, body, display, u, landscape } = useBrand();
  const t = useT();
  const a = useEnter(start);
  const b = useEnter(start + 0.35);
  const c = useEnter(start + 0.6);
  if (t < start - 0.05) return null;
  const label = cta ?? brand.cta?.default ?? (brand.website ? `Visit ${brand.website}` : brand.name);
  const wipe = interpolate(t, [start - 0.05, start + 0.35], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill style={{ clipPath: `circle(${wipe * 150}% at 50% 100%)` }}>
      <Background tone="base" />
      <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', flexDirection: 'column', gap: 54 * u, padding: 80 * u }}>
        <div style={{ transform: `scale(${0.8 + 0.2 * a})`, opacity: a }}><Logo height={landscape ? 170 : 210} /></div>
        {brand.tagline && <div style={{ fontFamily: body, fontSize: 38 * u, color: brand.colors.muted ?? brand.colors.text, opacity: b, textAlign: 'center', maxWidth: 820 * u }}>{brand.tagline}</div>}
        <div style={{ opacity: c, transform: `translateY(${(1 - c) * 30 * u}px)`, background: brand.gradient ?? brand.colors.primary, color: brand.colors.onPrimary, fontFamily: display, fontWeight: 800, fontSize: fitSize(label, 50, 22) * u, padding: `${26 * u}px ${54 * u}px`, borderRadius: Math.max(14, brand.style.radius) * u * 1.4, textAlign: 'center' }}>{label}</div>
        {(brand.cta?.badges?.length || brand.cta?.url || brand.website) && (
          <div style={{ opacity: c, fontFamily: body, fontSize: 30 * u, color: brand.colors.muted ?? brand.colors.text, letterSpacing: '0.02em', textAlign: 'center' }}>
            {brand.cta?.badges?.length ? brand.cta.badges.join('  ·  ') : (brand.cta?.url ?? brand.website)}
          </div>
        )}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

export const Pill: React.FC<{ children: React.ReactNode; opacity?: number }> = ({ children, opacity = 1 }) => {
  const { brand, body, u } = useBrand();
  return <div style={{ opacity, display: 'inline-block', fontFamily: body, fontWeight: 700, fontSize: 28 * u, letterSpacing: '0.12em', textTransform: 'uppercase', color: brand.colors.accent, border: `${3 * u}px solid ${brand.colors.accent}`, padding: `${10 * u}px ${24 * u}px`, borderRadius: 999 }}>{children}</div>;
};

/** Small logo/wordmark pinned top-left while the main beat plays. */
export const Corner: React.FC<{ until: number }> = ({ until }) => {
  const { u } = useBrand();
  const t = useT();
  const o = fade(t, 0.1, 0.5) * (1 - fade(t, until - 0.4, until));
  const { portrait } = useBrand();
  // Vertical: below the platforms' top bar (status + "Reels"/"Following" tabs).
  return <div style={{ position: 'absolute', top: (portrait ? 150 : 70) * u, left: 80 * u, opacity: o }}><Logo height={84} /></div>;
};

/**
 * Word-timed captions of the voiceover: short phrases (≤3 words / ≤20 chars), the spoken word
 * lit in the brand colour, placed in the platform-safe lower third (above Reels/TikTok UI).
 */
export const Captions: React.FC<{ words: { text: string; start: number; end: number }[]; until: number }> = ({ words, until }) => {
  const { brand, display, u, portrait, landscape } = useBrand();
  const t = useT();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (t >= until - 0.05) return null;
  const phrases: { text: string; start: number; end: number }[][] = [];
  for (const w of words) {
    const cur = phrases.at(-1);
    const len = cur ? cur.reduce((a, x) => a + x.text.length + 1, 0) : 0;
    const gap = cur ? w.start - cur.at(-1)!.end : 0;
    if (!cur || cur.length >= 3 || len + w.text.length > 20 || gap > 0.45 || /[.!?]$/.test(cur.at(-1)!.text)) phrases.push([w]);
    else cur.push(w);
  }
  const i = phrases.findIndex((p, k) => t >= p[0].start - 0.05 && t < (phrases[k + 1]?.[0].start ?? p.at(-1)!.end + 0.6) - 0.05);
  if (i < 0) return null;
  const p = phrases[i];
  const s = spring({ frame: frame - Math.round((p[0].start - 0.05) * fps), fps, config: { damping: 14, stiffness: 220 } });
  const size = (landscape ? 58 : 70) * u;
  const hi = brand.gradient ? { background: brand.gradient, WebkitBackgroundClip: 'text', color: 'transparent' } : { color: brand.colors.primary };
  return (
    <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'center', paddingBottom: (portrait ? 430 : landscape ? 110 : 170) * u, pointerEvents: 'none' }}>
      <div style={{ transform: `scale(${0.85 + 0.15 * s}) translateY(${(1 - s) * 18 * u}px)`, opacity: s, background: brand.style.mode === 'dark' ? 'rgba(10,10,15,0.72)' : 'rgba(255,255,255,0.86)', borderRadius: 18 * u, padding: `${14 * u}px ${30 * u}px`, display: 'flex', gap: `0 ${size * 0.28}px`, maxWidth: '86%', flexWrap: 'wrap', justifyContent: 'center', boxShadow: `0 ${8 * u}px ${30 * u}px rgba(0,0,0,0.12)` }}>
        {p.map((w, k) => {
          const on = t >= w.start - 0.03 && t < w.end + 0.08;
          return <span key={k} style={{ fontFamily: display, fontWeight: 800, fontSize: size, lineHeight: 1.1, letterSpacing: '-0.01em', ...(on ? hi : { color: brand.colors.text }) }}>{w.text}</span>;
        })}
      </div>
    </AbsoluteFill>
  );
};
