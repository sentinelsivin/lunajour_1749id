// Новые функции карточки без экрана: фаза луны, дневник, варианты, живое движение, раскладки печати.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const { Moon, Journal, Variants, Live, Print } = load('moon.js', 'journal.js', 'variants.js', 'live.js', 'print.js');

test('фаза луны: известные новолуния, четверти и полнолуния', () => {
  /* даты из астрономических таблиц */
  assert.equal(Moon.phase('2024-01-11').index, 0);
  assert.equal(Moon.phase('2024-01-18').index, 2);
  assert.equal(Moon.phase('2024-01-25').index, 4);
  assert.equal(Moon.phase('2024-02-02').index, 6);
  assert.equal(Moon.phase('2026-12-24').index, 4);
  assert.ok(Moon.phase('2024-01-25').lit > 0.97);
  assert.ok(Moon.phase('2024-01-11').lit < 0.03);
  assert.equal(Moon.phase('2024-01-14').waxing, true);
  assert.equal(Moon.phase('2024-01-29').waxing, false);
});

test('фаза луны: неверная дата не ломает, а даёт null', () => {
  assert.equal(Moon.phase(''), null);
  assert.equal(Moon.phase('вчера'), null);
  assert.equal(Moon.phase(undefined), null);
});

test('задание дня: одно на дату, меняется со днём, оформление из каталога', () => {
  const { MOTIFS } = load('motifs.js').Motifs;
  assert.deepEqual(Journal.promptFor('2026-12-02'), Journal.promptFor('2026-12-02'));
  assert.notEqual(Journal.promptFor('2026-12-02').text, Journal.promptFor('2026-12-03').text);
  const ids = new Set(MOTIFS.map((m) => m.id));
  const papers = ['smooth', 'lace', 'tablecloth', 'fold4', 'fold8', 'tulle', 'crumple', 'gridfold', 'crochet', 'dotfold', 'damask', 'blossom', 'kraft', 'squares', 'lines'];
  for (const p of Journal.PROMPTS) {
    assert.ok(ids.has(p.motif), `нет фигуры ${p.motif}`);
    assert.ok(papers.includes(p.paper), `нет бумаги ${p.paper}`);
  }
  /* старая дата и пустая строка тоже дают задание */
  assert.ok(Journal.promptFor('1969-05-01').text);
  assert.ok(Journal.promptFor('').text);
});

test('сетка месяца: дни и первая клетка недели', () => {
  /* 1 декабря 2026 — вторник */
  assert.deepEqual(Journal.monthGrid('2026-12'), { year: 2026, month: 12, days: 31, offset: 1, rows: 5 });
  assert.equal(Journal.monthGrid('2026-12', false).offset, 2);
  assert.equal(Journal.monthGrid('2024-02').days, 29);
  assert.equal(Journal.shiftMonth('2026-12', 1), '2027-01');
  assert.equal(Journal.shiftMonth('2026-01', -1), '2025-12');
});

const entries = [
  { id: 'a', date: '2026-12-02', at: 3, mood: 'warm' },
  { id: 'b', date: '2026-12-02', at: 5, mood: 'Warm ' },
  { id: 'c', date: '2026-12-10', at: 4, mood: 'sleepy' },
  { id: 'd', date: '2026-11-30', at: 1, mood: 'yay' },
];

test('дневник: записи по дням, итог месяца по одной на день, настроения', () => {
  const days = Journal.byDay(entries, '2026-12');
  assert.deepEqual([...days.keys()].sort((a, b) => a - b), [2, 10]);
  assert.deepEqual(days.get(2).map((e) => e.id), ['b', 'a']);
  assert.deepEqual(Journal.recap(entries, '2026-12').map((r) => [r.day, r.entry.id]), [[2, 'b'], [10, 'c']]);
  assert.deepEqual(Journal.moods(entries, '2026-12'), [['warm', 2], ['sleepy', 1]]);
  assert.deepEqual(Journal.months(entries), ['2026-12', '2026-11']);
});

test('дневник: та же карточка заменяет свою запись, лишние уходят по лимиту', () => {
  let list = [];
  list = Journal.add(list, { id: 'x1', sig: 's1', at: 1 }).list;
  list = Journal.add(list, { id: 'x2', sig: 's2', at: 2 }).list;
  const again = Journal.add(list, { id: 'x3', sig: 's1', at: 3 });
  assert.equal(again.replaced, 'x1');
  assert.deepEqual(again.list.map((e) => [e.id, e.at]), [['x1', 3], ['x2', 2]]);
  const full = Journal.add(again.list, { id: 'x4', sig: 's4' }, 2);
  assert.deepEqual(full.list.map((e) => e.id), ['x4', 'x1']);
  assert.deepEqual(full.dropped, ['x2']);
});

test('варианты: одно зерно — те же варианты, только подходящие фигуры и бумага', () => {
  const { MOTIFS } = load('motifs.js').Motifs;
  const cat = { motifs: MOTIFS, papers: [{ id: 'smooth' }, { id: 'kraft' }, { id: 'own' }], looks: [{ id: 'film' }, { id: 'bw' }], colors: ['#fff', '#000'] };
  const a = Variants.make(9, 42, cat);
  assert.deepEqual(a, Variants.make(9, 42, cat));
  assert.notDeepEqual(a, Variants.make(9, 43, cat));
  assert.equal(a.length, 9);
  const usable = new Set(Variants.usableMotifs(MOTIFS).map((m) => m.id));
  for (const v of a) {
    assert.ok(usable.has(v.motif));
    assert.notEqual(v.paper, 'own');
    assert.ok(['', 'film', 'bw'].includes(v.look));
  }
  assert.ok(!usable.has('none') && !usable.has('hand-place') && !usable.has('own-mask'));
  /* в коллаже фигура не меняется */
  assert.ok(Variants.make(4, 1, { ...cat, collage: true }).every((v) => v.motif === null));
});

