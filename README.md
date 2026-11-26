# content-engine

One video content engine for every brand. Brands, inspirations and playbooks are plain files in `library/`; templates are Remotion compositions that read whatever brand they are given; sound comes from the shared [media-studio](../media-studio) toolkit (SFX Kit, earshot, Kokoro, ACE-Step). Any Claude session drives it through the `content-engine` MCP server.

```text
library/
  brands/<id>/        brand.json (colours, fonts, logo, voice, sound, items) + assets/ + notes.md
  inspirations/<id>/  inspiration.json (what to take, what to avoid) + files
  playbooks/<id>.md   know-how with "when to use" front matter
  media/openverse/    downloaded stock + licence sidecars
src/                  Remotion: brand provider, shared kit, templates
engine/               templates registry, brands, library, content store, renderer, Openverse, MCP server, CLI
GUIDE.md              what to use where (served to Claude by the `guide` tool)
data/content.json     content items (git-ignored)
output/<brand>/<id>/  rendered MP4s + credits.txt (git-ignored)
```

## Install (one command)

```bash
cd ~/Developer/content-engine && npm run setup
```

That installs the dependencies and the renderer's browser, adds this repo as a local plugin marketplace, installs the **content-engine** plugin for every Claude session (MCP server + skill + slash commands), and runs the doctor. On another Mac: clone this repo (and media-studio for sound), then the same command. `npm run doctor` checks everything any time.

## Use it from Claude

Slash commands (restart open sessions once after setup):

| Command | Does |
| --- | --- |
| `/content-engine:make <brand> <idea>` | Writes, previews and renders a piece |
| `/content-engine:week <brand> [days]` | Plans a batch, waits for your OK, renders it |
| `/content-engine:brand <name> [website, files...]` | Adds or updates a brand pack |
| `/content-engine:inspire <url or file> [why]` | Saves an inspiration |
| `/content-engine:playbook <what we learned>` | Saves know-how for future sessions |
| `/content-engine:library [brand]` | What is in the library and recent renders |
| `/content-engine:doctor` | Setup check with fixes |

Or just ask in plain words; the skill routes it. The plugin is a thin layer in `plugin/`: it starts the engine from `$CONTENT_ENGINE_HOME` (default `~/Developer/content-engine`), so brands and renders always live in one place.

## Use it from the terminal

```bash
node engine/cli.mjs brands
node engine/cli.mjs templates
node engine/cli.mjs create retro64 hook '{"hook":"Quiz tomorrow? *Maggi* tonight."}' --formats vertical,portrait
node engine/cli.mjs preview <id> --at 1.5
node engine/cli.mjs render <id>
npm run studio        # Remotion Studio with every template and a demo brand
npm test              # MCP end-to-end test
```

## Templates

`hook`, `spotlight`, `steps`, `stat`, `quote`, in `vertical` (9:16), `portrait` (4:5), `square` and `landscape` (16:9). Every one ends on the brand's end card, places SFX Kit sounds at its cue points (brand `sound.sfx`), mixes the brand music bed and an optional Kokoro voiceover, and is normalised to −14 LUFS. Adding a template: see GUIDE.md §6.

## Notes

- Openverse works anonymously (free). On the campus network a Fortinet firewall intercepts openverse.org (self-signed certificate / block page), so connect the VPN first. Optional free API credentials (https://api.openverse.org/v1/#tag/auth) raise rate limits: put `OPENVERSE_CLIENT_ID` / `OPENVERSE_CLIENT_SECRET` in `.env.local`.
- Remotion is free for individuals and companies of up to three people; larger companies need a Remotion company licence.
- Nothing here publishes anywhere; posting is a separate, manual step.
