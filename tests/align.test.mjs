// Выравнивание стикеров: по краям, по центру, распределение; один слой встаёт по карточке.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const { Align } = load('align.js');
const boxes = [{ x: 100, y: 100, w: 40, h: 20 }, { x: 300, y: 200, w: 80, h: 60 }, { x: 180, y: 500, w: 20, h: 100 }];

test('по краям и центру общей рамки', () => {
  assert.deepEqual(Align.align(boxes, 'left').map((p) => p.x), [100, 120, 90]);
  assert.deepEqual(Align.align(boxes, 'right').map((p) => p.x), [320, 300, 330]);
  assert.deepEqual(Align.align(boxes, 'centerX').map((p) => p.x), [210, 210, 210]);
  assert.deepEqual(Align.align(boxes, 'top').map((p) => p.y), [100, 120, 140]);
  assert.deepEqual(Align.align(boxes, 'middle').map((p) => p.y), [320, 320, 320]);
  /* при выравнивании по вертикали x не меняется */
  assert.deepEqual(Align.align(boxes, 'top').map((p) => p.x), [100, 300, 180]);
});

test('распределить: крайние на месте, промежутки равные', () => {
  const out = Align.align(boxes, 'spreadX');
  const sorted = boxes.map((b, i) => ({ l: out[i].x - b.w / 2, r: out[i].x + b.w / 2 })).sort((a, b) => a.l - b.l);
  assert.equal(sorted[0].l, 80);
  assert.equal(sorted[2].r, 340);
  assert.ok(Math.abs((sorted[1].l - sorted[0].r) - (sorted[2].l - sorted[1].r)) < 1e-9);
  /* для двух слоёв распределять нечего */
  assert.deepEqual(Align.align(boxes.slice(0, 2), 'spreadY'), boxes.slice(0, 2).map((b) => ({ x: b.x, y: b.y })));
});

test('один слой — по центру карточки; исходные рамки не меняются; неизвестный режим ничего не трогает', () => {
  assert.deepEqual(Align.align([{ x: 10, y: 20, w: 4, h: 4 }], 'centerX', 1080, 1350), [{ x: 540, y: 20 }]);
  assert.deepEqual(Align.align([{ x: 10, y: 20, w: 4, h: 4 }], 'middle', 1080, 1350), [{ x: 10, y: 675 }]);
  assert.equal(boxes[0].x, 100);
  assert.deepEqual(Align.align(boxes, 'diagonal'), boxes.map((b) => ({ x: b.x, y: b.y })));
});
