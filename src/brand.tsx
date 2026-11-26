import React, { createContext, useContext, useEffect, useState } from 'react';
import { continueRender, delayRender, staticFile, useVideoConfig } from 'remotion';
import { getAvailableFonts } from '@remotion/google-fonts';

export type FontSpec = { google: string; weights?: string[] } | { family: string; files: { src: string; weight?: number; style?: string }[] };
export type Brand = {
  id: string; name: string; tagline?: string; website?: string;
  colors: { background: string; surface: string; text: string; muted?: string; primary: string; onPrimary: string; accent: string };
  gradient?: string;
  style: { mode: 'light' | 'dark'; radius: number; texture: 'none' | 'grain' | 'grid' | 'dots'; energy: 'calm' | 'balanced' | 'punchy' };
  fonts: { display: FontSpec; body: FontSpec };
  logo?: string;
  cta?: { default: string; url?: string; badges?: string[] };
  sound: { sfx: string; sting?: string; music?: string; musicVolume: number; voice?: string };
  items: { id: string; name: string; description?: string; image?: string; tag?: string }[];
};

export type EngineProps = {
  brand: Brand; template: string; props: Record<string, any>; format: string;
  assetBase?: string; sfx: { src: string; start: number; volume: number; id: string; trim?: number; fadeOut?: number }[]; voiceover?: string;
  musicDucks?: { at: number; dur: number; db: number }[];
  captions?: { text: string; start: number; end: number }[]; captionsUntil?: number; fps?: number;
};

type Ctx = { brand: Brand; asset: (p?: string) => string | undefined; display: string; body: string; u: number; portrait: boolean; landscape: boolean; speed: number };
const BrandCtx = createContext<Ctx | null>(null);

export const useBrand = () => {
  const c = useContext(BrandCtx);
  if (!c) throw new Error('useBrand outside BrandProvider');
  return c;
};

/** Library path -> URL: the engine's loopback server when rendering, staticFile() in Studio. */
export const makeAsset = (assetBase?: string) => (p?: string) => {
  if (!p) return undefined;
  if (/^https?:/.test(p)) return p;
  return assetBase ? `${assetBase}/${p.split('/').map(encodeURIComponent).join('/')}` : staticFile(p);
};

const familyName = (f: FontSpec) => ('google' in f ? f.google : f.family);

async function loadFont(f: FontSpec, asset: (p?: string) => string | undefined) {
  if ('google' in f) {
    const entry = getAvailableFonts().find((x) => x.fontFamily.toLowerCase() === f.google.toLowerCase());
    if (!entry) throw new Error(`Google font not found: ${f.google}`);
    const mod: any = await entry.load();
    const { waitUntilDone } = mod.loadFont('normal', { weights: f.weights ?? ['400', '500', '600', '700', '800'], subsets: ['latin'] });
    await waitUntilDone();
    return;
  }
  await Promise.all(f.files.map(async (file) => {
    const face = new FontFace(f.family, `url(${asset(file.src)})`, { weight: String(file.weight ?? 400), style: file.style ?? 'normal' });
    await face.load();
    document.fonts.add(face);
  }));
}

export const BrandProvider: React.FC<{ brand: Brand; assetBase?: string; children: React.ReactNode }> = ({ brand, assetBase, children }) => {
  const { width, height } = useVideoConfig();
  const asset = makeAsset(assetBase);
  const [handle] = useState(() => delayRender(`fonts for ${brand.id}`));
  useEffect(() => {
    Promise.all([loadFont(brand.fonts.display, asset), loadFont(brand.fonts.body, asset)])
      .catch((e) => console.error('font load failed, using fallbacks', e))
      .finally(() => continueRender(handle));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const value: Ctx = {
    brand, asset,
    display: `"${familyName(brand.fonts.display)}", system-ui, sans-serif`,
    body: `"${familyName(brand.fonts.body)}", system-ui, sans-serif`,
    u: Math.min(width, height) / 1080,
    portrait: height > width * 1.1,
    landscape: width > height * 1.1,
    speed: brand.style.energy === 'punchy' ? 1.25 : brand.style.energy === 'calm' ? 0.8 : 1,
  };
  return <BrandCtx.Provider value={value}>{children}</BrandCtx.Provider>;
};

/** Shrink type for long strings: full size up to `fit` characters, then by sqrt. */
export const fitSize = (text: string, base: number, fit: number) => base * Math.min(1, Math.sqrt(fit / Math.max(1, text.length)));
