// Tests for js/missions.js. Run: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';

const saved = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k) => saved.get(k) ?? null,
  setItem: (k, v) => saved.set(k, v),
  removeItem: (k) => saved.delete(k),
} });
const { CATEGORIES } = await import('../js/config.js');
const { icon } = await import('../js/icons.js');
const { wantedLevel } = await import('../js/missions.js');
const { complete } = await import('../js/store.js');

const overdue = (id, category) => ({ id, category, overdue: true, reward: 100 });

test('an overdue debt counts double, up to 5 stars', () => {
  assert.equal(wantedLevel([overdue('a', 'home')]), 1);
  assert.equal(wantedLevel([overdue('a', 'home'), overdue('b', 'debt')]), 3);
  assert.equal(wantedLevel([{ ...overdue('b', 'debt'), overdue: false }]), 0);
  assert.equal(wantedLevel(['b', 'c', 'd'].map((id) => overdue(id, 'debt'))), 5);
  complete(overdue('b', 'debt'));
  assert.equal(wantedLevel([overdue('a', 'home'), overdue('b', 'debt')]), 1);
});

test('every category has its own label, colour and icon', () => {
  for (const [name, category] of Object.entries(CATEGORIES)) {
    assert.ok(category.label && category.color && category.reward >= 150, name);
    if (category.icon !== 'star') assert.notEqual(icon(category.icon), icon('star'), `${name} has no icon`);
  }
});
