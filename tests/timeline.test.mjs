// Модель влога: длина, стыки, обрезка, наложения и подгонка стыков под такт.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const { Timeline } = load('timeline.js');

function project(...clips) {
  const p = Timeline.newProject();
  clips.forEach(([kind, ms, dur], i) => {
    const m = { id: `m${i}`, kind, name: '', w: 100, h: 100, dur: dur || 0, thumb: '' };
    p.media[m.id] = m;
    Timeline.add(p, [m], p.clips.length);
    const c = p.clips[p.clips.length - 1];
    c.in = 0;
    c.out = ms;
  });
  return p;
}

test('длина ролика и начала клипов', () => {
  const p = project(['image', 3000], ['video', 2000, 10000], ['image', 1500]);
  assert.equal(Timeline.duration(p), 6500);
  assert.deepEqual(Timeline.starts(p), [0, 3000, 5000]);
});

test('скорость меняет длину видео на ленте', () => {
  const p = project(['video', 4000, 10000]);
  p.clips[0].speed = 2;
  assert.equal(Timeline.duration(p), 2000);
});

test('обрезка не даёт клипу стать короче минимума и длиннее файла', () => {
  const p = project(['video', 4000, 5000]);
  Timeline.trim(p, 0, 'out', 100);
  assert.equal(p.clips[0].out, Timeline.MIN_MS);
  Timeline.trim(p, 0, 'out', 99999);
  assert.equal(p.clips[0].out, 5000);
});

test('разрезать посередине: два клипа, общая длина та же', () => {
  const p = project(['video', 4000, 4000]);
  assert.ok(Timeline.canSplit(p, 1500));
  Timeline.split(p, 1500);
  assert.equal(p.clips.length, 2);
  assert.equal(Timeline.duration(p), 4000);
  assert.deepEqual(Timeline.starts(p), [0, 1500]);
});

test('ближайшее значение: только в пределах near', () => {
  assert.equal(Timeline.nearest([0, 1000, 2000], 1080, 100), 1000);
  assert.equal(Timeline.nearest([0, 1000, 2000], 1500, 100), null);
});

test('эффект на время: без появления и затухания, надпись — с ними', () => {
  const p = project(['image', 6000]);
  const fx = Timeline.addOverlay(p, { type: 'effect', fx: 'glitch' }, 1000);
  const text = Timeline.addOverlay(p, { type: 'text', text: 'привет' }, 1000);
  assert.deepEqual([fx.anim, fx.fadeOut], ['', false]);
  assert.deepEqual([text.anim, text.fadeOut], ['pop', true]);
  assert.deepEqual([fx.start, fx.end], [1000, 4000]);
});

test('наложения после обрезки не висят за концом ролика', () => {
  const p = project(['image', 6000]);
  const o = Timeline.addOverlay(p, { type: 'effect', fx: 'glitch' }, 4000);
  p.clips[0].out = 3000;
  Timeline.fitOverlays(p);
  assert.ok(o.end <= 3000 && o.start <= o.end - Timeline.MIN_MS);
});

test('стыки под такт: каждый конец клипа встаёт на такт', () => {
  const beat = 555.6;
  const beats = Array.from({ length: 40 }, (_, k) => k * beat);
  const p = project(['image', 3000], ['image', 3000], ['video', 2500, 2600]);
  const moved = Timeline.fitToBeats(p, beats);
  assert.equal(moved, 3);
  const ends = Timeline.starts(p).map((s, i) => s + Timeline.len(p.clips[i]));
  ends.forEach((e) => {
    const k = Math.round(e / beat);
    assert.ok(Math.abs(e - k * beat) < 1, `стык ${e} не на такте`);
  });
  /* видео не тянется дальше файла: 2600 мс файла, ближайший доступный такт раньше */
  assert.ok(p.clips[2].out <= 2600);
});

test('стыки под такт: если такты уже совпадают, ничего не меняется', () => {
  const p = project(['image', 1000], ['image', 1000]);
  assert.equal(Timeline.fitToBeats(p, [0, 1000, 2000, 3000]), 0);
});

test('ряды наложений: эффекты раскладываются отдельно от надписей', () => {
  const p = project(['image', 9000]);
  Timeline.addOverlay(p, { type: 'text', text: 'а' }, 0);
  Timeline.addOverlay(p, { type: 'text', text: 'б' }, 1000);
  Timeline.addOverlay(p, { type: 'effect', fx: 'glitch' }, 500);
  const isFx = (o) => o.layer.type === 'effect';
  assert.equal(Timeline.overlayRows(p, isFx).rows, 1);
  assert.equal(Timeline.overlayRows(p, (o) => !isFx(o)).rows, 2);
  assert.equal(Timeline.overlayRows(p).rows, 3);
});

test('ненужные файлы: картинка своей фигуры клипа не считается лишней', () => {
  const p = project(['image', 3000]);
  p.media.mask1 = { id: 'mask1', kind: 'mask' };
  p.media.junk = { id: 'junk', kind: 'image' };
  p.clips[0].shape = { motif: 'own-mask', mask: 'mask1' };
  assert.deepEqual([...Timeline.unused(p)], ['junk']);
});

test('ненужные файлы: свой стикер в карточке клипа не считается лишним', () => {
  const p = project(['image', 3000]);
  p.media.cs = { id: 'cs', kind: 'sticker' };
  p.media.junk = { id: 'junk', kind: 'image' };
  p.clips[0].card = { layers: [{ type: 'sticker', img: 'cs' }, { type: 'text', text: 'hi' }] };
  assert.deepEqual([...Timeline.unused(p)], ['junk']);
});

