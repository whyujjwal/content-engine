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

## Use it from Claude

Registered once at user scope, so every Claude Code session on this Mac has the tools:

```bash
claude mcp add --scope user content-engine -- node /Users/ujjwalraj/Developer/content-engine/engine/mcp.mjs
```

Then just ask: "make three Retro64 reels for this week", "add a brand for X with this logo", "save this reel as an inspiration for AxoAI", "write a playbook from what we learned". The `content-engine` skill and the `guide` tool tell Claude the workflow.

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
