# Content engine: what to use where

Read this before making anything. It routes a request to the right part of the engine, the right sound or image source, and the right outside tool when the engine is not the answer. The `guide` tool appends a live snapshot of the library (brands, templates, playbooks, inspirations).

## 1. Is this a template job or a bespoke film?

| The ask | Use | Why |
| --- | --- | --- |
| Daily/weekly social posts, a batch for a calendar, "a reel about X", product of the day, a stat, a testimonial, a how-it-works list | **This engine**: `create_content` with a template | 10–20 s, on-brand, consistent, renders in seconds, many at once |
| The same idea for several brands | This engine, one item per brand | Templates hold no brand; the pack restyles everything |
| A launch film, a 30–90 s story, an explainer with scenes, 3D, a one-off ad with a narrative arc | **HyperFrames** (`/hyperframes`, `/product-launch-video`, `/hyperframes-studio`) in `media-studio/videos/<project>/`, using the brand pack's colours, fonts and voice | Bespoke choreography is not a template's job |
| Music-led cut, lyric video, beat-synced slideshow | `/music-to-video` | Beat grid drives the edit |
| Rebuild a video you saw | `/reverse-any-video`; save what you learned as an inspiration | |
| "In the style of" an existing series | `/style-sampling`, or a playbook here if the series is ours | |
| A template is close but missing something reusable | Add a template (section 6), not a one-off hack | The next brand gets it too |

When a bespoke film is the answer, still read the brand pack (`get_brand`) and any matching playbooks and inspirations first, and save new learnings back as playbooks.

## 2. Making a piece with the engine

1. `get_brand <id>`: voice (tone, do/don't, example lines), items, CTA. Write copy in that voice; never invent prices, speeds or claims the brand notes do not confirm.
2. `list_playbooks` (and `get_playbook` for the ones whose `when` fits), then `list_inspirations --brand`. Apply them.
3. Pick a template (`list_templates`):
   - `hook`: one punchy line (+ optional second line). Wrap words in `*asterisks*` to highlight them. Default for daily posts.
   - `spotlight`: one item (brand `itemId` or ad-hoc `item` with an image). Product/menu/feature of the day.
   - `steps`: 2–5 points. How it works, tips, reasons.
   - `stat`: a number that counts up. Milestones, proof. Only real numbers.
   - `quote`: testimonial or founder line. Only real quotes, or clearly label it as illustrative.
4. Formats: `vertical` (Reels/Shorts/TikTok), `portrait` 4:5 (feed), `square`, `landscape` (YouTube/site). Pick for the channel; several per item is fine.
5. `create_content` → `preview` at 2–3 moments (opening beat, main beat, the end card in the last ~3 s), look at each image, fix with `update_content`.
6. `render` (background) → `render_status`. Output: `output/<brand>/<id>/<format>.mp4` plus `credits.txt`.

Copy limits that read well on a phone: hook 3–9 words; step titles 1–3 words; bodies under ~60 characters.

## 3. Sound: which source for what

| Need | Use | Notes |
| --- | --- | --- |
| Motion SFX in templates | Automatic, from **SFX Kit** | Brand `sound.sfx`: `full` / `subtle` / `off`; `style.energy` picks soft vs hard variants; `sound.sting` picks the end-card sting |
| A specific designed sound for a moment (whoosh, pop, sting, UI click, money, data count) | `find_sfx "<what happens on screen>"` (SFX Kit, CC0) | Start the sound at moment − `sync_at`. First choice: designed, loudness-matched, documented |
| Something SFX Kit lacks: foley, ambience bed, game sound, realistic footsteps, a texture | `make_sfx "<sound in words>"` (earshot, MIT, CPU) | Renders a new take each time. Listening/critique commands are not installed (2.2 GB, over budget) |
| Quick procedural blip with a fixed seed | `ms sfx <preset>` | tick, pop, whoosh, ping, stamp, riser, sting |
| Voiceover / narration | `voiceover` prop on any template, or `make_voiceover` | Kokoro, local. Brand `sound.voice` sets the voice (e.g. `am_michael`, `af_heart`, `hf_alpha` Hindi) |
| Music bed | 1) the brand's `sound.music` 2) `search_openverse type=audio` 3) `make_music` | `make_music` (ACE-Step) needs 45–66 GB memory: run alone, never during renders. Disclose AI music if publishing credits |
| Transcript / captions of a clip | `ms transcribe file` | English only |
| Make a person say a new line | `make_voiceover` then `lipsync` (section 4) | MuseTalk; never on a real person without their consent |

