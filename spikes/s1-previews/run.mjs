// Runs the S-1 spike in a real browser and prints the measurements.
// Usage: S1_SAMPLES_DIR=<folder> node run.mjs [msedge|chrome] [count]
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

if (!process.env.S1_SAMPLES_DIR) {
  console.error('Set S1_SAMPLES_DIR to the folder with Fotos/ and Videos/.');
  process.exit(1);
}
const channel = process.argv[2] ?? 'msedge';
const count = Number(process.argv[3] ?? 300);
const here = fileURLToPath(new URL('.', import.meta.url));
const server = spawn(process.execPath, ['server.mjs'], { cwd: here, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));

const browser = await chromium.launch({ channel, headless: true });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('crash', () => errors.push('page crashed'));
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const heapMb = async () => {
    const { metrics } = await cdp.send('Performance.getMetrics');
    const get = (n) => metrics.find((m) => m.name === n)?.value ?? 0;
    return +(get('JSHeapUsedSize') / 1048576).toFixed(0);
  };
  await page.goto('http://127.0.0.1:4419/');
  await page.waitForFunction(() => window.__spike?.ready, null, { timeout: 120000 });
  console.log(`browser: ${channel} ${browser.version()} · photos per run: ${count}`);
  for (const variant of ['full', 'resize']) {
    const before = await heapMb();
    const summary = await page.evaluate(([v, c]) => window.__spike.series(v, c), [variant, count]);
    const after = await heapMb();
    console.log(JSON.stringify({ ...summary, pageHeapMb: { before, after } }, null, 2));
  }
  const video = await page.evaluate(() => window.__spike.videoFrame());
  console.log('video:', JSON.stringify(video));
  console.log('page errors:', errors.length ? errors : 'none');
} finally {
  await browser.close();
  server.kill();
}
