// End-to-end check of the MCP server over stdio: tools list, guide, brand read,
// content create + preview (image comes back), and validation errors.
//   node --test tests/   (preview renders a frame: ~10-30 s the first time)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { MS } = await import('../engine/util.mjs');
const text = (r) => r.content.find((c) => c.type === 'text')?.text ?? '';

test('mcp server', { timeout: 300_000 }, async (t) => {
  const client = new Client({ name: 'test', version: '0' });
  // Always test against the starter library in this repo, whatever .env.local points at.
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [path.join(ROOT, 'engine', 'mcp.mjs')], stderr: 'ignore', env: { ...process.env, CONTENT_ENGINE_LIBRARY: path.join(ROOT, 'library') } }));
  try {
    const { tools } = await client.listTools();
    const names = tools.map((x) => x.name);
    for (const n of ['guide', 'create_brand', 'add_inspiration', 'add_playbook', 'create_content', 'preview', 'render', 'find_sfx', 'search_openverse']) assert.ok(names.includes(n), n);

    const guide = text(await client.callTool({ name: 'guide', arguments: {} }));
    assert.match(guide, /what to use where/);
    assert.match(guide, /acme-coffee/);

    const brand = JSON.parse(text(await client.callTool({ name: 'get_brand', arguments: { id: 'acme-coffee' } })));
    assert.equal(brand.style.mode, 'light');

    const bad = await client.callTool({ name: 'create_content', arguments: { brand: 'acme-coffee', template: 'spotlight', props: { hook: 'x', itemId: 'nope' } } });
    assert.ok(bad.isError);
    assert.match(text(bad), /no item "nope"/);

    const created = JSON.parse(text(await client.callTool({ name: 'create_content', arguments: { brand: 'acme-coffee', template: 'stat', props: { value: 92, suffix: '%', label: 'TEST cups poured this week' }, formats: ['square'], notes: 'mcp test item' } })));
    try {
      const prev = await client.callTool({ name: 'preview', arguments: { id: created.id, at: 2.5 } });
      assert.ok(!prev.isError, text(prev));
      const img = prev.content.find((c) => c.type === 'image');
      assert.ok(img && img.data.length > 10_000, 'preview returns a PNG');
    } finally {
      await client.callTool({ name: 'delete_content', arguments: { id: created.id } });
    }

    if (fs.existsSync(MS)) { // media-studio is optional: skip the sound check without it
      const sfx = JSON.parse(text(await client.callTool({ name: 'find_sfx', arguments: { query: 'logo reveal tech', n: 3 } })));
      assert.ok(sfx.length > 0 && sfx[0].path.endsWith('.wav'));
    } else t.diagnostic('media-studio not found: skipped find_sfx');
  } finally { await client.close(); }
});
