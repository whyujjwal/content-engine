# Content engine: what to use where

Read this before making anything. It routes a request to the right part of the engine, the right sound or image source, and the right outside tool when the engine is not the answer. The `guide` tool appends a live snapshot of the library (brands, templates, playbooks, inspirations).

## 1. Route the request

Every video request lands on one row. When two fit, take the higher one: it is faster and more consistent.

| The ask | Use | Notes |
| --- | --- | --- |
| Daily/weekly social posts, a calendar batch, "a reel about X", product of the day, a stat, a testimonial, a how-it-works list | **Templates** here: section 2 (`/content-engine:make`, `/content-engine:week`) | 10–20 s, on-brand, renders in seconds, sound designed automatically |
| The same idea for several brands | Templates, one item per brand | The pack restyles everything |
| A film in a strong, named look: risograph, woodcut, Swiss motion, ukiyo-e, chalkboard, newsreel, archive light table, satellite briefing, exploded teardown... (100 styles) | **Lemo-Opuscar** (`/opuscar-film`; section 3) | Each style is a tested art direction with a demo film made in code. Pick with `ms opuscar styles <words>` |
| A product or company launch, a feature reveal, a promo from a URL or brief | `/product-launch-video` (HyperFrames; section 3) | |
| A 30–90 s story, an explainer with scenes, 3D, a narrative ad, anything else bespoke | **HyperFrames** (`/hyperframes`, `/hyperframes-studio`; section 3) | |
| Music-led cut, lyric video, beat-synced slideshow | `/music-to-video` (section 3) | The beat grid drives the edit |
| Rebuild a video you saw / "in the style of" an existing series | `/reverse-any-video` / `/style-sampling`; save what you learned with `add_inspiration` | Learn the grammar; never copy someone's footage, type or music |
| A Figma design to bring to life | `/figma`, then HyperFrames | |
| A presenter or avatar saying a new line | `make_voiceover` (or a cloned voice) → `lipsync` (section 6) | Consenting person or licensed avatar only |
| Sound for a video that already exists (HeyGen clip, recording, an edit, any render above) | `sound_design_video` → `review file=<out>` (section 5) | Cuts and speech found automatically; add moments you see |
| A template is close but missing something reusable | Add a template (section 8) | The next brand gets it too |

Whatever the route, start with the brand: `get_brand`, the playbooks whose `when` fits, the brand's inspirations. Save new learnings back with `add_playbook`.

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
5. `create_content` → `preview` at 2–3 moments (opening beat, main beat, the end card in the last ~3 s), look at each image, fix with `update_content`. Options: `fps: 60` for extra-smooth motion (twice the render time); with a `voiceover`, word-timed captions are burned in (`captions: false` turns them off, `captionText` sets the wording when the spoken form differs, e.g. "Acme twenty four seven" spoken, "Acme 24/7" shown).
6. `render` (background) → `render_status`. Output: `output/<brand>/<id>/<format>.mp4` plus `credits.txt`, `sound-design.txt` (why each sound is where it is) and `render.json` (loudness, true peak).
7. `review <id>` before calling it done: one image of 6 frames over the waveform with every sound marked, plus checks (loudness, true peak, voiceover cut off or held, sounds masked, dead air). Fix every WARN you can.

Copy limits that read well on a phone: hook 3–9 words; step titles 1–3 words; bodies under ~60 characters. A voiceover longer than the template's pacing holds the main beat on a still frame (the review warns past 1.5 s): about 2.5 words per second of the template's main beat is the budget.

Safe zones: in `vertical`, the platform UI covers the top ~240 px and bottom ~340 px (and the right edge, for the like/share column). Templates keep text out of them; the corner logo sits at 150 px; captions sit in the lower third above the bottom zone. Keep bespoke work to the same.

## 3. Bespoke films (Opuscar, HyperFrames, launch videos, music videos)

The skill for the route builds the picture; this toolkit supplies everything around it. One loop for all of them:

1. **Brief**: who it is for, the channel and format (vertical 1080x1920 for Reels/Shorts, 16:9 for YouTube/site), the length, the one thing the viewer must remember, the brand pack.
2. **Look**: a named Opuscar style, the brand's own system, or a HyperFrames design spec. Decide it before writing scenes.
3. **Script and voice**: write to time (about 2.5 spoken words per second). Voice with `make_voiceover` (Kokoro; or a brand `voiceClone` / `ref` / `design` for VoxCPM2). Word timings for captions and cuts: `ms transcribe --json <wav>`.
4. **Build**: projects live in `~/Developer/media-studio/videos/<project>/` (git-ignored). Brand colours, fonts and logo come from `get_brand`; files from `library/brands/<id>/assets/`.
5. **Check stills** at the opening beat, the busiest moment and the end before a full render; fix layout and safe zones then.
6. **Render**, then **sound**: `sound_design_video` with `moments` for every on-screen event you placed (text lands, a cut, a number, the logo) and `brand` for its mood and sting; or mix by hand with `/hyperframes-audio`, picking sounds with `find_sound` and starting each at moment − `sync_at`. Music: the brand bed, Openverse, or `make_music` (alone; heavy).
7. **Review** with `review file=<out>`; fix every WARN, then deliver the file with its `credits.txt` lines.

