import React from 'react';
import { AbsoluteFill, Audio, Composition, Sequence, interpolate, useVideoConfig } from 'remotion';
import { TEMPLATES, FORMATS, FPS, durationSeconds } from '../engine/templates.mjs';
import { BrandProvider, EngineProps, makeAsset, Brand } from './brand';
import { COMPONENTS } from './templates';
import { Captions } from './components/kit';

// A neutral brand so every template opens in Remotion Studio with no setup.
// Real renders get the brand pack from the engine.
const DEMO_BRAND: Brand = {
  id: 'demo', name: 'Demo Brand', tagline: 'Any brand, one engine.', website: 'example.com',
  colors: { background: '#F6F4EF', surface: '#FFFFFF', text: '#151515', muted: '#5E5B55', primary: '#2F5BFF', onPrimary: '#FFFFFF', accent: '#FF6B2C' },
  style: { mode: 'light', radius: 24, texture: 'dots', energy: 'balanced' },
  fonts: { display: { google: 'Inter' }, body: { google: 'Inter' } },
  cta: { default: 'Try it today' },
  sound: { sfx: 'off', musicVolume: 0.3 },
  items: [{ id: 'sample', name: 'Sample item', description: 'A short line about why it is great.', tag: 'New' }],
};

const Host: React.FC<EngineProps> = (p) => {
  const Template = COMPONENTS[p.template];
  const { durationInFrames, fps } = useVideoConfig();
  const asset = makeAsset(p.assetBase);
  const music = asset(p.brand.sound?.music);
  const musicVol = p.brand.sound?.musicVolume ?? 0.35;
  const duck = p.voiceover ? 0.45 : 1;
  // Dip the bed around stings/slams: -db over `dur` with 0.15 s ramps.
  const dip = (t: number) => (p.musicDucks ?? []).reduce((g, d) => {
    const x = interpolate(t, [d.at - 0.15, d.at, d.at + d.dur, d.at + d.dur + 0.4], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    return g * Math.pow(10, (d.db * x) / 20);
  }, 1);
  return (
    <BrandProvider brand={p.brand} assetBase={p.assetBase}>
      <AbsoluteFill>
        <Template props={p.props} />
        {p.captions?.length ? <Captions words={p.captions} until={p.captionsUntil ?? 1e9} /> : null}
        {music && (
          <Audio src={music} volume={(f) => musicVol * duck * dip(f / fps) * interpolate(f, [0, 8, durationInFrames - fps * 1.2, durationInFrames - 1], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })} />
        )}
        {p.voiceover && <Sequence from={Math.round(0.3 * fps)}><Audio src={asset(p.voiceover)!} volume={1} /></Sequence>}
        {(p.sfx ?? []).map((s, i) => (
          <Sequence key={i} from={Math.round(s.start * fps)} durationInFrames={s.trim ? Math.max(1, Math.round(s.trim * fps)) : undefined}>
            <Audio src={asset(s.src)!} volume={s.fadeOut && s.trim
              ? (f) => s.volume * interpolate(f / fps, [s.trim! - s.fadeOut!, s.trim!], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
              : s.volume} />
          </Sequence>
        ))}
      </AbsoluteFill>
    </BrandProvider>
  );
};

export const Root: React.FC = () => (
  <>
    {Object.entries(TEMPLATES).map(([id, t]) => (
      <Composition
        key={id}
        id={id}
        component={Host as any}
        fps={FPS}
        width={1080}
        height={1920}
        durationInFrames={Math.round(durationSeconds(id, t.example) * FPS)}
        defaultProps={{ brand: DEMO_BRAND, template: id, props: { ...t.example, itemId: id === 'spotlight' ? 'sample' : undefined }, format: 'vertical', sfx: [] } as any}
        calculateMetadata={({ props }: { props: any }) => {
          const f = (FORMATS as any)[props.format] ?? FORMATS.vertical;
          const fps = props.fps === 60 ? 60 : FPS;
          return { durationInFrames: Math.round(durationSeconds(id, props.props) * fps), width: f.width, height: f.height, fps };
        }}
      />
    ))}
  </>
);
