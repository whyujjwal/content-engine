---
name: content-engine
description: Use for any video or social content work for any brand - reels, shorts, posts, a week of content, product/feature spotlights, stats, testimonials, launch films, explainers, styled films, voiceovers, sound design, captions - and for adding or editing brands, saving inspirations or references, and saving playbooks/know-how. The central, brand-independent content engine (at $CONTENT_ENGINE_HOME, default ~/Developer/content-engine), driven through the content-engine MCP tools; its guide routes bespoke films to Lemo-Opuscar or HyperFrames.
---

# content-engine

The one place brand video content is made. Brands are packs (colours, fonts, logo, voice, sound, items); templates hold no brand; the library also holds inspirations (references to learn from) and playbooks (know-how). Audio comes from media-studio (a sound index over SFX Kit and earshot, Kokoro, Parakeet, ACE-Step); the engine's sound designer places it.

## Start here

1. Call the MCP tool `guide` (server `content-engine`) once per session. It is the routing table: template vs bespoke HyperFrames film, which sound source, Openverse, how to add things, plus a live snapshot of brands, templates, playbooks and inspirations.
2. If the MCP tools are not available in this session, the same functions are on the CLI: `node "${CONTENT_ENGINE_HOME:-$HOME/Developer/content-engine}/engine/cli.mjs" <command>` (no args prints usage), and the guide is `GUIDE.md` in that folder.

## The loop

`get_brand` → relevant `list_playbooks`/`get_playbook` and `list_inspirations` → `create_content` → `preview` at the opening beat, main beat and end card (look at each image) → `update_content` → `render` → `render_status` → `review` (look at the image, read the checks, fix every WARN you can) before saying it is done.

For a bespoke film (a named style, a launch film, a story): `/content-engine:film`, which routes to `/opuscar-film` or HyperFrames and back here for voice, sound and `review`.

For a video that did not come from a template (a HeyGen or lip-synced clip, a recording): `sound_design_video` → `sound_design_status` → `review` with `file`.

## Adding things

- New brand: `create_brand` (copy logo/fonts/photos in with `files`), later `update_brand` / `add_brand_asset`.
- A reference the user liked: `add_inspiration` with a clear takeaway and what to avoid.
- Anything learned that should change future work: `add_playbook` with a precise `when`.
- New template or media source: code in the repo; GUIDE.md section 6 says where.

## Rules

- Copy comes from the brand's voice and notes; no invented prices, numbers, quotes or claims.
- Generative-media models are installed only in media-studio, by its rules (see the media-studio skill).
- Nothing is posted anywhere; uploading is the user's step.
