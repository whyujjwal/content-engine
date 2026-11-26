---
description: Add a new brand pack or update an existing one
argument-hint: <brand name> [website, files, colours, tone... anything you have]
---

Set up or update a brand in the content engine from: $ARGUMENTS

1. `list_brands`. If it exists, `get_brand` and work out the change; otherwise gather what a pack needs: name, one-line description, tagline, website, colours (background, surface, text, muted, primary, onPrimary, accent; plus an optional gradient), light/dark mode, fonts (a Google Fonts family, or font files), logo file, CTA, voice (tone, audience, do, don't, example lines), sound (sfx full/subtle/off, a sting from SFX Kit's logo stings, music bed, Kokoro voice), and items (products/features with a line and an image each).
2. Use what I gave you (read files and pages I point at). Propose sensible values for anything missing and mark them as your proposal; ask only for what you cannot reasonably infer (the logo file, real claims).
3. `create_brand` (copy files in with `files`) or `update_brand` / `add_brand_asset`. Put background and sources in `notes`.
4. Make one `hook` test item and `preview` it in vertical and landscape so I can see the brand applied; show me both.
