---
description: Plan and render a week (or N days) of posts for a brand
argument-hint: <brand> [days=7] [notes, e.g. "fest week, push momos"]
---

Plan a batch of posts with the content-engine tools for: $ARGUMENTS

1. `guide`, `get_brand`, then the playbooks that fit planning (the weekly mix and hook writing at least) and the brand's inspirations. Check `list_content` for the brand so nothing repeats recent posts.
2. Draft the plan as a short table: date, template, format(s), the hook/copy, why. Vary templates and hook patterns; rotate items. Show it to me and wait for my go-ahead or edits.
3. On go-ahead: `create_content` for each (with `date`), `preview` each main beat and fix issues, then `render` them (one at a time is fine; they run in the background), `review` each and fix its warnings, and report the output paths when all are ready.