Opuscar's style docs (`STYLE.md` and the rest) are CC BY-NC with a permission for our own and client films: read and adapt them for a film, keep them in that film's project files, never copy them into this repo or share them otherwise. Never reuse its demo narrations or Clawd.

Assets for HyperFrames projects: make them with these tools, then hand them in with `npx hyperframes media-use resolve --type <type> --from <file> --project <dir>` so its ledger knows them.

## 4. The quality bar (what "stunning" means here)

A video is done when all of these hold; `review` checks the ones a machine can.

- **The first second earns the second**: motion and the hook on frame 1, no fade from black, no logo intro.
- **One idea per beat**, held long enough to read: at least 1.5 s per short line; text never smaller than about 1/20 of the frame height in vertical.
- **Safe zones**: nothing important in the top ~240 px, bottom ~340 px or right edge of a vertical frame.
- **Motion with intent**: eased, consistent direction, things arrive and settle; no idle frames and no random wiggle. 60 fps (`fps: 60`) for fast motion and type.
- **Type and colour from the brand pack**, at most two typefaces, contrast that reads on a phone in daylight.
- **Sound is half the film**: every key on-screen event has a synced sound, the voice sits clearly on top, music ducks under it, the sting lands in a clean pause, no dead air, −14 LUFS and true peak under −1 dBTP.
- **Captions** whenever there is speech, word-timed, in the lower third.
- **Truthful**: claims, numbers and quotes only from the brand pack or the person; consent for any real voice or face; licences respected (credits kept).
- **Ends on the brand**: logo and one call to action, held long enough to read.

## 5. Sound, voice and footage: which source for what

| Need | Use | Notes |
| --- | --- | --- |
| Sound in templates | Automatic: the **sound designer** (below) | Brand `sound.sfx`: `full` / `subtle` / `off`; `style.energy` picks soft vs hard; `sound.mood` (else from energy/mode); `sound.sting` picks the end-card sting |
| Sound on ANY video (HeyGen or lip-synced clip, screen recording, an edit) | `sound_design_video` → `sound_design_status` → `review file=<out>` | Detects cuts (whooshes) and speech (ducks under it); add `moments` you see in the frames; `endSting` for a logo sting. Keeps the original audio and video |
| A sound for a moment in bespoke work | `find_sound "<what happens on screen>"` (1249 sounds: SFX Kit + earshot + sfx-synth, measured) | Filters: `moment`, `intensity`, `mood`, `dur` (length of the move). Start it at moment − `sync_at`. CLI: `ms sounds find` |
| SFX Kit only (designed, CC0, documented) | `find_sfx` | |
| A sound nothing in the index has | `make_sfx "<sound in words>"` (earshot, MIT, CPU) | Renders a new take each time |
| Voiceover / narration | `voiceover` prop on any template, or `make_voiceover` | Kokoro, local and fast. Brand `sound.voice` sets the voice (e.g. `am_michael`, `af_heart`, `hf_alpha` Hindi) |
| A brand's own voice: cloned from a recording, or designed from words | Brand `sound.voiceClone` (`ref` + `refText` + `consent`, or `design`), or `make_voiceover` with `ref` / `design` | VoxCPM2 (Apache-2.0, 30 languages, 48 kHz, about real time; `ms clone`). Clone only a voice whose owner agreed and record who and how in `consent`; credits say so |
| Music bed | 1) the brand's `sound.music` 2) `search_openverse type=audio` 3) `make_music` | `make_music` (ACE-Step) needs 45–66 GB memory: run alone, never during renders. Disclose AI music if publishing credits. A brand with no bed and no voiceover leaves dead air between hits: the review flags it |
| Transcript / word timings | `ms transcribe [--json] file` | English only; templates use it for captions |
| Make a person say a new line | `make_voiceover` then `lipsync` (section 6) | MuseTalk; never on a real person without their consent |

