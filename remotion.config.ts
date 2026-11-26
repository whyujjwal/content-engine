import { Config } from '@remotion/cli/config';

// In Remotion Studio, staticFile() serves the library (brands, media, inspirations).
// Rendering through the engine serves the same files over a loopback URL instead.
Config.setPublicDir('./library');
Config.setVideoImageFormat('jpeg');
Config.setChromiumOpenGlRenderer('angle');
