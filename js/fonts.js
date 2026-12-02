/* Свои шрифты: файл TTF, OTF или WOFF загружается один раз и дальше доступен везде, где выбирают шрифт:
   подпись, надписи и стикеры карточки, надписи ролика, слова-фигуры, ник в «Моём наборе».
   Файлы лежат в памяти браузера (ключ 'myFonts'), при запуске шрифты подключаются заново.
   Когда список меняется, отправляется событие fonts-change: экраны перестраивают свои списки. */
(function () {
  const KEY = 'myFonts';
  let items = [];
  const family = (id) => `LJ Font ${id}`;
  const entry = (it) => ({ id: `u-${it.id}`, name: it.name, css: `"${family(it.id)}", system-ui, sans-serif`, weight: 400, own: true });
  const faces = new Map();

  /* шрифт встаёт в общие списки, из которых читают карточка и ролик */
  function register(it) {
    const e = entry(it);
    [window.Render && window.Render.FONTS, window.Motifs && window.Motifs.WORD_FONTS].forEach((arr) => {
      if (arr && !arr.some((f) => f.id === e.id)) arr.push(e);
    });
  }
  function unregister(id) {
    [window.Render && window.Render.FONTS, window.Motifs && window.Motifs.WORD_FONTS].forEach((arr) => {
      if (!arr) return;
      const k = arr.findIndex((f) => f.id === id);
      if (k >= 0) arr.splice(k, 1);
    });
  }
  async function connect(it) {
    const f = new FontFace(family(it.id), await it.blob.arrayBuffer());
    await f.load();
    document.fonts.add(f);
    faces.set(it.id, f);
  }
  const changed = () => window.dispatchEvent(new Event('fonts-change'));

  async function load() {
    const saved = await window.Store.get(KEY);
    items = Array.isArray(saved) ? saved.filter((x) => x && x.blob) : [];
    for (const it of items) {
      try { await connect(it); register(it); } catch { /* испорченный файл просто не подключится */ }
    }
    if (items.length) changed();
  }

  /* новый шрифт из файла; если файл не шрифт, будет ошибка, и ничего не сохранится */
  async function add(file) {
    const name = String(file.name || '').replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim().slice(0, 28) || 'Мой шрифт';
    const it = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name, blob: file };
    await connect(it);
    if (!(await window.Store.set(KEY, [...items, it]))) {
      document.fonts.delete(faces.get(it.id));
      throw new Error('store');
    }
    items.push(it);
    register(it);
    changed();
    return entry(it);
  }

  async function remove(id) {
    const raw = id.replace(/^u-/, '');
    items = items.filter((x) => x.id !== raw);
    await window.Store.set(KEY, items);
    if (faces.has(raw)) { document.fonts.delete(faces.get(raw)); faces.delete(raw); }
    unregister(id);
    changed();
  }

  window.MyFonts = { load, add, remove, list: () => items.map(entry), ACCEPT: '.ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2' };
})();