**How the sound designer places sounds** (engine/sound-design.mjs, over media-studio's sound index):

1. Every template cue is a typed on-screen moment (`text-in`, `slide`, `count-up`, `number-land`, `list-step`, `logo-sting`, ...).
2. Palette: one family of sounds per moment per video, chosen by the brand's mood and energy; repeats rotate through close siblings (seeded, so a re-render sounds the same).
3. Sync: each sound starts at moment − its `sync_at`, so its designed hit (or a riser's end) lands on the frame.
4. Fit: moves get a sound whose length fits the move; a count-up sounds like a count-up and is trimmed to stop as the number lands.
5. Priority: cues within 0.12 s of a stronger one drop; a riser owns its span; at most 4 sounds a second (`full`) or 2 (`subtle`, which also keeps only structural cues). Under narration, minor hits are left out.
6. Level: each sound is matched from its measured loudness (loudest 150 ms, K-weighted LUFS) to a target by role and intensity; ducked under narration. The voiceover ends as the logo lands, so the sting gets a clean pause.
7. Music ducks under narration and dips around the sting.
8. Master: −14 LUFS integrated, −1.5 dBTP (two-pass, linear). A sparse mix that cannot get there without more than 4 dB of limiting stays quieter (the review says why).

## 6. Images and footage

| Need | Use |
| --- | --- |
| The brand's own photos, products, logo | Brand assets (`add_brand_asset`, item `image`) |
| Stock image or audio, legally reusable | `search_openverse` → `download_openverse` → use `media/openverse/<file>` as an image path. Default filter: commercial use + modification allowed. The attribution goes into `credits.txt` automatically; post it with the video when the licence is CC BY / BY-SA |
| A presenter / AI influencer talking | Base clip of a consenting person or a licensed avatar (paid HeyGen custom avatar; free-plan HeyGen output is non-commercial) → `make_voiceover` → `lipsync` → `lipsync_status`. MuseTalk 1.5, local and free; first use of a base clip ~4 min, then ~2 min per 6 s line on this Mac. Keep a few calm 10–20 s base clips per presenter in the brand's assets and reuse them. Label it as AI where posted |
| Generated images or video | Not installed locally (FLUX/LTX are "available on request" in media-studio). Ask before adding. Never use media-use's own local installs (`~/.venvs`) or MusicGen (non-commercial) |
| Screenshots of a site/app | HyperFrames capture tools, or the brand's own screens added as assets |

Never use an Openverse result with an NC or ND licence in a commercial post (the default filter already excludes them).

## 7. The open library: add anything

Everything lives in `library/` and is plain files, so it can be edited by hand, by any Claude session through the tools, or by the CLI.

| Add | Tool | Lands in |
| --- | --- | --- |
| A new brand | `create_brand` (colours, fonts as Google family or files, logo, voice, sound, items) | `library/brands/<id>/brand.json`, `assets/`, `notes.md` |
| Brand changes, new products, a logo | `update_brand`, `add_brand_asset` | same |
| A reference you liked | `add_inspiration` (title, url or files, takeaway, avoid, tags, brands) | `library/inspirations/<id>/` |
| Know-how, a format, a rule ("skills") | `add_playbook` (name, description, when, body) | `library/playbooks/<id>.md` |
| Stock media | `download_openverse` | `library/media/openverse/` |

Save a playbook whenever you learn something that should change future pieces (what performed, a brand's preference, a technique). Write `when` so a future session can decide from the list alone.

## 8. Extending the engine (code)

- **New template**: `src/templates/index.tsx` (component; use `useBrand()` for colours/fonts/`u` scale and the kit in `src/components/kit.tsx`), an entry in `engine/templates.mjs` (zod props, duration, cue moments), and the id in `COMPONENTS`. Run `npm run typecheck`, then preview it with two brands (one light, one dark) in two formats.
- **New cue moment**: use a moment from `ms sounds moments`; give it a role (priority, target level) in `engine/sound-design.mjs`.
- **New media source**: add functions in `engine/media.mjs`, a tool in `engine/mcp.mjs`, and a row in this guide.
- **New audio/video model**: install it in media-studio by its rules (licence evidence, disk budget, `ms` wiring), never inside this repo.
- Studio for hand-tweaking: `npm run studio` (opens every template with a demo brand; paste real props from `data/content.json`).

## 9. Rules

- Brand truth comes from the pack and its notes. If a claim is not there, ask or leave it out.
- Look at previews before rendering; run `review` on the final video (and fix its warnings) before calling it done.
- Credits: keep `credits.txt` with the video; CC BY media needs its attribution where the video is posted.
- Nothing here posts or publishes anywhere. Uploading to a platform is the owner's step.
