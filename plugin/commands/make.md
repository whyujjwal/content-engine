---
description: Make on-brand short video(s) for a brand from an idea
argument-hint: <brand> <idea, e.g. "late-night maggi reel, vertical + 4:5">
---

Make content with the content-engine MCP tools for: $ARGUMENTS

1. Call `guide` if you have not this session. Then `get_brand` for the brand named (if none is named or it is ambiguous, `list_brands` and ask which).
2. Read the playbooks whose `when` fits (`list_playbooks`, `get_playbook`) and the brand's inspirations (`list_inspirations`).
3. Pick the template and formats that fit the idea and channel. Write the copy in the brand's voice; use only facts in the brand pack and notes.
4. `create_content`, then `preview` the opening beat, the main beat and the end card. Look at each image and fix what is off with `update_content`.
5. Show me the copy and the previews in a few lines, then `render` and follow `render_status` until it is ready.
6. `review` each render: look at the frames, read the checks and the sound sheet, fix every WARN you can (copy length, a masked sound, dead air) and render again. Then give me the output paths and anything from credits.txt I must post with it.

If the idea needs more than a template can do (a story, a named visual style, 3D, a launch film), say so and offer `/content-engine:film` instead.
