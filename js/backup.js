/* Резервная копия всего приложения одним файлом .lunajour: черновик карточки, стили, дневник, ролики с клипами,
   мои звуки и шрифты, свои шаблоны цвета, настройки. Нужна, потому что всё живёт только в памяти этого браузера:
   очистка памяти или новый телефон — и работа пропала бы. Файл открывается на любом устройстве.
   Устройство файла как у .lunavlog: «LUNAJOUR1\n», 4 байта длины заголовка, заголовок JSON, потом файлы подряд.
   Файлы (Blob) в данных заменяются ссылками { __file: номер }, при открытии каждый берётся кусочком файла. */
(function (root) {
  const MAGIC = 'LUNAJOUR1\n';
  const EXT = 'lunajour';

  /* данные → JSON-подобное дерево и список файлов; ArrayBuffer и типизированные массивы тоже идут файлами */
  function flatten(value, files) {
    if (value == null || typeof value !== 'object') return value;
    if (typeof Blob !== 'undefined' && value instanceof Blob) {
      files.push(value);
      return { __file: files.length - 1, __type: value.type || '', __name: value.name || '' };
    }
    if (value instanceof ArrayBuffer) {
      files.push(new Blob([value]));
      return { __file: files.length - 1, __buf: 'ArrayBuffer' };
    }
    if (ArrayBuffer.isView(value)) {
      files.push(new Blob([value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength)]));
      return { __file: files.length - 1, __buf: value.constructor.name };
    }
    if (value instanceof Date) return { __date: value.getTime() };
    if (Array.isArray(value)) return value.map((v) => flatten(v, files));
    const out = {};
    for (const k of Object.keys(value)) out[k] = flatten(value[k], files);
    return out;
  }

  /* обратно: ссылки на файлы становятся Blob (или File с именем), буферы — буферами */
  async function restore(value, blobs) {
    if (value == null || typeof value !== 'object') return value;
    if (Array.isArray(value)) return Promise.all(value.map((v) => restore(v, blobs)));
    if ('__date' in value && Object.keys(value).length === 1) return new Date(value.__date);
    if ('__file' in value) {
      const b = blobs[value.__file];
      if (!b) return null;
      if (value.__buf) {
        const buf = await b.arrayBuffer();
        if (value.__buf === 'ArrayBuffer') return buf;
        const Ctor = root[value.__buf];
        return typeof Ctor === 'function' ? new Ctor(buf) : new Uint8Array(buf);
      }
      const typed = b.slice(0, b.size, value.__type || '');
      return value.__name && typeof File !== 'undefined' ? new File([typed], value.__name, { type: value.__type || '' }) : typed;
    }
    const out = {};
    for (const k of Object.keys(value)) out[k] = await restore(value[k], blobs);
    return out;
  }

  /* entries: [[ключ, значение]] из памяти браузера, local: { ключ: строка } из localStorage */
  function pack(entries, local = {}) {
    const files = [];
    const data = entries.map(([key, value]) => [key, flatten(value, files)]);
    const head = new TextEncoder().encode(JSON.stringify({ v: 1, at: Date.now(), data, local, files: files.map((f) => ({ size: f.size, type: f.type || '' })) }));
    const len = new Uint8Array(4);
    new DataView(len.buffer).setUint32(0, head.length, true);
    return new Blob([MAGIC, len, head, ...files], { type: 'application/octet-stream' });
  }

  /* → { at, entries: [[ключ, значение]], local }; ошибка, если это не копия или файл обрезан */
  async function unpack(file) {
    const n = MAGIC.length;
    const start = new Uint8Array(await file.slice(0, n + 4).arrayBuffer());
    if (start.length < n + 4 || new TextDecoder().decode(start.slice(0, n)) !== MAGIC) throw new Error('not a backup');
    const headLen = new DataView(start.buffer).getUint32(n, true);
    const headAt = n + 4;
    const head = JSON.parse(new TextDecoder().decode(await file.slice(headAt, headAt + headLen).arrayBuffer()));
    if (!head || head.v !== 1 || !Array.isArray(head.data)) throw new Error('bad backup');
    let at = headAt + headLen;
    const blobs = head.files.map((f) => {
      const b = file.slice(at, at + f.size, f.type);
      at += f.size;
      return b;
    });
    if (at > file.size) throw new Error('backup is cut');
    const entries = [];
    for (const [key, value] of head.data) entries.push([key, await restore(value, blobs)]);
    return { at: head.at || 0, entries, local: head.local || {} };
  }

  /* что в копии: для подтверждения перед восстановлением */
  function summary(entries) {
    const get = (k) => (entries.find(([key]) => key === k) || [])[1];
    const vlogs = get('vlogs');
    return {
      cards: Array.isArray(get('cards')) ? get('cards').length : get('draft') ? 1 : 0,
      vlogs: vlogs && Array.isArray(vlogs.list) ? vlogs.list.filter((x) => x.clips).length : 0,
      journal: Array.isArray(get('journal')) ? get('journal').length : 0,
      styles: Array.isArray(get('styles')) ? get('styles').length : 0,
      sounds: Array.isArray(get('sounds')) ? get('sounds').length : 0,
      fonts: Array.isArray(get('myFonts')) ? get('myFonts').length : 0,
    };
  }

  root.Backup = { MAGIC, EXT, pack, unpack, summary, flatten, restore };
})(typeof window !== 'undefined' ? window : globalThis);
