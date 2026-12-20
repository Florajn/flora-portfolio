import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const lab = new URL('../lab/', import.meta.url);

test('Each FLORALAB prototype has a distinct descriptive title and route', async () => {
  const titles = new Set();
  const ids = new Set();
  const urls = new Set();
  for (const name of readdirSync(lab)) {
    const catalog = new URL(name + '/catalog.js', lab);
    if (!existsSync(catalog)) continue;
    const projects = Object.values(await import(catalog.href)).filter(p => p?.category === 'prototype');
    for (const project of projects) {
      assert.match(project.title, /^FLORALAB｜[^\s｜][^｜]*$/, name);
      assert.doesNotMatch(project.title, /EXP[-_ ]?\d+|(?:^|\W)v\d+(\.\d+)*/i, name);
      assert.ok(!titles.has(project.title), name);
      titles.add(project.title);
      assert.ok(project.summary.trim(), name);
      assert.ok(!ids.has(project.id), name);
      assert.ok(!urls.has(project.game.playUrl), name);
      ids.add(project.id);
      urls.add(project.game.playUrl);
      const html = readFileSync(new URL('index.html', catalog), 'utf8');
      assert.equal(html.match(/<title>([^<]+)<\/title>/)?.[1], project.title, name);
      assert.doesNotMatch(html, /EXP[-_ ]?\d{3}|FLORA\s+LAB/i, name);
    }
  }
  assert.ok(ids.size > 0);
});
