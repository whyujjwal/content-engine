---
description: Check the content engine setup (deps, renderer, audio tools, Openverse)
---

Call the content-engine `doctor` tool and report the result. For each failure or warning, give the one command or step that fixes it. If the MCP tools are not available at all, run `node "${CONTENT_ENGINE_HOME:-$HOME/Developer/content-engine}/scripts/doctor.mjs"` instead and explain that the plugin's MCP server did not start.