test('живая карточка: движение замыкается по кругу и не меняет исходное', () => {
  const slots = [{ src: {}, x: 0.1, y: 0, zoom: 1.2 }, { src: null, x: 0, y: 0, zoom: 1 }];
  const layers = [{ type: 'sticker', x: 0.5, y: 0.5, size: 0.2, rot: 0 }, { type: 'ink', x: 0.3, y: 0.3 }];
  for (const kind of ['drift', 'breathe', 'parallax', 'sway']) {
    const s = { motion: { live: kind, dur: 4 }, layers };
    const at0 = Live.apply(s, slots, 0);
    const atEnd = Live.apply(s, slots, 4);
    const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${kind}: ${a} ≠ ${b}`);
    at0.slots.forEach((sl, i) => { close(sl.x, atEnd.slots[i].x); close(sl.zoom, atEnd.slots[i].zoom); });
    at0.s.layers.forEach((l, i) => { close(l.x, atEnd.s.layers[i].x); close(l.rot || 0, atEnd.s.layers[i].rot || 0); });
    /* где-то посередине что-то двигается */
    const mid = Live.apply(s, slots, 1);
    const moved = mid.slots[0].x !== 0.1 || mid.slots[0].zoom !== 1.2 || mid.s.layers[0].rot !== 0 || mid.s.layers[0].x !== 0.5;
    assert.ok(moved, kind);
    /* рисунок кистью и пустая ячейка стоят */
    assert.equal(mid.s.layers[1], layers[1]);
    assert.equal(mid.slots[1], slots[1]);
  }
  assert.equal(slots[0].x, 0.1);
  assert.equal(layers[0].rot, 0);
});

test('живая карточка: фото не уезжает так, что видны края снимка', () => {
  /* сдвиг на a доли кадра требует увеличения хотя бы на 2a */
  for (const kind of ['drift', 'parallax']) {
    for (let t = 0; t < 5; t += 0.1) {
      const [sl] = Live.slotsAt(kind, [{ src: {}, x: 0, y: 0, zoom: 1 }], t, 5);
      assert.ok(sl.zoom - 1 >= 2 * Math.max(Math.abs(sl.x), Math.abs(sl.y)) - 1e-9, `${kind} ${t}`);
    }
  }
  /* без движения и без времени всё как было */
  const s = { motion: { live: '', dur: 5 }, layers: [] };
  const slots = [{ src: {}, x: 0, y: 0, zoom: 1 }];
  assert.equal(Live.apply(s, slots, 1).slots, slots);
  assert.equal(Live.apply({ ...s, motion: { live: 'drift', dur: 5 } }, slots, null).slots, slots);
});

test('зин: восемь страниц, каждая на своём месте, верхний ряд перевёрнут', () => {
  const slots = Print.zineSlots(3508, 2480);
  assert.deepEqual(slots.map((s) => s.page), [1, 2, 3, 4, 5, 6, 7, 8]);
  const at = (p) => slots.find((s) => s.page === p);
  /* обложка и задняя обложка рядом в нижнем ряду, развороты 2–3, 4–5, 6–7 соседние */
  assert.equal(at(1).y, 1240);
  assert.equal(at(8).y, 1240);
  assert.equal(Math.abs(at(1).x - at(8).x), 877);
  for (const [a, b] of [[2, 3], [4, 5], [6, 7]]) {
    assert.equal(at(a).y, at(b).y);
    assert.equal(Math.abs(at(a).x - at(b).x), 877);
  }
  assert.ok([2, 3, 4, 5].every((p) => at(p).flip));
  assert.ok([1, 6, 7, 8].every((p) => !at(p).flip));
});

test('лист стикеров: раскладка без наложений и в пределах листа', () => {
  const items = Array.from({ length: 30 }, (_, i) => ({ w: 300 + (i % 4) * 60, h: 260 + (i % 3) * 80 }));
  const placed = Print.shelfPack(items, 2480, 3508, 40);
  assert.ok(placed.length > 10);
  for (const p of placed) {
    assert.ok(p.x >= 40 && p.y >= 40 && p.x + p.w <= 2440 && p.y + p.h <= 3468);
  }
  for (let i = 0; i < placed.length; i++) {
    for (let j = i + 1; j < placed.length; j++) {
      const a = placed[i], b = placed[j];
      assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${i} и ${j} накладываются`);
    }
  }
  /* слишком большой стикер пропускается, а не ломает раскладку */
  assert.equal(Print.shelfPack([{ w: 5000, h: 100 }, { w: 100, h: 100 }], 2480, 3508, 40).length, 1);
  /* повтор набора: целые круги, которые влезают */
  const n = Print.fillCount([{ w: 700, h: 700 }], 2480, 3508, 40);
  assert.equal(n, Print.shelfPack(Array(40).fill({ w: 700, h: 700 }), 2480, 3508, 40).length);
});
