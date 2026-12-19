import { chromium } from 'playwright';
import http from 'node:http';
import { getConfig } from '../server/config.mjs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const folder = mkdtempSync(join(process.env.INVENTORY_RESULTS || tmpdir(), 'exp038-'));
console.log('EXP-038', folder);
process.chdir(folder);
const config = getConfig({ DATA_DIR: join(folder, 'store') });
import { createApp } from '../server/app.mjs';
const { handler } = await createApp(config);
const server = http.createServer(handler);
await new Promise((res) => server.listen(0, '127.0.0.1', res));
const home = 'http://127.0.0.1:' + server.address().port + '/',
  url = home + 'lab/inventory/';
const browser = await chromium
  .launch({ channel: process.env.INVENTORY_BROWSER || 'chrome', headless: true })
  .catch((error) => {
    server.close();
    throw error;
  });
async function page(w = 1440, h = 950, touch = false) {
  const p = await browser.newPage({
    viewport: { width: w, height: h },
    hasTouch: touch,
    isMobile: touch,
  });
  p.on('pageerror', (e) => console.log('ERROR', e));
  p.on('console', (m) => {
    if (m.type() === 'error') console.log('console', m.text().slice(0, 200));
  });
  p.setDefaultTimeout(4000);
  await p.goto(url);
  await p.waitForSelector('.bag');
  return p;
}
async function done() {
  await browser.close();
  server.close();
}

import assert from 'node:assert/strict';
import { writeFileSync, readFileSync } from 'node:fs';
let p,
  results = [];
const state = async () =>
  await p.evaluate(() => JSON.parse(localStorage.getItem('flora.inventory.exp038')));
const act = (k) => '[data-act="' + k + '"]',
  click = (k) => p.click(act(k)),
  tab = (k) => p.click('[data-tab="' + k + '"]'),
  tile = (id) => '.bag [data-id="' + id + '"]';
