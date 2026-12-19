// This site serves native modules. Stage a deployable lab subtree without running CMS export.
import { readFile, mkdir, copyFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { responsiveUILab } from '../lab/responsive-ui/catalog.js';
import { art } from '../lab/responsive-ui/examples.js';
import { icons } from '../lab/responsive-ui/icons.js';
import assert from 'node:assert/strict';
const root = new URL('../', import.meta.url);
const dest = new URL('.tmp/exp036/', root);
const files = new Set();
async function include(url) {
  if (files.has(url.href)) return;
  assert.ok(url.href.startsWith(root.href + 'lab/'));
  files.add(url.href);
  const target = new URL(url.href.slice(root.href.length), dest);
  const buf = await readFile(url);
  assert.ok(buf.length);
  if (url.pathname.endsWith('.js')) {
    execFileSync(process.execPath, ['--check', fileURLToPath(url)]);
    for (const [, dep] of buf.toString().matchAll(/from\s+['"](\.\.?\/[^'"]+\.js)['"]/g))
      await include(new URL(dep, url));
  }
  await mkdir(new URL('.', target), { recursive: true });
  await copyFile(url, target);
}
const dir = new URL(responsiveUILab.game.playUrl.slice(1), root);
const html = await readFile(new URL('index.html', dir), 'utf8');
for (const [, href] of html.matchAll(/(?:src|href)="([.][^"]+)"/g)) await include(new URL(href, dir));
for (const f of [
  'catalog.js',
  'index.html',
  'cover.webp',
  'LUCIDE-LICENSE.txt',
  ...art.map((a) => a + '.webp'),
])
  await include(new URL(f, dir));
for (const f of ['app.js', 'game-development.js'])
  execFileSync(process.execPath, ['--check', fileURLToPath(new URL(f, root))]);
assert.match(await readFile(new URL('game-development.js', root), 'utf8'), /responsive-ui\/catalog.js/);
assert.ok(icons.layers);
console.log('EXP-036 · 已构建 ' + files.size + ' 个静态文件至 ' + fileURLToPath(dest));
