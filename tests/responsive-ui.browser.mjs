// Optional browser regression suite. Run with playwright-core and a local Chrome installation.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { config } from '../server/config.mjs';
import { createApp } from '../server/app.mjs';
import { resolutions } from '../lab/responsive-ui/layout.js';
const { handler } = await createApp(config);
const server = createServer(handler);
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const base = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({ channel: process.env.CHANNEL || 'chrome', headless: true });
const page = await browser.newPage({
  viewport: { width: 1440, height: 900 },
  locale: 'zh-CN',
  acceptDownloads: true,
});
const out = new URL('../.tmp/browser/', import.meta.url);
await mkdir(out, { recursive: true });
const errors = [];
page.setDefaultTimeout(6500);
page.on('pageerror', (e) => {
  console.error(e);
  errors.push(e.message);
});
await page.route('**/*', (r) =>
  r.request().url().startsWith(base) ||
  r.request().url().startsWith('data:') ||
  r.request().url().startsWith('blob:')
    ? r.continue()
    : r.abort(),
);
const el = (s) => page.locator(s).first();
const act = (a) => el('[data-act="' + a + '"]');
const click = (a) => act(a).click();
const field = (k) => el('[data-key="' + k + '"]');
const set = async (k, v) => {
  await field(k).fill(String(v));
  await field(k).press('Tab');
};
const choose = (k, v) => field(k).selectOption(String(v));
const val = async (k) => +(await field(k).inputValue());
const item = (id) => el('.node[data-id="' + id + '"] span');
async function drag(x, y, dx, dy) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 5 });
  await page.mouse.up();
}
async function file(kind) {
  await click('files');
  const [d] = await Promise.all([page.waitForEvent('download'), click('export:' + kind)]);
  const data = await readFile(await d.path());
  assert.ok(data.length > 100);
  await writeFile(new URL(d.suggestedFilename(), out), data);
  return data;
}
async function example(i) {
  await click('case:' + i);
  await el('.cases .on[data-act="case:' + i + '"]').waitFor();
}
try {
  await page.goto(base + '/#/development?category=prototype', { waitUntil: 'domcontentloaded' });
  const link = el('a[href="/lab/responsive-ui/"]');
  await link.waitFor({ timeout: 15000 });
  assert.ok(await el('a[href="/lab/extraction/"]').count());
  assert.equal(
    await page.evaluate(
      () =>
        performance.getEntriesByType('resource').filter((e) => e.name.includes('responsive-ui/main.js'))
          .length,
    ),
    0,
  );
  await link.click();
  await el('#scene[style]').waitFor();
  console.log('PASS portfolio and lazy route');
  const defaults = await val('n.w');
  await set('n.w', 356);
  assert.equal(await val('n.w'), 356);
  await click('undo');
  assert.equal(await val('n.w'), defaults);
  await click('redo');
  assert.equal(await val('n.w'), 356);
  await click('undo');
  let r = await el('#scene').boundingBox();
  await drag(r.x + r.width * 0.13, r.y + r.height * 0.916, 66, -22);
  assert.ok((await val('n.x')) > 100);
  await click('undo');
  await drag(r.x + (r.width * 484) / 1920, r.y + (r.height * 983) / 1080, 30, 0);
  assert.ok((await val('n.w')) > defaults);
  await click('undo');
  await drag(r.x + r.width + 4, r.y + r.height / 2, -60, 0);
  assert.equal(await field('resolution').inputValue(), '-1');
  await click('undo');
  await click('anchor:5');
  assert.equal(await val('n.ax'), 0.5);
  await set('n.px', 0.1);
  assert.equal(await val('n.px'), 0.1);
  await click('undo');
  await click('undo');
  await item('armor').click({ modifiers: ['Shift'] });
  assert.equal(await page.locator('.node.on').count(), 2);
  await click('copy');
  assert.equal(await page.locator('.node.on').count(), 2);
  await click('delete');
  assert.equal(await page.locator('.node.on').count(), 0);
  await item('hp').click();
  await click('lock:hp');
  assert.equal(await field('n.w').isDisabled(), true);
  await click('lock:hp');
  await click('hide:hp');
  assert.ok(await el('[data-id="hp"].dim').count());
  await click('hide:hp');
  console.log('PASS pointer edit, resize, drag edge, anchors, pivot, multi-select, locks, history');
  for (let i = 0; i < 12; i++) {
    await click('library:1');
    await click('new:' + i);
    assert.ok(await field('n.name').inputValue());
    await click('delete');
  }
  await click('library:1');
  await click('new:3');
  await choose('parent', 'status');
  assert.equal(await field('parent').inputValue(), 'status');
  await click('delete');
  console.log('PASS create all 12 types, nesting and delete');
  for (let i = 0; i < 13; i++) {
    await choose('resolution', i);
    assert.ok((await el('#status').innerText()).includes(resolutions[i].join(' × ')));
  }
  await click('rotate');
  assert.match(await el('#status').innerText(), /2532 × 1170/);
  await choose('resolution', 2);
  await click('settings');
  await set('d.dpr', 2);
  assert.match(await el('#status').innerText(), /960 × 540/);
  await set('d.dpr', 1);
  await choose('d.policy', 2);
  assert.equal(await val('d.policy'), 1);
  await set('d.dpi', 192);
  await choose('d.policy', 2);
  assert.match(await el('#status').innerText(), /2×/);
  await choose('d.policy', 1);
  for (let i = 0; i < 5; i++) await choose('d.fit', i);
  await choose('d.fit', 2);
  for (let i = 0; i < 7; i++) await choose('d.device', i);
  await set('d.insets.0', 234);
  assert.equal(await val('d.device'), 7);
  await choose('d.device', 0);
  await click('ins:0');
  await click('view:2');
  assert.equal(await page.locator('#multi canvas').count(), 3);
  await click('view:0');
  console.log('PASS presets, rotate, DPI guard, DPR, scales, cutouts and modes');
  for (let i = 0; i < 4; i++) {
    if (i) await example(i);
    await click('run');
    assert.match(await el('.summary').innerText(), /13 种尺寸/);
    console.log('Report', i, await el('.summary').innerText());
    await writeFile(new URL('case-' + i + '.csv', out), await file('csv'));
    if (i === 0) {
      await el('.issue button').click();
      assert.equal(await page.locator('.node.on').count(), 1);
      await choose('resolution', 2);
    }
    if (i < 3) {
      await click('orientation');
      await click('applyOrientation');
      const summary = await el('.summary').innerText();
      console.log('Fit', i, summary);
      assert.match(summary, /13 通过 · 0 个问题/);
      await writeFile(new URL('fit-' + i + '.csv', out), await file('csv'));
      await click('undo');
    }
    await click('tab:0');
    if (i === 0 || i === 1) {
      await click('view:1');
      const b = await el('#scene').boundingBox();
      const tap = (x, y) => page.mouse.click(b.x + (b.width * x) / 1920, b.y + (b.height * y) / 1080);
      if (!i) {
        await tap(1018, 968);
        await click('view:0');
        await item('ammo').click();
        assert.equal(await field('n.text').inputValue(), '27');
        await click('undo');
      } else {
        await tap(1780, 442);
        await el('#demoAction').click();
        await click('view:0');
        await item('res0').click();
        assert.equal(await field('n.text').inputValue(), '12,460');
        await click('undo');
      }
    }
    if (i === 2) {
      const r = await el('#scene').boundingBox();
      await page.mouse.move(r.x + 0.65 * r.width, r.y + 0.45 * r.height);
      await page.mouse.wheel(0, 67);
      await item('awards').click();
      assert.ok((await val('n.scroll')) > 0);
      await click('view:1');
      const b = await el('#scene').boundingBox();
      await page.mouse.click(b.x + 0.675 * b.width, b.y + 0.853 * b.height);
      await click('view:0');
      await item('progress').click();
      assert.equal(await val('n.value'), 100);
    }
    if (i === 3) {
      await click('view:1');
      const r = await el('#scene').boundingBox();
      await page.mouse.click(r.x + 0.902 * r.width, r.y + 0.062 * r.height);
      await drag(r.x + 0.4 * r.width, r.y + 0.534 * r.height, 0.31 * r.width, 0);
      await click('view:0');
      assert.equal(await page.locator('[data-id="popup"].dim').count(), 0);
      await item('volume').click();
      assert.ok((await val('n.value')) > 82);
    }
  }
  await example(0);
  await item('map').click();
  await click('slice');
  const png = await el('#original').evaluate((c) => c.toDataURL().split(',')[1]);
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), click('upload')]);
  await chooser.setFiles({ name: 'border.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  await el('#regions').getByText('border.png').waitFor();
  await set('cut.borders.0', 21);
  await click('apply');
  assert.ok(await field('n.slice').isChecked());
  assert.equal(await val('n.borders.0'), 21);
  await click('save');
  await el('#notice')
    .getByText(/已保存/)
    .waitFor();
  const json = await file('layout'),
    tree = await file('tree');
  assert.ok(Object.keys(JSON.parse(json).images).length);
  assert.ok(JSON.parse(tree).hierarchy.length);
  const screen = await file('png');
  assert.equal(screen.readUInt32BE(16), 1920);
  assert.equal(screen.readUInt32BE(20), 1080);
  await file('modes');
  await file('collage');
  await page.reload();
  await el('#scene[style]').waitFor();
  await click('files');
  await click('restore');
  await el('#dialog').waitFor({ state: 'hidden' });
  await item('map').click();
  assert.equal(await val('n.borders.0'), 21);
  await click('files');
  await el('#presetName').fill('实验布局');
  await click('preset');
  await click('load:0');
  await el('#dialog').waitFor({ state: 'hidden' });
  await click('files');
  const [imp] = await Promise.all([page.waitForEvent('filechooser'), click('import')]);
  await imp.setFiles({ name: 'tree.json', mimeType: 'application/json', buffer: tree });
  await el('#dialog').waitFor({ state: 'hidden' });
  await item('map').click();
  assert.ok(await field('n.slice').isChecked());
  console.log('PASS PNG slicer, atlas, reports, settings, scrolling, restore and exports');
  await page.setViewportSize({ width: 390, height: 844 });
  await click('showleft');
  await item('hp').click();
  await click('showright');
  await field('n.x').waitFor();
  await el('#stage').click({ position: { x: 5, y: 10 } });
  const box = await act('run').boundingBox();
  assert.ok(box.x + box.width <= 390);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  assert.deepEqual(errors, []);
  console.log('PASS mobile controls, no JS exceptions');
} catch (e) {
  console.error(
    await el('body')
      .innerText()
      .then((t) => t.slice(-850)),
  );
  await page.screenshot({
    path: new URL('error.png', out).pathname.slice(process.platform === 'win32' ? 1 : 0),
  });
  throw e;
} finally {
  await browser.close();
  server.close();
}
