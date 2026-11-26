#!/usr/bin/env node
// npm run setup: one command to make the engine usable from every Claude session.
//   1. install dependencies and the renderer's headless browser
//   2. add this repo as a local plugin marketplace and install the content-engine plugin
//      (MCP server + skill + /content-engine:* commands) at user scope
//   3. retire the older loose registration (user-scope MCP entry, ~/.claude/skills/content-engine)
//   4. run the doctor
// Uses only this repo's own folder (dependencies) and Claude's own plugin commands.
// Nothing touches PATH or shell rc files. Pass --no-claude to skip steps 2-3.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const skipClaude = process.argv.includes('--no-claude');
const step = (s) => console.log(`\n== ${s}`);
const run = (cmd, args, opts = {}) => {
  const r = spawnSync(cmd, args, { cwd: ROOT, stdio: opts.quiet ? 'pipe' : 'inherit', encoding: 'utf8' });
  if (r.status !== 0 && !opts.allowFail) throw new Error(`${cmd} ${args.join(' ')} failed${r.stderr ? `: ${r.stderr.trim()}` : ''}`);
  return r;
};

step('dependencies');
if (Number(process.versions.node.split('.')[0]) < 22) throw new Error(`Node 22+ needed (have ${process.versions.node})`);
if (!fs.existsSync(path.join(ROOT, 'node_modules', 'remotion'))) run('npm', ['ci', '--loglevel=error']);
else console.log('already installed');

step('renderer browser');
const { ensureBrowser } = await import('@remotion/renderer');
await ensureBrowser();
console.log('Chrome Headless Shell ready');

if (!skipClaude) {
  step('Claude plugin');
  const hasClaude = spawnSync('/bin/sh', ['-c', 'command -v claude'], { stdio: 'ignore' }).status === 0;
  if (!hasClaude) console.log('claude CLI not found; skip. Later: claude plugin marketplace add <this folder> && claude plugin install content-engine@content-engine-marketplace');
  else {
    const markets = run('claude', ['plugin', 'marketplace', 'list'], { quiet: true, allowFail: true }).stdout ?? '';
    if (!markets.includes('content-engine-marketplace')) run('claude', ['plugin', 'marketplace', 'add', ROOT]);
    else run('claude', ['plugin', 'marketplace', 'update', 'content-engine-marketplace'], { allowFail: true });
    const installed = run('claude', ['plugin', 'list'], { quiet: true, allowFail: true }).stdout ?? '';
    if (!/content-engine@content-engine-marketplace/.test(installed)) run('claude', ['plugin', 'install', 'content-engine@content-engine-marketplace', '--scope', 'user']);
    else run('claude', ['plugin', 'update', 'content-engine@content-engine-marketplace'], { allowFail: true });

    step('retire the older loose setup');
    const mcp = run('claude', ['mcp', 'get', 'content-engine'], { quiet: true, allowFail: true });
    if (mcp.status === 0 && /Scope: User/i.test(mcp.stdout ?? '') && !/plugin/i.test(mcp.stdout ?? '')) {
      run('claude', ['mcp', 'remove', 'content-engine', '--scope', 'user'], { allowFail: true });
      console.log('removed the user-scope MCP entry (the plugin now provides it)');
    }
    const oldSkill = path.join(os.homedir(), '.claude', 'skills', 'content-engine');
    if (fs.existsSync(path.join(oldSkill, 'SKILL.md')) && !fs.existsSync(path.join(oldSkill, '.claude-plugin'))) {
      const backup = path.join(ROOT, '.work', 'retired-skill-content-engine');
      fs.mkdirSync(path.dirname(backup), { recursive: true });
      fs.rmSync(backup, { recursive: true, force: true });
      fs.renameSync(oldSkill, backup);
      console.log(`moved the standalone skill to ${path.relative(ROOT, backup)} (the plugin ships it now)`);
    }
  }
}

if (!fs.existsSync(path.join(os.homedir(), 'Developer', 'media-studio', 'bin', 'ms')) && !process.env.MEDIA_STUDIO_ROOT) {
  step('media-studio (optional)');
  console.log('Not found. For sound effects, voice, music and lip-sync:');
  console.log('  git clone https://github.com/whyujjwal/media-studio ~/Developer/media-studio');
  console.log('  ~/Developer/media-studio/bin/ms install sfx-kit   (and kokoro-tts, earshot, musetalk, ... see its README)');
}

step('doctor');
const { runDoctor, formatDoctor } = await import('../engine/doctor.mjs');
console.log(formatDoctor(await runDoctor()));
console.log('\nDone. Restart Claude sessions to pick up the plugin. Try: /content-engine:library');
