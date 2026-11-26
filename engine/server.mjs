// A loopback-only static file server used while rendering, so templates load brand
// assets, stock media, voiceovers and SFX Kit sounds by URL. That way the Remotion
// bundle holds only code and never needs rebuilding when the library changes.
//   /<library path>      -> library/
//   /work/<path>         -> .work/
//   /sfx-kit/<path>      -> media-studio/models/sfx-kit/
//   /ms/models/<path>    -> media-studio/models/ (sound index, rendered takes)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { LIBRARY, WORK, SFX_KIT, MEDIA_STUDIO } from './util.mjs';

const TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml',
  '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg', '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff': 'font/woff', '.woff2': 'font/woff2', '.json': 'application/json' };

function resolve(urlPath) {
  const p = decodeURIComponent(urlPath.split('?')[0]).replace(/^\/+/, '');
  const [base, rel] = p.startsWith('work/') ? [WORK, p.slice(5)]
    : p.startsWith('sfx-kit/') ? [SFX_KIT, p.slice(8)]
    : p.startsWith('ms/models/') ? [path.join(MEDIA_STUDIO, 'models'), p.slice(10)]
    : [LIBRARY, p];
  const abs = path.resolve(base, rel);
  return abs.startsWith(base + path.sep) ? abs : null;
}

export function startAssetServer() {
  const server = http.createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    const file = resolve(req.url);
    if (!file || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.statusCode = 404; return res.end('not found'); }
    const size = fs.statSync(file).size;
    const type = TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream';
    const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range ?? '');
    if (range) {
      const start = range[1] ? Number(range[1]) : 0;
      const end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
      res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 });
      return fs.createReadStream(file, { start, end }).pipe(res);
    }
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': size, 'Accept-Ranges': 'bytes' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok({ base: `http://127.0.0.1:${server.address().port}`, close: () => server.close() })));
}
