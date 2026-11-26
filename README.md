# content-engine

A brand-independent video content engine you drive from Claude. Brands, inspirations and playbooks are plain files; templates are [Remotion](https://remotion.dev) compositions that restyle themselves from whatever brand pack they are given; sound, voice, music and lip-sync come from the companion toolkit [media-studio](https://github.com/whyujjwal/media-studio). Claude Code uses it through a plugin: an MCP server, a skill and `/content-engine:*` slash commands.

```text
you: /content-engine:make acme-coffee "3 pm slump reel, vertical + 4:5"
claude: reads the brand, its playbooks and inspirations → writes copy in the brand voice →
        previews frames → renders MP4s with sound → output/acme-coffee/<id>/vertical.mp4
```

## What you get

- **Brand packs**: colours, fonts (Google Fonts or your files), logo, voice (tone, do/don't, example lines), sound (SFX intensity, end-card sting, music bed, narrator voice) and items (products/features with images). Add one with `/content-engine:brand`.
- **Templates**: `hook`, `spotlight`, `steps`, `stat`, `quote`, each in `vertical` 9:16, `portrait` 4:5, `square` and `landscape` 16:9. Each ends on the brand's end card and mixes the music bed and an optional voiceover with word-timed captions. Text stays out of the platforms' UI zones; 30 or 60 fps; masters at CRF 16, BT.709, AAC 320k, −14 LUFS.
- **A sound designer**: every template moment (a word lands, a number counts up, the logo appears) gets a sound chosen from 1249 measured sounds ([SFX Kit](https://github.com/wyzowl/sfx-kit) + earshot) by the brand's mood and energy, synced to its designed hit, fitted to the move, levelled and ducked under narration, with a written cue sheet explaining each choice. `sound_design_video` does the same for any video: it finds the cuts and speech in a clip and mixes sounds under the original audio.
- **Review**: one image of the frames over the waveform with every sound marked, plus checks for loudness, true peak, cut-off voiceover, masked sounds and dead air.
- **An open library**: inspirations (references with what to take and what to avoid) and playbooks (know-how with a "when to use" line) that every future session reads.
- **Media sources**: [Openverse](https://openverse.org) search and download with licence sidecars and automatic credits; [earshot](https://github.com/Leonxlnx/earshot) sound effects from words; Kokoro voiceovers; VoxCPM2 voice cloning and voice design (consent required); ACE-Step music; MuseTalk lip-sync to re-voice a presenter clip.
- **GUIDE.md**: the routing table Claude reads first (what to use where).

## Requirements

- macOS on Apple silicon (tested on an M1 Max), Node 22+, ffmpeg (`brew install ffmpeg`), git.
- [Claude Code](https://claude.com/claude-code) for the plugin (the CLI works without it).
- Optional, for sound, voice, music and lip-sync: [media-studio](https://github.com/whyujjwal/media-studio) cloned to `~/Developer/media-studio`, with the tools you want installed (`bin/ms install <id>`). Without it, videos render silent and the audio tools report that it is missing.

## Install

```bash
git clone https://github.com/whyujjwal/content-engine ~/Developer/content-engine
cd ~/Developer/content-engine && npm run setup
```

`npm run setup` installs the dependencies and the renderer's headless browser, adds the repo as a local plugin marketplace, installs the **content-engine** plugin for every Claude Code session, and runs `npm run doctor`. Restart open Claude sessions once afterwards. Somewhere other than `~/Developer/content-engine`? Set `CONTENT_ENGINE_HOME` to its path before starting Claude.

## Your own brands, kept private

The repo ships a starter library (`library/`: the fictional **Acme Coffee** brand and two playbooks). Keep real brands in your own folder, ideally a private git repo, and point the engine at it:

```bash
cp -R library ~/my-content-library            # start from the starter library
echo "CONTENT_ENGINE_LIBRARY=~/my-content-library" >> .env.local
```

`.env.local` is git-ignored. It can also hold `MEDIA_STUDIO_ROOT` (if media-studio lives elsewhere) and `OPENVERSE_CLIENT_ID` / `OPENVERSE_CLIENT_SECRET` (optional API credentials for higher Openverse limits).

## Use it from Claude

| Command | Does |
| --- | --- |
| `/content-engine:make <brand> <idea>` | Writes, previews and renders a piece |
| `/content-engine:week <brand> [days]` | Plans a batch, waits for your OK, renders it |
| `/content-engine:brand <name> [website, files...]` | Adds or updates a brand pack |
| `/content-engine:inspire <url or file> [why]` | Saves an inspiration |
| `/content-engine:playbook <what we learned>` | Saves know-how for future sessions |
| `/content-engine:library [brand]` | What is in the library and recent renders |
| `/content-engine:doctor` | Setup check with fixes |

Or ask in plain words; the skill routes it.

## Use it from the terminal

```bash
node engine/cli.mjs brands
node engine/cli.mjs templates
node engine/cli.mjs create acme-coffee hook '{"hook":"Your 3 pm meeting called. It wants a *cortado*."}' --formats vertical,portrait
node engine/cli.mjs preview <id> --at 1.5
node engine/cli.mjs render <id>
node engine/cli.mjs review <id>                      # contact sheet + checks
node engine/cli.mjs sound-design clip.mp4 --brand acme-coffee --end-sting
npm run studio        # Remotion Studio with every template and a demo brand
npm run doctor        # setup check
npm test              # MCP end-to-end test (uses the starter library)
```

## Layout

```text
library/              starter library (or yours, via CONTENT_ENGINE_LIBRARY)
  brands/<id>/        brand.json + assets/ + notes.md
  inspirations/<id>/  inspiration.json + files
  playbooks/<id>.md   know-how with "when to use" front matter
  media/<source>/     downloaded stock + licence sidecars
src/                  Remotion: brand provider, shared kit, templates
engine/               template registry, brands, library, content store, renderer, media sources, MCP server, CLI, doctor
plugin/               the Claude Code plugin (MCP launcher, skill, slash commands)
GUIDE.md              what to use where (served to Claude by the `guide` tool)
data/, output/, .work/  content items, renders, scratch (git-ignored)
```

Adding a template, a cue sound or a media source: GUIDE.md section 6.

## Licences and responsible use

- This repository's code is licensed under [Apache-2.0](LICENSE). The demo brand and playbooks are part of it.
- **Remotion** has its own licence: free for individuals and companies of up to three people; larger companies need a [Remotion company licence](https://www.remotion.dev/license).
- Tools and models installed through media-studio keep their own licences (each recorded in media-studio's `docs/licenses/`). Openverse media carries its creator's licence; the engine writes the required attribution to each render's `credits.txt`.
- Lip-sync and voice tools must only be used with people who have consented, or avatars you hold the rights to. Label AI-generated people where you post.
- Nothing here publishes anywhere; posting is your step.
