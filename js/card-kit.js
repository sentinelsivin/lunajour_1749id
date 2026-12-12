/* Общее для карточки и ролика: пустая карточка, цвета, наборы стикеров, вырезка фона, «Недавние».
   Подключается и в приложении карточек (index.html), и в приложении роликов (video.html). */
window.CardKit = (function () {
  const { WORD_FONTS } = window.Motifs;
  const { Render, Store, Scanner, I18n } = window;
  const { canvas } = Render;
  const { t } = I18n;

  const PAPER_COLORS = ['#f0ede5', '#ffffff', '#efe2cb', '#b8c5d6', '#6c9fe0', '#a78bfa', '#f5a3c7', '#ffe27a', '#3171c6', '#3a1a5e', '#0d1a2e', '#0a0a0a'];
  const TINT_COLORS = ['#c0392b', '#f5a3c7', '#f4c6cf', '#e8913a', '#ffe27a', '#86c96b', '#7b8040', '#a9c1e6', '#6c9fe0', '#3171c6', '#a78bfa', '#fbfaf6', '#0a0a0a'];

  const today = () => new Date().toLocaleDateString('sv-SE');
  /* номер карточки: та же карточка, сохранённая ещё раз, заменяет свою запись в дневнике */
  const newCid = () => `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const defaults = () => ({
    cid: newCid(),
    /* новая карточка: фото на весь лист и без фигуры; фигуру и бумагу добавляют сами */
    motif: 'none', seed: 7, size: 1, density: 1, ghost: 0, scatter: false, effect: 'none', word: '', wordFont: WORD_FONTS[0].id,
    pieces: [],
    orbit: { x: 0.5, y: 0.46, size: 1, rot: -24 },
    paper: 'crumple', paperColor: PAPER_COLORS[0], paperPos: 'photo', ratio: '4:5', collage: '', tints: {}, marks: {}, layers: [],
    fx: { id: '', color: '', text: '', font: '', style: '', amount: 1, seed: 1, boxes: [], mask: 'all', brush: [], brushSize: 1, live: true },
    fx2: { id: '', color: '', text: '', font: '', style: '', amount: 1, seed: 2, boxes: [], mask: 'all', brush: [], brushSize: 1, live: true },
    scan: Scanner.defaults(),
    /* цвет фото: значения ползунков; look и mix помнят выбранный шаблон и его силу */
    adjust: {
      b: 0, c: 0, s: 0, w: 0, g: 0, t: 0, sh: 0, hl: 0, f: 0, v: 0, k: 0, kR: 8, kT: 0, cl: 0, gl: 0, glR: 40, glN: 0, ca: 0,
      tsC: '#1f6f78', tsA: 0, thC: '#ffb680', thA: 0, stC: '#e1d3b3', stA: 0, lut: '', lutA: 100, lkA: 0, lkC: '#ff9a2e', lkS: 'right', spA: 0, spT: 'rays', spS: 1, spC: '#ffffff', fl: 0, ds: '', dsD: '', dsC: '#ff8a1f',
      look: '', mix: 1,
    },
    note: { title: '', place: '', date: today(), showDate: false, moon: false, size: 'm', mood: '', font: 'sexsmith', color: 'auto' },
    /* что делаем: картинку или ролик. motion: длина ролика (с), смена фото серии (с), музыка, её начало (с) и громкость */
    out: 'photo',
    /* мой ник на этой карточке: true, false или не задан (тогда как в «Моём наборе») */
    sign: null,
    motion: { dur: 5, per: 0.6, track: '', mStart: 0, mVol: 80, wipe: false, txt: '', txtAt: 0.5, txtGap: 0.7, txtAll: false },
  });

  /* последние выбранные фигуры, эффекты и стикеры: раздел «Недавние» в начале каждого каталога.
     Хранятся в общей памяти, поэтому недавние стикеры одни и те же в карточке и в ролике. */
  let recent = {};
  function remember(kind, id) {
    if (!id || id === 'none') return;
    recent = { ...recent, [kind]: [id, ...(recent[kind] || []).filter((x) => x !== id)].slice(0, 12) };
    Store.set('recent', recent);
  }
  const recentOf = (kind) => recent[kind] || [];
  const loadRecent = () => Store.get('recent').then((r) => { if (r && typeof r === 'object') recent = r; return recent; }).catch(() => recent);

  /* ошибка в наборе стикеров: экран может подставить свою подсказку (KitToast), иначе просто в консоль */
  const toast = (text) => (window.KitToast ? window.KitToast(text) : console.warn(text));

  /* значок по id: из готовых или из дудлов (дудлы белые, как маркером по фото) */
  function vecDef(id) {
    const v = Render.VECTORS.find((x) => x.id === id);
    if (v) return v;
    const d = Render.DOODLES.find(([x]) => x === id);
    return d ? { id: d[0], name: d[1], color: '#ffffff', size: 0.16 } : null;
  }

  const PACK_TABS = [
    ['figures', 'Фигурки'], ['cats', 'Котики'], ['retro', 'Ретро-техника'], ['chrome', 'Хром'], ['objects', 'Мелочи'],
    ['tins', 'Шкатулки'],
  ];

  function isolateSticker(sticker) {
    const { width, height } = sticker;
    const ctx = sticker.getContext('2d');
    const pixels = ctx.getImageData(0, 0, width, height);
    const { data } = pixels;
    const labels = new Int32Array(width * height);
    const queue = new Int32Array(labels.length);
    let best = 0;
    let bestArea = 0;
    let label = 0;
    let tail = 0;
    const visit = (p) => {
      if (labels[p] || data[p * 4 + 3] < 24) return;
      labels[p] = label;
      queue[tail++] = p;
    };
    for (let start = 0; start < labels.length; start++) {
      if (labels[start] || data[start * 4 + 3] < 24) continue;
      label++;
      tail = 0;
      visit(start);
      for (let head = 0; head < tail; head++) {
        const p = queue[head];
        const x = p % width;
        if (x > 0) visit(p - 1);
        if (x + 1 < width) visit(p + 1);
        if (p >= width) visit(p - width);
        if (p + width < labels.length) visit(p + width);
      }
      if (tail > bestArea) { bestArea = tail; best = label; }
    }
    if (best) {
      for (let p = 0; p < labels.length; p++) {
        if (labels[p] !== best) data[p * 4 + 3] = 0;
      }
      ctx.putImageData(pixels, 0, 0);
    }
    return sticker;
  }

  function packCutout(image, rect, tolerance, maxSize, openings, disc) {
    const [left, top, right, bottom] = rect;
    const sw = (right - left) * image.naturalWidth;
    const sh = (bottom - top) * image.naturalHeight;
    const scale = Math.min(1, maxSize / Math.max(sw, sh));
    // cutBackground определяет цвет фона по непрозрачным пикселям на краю.
    const crop = canvas(sw * scale, sh * scale);
    const context = crop.getContext('2d');
    const localX = (x) => (x - left) / (right - left);
    const localY = (y) => (y - top) / (bottom - top);
    if (disc) {
      const [x, y, radius] = disc;
      context.beginPath();
      context.arc(localX(x) * crop.width, localY(y) * crop.height, radius * crop.width / (right - left), 0, Math.PI * 2);
      context.clip();
    }
    context.drawImage(image, left * image.naturalWidth, top * image.naturalHeight, sw, sh, 0, 0, crop.width, crop.height);
    if (disc) return crop;
    const holes = openings.map(([x, y]) => [localX(x), localY(y)]);
    const sticker = tolerance ? cutBackground(crop, tolerance, 'edge', 0, holes) : crop;
    if (!sticker) throw new Error('Could not read sticker background');
    return isolateSticker(sticker);
  }

  function stickerSheetUrl(file) {
    const url = new URL(`templates/stickers/${file}`, document.baseURI);
    if (url.protocol !== 'file:') return url.href;
    // У file:// отдельный origin для каждого файла. Data URL позволяет читать Canvas.
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = `${url.href}.js`;
      script.onload = () => {
        const data = script.dataset.image;
        script.remove();
        if (data) resolve(data);
        else reject(new Error(`Empty sticker source: ${file}`));
      };
      script.onerror = (error) => { script.remove(); reject(error); };
      document.head.append(script);
    });
  }

  /* Кнопки набора стикеров в grid. pick(id, makeBlob) решает, куда положить стикер: makeBlob вырезает его
     с листа в полном размере. Набором пользуются и карточка, и влог. Возвращает обещание: true, если что-то не загрузилось. */
  function fillStickerPack(grid, set, name, pick) {
    let number = 0;
    const previews = [];
    for (const [category, file, tolerance, boxes, screen] of window.StickerPacks) {
      if (category !== set) continue;
      const image = new Image();
      const loaded = Promise.resolve(stickerSheetUrl(file)).then((url) => new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = reject;
        image.src = url;
      }));
      const regions = boxes.length ? boxes : [[0, 0, 1, 1]];
      regions.forEach((rect, index) => {
        const detail = window.StickerPackDetails[file]?.[index];
        const openings = detail?.openings || (screen ? [screen] : []);
        const disc = detail?.disc;
        const id = `pack:${file}:${index}${screen ? ':open' : ''}:clean${detail ? ':detail' : ''}`;
        const button = document.createElement('button');
        button.type = 'button';
        button.hidden = true;
        button.title = `${t(name)} · ${++number}`;
        button.setAttribute('aria-label', button.title);
        grid.append(button);
        const preview = loaded.then(() => {
          if (!button.isConnected) return;
          button.append(packCutout(image, rect, tolerance, 104, openings, disc));
          button.hidden = false;
        });
        previews.push(preview);
        preview.catch((error) => { button.remove(); console.warn('sticker pack preview', file, error); });
        const makeBlob = async () => {
          await loaded;
          const crop = packCutout(image, rect, tolerance, 640, openings, disc);
          return new Promise((resolve) => crop.toBlob(resolve));
        };
        button.onclick = async () => {
          button.disabled = true;
          try {
            await pick(id, makeBlob, button.title);
          } catch {
            toast(t('Эта картинка не открывается.'));
          } finally {
            button.disabled = false;
          }
        };
      });
    }
    return Promise.allSettled(previews).then((results) => results.some((result) => result.status === 'rejected') || !grid.querySelector('button:not([hidden])'));
  }

  /* ---------- убрать фон у картинки-стикера ---------- */
  /* Цвет фона берём самый частый по краю картинки. «Фон вокруг» заливает от краёв всё похожее на него,
     «Этот цвет везде» убирает похожие пиксели по всей картинке. Край выреза мягкий: почти похожие
     пиксели становятся полупрозрачными, чтобы не было белой каймы. */
  function cutBackground(img, tol, mode, edgePx = 1, holes = []) {
    const k = Math.min(1, 2000 / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
    const c = canvas((img.naturalWidth || img.width) * k, (img.naturalHeight || img.height) * k);
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, c.width, c.height);
    const { width: w, height: h } = c;
    const im = x.getImageData(0, 0, w, h);
    const d = im.data;
    /* самый частый цвет по краю, с округлением, чтобы шум JPEG не мешал */
    const counts = new Map();
    const edge = (i) => {
      if (d[i + 3] < 20) return;
      const key = ((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4);
      counts.set(key, (counts.get(key) || 0) + 1);
    };
    for (let px = 0; px < w; px++) { edge(px * 4); edge(((h - 1) * w + px) * 4); }
    for (let py = 0; py < h; py++) { edge(py * w * 4); edge((py * w + w - 1) * 4); }
    let best = -1;
    let top = 0;
    counts.forEach((n, key) => { if (n > top) { top = n; best = key; } });
    if (best < 0) return null;
    /* точный средний цвет среди краевых пикселей этой группы */
    let sr = 0; let sg = 0; let sb = 0; let sn = 0;
    const add = (i) => {
      const key = ((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4);
      if (key === best && d[i + 3] >= 20) { sr += d[i]; sg += d[i + 1]; sb += d[i + 2]; sn++; }
    };
    for (let px = 0; px < w; px++) { add(px * 4); add(((h - 1) * w + px) * 4); }
    for (let py = 0; py < h; py++) { add(py * w * 4); add((py * w + w - 1) * 4); }
    const br = sr / sn; const bg = sg / sn; const bb = sb / sn;
    const soft = tol * 0.5;
    const dist = (i) => Math.hypot(d[i] - br, d[i + 1] - bg, d[i + 2] - bb);
    /* сколько непрозрачности оставить пикселю: 0 у фона, 1 у рисунка, плавно между */
    const keep = (i) => {
      if (d[i + 3] < 20) return 0;
      const v = dist(i);
      return v <= tol ? 0 : v >= tol + soft ? 1 : (v - tol) / soft;
    };
    /* маска непрозрачности 0..1 для каждого пикселя: сначала считаем её, потом чистим края */
    const n = w * h;
    const alpha = new Float32Array(n).fill(1);
    if (mode === 'all') {
      for (let p = 0; p < n; p++) alpha[p] = keep(p * 4);
    } else {
      const seen = new Uint8Array(n);
      const stack = [];
      const push = (p) => { if (!seen[p]) { seen[p] = 1; stack.push(p); } };
      for (let px = 0; px < w; px++) { push(px); push((h - 1) * w + px); }
      for (let py = 0; py < h; py++) { push(py * w); push(py * w + w - 1); }
      for (const [x, y] of holes) {
        if (x >= 0 && x < 1 && y >= 0 && y < 1) push(Math.floor(y * h) * w + Math.floor(x * w));
      }
      while (stack.length) {
        const p = stack.pop();
        const a = keep(p * 4);
        if (a >= 1) continue;
        alpha[p] = a;
        /* дальше растекаемся только от настоящего фона, полупрозрачная кайма не ведёт внутрь рисунка */
        if (a > 0) continue;
        const px = p % w;
        if (px > 0) push(p - 1);
        if (px < w - 1) push(p + 1);
        if (p >= w) push(p - w);
        if (p < w * (h - 1)) push(p + w);
      }
    }

    /* 1. Цвет каймы: в полупрозрачном пикселе вычитаем подмешанный фон, иначе остаётся светлый ореол. */
    for (let p = 0; p < n; p++) {
      const a = alpha[p];
      if (a <= 0.02 || a >= 1) continue;
      const i = p * 4;
      d[i] = Math.max(0, Math.min(255, (d[i] - (1 - a) * br) / a));
      d[i + 1] = Math.max(0, Math.min(255, (d[i + 1] - (1 - a) * bg) / a));
      d[i + 2] = Math.max(0, Math.min(255, (d[i + 2] - (1 - a) * bb) / a));
    }
    /* 2. Подрезаем край на edgePx пикселей: убирает светлую полоску от сжатия JPEG вокруг рисунка. */
    let mask = alpha;
    for (let k = 0; k < edgePx; k++) {
      const next = new Float32Array(n);
      for (let py = 0; py < h; py++) {
        for (let px = 0; px < w; px++) {
          const p = py * w + px;
          let v = mask[p];
          if (px > 0) v = Math.min(v, mask[p - 1]);
          if (px < w - 1) v = Math.min(v, mask[p + 1]);
          if (py > 0) v = Math.min(v, mask[p - w]);
          if (py < h - 1) v = Math.min(v, mask[p + w]);
          next[p] = v;
        }
      }
      mask = next;
    }
    /* 3. Сглаживаем край маски по соседям 3×3: лесенка становится плавной линией. */
    const smooth = new Float32Array(n);
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        let sum = 0;
        let cnt = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const yy = py + dy;
          if (yy < 0 || yy >= h) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const xx = px + dx;
            if (xx < 0 || xx >= w) continue;
            sum += mask[yy * w + xx];
            cnt++;
          }
        }
        smooth[py * w + px] = sum / cnt;
      }
    }
    for (let p = 0; p < n; p++) d[p * 4 + 3] = Math.round(d[p * 4 + 3] * smooth[p]);
    x.putImageData(im, 0, 0);
    return c;
  }

  return { PAPER_COLORS, TINT_COLORS, today, newCid, defaults, remember, recentOf, loadRecent, vecDef, PACK_TABS, fillStickerPack, cutBackground };
})();
