#!/usr/bin/env node
// ce: command line for the content engine (the MCP server exposes the same functions).
//   ce brands | brand <id> | templates | inspirations | playbooks | content [--brand id]
//   ce create <brand> <template> '<props json>' [--formats vertical,square]
//   ce preview <content-id> [--at 3] [--format square]
//   ce render <content-id> [--formats vertical,square]      (foreground)
//   ce render-job <content-id> --formats a,b                 (the detached worker)
//   ce sfx "<moment>" | ce openverse "<query>" [--audio]
import { listBrands, getBrand } from './brands.mjs';
import { templateInfo } from './templates.mjs';
import { listInspirations, listPlaybooks } from './library.mjs';
import { createContent, listContent, getContent, setStatus } from './content.mjs';
import { renderVideo, renderPreview } from './render.mjs';
import { findSfx, searchOpenverse } from './media.mjs';

const [cmd, ...args] = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args.splice(i, 2)[1] : undefined; };
const flag = (name) => { const i = args.indexOf(`--${name}`); return i >= 0 ? (args.splice(i, 1), true) : false; };
const print = (x) => console.log(typeof x === 'string' ? x : JSON.stringify(x, null, 2));

async function renderAll(id, formats, { worker }) {
  const c = getContent(id);
  const want = formats ?? c.formats;
  const outputs = { ...(c.outputs ?? {}) };
  try {
    for (const [n, f] of want.entries()) {
      console.log(`[${new Date().toISOString()}] rendering ${id} ${f}`);
      let last = 0;
      outputs[f] = await renderVideo(c, f, {
        log: console.log,
        onProgress: (p) => {
          const overall = (n + p) / want.length;
          if (worker && overall - last > 0.05) { last = overall; setStatus(id, { progress: Math.round(overall * 100) }); }
        },
      });
      console.log(`  -> ${outputs[f]}`);
    }
    setStatus(id, { status: 'ready', progress: 100, outputs, renderedAt: new Date().toISOString() });
    return outputs;
  } catch (e) {
    setStatus(id, { status: 'failed', error: String(e?.stack ?? e).slice(0, 2000) });
    throw e;
  }
}

const commands = {
  brands: () => print(listBrands()),
  brand: () => print(getBrand(args[0])),
  templates: () => print(templateInfo()),
  inspirations: () => print(listInspirations({ brand: opt('brand') })),
  playbooks: () => print(listPlaybooks({ brand: opt('brand') })),
  content: () => print(listContent({ brand: opt('brand'), status: opt('status') })),
  create: () => {
    const formats = opt('formats')?.split(',');
    print(createContent({ brand: args[0], template: args[1], props: JSON.parse(args[2] ?? '{}'), ...(formats ? { formats } : {}) }));
  },
  preview: async () => { const at = opt('at'); const format = opt('format'); print(await renderPreview(getContent(args[0]), { at: at !== undefined ? Number(at) : undefined, format })); },
  render: async () => print(await renderAll(args[0], opt('formats')?.split(','), { worker: false })),
  'render-job': async () => { await renderAll(args[0], opt('formats')?.split(','), { worker: true }); },
  sfx: async () => print(await findSfx(args.join(' '))),
  openverse: async () => print(await searchOpenverse(args.join(' '), { type: flag('audio') ? 'audio' : 'images' })),
};

if (!commands[cmd]) {
  console.log('usage: ce brands | brand <id> | templates | inspirations | playbooks | content | create <brand> <template> <props-json> [--formats a,b] | preview <id> [--at s] [--format f] | render <id> [--formats a,b] | sfx "<moment>" | openverse "<query>" [--audio]');
  process.exit(cmd ? 2 : 0);
}
try { await commands[cmd](); process.exit(0); } catch (e) { console.error(`ce: ${e.message}`); process.exit(1); }
