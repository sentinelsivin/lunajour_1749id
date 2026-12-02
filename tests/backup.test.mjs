// Резервная копия всего приложения: файлы внутри данных возвращаются теми же, чужой или обрезанный файл не открывается.
import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const { Backup } = load('backup.js');

const bytes = async (b) => [...new Uint8Array(await b.arrayBuffer())];

test('сохранить и открыть: ключи, вложенные файлы, буферы и настройки те же', async () => {
  const photo = new Blob(['фото'], { type: 'image/jpeg' });
  const clip = new Blob([new Uint8Array(70000).fill(9)], { type: 'video/mp4' });
  const entries = [
    ['draft', { state: { motif: 'star-ring', note: { title: 'Привет' } }, slots: [{ x: 0.1, blob: photo, kind: 'image' }, { x: 0, blob: null }] }],
    ['vlogs', { current: 'p1', list: [{ id: 'p1', name: '2 декабря', clips: 1 }] }],
    ['vlog-m-c1', clip],
    ['buf', new Uint8Array([1, 2, 3]).buffer],
    ['empty', null],
    ['n', 42],
  ];
  const file = Backup.pack(entries, { 'lunajour-theme': 'light' });
  const back = await Backup.unpack(new Blob([file]));
  assert.deepEqual(back.entries.map(([k]) => k), entries.map(([k]) => k));
  const draft = back.entries[0][1];
  assert.equal(draft.state.note.title, 'Привет');
  assert.deepEqual(await bytes(draft.slots[0].blob), await bytes(photo));
  assert.equal(draft.slots[0].blob.type, 'image/jpeg');
  assert.equal(draft.slots[1].blob, null);
  assert.deepEqual(back.entries[1][1], entries[1][1]);
  assert.deepEqual(await bytes(back.entries[2][1]), await bytes(clip));
  assert.equal(back.entries[2][1].type, 'video/mp4');
  assert.deepEqual([...new Uint8Array(back.entries[3][1])], [1, 2, 3]);
  assert.equal(back.entries[4][1], null);
  assert.equal(back.entries[5][1], 42);
  assert.deepEqual(back.local, { 'lunajour-theme': 'light' });
  assert.ok(back.at > 0);
});

test('файл с именем (шрифт, своя музыка) возвращается с тем же именем', async () => {
  const font = new File(['шрифт'], 'Мой.ttf', { type: 'font/ttf' });
  const back = await Backup.unpack(Backup.pack([['myFonts', [{ id: 'a', name: 'Мой', blob: font }]]]));
  const f = back.entries[0][1][0].blob;
  assert.equal(f.name, 'Мой.ttf');
  assert.deepEqual(await bytes(f), await bytes(font));
});

test('чужой, пустой или обрезанный файл не открывается', async () => {
  await assert.rejects(Backup.unpack(new Blob(['просто текст'])));
  await assert.rejects(Backup.unpack(new Blob([])));
  const file = Backup.pack([['vlog-m-x', new Blob([new Uint8Array(1000)])]]);
  await assert.rejects(Backup.unpack(file.slice(0, file.size - 10)));
});

test('что в копии: ролики с клипами, дневник, стили, звуки, шрифты', () => {
  const s = Backup.summary([
    ['cards', [{ id: 'a' }, { id: 'b' }]],
    ['vlogs', { list: [{ clips: 3 }, { clips: 0 }, { clips: 1 }] }],
    ['journal', [{}, {}]],
    ['styles', [{}]],
    ['sounds', []],
  ]);
  assert.deepEqual(s, { cards: 2, vlogs: 2, journal: 2, styles: 1, sounds: 0, fonts: 0 });
});
