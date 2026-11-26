import React from 'react';
import { AbsoluteFill, Img, interpolate } from 'remotion';
import { useBrand, fitSize } from '../brand';
import { Background, Corner, EndCard, Kinetic, Pill, fade, useEnter, useT } from '../components/kit';
import { endCardStart } from '../../engine/templates.mjs';

type P = { props: Record<string, any> };

// Safe zones: in 9:16 the platforms cover roughly the top 12% (tabs) and bottom 20% (caption,
// buttons) and the right edge (like/comment rail), so content sits in the middle band.
const Frame: React.FC<{ children: React.ReactNode; pad?: number }> = ({ children, pad = 90 }) => {
  const { u, landscape, portrait } = useBrand();
  const v = portrait ? { top: 240, bottom: 340, left: pad, right: pad + 40 } : { top: pad, bottom: pad, left: landscape ? pad * 2 : pad, right: landscape ? pad * 2 : pad };
  return <AbsoluteFill style={{ padding: `${v.top * u}px ${v.right * u}px ${v.bottom * u}px ${v.left * u}px`, justifyContent: 'center', alignItems: 'center', flexDirection: 'column' }}>{children}</AbsoluteFill>;
};

// ---------- hook ----------
export const Hook: React.FC<P> = ({ props }) => {
  const { brand, body, u } = useBrand();
  const t = useT();
  const end = endCardStart('hook', props);
  const sub = useEnter(2.4);
  const out = 1 - fade(t, 2.15, 2.45) * (props.subhook ? 0.65 : 0);
  return (
    <AbsoluteFill>
      <Background />
      <Frame>
        <div style={{ opacity: out, transform: `translateY(${(props.subhook ? -fade(t, 2.15, 2.6) * 120 : 0) * u}px)` }}>
          <Kinetic text={props.hook} start={0.25} size={128} fit={22} />
        </div>
        {props.subhook && (
          <div style={{ marginTop: 60 * u, opacity: sub, transform: `translateY(${(1 - sub) * 60 * u}px)`, fontFamily: body, fontWeight: 600, fontSize: fitSize(props.subhook, 64, 30) * u, color: brand.colors.primary, textAlign: 'center', lineHeight: 1.2 }}>
            {props.subhook}
          </div>
        )}
      </Frame>
      <Corner until={end} />
      <EndCard start={end} cta={props.cta} />
    </AbsoluteFill>
  );
};

