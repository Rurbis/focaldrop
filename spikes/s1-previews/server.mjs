// S-1 spike server: serves this folder and the samples, read-only.
// The samples never enter the repo (D130). S1_SAMPLES_DIR points to a local
// folder with Fotos/ (JPG) and Videos/ (MP4); nothing is copied.
import { createReadStream, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const samples = process.env.S1_SAMPLES_DIR;
if (!samples) {
  console.error('Set S1_SAMPLES_DIR to the folder with Fotos/ and Videos/.');
  process.exit(1);
}
const port = Number(process.env.PORT ?? 4419);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
};
const firstVideo = () => readdirSync(join(samples, 'Videos')).find((n) => /\.mp4$/i.test(n));

function send(res, path, type) {
  const size = statSync(path).size;
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': size, 'Cache-Control': 'no-store' });
  createReadStream(path).pipe(res);
}

createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname === '/samples') {
      const photos = readdirSync(join(samples, 'Fotos')).filter((n) => /\.jpe?g$/i.test(n));
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ photos }));
    }
    if (url.pathname.startsWith('/photo/')) {
      const name = decodeURIComponent(url.pathname.slice(7)).replace(/[\\/]/g, '');
      return send(res, join(samples, 'Fotos', name), 'image/jpeg');
    }
    if (url.pathname === '/video')
      return send(res, join(samples, 'Videos', firstVideo()), 'video/mp4');
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1).replace(/[\\/]/g, '');
    return send(res, join(here, file), types[extname(file)] ?? 'application/octet-stream');
  } catch {
    res.writeHead(404);
    res.end();
  }
}).listen(port, '127.0.0.1', () => console.log(`S-1 spike on http://127.0.0.1:${port}`));
