import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { popupLayout, popupSides } from '../js/popup-layout.js';

describe('popup layout', () => {
  test('keeps the popup under the top controls and above the bottom ones', () => {
    assert.deepEqual(popupLayout({ mapHeight: 543, topReach: 112, bottomReach: 72 }), {
      paddingTop: 120,
      paddingBottom: 80,
      maxContentHeight: 301,
    });
  });

  test('keeps a usual margin at the bottom when nothing covers it', () => {
    const layout = popupLayout({ mapHeight: 800, topReach: 90, bottomReach: 0 });
    assert.equal(layout.paddingBottom, 24);
    assert.equal(layout.maxContentHeight, 636);
  });

  test('on a short map, gives up room at the bottom before shrinking the popup too much', () => {
    assert.deepEqual(popupLayout({ mapHeight: 256, topReach: 40, bottomReach: 72 }), {
      paddingTop: 48,
      paddingBottom: 46,
      maxContentHeight: 120,
    });
  });

  test('on a very short map, lets the popup go under the top controls to stay on the map', () => {
    assert.deepEqual(popupLayout({ mapHeight: 200, topReach: 112, bottomReach: 72 }), {
      paddingTop: 38,
      paddingBottom: 0,
      maxContentHeight: 120,
    });
  });

  test('never gives a negative margin, even on a map smaller than the popup', () => {
    const layout = popupLayout({ mapHeight: 100, topReach: 112, bottomReach: 72 });
    assert.equal(layout.paddingTop, 0);
    assert.equal(layout.paddingBottom, 0);
  });
});

describe('popup layout on a map that runs past the window', () => {
  test('keeps the popup in the part of the map that the window shows', () => {
    // Reaches are counted from the edges of that part.
    const layout = popupLayout({ mapHeight: 500, hiddenTop: 40, hiddenBottom: 60, topReach: 50, bottomReach: 70 });
    assert.deepEqual(layout, { paddingTop: 98, paddingBottom: 138, maxContentHeight: 222 });
  });
});

describe('popup sides', () => {
  const sides = { popupWidth: 292, leftReach: 0, rightReach: 0 };

  test('keeps the usual margin on both sides when no control is there', () => {
    assert.deepEqual(popupSides({ ...sides, mapWidth: 860 }), { paddingLeft: 24, paddingRight: 24 });
  });

  test('keeps the popup beside a control on the left or on the right', () => {
    assert.equal(popupSides({ ...sides, mapWidth: 390, leftReach: 58 }).paddingLeft, 66);
    assert.equal(popupSides({ ...sides, mapWidth: 860, rightReach: 44 }).paddingRight, 52);
  });

  test('ignores a control that the popup cannot avoid on a narrow map', () => {
    assert.deepEqual(popupSides({ ...sides, mapWidth: 360, leftReach: 58 }), {
      paddingLeft: 24,
      paddingRight: 24,
    });
  });

  test('centres the popup on a map too narrow for the usual margins', () => {
    assert.deepEqual(popupSides({ ...sides, mapWidth: 320 }), { paddingLeft: 14, paddingRight: 14 });
  });

  test('gives no margin on a map narrower than the popup', () => {
    assert.deepEqual(popupSides({ ...sides, mapWidth: 280 }), { paddingLeft: 0, paddingRight: 0 });
  });
});
