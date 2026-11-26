// Build-only visual asset pipeline. Original assets remain intact on any failure.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, 'src/assets/images');
const optimized = path.join(root, 'src/assets/optimized');
const packDir = path.join(root, 'public/optimized/packshots');
const toolsDir = path.join(root, 'node_modules/.sprig-visual-tools');
const flavours = ['rhubarb', 'passion', 'indigo', 'cucumber'];
const digest = (data) => createHash('sha256').update(data).digest('hex');
const warn = (stage, err) => console.warn('[sprig assets] ' + stage + ': ' + String(err).slice(0, 450));

async function tools(group, specs) {
  const dir = path.join(toolsDir, group);
  await fs.mkdir(dir, { recursive: true });
  const req = createRequire(path.join(dir, 'package.json'));
  const names = specs.map(spec => spec.slice(0, spec.lastIndexOf('@')));
  try { for (const name of names) req.resolve(name); return req; } catch {}
  // Pin optional build tools in isolated folders; application lockfile is untouched.
  const result = spawnSync('npm', ['install', '--prefix', dir, '--no-save',
    '--no-package-lock', '--no-audit', '--no-fund', ...specs], {
    cwd: root, stdio: 'inherit', timeout: 90000,
  });
  if (result.status !== 0) throw new Error('Optional asset tools could not be installed');
  return req;
}
async function optimizeImages(sharp) {
  await fs.mkdir(optimized, { recursive: true });
  let before = 0, after = 0, count = 0;
  for (const name of (await fs.readdir(source)).filter(name => /\.(jpe?g|png)$/i.test(name))) {
    const output = path.join(optimized, name + '.webp');
    const original = await fs.readFile(path.join(source, name));
    const maxSide = /^intro_cutout_/.test(name) ? 1200 : /^label_art_/.test(name) ? 2048 : 1800;
    before += original.length;
    try {
      const result = await sharp(original).rotate()
        .resize({ width: maxSide, height: maxSide, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: /^label_art_/.test(name) ? 92 : 88, alphaQuality: 100, effort: 5 })
        .toBuffer();
      if (result.length < original.length) {
        await fs.writeFile(output, result); after += result.length; count++;
      } else {
        await fs.rm(output, { force: true }); after += original.length;
      }
    } catch (error) { await fs.rm(output, { force: true }); after += original.length; warn(name, error); }
  }
  console.log('[sprig assets] ' + count + ' optimized images: ' + before + ' -> ' + after + ' bytes');
}

async function bakePackshots(sharp) {
  await fs.mkdir(packDir, { recursive: true });
  const manifestPath = path.join(packDir, 'manifest.json');
  await fs.writeFile(manifestPath, JSON.stringify({ files: {} }));
  if (process.platform !== 'linux') throw new Error('Headless studio bake currently targets Linux CI');
  const req = await tools('studio', ['playwright-core@1.51.1', '@sparticuz/chromium@133.0.0']);
  let browser, server;
  try {
    const { chromium: playwright } = req('playwright-core');
    const chromium = req('@sparticuz/chromium');
    const { createServer } = await import('vite');
    server = await createServer({
      root, logLevel: 'error', server: { host: '127.0.0.1', port: 0, strictPort: false, hmr: false },
    });
    await server.listen();
    const address = server.httpServer.address();
    if (!address || typeof address === 'string') throw new Error('Local bake server unavailable');
    browser = await playwright.launch({
      executablePath: await chromium.executablePath(),
      args: chromium.args, headless: true, timeout: 30000,
    });
    const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
    await page.goto('http://127.0.0.1:' + address.port + '/scripts/packshot-bake.html', {
      waitUntil: 'domcontentloaded', timeout: 30000,
    });
    await page.waitForFunction(() => window.__sprigPackshots || window.__sprigBakeError, null, { timeout: 90000 });
    const result = await page.evaluate(() => ({ images: window.__sprigPackshots, error: window.__sprigBakeError }));
    if (result.error) throw new Error(result.error);
    const files = {};
    for (const flavour of flavours) {
      const data = result.images?.[flavour];
      if (typeof data !== 'string' || !/^data:image\/(png|webp);base64,/.test(data)) continue;
      const raw = Buffer.from(data.split(',')[1], 'base64');
      const image = sharp(raw);
      const meta = await image.metadata();
      if (!meta.width || !meta.height || !meta.hasAlpha || meta.width < 400 || meta.height < 700) continue;
      const stats = await image.stats();
      if (!stats.channels[3] || stats.channels[3].max < 200 || stats.channels[3].min > 20) continue;
      const webp = await image.webp({ quality: 94, alphaQuality: 100, effort: 5 }).toBuffer();
      const name = flavour + '-' + digest(webp).slice(0, 12) + '.webp';
      await fs.writeFile(path.join(packDir, name), webp); files[flavour] = name;
    }
    await fs.writeFile(manifestPath, JSON.stringify({ files }));
    console.log('[sprig assets] static studio packshots: ' + Object.keys(files).length + '/4');
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (server) await server.close().catch(() => {});
  }
}
let sharp;
try { const req = await tools('encoder', ['sharp@0.34.5']); sharp = req('sharp'); }
catch (error) { warn('WebP encoder unavailable; original art retained', error); }
if (sharp) {
  try { await optimizeImages(sharp); } catch (error) { warn('WebP optimization skipped', error); }
  try { await bakePackshots(sharp); } catch (error) { warn('static packshot bake skipped; browser cache fallback remains', error); }
}
