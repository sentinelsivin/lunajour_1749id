// Звуки ролика без браузера: обрезка, громкость, плавные края, WAV, волна; окно поверх кадра в файлах влога.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const { Sounds } = load('sounds.js');
const { Timeline } = load('timeline.js');
const { VlogFile } = load('vlog-file.js');

const tone = (sec, sr = 1000, v = 0.5, ch = 1) => ({ sampleRate: sr, channels: Array.from({ length: ch }, () => new Float32Array(Math.round(sec * sr)).fill(v)) });

test('обрезка: нужный кусок, громкость, края не громче предела', () => {
  const s = tone(4);
  const c = Sounds.cut(s, { from: 1, to: 3, gain: 0.5 });
  assert.equal(c.channels[0].length, 2000);
  assert.equal(Sounds.duration(c), 2);
  assert.ok(Math.abs(c.channels[0][1000] - 0.25) < 1e-6);
  /* громче вдвое: 0.5 × 3 упирается в 1, а не уходит за предел */
  assert.equal(Sounds.cut(s, { gain: 3 }).channels[0][10], 1);
  /* конец дальше длины и начало меньше нуля не ломают */
  assert.equal(Sounds.cut(s, { from: -5, to: 99 }).channels[0].length, 4000);
  /* исходный звук не меняется */
  assert.equal(s.channels[0][0], 0.5);
});

test('плавные края: начинается и кончается с тишины, середина как была', () => {
  const c = Sounds.cut(tone(2), { fadeIn: 0.5, fadeOut: 0.5 });
  const d = c.channels[0];
  assert.equal(d[0], 0);
  assert.equal(d[d.length - 1], 0);
  assert.ok(d[250] > 0.2 && d[250] < 0.3);
  assert.ok(Math.abs(d[1000] - 0.5) < 1e-6);
});

test('WAV: правильный заголовок и длина данных, стерео перемежается', () => {
  const s = tone(0.01, 8000, 0.5, 2);
  s.channels[1].fill(-0.5);
  const b = Sounds.wav(s);
  const txt = (o, n) => String.fromCharCode(...b.slice(o, o + n));
  const v = new DataView(b.buffer);
  assert.equal(txt(0, 4), 'RIFF');
  assert.equal(txt(8, 4), 'WAVE');
  assert.equal(v.getUint16(22, true), 2);
  assert.equal(v.getUint32(24, true), 8000);
  assert.equal(v.getUint32(40, true), 80 * 2 * 2);
  assert.equal(b.length, 44 + 80 * 4);
  assert.ok(v.getInt16(44, true) > 16000);
  assert.ok(v.getInt16(46, true) < -16000);
});

test('волна: столько столбиков, сколько просили, пик от 0 до 1', () => {
  const s = tone(1);
  s.channels[0][500] = -0.9;
  const pk = Sounds.peaks(s, 10);
  assert.equal(pk.length, 10);
  assert.ok(Math.abs(pk[5] - 0.9) < 1e-6);
  assert.ok(Math.abs(pk[0] - 0.5) < 1e-6);
});

test('звуковые эффекты: у каждого свой номер, название и длина', () => {
  const ids = Sounds.SFX.map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(Sounds.SFX.length >= 8);
  for (const fx of Sounds.SFX) assert.ok(fx.name && fx.sec > 0 && typeof fx.make === 'function', fx.id);
});

test('окно поверх кадра: его файл не лишний и получает новый номер вместе с проектом', () => {
  const p = Timeline.newProject();
  p.media = { a: { id: 'a', kind: 'image' }, w: { id: 'w', kind: 'video' }, sfx: { id: 'sfx', kind: 'voice' }, junk: { id: 'junk', kind: 'image' } };
  p.clips = [{ id: 'c1', media: 'a', kind: 'image', in: 0, out: 3000, speed: 1 }];
  p.overlays = [
    { id: 'o1', start: 0, end: 2000, layer: { type: 'pip', media: 'w', kind: 'video', x: 0.7, y: 0.3, size: 0.4 } },
    { id: 'o2', start: 0, end: 500, layer: { type: 'voice', media: 'sfx', sfx: true, name: 'Вжух' } },
  ];
  assert.deepEqual([...Timeline.unused(p)], ['junk']);
  const q = VlogFile.remap(p, { w: 'W', sfx: 'SFX' });
  assert.equal(q.overlays[0].layer.media, 'W');
  assert.equal(q.overlays[1].layer.media, 'SFX');
});
