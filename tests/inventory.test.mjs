import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runChecks } from '../lab/inventory/checks.js';
const read = (file) =>
  JSON.parse(readFileSync(new URL('../lab/inventory/' + file + '.json', import.meta.url), 'utf8'));
for (const result of runChecks(read('items'), read('recipes').recipes)) {
  test('EXP-038 · ' + result.title, () => assert.ok(result.ok, result.error));
}
