import React from 'react';
import { AbsoluteFill, Audio, Composition, Sequence, interpolate, useVideoConfig } from 'remotion';
import { TEMPLATES, FORMATS, FPS, durationSeconds } from '../engine/templates.mjs';
import { BrandProvider, EngineProps, makeAsset, Brand } from './brand';
import { COMPONENTS } from './templates';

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
  return (
    <BrandProvider brand={p.brand} assetBase={p.assetBase}>
      <AbsoluteFill>
        <Template props={p.props} />
        {music && (
          <Audio src={music} volume={(f) => musicVol * duck * interpolate(f, [0, 8, durationInFrames - fps * 1.2, durationInFrames - 1], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })} />
        )}
        {p.voiceover && <Sequence from={Math.round(0.3 * fps)}><Audio src={asset(p.voiceover)!} volume={1} /></Sequence>}
        {(p.sfx ?? []).map((s, i) => (
          <Sequence key={i} from={Math.round(s.start * fps)}><Audio src={asset(s.src)!} volume={s.volume * (p.voiceover ? 0.6 : 1)} /></Sequence>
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
          return { durationInFrames: Math.round(durationSeconds(id, props.props) * FPS), width: f.width, height: f.height };
        }}
      />
    ))}
  </>
);
