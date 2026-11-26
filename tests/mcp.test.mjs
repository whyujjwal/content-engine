// End-to-end check of the MCP server over stdio: tools list, guide, brand read,
// content create + preview (image comes back), and validation errors.
//   node --test tests/   (preview renders a frame: ~10-30 s the first time)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const text = (r) => r.content.find((c) => c.type === 'text')?.text ?? '';

test('mcp server', { timeout: 300_000 }, async (t) => {
  const client = new Client({ name: 'test', version: '0' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [path.join(ROOT, 'engine', 'mcp.mjs')], stderr: 'ignore' }));
  try {
    const { tools } = await client.listTools();
    const names = tools.map((x) => x.name);
    for (const n of ['guide', 'create_brand', 'add_inspiration', 'add_playbook', 'create_content', 'preview', 'render', 'find_sfx', 'search_openverse']) assert.ok(names.includes(n), n);

    const guide = text(await client.callTool({ name: 'guide', arguments: {} }));
    assert.match(guide, /what to use where/);
    assert.match(guide, /"retro64"|retro64/);

    const brand = JSON.parse(text(await client.callTool({ name: 'get_brand', arguments: { id: 'axoai' } })));
    assert.equal(brand.style.mode, 'dark');

    const bad = await client.callTool({ name: 'create_content', arguments: { brand: 'retro64', template: 'spotlight', props: { hook: 'x', itemId: 'nope' } } });
    assert.ok(bad.isError);
    assert.match(text(bad), /no item "nope"/);

    const created = JSON.parse(text(await client.callTool({ name: 'create_content', arguments: { brand: 'axoai', template: 'stat', props: { value: 92, suffix: '%', label: 'TEST of documents read without a human' }, formats: ['square'], notes: 'mcp test item' } })));
    try {
      const prev = await client.callTool({ name: 'preview', arguments: { id: created.id, at: 2.5 } });
      assert.ok(!prev.isError, text(prev));
      const img = prev.content.find((c) => c.type === 'image');
      assert.ok(img && img.data.length > 10_000, 'preview returns a PNG');
    } finally {
      await client.callTool({ name: 'delete_content', arguments: { id: created.id } });
    }

    const sfx = JSON.parse(text(await client.callTool({ name: 'find_sfx', arguments: { query: 'logo reveal tech', n: 3 } })));
    assert.ok(sfx.length > 0 && sfx[0].path.endsWith('.wav'));
  } finally { await client.close(); }
});