const get = async (type, c = 'bag') => (await state()).items.find((a) => a.c === c && a.type === type);
const pos = async (sel, x = 0.5, y = 0.5) => {
  const b = await p.locator(sel).first().boundingBox();
  assert(b, sel);
  return [b.x + b.width * x, b.y + b.height * y];
};
const drag = async (from, to, cmd) => {
  await p.mouse.move(...from);
  await p.mouse.down();
  await p.mouse.move(...to, { steps: 5 });
  if (cmd) await p.keyboard.press(cmd);
  await p.mouse.up();
};
const ok = (title) => {
  results.push(title);
  console.log('PASS', title);
};
const wait = (ms) => new Promise((res) => setTimeout(res, ms));
const errors = [];
try {
  p = await page();
  p.on('pageerror', (e) => errors.push(e.message));
  let bag = '.bag .grid';
  assert.equal(Object.keys((await state()).db).length, 48);
  await p.mouse.move(0, 0);
  await p.screenshot({ path: 'desktop.png' });
  await click('use');
  assert.equal((await get('ar', 'equip')).ammo, 10);
  await p.keyboard.press('5');
  assert.equal((await get('ar', 'equip')).ammo, 30);
  ok('装备替换与快捷装填');
  const id = (await get('gauze')).id;
  await p.click(tile(id), { modifiers: ['Control'] });
  await click('one');
  await click('confirm');
  assert.equal((await get('gauze')).qty, 4);
  ok('Ctrl 点击，单个拆分');
  let item = await get('wire');
  await drag(await pos(tile(item.id)), await pos(tile((await get('cell')).id)));
  assert.equal((await get('wire')).x, 3);
  ok('拖拽交换');
  await drag(await pos(tile(item.id)), await pos(bag, 0.95, 0.92), 'Escape');
  assert.equal((await get('wire')).x, 3);
  ok('Esc 取消拖动');
  await drag(await pos(tile(item.id)), await pos('.hot[data-index="7"]'));
  assert.equal((await state()).bar[7], item.id);
  await p.click('.hot[data-index="7"] button', { button: 'right' });
  await click('unbind');
  assert.equal((await state()).bar[7], null);
  ok('拖入快捷栏和右键解绑');
  await p.click(tile(item.id), { modifiers: ['Shift'] });
  assert.equal((await get('wire', 'store'))?.qty, 3);
  await tab('store');
  await drag(await pos('.other [data-id="' + item.id + '"]'), await pos(bag, 0.35, 0.64));
  assert.equal((await get('wire')).x, 3);
  ok('Shift 存入与双窗口拖回');
  await tab('equip');
  const knife = await get('knife');
  await drag(await pos(tile(knife.id)), await pos(bag, 0.95, 5.5 / 7), 'r');
  assert.equal((await get('knife')).r, true);
  ok('拖动时按 R 旋转');
  const before = await state();
  await drag(await pos(tile(knife.id)), await pos(bag, 0.95, 0.98));
  assert.deepEqual(await state(), before);
  ok('非法拖拽回滚');
  await tab('shop');
  await p.selectOption('#shopCat', '食物');
  await p.click('.product [data-act=trade]');
  await p.fill('input[data-trade]', '2');
  await click('confirm');
  assert.equal((await state()).coins, before.coins - 132);
  await p.click(tile((await get('gold')).id));
  await p.click('.inspector [data-act=trade]');
  await click('confirm');
  assert.equal((await state()).coins, before.coins - 132 + 1925);
  ok('购买 2 件与出售结算');
  await tab('work');
  await p.click('[data-type=med]');
  assert.equal((await state()).job.output, 'med');
  await click('cancel');
  assert.equal((await state()).job, null);
  await p.click('[data-type=round]');
  const n = (await get('round')).qty;
  await p.reload();
  await p.waitForSelector('.bag');
  await p.waitForFunction(() => !JSON.parse(localStorage.getItem('flora.inventory.exp038')).job);
  assert.equal((await get('round')).qty, n + 20);
  ok('制作取消、刷新后继续与产出');
  await p.keyboard.press('2');
  await p.keyboard.press('2');
  assert.equal((await get('gauze')).qty, 3);
  const hp = (await state()).hero.health;
  await p.reload();
  await p.waitForSelector('.bag');
  assert.equal((await state()).hero.health, hp);
  ok('快速按键仅使用一次与真实刷新恢复');
  await p.selectOption('#mode', 'fixed');
  await p.selectOption('#mode', 'weight');
  await p.selectOption('#mode', 'grid');
  assert.equal((await state()).mode, 'grid');
  await click('sortConfig');
  await p.selectOption('#sortBy', 'rarity');
  await p.uncheck('#rotate');
  await click('confirm');
  await click('report');
  assert.match(await p.innerText('dialog'), /保留朝向/);
  await click('close');
  ok('模式切换与整理报告');
  await click('dev');
  const report = await p.locator('.debugcols > div:last-child h4').innerText();
  const match = report.match(/(\d+) \/ (\d+)/);
  assert(match && +match[1] >= 32 && match[1] === match[2], report);
  await p.fill('#query', '谷物');
  assert.equal(await p.locator('#entries .product').count(), 1);
  await click('spawn');
  await click('confirm');
  ok('研发测试面板与物品搜索生成');
  await click('play');
  for (const theme of ['sunny', 'fantasy', 'tactical']) {
    const old = await state();
    await p.selectOption('#theme', theme);
    assert.deepEqual(await state(), old);
    assert.equal(await p.locator('body').getAttribute('data-theme'), theme);
  }
  ok('三套皮肤复用相同状态');
  await click('files');
  let dl = p.waitForEvent('download');
  await click('shot');
  await (await dl).saveAs('shot.png');
  assert(readFileSync('shot.png').length > 30000);
  ok('界面 PNG 截图导出');
  await click('files');
  for (let kind of ['items', 'loadout', 'recipes', 'limits', 'state']) {
    dl = p.waitForEvent('download');
    await p.click('[data-act=export][data-kind=' + kind + ']');
    const file = 'export-' + kind + '.json';
    await (await dl).saveAs(file);
    const fc = p.waitForEvent('filechooser');
    await p.click('[data-act=import][data-kind=' + kind + ']');
    await (await fc).setFiles(file);
    await p.waitForSelector('[data-act=confirm]');
    await click('confirm');
    assert.doesNotMatch(await p.innerText('#toasts'), /失败|无效|不匹配/);
    await click('files');
  }
  ok('5 类 JSON 下载与导入确认');
  const custom = JSON.parse(readFileSync('export-items.json')).items[0];
  custom.id = 'custom';
  custom.name = '自定义道具';
  let fc = p.waitForEvent('filechooser');
  await p.click('[data-act=import][data-kind=items]');
  await (
    await fc
  ).setFiles({
    name: 'custom.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ version: 2, items: [custom] })),
  });
  await p.waitForSelector('[data-act=confirm]');
  await click('confirm');
  assert.equal((await state()).db.custom.name, '自定义道具');
  await click('files');
  fc = p.waitForEvent('filechooser');
  await p.click('[data-act=import][data-kind=items]');
  await (
    await fc
  ).setFiles({
    name: 'invalid.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ version: 2, items: [{ ...custom, width: -2 }] })),
  });
  await p.waitForSelector('dialog:has-text("导入失败")');
  ok('导入自定义物品与非法字段拒绝');
  await p.close();
  p = await page(390, 844, true);
  p.on('pageerror', (e) => errors.push(e.message));
  const med = await get('med');
  await p.tap(tile(med.id));
  await p.waitForSelector('dialog[open]');
  await p.tap('dialog [data-act=use]');
  assert.equal((await get('med')).qty, 1);
  const session = await p.context().newCDPSession(p);
  const touch = (type, point) =>
    session.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: point ? [{ x: point[0], y: point[1] }] : [],
    });
  const touchID = (await get('wire')).id;
  await touch('touchStart', await pos(tile(touchID)));
  await wait(550);
  await touch('touchEnd');
  assert(await p.isVisible('#menu'));
  await p.tap('#menu [data-act=split]');
  await p.tap('dialog [data-act=confirm]');
  assert.equal((await get('wire')).qty, 2);
  await touch('touchStart', await pos(tile(touchID)));
  await touch('touchMove', await pos(bag, 0.85, 0.92));
  await touch('touchEnd');
  assert.equal((await get('wire')).x, 8);
  ok('触屏点按、长按菜单、拆分与触摸拖放');
  assert.deepEqual(errors, []);
  await p.close();
  p = await browser.newPage();
  await p.route('https://**/*', (r) => r.abort());
  await p.goto(home + '#/development?category=prototype', { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('text=通用背包与装备系统实验室', { timeout: 10000 });
  const link = p.locator('a[href="/lab/inventory/"]');
  assert.equal(await link.count(), 1);
  const cover = p.locator('img[src$="/lab/inventory/cover.webp"]').first();
  await cover.scrollIntoViewIfNeeded();
  await cover.evaluate((img) => img.decode());
  assert(await cover.evaluate((img) => img.naturalWidth > 0));
  await p.screenshot({ path: 'portfolio.png' });
  await link.click();
  await p.waitForSelector('.bag');
  assert.equal(p.url(), url);
  ok('FLORA 可玩技术原型封面与试玩入口');
} catch (e) {
  console.error(e);
  if (p && !p.isClosed()) {
    console.log('toasts', await p.locator('#toasts').allTextContents());
    await p.screenshot({ path: 'failed.png' });
  }
  process.exitCode = 1;
} finally {
  writeFileSync('results.json', JSON.stringify(results));
  await done();
}