// ---------- spotlight ----------
export const Spotlight: React.FC<P> = ({ props }) => {
  const { brand, asset, display, body, u, landscape } = useBrand();
  const t = useT();
  const end = endCardStart('spotlight', props);
  const item = props.itemId ? brand.items.find((i) => i.id === props.itemId) : props.item;
  const enter = useEnter(2.4, 22);
  const name = useEnter(3.2);
  const desc = useEnter(3.6);
  const slide = interpolate(enter, [0, 1], [100, 0]);
  const zoom = 1.04 + 0.08 * fade(t, 2.4, end);
  const img = asset(item?.image);
  return (
    <AbsoluteFill>
      <Background />
      {t < 2.6 && <Frame><Kinetic text={props.hook} start={0.25} size={120} fit={20} /></Frame>}
      {t >= 2.3 && (
        <AbsoluteFill style={{ transform: `translateY(${slide}%)`, background: brand.colors.surface, flexDirection: landscape ? 'row' : 'column' }}>
          <div style={{ flex: landscape ? 1.2 : 1.7, overflow: 'hidden', position: 'relative', background: brand.gradient ?? brand.colors.primary }}>
            {img ? <Img src={img} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${zoom})` }} />
              : <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}><div style={{ fontFamily: display, fontWeight: 800, fontSize: 220 * u, color: brand.colors.onPrimary, opacity: 0.9 }}>{(item?.name ?? '?').slice(0, 1)}</div></AbsoluteFill>}
          </div>
          <div style={{ flex: 1, padding: `${70 * u}px ${80 * u}px`, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 26 * u }}>
            {item?.tag && <div><Pill opacity={name}>{item.tag}</Pill></div>}
            <div style={{ opacity: name, transform: `translateY(${(1 - name) * 40 * u}px)`, fontFamily: display, fontWeight: 800, fontSize: fitSize(item?.name ?? '', 108, 16) * u, lineHeight: 1.02, color: brand.colors.text, letterSpacing: '-0.02em' }}>{item?.name}</div>
            {item?.description && <div style={{ opacity: desc, transform: `translateY(${(1 - desc) * 30 * u}px)`, fontFamily: body, fontSize: fitSize(item.description, 44, 60) * u, lineHeight: 1.3, color: brand.colors.muted ?? brand.colors.text }}>{item.description}</div>}
          </div>
        </AbsoluteFill>
      )}
      <Corner until={2.5} />
      <EndCard start={end} cta={props.cta} />
    </AbsoluteFill>
  );
};

// ---------- steps ----------
const Step: React.FC<{ i: number; step: { title: string; body?: string }; start: number }> = ({ i, step, start }) => {
  const { brand, display, body, u, speed } = useBrand();
  const t = useT();
  const s = useEnter(start);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 36 * u, opacity: s, transform: `translateX(${(1 - s) * -80 * u}px)` }}>
      <div style={{ flex: 'none', width: 112 * u, height: 112 * u, borderRadius: Math.min(56, brand.style.radius * 1.6) * u, background: brand.gradient ?? brand.colors.primary, color: brand.colors.onPrimary, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: display, fontWeight: 800, fontSize: 58 * u, transform: `scale(${0.6 + 0.4 * s})` }}>{i + 1}</div>
      <div>
        <div style={{ fontFamily: display, fontWeight: 800, fontSize: fitSize(step.title, 62, 18) * u, color: brand.colors.text, lineHeight: 1.05 }}>{step.title}</div>
        {step.body && <div style={{ fontFamily: body, fontSize: fitSize(step.body, 38, 50) * u, color: brand.colors.muted ?? brand.colors.text, marginTop: 10 * u, lineHeight: 1.25, opacity: fade(t, start + 0.25 / speed, start + 0.6 / speed) }}>{step.body}</div>}
      </div>
    </div>
  );
};

export const Steps: React.FC<P> = ({ props }) => {
  const { u, landscape } = useBrand();
  const end = endCardStart('steps', props);
  const steps: { title: string; body?: string }[] = props.steps;
  return (
    <AbsoluteFill>
      <Background />
      <Frame>
        <div style={{ width: landscape ? 'auto' : '100%', display: 'flex', flexDirection: 'column', gap: (landscape ? 34 : 56) * u }}>
          <Kinetic text={props.title} start={0.2} size={104} fit={18} align="left" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: (landscape ? 26 : 44) * u, marginTop: 20 * u }}>
            {steps.map((s, i) => <Step key={i} i={i} step={s} start={2 + i * 2.2} />)}
          </div>
        </div>
      </Frame>
      <Corner until={end} />
      <EndCard start={end} cta={props.cta} />
    </AbsoluteFill>
  );
};

// ---------- stat ----------
export const Stat: React.FC<P> = ({ props }) => {
  const { brand, display, body, u } = useBrand();
  const t = useT();
  const end = endCardStart('stat', props);
  const p = interpolate(t, [0.3, 1.9], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: (x) => 1 - Math.pow(1 - x, 3) });
  const n = (props.value * p).toLocaleString('en-IN', { minimumFractionDigits: props.decimals ?? 0, maximumFractionDigits: props.decimals ?? 0 });
  const land = useEnter(1.9, 10);
  const label = useEnter(2.1);
  const ctx = useEnter(3.4);
  const text = `${props.prefix ?? ''}${n}${props.suffix ?? ''}`;
  return (
    <AbsoluteFill>
      <Background />
      <Frame>
        <div style={{ fontFamily: display, fontWeight: 800, fontSize: fitSize(text, 300, 6) * u, lineHeight: 1, letterSpacing: '-0.04em', color: brand.colors.primary, transform: `scale(${1 + 0.06 * Math.sin(land * Math.PI)})`, fontVariantNumeric: 'tabular-nums' }}>
          {brand.gradient ? <span style={{ background: brand.gradient, WebkitBackgroundClip: 'text', color: 'transparent' }}>{text}</span> : text}
        </div>
        <div style={{ marginTop: 30 * u, opacity: label, transform: `translateY(${(1 - label) * 30 * u}px)`, fontFamily: display, fontWeight: 700, fontSize: fitSize(props.label, 64, 24) * u, color: brand.colors.text, textAlign: 'center' }}>{props.label}</div>
        {props.context && <div style={{ marginTop: 40 * u, opacity: ctx, fontFamily: body, fontSize: fitSize(props.context, 42, 50) * u, color: brand.colors.muted ?? brand.colors.text, textAlign: 'center', maxWidth: 860 * u, lineHeight: 1.3 }}>{props.context}</div>}
      </Frame>
      <Corner until={end} />
      <EndCard start={end} cta={props.cta} />
    </AbsoluteFill>
  );
};

// ---------- quote ----------
export const Quote: React.FC<P> = ({ props }) => {
  const { brand, display, body, u } = useBrand();
  const end = endCardStart('quote', props);
  const mark = useEnter(0.1);
  const who = useEnter(1.6 + Math.min(5, props.quote.length / 30) * 0.6);
  return (
    <AbsoluteFill>
      <Background />
      <Frame>
        <div style={{ width: '100%' }}>
          <div style={{ fontFamily: display, fontWeight: 800, fontSize: 260 * u, lineHeight: 0.6, color: brand.colors.accent, opacity: mark, transform: `scale(${0.6 + 0.4 * mark})`, transformOrigin: 'left' }}>“</div>
          <Kinetic text={props.quote} start={0.3} size={76} fit={60} align="left" weight={700} per={0.06} />
          <div style={{ marginTop: 56 * u, opacity: who, transform: `translateY(${(1 - who) * 24 * u}px)` }}>
            <div style={{ fontFamily: display, fontWeight: 800, fontSize: 46 * u, color: brand.colors.primary }}>{props.author}</div>
            {props.role && <div style={{ fontFamily: body, fontSize: 34 * u, color: brand.colors.muted ?? brand.colors.text, marginTop: 6 * u }}>{props.role}</div>}
          </div>
        </div>
      </Frame>
      <Corner until={end} />
      <EndCard start={end} cta={props.cta} />
    </AbsoluteFill>
  );
};

export const COMPONENTS: Record<string, React.FC<P>> = { hook: Hook, spotlight: Spotlight, steps: Steps, stat: Stat, quote: Quote };
