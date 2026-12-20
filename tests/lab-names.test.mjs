import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const lab = new URL('../lab/', import.meta.url);

test('Every playable prototype uses FLORALAB with a distinct route and summary', async () => {
  const ids = new Set();
  const urls = new Set();
  for (const name of readdirSync(lab)) {
    const catalog = new URL(name + '/catalog.js', lab);
    if (!existsSync(catalog)) continue;
    const projects = Object.values(await import(catalog.href)).filter(p => p?.category === 'prototype');
    for (const project of projects) {
      assert.equal(project.title, 'FLORALAB', name);
      assert.ok(project.summary.trim(), name);
      assert.ok(!ids.has(project.id), name);
      assert.ok(!urls.has(project.game.playUrl), name);
      ids.add(project.id);
      urls.add(project.game.playUrl);
      const html = readFileSync(new URL('index.html', catalog), 'utf8');
      assert.match(html, /<title>FLORALAB<\/title>/, name);
      assert.doesNotMatch(html, /EXP[-_ ]?\d{3}|FLORA\s+LAB/i, name);
    }
  }
  assert.ok(ids.size > 0);
});