The engine normalises every render to −14 LUFS (social loudness).

## 4. Images and footage

| Need | Use |
| --- | --- |
| The brand's own photos, products, logo | Brand assets (`add_brand_asset`, item `image`) |
| Stock image or audio, legally reusable | `search_openverse` → `download_openverse` → use `media/openverse/<file>` as an image path. Default filter: commercial use + modification allowed. The attribution goes into `credits.txt` automatically; post it with the video when the licence is CC BY / BY-SA |
| A presenter / AI influencer talking | Base clip of a consenting person or a licensed avatar (paid HeyGen custom avatar; free-plan HeyGen output is non-commercial) → `make_voiceover` → `lipsync` → `lipsync_status`. MuseTalk 1.5, local and free; first use of a base clip ~4 min, then ~2 min per 6 s line on this Mac. Keep a few calm 10–20 s base clips per presenter in the brand's assets and reuse them. Label it as AI where posted |
| Generated images or video | Not installed locally (FLUX/LTX are "available on request" in media-studio). Ask before adding |
| Screenshots of a site/app | HyperFrames capture tools, or the brand's own screens added as assets |

Never use an Openverse result with an NC or ND licence in a commercial post (the default filter already excludes them).

## 5. The open library: add anything

Everything lives in `library/` and is plain files, so it can be edited by hand, by any Claude session through the tools, or by the CLI.

| Add | Tool | Lands in |
| --- | --- | --- |
| A new brand | `create_brand` (colours, fonts as Google family or files, logo, voice, sound, items) | `library/brands/<id>/brand.json`, `assets/`, `notes.md` |
| Brand changes, new products, a logo | `update_brand`, `add_brand_asset` | same |
| A reference you liked | `add_inspiration` (title, url or files, takeaway, avoid, tags, brands) | `library/inspirations/<id>/` |
| Know-how, a format, a rule ("skills") | `add_playbook` (name, description, when, body) | `library/playbooks/<id>.md` |
| Stock media | `download_openverse` | `library/media/openverse/` |

Save a playbook whenever you learn something that should change future pieces (what performed, a brand's preference, a technique). Write `when` so a future session can decide from the list alone.

## 6. Extending the engine (code)

- **New template**: `src/templates/index.tsx` (component; use `useBrand()` for colours/fonts/`u` scale and the kit in `src/components/kit.tsx`), an entry in `engine/templates.mjs` (zod props, duration, cue moments), and the id in `COMPONENTS`. Run `npm run typecheck`, then preview it with two brands (one light, one dark) in two formats.
- **New cue moment**: map it in `engine/sfx.mjs`.
- **New media source**: add functions in `engine/media.mjs`, a tool in `engine/mcp.mjs`, and a row in this guide.
- **New audio/video model**: install it in media-studio by its rules (licence evidence, disk budget, `ms` wiring), never inside this repo.
- Studio for hand-tweaking: `npm run studio` (opens every template with a demo brand; paste real props from `data/content.json`).

## 7. Rules

- Brand truth comes from the pack and its notes. If a claim is not there, ask or leave it out.
- Look at previews before rendering; look at a frame of the final video before calling it done.
- Credits: keep `credits.txt` with the video; CC BY media needs its attribution where the video is posted.
- Nothing here posts or publishes anywhere. Uploading to a platform is the owner's step.