test('новое фото добавляется без движения, у видео поля движения нет', () => {
  const p = project(['image', 3000], ['video', 2000, 5000]);
  assert.equal(p.clips[0].move, 'none');
  assert.equal(p.clips[1].move, undefined);
});

test('озвучка: запись не считается лишним файлом, появляется и уходит без анимации', () => {
  const p = project(['image', 6000]);
  p.media.v1 = { id: 'v1', kind: 'voice' };
  const o = Timeline.addOverlay(p, { type: 'voice', media: 'v1', from: 0, dur: 2000 }, 1000);
  assert.deepEqual([o.anim, o.fadeOut], ['', false]);
  assert.deepEqual([...Timeline.unused(p)], []);
});

test('наложения едут за своим клипом при удалении, перестановке и обрезке', () => {
  const p = project(['image', 2000], ['image', 3000], ['image', 4000]);
  const [a, b, c] = p.clips.map((x) => x.id);
  const onB = Timeline.addOverlay(p, { type: 'text', text: 'b' }, 2500);
  const onC = Timeline.addOverlay(p, { type: 'text', text: 'c' }, 5500);
  onC.end = 7000;
  p.cover = { at: 6000 };
  // обрезка первого клипа: всё дальше сдвигается на ту же величину
  let keep = Timeline.anchors(p);
  Timeline.trim(p, 0, 'out', 1000);
  Timeline.reanchor(p, keep);
  assert.deepEqual([onB.start, onC.start, onC.end, p.cover.at], [1500, 4500, 6000, 5000]);
  // перестановка: надпись клипа C уезжает с ним в начало
  keep = Timeline.anchors(p);
  Timeline.move(p, 2, 0);
  Timeline.reanchor(p, keep);
  assert.deepEqual(p.clips.map((x) => x.id), [c, a, b]);
  assert.deepEqual([onC.start, onC.end, onB.start], [500, 2000, 5500]);
  // удаление B: надпись целиком на нём уходит вместе с ним
  keep = Timeline.anchors(p);
  Timeline.remove(p, 2);
  Timeline.reanchor(p, keep);
  assert.deepEqual(p.overlays.map((o) => o.id), [onC.id]);
});

test('надпись длиннее удалённого клипа встаёт на его место остатком', () => {
  const p = project(['image', 2000], ['image', 2000], ['image', 4000]);
  const o = Timeline.addOverlay(p, { type: 'text', text: 'x' }, 2500);
  o.end = 6000;
  const keep = Timeline.anchors(p);
  Timeline.remove(p, 1);
  Timeline.reanchor(p, keep);
  assert.deepEqual([o.start, o.end], [2000, 4000]);
});

test('правка, которая сама двигает наложение, не сдвигается второй раз', () => {
  const p = project(['image', 2000], ['image', 2000]);
  const o = Timeline.addOverlay(p, { type: 'text', text: 'x' }, 2500);
  const keep = Timeline.anchors(p);
  Timeline.trim(p, 0, 'out', 1000);
  o.start = 100;
  o.end = 900;
  Timeline.reanchor(p, keep);
  assert.deepEqual([o.start, o.end], [100, 900]);
});

test('история отмены: миниатюры не копируются, но возвращаются', () => {
  const h = Timeline.history();
  const p = Timeline.newProject();
  p.media.x = { id: 'x', kind: 'image', thumb: 'data:big' };
  h.push(p);
  p.clips.push({ id: 'c' });
  const back = h.undo(p);
  assert.equal(back.media.x.thumb, 'data:big');
  assert.equal(back.clips.length, 0);
});

test('без пауз: клип делится, надписи на нём сдвигаются на вырезанное', () => {
  const p = project(['image', 1000], ['video', 6000, 6000], ['image', 2000]);
  const id = p.clips[1].id;
  const onWord = Timeline.addOverlay(p, { type: 'text', text: 'слово' }, 1000 + 4000);
  onWord.end = 1000 + 4500;
  const after = Timeline.addOverlay(p, { type: 'text', text: 'после' }, 7500);
  const keep = Timeline.anchors(p);
  // вырезаем 1–3 с клипа
  Timeline.keepOnly(p, 1, [{ from: 0, to: 1000 }, { from: 3000, to: 6000 }]);
  Timeline.reanchor(p, keep);
  assert.equal(p.clips.length, 4);
  assert.equal(p.clips[1].id, id);
  assert.deepEqual(p.clips.slice(1, 3).map((c) => [c.in, c.out]), [[0, 1000], [3000, 6000]]);
  assert.deepEqual([onWord.start, onWord.end], [3000, 3500]);
  assert.equal(after.start, 5500);
});

test('без пауз: конец надписи тоже считается по вырезанному, строки не наезжают', () => {
  const p = project(['video', 6000, 6000]);
  const a = Timeline.addOverlay(p, { type: 'text', text: 'a' }, 0);
  a.end = 2500; // кончается внутри вырезанной паузы
  const b = Timeline.addOverlay(p, { type: 'text', text: 'b' }, 3000);
  b.end = 5000;
  Timeline.keepOnly(p, 0, [{ from: 0, to: 2000 }, { from: 3000, to: 6000 }]);
  assert.deepEqual([a.start, a.end, b.start, b.end], [0, 2000, 2000, 4000]);
});
