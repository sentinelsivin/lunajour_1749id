/* Экран приложения: связывает настройки, камеру, отрисовку и экспорт. */
(function () {
  const { CATEGORIES, MOTIFS, SYMBOLS, DEMO_PIECES, WORD_FONTS, ORBIT_STYLES, makeRng, byId } = window.Motifs;
  const Render = window.Render;
  const { RATIOS, PAPERS, FONTS, renderCard, sampleScene, layout, slotFrame, canvas, clearMasks, paintPaper, drawCover, luminance } = window.Render;
  const { Camera, Export, Store, Templates, I18n, Collages, Scanner, Journal, Moon, Variants, Print, Backup, Align } = window;
  const { t } = I18n;

  const $ = (id) => document.getElementById(id);
  const SAMPLE_TITLE = 'A quiet night';
  const CLIP_MS = 5000;
  const PAPER_COLORS = ['#f0ede5', '#ffffff', '#efe2cb', '#b8c5d6', '#6c9fe0', '#a78bfa', '#f5a3c7', '#ffe27a', '#3171c6', '#3a1a5e', '#0d1a2e', '#0a0a0a'];
  const TEXT_COLORS = ['#0a0a0a', '#f0ede5', '#3171c6', '#a78bfa', '#d7263d'];
  const TINT_COLORS = ['#c0392b', '#f5a3c7', '#f4c6cf', '#e8913a', '#ffe27a', '#86c96b', '#7b8040', '#a9c1e6', '#6c9fe0', '#3171c6', '#a78bfa', '#fbfaf6', '#0a0a0a'];
  const MOODS =['warm', 'calm', 'funny', 'miss you', 'yay', 'sleepy'];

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

  let state = defaults();
  let slots = [];
  /* Свои фото коллажа, которым не хватило ячеек. Встают обратно сами, когда ячеек становится больше:
     другой шаблон, другой вариант раскладки. Так фото не теряются при переходах. */
  let spare = [];
  const assets = { bg: null, bgBlob: null, mask: null, maskBlob: null, maskId: 0, stickers: {}, stickerBlobs: {} };
  /* «Мой набор»: ник в углу и фирменные цвета. Один на все карточки, хранится отдельно от черновика */
  let brand = { handle: '', pos: 'br', font: '', color: '#ffffff', size: 1, alpha: 90, auto: true, colors: [] };
  assets.brand = brand;
  let phase = 'shoot';
  let mode = 'photo';
  let boothIndex = 0;
  let activeSlot = 0;
  let category = 'stars';
  let tab = 'motif';
  let recording = null;
  let busy = false;
  let dirty = true;
  let selected = -1;
  let selectedMark = -1;

  const sample = sampleScene();
  const sampleSrc = { kind: 'sample', el: sample, sw: sample.width, sh: sample.height };
  const newSlot = (src) => ({ src, x: 0, y: 0, zoom: 1, flip: false, turn: 0, tilt: 0 });

  /* ---------- коллаж ---------- */
  const collageTpl = () => (state.collage ? Collages.byId(state.collage) : null);
  const collageGeo = () => Collages.geometry(state.collage, card.width, card.height, state);
  /* Своё фото в ячейке есть, если это не пример и не живая камера. */
  const hasPhoto = (s) => !!(s && s.src && s.src.kind !== 'sample' && s.src.kind !== 'live');
  const nextEmpty = (from) => {
    for (let k = 1; k <= slots.length; k++) {
      const i = (from + k) % slots.length;
      if (!hasPhoto(slots[i])) return i;
    }
    return -1;
  };

  /* Переход между карточкой и коллажами. Свои снимки переезжают по порядку, пустые места остаются пустыми.
     Пока своих снимков нет, во всех ячейках пример, чтобы шаблон было видно. */
  function setCollage(id) {
    /* все свои фото по порядку: из ячеек, из запаса и из серии */
    let own = [...slots.filter(hasPhoto), ...spare];
    if (series) {
      if (slots[0] && !collageTpl()) series.items[series.i] = slots[0];
      const items = series.items.filter(hasPhoto);
      if (items.length) own = [...items, ...spare];
    }
    state.collage = id;
    if (id !== 'calendar') delete state.calDays;
    selectedMark = -1;
    const tpl = collageTpl();
    if (!tpl && own.length > 1 && mode !== 'booth') {
      /* обычная карточка: несколько фото не прячем, а открываем серией */
      series = { items: own, i: 0 };
      slots = [own[0]];
      spare = [];
      activeSlot = 0;
    } else {
      series = null;
      const n = tpl ? Collages.count(id, state) : mode === 'booth' ? 2 : 1;
      const filler = () => (own.length ? (tpl ? null : sampleSrc) : sampleSrc);
      slots = Array.from({ length: n }, (_, i) => own[i] || newSlot(filler()));
      spare = own.slice(n);
      activeSlot = Math.max(0, own.length < n ? own.length : 0);
    }
    syncSeries();
    if (Camera.active && phase === 'shoot' && liveSrc) {
      slots[activeSlot] = newSlot(liveSrc);
      slots[activeSlot].flip = Camera.mirrored;
    }
    syncKind();
    syncSlotUI();
    update();
    if (tpl && phase === 'edit') showHint('collage');
  }

  /* В коллаже фигуры, раскладка бумаги и будка не нужны: прячем их. */
  function syncKind() {
    const on = !!collageTpl();
    if ($('secTabs')) syncSecTabs();
    $('paperPosGroup').hidden = on;
    $('cellTools').hidden = !on;
    $('cellHint').hidden = !on;
    const booth = $('modeSeg').querySelector('[data-v="booth"]');
    booth.hidden = on;
    if (on && mode === 'booth') setMode('photo');
    if (on && tab === 'motif') setTab('collage');
    syncCollages();
  }

  /* Миниатюры шаблонов рисуются той же отрисовкой, что и карточка, с примером в ячейках. */
  const collageThumbs = new Map();
  let thumbSet = '';
  /* свои фото по порядку: из ячеек и запаса, а в серии все её снимки */
  function ownPhotos() {
    if (series && !collageTpl()) return series.items.filter(hasPhoto);
    return [...slots.filter(hasPhoto), ...spare];
  }
  function collageThumb(id) {
    /* в превью свои фото по порядку, как они лягут в ячейки; своих нет — пример */
    const own = ownPhotos().slice(0, 12).map((x) => x.src);
    const srcs = own.length ? own : [thumbSrc()];
    const set = `${I18n.lang}|${srcs.map(srcKey).join(',')}`;
    /* набор фото сменился: старые превью больше не нужны */
    if (set !== thumbSet) { collageThumbs.clear(); thumbSet = set; }
    const key = `${id}|${set}`;
    if (collageThumbs.has(key)) return collageThumbs.get(key);
    const c = canvas(120, 150);
    const s = { ...defaults(), paper: 'smooth', collage: id, note: { ...defaults().note, title: '', showDate: false } };
    const n = id ? Collages.count(id, s) : 1;
    /* ошибка в одном шаблоне не должна ломать весь экран: такой просто останется без миниатюры */
    try {
      renderCard(c.getContext('2d'), s, Array.from({ length: n }, (_, i) => newSlot(srcs[i % srcs.length])), {});
    } catch (err) {
      console.warn('collage thumb', id, err);
    }
    collageThumbs.set(key, c);
    return c;
  }

  /* раздел вкладки «Макет»: недавние, все, сетки, марки… */
  let collageCat = 'all';
  /* «Цвета шаблона» раскрыты или свёрнуты: помним, пока открыт редактор */
  let tintsOpen = false;
  function syncCollages() {
    const grid = $('collageGrid');
    grid.replaceChildren();
    const cats = $('collageCats');
    cats.replaceChildren();
    const rec = recentOf('collage').filter((id) => Collages.byId(id));
    if (collageCat === 'recent' && !rec.length) collageCat = 'all';
    const pickCat = (id) => () => { collageCat = id; document.querySelector('.panels').scrollTop = 0; syncCollages(); };
    if (rec.length) chip(cats, t('Недавние'), collageCat === 'recent', pickCat('recent'));
    chip(cats, t('Все'), collageCat === 'all', pickCat('all'));
    Collages.CATS.forEach((c) => chip(cats, t(c.name), collageCat === c.id, pickCat(c.id)));
    const list = collageCat === 'recent' ? rec.map((id) => Collages.byId(id))
      : Collages.COLLAGES.filter((tpl) => collageCat === 'all' || Collages.catOf(tpl.id) === collageCat);
    /* «Обычная карточка» всегда первой, чтобы из любого раздела можно было вернуться */
    [{ id: '', name: 'Обычная карточка' }, ...list].forEach((tpl) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'thumb';
      b.classList.toggle('on', tpl.id === (state.collage || ''));
      const c = canvas(120, 150);
      c.getContext('2d').drawImage(collageThumb(tpl.id), 0, 0);
      const label = document.createElement('span');
      label.textContent = t(tpl.name);
      b.append(c, label);
      b.onclick = () => {
        remember('collage', tpl.id);
        if (tpl.id === (state.collage || '')) return;
        /* смена шаблона переставляет снимки: записываем их, чтобы «Отменить» вернуло всё как было */
        bankBefore();
        setCollage(tpl.id);
        bankAfter();
      };
      grid.append(b);
    });
    /* по ряду цветов на каждый элемент шаблона, который можно перекрасить; выбор помнится для каждого шаблона */
    const groups = $('tintGroups');
    groups.replaceChildren();
    const id = state.collage;
    /* цвета идут последними: варианты и тексты меняют чаще. Если рядов цветов много, они свёрнуты в «Цвета шаблона» */
    const palette = Collages.paletteOf(id);
    const tintBox = palette.length > 2 ? document.createElement('details') : document.createDocumentFragment();
    if (palette.length > 2) {
      tintBox.className = 'tint-details';
      tintBox.open = tintsOpen;
      const sum = document.createElement('summary');
      sum.textContent = `${t('Цвета шаблона')}: ${palette.length}`;
      tintBox.append(sum);
      tintBox.addEventListener('toggle', () => { tintsOpen = tintBox.open; });
    }
    palette.forEach((item) => {
      const group = document.createElement('div');
      group.className = 'group';
      const label = document.createElement('span');
      label.className = 'label';
      label.textContent = t(item.name);
      const row = document.createElement('div');
      row.className = 'swatches';
      group.append(label, row);
      tintBox.append(group);
      const current = (state.tints[id] && state.tints[id][item.key]) || 'auto';
      swatches(row, TINT_COLORS, current, (c) => {
        state.tints = { ...state.tints, [id]: { ...(state.tints[id] || {}), [item.key]: c } };
        syncCollages();
        update();
      }, t('Как в шаблоне'));
    });
    /* варианты шаблона: скобки, подписи, где фото */
    const tpl = collageTpl();
    ((tpl && tpl.choices) || []).forEach((item) => {
      const group = document.createElement('div');
      group.className = 'group';
      const label = document.createElement('span');
      label.className = 'label';
      label.textContent = t(item.name);
      const row = document.createElement('div');
      row.className = 'chips';
      group.append(label, row);
      groups.append(group);
      const current = (state.tints[id] && state.tints[id][item.key]) || item.def;
      item.options.forEach(([value, name]) => chip(row, t(name), value === current, () => {
        const options = { ...(state.tints[id] || {}), [item.key]: value };
        if (id === 'moodboard' && item.key === 'trackTheme') delete options.trackColor;
        /* от варианта может зависеть число снимков, например у листа марок: записываем их для отмены */
        bankBefore();
        state.tints = { ...state.tints, [id]: options };
        /* число снимков в календаре выбрали сами: дни из дневника больше не держат фото */
        if (id === 'calendar' && item.key === 'count') delete state.calDays;
        syncSlotCount();
        bankAfter();
        syncCollages();
        update();
      }));
    });
    if (tpl && tpl.fields) {
      if (tpl.movableStops) {
        const label = document.createElement('label'); label.className = 'group';
        const caption = document.createElement('span'); caption.className = 'label'; caption.textContent = t('Высота плашки маршрута');
        const slider = document.createElement('input'); slider.type = 'range'; slider.min = '0'; slider.max = '90'; slider.step = '1';
        slider.setAttribute('aria-label', t('Высота плашки маршрута'));
        slider.value = state.tints[id]?.headingY ?? (state.tints[id]?.style === 'hand' ? '7' : '21');
        /* значение видно рядом с подписью: в процентах высоты карточки */
        const val = document.createElement('b'); val.className = 'val'; val.textContent = `${slider.value}%`;
        caption.append(' ', val);
        slider.addEventListener('input', () => {
          val.textContent = `${slider.value}%`;
          state.tints = { ...state.tints, [id]: { ...(state.tints[id] || {}), headingY: slider.value } }; update();
        });
        label.append(caption, slider); groups.append(label);
      }
      const hint = document.createElement('p');
      hint.className = 'hint'; hint.textContent = t('Первое фото — фон. Перетаскивай остановки на карточке; кадрирование фото меняется в разделе «Фото».');
      if (tpl.movableStops) groups.append(hint);
      tpl.fields(state).forEach((item) => {
        const label = document.createElement('label'); label.className = 'group';
        const caption = document.createElement('span'); caption.className = 'label'; caption.textContent = t(item.name);
        const input = document.createElement(item.multiline ? 'textarea' : 'input');
        if (item.range) {
          const [min, max, def] = item.range;
          input.type = 'range';
          input.min = min;
          input.max = max;
          input.value = state.tints[id]?.[item.key] ?? def;
          label.className = 'slider';
        } else {
          if (id === 'moodboard') label.classList.add('field');
          if (item.multiline) input.rows = 3;
          else input.type = 'text';
          input.maxLength = item.maxLength || 90;
          input.placeholder = t(item.placeholder || '');
          input.value = state.tints[id]?.[item.key] || '';
        }
        input.setAttribute('aria-label', t(item.name));
        input.addEventListener('input', () => {
          state.tints = { ...state.tints, [id]: { ...(state.tints[id] || {}), [item.key]: input.value } };
          update();
        });
        label.append(caption, input); groups.append(label);
      });
    }
    groups.append(tintBox);
    $('collageShuffle').hidden = !(tpl && tpl.shuffle);
    /* у вырезок кнопка тасует кусочки, у остальных шаблонов всю раскладку */
    if (tpl && tpl.shuffle) {
      const label = { moodboard: 'Перемешать фото', cutouts: 'Перемешать вырезки' };
      $('collageShuffle').textContent = t(label[tpl.id] || 'Перемешать');
    }
    /* подсказка про то, что есть у этого шаблона: несколько ячеек, текст из «Подписи», окошки фраз */
    const cells = tpl ? Collages.count(tpl.id, state) : 1;
    const help = [];
    if (tpl?.id === 'moodboard') help.push('Добавь до восьми фото.');
    else if (cells > 1) help.push('Нажми на ячейку на карточке, чтобы выбрать её. Несколько фото из галереи разложатся по пустым ячейкам.');
    else help.push('«Фото в ячейку» ставит снимок из галереи. Двигать и приближать его можно во вкладке «Фото».');
    if (cells > 1) help.push('Перетащи фото на другую ячейку, чтобы поменять их местами: здесь или прямо на карточке, когда панель закрыта.');
    const words = !!(tpl && tpl.sample);
    if (words) help.push(tpl.sample.includes('()') ? 'Текст шаблона пишется во вкладке «Подпись»: () ставит окошко для фото.' : 'Текст шаблона пишется во вкладке «Подпись».');
    $('cellHelp').textContent = help.map((x) => t(x)).join(' ');
    $('collageTextRow').hidden = !words;
    $('spareNote').hidden = !spare.length;
    $('spareNote').textContent = `${t('Ждут своей ячейки фото')}: ${spare.length}. ${t('Они встанут сами, если выбрать шаблон, где ячеек больше.')}`;
    $('markTools').hidden = !(tpl && tpl.marks);
    $('cellButtons').hidden = !!(tpl && tpl.marks);
    keepInView($('collageGrid'));
  }

  /* У фраз число окошек зависит от текста: добавляем пустые ячейки или убираем лишние, свои снимки не трогаем. */
  function syncSlotCount() {
    if (!collageTpl() || !collageTpl().layout) return;
    const n = Collages.count(state.collage, state);
    const anyOwn = slots.some(hasPhoto) || spare.length > 0;
    /* ячеек стало больше: сначала фото из запаса */
    while (slots.length < n) slots.push(spare.length ? spare.shift() : newSlot(anyOwn ? null : sampleSrc));
    /* меньше: лишние фото уходят в запас, а не пропадают */
    if (slots.length > n) {
      spare = [...slots.slice(n).filter(hasPhoto), ...spare];
      slots = slots.slice(0, n);
    }
    activeSlot = Math.min(activeSlot, slots.length - 1);
  }

  const card = $('card');
  const ctx = card.getContext('2d');

  let stickerMovePreview = null;
  const invalidate = () => {
    stickerMovePreview = null;
    dirty = true;
    syncSecDots();
  };
  /* Рамка и маркеры сохраняют экранный размер при повороте телефона и смене высоты панели. */
  if ('ResizeObserver' in window) new ResizeObserver(invalidate).observe(card);
  window.addEventListener('resize', invalidate);

  /* ---------- отрисовка ---------- */
  function sizeCanvas() {
    const [W, H] = RATIOS[state.ratio];
    /* пока тянут ползунок у тяжёлого эффекта, превью считается в размер экрана, а не в 1100 px, и не тормозит */
    const k = (Camera.active ? 800 : lowRes || 1100) / Math.max(W, H);
    card.width = Math.round(W * k);
    card.height = Math.round(H * k);
    $('readout').textContent = `${W} × ${H} · ${state.ratio}`;
    invalidate();
  }

  /* текущее время первого видео в карточке: по нему рамки сканера следят и вспыхивают */
  const videoClock = () => {
    const v = slots.find((s) => s.src && s.src.kind === 'video');
    return v ? v.src.el.currentTime : null;
  };
  const isMoving = () => slots.some((s) => s.src && (s.src.kind === 'live' || s.src.kind === 'video'));

  /* ---------- карточка — картинка; всё, что двигается, делается в ролике ---------- */
  /* Над карточкой одна кнопка «Сделать роликом». Она ярче, когда в карточке уже есть что-то для ролика: серия или видео. */
  function syncMotion() {
    $('outBar').hidden = phase !== 'edit';
    const moving = slots.some((x) => x.src && x.src.kind === 'video') || (!!series && series.items.length > 1 && !collageTpl());
    $('makeVideo').classList.toggle('primary', moving);
  }

  let lastFrame = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    if (scanPlay != null) {
      const T = (now - scanPlay) / 1000;
      if (T > Scanner.DURATION) {
        scanPlay = null;
        dirty = true;
      } else {
        Scanner.time = T;
        Effects.clock = T;
        renderCard(ctx, state, slots, assets);
        Scanner.time = null;
        Effects.clock = null;
        return;
      }
    }
    /* у фото рамки, которые вспыхивают или роятся, тоже живут, пока открыт сканер */
    if (scanMode() && ['flash', 'swarm'].includes(state.scan.motion) && !isMoving() && now - lastFrame > 33) {
      lastFrame = now;
      Scanner.clock = now / 1000;
      renderCard(ctx, state, slots, assets);
      Scanner.clock = null;
      drawGuides();
      drawSelection();
      return;
    }
    const due = isMoving() && now - lastFrame > 33;
    if (!dirty && !due) return;
    dirty = false;
    lastFrame = now;
    Scanner.clock = videoClock();
    Effects.clock = Scanner.clock;
    const movePreview = !comparing && splitX == null && !due && !isMoving() &&
      !Effects.animates(state) && !Scanner.animates(state) ? stickerMovePreview : null;
    renderCard(ctx, comparing ? plainState() : state, slots, assets, movePreview);
    if (!comparing) drawSplit();
    Scanner.clock = null;
    Effects.clock = null;
    if (!comparing) {
      drawGuides();
      drawSelection();
    }
    placeCtx();
  }

  /* Маркеры остаются одного экранного размера при любом разрешении превью. */
  function stickerHandles(l) {
    const b = Render.layerBox(ctx, l, assets, card.width, card.height);
    const unit = card.width / Math.max(1, card.getBoundingClientRect().width);
    const point = (x, y) => ({ x: l.x * card.width + x * Math.cos(l.rot || 0) - y * Math.sin(l.rot || 0), y: l.y * card.height + x * Math.sin(l.rot || 0) + y * Math.cos(l.rot || 0) });
    const visible = p => ({ x: Math.max(12 * unit, Math.min(card.width - 12 * unit, p.x)), y: Math.max(12 * unit, Math.min(card.height - 12 * unit, p.y)) });
    return { unit, anchor: point(0, -b.h / 2 - 8 * unit), rotate: visible(point(0, -b.h / 2 - 40 * unit)), resize: visible(point(b.w / 2 + 8 * unit, b.h / 2 + 8 * unit)) };
  }
  const stickerAngle = a => Math.atan2(Math.sin(a), Math.cos(a));

  /* Рамка вокруг выбранной фигуры видна только в превью, в файл она не попадает. */
  function drawSelection() {
    if (orbitMode()) {
      const r = layout(state, card.width, card.height).pieces;
      if (r) {
        const x = r.x + state.orbit.x * r.w;
        const y = r.y + state.orbit.y * r.h;
        const u = card.width / Math.max(1, card.getBoundingClientRect().width);
        ctx.save();
        ctx.lineWidth = 1.5 * u;
        ctx.strokeStyle = '#fff';
        ctx.shadowColor = '#000';
        ctx.shadowBlur = 3 * u;
        ctx.beginPath();
        ctx.arc(x, y, 5 * u, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
    if (scanMode() && selectedIcon >= 0) {
      const b = (Scanner.lastIcons || [])[selectedIcon];
      if (!b) return;
      const r = window.Render.fxRect(state, card.width, card.height);
      ctx.save();
      ctx.strokeStyle = '#6c9fe0';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(r.x + b.x * r.w - 6, r.y + b.y * r.h - 6, b.w * r.w + 12, b.h * r.h + 12);
      ctx.restore();
      return;
    }
    if (scanMode()) {
      /* в режиме слежения обводим рамку там, где она сейчас */
      const moved = Scanner.lastMotion === 'track' && Scanner.lastBoxes.length === state.scan.boxes.length;
      const b = (moved ? Scanner.lastBoxes : state.scan.boxes)[selectedScan];
      if (!b) return;
      const r = window.Render.fxRect(state, card.width, card.height);
      const x = r.x + b.x * r.w, y = r.y + b.y * r.h, w = b.w * r.w, h = b.h * r.h;
      ctx.save();
      ctx.strokeStyle = '#6c9fe0';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(x - 5, y - 5, w + 10, h + 10);
      ctx.setLineDash([]);
      ctx.fillStyle = '#6c9fe0';
      ctx.fillRect(x + w - 7, y + h - 7, 14, 14);
      ctx.restore();
      return;
    }
    if (tab === 'layers') {
      if (snapGuides.x || snapGuides.y) {
        ctx.save();
        ctx.strokeStyle = '#f472b6';
        ctx.lineWidth = 2;
        ctx.beginPath();
        if (snapGuides.x) { ctx.moveTo(card.width / 2, 0); ctx.lineTo(card.width / 2, card.height); }
        if (snapGuides.y) { ctx.moveTo(0, card.height / 2); ctx.lineTo(card.width, card.height / 2); }
        ctx.stroke();
        ctx.restore();
      }
      /* в режиме выбора нескольких обводим все отмеченные, иначе один выбранный */
      const list = multiMode ? [...multi] : [selectedLayer];
      list.forEach((i) => {
        const l = state.layers[i];
        if (!l) return;
        const b = window.Render.layerBox(ctx, l, assets, card.width, card.height);
        ctx.save();
        ctx.translate(l.x * card.width, l.y * card.height);
        ctx.rotate(l.rot || 0);
        ctx.strokeStyle = multiMode ? '#f5c518' : '#6c9fe0';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([8, 6]);
        ctx.strokeRect(-b.w / 2 - 6, -b.h / 2 - 6, b.w + 12, b.h + 12);
        ctx.restore();
        if (!multiMode && !l.locked) {
          const handles = stickerHandles(l), u = handles.unit;
          ctx.save(); ctx.setLineDash([]); ctx.lineWidth = 1.5 * u; ctx.strokeStyle = '#6c9fe0';
          ctx.beginPath(); ctx.moveTo(handles.anchor.x, handles.anchor.y); ctx.lineTo(handles.rotate.x, handles.rotate.y); ctx.stroke();
          [['resize', '↘'], ['rotate', '↻']].forEach(([kind, icon]) => {
            const p = handles[kind]; ctx.fillStyle = '#ffffff';
            ctx.beginPath(); ctx.arc(p.x, p.y, 10 * u, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#245888'; ctx.font = `600 ${14 * u}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(icon, p.x, p.y);
          });
          ctx.restore();
        }
      });
      return;
    }
    /* в коллаже обводим выбранную ячейку, пока открыт коллаж или кадр */
    if (collageTpl() && collageTpl().marks && tab === 'collage') {
      const b = collageGeo().marks[selectedMark];
      if (!b) return;
      ctx.save();
      ctx.strokeStyle = '#6c9fe0';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(b.x - 5, b.y - 5, b.w + 10, b.h + 10);
      ctx.setLineDash([]);
      ctx.fillStyle = '#6c9fe0';
      ctx.fillRect(b.x + b.w - 7, b.y + b.h - 7, 14, 14);
      ctx.restore();
      return;
    }
    if (collageTpl() && (tab === 'collage' || tab === 'photo' || swapHover >= 0)) {
      const c = Collages.cellOf(collageGeo(), activeSlot);
      if (!c) return;
      ctx.save();
      ctx.translate(c.x + c.w / 2, c.y + c.h / 2);
      ctx.rotate(c.rot);
      ctx.strokeStyle = '#6c9fe0';
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 7]);
      ctx.strokeRect(-c.w / 2 - 4, -c.h / 2 - 4, c.w + 8, c.h + 8);
      ctx.restore();
      const h = swapHover >= 0 && Collages.cellOf(collageGeo(), swapHover);
      if (h) {
        ctx.save();
        ctx.translate(h.x + h.w / 2, h.y + h.h / 2);
        ctx.rotate(h.rot);
        ctx.strokeStyle = '#f472b6';
        ctx.lineWidth = 4;
        ctx.strokeRect(-h.w / 2 - 4, -h.h / 2 - 4, h.w + 8, h.h + 8);
        ctx.restore();
      }
      return;
    }
    const p = handMode() && state.pieces[selected];
    if (!p) return;
    const L = layout(state, card.width, card.height);
    [L.photo, L.pieces].filter(Boolean).forEach((r) => {
      ctx.save();
      ctx.strokeStyle = '#6c9fe0';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([9, 7]);
      ctx.beginPath();
      ctx.arc(r.x + p.x * r.w, r.y + p.y * r.h, p.size * Math.min(r.w, r.h) * 0.62, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    });
  }

  /* ---------- сообщения ---------- */
  let toastTimer = 0;
  function toast(text, action) {
    const el = $('toast');
    el.textContent = text;
    if (action) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = action.label;
      b.onclick = () => { el.hidden = true; action.run(); };
      el.append(b);
    }
    el.hidden = false;
    placeToast(el);
    /* панель могла ещё выезжать: уточняем место, когда она встанет */
    setTimeout(() => { if (!el.hidden) placeToast(el); }, 350);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, action ? 12000 : 4000);
  }
  /* На телефоне в редакторе сверху кнопки «Сохранить» и отмена: сообщение встаёт над панелью, а не на них */
  function placeToast(el) {
    const dock = document.querySelector('.dock');
    const r = dock && dock.getBoundingClientRect();
    /* стрелки серии стоят над панелью: сообщение встаёт ещё выше, чтобы их не закрывать */
    const bar = $('seriesBar');
    const br = bar && !bar.hidden && bar.offsetParent ? bar.getBoundingClientRect() : null;
    const edge = Math.min(r ? r.top : innerHeight, br && br.height ? br.top : innerHeight);
    const low = phase === 'edit' && $('vlog').hidden && matchMedia('(max-width: 860px)').matches && !!r && edge > innerHeight * 0.3;
    el.style.top = low ? 'auto' : '';
    el.style.bottom = low ? `${Math.round(innerHeight - edge + 10)}px` : '';
  }

  /* Запись в память браузера не удалась: говорим сразу, а не после перезагрузки, когда фото уже не вернуть.
     Одно сообщение на серию неудач, чтобы не мигало при каждом сохранении черновика. */
  let storeWarned = 0;
  window.addEventListener('store-error', (e) => {
    if (Date.now() - storeWarned < 20000) return;
    storeWarned = Date.now();
    const text = e.detail && e.detail.full
      ? t('В памяти браузера кончилось место: последние изменения не сохранились. Сохрани работу файлом и освободи место: меню ⋯ → Память на устройстве.')
      : t('Не получилось сохранить на этом устройстве. Сохрани работу файлом, пока вкладка открыта.');
    toast(text);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('toast').hidden = true; }, 9000);
  });

  /* ---------- этапы ---------- */
  function setPhase(next) {
    phase = next;
    if ($('seriesBar')) syncSeries();
    if ($('outBar')) syncMotion();
    $('shootBar').hidden = next !== 'shoot';
    document.querySelector('.app').classList.toggle('editing', next === 'edit');
    syncStarter();
    syncSlotUI();
  }

  function syncStarter() {
    /* Пока камера выключена, затвор её включает, а режимы съёмки и её кнопки не нужны. */
    const idle = phase === 'shoot' && !Camera.active && !slots.some((s) => s.src && s.src.kind !== 'sample');
    $('modeSeg').hidden = idle;
    $('camTools').hidden = idle;
    $('startSample').hidden = !idle;
    document.querySelector('.app').classList.toggle('idle', idle);
    /* предложение продолжить черновик живёт только на пустом стартовом экране */
    if (!idle) $('resumeCard').hidden = true;
  }

  const desktopDock = () => matchMedia('(min-width: 861px)').matches;
  function goEdit() {
    Camera.stop();
    sizeCanvas();
    setPhase('edit');
    finishReshoot();
    syncSeries();
    if (desktopDock() && !tab) openTool(lastTab.color || 'color');
    scheduleDraft();
    if (promptPending) applyPrompt();
    else offerStyles();
  }

  function resetSlots() {
    boothIndex = 0;
    spare = [];
    activeSlot = 0;
    const live = Camera.active ? liveSrc : sampleSrc;
    const tpl = collageTpl();
    if (tpl) slots = Array.from({ length: Collages.count(state.collage, state) }, (_, i) => newSlot(i === 0 ? live : Camera.active ? null : sampleSrc));
    else slots = mode === 'booth' ? [newSlot(live), newSlot(Camera.active ? null : sampleSrc)] : [newSlot(live)];
    slots.forEach((s) => { s.flip = !!s.src && s.src.kind === 'live' && Camera.mirrored; });
    syncSlotUI();
    invalidate();
  }

  function setMode(next) {
    mode = next;
    markSeg($('modeSeg'), next);
    resetSlots();
  }

  /* Влог живёт на своём экране поверх приложения; камера на это время выключается */
  function openVlog(extra = {}) {
    if (!window.Vlog) return;
    Camera.stop();
    window.Vlog.open({
      ...extra,
      onClose: () => { markSeg($('modeSeg'), mode); if (phase === 'shoot') resetSlots(); else invalidate(); },
      /* оформление карточки из редактора, чтобы надеть его на клип влога */
      card: () => (phase === 'edit' ? { state: styleState(), thumb: styleThumb() } : null),
    });
  }

  function clearSampleNote() {
    if (state.note.title === SAMPLE_TITLE) {
      state.note.title = '';
      syncInputs();
    }
  }

  /* ---------- камера ---------- */
  let liveSrc = null;

  async function openCamera(starter) {
    try {
      liveSrc = await starter();
    } catch (err) {
      const denied = err && err.name === 'NotAllowedError';
      toast(t(denied ? 'Нет доступа к камере. Разреши его в настройках браузера или загрузи фото.' : 'Камера не запустилась. Загрузи фото из галереи.'));
      return false;
    }
    clearSampleNote();
    $('torchBtn').hidden = !Camera.canTorch();
    $('zoomBtn').textContent = '1×';
    sizeCanvas();
    if (collageTpl()) {
      /* в коллаже камера встаёт в выбранную ячейку, остальные снимки не трогаем */
      if (!slots.some(hasPhoto)) resetSlots();
      slots.forEach((s) => { if (s.src && s.src.kind === 'live') s.src = null; });
      slots[activeSlot] = newSlot(liveSrc);
      slots[activeSlot].flip = Camera.mirrored;
      invalidate();
    } else if (boothIndex === 0) {
      resetSlots();
    } else {
      slots[boothIndex].src = liveSrc;
      slots[boothIndex].flip = Camera.mirrored;
    }
    syncStarter();
    return true;
  }

  function countdown(seconds) {
    const el = $('countdown');
    el.hidden = false;
    return new Promise((resolve) => {
      let n = seconds;
      const step = () => {
        if (n === 0) {
          el.hidden = true;
          return resolve();
        }
        el.textContent = n--;
        setTimeout(step, 800);
      };
      step();
    });
  }

  async function imageSrc(blob) {
    const el = new Image();
    el.src = URL.createObjectURL(blob);
    await el.decode();
    return { kind: 'image', el, sw: el.naturalWidth, sh: el.naturalHeight, blob };
  }

  /* Длинное видео на телефоне открывается не сразу, поэтому ждём первый кадр с запасом. */
  const VIDEO_WAIT_MS = 60000;
  const VIDEO_EXT = /\.(mp4|m4v|mov|webm|mkv|3gp|avi)$/i;

  /* MOV с айфона и QuickTime: Chrome и Edge не открывают тип video/quicktime, хотя внутри тот же MP4.
     Поэтому такой файл открываем как MP4. Если и так кадра нет, значит видео в HEVC, которое браузер не умеет. */
  let movFailed = false;
  const isMov = (blob) => blob.type === 'video/quicktime' || /\.(mov|qt)$/i.test(blob.name || '');
  async function videoSrc(blob) {
    /* старые фотоаппараты: MOV или AVI из JPEG-кадров, такие открываем своим проигрывателем */
    if (isMov(blob) || blob.type === 'video/avi' || blob.type === 'video/x-msvideo' || /\.avi$/i.test(blob.name || '')) {
      const el = await Mjpeg.open(blob);
      if (el) return { kind: 'video', el, sw: el.videoWidth, sh: el.videoHeight, blob };
    }
    if (!isMov(blob)) return openVideo(blob, blob);
    try {
      return await openVideo(new Blob([blob], { type: 'video/mp4' }), blob);
    } catch {
      try {
        return await openVideo(blob, blob);
      } catch (err) {
        movFailed = true;
        throw err;
      }
    }
  }
  /* текст ошибки для неоткрывшегося файла: для MOV в HEVC подсказываем, что делать */
  function fileError() {
    const mov = movFailed;
    movFailed = false;
    return t(mov ? 'Видео не открылось: скорее всего, оно в формате HEVC, которое этот браузер не показывает. Открой Lunajour в Safari или на айфоне включи «Настройки → Камера → Форматы → Наиболее совместимый».' : 'Этот файл не открывается. Попробуй JPG, PNG или MP4.');
  }
  async function openVideo(play, blob) {
    const el = document.createElement('video');
    el.muted = true;
    el.loop = true;
    el.playsInline = true;
    el.setAttribute('playsinline', '');
    el.preload = 'auto';
    el.src = URL.createObjectURL(play);
    /* Телефонные браузеры могут не грузить кадры, пока видео не запущено. */
    el.load();
    el.play().catch(() => {});
    let timer = 0;
    try {
      await new Promise((resolve, reject) => {
        el.onloadeddata = resolve;
        el.onerror = () => reject(new Error('bad video'));
        timer = setTimeout(() => reject(new Error('video timeout')), VIDEO_WAIT_MS);
      });
      /* Без кодека браузер открывает только звук, и кадра нет. */
      if (!el.videoWidth) throw new Error('no picture');
    } catch (err) {
      el.pause();
      URL.revokeObjectURL(el.src);
      throw err;
    } finally {
      clearTimeout(timer);
    }
    return { kind: 'video', el, sw: el.videoWidth, sh: el.videoHeight, blob };
  }

  /* Браузер не всегда знает тип файла, тогда смотрим на расширение. */
  const isVideoFile = (file) => file.type.startsWith('video/')
    || (!file.type.startsWith('image/') && VIDEO_EXT.test(file.name));

  /* Коллаж: снимок ложится в выбранную ячейку, камера переезжает в следующую пустую.
     Когда пустых не осталось, переходим к настройке. */
  function putIntoCell(src, flip, turn) {
    slots[activeSlot] = newSlot(src);
    Object.assign(slots[activeSlot], { flip, turn });
    const next = nextEmpty(activeSlot);
    if (next < 0) return goEdit();
    activeSlot = next;
    slots[next] = newSlot(liveSrc);
    slots[next].flip = Camera.mirrored;
    syncSlotUI();
    invalidate();
  }

  async function takePhoto() {
    if (!reshoot) series = null;
    const flip = Camera.mirrored;
    const { turn } = slots[activeSlot] || slots[0];
    const src = await imageSrc(await Camera.snapshot());
    if (collageTpl()) return putIntoCell(src, flip, turn);
    slots = [newSlot(src)];
    Object.assign(slots[0], { flip, turn });
    goEdit();
  }

  async function takeClip() {
    if (!reshoot) series = null;
    if (recording) return recording.stop();
    const flip = Camera.mirrored;
    const { turn } = slots[activeSlot] || slots[0];
    $('shutter').classList.add('rec');
    recording = Camera.record(CLIP_MS);
    const blob = await recording.done;
    recording = null;
    $('shutter').classList.remove('rec');
    if (!blob || !blob.size) return toast(fileError());
    /* снятое видео сразу уходит в ролик */
    videoToVlog([new File([blob], `clip-${Date.now()}.${extOf(blob.type || '')}`, { type: blob.type || 'video/mp4' })]);
  }

  async function runBooth() {
    busy = true;
    while (boothIndex < 2) {
      slots[boothIndex].src = liveSrc;
      slots[boothIndex].flip = Camera.mirrored;
      await countdown(3);
      const flip = Camera.mirrored;
      slots[boothIndex] = newSlot(await imageSrc(await Camera.snapshot()));
      slots[boothIndex].flip = flip;
      boothIndex++;
      invalidate();
    }
    busy = false;
    goEdit();
  }

  async function shutter() {
    if (busy) return;
    if (!Camera.active) return void openCamera(Camera.start);
    if (mode === 'photo') return takePhoto();
    if (mode === 'video') return takeClip();
    if (collageTpl()) return takePhoto();
    return runBooth();
  }

  /* ---------- загрузка файлов ---------- */
  async function handleFiles(files) {
    const list = [...files];
    if (!list.length) return;
    if (list.some(isVideoFile)) return videoToVlog(list);
    /* в редакторе новое фото встаёт на место старого, оформление остаётся */
    if (phase === 'edit') return replacePhotos(list);
    clearSampleNote();
    try {
      if (list.length > 1 && !collageTpl() && mode !== 'booth') {
        const srcs = [];
        for (const f of list) srcs.push(await srcOf(f));
        startSeries(srcs);
        goEdit();
        return toast(t('Фото открыты серией, оформление общее. Листай стрелками под карточкой.'));
      }
      /* одно новое фото на старте: прежняя серия больше не нужна */
      series = null;
      if (collageTpl()) {
        const srcs = [];
        for (const file of list) srcs.push(isVideoFile(file) ? await videoSrc(file) : await imageSrc(file));
        const placed = fillCells(srcs);
        if (placed.extra) setTimeout(() => toast(`${t('Не поместилось фото')}: ${placed.extra}. ${t('Они встанут сами, если выбрать шаблон, где ячеек больше.')}`), 400);
        /* после примера остальные ячейки становятся пустыми, чтобы было видно, что ещё заполнить */
        slots.forEach((s, k) => { if (s.src && s.src.kind === 'sample') slots[k] = newSlot(null); });
        const left = slots.filter((s) => !hasPhoto(s)).length;
        if (phase === 'shoot' && left) {
          const next = nextEmpty(activeSlot);
          activeSlot = next;
          if (Camera.active) {
            slots.forEach((s) => { if (s.src && s.src.kind === 'live') s.src = null; });
            slots[next] = newSlot(liveSrc);
            slots[next].flip = Camera.mirrored;
          }
          syncSlotUI();
          syncStarter();
          invalidate();
          return toast(`${t('Осталось заполнить ячеек')}: ${left}`);
        }
        syncSlotUI();
        if (phase === 'edit') return update();
        return goEdit();
      }
      if (mode === 'booth' && phase === 'shoot') {
        const images = list.filter((f) => f.type.startsWith('image/'));
        if (!images.length) return toast(t('Для будки нужны фотографии.'));
        for (const file of images.slice(0, 2 - boothIndex)) {
          slots[boothIndex] = newSlot(await imageSrc(file));
          boothIndex++;
        }
        invalidate();
        if (boothIndex < 2) {
          syncStarter();
          return toast(t('Осталось выбрать второй снимок.'));
        }
      } else {
        const file = list[0];
        const src = isVideoFile(file) ? await videoSrc(file) : await imageSrc(file);
        const i = phase === 'edit' ? activeSlot : 0;
        if (phase === 'edit') slots[i] = newSlot(src);
        else slots = [newSlot(src)];
      }
      goEdit();
    } catch {
      toast(fileError());
    }
  }

  async function setBackground(blob) {
    const src = await imageSrc(blob);
    assets.bg = src.el;
    assets.bgBlob = blob;
    state.paper = 'own';
    syncPaper();
    update();
  }

  /* Вырезом становится непрозрачная часть картинки. У картинки без прозрачности берём тёмные места. */
  async function setMask(blob) {
    const { el, sw, sh } = await imageSrc(blob);
    const k = Math.min(1, 1400 / Math.max(sw, sh));
    const c = canvas(sw * k, sh * k);
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(el, 0, 0, c.width, c.height);
    const img = x.getImageData(0, 0, c.width, c.height);
    const d = img.data;
    let opaque = true;
    for (let i = 3; i < d.length; i += 4) {
      if (d[i] < 250) { opaque = false; break; }
    }
    for (let i = 0; i < d.length; i += 4) {
      const a = opaque ? 255 - (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) : d[i + 3];
      d[i] = d[i + 1] = d[i + 2] = 255;
      d[i + 3] = a;
    }
    x.putImageData(img, 0, 0);
    assets.mask = c;
    assets.maskBlob = blob;
    assets.maskId++;
    state.motif = 'own-mask';
    syncMotifs();
    update();
  }

  /* ---------- черновик ---------- */
  let draftTimer = 0;
  function scheduleDraft() {
    if (phase !== 'edit') return;
    clearTimeout(draftTimer);
    draftTimer = setTimeout(writeDraft, 700);
  }
  /* ---------- карточки: несколько незаконченных, каждая под своим номером ----------
     card-<номер> — сама карточка с фото (номер — state.cid), 'cards' — список для «Моих работ»,
     'currentCard' — открытая последней (её предлагает главный экран). Старый одиночный 'draft' переезжает сам.
     Вместе с карточкой хранится история отмены: «Отменить» работает и после перезагрузки. */
  let cardsIndex = [];
  const cardKey = (id) => `card-${id}`;
  const HIST_KEEP = 25;
  async function loadCards() {
    const list = await Store.get('cards');
    cardsIndex = Array.isArray(list) ? list : [];
    const old = await Store.get('draft');
    if (old && old.slots) {
      const id = (old.state && old.state.cid) || newCid();
      old.state = { ...old.state, cid: id };
      if (await Store.set(cardKey(id), old)) {
        if (!cardsIndex.some((x) => x.id === id)) cardsIndex.unshift({ id, updated: Date.now(), title: (old.state.note && old.state.note.title) || '', thumb: '' });
        await Store.set('cards', cardsIndex);
        await Store.set('currentCard', id);
        await Store.del('draft');
      }
    }
  }
  async function currentDraft() {
    const id = await Store.get('currentCard');
    const d = id ? await Store.get(cardKey(id)) : null;
    return d && d.slots && draftWorthKeeping(d) ? d : null;
  }
  /* черновик пишется сразу: перед уходом на главный экран или в ролик */
  async function writeDraft() {
    if (phase !== 'edit') return false;
    const data = draftData();
    /* пустой пример без оформления в список не кладём */
    if (!draftWorthKeeping(data)) return false;
    const id = state.cid;
    if (!(await Store.set(cardKey(id), data))) return false;
    const title = state.note.title === SAMPLE_TITLE ? '' : state.note.title || '';
    let thumb = '';
    try { thumb = styleThumb(); } catch { /* без миниатюры */ }
    cardsIndex = [{ id, updated: Date.now(), title, thumb }, ...cardsIndex.filter((x) => x.id !== id)];
    await Store.set('cards', cardsIndex);
    await Store.set('currentCard', id);
    return true;
  }
  function draftData() {
    return {
        hist: { past: past.slice(-HIST_KEEP), future: future.slice(-HIST_KEEP) },
        state,
        mode,
        slots: slots.map((s) => ({ x: s.x, y: s.y, zoom: s.zoom, flip: s.flip, turn: s.turn, tilt: s.tilt || 0, blob: s.src && s.src.blob, kind: s.src && s.src.kind })),
        bgBlob: assets.bgBlob,
        maskBlob: assets.maskBlob,
        stickers: Object.entries(assets.stickerBlobs).filter(([id]) => !id.startsWith('c') || state.layers.some((l) => l.img === id)),
        series: series ? { i: series.i, items: series.items.map((s) => ({ x: s.x, y: s.y, zoom: s.zoom, flip: s.flip, turn: s.turn, tilt: s.tilt || 0, blob: s.src && s.src.blob, kind: s.src && s.src.kind })) } : null,
        spare: spare.map((s) => ({ x: s.x, y: s.y, zoom: s.zoom, flip: s.flip, turn: s.turn, tilt: s.tilt || 0, blob: s.src && s.src.blob, kind: s.src && s.src.kind })),
      };
  }

  async function restoreDraft(draft) {
    /* продолжаем черновик: задание дня, нажатое до этого, к нему не относится */
    promptPending = null;
    state = { ...defaults(), ...draft.state };
    state.note = { ...defaults().note, ...draft.state.note };
    state.fx = { ...defaults().fx, ...(draft.state.fx || {}) };
    state.fx2 = { ...defaults().fx2, ...(draft.state.fx2 || {}) };
    state.scan = { ...Scanner.defaults(), ...(draft.state.scan || {}) };
    state.motion = { ...defaults().motion, ...(draft.state.motion || {}) };
    /* у старого черновика нет ползунков цвета, добавленных позже: берём их значения по умолчанию */
    state.adjust = { ...defaults().adjust, ...(draft.state.adjust || {}) };
    ['fx', 'fx2'].forEach((key) => {
      const f = state[key];
      const to = Scanner.fromEffect(f);
      if (!to) return;
      if (!state.scan.on) state.scan = to;
      state[key] = { ...defaults()[key] };
    });
    mode = draft.mode;
    markSeg($('modeSeg'), mode);
    const restored = [];
    let lost = 0;
    for (const s of draft.slots) {
      /* пустая ячейка коллажа так и остаётся пустой, а не превращается в пример */
      const empty = draft.state.collage && s.kind !== 'sample';
      let src = !s.blob ? (empty ? null : sampleSrc) : null;
      /* один испорченный файл не должен ломать весь черновик: его место остаётся пустым */
      if (s.blob) {
        try {
          src = s.kind === 'video' ? await videoSrc(s.blob) : await imageSrc(s.blob);
        } catch {
          lost++;
          src = draft.state.collage ? null : sampleSrc;
        }
      }
      restored.push({ ...newSlot(src), x: s.x, y: s.y, zoom: s.zoom, flip: s.flip, turn: s.turn || 0, tilt: s.tilt || 0 });
    }
    slots = restored;
    if (lost) setTimeout(() => toast(t('Часть фото из черновика не открылась, их место пустое.')), 600);
    if (draft.bgBlob) {
      const paper = state.paper;
      await setBackground(draft.bgBlob);
      state.paper = paper;
    }
    if (draft.maskBlob) {
      const motif = state.motif;
      await setMask(draft.maskBlob);
      state.motif = motif;
    }
    /* серия из черновика: снимки по порядку и тот, на котором остановились */
    series = null;
    if (draft.series && draft.series.items && draft.series.items.length > 1) {
      try {
        const items = [];
        for (const s of draft.series.items) {
          const src = s.kind === 'video' ? await videoSrc(s.blob) : await imageSrc(s.blob);
          items.push({ ...newSlot(src), x: s.x, y: s.y, zoom: s.zoom, flip: s.flip, turn: s.turn || 0, tilt: s.tilt || 0 });
        }
        series = { items, i: Math.min(draft.series.i || 0, items.length - 1) };
        slots = [series.items[series.i]];
      } catch { series = null; }
    }
    /* запас коллажа: фото, которым сейчас не хватило ячеек */
    spare = [];
    for (const s of draft.spare || []) {
      if (!s.blob) continue;
      try {
        const src = s.kind === 'video' ? await videoSrc(s.blob) : await imageSrc(s.blob);
        spare.push({ ...newSlot(src), x: s.x, y: s.y, zoom: s.zoom, flip: s.flip, turn: s.turn || 0, tilt: s.tilt || 0 });
      } catch { /* испорченный файл просто не вернётся */ }
    }
    for (const [id, blob] of draft.stickers || []) {
      try {
        assets.stickers[id] = (await imageSrc(blob)).el;
        assets.stickerBlobs[id] = blob;
      } catch {}
    }
    category = byId(state.motif).cat;
    activeSlot = 0;
    /* карточка была в режиме «Ролик» или с видео внутри: ролики теперь делаются в «Ролике» */
    const wasVideo = state.out === 'video' || slots.some((x) => x.src && x.src.kind === 'video');
    state.out = 'photo';
    syncAll();
    goEdit();
    resetHistory();
    /* история отмены этой карточки: снимки настроек; фото прошлых шагов после перезагрузки не возвращаются */
    if (draft.hist && Array.isArray(draft.hist.past)) {
      past.push(...draft.hist.past.filter((x) => typeof x === 'string'));
      future = Array.isArray(draft.hist.future) ? draft.hist.future.filter((x) => typeof x === 'string') : [];
      syncHistory();
    }
    if (wasVideo) setTimeout(() => toast(t('Музыка и движение теперь в ролике. Эта карточка станет роликом одной кнопкой.'), { label: t('Сделать роликом'), run: makeVideo }), 700);
  }

  /* ---------- телефон: сохранение в «Фото» через системное меню «Поделиться» ---------- */
  /* Загрузка на телефоне кладёт файл в «Файлы» или «Загрузки». Через «Поделиться» в меню есть
     «Сохранить изображение», и карточка попадает прямо в галерею. */
  const canShareFiles = () => !!(navigator.canShare && navigator.canShare({ files: [new File([''], 'a.png', { type: 'image/png' })] }));
  const phoneSave = () => matchMedia('(pointer: coarse)').matches && canShareFiles();
  async function deliver(blobs, names) {
    if (phoneSave()) {
      try {
        await navigator.share({ files: blobs.map((b, k) => new File([b], names[k], { type: b.type || 'image/png' })) });
        return 'shared';
      } catch (err) {
        if (err && err.name === 'AbortError') return 'cancelled';
        /* браузер не дал открыть меню (например, файл собирался слишком долго): обычная загрузка */
      }
    }
    for (let k = 0; k < blobs.length; k++) {
      Export.save(blobs[k], names[k]);
      if (blobs.length > 1) await new Promise((r) => setTimeout(r, 350));
    }
    return 'saved';
  }

  /* ---------- свои цветовые таблицы .cube ---------- */
  /* Читает .cube (LUT_3D_SIZE, строки «R G B» от 0 до 1, красный меняется быстрее всего)
     и пересчитывает в нашу сетку 17 × 17 × 17, где быстрее всего меняется синий. */
  function parseCube(text) {
    let n = 0;
    let dmin = [0, 0, 0];
    let dmax = [1, 1, 1];
    const vals = [];
    text.split(/\r?\n/).forEach((raw) => {
      const line = raw.trim();
      if (!line || line[0] === '#') return;
      const p = line.split(/\s+/);
      if (p[0] === 'LUT_3D_SIZE') n = Number(p[1]);
      else if (p[0] === 'LUT_1D_SIZE') throw new Error('1d');
      else if (p[0] === 'DOMAIN_MIN') dmin = p.slice(1, 4).map(Number);
      else if (p[0] === 'DOMAIN_MAX') dmax = p.slice(1, 4).map(Number);
      else if (/^[-+\d.]/.test(p[0]) && p.length >= 3) vals.push(Number(p[0]), Number(p[1]), Number(p[2]));
    });
    if (!n || vals.length < n * n * n * 3) throw new Error('size');
    const at = (r, g, b, c) => vals[((b * n + g) * n + r) * 3 + c];
    const N = 17;
    const out = new Uint8Array(N * N * N * 3);
    const coord = (v, c) => Math.min(n - 1, Math.max(0, ((v - dmin[c]) / Math.max(1e-6, dmax[c] - dmin[c])) * (n - 1)));
    for (let ri = 0; ri < N; ri++) {
      for (let gi = 0; gi < N; gi++) {
        for (let bi = 0; bi < N; bi++) {
          const x = coord(ri / (N - 1), 0), y = coord(gi / (N - 1), 1), z = coord(bi / (N - 1), 2);
          const x0 = Math.min(n - 2, Math.floor(x)), y0 = Math.min(n - 2, Math.floor(y)), z0 = Math.min(n - 2, Math.floor(z));
          const fx = x - x0, fy = y - y0, fz = z - z0;
          for (let c = 0; c < 3; c++) {
            const v = ((at(x0, y0, z0, c) * (1 - fz) + at(x0, y0, z0 + 1, c) * fz) * (1 - fy) + (at(x0, y0 + 1, z0, c) * (1 - fz) + at(x0, y0 + 1, z0 + 1, c) * fz) * fy) * (1 - fx)
              + ((at(x0 + 1, y0, z0, c) * (1 - fz) + at(x0 + 1, y0, z0 + 1, c) * fz) * (1 - fy) + (at(x0 + 1, y0 + 1, z0, c) * (1 - fz) + at(x0 + 1, y0 + 1, z0 + 1, c) * fz) * fy) * fx;
            out[((ri * N + gi) * N + bi) * 3 + c] = Math.round(Math.min(1, Math.max(0, v)) * 255);
          }
        }
      }
    }
    let bin = '';
    for (let i = 0; i < out.length; i++) bin += String.fromCharCode(out[i]);
    return btoa(bin);
  }
  async function addCubeFiles(files) {
    for (const file of [...files]) {
      try {
        const b64 = parseCube(await file.text());
        const n = myLooks.reduce((m, l) => Math.max(m, l.n || 0), 0) + 1;
        const id = `cube${Date.now()}${n}`;
        Render.registerLut(id, b64);
        const look = { id: `my${Date.now()}${n}`, n, name: file.name.replace(/\.cube$/i, '') || `${t('Мой')} ${n}`, mine: true, adjust: { lut: id, lutA: 100 }, lutId: id, lutData: b64 };
        myLooks = [...myLooks, look];
        await Store.set('looks', myLooks);
        setLook(look.id, 1);
        toast(t('Таблица загружена, она в конце ряда шаблонов.'));
      } catch {
        toast(t('Этот файл не читается как таблица .cube. Нужна трёхмерная таблица (LUT_3D_SIZE).'));
      }
    }
  }

  /* ---------- шторка «до / после» ---------- */
  /* «До»: то же оформление, но без эффектов, сканера и цвета. Шторка делит карточку линией,
     слева «до», справа «после»; линию тянут пальцем или мышью. */
  let splitX = null;
  const plainState = () => ({ ...state, fx: { ...state.fx, id: '' }, fx2: { ...state.fx2, id: '' }, scan: { ...state.scan, on: false }, adjust: { ...defaults().adjust } });
  let splitCanvas = null;
  function drawSplit() {
    if (splitX == null) return;
    splitCanvas = splitCanvas || document.createElement('canvas');
    splitCanvas.width = card.width;
    splitCanvas.height = card.height;
    renderCard(splitCanvas.getContext('2d'), plainState(), slots, assets);
    const x = Math.round(card.width * splitX);
    ctx.drawImage(splitCanvas, 0, 0, x, card.height, 0, 0, x, card.height);
    /* линия с круглой ручкой и подписи */
    const u = card.width / 1000;
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,.45)';
    ctx.shadowBlur = 6 * u;
    ctx.fillRect(x - 1.5 * u, 0, 3 * u, card.height);
    ctx.beginPath();
    ctx.arc(x, card.height / 2, 18 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#111111';
    ctx.font = `600 ${16 * u}px "Golos Text", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('‹›', x, card.height / 2 + u);
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    const tag = (text, tx, align) => {
      ctx.font = `600 ${15 * u}px "Golos Text", system-ui, sans-serif`;
      const w = ctx.measureText(text).width + 16 * u;
      const left = align === 'left' ? tx : tx - w;
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      ctx.fillRect(left, 12 * u, w, 26 * u);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.fillText(text, left + w / 2, 25 * u);
    };
    if (x > 90 * u) tag(t('до'), x - 10 * u, 'right');
    if (x < card.width - 90 * u) tag(t('после'), x + 10 * u, 'left');
    ctx.restore();
  }
  function setSplit(on) {
    splitX = on ? 0.5 : null;
    $('compareBtn').classList.toggle('primary', on);
    $('compareBtn').setAttribute('aria-pressed', String(on));
    invalidate();
    if (on) toast(t('Шторка: слева до, справа после. Тяни линию. Нажми на кнопку ещё раз, чтобы убрать.'));
  }
  function bindSplit() {
    /* линию тянут раньше всех остальных жестов на карточке: слушатель в фазе захвата */
    let drag = false;
    const near = (e) => {
      const r = card.getBoundingClientRect();
      return Math.abs(e.clientX - (r.left + r.width * splitX)) < Math.max(24, r.width * 0.05);
    };
    const move = (e) => {
      const r = card.getBoundingClientRect();
      splitX = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      invalidate();
    };
    card.addEventListener('pointerdown', (e) => {
      if (splitX == null || !near(e)) return;
      drag = true;
      e.stopImmediatePropagation();
      e.preventDefault();
      try { card.setPointerCapture(e.pointerId); } catch { /* без захвата тоже работает */ }
      move(e);
    }, true);
    card.addEventListener('pointermove', (e) => {
      if (!drag) return;
      e.stopImmediatePropagation();
      move(e);
    }, true);
    const up = (e) => {
      if (!drag) return;
      drag = false;
      e.stopImmediatePropagation();
    };
    card.addEventListener('pointerup', up, true);
    card.addEventListener('pointercancel', up, true);
  }

  /* ---------- снимки: замена, отмена, обмен в коллаже, серия ---------- */
  /* Снимки не входят в state, поэтому для отмены каждый набор снимков лежит в банке под своим номером,
     а номер (state.pv) попадает в историю вместе с остальными настройками. Банк живёт только в памяти. */
  const photoBank = new Map();
  let photoRev = 0;
  const cloneSlots = (list) => list.map((s) => ({ ...s }));
  /* всё о снимках сразу: ячейки, запас коллажа и серия */
  const photoState = () => ({ slots: cloneSlots(slots), spare: cloneSlots(spare), series: series ? { items: cloneSlots(series.items), i: series.i } : null });
  function bankBefore() {
    const pv = state.pv || 0;
    if (series && slots[0] && !collageTpl()) series.items[series.i] = slots[0];
    if (!photoBank.has(pv)) photoBank.set(pv, photoState());
    commitHistory();
  }
  function bankAfter() {
    photoRev = Math.max(photoRev, state.pv || 0) + 1;
    state.pv = photoRev;
    if (series && slots[0] && !collageTpl()) series.items[series.i] = slots[0];
    photoBank.set(photoRev, photoState());
    if (photoBank.size > 30) photoBank.delete(photoBank.keys().next().value);
  }
  const undoToast = (text) => toast(t(text), { label: t('Вернуть прежнее'), run: undo });
  const srcOf = (file) => (isVideoFile(file) ? videoSrc(file) : imageSrc(file));
  /* Фото в коллаж: первое в выбранную ячейку, остальные по пустым дальше, лишние в запас. */
  function fillCells(srcs) {
    let i = activeSlot;
    const replaced = hasPhoto(slots[i]);
    let count = 0;
    const extra = [];
    for (const src of srcs) {
      if (i < 0) { extra.push(newSlot(src)); continue; }
      slots[i] = newSlot(src);
      activeSlot = i;
      count++;
      i = nextEmpty(i);
    }
    spare = [...spare, ...extra];
    return { replaced, count, extra: extra.length };
  }

  /* Новое фото на место старого, оформление остаётся. Несколько фото в обычной карточке становятся серией,
     в коллаже раскладываются по ячейкам начиная с выбранной. */
  async function replacePhotos(files) {
    const list = [...files];
    if (!list.length) return;
    let srcs;
    try {
      srcs = [];
      for (const f of list) srcs.push(await srcOf(f));
    } catch {
      toast(fileError());
      return;
    }
    bankBefore();
    let message = srcs.length > 1 && !collageTpl() ? 'Фото открыты серией, оформление общее.' : 'Фото заменено, оформление осталось.';
    if (collageTpl()) {
      const placed = fillCells(srcs);
      message = placed.extra
        ? `${t('Не поместилось фото')}: ${placed.extra}. ${t('Они встанут сами, если выбрать шаблон, где ячеек больше.')}`
        : placed.replaced && placed.count === 1 ? 'Фото заменено, оформление осталось.'
          : `${t('Фото в ячейках')}: ${placed.count}.`;
    } else if (srcs.length > 1 && mode !== 'booth') {
      startSeries(srcs);
    } else {
      slots[activeSlot] = newSlot(srcs[0]);
    }
    bankAfter();
    syncSlotUI();
    syncSeries();
    /* в коллаже могли появиться фото в запасе: панель и превью шаблонов это показывают */
    if (collageTpl()) syncCollages();
    update();
    undoToast(message);
  }
  const pickReplacement = () => $('filePhoto').click();

  /* Снять заново: камера встаёт на место снимка, оформление остаётся. Пока камера открыта, можно отменить. */
  let reshoot = null;
  async function reshootPhoto() {
    bankBefore();
    reshoot = { slots: cloneSlots(slots), active: activeSlot };
    setPhase('shoot');
    const ok = await openCamera(Camera.start);
    if (!ok) {
      cancelReshoot();
      return;
    }
    toast(t('Сними новый кадр, оформление останется.'), { label: t('Отмена'), run: cancelReshoot });
  }
  function cancelReshoot() {
    if (!reshoot) return;
    slots = reshoot.slots;
    activeSlot = reshoot.active;
    reshoot = null;
    goEdit();
    syncSlotUI();
    update();
  }
  /* вызывается из goEdit: новый кадр снят */
  function finishReshoot() {
    if (!reshoot) return;
    reshoot = null;
    bankAfter();
    syncSeries();
    undoToast('Фото заменено, оформление осталось.');
  }

  /* ---------- серия: много фото, одно оформление ---------- */
  let series = null;
  function startSeries(srcs) {
    series = { items: srcs.map((src) => newSlot(src)), i: 0 };
    slots = [series.items[0]];
    activeSlot = 0;
  }
  function goSeries(step) {
    if (!series || series.items.length < 2) return;
    series.items[series.i] = slots[0];
    const n = series.items.length;
    series.i = (series.i + step + n) % n;
    slots = [series.items[series.i]];
    activeSlot = 0;
    syncSeries();
    syncSlotUI();
    invalidate();
    scheduleDraft();
  }
  function endSeries() {
    if (!series) return;
    series = null;
    syncSeries();
    scheduleDraft();
  }
  /* ещё фото с той же обработкой: текущее остаётся, новые встают в серию после него */
  async function addToSeries(files) {
    const list = [...files];
    if (!list.length) return;
    if (list.some(isVideoFile)) return videoToVlog(list);
    let srcs;
    try {
      srcs = [];
      for (const f of list) srcs.push(await srcOf(f));
    } catch {
      toast(fileError());
      return;
    }
    /* пример и живая камера в серию не попадают: в ней только свои снимки */
    if (!series) series = { items: [slots[0]], i: 0 };
    else series.items[series.i] = slots[0];
    const own = series.items.filter(hasPhoto);
    const start = own.length;
    own.push(...srcs.map((src) => newSlot(src)));
    series = own.length > 1 ? { items: own, i: start } : null;
    slots = [own[start]];
    activeSlot = 0;
    syncSeries();
    syncSlotUI();
    update();
    if (!series) toast(t('Пример заменён, оформление осталось.'));
    else toast(`${t('Добавлено фото')}: ${srcs.length}. ${t('Обработка та же, листай стрелками под карточкой.')}`);
  }
  const canAddPhotos = () => phase === 'edit' && !collageTpl() && slots.length === 1;
  function syncSeries() {
    const on = !!series && series.items.length > 1 && phase === 'edit' && !collageTpl();
    $('seriesBar').hidden = !on;
    $('photoAdd').hidden = !canAddPhotos();
    $('saveAll').hidden = !on;
    /* на телефоне «Сохранить всю серию» и так открывает «Поделиться», вторая кнопка не нужна */
    $('shareAll').hidden = !on || !canShareFiles() || phoneSave();
    if (on) $('seriesCount').textContent = `${series.i + 1} / ${series.items.length}`;
  }
  /* карточка для каждого фото серии с общим оформлением и своим кадрированием */
  async function seriesBlobs(onStep) {
    series.items[series.i] = slots[0];
    const out = [];
    for (let k = 0; k < series.items.length; k++) {
      onStep(k);
      out.push(await Export.cardBlob(state, [series.items[k]], assets));
    }
    return out;
  }
  async function saveSeries() {
    const status = $('exportStatus');
    exportButtons(true);
    try {
      if (state.adjust && state.adjust.lut) await Render.loadLut(state.adjust.lut);
      const blobs = await seriesBlobs((k) => { status.textContent = `${t('Собираю карточки')}: ${k + 1} / ${series.items.length}`; });
      const stamp = Date.now();
      /* на телефоне все карточки уходят в меню «Поделиться» разом, на компьютере загрузками по очереди */
      const how = await deliver(blobs, blobs.map((b, k) => `lunajour-${stamp}-${String(k + 1).padStart(2, '0')}.${Export.extension(b)}`));
      status.textContent = how === 'cancelled' ? '' : `${t('Сохранено карточек')}: ${blobs.length}`;
      if (how !== 'cancelled') recordJournal(series.items.map((it) => snapCard([it])));
    } catch {
      status.textContent = t('Не получилось сохранить серию.');
    }
    exportButtons(false);
  }
  async function shareSeries() {
    const status = $('exportStatus');
    exportButtons(true);
    try {
      const blobs = await seriesBlobs((k) => { status.textContent = `${t('Собираю карточки')}: ${k + 1} / ${series.items.length}`; });
      const files = blobs.map((b, k) => new File([b], `lunajour-${String(k + 1).padStart(2, '0')}.png`, { type: b.type || 'image/png' }));
      status.textContent = '';
      await navigator.share({ files });
    } catch (err) {
      if (!err || err.name !== 'AbortError') status.textContent = t('Не получилось поделиться. Сохрани файл и отправь его вручную.');
    }
    exportButtons(false);
  }

  function bindPhotos() {
    $('stylesBtn').onclick = () => { setMore(false); openTool('styles'); };
    $('photoReplace').onclick = pickReplacement;
    $('photoReshoot').onclick = reshootPhoto;
    $('seriesPrev').onclick = () => goSeries(-1);
    $('seriesNext').onclick = () => goSeries(1);
    $('seriesEnd').onclick = () => {
      endSeries();
      toast(t('Серия закрыта, осталось это фото.'));
    };
    $('saveAll').onclick = saveSeries;
    $('photoAdd').onclick = () => $('fileMore').click();
    $('seriesAdd').onclick = () => $('fileMore').click();
    $('fileMore').onchange = (e) => { addToSeries(e.target.files); e.target.value = ''; };
    $('shareAll').onclick = shareSeries;
    /* стрелки на компьютере листают серию, если не выбран стикер */
    document.addEventListener('keydown', (e) => {
      if (!series || phase !== 'edit' || (layersMode() && layerAt(selectedLayer))) return;
      const a = document.activeElement;
      if (a && (/TEXTAREA|SELECT/.test(a.tagName) || (a.tagName === 'INPUT' && a.type !== 'range' && a.type !== 'checkbox'))) return;
      if (a && a.type === 'range') return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); goSeries(-1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); goSeries(1); }
    });
    /* свайп по карточке листает серию, когда не открыт инструмент, которому нужны жесты */
    let sx = null;
    card.addEventListener('pointerdown', (e) => { sx = series && ['', 'color', 'format', 'paper', 'note'].includes(tab) ? [e.clientX, e.clientY] : null; });
    card.addEventListener('pointerup', (e) => {
      if (!sx) return;
      const dx = e.clientX - sx[0], dy = e.clientY - sx[1];
      sx = null;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) goSeries(dx < 0 ? 1 : -1);
    });
  }

  /* ---------- незаконченная карточка: предложение на стартовом экране, а не всплывашкой поверх кнопок ---------- */
  function showResume(draft) {
    const box = $('resumeCard');
    const first = (draft.slots || []).find((s) => s.blob && s.kind !== 'video');
    const img = $('resumeThumb');
    img.hidden = !first;
    box.classList.toggle('no-thumb', !first);
    if (first) img.src = URL.createObjectURL(first.blob);
    box.hidden = false;
    $('resumeGo').onclick = () => {
      box.hidden = true;
      restoreDraft(draft).catch(() => toast(t('Черновик не открылся.')));
    };
    /* «Новая» больше не предлагает эту карточку на старте, но она остаётся в «Моих работах» */
    $('resumeNew').onclick = () => {
      box.hidden = true;
      Store.del('currentCard');
      toast(t('Карточка осталась в «Моих работах».'), { label: t('Мои работы'), run: openWorks });
    };
  }
  /* черновик стоит предлагать, если в нём своё фото или хоть какое-то оформление, а не пустой пример */
  function draftWorthKeeping(draft) {
    if ((draft.slots || []).some((s) => s.blob) || draft.bgBlob || draft.maskBlob) return true;
    const s = draft.state || {};
    const d = defaults();
    return !!(s.collage || (s.motif && s.motif !== d.motif) || (s.fx && s.fx.id) || (s.fx2 && s.fx2.id) || (s.scan && s.scan.on)
      || (s.layers && s.layers.length) || (s.adjust && s.adjust.look) || (s.paper && s.paper !== d.paper)
      || (s.note && (s.note.title || s.note.place || s.note.mood)));
  }

  /* ---------- пока палец на ползунке, панель прячется, а карточка становится крупнее ---------- */
  function bindSliding() {
    const app = document.querySelector('.app');
    const narrow = matchMedia('(max-width: 860px)');
    let live = null;
    document.addEventListener('pointerdown', (e) => {
      const el = e.target.closest && e.target.closest('.dock input[type="range"]');
      if (!el || !narrow.matches) return;
      live = el.closest('label') || el;
      live.classList.add('live');
      app.classList.add('sliding');
    });
    const end = () => {
      if (!live) return;
      live.classList.remove('live');
      live = null;
      app.classList.remove('sliding');
    };
    ['pointerup', 'pointercancel'].forEach((ev) => document.addEventListener(ev, end));
    window.addEventListener('blur', end);
  }

  /* ---------- миниатюры на своём фото ---------- */
  /* своё фото для миниатюр: из выбранной ячейки или первое загруженное, а пока своих нет, пример */
  const srcIds = new WeakMap();
  let srcCount = 0;
  function thumbSrc() {
    const own = hasPhoto(slots[activeSlot]) ? slots[activeSlot] : slots.find(hasPhoto);
    return own && own.src.sw ? own.src : sampleSrc;
  }
  const srcKey = (src) => {
    if (!srcIds.has(src)) srcIds.set(src, ++srcCount);
    return String(srcIds.get(src));
  };
  function drawFxThumb(c, id) {
    const x = c.getContext('2d');
    const src = thumbSrc();
    x.clearRect(0, 0, c.width, c.height);
    drawCover(x, src.el, src.sw, src.sh, c.width, c.height);
    if (id) Effects.draw(x, { fx: { id, color: '', text: '', amount: 0.8, seed: 3, boxes: [] } }, c.width, c.height);
  }

  /* ---------- список слоёв: выбрать маленький стикер под большим и поменять порядок ---------- */
  function syncLayerList() {
    const list = $('layerList');
    const n = state.layers.length;
    $('layerListGroup').hidden = n < 1;
    $('layerListHint').hidden = n < 2;
    list.replaceChildren();
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'layer-add';
    add.textContent = '+';
    add.title = t('Добавить стикер или текст');
    add.setAttribute('aria-label', add.title);
    add.classList.toggle('on', !multiMode && (addingSticker || !layerAt(selectedLayer)));
    add.onclick = () => {
      addingSticker = true;
      multiMode = false;
      multi = new Set();
      syncLayerTools();
      document.querySelector('.panels').scrollTop = 0;
    };
    list.append(add);
    /* первым идёт верхний слой, как в редакторах */
    for (let i = n - 1; i >= 0; i--) {
      const l = state.layers[i];
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'layer-item';
      b.dataset.i = i;
      b.classList.toggle('on', multiMode ? multi.has(i) : i === selectedLayer);
      /* как слой назван в списке: что это на самом деле, а не всегда «Стикер» */
      const kind = l.type === 'ink' ? t('Рисунок') : l.drawLabel ? `${t('Выноска')}: ${l.text || ''}` : l.type === 'text' ? `${t('Текст')}: ${l.text || ''}`
        : l.vec && Render.DOODLES.some(([id]) => id === l.vec) ? t('Дудл') : l.img ? t('Своя картинка') : t('Стикер');
      b.setAttribute('aria-label', l.locked ? `${kind} (${t('закреплён')})` : kind);
      b.title = b.getAttribute('aria-label');
      b.append(Render.layerThumb(l, assets, 112));
      if (l.locked) { const lock = document.createElement('i'); lock.className = 'layer-lock'; lock.textContent = '🔒'; b.append(lock); }
      list.append(b);
    }
  }
  function bindLayerList() {
    const list = $('layerList');
    let press = null;
    const pick = (i) => {
      if (multiMode) {
        if (multi.has(i)) multi.delete(i);
        else multi.add(i);
      } else {
        selectedLayer = i;
        addingSticker = false;
      }
      syncLayerTools();
      invalidate();
    };
    const clear = () => list.querySelectorAll('.target, .dragging').forEach((x) => x.classList.remove('target', 'dragging'));
    list.addEventListener('pointerdown', (e) => {
      const it = e.target.closest('.layer-item');
      if (!it) return;
      const p = { i: Number(it.dataset.i), x: e.clientX, y: e.clientY, drag: false, el: it, id: e.pointerId, over: null };
      /* долгое нажатие берёт слой, дальше его можно тащить на место другого */
      p.timer = setTimeout(() => {
        if (press !== p) return;
        p.drag = true;
        it.classList.add('dragging');
        try { list.setPointerCapture(p.id); } catch { /* без захвата тоже работает */ }
        try { if (navigator.vibrate) navigator.vibrate(10); } catch { /* без вибрации */ }
      }, 280);
      press = p;
    });
    list.addEventListener('pointermove', (e) => {
      if (!press) return;
      if (!press.drag) {
        /* палец поехал раньше долгого нажатия: это прокрутка ряда */
        if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) { clearTimeout(press.timer); press = null; }
        return;
      }
      list.querySelectorAll('.target').forEach((x) => x.classList.remove('target'));
      const hit = document.elementFromPoint(e.clientX, e.clientY);
      const over = hit && hit.closest('.layer-item');
      press.over = over && list.contains(over) ? Number(over.dataset.i) : null;
      if (over && over !== press.el) over.classList.add('target');
    });
    /* пока слой тащат, ряд не прокручивается */
    list.addEventListener('touchmove', (e) => { if (press && press.drag) e.preventDefault(); }, { passive: false });
    list.addEventListener('pointerup', () => {
      if (!press) return;
      const p = press;
      press = null;
      clearTimeout(p.timer);
      clear();
      if (!p.drag) { pick(p.i); return; }
      if (p.over != null && p.over !== p.i) {
        const next = [...state.layers];
        const [moved] = next.splice(p.i, 1);
        next.splice(p.over, 0, moved);
        state.layers = next;
        selectedLayer = p.over;
        multiMode = false;
        multi = new Set();
        update();
      }
      syncLayerTools();
    });
    list.addEventListener('pointercancel', () => {
      if (!press) return;
      clearTimeout(press.timer);
      press = null;
      clear();
    });
  }

  /* ---------- вкладка «Цвет»: шаблоны и подвкладки ---------- */
  const TONE_COLORS = ['#1f6f78', '#16756f', '#3a5f9e', '#1d4a2f', '#6b3a8f', '#a33a5a', '#ffb680', '#ffcf9e', '#ffb3d1', '#ffe27a', '#e8913a', '#f0ede5'];
  const ASUBS = [['light', 'Свет'], ['color', 'Оттенки'], ['tone', 'Тонировка'], ['detail', 'Детали']];
  let adjSub = 'light';
  /* свои шаблоны цвета лежат на устройстве */
  let myLooks = [];
  /* свои шаблоны видит и влог: он берёт их отсюда при каждом обращении */
  Render.userLooks = () => myLooks;
  /* раздел шаблонов цвета: недавние, все, плёнка, свои… */
  let lookCat = 'all';
  const lookById = (id) => Render.LOOKS.find((l) => l.id === id) || myLooks.find((l) => l.id === id) || null;
  /* шаблон при силе mix: числа умножаются, цвета тонировки остаются */
  function lookAdjust(look, mix) {
    const out = { ...defaults().adjust };
    Object.entries(look.adjust).forEach(([key, v]) => { out[key] = typeof v === 'number' ? Math.round(v * mix * 10) / 10 : v; });
    return { ...out, look: look.id, mix };
  }
  function setLook(id, mix = 1) {
    const look = lookById(id);
    state.adjust = look ? lookAdjust(look, mix) : { ...defaults().adjust };
    syncColor();
    syncInputs();
    update();
  }
  function drawLookThumb(c, adjust) {
    const x = c.getContext('2d', { willReadFrequently: true });
    const src = thumbSrc();
    x.clearRect(0, 0, c.width, c.height);
    drawCover(x, src.el, src.sw, src.sh, c.width, c.height);
    if (adjust) Render.applyAdjust(x, c.width, c.height, adjust);
  }
  function syncColor() {
    const grid = $('lookGrid');
    const a = state.adjust;
    const key = `${srcKey(thumbSrc())}|${myLooks.map((l) => l.id).join(',')}|${I18n.lang}`;
    if (grid.dataset.key !== key) {
      grid.dataset.key = key;
      grid.replaceChildren();
      [{ id: '', name: 'Без шаблона' }, ...Render.LOOKS, ...myLooks].forEach((look, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'thumb';
        b.dataset.fx = look.id;
        const c = canvas(120, 150);
        const label = document.createElement('span');
        label.textContent = look.mine ? look.name : t(look.name);
        b.append(c, label);
        if (look.mine) {
          const del = document.createElement('i');
          del.className = 'del';
          del.textContent = '×';
          del.title = t('Удалить шаблон');
          del.setAttribute('aria-label', t('Удалить шаблон'));
          del.onclick = (e) => { e.stopPropagation(); deleteLook(look); };
          b.append(del);
        }
        b.onclick = () => { remember('look', look.id); setLook(look.id, look.id === state.adjust.look ? state.adjust.mix ?? 1 : 1); };
        grid.append(b);
        /* миниатюры по одной за кадр, на своём фото */
        setTimeout(() => drawLookThumb(c, look.id ? lookAdjust(look, 1) : null), 25 * i);
      });
    }
    /* разделы шаблонов: «Без шаблона» видно в любом */
    const cats = $('lookCats');
    cats.replaceChildren();
    const rec = recentOf('look').filter((id) => lookById(id));
    if (lookCat === 'recent' && !rec.length) lookCat = 'all';
    if (lookCat === 'mine' && !myLooks.length) lookCat = 'all';
    const pickCat = (id) => () => { lookCat = id; document.querySelector('.panels').scrollTop = 0; syncColor(); };
    if (rec.length) chip(cats, t('Недавние'), lookCat === 'recent', pickCat('recent'));
    chip(cats, t('Все'), lookCat === 'all', pickCat('all'));
    Render.LOOK_CATS.forEach(([id, name]) => chip(cats, t(name), lookCat === id, pickCat(id)));
    if (myLooks.length) chip(cats, t('Мои'), lookCat === 'mine', pickCat('mine'));
    grid.querySelectorAll('.thumb').forEach((b) => {
      const id = b.dataset.fx;
      const look = id && lookById(id);
      const r = rec.indexOf(id);
      b.hidden = !!look && (lookCat === 'recent' ? r < 0 : lookCat === 'mine' ? !look.mine : lookCat !== 'all' && (look.mine || look.cat !== lookCat));
      b.style.order = lookCat === 'recent' && look ? String(r + 1) : '';
      b.classList.toggle('on', id === (a.look || ''));
    });
    keepInView(grid);
    $('lookMixField').hidden = !a.look || !lookById(a.look);
    $('lookMix').value = a.mix ?? 1;
    const sub = $('adjSub');
    sub.replaceChildren();
    ASUBS.forEach(([id, name]) => chip(sub, t(name), id === adjSub, () => { adjSub = id; syncColor(); }));
    document.querySelectorAll('[data-asub]').forEach((el) => { el.hidden = el.dataset.asub !== adjSub; });
    swatches($('toneSh'), TONE_COLORS, a.tsC || '#1f6f78', (c) => {
      state.adjust = { ...state.adjust, tsC: c, tsA: state.adjust.tsA || 30 };
      syncColor();
      syncInputs();
      update();
    });
    swatches($('toneSt'), ['#e1d3b3', '#f0c9a0', '#ffd6e0', '#c9d8f0', '#cfe8d0', '#b0a090', '#ffffff'], a.stC || '#e1d3b3', (c) => {
      state.adjust = { ...state.adjust, stC: c, stA: state.adjust.stA || 20 };
      syncColor();
      syncInputs();
      update();
    });
    /* дата в углу: вид, день и цвет; пока даты нет, день и цвет спрятаны */
    const stamp = $('stampType');
    stamp.replaceChildren();
    const today = new Date();
    const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    [['', 'Без даты'], ['digi', `'${iso.slice(2, 4)} ${iso.slice(5, 7)} ${iso.slice(8)}`], ['dots', `${iso.slice(8)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`], ['en', `${['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][today.getMonth()]} ${today.getDate()} '${iso.slice(2, 4)}`]]
      .forEach(([v, name]) => chip(stamp, v ? name : t(name), (a.ds || '') === v, () => {
        state.adjust = { ...state.adjust, ds: v };
        syncColor();
        update();
      }));
    $('stampTools').hidden = !a.ds;
    $('adjDsD').value = a.dsD || iso;
    swatches($('stampColor'), ['#ff8a1f', '#ffc21a', '#ff4a2e', '#ff5fa2', '#7cf2ff', '#ffffff'], a.dsC || '#ff8a1f', (c) => {
      state.adjust = { ...state.adjust, dsC: c };
      syncColor();
      update();
    });
    /* блёстки: вид, размер и цвет; пока блёсток нет, настройки спрятаны */
    $('sparkTools').hidden = !Number(a.spA);
    const kind = $('sparkType');
    kind.replaceChildren();
    [['rays', 'Искры с лучами'], ['glitter', 'Пыль'], ['twinkle', 'Звёздочки ✦'], ['stars', 'Звёзды'], ['hearts', 'Сердечки'], ['bokeh', 'Боке']].forEach(([v, name]) => chip(kind, t(name), (a.spT || 'rays') === v, () => {
      state.adjust = { ...state.adjust, spT: v };
      syncColor();
      update();
    }));
    swatches($('sparkColor'), ['#ffffff', '#fff0b8', '#ffd6ea', '#cfe8ff', '#e2d4ff', '#c8ffe4', '#ffb3c7'], a.spC || '#ffffff', (c) => {
      state.adjust = { ...state.adjust, spC: c };
      syncColor();
      update();
    });
    /* засветка: с какого края и каким цветом; без силы настройки не показываем */
    $('leakTools').hidden = !Number(a.lkA);
    const side = $('leakSide');
    side.replaceChildren();
    [['right', 'Справа'], ['left', 'Слева'], ['top', 'Сверху'], ['bottom', 'Снизу'], ['tr', 'Из угла']].forEach(([v, name]) => chip(side, t(name), (a.lkS || 'right') === v, () => {
      state.adjust = { ...state.adjust, lkS: v };
      syncColor();
      update();
    }));
    swatches($('leakColor'), ['#ff9a2e', '#ff5a3c', '#ffd27a', '#ff7ab8', '#fff4e0', '#8fd0ff'], a.lkC || '#ff9a2e', (c) => {
      state.adjust = { ...state.adjust, lkC: c };
      syncColor();
      update();
    });
    swatches($('toneHl'), TONE_COLORS, a.thC || '#ffb680', (c) => {
      state.adjust = { ...state.adjust, thC: c, thA: state.adjust.thA || 30 };
      syncColor();
      syncInputs();
      update();
    });
  }
  async function saveLook() {
    const n = myLooks.reduce((m, l) => Math.max(m, l.n || 0), 0) + 1;
    const adjust = { ...state.adjust };
    delete adjust.look;
    delete adjust.mix;
    const look = { id: `my${Date.now()}`, n, name: `${t('Мой')} ${n}`, mine: true, adjust };
    myLooks = [...myLooks, look];
    await Store.set('looks', myLooks);
    state.adjust = { ...state.adjust, look: look.id, mix: 1 };
    syncColor();
    update();
    toast(t('Шаблон цвета сохранён.'));
  }
  async function deleteLook(look) {
    myLooks = myLooks.filter((l) => l.id !== look.id);
    await Store.set('looks', myLooks);
    if (state.adjust.look === look.id) state.adjust = { ...state.adjust, look: '' };
    syncColor();
    toast(t('Шаблон удалён.'), {
      label: t('Вернуть'),
      run: async () => {
        myLooks = [...myLooks, look];
        await Store.set('looks', myLooks);
        syncColor();
      },
    });
  }
  function bindColor() {
    $('lookMix').oninput = (e) => {
      const look = lookById(state.adjust.look);
      if (!look) return;
      state.adjust = lookAdjust(look, Number(e.target.value));
      syncInputs();
      update();
    };
    $('lookSave').onclick = saveLook;
    $('lookCube').onclick = () => $('fileCube').click();
    $('fileCube').onchange = (e) => { addCubeFiles(e.target.files); e.target.value = ''; };
    /* таблица приехала: перерисовать карточку и миниатюры шаблонов */
    let lutTimer = null;
    Render.onLut(() => {
      invalidate();
      clearTimeout(lutTimer);
      lutTimer = setTimeout(() => {
        $('lookGrid').dataset.key = '';
        if (tab === 'color') syncColor();
        /* приехала бумага-картинка (кружево): миниатюры бумаг рисуются заново */
        if (tab === 'paper') syncPaper();
      }, 80);
    });
    /* настройки засветки показываются, как только у неё появилась сила */
    $('adjLk').addEventListener('input', () => { $('leakTools').hidden = !Number(state.adjust.lkA); });
    $('adjSp').addEventListener('input', () => { $('sparkTools').hidden = !Number(state.adjust.spA); });
    /* пустое поле даты значит «сегодня» */
    $('adjDsD').addEventListener('change', () => {
      state.adjust = { ...state.adjust, dsD: $('adjDsD').value || '' };
      update();
    });
  }

  /* ---------- выбранное в ряду всегда на виду ---------- */
  /* Ряд сам прокручивается к выбранной плитке, когда выбор поменялся или вкладку открыли заново.
     Если плитка и так видна, ряд не дёргается. */
  function keepInView(row, force) {
    requestAnimationFrame(() => {
      const on = row.querySelector('.on:not([hidden])');
      const r = row.getBoundingClientRect();
      if (!on || !r.width || row.scrollWidth <= row.clientWidth + 2) return;
      const key = on.dataset.fx ?? on.textContent;
      if (!force && row.dataset.seen === key) return;
      row.dataset.seen = key;
      const b = on.getBoundingClientRect();
      if (!force && b.left >= r.left && b.right <= r.right) return;
      row.scrollTo({ left: row.scrollLeft + b.left - r.left - (r.width - b.width) / 2, behavior: force ? 'auto' : 'smooth' });
    });
  }

  /* ---------- подсказки: первые два раза полностью, потом значок «?» ---------- */
  const HINTS_KEY = 'lunajour-hints';
  /* всплывающие подсказки при первом открытии раздела: свой ключ, чтобы не путаться со счётом подсказок в панелях */
  const TIPS_KEY = 'lunajour-tips';
  /* эти подсказки меняют текст по ходу дела, их не сворачиваем */
  const LIVE_HINTS = new Set(['fxTextHint', 'fxMaskHint', 'fxCenterHint', 'cellHint']);
  let hintSeen = {};
  try {
    const raw = JSON.parse(localStorage.getItem(HINTS_KEY));
    /* раньше всплывающие подсказки писали сюда же список; список переносим в свой ключ, счёт начинаем заново */
    if (Array.isArray(raw)) {
      localStorage.setItem(TIPS_KEY, JSON.stringify(raw));
      localStorage.removeItem(HINTS_KEY);
    } else if (raw && typeof raw === 'object') hintSeen = raw;
  } catch { /* счёт просто начнётся заново */ }
  /* вызывается до перевода интерфейса, поэтому ключ подсказки всегда русский текст */
  function prepHints() {
    document.querySelectorAll('.panels .hint').forEach((p) => {
      if (LIVE_HINTS.has(p.id) || !p.textContent.trim()) return;
      p.dataset.hk = p.textContent.trim().slice(0, 60);
      const q = document.createElement('button');
      q.type = 'button';
      q.className = 'hint-q';
      q.textContent = '?';
      q.title = 'Показать подсказку';
      q.setAttribute('aria-label', 'Показать подсказку');
      q.onclick = () => p.classList.remove('folded');
      p.after(q);
    });
  }
  function foldHints(panel) {
    if (!panel) return;
    requestAnimationFrame(() => {
      let changed = false;
      panel.querySelectorAll('.hint[data-hk]').forEach((p) => {
        const n = hintSeen[p.dataset.hk] || 0;
        p.classList.toggle('folded', n >= 1);
        /* считаем только те подсказки, что правда видны сейчас */
        if (n < 1 && p.offsetParent) {
          hintSeen[p.dataset.hk] = n + 1;
          changed = true;
        }
      });
      if (changed) {
        try { localStorage.setItem(HINTS_KEY, JSON.stringify(hintSeen)); } catch { /* без запоминания */ }
      }
    });
  }

  /* ---------- ползунок у тяжёлых эффектов: превью меньше, пока его тянут ---------- */
  /* Холст на экране не бывает больше своего настоящего размера, поэтому разрешение на время ползунка
     не меньше, чем карточка сейчас занимает на экране: иначе на большом экране она съёживалась.
     На телефоне панель в это время прячется и карточка растёт, поэтому там берём запас в полтора раза. */
  let lowRes = 0;
  const heavyCard = () => !!(state.fx.id || state.fx2.id || (state.scan && state.scan.on) || state.layers.some((l) => l.fx && l.fx.id));
  function bindLowRes() {
    document.addEventListener('pointerdown', (e) => {
      const el = e.target.closest && e.target.closest('input[type="range"]');
      if (!el || !heavyCard() || lowRes) return;
      const r = card.getBoundingClientRect();
      const grows = matchMedia('(max-width: 860px)').matches ? 1.6 : 1;
      const need = Math.ceil(Math.max(r.width, r.height) * grows);
      /* если экономить нечего, разрешение не трогаем */
      if (need >= 1000) return;
      lowRes = Math.max(560, need);
      sizeCanvas();
    });
    const end = () => {
      if (!lowRes) return;
      lowRes = 0;
      sizeCanvas();
    };
    ['pointerup', 'pointercancel'].forEach((ev) => document.addEventListener(ev, end));
    window.addEventListener('blur', end);
  }

  /* ---------- отмена: что именно отменится ---------- */
  /* Сравнивает два снимка настроек и называет главное отличие: «эффект «Лего»», «удаление стикера». */
  function changeOf(a, b) {
    if (!a || !b) return '';
    let A;
    let B;
    try { A = JSON.parse(a); B = JSON.parse(b); } catch { return ''; }
    const differs = (k) => JSON.stringify(A[k]) !== JSON.stringify(B[k]);
    /* смена коллажа тоже меняет снимки (pv): называем коллаж, это понятнее, чем «фото» */
    const order = ['collage', 'pv', 'layers', 'fx', 'fx2', 'scan', 'motif', 'pieces', 'tints', 'marks', 'paper', 'paperColor', 'note', 'adjust', 'ratio', 'paperPos'];
    const k = order.find(differs) || Object.keys({ ...A, ...B }).find(differs);
    if (!k) return '';
    const named = (what, name) => (name ? `${t(what)} «${t(name)}»` : t(what));
    if (k === 'pv') return t('фото');
    if (k === 'marks' && B.collage === 'memoryRoute') return t('расположение остановок');
    if (k === 'layers') {
      const da = (A.layers || []).length, db = (B.layers || []).length;
      return t(db > da ? 'добавление стикера' : db < da ? 'удаление стикера' : 'правка стикера');
    }
    if (k === 'fx' || k === 'fx2') {
      const def = Effects.byId(B[k].id) || Effects.byId(A[k].id);
      return named('эффект', def && def.name);
    }
    if (k === 'motif') {
      const m = MOTIFS.find((x) => x.id === B.motif) || MOTIFS.find((x) => x.id === A.motif);
      return named('фигура', m && m.id !== 'none' ? m.name : '');
    }
    if (k === 'collage') {
      const c = Collages.byId(B.collage) || Collages.byId(A.collage);
      return named('коллаж', c && c.name);
    }
    return t({
      scan: 'сканер', pieces: 'фигуры', tints: 'цвета коллажа', marks: 'рамки вокруг людей', paper: 'бумага', paperColor: 'цвет бумаги',
      note: 'подпись', adjust: 'цвет фото', ratio: 'размер карточки', paperPos: 'формат',
    }[k] || 'изменение');
  }

  /* ---------- шпаргалка клавиш ---------- */
  function bindKeysSheet() {
    const sheet = $('keysSheet');
    const set = (on) => { sheet.hidden = !on; };
    $('keysBtn').onclick = () => { setMore(false); set(true); };
    $('keysClose').onclick = () => set(false);
    document.addEventListener('pointerdown', (e) => { if (!sheet.hidden && !sheet.contains(e.target) && e.target !== $('keysBtn')) set(false); });
    document.addEventListener('keydown', (e) => {
      const a = document.activeElement;
      const typing = a && (/TEXTAREA|SELECT/.test(a.tagName) || (a.tagName === 'INPUT' && a.type !== 'range' && a.type !== 'checkbox'));
      if (e.key === 'Escape' && !sheet.hidden) { set(false); return; }
      if (e.key === '?' && !typing && !e.ctrlKey && !e.metaKey) { e.preventDefault(); set(sheet.hidden); }
    });
  }

  /* ---------- меню «⋯»: мои стили, начать заново, язык ---------- */
  let setMore = () => {};
  function bindMore() {
    const btn = $('moreBtn');
    const menu = $('moreMenu');
    const themes = $('themeSeg');
    const root = document.documentElement;
    markSeg(themes, root.dataset.theme || 'dark');
    themes.addEventListener('click', (e) => {
      const button = e.target.closest('button');
      if (!button) return;
      const theme = button.dataset.v;
      root.dataset.theme = theme;
      markSeg(themes, theme);
      document.querySelector('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue('--ink').trim();
      try { localStorage.setItem('lunajour-theme', theme); } catch { /* выбор действует до перезагрузки */ }
    });
    setMore = (on) => {
      menu.hidden = !on;
      btn.setAttribute('aria-expanded', String(on));
      btn.classList.toggle('primary', on);
      if (on) { syncStyles(); syncMoreExtras(); }
    };
    btn.onclick = () => setMore(menu.hidden);
    /* нажатие мимо меню закрывает его */
    document.addEventListener('pointerdown', (e) => {
      if (!menu.hidden && !menu.contains(e.target) && !btn.contains(e.target)) setMore(false);
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) setMore(false); });
    $('resetCard').onclick = () => { setMore(false); resetCard(); };
  }
  /* свои стили есть: после загрузки фото один раз за сеанс предлагаем их */
  let stylesOffered = false;
  function offerStyles() {
    if (stylesOffered || !myStyles.length) return;
    stylesOffered = true;
    toast(t('Применить свой стиль к этому фото?'), { label: t('Мои стили'), run: () => openTool('styles') });
  }

  /* ---------- недавние, мои стили, начать заново ---------- */
  /* последние выбранные фигуры, эффекты и стикеры: раздел «Недавние» в начале каждого каталога */
  let recent = {};
  function remember(kind, id) {
    if (!id || id === 'none') return;
    recent = { ...recent, [kind]: [id, ...(recent[kind] || []).filter((x) => x !== id)].slice(0, 12) };
    Store.set('recent', recent);
  }
  const recentOf = (kind) => recent[kind] || [];

  /* Свой стиль: всё оформление карточки без снимков. Рамки вокруг людей, кисть и рамки сканера
     привязаны к конкретному фото, поэтому в стиль не идут, свои картинки-стикеры тоже. */
  let myStyles = [];
  /* withImages: свои картинки-стикеры остаются в слоях (для ролика из карточки: их файлы едут следом) */
  function styleState(withImages = false) {
    const s = JSON.parse(JSON.stringify(state));
    if (!withImages) s.layers = s.layers.filter((l) => !l.img);
    s.marks = {};
    s.fx = { ...s.fx, boxes: [], brush: [] };
    s.fx2 = { ...s.fx2, boxes: [], brush: [] };
    s.scan = { ...s.scan, boxes: [] };
    delete s.note.date;
    delete s.calDays;
    delete s.cid;
    delete s.pv;
    return s;
  }
  function styleThumb() {
    const [W, H] = RATIOS[state.ratio];
    const c = canvas(120, Math.round((120 * H) / W));
    try { renderCard(c.getContext('2d'), state, slots, assets); } catch { /* миниатюра просто будет пустой */ }
    return c.toDataURL('image/jpeg', 0.75);
  }
  async function saveStyle() {
    const n = myStyles.reduce((m, it) => Math.max(m, it.n || 0), 0) + 1;
    myStyles = [{ id: `st${Date.now()}`, n, state: styleState(), thumb: styleThumb() }, ...myStyles].slice(0, 30);
    await Store.set('styles', myStyles);
    syncStyles();
    toast(t('Стиль сохранён. Его можно применить к любым фото одним нажатием.'));
  }
  function applyStyle(item) {
    commitHistory();
    const s = JSON.parse(JSON.stringify(item.state));
    const next = { ...defaults(), ...s };
    next.note = { ...defaults().note, ...s.note, date: state.note.date };
    next.fx = { ...defaults().fx, ...s.fx };
    next.fx2 = { ...defaults().fx2, ...s.fx2 };
    next.scan = { ...Scanner.defaults(), ...s.scan };
    /* свои картинки-стикеры остаются на карточке */
    next.layers = [...state.layers.filter((l) => l.img), ...(s.layers || [])];
    next.pv = state.pv;
    next.cid = state.cid;
    const collage = next.collage;
    next.collage = state.collage;
    state = next;
    selectedLayer = -1;
    if (collage !== state.collage) setCollage(collage);
    else syncSlotCount();
    category = (MOTIFS.find((m) => m.id === state.motif) || MOTIFS[0]).cat;
    syncAll();
    syncLayerTools();
    update();
    setMore(false);
    toast(t('Стиль применён.'), { label: t('Отменить'), run: undo });
  }
  async function deleteStyle(item) {
    myStyles = myStyles.filter((x) => x.id !== item.id);
    await Store.set('styles', myStyles);
    syncStyles();
    toast(t('Стиль удалён.'), {
      label: t('Вернуть'),
      run: async () => {
        myStyles = [item, ...myStyles];
        await Store.set('styles', myStyles);
        syncStyles();
      },
    });
  }
  function syncStyles() {
    const grid = $('styleGrid');
    grid.replaceChildren();
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'thumb style-add';
    const plus = document.createElement('i');
    plus.textContent = '+';
    const label = document.createElement('span');
    label.textContent = t('Сохранить этот');
    add.append(plus, label);
    add.onclick = saveStyle;
    grid.append(add);
    myStyles.forEach((it) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'thumb';
      const img = document.createElement('img');
      img.src = it.thumb;
      img.alt = '';
      const name = document.createElement('span');
      name.textContent = `${t('Стиль')} ${it.n}`;
      const del = document.createElement('i');
      del.className = 'del';
      del.textContent = '×';
      del.title = t('Удалить стиль');
      del.setAttribute('aria-label', t('Удалить стиль'));
      del.onclick = (e) => { e.stopPropagation(); deleteStyle(it); };
      b.append(img, name, del);
      b.onclick = () => applyStyle(it);
      grid.append(b);
    });
  }

  /* Начать заново: всё оформление как у новой карточки, снимки и размер карточки остаются */
  function resetCard() {
    bankBefore();
    const had = state.collage;
    state = { ...defaults(), ratio: state.ratio, collage: had, pv: state.pv, cid: state.cid };
    selectedLayer = -1;
    multiMode = false;
    multi = new Set();
    setCollage('');
    bankAfter();
    category = 'stars';
    syncAll();
    syncLayerTools();
    update();
    toast(t('Карточка начата заново, фото остались.'), { label: t('Отменить'), run: undo });
  }

  /* ---------- ползунки: двойной тап или двойной клик возвращает значение по умолчанию ---------- */
  function bindSliderReset() {
    let last = { el: null, t: 0 };
    const defOf = (el) => {
      if (el.dataset.def != null) return el.dataset.def;
      if (el.dataset.bind) {
        const v = el.dataset.bind.split('.').reduce((o, k) => (o == null ? o : o[k]), defaults());
        if (v != null) return v;
      }
      return el.getAttribute('value');
    };
    document.addEventListener('pointerup', (e) => {
      const el = e.target.closest && e.target.closest('input[type="range"]');
      /* у ползунка сканера свой сброс */
      if (!el || el.ondblclick) return;
      const now = performance.now();
      if (last.el === el && now - last.t < 350) {
        last = { el: null, t: 0 };
        const def = defOf(el);
        if (def == null) return;
        el.value = def;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return;
      }
      last = { el, t: now };
    });
  }

  /* ---------- компьютер: клавиши, перетаскивание файлов, вставка из буфера ---------- */
  function bindDesk() {
    const typing = () => {
      const a = document.activeElement;
      return !!a && (/TEXTAREA|SELECT/.test(a.tagName) || (a.tagName === 'INPUT' && a.type !== 'range' && a.type !== 'checkbox'));
    };
    const cmpSet = (on) => { comparing = on; $('compareBtn').classList.toggle('primary', on || splitX != null); invalidate(); };
    /* клавиши по месту на клавиатуре (e.code), чтобы работали и в русской раскладке */
    document.addEventListener('keydown', (e) => {
      if (typing()) return;
      const mod = e.ctrlKey || e.metaKey;
      if ((mod && e.code === 'KeyK') || (!mod && e.key === '/')) {
        e.preventDefault();
        openSearch();
        return;
      }
      if (mod && e.code === 'KeyS') {
        e.preventDefault();
        if (phase === 'edit' && !$('saveCard').disabled) $('saveCard').click();
        return;
      }
      if (e.code === 'Space' && !mod && phase === 'edit') {
        e.preventDefault();
        if (!e.repeat) cmpSet(true);
        return;
      }
      if (!layersMode()) return;
      if (multiMode) {
        if (multi.size && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); $('multiDelete').click(); }
        return;
      }
      const l = layerAt(selectedLayer);
      if (!l) return;
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); $('layerDelete').click(); }
      else if (mod && e.code === 'KeyD') { e.preventDefault(); $('layerCopy').click(); }
      else if (!mod && e.code === 'BracketRight') $('layerUp').click();
      else if (!mod && e.code === 'BracketLeft') $('layerDown').click();
      else if (e.key.startsWith('Arrow')) {
        e.preventDefault();
        const st = e.shiftKey ? 0.03 : 0.004;
        const dx = e.key === 'ArrowLeft' ? -st : e.key === 'ArrowRight' ? st : 0;
        const dy = e.key === 'ArrowUp' ? -st : e.key === 'ArrowDown' ? st : 0;
        editLayer({ x: clamp(l.x + dx, 0, 1), y: clamp(l.y + dy, 0, 1) }, true);
      }
    });
    document.addEventListener('keyup', (e) => {
      if (e.code === 'Space' && comparing) cmpSet(false);
    });
    window.addEventListener('blur', () => { if (comparing) cmpSet(false); });

    /* перетащить файлы на окно: фото ложится в карточку, с Shift или во вкладке «Стикеры» картинка становится стикером */
    const isImage = (f) => (f.type || '').startsWith('image/') || /\.(png|jpe?g|gif|webp|avif|heic)$/i.test(f.name || '');
    const hasFiles = (e) => [...((e.dataTransfer && e.dataTransfer.types) || [])].includes('Files');
    const hint = document.createElement('div');
    hint.className = 'drop-hint';
    hint.hidden = true;
    document.body.append(hint);
    let depth = 0;
    const show = (on) => {
      hint.hidden = !on;
      if (on) hint.textContent = t(layersMode() ? 'Отпусти: картинка станет стикером.' : 'Отпусти: фото ляжет в карточку. С Shift станет стикером.');
    };
    document.addEventListener('dragenter', (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth++; show(true); });
    document.addEventListener('dragleave', () => { depth = Math.max(0, depth - 1); if (!depth) show(false); });
    document.addEventListener('dragover', (e) => { if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
    document.addEventListener('drop', (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      show(false);
      const files = [...e.dataTransfer.files];
      if (!files.length) return;
      const cubes = files.filter((f) => /\.cube$/i.test(f.name));
      if (cubes.length) { addCubeFiles(cubes); return; }
      const images = files.filter(isImage);
      if (phase === 'edit' && (e.shiftKey || layersMode()) && images.length) stickersFrom(images);
      else handleFiles(files);
    });

    /* вставка: Ctrl+V на компьютере, кнопка «Вставить» там, где браузер даёт читать буфер */
    document.addEventListener('paste', (e) => {
      if (typing()) return;
      const files = [...((e.clipboardData && e.clipboardData.files) || [])].filter(isImage);
      if (!files.length) return;
      e.preventDefault();
      if (phase === 'edit') stickersFrom(files);
      else handleFiles(files);
    });
    const paste = $('stickerPaste');
    paste.hidden = !(navigator.clipboard && navigator.clipboard.read);
    paste.onclick = async () => {
      try {
        const items = await navigator.clipboard.read();
        for (const it of items) {
          const type = it.types.find((ty) => ty.startsWith('image/'));
          if (!type) continue;
          const blob = await it.getType(type);
          await stickersFrom([new File([blob], `paste.${type.split('/')[1] || 'png'}`, { type })]);
          return;
        }
        toast(t('В буфере нет картинки. Скопируй картинку и нажми ещё раз.'));
      } catch {
        toast(t('Браузер не дал прочитать буфер. Разреши вставку или загрузи картинку кнопкой «Своя картинка».'));
      }
    };
    async function stickersFrom(files) {
      await addStickerFiles(files);
      if (tab !== 'layers') setTab('layers');
      toast(t('Картинка добавлена стикером.'));
    }

  }

  /* ---------- общие помощники интерфейса ---------- */
  function update() {
    invalidate();
    scheduleDraft();
    recordHistory();
  }

  const getPath = (path) => path.split('.').reduce((o, k) => o[k], state);
  function setPath(path, value) {
    const keys = path.split('.');
    const last = keys.pop();
    keys.reduce((o, k) => o[k], state)[last] = value;
    update();
  }

  function markSeg(seg, value) {
    seg.querySelectorAll('button').forEach((b) => {
      b.classList.toggle('on', b.dataset.v === String(value));
      b.setAttribute('aria-pressed', b.dataset.v === String(value));
    });
  }

  function syncInputs() {
    document.querySelectorAll('[data-bind]').forEach((el) => {
      const v = getPath(el.dataset.bind);
      if (el.type === 'checkbox') el.checked = v;
      else el.value = v;
    });
    document.querySelectorAll('[data-seg]').forEach((seg) => markSeg(seg, getPath(seg.dataset.seg)));
  }

  /* выпадающий список шрифтов: первая строка значит «шрифт по умолчанию» */
  function fontSelect(el, first, current) {
    if (el.dataset.lang !== I18n.lang || el.options.length !== Effects.fonts().length + 1) {
      el.replaceChildren();
      [{ id: '', name: first, css: '' }, ...Effects.fonts()].forEach((f) => {
        const o = document.createElement('option');
        o.value = f.id;
        o.textContent = f.id ? (f.own ? f.name : t(f.name)) : first;
        if (f.css) o.style.fontFamily = f.css;
        el.append(o);
      });
      el.dataset.lang = I18n.lang;
    }
    el.value = current || '';
    const f = Effects.fonts().find((x) => x.id === current);
    el.style.fontFamily = f ? f.css : '';
  }

  function chip(parent, text, on, run) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.classList.toggle('on', on);
    b.onclick = run;
    parent.append(b);
    return b;
  }

  function swatches(parent, colors, current, pick, autoLabel) {
    parent.replaceChildren();
    if (autoLabel) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'auto';
      b.textContent = autoLabel;
      b.classList.toggle('on', current === 'auto');
      b.onclick = () => pick('auto');
      parent.append(b);
    }
    /* фирменные цвета из «Моего набора» стоят первыми в каждой палитре */
    const mine = brand.colors || [];
    [...mine, ...colors.filter((c) => !mine.includes(c))].forEach((c) => {
      const b = document.createElement('button');
      b.type = 'button';
      if (mine.includes(c)) b.classList.add('mine');
      b.style.background = c;
      b.setAttribute('aria-label', `${t('Цвет')} ${c}`);
      b.classList.toggle('on', c === current);
      b.onclick = () => pick(c);
      parent.append(b);
    });
    const own = document.createElement('label');
    own.title = t('Свой цвет');
    const input = document.createElement('input');
    input.type = 'color';
    input.setAttribute('aria-label', t('Свой цвет'));
    input.value = current === 'auto' ? '#000000' : current;
    input.onchange = () => pick(input.value);
    own.append(input);
    parent.append(own);
  }

  /* ---------- панель фигур ---------- */
  function drawThumb(c, motif, orbit) {
    const x = c.getContext('2d');
    if (motif.id === 'none') {
      /* значок «ничего»: перечёркнутый круг */
      x.strokeStyle = '#8a93a6';
      x.lineWidth = 4;
      x.beginPath();
      x.arc(c.width / 2, c.height / 2, 26, 0, Math.PI * 2);
      x.moveTo(c.width / 2 - 18, c.height / 2 + 18);
      x.lineTo(c.width / 2 + 18, c.height / 2 - 18);
      x.stroke();
      return;
    }
    x.fillStyle = '#f0ede5';
    motif.draw(x, c.width, c.height, makeRng(7), {
      size: 1, density: 0.8, text: '', font: state.wordFont, image: motif.usesImage ? assets.mask : null, pieces: DEMO_PIECES, orbit,
    });
    /* своё фото видно сквозь фигуру, как на карточке; пока фото нет, перелив цветов заголовка */
    const src = thumbSrc();
    if (src !== sampleSrc) {
      x.globalCompositeOperation = 'source-in';
      drawCover(x, src.el, src.sw, src.sh, c.width, c.height);
      x.globalCompositeOperation = 'source-over';
      return;
    }
    const holo = x.createLinearGradient(0, 0, c.width, c.height);
    ['#f0ede5', '#b8c5d6', '#6c9fe0', '#a78bfa'].forEach((color, i) => holo.addColorStop(i / 3, color));
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = holo;
    x.fillRect(0, 0, c.width, c.height);
  }

  let thumbQueue = [];
  function pumpThumbs() {
    const next = thumbQueue.splice(0, 6);
    next.forEach(([c, m]) => drawThumb(c, m));
    if (thumbQueue.length) requestAnimationFrame(pumpThumbs);
  }

  function syncMotifs() {
    const cats = $('motifCats');
    cats.replaceChildren();
    /* у «Без фигуры» нет своего раздела: тогда открываем все фигуры */
    if (category !== 'recent' && !CATEGORIES.some((c) => c.id === category)) category = 'all';
    const rec = recentOf('motif').map((id) => MOTIFS.find((m) => m.id === id)).filter(Boolean);
    if (category === 'recent' && !rec.length) category = 'all';
    if (rec.length) chip(cats, t('Недавние'), category === 'recent', () => { category = 'recent'; syncMotifs(); });
    CATEGORIES.forEach((c) => chip(cats, t(c.name), c.id === category, () => { category = c.id; syncMotifs(); }));
    const grid = $('motifGrid');
    grid.replaceChildren();
    thumbQueue = [];
    const shown = category === 'recent' ? [MOTIFS.find((m) => m.id === 'none'), ...rec] : MOTIFS.filter((m) => m.id === 'none' || category === 'all' || m.cat === category);
    shown.forEach((m) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'thumb';
      b.classList.toggle('on', m.id === state.motif);
      const c = canvas(120, 150);
      const label = document.createElement('span');
      label.textContent = t(m.name);
      b.append(c, label);
      b.onclick = () => {
        state.motif = m.id;
        selected = -1;
        remember('motif', m.id);
        /* в формате «Только фото» фигуре негде лечь: кладём бумагу снизу */
        if (m.id !== 'none' && state.paperPos === 'photo') {
          state.paperPos = m.id === 'orbits' ? 'pieces' : 'bottom';
          syncInputs();
          if (m.id !== 'orbits') toast(t('Фигура ложится на бумагу, поэтому формат стал «Снизу». Его можно поменять во вкладке «Формат».'));
        }
        if (m.usesPieces && !state.pieces.length) state.pieces = DEMO_PIECES.map((p) => ({ ...p }));
        syncMotifs();
        update();
      };
      grid.append(b);
      thumbQueue.push([c, m]);
    });
    requestAnimationFrame(pumpThumbs);
    const motif = byId(state.motif);
    $('wordField').hidden = !motif.usesText;
    $('maskUpload').hidden = !motif.usesImage;
    $('maskHint').hidden = !motif.usesImage;
    $('handTools').hidden = !motif.usesPieces;
    $('orbitTools').hidden = motif.id !== 'orbits';
    if (motif.id === 'orbits') {
      const styles = $('orbitStyles');
      styles.replaceChildren();
      for (const [style, name] of ORBIT_STYLES) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'thumb';
        button.dataset.v = style;
        const preview = canvas(120, 126);
        const label = document.createElement('span');
        label.textContent = t(name);
        button.append(preview, label);
        drawThumb(preview, motif, { style, size: 0.9 });
        button.onclick = () => {
          state.orbit = { ...state.orbit, style };
          markSeg(styles, style);
          update();
        };
        styles.append(button);
      }
      markSeg(styles, state.orbit.style || 'arcs');
    }
    const none = motif.id === 'none';
    $('genTools').hidden = !!motif.usesPieces || none || motif.id === 'orbits';
    /* без фигуры настройки вырезов ни к чему */
    [$('ghost').closest('label'), document.querySelector('[data-seg="effect"]').closest('.group'), document.querySelector('[data-bind="scatter"]')?.closest('label')]
      .forEach((el) => { if (el) el.hidden = none; });
    const fonts = $('wordFonts');
    fonts.replaceChildren();
    fonts.hidden = !motif.usesText || WORD_FONTS.length < 2;
    WORD_FONTS.forEach((f) => {
      chip(fonts, f.name, f.id === state.wordFont, () => {
        state.wordFont = f.id;
        syncMotifs();
        update();
      }).style.fontFamily = f.css;
    });
    const only = WORD_FONTS.find((f) => f.id === state.wordFont)?.only;
    $('fontHint').hidden = !motif.usesText || !only;
    $('fontHint').textContent = t(only === 'latin' ? 'В этом шрифте только латиница.' : 'В этом шрифте только кириллица.');
    syncPieceTools();
    syncGrab();
    keepInView($('motifGrid'));
  }

  /* ---------- ручная расстановка ---------- */
  const handMode = () => tab === 'motif' && !!byId(state.motif).usesPieces;
  const orbitMode = () => tab === 'motif' && state.motif === 'orbits' && state.paperPos !== 'photo';
  const syncGrab = () => card.classList.toggle('grab', tab === 'photo' || tab === 'layers' || fxBoxMode() || scanMode() || handMode() || orbitMode() || (tab === 'collage' && !!collageTpl()));

  function syncPieceTools() {
    const p = state.pieces[selected];
    ['pieceSize', 'pieceRot', 'pieceCopy', 'pieceDelete'].forEach((id) => { $(id).disabled = !p; });
    $('pieceClear').disabled = !state.pieces.length;
    if (!p) return;
    $('pieceSize').value = p.size;
    $('pieceRot').value = Math.round((p.rot * 180) / Math.PI);
  }

  function selectPiece(i) {
    selected = i;
    syncPieceTools();
    invalidate();
  }

  function addPiece(piece) {
    state.pieces.push(piece);
    selectPiece(state.pieces.length - 1);
    update();
  }

  function buildPalette() {
    $('palette').replaceChildren();
    Object.entries(SYMBOLS).forEach(([id, symbol]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', `${t('Добавить')}: ${t(symbol.name)}`);
      b.title = t(symbol.name);
      b.append(window.Decor.symbol(id, 26));
      b.onclick = () => addPiece({ shape: id, x: 0.3 + Math.random() * 0.4, y: 0.3 + Math.random() * 0.4, size: 0.3, rot: 0 });
      $('palette').append(b);
    });
  }

  /* Переводит точку касания в доли окна: фигура одна, а видна сразу в двух половинах. */
  function pointInFrame(e) {
    const box = card.getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * card.width;
    const py = ((e.clientY - box.top) / box.height) * card.height;
    const L = layout(state, card.width, card.height);
    const r = [L.photo, L.pieces].filter(Boolean).find((a) => px >= a.x && px <= a.x + a.w && py >= a.y && py <= a.y + a.h);
    return r && { x: (px - r.x) / r.w, y: (py - r.y) / r.h, r };
  }

  function bindPieces() {
    const pointers = new Map();
    let grabbed = null;
    let pinch = 0;
    let orbitDrag = null;
    const moveOrbit = (x, y) => {
      state.orbit = { ...state.orbit, x: clamp(x, 0, 1), y: clamp(y, 0, 1) };
      update();
    };

    card.addEventListener('pointerdown', (e) => {
      if (orbitMode()) {
        if (orbitDrag || e.button !== 0) return;
        const at = pointInFrame(e);
        if (!at) return;
        commitHistory();
        orbitDrag = { id: e.pointerId, r: at.r };
        card.setPointerCapture(e.pointerId);
        moveOrbit(at.x, at.y);
        return;
      }
      if (!handMode()) return;
      pointers.set(e.pointerId, e);
      if (pointers.size > 1) return;
      const at = pointInFrame(e);
      if (!at) return selectPiece(-1);
      const m = Math.min(at.r.w, at.r.h);
      let hit = -1;
      let best = Infinity;
      state.pieces.forEach((p, i) => {
        const d = Math.hypot((p.x - at.x) * at.r.w, (p.y - at.y) * at.r.h);
        if (d < p.size * m * 0.62 && d < best) { best = d; hit = i; }
      });
      selectPiece(hit);
      if (hit < 0) return;
      card.setPointerCapture(e.pointerId);
      const p = state.pieces[hit];
      grabbed = { dx: p.x - at.x, dy: p.y - at.y, r: at.r };
    });

    card.addEventListener('pointermove', (e) => {
      if (orbitDrag?.id === e.pointerId && orbitMode()) {
        const { r } = orbitDrag;
        const box = card.getBoundingClientRect();
        const px = (e.clientX - box.left) * card.width / box.width;
        const py = (e.clientY - box.top) * card.height / box.height;
        moveOrbit((px - r.x) / r.w, (py - r.y) / r.h);
        return;
      }
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, e);
      const p = state.pieces[selected];
      if (!p) return;
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        if (pinch) p.size = clamp(p.size * (dist / pinch), 0.05, 1.2);
        pinch = dist;
        syncPieceTools();
        return update();
      }
      if (!grabbed) return;
      const box = card.getBoundingClientRect();
      const px = ((e.clientX - box.left) / box.width) * card.width;
      const py = ((e.clientY - box.top) / box.height) * card.height;
      p.x = clamp((px - grabbed.r.x) / grabbed.r.w + grabbed.dx, 0, 1);
      p.y = clamp((py - grabbed.r.y) / grabbed.r.h + grabbed.dy, 0, 1);
      update();
    });

    const release = (e) => {
      if (orbitDrag?.id === e.pointerId) {
        orbitDrag = null;
        commitHistory();
      }
      pointers.delete(e.pointerId);
      pinch = 0;
      if (!pointers.size) grabbed = null;
    };
    card.addEventListener('pointerup', release);
    card.addEventListener('pointercancel', release);
    card.addEventListener('lostpointercapture', release);
    card.addEventListener('wheel', (e) => {
      const p = handMode() && state.pieces[selected];
      if (!p) return;
      e.preventDefault();
      p.size = clamp(p.size * (e.deltaY < 0 ? 1.06 : 0.94), 0.05, 1.2);
      syncPieceTools();
      update();
    }, { passive: false });

    $('pieceSize').oninput = (e) => {
      state.pieces[selected].size = Number(e.target.value);
      update();
    };
    $('pieceRot').oninput = (e) => {
      state.pieces[selected].rot = (Number(e.target.value) * Math.PI) / 180;
      update();
    };
    $('pieceCopy').onclick = () => {
      const p = state.pieces[selected];
      addPiece({ ...p, x: clamp(p.x + 0.06, 0, 1), y: clamp(p.y + 0.06, 0, 1) });
    };
    $('pieceDelete').onclick = () => {
      state.pieces.splice(selected, 1);
      selectPiece(-1);
      update();
    };
    $('pieceClear').onclick = () => {
      state.pieces = [];
      selectPiece(-1);
      update();
    };
  }

  /* ---------- панель бумаги ---------- */
  let paperQueue = [];
  function pumpPapers() {
    const next = paperQueue.shift();
    if (!next) return;
    const [c, id] = next;
    const x = c.getContext('2d');
    if (id === 'own') drawCover(x, assets.bg, assets.bg.naturalWidth, assets.bg.naturalHeight, c.width, c.height);
    else x.drawImage(paintPaper(id, state.paperColor, c.width * 1.6, c.height * 1.6), 0, 0, c.width, c.height);
    requestAnimationFrame(pumpPapers);
  }

  function syncPaper() {
    const list = $('paperList');
    list.replaceChildren();
    paperQueue = [];
    PAPERS.filter((p) => p.id !== 'own' || assets.bg).forEach((p) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'thumb';
      b.classList.toggle('on', p.id === state.paper);
      const c = canvas(330, 220);
      const label = document.createElement('span');
      label.textContent = t(p.name);
      b.append(c, label);
      b.onclick = () => {
        state.paper = p.id;
        syncPaper();
        update();
      };
      list.append(b);
      paperQueue.push([c, p.id]);
    });
    requestAnimationFrame(pumpPapers);
    keepInView($('paperList'));
    const grid = $('templateGrid');
    grid.replaceChildren();
    Templates.BACKGROUNDS.forEach((item) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'thumb';
      const img = document.createElement('img');
      img.src = item.src;
      img.alt = '';
      const label = document.createElement('span');
      label.textContent = t(item.name);
      b.append(img, label);
      b.onclick = async () => setBackground(await (await fetch(item.src)).blob());
      grid.append(b);
    });
    /* своя картинка-фон: последняя плитка ряда, как «+» у стилей */
    const own = document.createElement('button');
    own.type = 'button';
    own.className = 'thumb add-tile';
    const plus = document.createElement('i');
    plus.textContent = '+';
    const ownLabel = document.createElement('span');
    ownLabel.textContent = t('Свой фон');
    own.append(plus, ownLabel);
    own.onclick = () => $('fileBg').click();
    grid.append(own);
    swatches($('paperSwatches'), PAPER_COLORS, state.paperColor, (c) => {
      state.paperColor = c;
      if (state.paper === 'own') state.paper = 'smooth';
      syncPaper();
      update();
    });
  }

  /* ---------- панель подписи ---------- */
  /* Шаблон коллажа, где подпись не печатается: говорим об этом прямо в «Подписи», а не молчим */
  function syncNoteOff() {
    const tpl = collageTpl();
    const off = !!tpl && Collages.captionless(tpl.id);
    $('noteOff').hidden = !off;
    if (!off) return;
    $('noteOffText').textContent = `${t('В шаблоне')} «${t(tpl.name)}» ${t('подпись не печатается.')} ${t(tpl.fields ? 'Текст этого шаблона задаётся в «Макете».' : 'Чтобы была подпись, выбери другой шаблон или обычную карточку.')}`;
    $('noteOffGo').textContent = t(tpl.fields ? 'Открыть текст шаблона' : 'Открыть «Макет»');
  }
  function syncMoonName() {
    const ph = state.note.moon ? Moon.phase(state.note.date) : null;
    $('noteMoonName').textContent = ph ? moonText(state.note.date) : '';
    $('noteMoonName').hidden = !ph;
  }
  function syncNote() {
    syncNoteOff();
    syncMoonName();
    const moods = $('moodChips');
    moods.replaceChildren();
    MOODS.forEach((m) => chip(moods, m, m === state.note.mood, () => {
      state.note.mood = state.note.mood === m ? '' : m;
      syncInputs();
      syncNote();
      update();
    }));
    const fonts = $('fontList');
    fonts.replaceChildren();
    FONTS.forEach((f) => {
      chip(fonts, f.own ? f.name : t(f.name), f.id === state.note.font, () => {
        state.note.font = f.id;
        syncSlotCount();
        syncNote();
        update();
      }).style.fontFamily = f.css;
    });
    chip(fonts, t('+ Свой шрифт'), false, () => pickFont('note'));
    swatches($('textSwatches'), TEXT_COLORS, state.note.color, (c) => {
      state.note.color = c;
      syncNote();
      update();
    }, t('Авто'));
  }

  /* ---------- панель формата ---------- */
  function syncRatios() {
    const list = $('ratioList');
    list.replaceChildren();
    Object.entries(RATIOS).filter(([id]) => !id.includes('×')).forEach(([id, [w, h]]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.classList.toggle('on', id === state.ratio);
      const box = document.createElement('i');
      box.style.aspectRatio = `${w} / ${h}`;
      b.append(box, id);
      b.onclick = () => {
        state.ratio = id;
        syncRatios();
        sizeCanvas();
        scheduleDraft();
      };
      list.append(b);
    });
    /* карусель: сколько слайдов и какой они формы */
    const n = carouselN();
    const shape = n > 1 ? state.ratio.split('×')[1] : state.ratio === '1:1' ? '1:1' : '4:5';
    const setCarousel = (count, form) => {
      state.ratio = count > 1 ? `${count}×${form}` : form;
      syncRatios();
      sizeCanvas();
      update();
      if (count > 1 && n < 2) toast(t('Карусель: пунктир показывает, где пройдёт разрез между слайдами. В файл он не попадает.'));
    };
    const box = $('carouselN');
    box.replaceChildren();
    chip(box, t('Нет'), n < 2, () => setCarousel(1, shape));
    for (let k = 2; k <= 10; k++) chip(box, String(k), n === k, () => setCarousel(k, shape));
    $('carouselShape').hidden = n < 2;
    markSeg($('carouselShape'), shape);
    $('carouselShape').onclick = (e) => {
      const b = e.target.closest('button');
      if (b && n > 1) setCarousel(n, b.dataset.v);
    };
  }
  const carouselN = () => {
    const m = /^(\d+)×/.exec(state.ratio || '');
    return m ? Number(m[1]) : 1;
  };

  /* ---------- безопасные зоны и разрезы карусели: только в превью, в файл не попадают ---------- */
  let zones = '';
  try { zones = localStorage.getItem('lunajour-zones') || ''; } catch { /* без памяти браузера зоны просто выключены */ }
  /* зоны экрана 1080 × 1920, которые закрывает интерфейс: [x, y, ширина, высота, подпись] */
  const SCREEN_ZONES = {
    stories: [[0, 0, 1080, 250, 'ник и время'], [0, 1580, 1080, 340, 'ответ и реакции']],
    reels: [[0, 0, 1080, 210, 'вкладки'], [0, 1440, 1080, 480, 'подпись и музыка'], [930, 880, 150, 560, 'кнопки']],
    tiktok: [[0, 0, 1080, 160, 'вкладки'], [0, 1450, 1080, 470, 'подпись и музыка'], [945, 760, 135, 690, 'кнопки']],
  };
  function zoneRects(w, h) {
    if (zones === 'grid') {
      /* сетка профиля показывает середину карточки в пропорции 3:4 */
      if (w / h > 3 / 4) {
        const vw = (h * 3) / 4;
        return [[0, 0, (w - vw) / 2, h, ''], [(w + vw) / 2, 0, (w - vw) / 2, h, '']];
      }
      const vh = (w * 4) / 3;
      return [[0, 0, w, (h - vh) / 2, ''], [0, (h + vh) / 2, w, (h - vh) / 2, '']];
    }
    const list = SCREEN_ZONES[zones];
    if (!list) return [];
    /* карточка вписана в экран телефона целиком, по центру */
    const k = Math.min(1080 / w, 1920 / h);
    const ox = (1080 - w * k) / 2;
    const oy = (1920 - h * k) / 2;
    return list.map(([x, y, zw, zh, label]) => [(x - ox) / k, (y - oy) / k, zw / k, zh / k, label]);
  }
  function drawGuides() {
    const n = carouselN();
    if (!zones && n < 2) return;
    const sw = card.width / n;
    const sh = card.height;
    const fs = Math.max(10, card.width / n / 34);
    ctx.save();
    for (let i = 0; i < n; i++) {
      const x0 = i * sw;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, 0, sw, sh);
      ctx.clip();
      zoneRects(sw, sh).forEach(([x, y, w, h, label]) => {
        ctx.fillStyle = 'rgba(255, 64, 110, .28)';
        ctx.fillRect(x0 + x, y, w, h);
        ctx.setLineDash([fs * 0.6, fs * 0.4]);
        ctx.lineWidth = Math.max(1, fs / 8);
        ctx.strokeStyle = 'rgba(255, 120, 150, .9)';
        ctx.strokeRect(x0 + x, y, w, h);
        if (!label || w < fs * 4) return;
        ctx.setLineDash([]);
        ctx.font = `600 ${fs}px "Golos Text", system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffffff';
        const cx = x0 + Math.min(Math.max(x + w / 2, fs * 4), sw - fs * 4);
        const cy = Math.min(Math.max(y + h / 2, fs), sh - fs);
        ctx.fillText(t(label), cx, cy);
      });
      ctx.restore();
      if (n > 1) {
        /* номер слайда и линия разреза */
        ctx.font = `600 ${fs}px "Golos Text", system-ui, sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        const tag = String(i + 1);
        const tw = ctx.measureText(tag).width + fs;
        ctx.fillStyle = 'rgba(0, 0, 0, .55)';
        ctx.fillRect(x0 + fs * 0.6, fs * 0.6, tw, fs * 1.5);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(tag, x0 + fs * 1.1, fs * 0.85);
        if (i) {
          ctx.setLineDash([fs * 0.7, fs * 0.5]);
          ctx.lineWidth = Math.max(1.5, fs / 7);
          ctx.strokeStyle = 'rgba(255, 255, 255, .9)';
          ctx.shadowColor = 'rgba(0, 0, 0, .6)';
          ctx.shadowBlur = 3;
          ctx.beginPath();
          ctx.moveTo(x0, 0);
          ctx.lineTo(x0, sh);
          ctx.stroke();
          ctx.shadowBlur = 0;
          ctx.setLineDash([]);
        }
      }
    }
    ctx.restore();
  }

  /* ---------- «Мой набор»: ник и фирменные цвета ---------- */
  function syncSign() {
    const has = !!String(brand.handle || '').trim();
    $('signField').hidden = !has;
    $('noteSign').checked = !!(state.sign ?? brand.auto);
  }
  function saveBrand() {
    assets.brand = brand;
    Store.set('brand', brand).catch(() => {});
    syncSign();
    invalidate();
  }
  function syncBrand() {
    $('brandHandle').value = brand.handle || '';
    const pos = $('brandPos');
    pos.replaceChildren();
    [['tl', '↖ Сверху слева'], ['tr', '↗ Сверху справа'], ['bl', '↙ Снизу слева'], ['br', '↘ Снизу справа'], ['bc', '↓ Снизу по центру']].forEach(([v, name]) => chip(pos, t(name), brand.pos === v, () => {
      brand = { ...brand, pos: v };
      saveBrand();
      syncBrand();
    }));
    fontSelect($('brandFont'), t('Как у приложения'), brand.font);
    swatches($('brandColor'), ['#ffffff', '#111111', '#f6efe3', '#ffd6e0', '#cfe8ff', '#ffe08a'], brand.color, (c) => {
      brand = { ...brand, color: c };
      saveBrand();
      syncBrand();
    });
    $('brandSize').value = brand.size;
    $('brandAlpha').value = brand.alpha;
    $('brandAuto').checked = !!brand.auto;
    /* фирменные цвета: нажатие убирает цвет, «+» добавляет свой */
    const row = $('brandColors');
    row.replaceChildren();
    (brand.colors || []).forEach((c) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'mine';
      b.style.background = c;
      b.title = t('Убрать этот цвет');
      b.setAttribute('aria-label', `${t('Убрать этот цвет')} ${c}`);
      b.onclick = () => {
        brand = { ...brand, colors: brand.colors.filter((x) => x !== c) };
        saveBrand();
        syncBrand();
        syncAll();
      };
      row.append(b);
    });
    if ((brand.colors || []).length < 8) {
      const add = document.createElement('label');
      add.title = t('Добавить фирменный цвет');
      const input = document.createElement('input');
      input.type = 'color';
      input.value = '#e8a0b4';
      input.setAttribute('aria-label', t('Добавить фирменный цвет'));
      input.onchange = () => {
        if ((brand.colors || []).includes(input.value)) return;
        brand = { ...brand, colors: [...(brand.colors || []), input.value] };
        saveBrand();
        syncBrand();
        syncAll();
      };
      add.append(input);
      row.append(add);
    }
  }
  function openBrand() {
    setMore(false);
    syncBrand();
    syncMyFonts();
    $('brandSheet').showModal();
  }
  function bindBrand() {
    $('brandBtn').onclick = openBrand;
    $('signSetup').onclick = openBrand;
    $('brandClose').onclick = () => $('brandSheet').close();
    $('brandHandle').addEventListener('input', () => {
      brand = { ...brand, handle: $('brandHandle').value };
      saveBrand();
    });
    $('brandFont').addEventListener('change', () => {
      brand = { ...brand, font: $('brandFont').value };
      saveBrand();
      syncBrand();
    });
    $('brandSize').addEventListener('input', () => { brand = { ...brand, size: Number($('brandSize').value) }; saveBrand(); });
    $('brandAlpha').addEventListener('input', () => { brand = { ...brand, alpha: Number($('brandAlpha').value) }; saveBrand(); });
    $('brandAuto').addEventListener('change', () => { brand = { ...brand, auto: $('brandAuto').checked }; saveBrand(); });
    $('noteSign').addEventListener('change', () => {
      state.sign = $('noteSign').checked;
      update();
    });
    markSeg($('zoneSeg'), zones);
    $('zoneSeg').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      zones = b.dataset.v;
      try { localStorage.setItem('lunajour-zones', zones); } catch { /* только на этот раз */ }
      markSeg($('zoneSeg'), zones);
      invalidate();
    });
    Store.get('brand').then((b) => {
      if (!b || typeof b !== 'object') return;
      brand = { ...brand, ...b };
      assets.brand = brand;
      syncSign();
      syncAll();
      invalidate();
    }).catch(() => {});
  }

  /* ---------- кадрирование ---------- */
  function syncSlotUI() {
    $('slotGroup').hidden = slots.length < 2 || !!collageTpl();
    if (collageTpl()) {
      const s = slots[activeSlot];
      $('cellClear').disabled = !hasPhoto(s);
    }
    markSeg($('slotSeg'), activeSlot);
    const s = slots[activeSlot];
    if (!s) return;
    $('slotZoom').value = s.zoom;
    $('slotTilt').value = s.tilt || 0;
    $('slotX').value = s.x;
    $('slotY').value = s.y;
  }

  /* Какой снимок под пальцем: в будке их два. */
  function slotAt(px, py) {
    if (collageTpl()) return Collages.cellAt(collageGeo(), px, py);
    return slots.findIndex((s, i) => {
      const { area, rect } = slotFrame(state, i, slots.length, card.width, card.height);
      const x = px - area.x - rect.x;
      const y = py - area.y - rect.y;
      return x >= 0 && y >= 0 && x <= rect.w && y <= rect.h;
    });
  }

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  /* Размер окна снимка номер i: ячейка коллажа или половина карточки. */
  function slotSize(i) {
    if (collageTpl()) {
      const c = Collages.cellOf(collageGeo(), i);
      return { w: c.w, h: c.h };
    }
    return slotFrame(state, i, slots.length, card.width, card.height).rect;
  }

  function setZoom(value) {
    const s = slots[activeSlot];
    if (!s) return;
    s.zoom = clamp(value, 1, 4);
    $('slotZoom').value = s.zoom;
    update();
  }

  function bindDrag() {
    const pointers = new Map();
    let pinch = 0;
    let stopDrag = null;
    card.addEventListener('pointermove', (e) => {
      if (!stopDrag || stopDrag.id !== e.pointerId) return;
      if (stopDrag.heading) {
        const box = card.getBoundingClientRect();
        const headingY = String(clamp(((e.clientY - box.top) / box.height + stopDrag.dy) * 100, 0, 90));
        state.tints = { ...state.tints, [state.collage]: { ...(state.tints[state.collage] || {}), headingY } };
        const slider = $('tintGroups').querySelector('input[type="range"]'); if (slider) slider.value = headingY;
        update(); return;
      }
      const box = card.getBoundingClientRect(), geo = collageGeo();
      const c = geo.stops[stopDrag.index], W = card.width, H = card.height;
      const x = clamp((e.clientX - box.left) / box.width + stopDrag.dx, c.w / (2 * W) + 0.04, 0.96 - c.w / (2 * W));
      const y = clamp((e.clientY - box.top) / box.height + stopDrag.dy, 0.25, 0.84);
      const list = [...(state.marks[state.collage] || [])];
      list[stopDrag.index] = { x, y };
      state.marks = { ...state.marks, [state.collage]: list };
      update();
    });
    const releaseStop = () => { if (stopDrag) { stopDrag = null; commitHistory(); } };
    card.addEventListener('pointerup', releaseStop);
    card.addEventListener('pointercancel', releaseStop);
    /* в коллаже фото можно утащить на другую ячейку: они поменяются местами */
    let swap = null;
    card.addEventListener('pointermove', (e) => {
      if (!swap || e.pointerId !== swap.id) return;
      if (!swap.moved && Math.hypot(e.clientX - swap.x, e.clientY - swap.y) < 12) return;
      if (!swap.moved) {
        swap.moved = true;
        try { card.setPointerCapture(e.pointerId); } catch { /* без захвата тоже работает */ }
      }
      const box = card.getBoundingClientRect();
      const j = slotAt(((e.clientX - box.left) / box.width) * card.width, ((e.clientY - box.top) / box.height) * card.height);
      const next = j >= 0 && j !== swap.from ? j : -1;
      if (next !== swapHover) { swapHover = next; invalidate(); }
    });
    const endSwap = () => {
      if (!swap) return;
      const s = swap;
      const j = swapHover;
      swap = null;
      swapHover = -1;
      if (s.moved && j >= 0) {
        bankBefore();
        [slots[s.from], slots[j]] = [slots[j], slots[s.from]];
        activeSlot = j;
        bankAfter();
        syncSlotUI();
        update();
        undoToast('Фото поменялись местами.');
      }
      invalidate();
    };
    card.addEventListener('pointerup', endSwap);
    card.addEventListener('pointercancel', endSwap);

    card.addEventListener('pointerdown', (e) => {
      /* панель закрыта: фото коллажа можно перетащить на другую ячейку прямо на карточке */
      if (!tab && phase === 'edit' && collageTpl() && !collageTpl().marks && !collageTpl().movableStops && slots.length > 1) {
        const box = card.getBoundingClientRect();
        const i = slotAt(((e.clientX - box.left) / box.width) * card.width, ((e.clientY - box.top) / box.height) * card.height);
        if (i >= 0 && hasPhoto(slots[i])) {
          activeSlot = i;
          swap = { from: i, x: e.clientX, y: e.clientY, moved: false, id: e.pointerId };
        }
        return;
      }
      if (tab === 'collage' && collageTpl() && collageTpl().marks) return;
      const picking = tab === 'collage' && !!collageTpl();
      if ((tab !== 'photo' && !picking) || !slots.length) return;
      if (picking && collageTpl().movableStops) {
        const box = card.getBoundingClientRect(), h = collageGeo().header;
        const px = (e.clientX - box.left) / box.width * card.width, py = (e.clientY - box.top) / box.height * card.height;
        if (px >= h.x && px <= h.x + h.w && py >= h.y && py <= h.y + h.h) {
          commitHistory(); stopDrag = { id: e.pointerId, heading: true, dy: h.y / card.height - (e.clientY - box.top) / box.height };
          try { card.setPointerCapture(e.pointerId); } catch {}
          return;
        }
      }
      if (slots.length > 1) {
        const box = card.getBoundingClientRect();
        const i = slotAt(((e.clientX - box.left) / box.width) * card.width, ((e.clientY - box.top) / box.height) * card.height);
        if (i >= 0 && i !== activeSlot) {
          activeSlot = i;
          /* в съёмке камера переезжает в выбранную ячейку, если в ней ещё нет своего снимка */
          if (picking && phase === 'shoot' && Camera.active && !hasPhoto(slots[i])) {
            slots.forEach((s) => { if (s.src && s.src.kind === 'live') s.src = null; });
            slots[i] = newSlot(liveSrc);
            slots[i].flip = Camera.mirrored;
          }
          invalidate();
        }
        syncSlotUI();
      }
      if (picking) {
        if (collageTpl().movableStops && activeSlot > 0) {
          const box = card.getBoundingClientRect(), c = collageGeo().stops[activeSlot - 1];
          stopDrag = { id: e.pointerId, index: activeSlot - 1, dx: c.cx / card.width - (e.clientX - box.left) / box.width, dy: c.cy / card.height - (e.clientY - box.top) / box.height };
          commitHistory();
          try { card.setPointerCapture(e.pointerId); } catch {}
          return;
        }
        if (phase === 'edit' && hasPhoto(slots[activeSlot])) swap = { from: activeSlot, x: e.clientX, y: e.clientY, moved: false, id: e.pointerId };
        return;
      }
      pointers.set(e.pointerId, e);
      card.setPointerCapture(e.pointerId);
    });

    card.addEventListener('pointermove', (e) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      pointers.set(e.pointerId, e);
      if (pointers.size === 2) {
        const [p, q] = [...pointers.values()];
        const dist = Math.hypot(p.clientX - q.clientX, p.clientY - q.clientY);
        if (pinch && slots[activeSlot]) setZoom(slots[activeSlot].zoom * (dist / pinch));
        pinch = dist;
        return;
      }
      const s = slots[activeSlot];
      if (!s.src) return;
      const k = card.width / card.getBoundingClientRect().width;
      const rect = slotSize(activeSlot);
      s.x = clamp(s.x + ((e.clientX - prev.clientX) * k) / rect.w, -1, 1);
      s.y = clamp(s.y + ((e.clientY - prev.clientY) * k) / rect.h, -1, 1);
      syncSlotUI();
      update();
    });

    const release = (e) => {
      pointers.delete(e.pointerId);
      pinch = 0;
    };
    card.addEventListener('pointerup', release);
    card.addEventListener('pointercancel', release);
    card.addEventListener('wheel', (e) => {
      if (tab !== 'photo' || !slots.length) return;
      e.preventDefault();
      setZoom(slots[activeSlot].zoom * (e.deltaY < 0 ? 1.06 : 0.94));
    }, { passive: false });
  }

  /* ---------- рамки вокруг людей ---------- */
  const marksMode = () => tab === 'collage' && !!collageTpl() && !!collageTpl().marks;
  /* рамки хранятся долями фото для каждого шаблона; пока своих нет, показываем пример шаблона */
  function marksOf() {
    const id = state.collage;
    if (!state.marks[id]) state.marks = { ...state.marks, [id]: (collageTpl().demoMarks || []).map((m) => ({ ...m })) };
    return state.marks[id];
  }
  function syncMarkTools() {
    $('markDelete').disabled = selectedMark < 0;
  }

  function bindMarks() {
    let drag = null;
    const toCard = (e) => {
      const box = card.getBoundingClientRect();
      return [((e.clientX - box.left) / box.width) * card.width, ((e.clientY - box.top) / box.height) * card.height];
    };
    card.addEventListener('pointerdown', (e) => {
      if (!marksMode()) return;
      const [px, py] = toCard(e);
      const geo = collageGeo();
      const cell = geo.cells[0];
      if (px < cell.x || py < cell.y || px > cell.x + cell.w || py > cell.y + cell.h) return;
      const list = marksOf();
      const grab = Math.max(14, card.width * 0.025);
      let hit = -1;
      let mode = 'move';
      for (let i = geo.marks.length - 1; i >= 0; i--) {
        const b = geo.marks[i];
        if (Math.abs(px - (b.x + b.w)) < grab && Math.abs(py - (b.y + b.h)) < grab) { hit = i; mode = 'size'; break; }
        if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) { hit = i; break; }
      }
      const fx = (px - cell.x) / cell.w;
      const fy = (py - cell.y) / cell.h;
      if (hit < 0) {
        const w = 0.12 * (cell.h / cell.w) * 0.8;
        list.push({ x: Math.min(1 - w, Math.max(0, fx - w / 2)), y: Math.min(0.8, Math.max(0, fy - 0.1)), w, h: 0.2 });
        hit = list.length - 1;
      }
      selectedMark = hit;
      const m = list[hit];
      drag = { id: e.pointerId, mode, fx, fy, start: { ...m }, cw: cell.w, ch: cell.h };
      try { card.setPointerCapture(e.pointerId); } catch {}
      syncMarkTools();
      update();
    });
    card.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id || !marksMode()) return;
      const [px, py] = toCard(e);
      const geo = collageGeo();
      const cell = geo.cells[0];
      const dx = (px - cell.x) / cell.w - drag.fx;
      const dy = (py - cell.y) / cell.h - drag.fy;
      const m = marksOf()[selectedMark];
      if (!m) return;
      if (drag.mode === 'size') {
        m.w = clamp(drag.start.w + dx, 0.02, 1 - m.x);
        m.h = clamp(drag.start.h + dy, 0.02, 1 - m.y);
      } else {
        m.x = clamp(drag.start.x + dx, 0, 1 - m.w);
        m.y = clamp(drag.start.y + dy, 0, 1 - m.h);
      }
      update();
    });
    const end = (e) => { if (drag && e.pointerId === drag.id) drag = null; };
    card.addEventListener('pointerup', end);
    card.addEventListener('pointercancel', end);

    $('markDelete').onclick = () => {
      if (selectedMark < 0) return;
      marksOf().splice(selectedMark, 1);
      selectedMark = -1;
      syncMarkTools();
      update();
    };
    $('markClear').onclick = () => {
      state.marks = { ...state.marks, [state.collage]: [] };
      selectedMark = -1;
      syncMarkTools();
      update();
    };
    $('markPhoto').onclick = () => {
      activeSlot = 0;
      $('filePhoto').click();
    };
    $('markFind').onclick = findPeople;
    $('collageShuffle').onclick = () => {
      /* календарь из дневника: фото стоят в свои дни; «Перемешать» отпускает их на случайные дни */
      if (state.collage === 'calendar' && state.calDays) {
        bankBefore();
        delete state.calDays;
        syncSlotCount();
        bankAfter();
        syncCollages();
        update();
        toast(t('Фото больше не привязаны к своим дням.'), { label: t('Отменить'), run: undo });
        return;
      }
      if (state.collage === 'moodboard') {
        const filled = slots.map((slot, i) => hasPhoto(slot) ? i : -1).filter((i) => i >= 0);
        if (!filled.length) {
          const options = state.tints.moodboard || {};
          const seed = Math.floor(Math.random() * 1e6) + 1;
          commitHistory();
          state.tints = { ...state.tints, moodboard: { ...options, previewSeed: seed } };
          update();
          commitHistory();
          return;
        }
        const order = filled.length > 1 ? filled : slots.map((_, i) => i);
        const shuffled = order.map((i) => slots[i]);
        for (let i = shuffled.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        if (order.every((slot, i) => slots[slot].src === shuffled[i].src)) shuffled.push(shuffled.shift());
        bankBefore();
        slots = slots.map((slot, i) => {
          const position = order.indexOf(i);
          return position < 0 ? slot : shuffled[position];
        });
        bankAfter();
        syncSlotUI();
        update();
        commitHistory();
        return;
      }
      state.seed = Math.floor(Math.random() * 1e6);
      update();
    };
  }

  /* Поиск людей прямо на телефоне: модель распознавания скачивается один раз при первом нажатии. */
  let detector = null;
  const loadScript = (src) => new Promise((resolve, reject) => {
    if ([...document.scripts].some((s) => s.src === src)) return resolve();
    const el = document.createElement('script');
    el.src = src;
    el.onload = resolve;
    el.onerror = () => reject(new Error(`script ${src}`));
    document.head.append(el);
  });
  async function loadDetector() {
    if (detector) return;
    await loadScript('https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js');
    await loadScript('https://cdn.jsdelivr.net/npm/@tensorflow-models/coco-ssd@2.2.3/dist/coco-ssd.min.js');
    detector = await window.cocoSsd.load({ base: 'lite_mobilenet_v2' });
  }
  async function findPeople() {
    const slot = slots[0];
    if (!slot || !slot.src || slot.src.kind === 'live') return toast(t('Сначала добавь фото.'));
    const btn = $('markFind');
    btn.disabled = true;
    btn.textContent = t('Ищу…');
    try {
      await loadDetector();
      const found = (await detector.detect(slot.src.el, 30, 0.35)).filter((p) => p.class === 'person');
      if (!found.length) return toast(t('Людей на фото не нашлось. Поставь рамки пальцем.'));
      /* из пикселей снимка в доли окна с фото: с учётом масштаба, сдвига и отражения */
      const cell = collageGeo().cells[0];
      const g = window.Render.coverGeom(slot, { x: 0, y: 0, w: cell.w, h: cell.h });
      const k = g.dw / slot.src.sw;
      const list = found.map(({ bbox: [bx, by, bw, bh] }) => {
        let x = (g.cx - g.dw / 2 + bx * k) / cell.w;
        const w = (bw * k) / cell.w;
        if (slot.flip) x = 1 - x - w;
        return { x, y: (g.cy - g.dh / 2 + by * k) / cell.h, w, h: (bh * k) / cell.h };
      }).filter((m) => m.x + m.w > 0 && m.x < 1 && m.y + m.h > 0 && m.y < 1);
      state.marks = { ...state.marks, [state.collage]: list };
      selectedMark = -1;
      update();
      toast(`${t('Нашлось людей')}: ${list.length}`);
    } catch (err) {
      console.warn('find people', err);
      toast(t('Не получилось найти людей. При первом запуске нужен интернет.'));
    } finally {
      btn.disabled = false;
      btn.textContent = t('Найти людей');
    }
  }

  /* ---------- эффекты поверх фото ---------- */
  const FX_COLORS = ['#ffffff', '#111111', '#f5c518', '#39ff6a', '#ff5a1f', '#e01b1b', '#6c9fe0', '#f472b6', '#a78bfa'];
  const FX_HINTS = {
    detect: 'Подпись у рамок. Пусто: Person или то, что нашлось.',
    objects: 'Слово перед номером рамки.',
    tags: 'Слова через запятую, по одному на рамку.',
    frameLetters: 'Своё слово спрячется среди случайных букв.',
    colLetters: 'Своё слово спрячется среди случайных букв.',
    pixels: 'Буквы этого слова встанут в квадраты.',
    morse: 'Текст станет точками и тире.',
    threads: 'Слова через пробел, у каждого своя нить.',
    graph: 'Подписи по оси внизу: буквы подряд или через запятую.',
    circle: 'Подписи по краям через запятую.',
    chart: 'Заголовок блока обозначений.',
    vwords: 'Каждое слово встанет своим столбиком.',
    rain: 'Слова через запятую: часть встанет вдоль капель, часть у кругов на воде.',
    split: 'Подпись на плашке.',
    glass: 'Для вида «С подписями»: строки через запятую, число в конце строки встанет ниже.',
    curve: 'Подписи точек через запятую.',
    formula: 'Например: x^2 [-3, 3], sin(x)/x, abs(x). Для кривой: x = cos(t); y = sin(t).',
    bsod: 'Свой текст ошибки. Пусто: про сердце, которое поставили на паузу.',
    ascii: 'Свои знаки вместо букв: например ? или 0123%{}. Пусто: как в эффекте.',
    wordTrail: 'Слова через запятую, они чередуются в шлейфе.',
    typewriter: 'Строки через запятую, машинка печатает их вперемешку.',
  };
  let selectedBox = -1;
  /* какой из двух слоёв эффектов сейчас правится */
  let fxSlot = 'fx';
  const fxDef = () => (state[fxSlot].id ? Effects.byId(state[fxSlot].id) : null);
  /* кистью кладутся глитчи и пиксельные эффекты */
  const fxMaskable = (def) => !!def && (def.cat === 'glitch' || !!def.mask);
  const fxBrush = () => fxMaskable(fxDef()) && state[fxSlot].mask === 'brush';
  const fxBoxMode = () => tab === 'fx' && fxCat !== 'scan' && (Effects.usesBoxes(state[fxSlot].id) || !!(fxDef() && fxDef().center) || fxBrush());

  function syncFx() {
    const grid = $('fxGrid');
    if (!grid.childElementCount) {
      [{ id: '', name: 'Без эффекта' }, ...Effects.EFFECTS.filter((e) => !e.moved)].forEach((e, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'thumb';
        b.dataset.fx = e.id;
        const c = canvas(120, 150);
        const label = document.createElement('span');
        b.append(c, label);
        b.onclick = () => {
          if (state[fxSlot].id !== e.id) state[fxSlot] = { ...state[fxSlot], id: e.id, text: '', color: '', style: '', boxes: [] };
          remember('fx', e.id);
          selectedBox = -1;
          syncFx();
          syncGrab();
          update();
        };
        grid.append(b);
      });
    }
    /* превью рисуются по одной за кадр, чтобы вкладка открывалась сразу; новое своё фото перерисовывает их */
    const fxKey = srcKey(thumbSrc());
    if (grid.dataset.src !== fxKey) {
      grid.dataset.src = fxKey;
      [...grid.querySelectorAll('[data-fx]')].forEach((b, i) => setTimeout(() => drawFxThumb(b.querySelector('canvas'), b.dataset.fx), 30 * i));
    }
    /* разделы, как у фигур: сканер открывает свои настройки вместо сетки эффектов */
    const cats = $('fxCats');
    cats.replaceChildren();
    const fxRec = recentOf('fx').filter((id) => Effects.byId(id));
    if (fxCat === 'recent' && !fxRec.length) fxCat = 'all';
    if (fxRec.length) chip(cats, t('Недавние'), fxCat === 'recent', () => { fxCat = 'recent'; document.querySelector('.panels').scrollTop = 0; unselect(); syncFx(); syncGrab(); syncCtx(); invalidate(); });
    Effects.CATS.forEach((c) => chip(cats, t(c.name), c.id === fxCat, () => {
      fxCat = c.id;
      document.querySelector('.panels').scrollTop = 0;
      if (fxCat !== 'scan') unselect();
      else showHint('scan');
      syncFx();
      syncGrab();
      syncCtx();
      invalidate();
    }));
    const scan = fxCat === 'scan';
    $('scanPane').hidden = !scan;
    $('fxPane').hidden = scan;
    $('scanSub').hidden = !(scanOpen() && state.scan.on);
    if (scan) { syncScan(); return; }
    grid.querySelectorAll('[data-fx]').forEach((b) => {
      const e = Effects.byId(b.dataset.fx);
      /* в «Недавних» порядок как выбирали, последний первым */
      const r = fxRec.indexOf(b.dataset.fx);
      b.hidden = fxCat === 'recent' ? !!e && r < 0 : !!e && fxCat !== 'all' && e.cat !== fxCat;
      b.style.order = fxCat === 'recent' && e ? String(r + 1) : '';
    });
    /* переключатель слоёв: у каждого свой эффект, второй ложится поверх первого */
    const slotsBar = $('fxSlots');
    slotsBar.replaceChildren();
    [['fx', 1], ['fx2', 2]].forEach(([key, n]) => {
      const e = Effects.byId(state[key].id);
      chip(slotsBar, `${t('Эффект')} ${n}${e ? ': ' + t(e.name) : ''}`, fxSlot === key, () => { fxSlot = key; selectedBox = -1; syncFx(); syncGrab(); invalidate(); });
    });
    grid.querySelectorAll('[data-fx]').forEach((b) => {
      b.classList.toggle('on', b.dataset.fx === (state[fxSlot].id || ''));
      const e = Effects.byId(b.dataset.fx);
      b.querySelector('span').textContent = t(e ? e.name : 'Без эффекта');
    });
    keepInView(grid);
    const def = fxDef();
    $('fxTools').hidden = !def;
    if (!def) return;
    const hint = FX_HINTS[def.id];
    $('fxTextField').hidden = !hint;
    $('fxTextHint').hidden = !hint;
    $('fxTextHint').textContent = hint ? t(hint) : '';
    const st = Effects.styleOf(def, state[fxSlot]);
    $('fxText').placeholder = (st && st.text) || def.text || '';
    $('fxText').value = state[fxSlot].text;
    $('fxAmount').value = state[fxSlot].amount;
    /* у точек и пиксельных эффектов нет текста, шрифт не нужен */
    $('fxFontGroup').hidden = def.id === 'points' || def.cat === 'pixel';
    $('fxStyleGroup').hidden = !def.styles;
    const fxStyles = $('fxStyles');
    fxStyles.replaceChildren();
    (def.styles || []).forEach((st, i) => {
      const on = state[fxSlot].style ? state[fxSlot].style === st.id : i === 0;
      chip(fxStyles, t(st.name), on, () => { state[fxSlot] = { ...state[fxSlot], style: st.id, color: '', text: st.text ? '' : state[fxSlot].text }; syncFx(); update(); });
    });
    fontSelect($('fxFont'), t('Как в эффекте'), state[fxSlot].font);
    swatches($('fxSwatches'), FX_COLORS, state[fxSlot].color, (v) => { state[fxSlot] = { ...state[fxSlot], color: v }; syncFx(); update(); }, t('Как в эффекте'));
    $('fxBoxTools').hidden = !def.boxes;
    $('fxCenterHint').hidden = !def.center || fxBrush();
    $('fxCenterHint').textContent = t(def.id === 'stretch' ? 'Нажми на фото, чтобы поставить линию, от которой тянется картинка.' : def.id === 'wordTrail' ? 'Нажми на фото, чтобы поставить, откуда тянется шлейф.' : 'Нажми на фото, чтобы поставить центр лучей.');
    const g = def.cat === 'glitch';
    $('fxGlitchTools').hidden = !fxMaskable(def);
    /* «Живой в видео» только у глитча, остальные эффекты в видео не ломаются */
    $('fxLiveTools').hidden = !g;
    if (fxMaskable(def)) {
      const f = state[fxSlot];
      const mask = $('fxMask');
      mask.replaceChildren();
      [['all', 'Везде'], ['scan', 'В рамках сканера'], ['brush', 'Кистью']].forEach(([v, name]) => chip(mask, t(name), (f.mask || 'all') === v, () => {
        state[fxSlot] = { ...state[fxSlot], mask: v };
        syncFx();
        syncGrab();
        update();
      }));
      $('fxMaskHint').textContent = t({
        all: g ? 'Глитч по всему фото.' : 'Эффект по всему фото.',
        scan: g ? (state.scan.on ? 'Глитч только внутри рамок сканера.' : 'Глитч только внутри рамок сканера. Включи сканер в разделе «Сканер».')
          : state.scan.on ? 'Эффект только внутри рамок сканера.' : 'Эффект только внутри рамок сканера. Включи сканер в разделе «Сканер».',
        brush: g ? 'Води пальцем по фото: глитч появится только там.' : 'Води пальцем по фото: эффект появится только там.',
      }[f.mask || 'all']);
      $('fxBrushTools').hidden = f.mask !== 'brush';
      const size = $('fxBrushSize');
      size.replaceChildren();
      [[0.5, 'Тонкая'], [1, 'Средняя'], [2, 'Толстая']].forEach(([v, name]) => chip(size, t(name), (f.brushSize || 1) === v, () => { state[fxSlot] = { ...state[fxSlot], brushSize: v }; syncFx(); update(); }));
      $('fxBrushClear').disabled = !(f.brush && f.brush.length);
      $('fxLive').checked = f.live !== false;
      $('fxPlay').hidden = !g || f.live === false;
    }
    $('fxBoxDelete').disabled = selectedBox < 0;
    $('fxBoxAuto').disabled = !state[fxSlot].boxes.length;
  }

  function bindFx() {
    let drag = null;
    /* в доли области фото, где лежит эффект */
    const toCard = (e) => {
      const box = card.getBoundingClientRect();
      const r = window.Render.fxRect(state, card.width, card.height);
      const px = ((e.clientX - box.left) / box.width) * card.width;
      const py = ((e.clientY - box.top) / box.height) * card.height;
      return [(px - r.x) / r.w, (py - r.y) / r.h, r.w / r.h];
    };
    card.addEventListener('pointerdown', (e) => {
      if (!fxBoxMode()) return;
      const [fx, fy, aspect] = toCard(e);
      if (fx < 0 || fy < 0 || fx > 1 || fy > 1) return;
      if (fxBrush()) {
        state[fxSlot] = { ...state[fxSlot], brush: [...(state[fxSlot].brush || []), [[fx, fy]]] };
        drag = { id: e.pointerId, brush: true };
        try { card.setPointerCapture(e.pointerId); } catch {}
        update();
        return;
      }
      if (fxDef().center) {
        state[fxSlot] = { ...state[fxSlot], center: { x: fx, y: fy } };
        drag = { id: e.pointerId, center: true };
        try { card.setPointerCapture(e.pointerId); } catch {}
        update();
        return;
      }
      /* первая правка превращает рамки «сами» в свои, чтобы их можно было двигать */
      if (!state[fxSlot].boxes.length) state[fxSlot].boxes = (Effects.lastBoxes[fxSlot] || []).map((b) => ({ ...b }));
      const list = state[fxSlot].boxes;
      const gx = 0.03;
      const gy = gx * aspect;
      let hit = -1;
      let mode = 'move';
      for (let i = list.length - 1; i >= 0; i--) {
        const b = list[i];
        if (Math.abs(fx - (b.x + b.w)) < gx && Math.abs(fy - (b.y + b.h)) < gy) { hit = i; mode = 'size'; break; }
        if (fx >= b.x && fx <= b.x + b.w && fy >= b.y && fy <= b.y + b.h) { hit = i; break; }
      }
      if (hit < 0) {
        const w = 0.16;
        const h = 0.16 * aspect * 1.2;
        list.push({ x: clamp(fx - w / 2, 0, 1 - w), y: clamp(fy - h / 2, 0, 1 - h), w, h });
        hit = list.length - 1;
      }
      selectedBox = hit;
      drag = { id: e.pointerId, mode, fx, fy, start: { ...list[hit] } };
      try { card.setPointerCapture(e.pointerId); } catch {}
      syncFx();
      update();
    });
    card.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id || !fxBoxMode()) return;
      const [fx, fy] = toCard(e);
      if (drag.brush) {
        const strokes = state[fxSlot].brush;
        const stroke = strokes[strokes.length - 1];
        const last = stroke[stroke.length - 1];
        if (Math.hypot(fx - last[0], fy - last[1]) > 0.006) stroke.push([clamp(fx, 0, 1), clamp(fy, 0, 1)]);
        update();
        return;
      }
      if (drag.center) {
        state[fxSlot] = { ...state[fxSlot], center: { x: clamp(fx, 0, 1), y: clamp(fy, 0, 1) } };
        update();
        return;
      }
      const m = state[fxSlot].boxes[selectedBox];
      if (!m) return;
      const dx = fx - drag.fx;
      const dy = fy - drag.fy;
      if (drag.mode === 'size') {
        m.w = clamp(drag.start.w + dx, 0.02, 1 - m.x);
        m.h = clamp(drag.start.h + dy, 0.02, 1 - m.y);
      } else {
        m.x = clamp(drag.start.x + dx, 0, 1 - m.w);
        m.y = clamp(drag.start.y + dy, 0, 1 - m.h);
      }
      update();
    });
    const end = (e) => { if (drag && e.pointerId === drag.id) drag = null; };
    card.addEventListener('pointerup', end);
    card.addEventListener('pointercancel', end);

    $('fxShuffle').onclick = () => {
      state[fxSlot] = { ...state[fxSlot], seed: Math.floor(Math.random() * 1e6) };
      update();
    };
    $('fxBoxDelete').onclick = () => {
      if (selectedBox < 0) return;
      state[fxSlot].boxes.splice(selectedBox, 1);
      selectedBox = -1;
      syncFx();
      update();
    };
    $('fxBoxAuto').onclick = () => {
      state[fxSlot] = { ...state[fxSlot], boxes: [] };
      selectedBox = -1;
      syncFx();
      update();
    };
    $('fxFind').onclick = () => findThings();
    $('fxBrushClear').onclick = () => { state[fxSlot] = { ...state[fxSlot], brush: [] }; syncFx(); update(); };
    $('fxLive').onchange = (e) => { state[fxSlot] = { ...state[fxSlot], live: e.target.checked }; syncFx(); update(); };
    $('fxPlay').onclick = () => { scanPlay = performance.now(); invalidate(); };
    $('fxFont').onchange = (e) => { state[fxSlot] = { ...state[fxSlot], font: e.target.value }; syncFx(); update(); };
  }

  /* Ищем людей и вещи на чистой карточке, без эффекта, сканера и стикеров сверху. */
  async function findThings(btnId = 'fxFind', put) {
    const btn = $(btnId);
    btn.disabled = true;
    btn.textContent = t('Ищу…');
    try {
      await loadDetector();
      const c = canvas(card.width, card.height);
      renderCard(c.getContext('2d'), { ...state, fx: { ...state.fx, id: '' }, fx2: { ...state.fx2, id: '' }, scan: { ...state.scan, on: false }, layers: [] }, slots, assets);
      const found = await detector.detect(c, 40, 0.3);
      const r = window.Render.fxRect(state, c.width, c.height);
      if (!found.length) return toast(t('Ничего не нашлось. Поставь рамки пальцем.'));
      const name = (k) => k.charAt(0).toUpperCase() + k.slice(1);
      const boxes = found.map(({ bbox: [x, y, w, h], class: k, score }) => ({ x: (x - r.x) / r.w, y: (y - r.y) / r.h, w: w / r.w, h: h / r.h, label: name(k), score }))
        .filter((b) => b.x < 1 && b.y < 1 && b.x + b.w > 0 && b.y + b.h > 0);
      if (put) put(boxes);
      else {
        state[fxSlot] = { ...state[fxSlot], boxes };
        selectedBox = -1;
        syncFx();
      }
      update();
      toast(`${t('Нашлось')}: ${found.length}`);
    } catch (err) {
      console.warn('find things', err);
      toast(t('Не получилось найти. При первом запуске нужен интернет.'));
    } finally {
      btn.disabled = false;
      btn.textContent = t('Найти людей и вещи');
    }
  }

  /* ---------- сканер: рамки, подписи, линза, лупа, связи, интерфейс камеры ---------- */
  let selectedScan = -1;
  let selectedIcon = -1;
  /* выбрано досье: у него своё меню на фото */
  let dossierPicked = false;
  /* проигрывание анимации сканера в превью: время старта или null */
  let scanPlay = null;
  /* свои наборы сканера, лежат на устройстве */
  let userPresets = [];
  /* раздел вкладки «Эффекты»: все, сканер, буквы, графики… */
  let fxCat = 'all';
  const scanOpen = () => tab === 'fx' && fxCat === 'scan';
  const scanMode = () => scanOpen() && !!state.scan.on;
  let scanSub = 'boxes';
  const setScan = (patch) => { state.scan = { ...state.scan, ...patch }; syncScan(); update(); };
  const presetLookup = (id) => userPresets.find((p) => p.id === id) || Scanner.presetById(id);
  const unselect = () => { selectedScan = -1; selectedIcon = -1; dossierPicked = false; ctxEdit = false; };

  /* Набор меняет только вид: свои рамки, сид и живое сканирование остаются. */
  function applyPreset(p) {
    unselect();
    const keep = { boxes: state.scan.boxes, seed: state.scan.seed, anim: state.scan.anim };
    /* свои значки остаются, а значки прошлого набора уходят вместе с ним */
    const was = presetLookup(state.scan.preset);
    if (JSON.stringify(state.scan.icons) !== JSON.stringify((was && was.set.icons) || [])) keep.icons = state.scan.icons;
    /* копия набора: правки досье и значков не должны менять сам набор */
    state.scan = { ...Scanner.defaults(), ...JSON.parse(JSON.stringify(p.set)), ...keep, on: true, preset: p.id };
    syncScan();
    syncGrab();
    update();
    showScanTools();
  }
  /* в развёрнутой панели наборы стоят сеткой: после выбора показываем настройки под ней */
  function showScanTools() {
    if (!document.querySelector('.app').classList.contains('dock-full')) return;
    requestAnimationFrame(() => $('scanTools').scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  /* Кубик: случайное сочетание деталей. Свои рамки, значки и тексты не трогаем. */
  function diceScan() {
    const pick = (list) => list[Math.floor(Math.random() * list.length)];
    const sc = state.scan;
    const hud = Scanner.HUD.map(([v]) => v).filter(() => Math.random() < 0.3);
    state.scan = {
      ...sc,
      on: true,
      preset: '',
      color: pick(FX_COLORS),
      shape: pick(Scanner.SHAPES)[0],
      label: pick(Scanner.LABELS.filter(([v]) => v !== 'none'))[0],
      text: pick(Scanner.PACKS)[2],
      lens: Math.random() < 0.5 ? 'none' : pick(Scanner.LENSES)[0],
      lensOut: Math.random() < 0.35,
      zoom: Math.floor(Math.random() * 3),
      zoomLook: pick(Scanner.LOOKS)[0],
      zoomLine: pick(Scanner.ZOOM_LINES)[0],
      links: pick(Scanner.LINKS)[0],
      hud,
      glow: Math.random() < 0.4,
      line: Math.round((0.6 + Math.random() * 1.4) * 20) / 20,
      seed: Math.floor(Math.random() * 1e6),
    };
    unselect();
    syncScan();
    syncGrab();
    update();
  }

  async function saveUserPreset() {
    const { boxes, seed, on, preset, ...set } = JSON.parse(JSON.stringify(state.scan));
    const n = userPresets.length + 1;
    const p = { id: `u${Date.now()}`, name: `${t('Мой набор')} ${n}`, set };
    userPresets = [p, ...userPresets];
    state.scan = { ...state.scan, preset: p.id };
    await Store.set('scanPresets', userPresets).catch(() => {});
    buildScanGrid();
    syncScan();
    toast(t('Набор сохранён. Он первый в ряду.'));
  }
  async function deleteUserPreset(id) {
    userPresets = userPresets.filter((p) => p.id !== id);
    if (state.scan.preset === id) state.scan = { ...state.scan, preset: '' };
    await Store.set('scanPresets', userPresets).catch(() => {});
    buildScanGrid();
    syncScan();
  }

  /* картинка-кнопка для действий в ряду наборов: плюс, кубик */
  function actionThumb(c, mark) {
    const x = c.getContext('2d');
    x.fillStyle = '#16181d';
    x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#9fb3d9';
    x.font = '600 54px "Golos Text", system-ui, sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(mark, c.width / 2, c.height / 2 + 2);
  }

  function buildScanGrid() {
    const grid = $('scanGrid');
    grid.replaceChildren();
    const items = [
      { id: '', name: 'Выключен' },
      { id: '@save', name: 'Сохранить свой', mark: '+' },
      { id: '@dice', name: 'Случайно', mark: '⚄' },
      ...userPresets.map((p) => ({ ...p, mine: true })),
      ...Scanner.PRESETS,
    ];
    items.forEach((p, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'thumb';
      b.dataset.scan = p.id;
      b.dataset.name = p.name;
      if (p.mine) b.dataset.mine = '1';
      const c = canvas(120, 150);
      b.append(c, document.createElement('span'));
      b.onclick = () => {
        if (p.id === '') { unselect(); setScan({ on: false, preset: '' }); syncGrab(); return; }
        if (p.id === '@save') return saveUserPreset();
        if (p.id === '@dice') return diceScan();
        applyPreset(p);
      };
      grid.append(b);
      if (p.mark) { actionThumb(c, p.mark); return; }
      /* превью рисуются по одной, чтобы вкладка открывалась сразу; на своём фото, как у эффектов */
      setTimeout(() => {
        const x = c.getContext('2d');
        const src = thumbSrc();
        x.clearRect(0, 0, c.width, c.height);
        drawCover(x, src.el, src.sw, src.sh, c.width, c.height);
        if (p.id) Scanner.draw(x, { scan: { ...Scanner.defaults(), ...p.set, on: true, seed: 4 }, note: state.note }, c.width, c.height);
      }, 30 * i);
    });
  }

  /* Один ползунок на несколько величин: выбираешь величину, ползунок один. Двойное нажатие сбрасывает. */
  const sliderPick = {};
  function oneSlider(el, items) {
    if (!items.length) { el.replaceChildren(); return; }
    const cur = items.find((it) => it.id === sliderPick[el.id]) || items[0];
    sliderPick[el.id] = cur.id;
    el.replaceChildren();
    const row = document.createElement('div');
    row.className = 'chips';
    items.forEach((it) => chip(row, t(it.label), it === cur, () => { sliderPick[el.id] = it.id; oneSlider(el, items); }));
    const line = document.createElement('div');
    line.className = 'line';
    const r = document.createElement('input');
    r.type = 'range';
    Object.assign(r, { min: cur.min, max: cur.max, step: cur.step });
    r.value = cur.get();
    r.setAttribute('aria-label', t(cur.label));
    const val = document.createElement('span');
    val.className = 'val';
    const show = () => { val.textContent = `${Math.round(Number(r.value) * 100)}%`; };
    show();
    r.oninput = () => { cur.set(Number(r.value)); show(); update(); };
    r.ondblclick = () => { cur.set(cur.def); r.value = cur.def; show(); update(); };
    line.append(r, val);
    el.append(row, line);
  }

  function syncScan() {
    const sc = state.scan;
    const grid = $('scanGrid');
    /* новое своё фото перерисовывает превью наборов */
    const scanKey = `${I18n.lang}:${srcKey(thumbSrc())}`;
    if (!grid.childElementCount || grid.dataset.key !== scanKey) { buildScanGrid(); grid.dataset.key = scanKey; }
    grid.querySelectorAll('[data-scan]').forEach((b) => {
      const id = b.dataset.scan;
      b.classList.toggle('on', sc.on ? !!id && id === sc.preset : id === '');
      b.querySelector('span').textContent = b.dataset.mine ? b.dataset.name : t(b.dataset.name);
    });
    $('scanMineTools').hidden = !(sc.on && userPresets.some((p) => p.id === sc.preset));
    $('scanTools').hidden = !sc.on;
    $('scanSub').hidden = !(scanOpen() && sc.on);
    if (!sc.on) { syncCtx(); return; }

    const choose = (id, items, key) => {
      const el = $(id);
      el.replaceChildren();
      items.forEach(([v, name]) => chip(el, t(name), sc[key] === v, () => setScan({ [key]: v })));
    };
    markSeg($('scanSub'), scanSub);
    document.querySelectorAll('[data-sub]').forEach((el) => { el.hidden = el.dataset.sub !== scanSub; });

    swatches($('scanSwatches'), FX_COLORS, sc.color, (v) => setScan({ color: v }));
    choose('scanShapes', Scanner.SHAPES, 'shape');
    choose('scanMotion', Scanner.MOTIONS, 'motion');
    $('scanMotionHint').textContent = t({
      still: 'Рамки стоят на месте.',
      track: 'Рамка запоминает, что у неё внутри, и едет за этим по кадрам. Поставь рамку на человека или вещь.',
      flash: 'Рамки вспыхивают и гаснут в местах с деталями. Свои рамки мигают на своих местах.',
      swarm: 'Много тонких рамок перестраиваются несколько раз в секунду.',
    }[sc.motion || 'still']);
    /* рамки либо ставятся сами (тогда работает «Сколько рамок»), либо свои */
    const ownCount = sc.boxes.length;
    const countWorks = sc.motion === 'swarm' || !ownCount;
    oneSlider($('scanSliders'), [
      ...(countWorks ? [{ id: 'amount', label: 'Сколько рамок', min: 0.2, max: 2.5, step: 0.05, def: 1, get: () => state.scan.amount, set: (v) => { state.scan.amount = v; } }] : []),
      { id: 'line', label: 'Толщина линий', min: 0.4, max: 3, step: 0.05, def: 1, get: () => state.scan.line, set: (v) => { state.scan.line = v; } },
    ]);
    $('scanOwn').hidden = countWorks;
    $('scanOwnText').textContent = `${t('Рамки расставлены вручную')}: ${ownCount}. ${t('Чтобы снова менять их число ползунком, верни автоматические.')}`;
    choose('scanLabels', Scanner.LABELS, 'label');
    choose('scanLenses', Scanner.LENSES, 'lens');
    choose('scanLooks', Scanner.LOOKS, 'zoomLook');
    choose('scanZoomLines', Scanner.ZOOM_LINES, 'zoomLine');
    choose('scanLinks', Scanner.LINKS, 'links');
    choose('scanZoom', [[0, 'Нет'], [1, '1'], [2, '2'], [3, '3']], 'zoom');
    $('scanZoomTools').hidden = !sc.zoom;

    const vars = $('scanVars');
    vars.replaceChildren();
    Scanner.VARS.forEach((v) => chip(vars, v, false, () => setScan({ text: `${sc.text}${v}` })));
    fontSelect($('scanFont'), t('Моноширинный'), sc.font);

    const packs = $('scanPacks');
    packs.replaceChildren();
    const mood = state.note.mood;
    chip(packs, `${t('Под настроение')}${mood ? ': ' + mood : ''}`, false, () => setScan({ text: Scanner.moodPack(mood) }));
    Scanner.PACKS.forEach(([, name, text]) => chip(packs, t(name), sc.text === text, () => setScan({ text })));

    const dz = sc.dossier;
    $('scanDossierTools').hidden = !dz.on;
    const dStyles = $('scanDossierStyles');
    dStyles.replaceChildren();
    [['plates', 'Плашки'], ['card', 'Карточка'], ['terminal', 'Терминал']].forEach(([v, name]) => chip(dStyles, t(name), dz.style === v, () => setScan({ dossier: { ...dz, style: v } })));
    $('scanDossierHome').disabled = dz.x == null;

    const icons = $('scanIcons');
    if (!icons.childElementCount || icons.dataset.color !== sc.color || icons.dataset.lang !== I18n.lang) {
      icons.replaceChildren();
      Scanner.ICONS.forEach(([k, name]) => {
        const b = chip(icons, '', false, () => {
          /* новый значок встаёт чуть в стороне от центра, чтобы не лечь на прошлый */
          const n = state.scan.icons.length;
          state.scan.icons = [...state.scan.icons, { k, x: 0.3 + ((n * 0.17) % 0.4), y: 0.3 + ((n * 0.13) % 0.4), s: 1 }];
          unselect();
          selectedIcon = state.scan.icons.length - 1;
          syncScan();
          update();
        });
        b.title = t(name);
        b.setAttribute('aria-label', t(name));
        const c = canvas(68, 68);
        Scanner.drawIcon(c.getContext('2d'), k, k === 'cursor' ? 20 : 34, k === 'cursor' ? 10 : 34, 46, sc.color);
        b.append(c);
      });
      icons.dataset.color = sc.color;
      icons.dataset.lang = I18n.lang;
    }
    markSeg($('scanLensWhere'), sc.lensOut ? 'out' : 'in');
    $('scanLensWhere').hidden = !sc.lens || sc.lens === 'none';

    const hud = $('scanHud');
    hud.replaceChildren();
    Scanner.HUD.forEach(([v, name]) => chip(hud, t(name), sc.hud.includes(v), () => {
      setScan({ hud: sc.hud.includes(v) ? sc.hud.filter((x) => x !== v) : [...sc.hud, v] });
    }));
    $('scanCamField').hidden = !sc.hud.includes('cam');
    $('scanStatusField').hidden = !sc.hud.includes('status');

    document.querySelectorAll('[data-bind^="scan."]').forEach((el) => {
      const v = getPath(el.dataset.bind);
      if (el.type === 'checkbox') el.checked = !!v;
      else if (document.activeElement !== el) el.value = v;
    });
    syncCtx();
  }

  /* ---------- меню у выбранного прямо на фото, как в Canva ---------- */
  let ctxEdit = false;
  let ctxKey = '';
  function ctxTarget() {
    if (!scanMode()) return null;
    const sc = state.scan;
    if (selectedIcon >= 0 && sc.icons[selectedIcon]) return { kind: 'icon', i: selectedIcon, box: (Scanner.lastIcons || [])[selectedIcon] };
    if (dossierPicked && sc.dossier.on) return { kind: 'dossier', box: Scanner.lastDossier };
    if (selectedScan >= 0 && sc.boxes[selectedScan] && !['flash', 'swarm'].includes(sc.motion)) {
      const moved = Scanner.lastMotion === 'track' && Scanner.lastBoxes.length === sc.boxes.length;
      return { kind: 'box', i: selectedScan, box: (moved ? Scanner.lastBoxes : sc.boxes)[selectedScan] };
    }
    return null;
  }

  function syncCtx() {
    const menu = $('ctxMenu');
    const tg = ctxTarget();
    const key = tg ? `${tg.kind}:${tg.i}:${ctxEdit}:${tg.kind === 'box' ? !!state.scan.boxes[tg.i].zoom : ''}:${I18n.lang}` : '';
    if (key === ctxKey) { placeCtx(); return; }
    ctxKey = key;
    menu.replaceChildren();
    menu.hidden = !tg;
    if (!tg) return;
    const add = (label, run, cls) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      if (cls) b.className = cls;
      b.onclick = (e) => { e.stopPropagation(); run(); };
      menu.append(b);
      return b;
    };
    const sc = state.scan;
    if (tg.kind === 'box' && ctxEdit) {
      /* свой текст у этой рамки вместо общего шаблона */
      const b = sc.boxes[tg.i];
      const input = document.createElement('input');
      input.type = 'text';
      input.maxLength = 80;
      input.value = b.text || '';
      input.placeholder = t('Свой текст этой рамки');
      input.oninput = () => { b.text = input.value; update(); };
      input.onkeydown = (e) => { if (e.key === 'Enter') { ctxEdit = false; syncCtx(); } };
      menu.append(input);
      add('✓', () => { ctxEdit = false; syncCtx(); });
      placeCtx();
      setTimeout(() => input.focus(), 0);
      return;
    }
    if (tg.kind === 'box') {
      const b = sc.boxes[tg.i];
      add(t('Текст'), () => { ctxEdit = true; syncCtx(); });
      add(b.zoom ? t('Без лупы') : t('Лупа'), () => {
        b.zoom = !b.zoom;
        if (!b.zoom) { delete b.zx; delete b.zy; }
        const flagged = sc.boxes.filter((x) => x.zoom).length;
        setScan({ zoom: flagged ? Math.min(3, Math.max(flagged, sc.zoom)) : sc.zoom });
      });
      add(t('Копия'), () => {
        const c = { ...b, x: clamp(b.x + 0.04, 0, 1 - b.w), y: clamp(b.y + 0.04, 0, 1 - b.h) };
        delete c.zx; delete c.zy;
        sc.boxes.push(c);
        selectedScan = sc.boxes.length - 1;
        syncScan();
        update();
      });
      add(t('Удалить'), () => { sc.boxes.splice(tg.i, 1); unselect(); syncScan(); update(); }, 'danger');
    } else if (tg.kind === 'icon') {
      const ic = sc.icons[tg.i];
      const size = (k) => { ic.s = clamp(Math.round(((ic.s || 1) * k) * 100) / 100, 0.3, 3.5); update(); };
      add('−', () => size(1 / 1.2)).setAttribute('aria-label', t('Меньше'));
      add('+', () => size(1.2)).setAttribute('aria-label', t('Больше'));
      add(t('Копия'), () => {
        sc.icons = [...sc.icons, { ...ic, x: clamp(ic.x + 0.05, 0, 1), y: clamp(ic.y + 0.05, 0, 1) }];
        selectedIcon = sc.icons.length - 1;
        syncScan();
        update();
      });
      add(t('Удалить'), () => { sc.icons = sc.icons.filter((_, i) => i !== tg.i); unselect(); syncScan(); update(); }, 'danger');
    } else {
      add(t('Изменить'), () => { scanSub = 'dossier'; syncScan(); });
      if (sc.dossier.x != null) add(t('На место'), () => setScan({ dossier: { ...sc.dossier, x: null, y: null } }));
      add(t('Скрыть'), () => { unselect(); setScan({ dossier: { ...sc.dossier, on: false } }); }, 'danger');
    }
    placeCtx();
  }

  /* меню встаёт над выбранным, а если места нет, то под ним */
  function placeCtx() {
    const menu = $('ctxMenu');
    if (menu.hidden) return;
    const tg = ctxTarget();
    if (!tg || !tg.box) { menu.style.visibility = 'hidden'; return; }
    menu.style.visibility = '';
    const stage = $('stage').getBoundingClientRect();
    const cb = card.getBoundingClientRect();
    const r = window.Render.fxRect(state, card.width, card.height);
    const k = cb.width / card.width;
    const x = cb.left - stage.left + (r.x + tg.box.x * r.w) * k;
    const y = cb.top - stage.top + (r.y + tg.box.y * r.h) * k;
    const w = tg.box.w * r.w * k;
    const h = tg.box.h * r.h * k;
    const mw = menu.offsetWidth;
    const mh = menu.offsetHeight;
    const left = clamp(x + w / 2 - mw / 2, 6, stage.width - mw - 6);
    const top = y - mh - 10 >= 4 ? y - mh - 10 : Math.min(stage.height - mh - 4, y + h + 10);
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
  }

  function bindScan() {
    let drag = null;
    /* в доли области фото, где лежит сканер */
    const toRect = (e) => {
      const box = card.getBoundingClientRect();
      const r = window.Render.fxRect(state, card.width, card.height);
      const px = ((e.clientX - box.left) / box.width) * card.width;
      const py = ((e.clientY - box.top) / box.height) * card.height;
      return [(px - r.x) / r.w, (py - r.y) / r.h, r.w / r.h];
    };
    /* первая правка превращает рамки «сами» в свои, чтобы их можно было двигать */
    const own = () => {
      if (!state.scan.boxes.length) state.scan.boxes = (Scanner.lastBoxes || []).map((b) => ({ ...b }));
      return state.scan.boxes;
    };
    const capture = (e) => { try { card.setPointerCapture(e.pointerId); } catch {} };
    card.addEventListener('pointerdown', (e) => {
      if (!scanMode()) return;
      const [fx, fy, aspect] = toRect(e);
      if (fx < 0 || fy < 0 || fx > 1 || fy > 1) return;
      ctxEdit = false;
      const inside = (s) => s && fx >= s.x && fx <= s.x + s.w && fy >= s.y && fy <= s.y + s.h;
      /* сверху вниз: значки, досье, увеличенные куски, рамки */
      const iconHit = (Scanner.lastIcons || []).map((b, i) => [b, i]).reverse().find(([b]) => inside(b));
      if (iconHit) {
        const ic = state.scan.icons[iconHit[1]];
        unselect();
        selectedIcon = iconHit[1];
        drag = { id: e.pointerId, icon: true, fx, fy, start: { x: ic.x, y: ic.y } };
        capture(e);
        syncCtx();
        invalidate();
        return;
      }
      if (state.scan.dossier.on && inside(Scanner.lastDossier)) {
        unselect();
        dossierPicked = true;
        drag = { id: e.pointerId, dossier: true, fx, fy, start: { ...Scanner.lastDossier } };
        capture(e);
        syncCtx();
        invalidate();
        return;
      }
      const motion = state.scan.motion || 'still';
      if (motion === 'flash' || motion === 'swarm') { unselect(); syncCtx(); invalidate(); return; }
      /* рамки уехали за объектом: правим их там, где они сейчас, и следим дальше оттуда */
      if (motion === 'track' && state.scan.boxes.length && Scanner.lastBoxes.length === state.scan.boxes.length) {
        state.scan.boxes = Scanner.lastBoxes.map((b) => ({ ...b }));
      }
      const inset = [...(Scanner.lastInsets || [])].reverse().find(inside);
      /* новая рамка ставится только на вкладке рамок, на других пустое место снимает выбор */
      const hitsBox = (Scanner.lastBoxes || []).some(inside);
      if (!inset && !hitsBox && scanSub !== 'boxes') { unselect(); syncCtx(); invalidate(); return; }
      const list = own();
      unselect();
      if (inset && list[inset.i]) {
        selectedScan = inset.i;
        drag = { id: e.pointerId, inset: true, fx, fy, start: { ...inset } };
      } else {
        const gx = 0.03;
        const gy = gx * aspect;
        let hit = -1;
        let mode = 'move';
        for (let i = list.length - 1; i >= 0; i--) {
          const b = list[i];
          if (Math.abs(fx - (b.x + b.w)) < gx && Math.abs(fy - (b.y + b.h)) < gy) { hit = i; mode = 'size'; break; }
          if (fx >= b.x && fx <= b.x + b.w && fy >= b.y && fy <= b.y + b.h) { hit = i; break; }
        }
        if (hit < 0) {
          const w = 0.16;
          const h = 0.16 * aspect * 1.2;
          list.push({ x: clamp(fx - w / 2, 0, 1 - w), y: clamp(fy - h / 2, 0, 1 - h), w, h });
          hit = list.length - 1;
        }
        selectedScan = hit;
        drag = { id: e.pointerId, mode, fx, fy, start: { ...list[hit] } };
      }
      capture(e);
      syncScan();
      update();
    });
    card.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id || !scanMode()) return;
      const [fx, fy] = toRect(e);
      if (drag.icon) {
        const ic = state.scan.icons[selectedIcon];
        if (!ic) return;
        ic.x = clamp(drag.start.x + fx - drag.fx, 0, 1);
        ic.y = clamp(drag.start.y + fy - drag.fy, 0, 1);
        update();
        return;
      }
      if (drag.dossier) {
        const dz = drag.start;
        state.scan.dossier = { ...state.scan.dossier, x: clamp(dz.x + fx - drag.fx, 0, 1 - dz.w), y: clamp(dz.y + fy - drag.fy, 0, 1 - dz.h) };
        update();
        return;
      }
      const m = state.scan.boxes[selectedScan];
      if (!m) return;
      const dx = fx - drag.fx;
      const dy = fy - drag.fy;
      if (drag.inset) {
        m.zx = clamp(drag.start.x + dx, 0, 1 - drag.start.w);
        m.zy = clamp(drag.start.y + dy, 0, 1 - drag.start.h);
      } else if (drag.mode === 'size') {
        m.w = clamp(drag.start.w + dx, 0.02, 1 - m.x);
        m.h = clamp(drag.start.h + dy, 0.02, 1 - m.y);
      } else {
        m.x = clamp(drag.start.x + dx, 0, 1 - m.w);
        m.y = clamp(drag.start.y + dy, 0, 1 - m.h);
      }
      update();
    });
    const end = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      if (drag.dossier) syncScan();
      drag = null;
    };
    card.addEventListener('pointerup', end);
    card.addEventListener('pointercancel', end);

    $('scanShuffle').onclick = () => {
      /* новые случайные числа, а у лупы ещё и новое место */
      state.scan.boxes.forEach((b) => { delete b.zx; delete b.zy; });
      setScan({ seed: Math.floor(Math.random() * 1e6) });
    };
    $('scanBoxAuto').onclick = () => { unselect(); setScan({ boxes: [] }); };
    $('scanFind').onclick = () => findThings('scanFind', (boxes) => { unselect(); setScan({ boxes }); });
    $('scanFont').onchange = (e) => setScan({ font: e.target.value });
    $('scanDossierHome').onclick = () => setScan({ dossier: { ...state.scan.dossier, x: null, y: null } });
    /* удаление набора в два нажатия, как у влогов: первое спрашивает */
    $('scanMineDelete').onclick = (e) => {
      const btn = e.currentTarget;
      if (!btn.dataset.armed) {
        btn.dataset.armed = '1';
        btn.textContent = t('Точно удалить?');
        btn.classList.add('danger');
        setTimeout(() => { delete btn.dataset.armed; btn.textContent = t('Удалить мой набор'); btn.classList.remove('danger'); }, 3000);
        return;
      }
      delete btn.dataset.armed;
      btn.textContent = t('Удалить мой набор');
      btn.classList.remove('danger');
      deleteUserPreset(state.scan.preset);
    };
    $('scanSub').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      scanSub = b.dataset.v;
      document.querySelector('.panels').scrollTop = $('scanTools').offsetTop - 8;
      syncScan();
    });
    $('scanLensWhere').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b) setScan({ lensOut: b.dataset.v === 'out' });
    });
  }

  /* ---------- стикеры и текст поверх карточки ---------- */
  const EMOJIS = ['🌸', '🌷', '🌹', '🌼', '🌻', '💐', '🍀', '🌿', '🍒', '🍓', '🍰', '🧁', '🍩', '☕', '🎀', '💌', '💖', '💗', '💕', '💘', '🤍', '🦋', '🐚', '⭐', '🌟', '✨', '🌙', '☁️', '🌈', '🔮', '💿', '📷', '📼', '🎧', '🔒', '🗝️', '🕯️', '🪞', '🧸', '🐱', '🐰', '🫧', '💎', '👑', '🍓', '🎞️', '📌', '✂️'].filter((e, i, a) => a.indexOf(e) === i);
  const LAYER_COLORS = ['#111111', '#ffffff', '#f472b6', '#d64545', '#e8913a', '#ffe27a', '#86c96b', '#6c9fe0', '#1f3a8a', '#a78bfa'];
  /* ячейка коллажа, над которой сейчас тащат фото */
  let swapHover = -1;
  let selectedLayer = -1;
  /* линии середины, пока стикер к ней прилип */
  let snapGuides = { x: false, y: false };
  /* выбор нескольких стикеров сразу: номера слоёв */
  let multiMode = false;
  let multi = new Set();
  let stickerCount = 0;
  let stickerSet = 'emoji';
  const layersMode = () => tab === 'layers';
  const layerAt = (i) => state.layers[i];

  /* подвкладки настроек слоя: какая открыта, помним между стикерами */
  let layerSub = 'look';
  /* нажат «+» в полосе слоёв: показываем каталог, даже если слой выбран */
  let addingSticker = false;
  const SUBS = { look: 'Вид', text: 'Текст', color: 'Цвет', fx: 'Эффект', edge: 'Обводка и тень', bg: 'Фон картинки' };
  function syncLayerSub(l) {
    const isText = l.type === 'text';
    const list = isText ? ['text', 'look', 'edge'] : l.type === 'ink' ? ['look', 'color', 'edge'] : ['look', 'fx', 'edge', ...(l.vec ? ['color'] : []), ...(l.img ? ['bg'] : [])];
    const cur = list.includes(layerSub) ? layerSub : list[0];
    const row = $('layerSub');
    row.replaceChildren();
    list.forEach((k) => chip(row, t(k === 'edge' && isText ? 'Тень' : SUBS[k]), k === cur, () => { layerSub = k; syncLayerTools(); }));
    document.querySelectorAll('#layerTools [data-sub]').forEach((el) => { el.hidden = el.dataset.sub !== cur; });
  }

  /* Цвет новой надписи по тому, что под ней на карточке: на тёмном белая, на светлом чёрная */
  function inkAt(fx, fy) {
    try {
      const w = Math.max(1, Math.round(card.width * 0.3));
      const h = Math.max(1, Math.round(card.height * 0.08));
      const d = ctx.getImageData(Math.round(card.width * fx - w / 2), Math.round(card.height * fy - h / 2), w, h).data;
      let sum = 0;
      let n = 0;
      for (let i = 0; i < d.length; i += 16) { sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; n++; }
      return sum / Math.max(1, n) / 255 > 0.5 ? '#111111' : '#ffffff';
    } catch {
      return luminance(state.paperColor) > 0.45 ? '#111111' : '#ffffff';
    }
  }
  function addLayer(layer) {
    addingSticker = false;
    /* новый текст сразу открывает свои настройки текста */
    if (layer.type === 'text') layerSub = 'text';
    state.layers = [...state.layers, { x: 0.5, y: 0.45, rot: 0, ...layer }];
    selectedLayer = state.layers.length - 1;
    multiMode = false;
    multi = new Set();
    syncLayerTools();
    update();
  }

  /* своя картинка становится стикером: держим её в памяти, а в черновике сохраняем файл */
  async function addStickerFiles(files) {
    for (const file of [...files]) {
      try {
        const { el } = await imageSrc(file);
        const id = `s${Date.now()}_${stickerCount++}`;
        assets.stickers[id] = el;
        assets.stickerBlobs[id] = file;
        addLayer({ type: 'sticker', img: id, size: 0.4 });
      } catch {
        toast(t('Эта картинка не открывается.'));
      }
    }
    syncStickers();
  }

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

  let stickerPackLoad = 0;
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

  function showStickerPack(grid, set, name) {
    const load = stickerPackLoad;
    const status = $('stickerPackStatus');
    status.hidden = false;
    status.textContent = t('Загружаю стикеры…');
    fillStickerPack(grid, set, name, async (id, makeBlob) => {
      const target = state;
      if (!assets.stickers[id]) {
        const blob = await makeBlob();
        const { el } = await imageSrc(blob);
        assets.stickers[id] = el;
        assets.stickerBlobs[id] = blob;
      }
      if (state === target) addLayer({ type: 'sticker', img: id, size: 0.4 });
    }).then((failed) => {
      if (stickerPackLoad !== load) return;
      status.hidden = !failed;
      if (failed) status.textContent = t('Часть стикеров не загрузилась. Открой вкладку ещё раз.');
    });
  }
  /* наборы стикеров для влога: те же листы и вырезка, что в карточке */
  /* недавние стикеры общие с влогом: эмодзи (e:) и значки с дудлами (v:) */
  window.StickerLib = {
    PACK_TABS, fill: fillStickerPack, vecDef,
    recent: () => recentOf('sticker').filter((k) => k.startsWith('e:') || !!vecDef(k.slice(2))),
    remember: (key) => remember('sticker', key),
  };
  /* пустая карточка редактора: влог кладёт в неё клип, когда у клипа есть фигура */
  window.CardDefaults = defaults;
  window.PaperColors = PAPER_COLORS;
  window.CollageThumb = collageThumb;
  window.TintColors = TINT_COLORS;

  function syncStickers() {
    stickerPackLoad++;
    const grid = $('stickerGrid');
    grid.replaceChildren();
    $('stickerPackStatus').hidden = true;
    /* в наборе только исходные картинки; копии без фона (id на «c») живут только на карточке */
    Object.entries(assets.stickers).filter(([id]) => stickerSet === 'mine' && !id.startsWith('c') && !id.startsWith('pack:')).forEach(([id, el]) => {
      const b = document.createElement('button');
      b.type = 'button';
      const img = document.createElement('img');
      img.src = el.src;
      img.alt = '';
      b.append(img);
      b.onclick = () => addLayer({ type: 'sticker', img: id, size: 0.4 });
      grid.append(b);
    });
    /* вкладки набора: эмодзи или готовые рисованные значки */
    const tabs = $('stickerTabs');
    tabs.replaceChildren();
    const stRec = recentOf('sticker').filter((k) => k.startsWith('e:') || !!vecDef(k.slice(2)));
    if (stickerSet === 'recent' && !stRec.length) stickerSet = 'emoji';
    [...(stRec.length ? [['recent', 'Недавние']] : []), ['emoji', 'Эмодзи'], ['doodles', 'Дудлы'], ['ready', 'Готовые'], ['cards', 'Карточки'], ...PACK_TABS, ['mine', 'Мои картинки']].forEach(([id, name]) => chip(tabs, t(name), stickerSet === id, () => { stickerSet = id; syncStickers(); }));
    if (stickerSet === 'mine') return;
    const pack = PACK_TABS.find(([id]) => id === stickerSet);
    if (pack) return showStickerPack(grid, ...pack);
    if (stickerSet === 'cards') {
      Render.CARDS.forEach(def => {
        const layer = { type: 'text', card: def.kind, text: def.text, color: def.color, bg: def.bg, font: 'golos', size: 0.045 };
        const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', t(def.name)); b.title = t(def.name);
        b.append(Render.layerThumb(layer, assets, 100));
        b.onclick = () => addLayer({ ...layer }); grid.append(b);
      });
      return;
    }
    const vecButton = (v) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', t(v.name));
      b.title = t(v.name);
      const c = canvas(80, 80);
      Render.drawVector(c.getContext('2d'), v.id, 40, 40, 64, v.color);
      b.append(c);
      b.onclick = () => { const first = !recentOf('sticker').length; remember('sticker', `v:${v.id}`); if (first) syncStickers(); addLayer({ type: 'sticker', vec: v.id, color: v.color, size: v.size || 0.4 }); };
      grid.append(b);
    };
    const emojiButton = (e) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = e;
      b.setAttribute('aria-label', `${t('Добавить')} ${e}`);
      b.onclick = () => { const first = !recentOf('sticker').length; remember('sticker', `e:${e}`); if (first) syncStickers(); addLayer({ type: 'sticker', emoji: e, size: 0.22, rot: (Math.random() - 0.5) * 0.4 }); };
      grid.append(b);
    };
    if (stickerSet === 'recent') {
      stRec.forEach((k) => (k.startsWith('e:') ? emojiButton(k.slice(2)) : vecButton(vecDef(k.slice(2)))));
      return;
    }
    if (stickerSet === 'doodles') {
      Render.DOODLES.forEach(([id]) => vecButton(vecDef(id)));
      return;
    }
    if (stickerSet === 'ready') {
      Render.VECTORS.forEach(vecButton);
      return;
    }
    EMOJIS.forEach(emojiButton);
  }

  /* ---------- рисунок кистью ---------- */
  /* Каждый штрих — отдельный слой «ink» (js/render.js): его потом двигают и меняют, как стикер.
     Настройки кисти — не часть карточки, а инструмент: помним их в браузере между сеансами. */
  const DRAW_COLORS = ['#ffffff', '#111111', '#cfe6a8', '#86c96b', '#f4c6cf', '#f472b6', '#d64545', '#ffe27a', '#e8913a', '#6c9fe0', '#a78bfa'];
  const BRUSHES = [['line', 'Линия'], ['callout', 'Выноска'], ['text', 'Текстом'], ['symbols', 'Значками'], ['scatter', 'Россыпь'], ['haze', 'Дымка'], ['doodle', 'Дудлы'], ['erase', 'Ластик']];
  /* что повторять вдоль линии: рисованные значки (v:) и эмодзи */
  const DRAW_SYMS = [['v:dHeart', '♡'], ['v:dSparkle', '✦'], ['v:dStar', '☆'], ['v:dFlower', '✿'], ['dot', '•'], ['v:dSmile', '☺'], ['🌸', '🌸'], ['🍓', '🍓'], ['✨', '✨'], ['💗', '💗'], ['🎀', '🎀'], ['⭐', '⭐']];
  const DRAW_FONTS = ['caveat', 'golos', 'yeseva', 'mono'];
  let draw = { brush: 'line', color: '#ffffff', size: 3, gap: 3, dash: '', arrow: false, text: 'love you ♡', label: 'мой образ ♡', labelStyle: '', font: 'caveat', syms: ['v:dHeart', 'v:dSparkle'], doodle: 'dFlower' };
  try { draw = { ...draw, ...(JSON.parse(localStorage.getItem('lunajour-draw')) || {}) }; } catch { /* настройки по умолчанию */ }
  const saveDraw = () => { try { localStorage.setItem('lunajour-draw', JSON.stringify(draw)); } catch { /* только на этот раз */ } };
  /* как и стикеры, рисовать можно, как только открыта вкладка */
  const drawMode = () => tab === 'draw';
  /* толщина в долях короткой стороны карточки: у линии это ширина, у текста и значков их высота */
  const drawWidth = (brush) => draw.size * (brush === 'line' || brush === 'callout' ? 0.003 : brush === 'doodle' ? 0.035 : brush === 'scatter' ? 0.012 : brush === 'text' ? 0.015 : brush === 'haze' ? 0.02 : 0.012);

  function syncDraw() {
    const brushRow = $('drawBrush');
    brushRow.replaceChildren();
    BRUSHES.forEach(([id, name]) => chip(brushRow, t(name), draw.brush === id, () => { draw.brush = id; saveDraw(); syncDraw(); }));
    const b = draw.brush;
    $('drawColorBox').hidden = b === 'erase';
    swatches($('drawColor'), DRAW_COLORS, draw.color, (c) => { draw.color = c; saveDraw(); syncDraw(); });
    $('drawSizeField').hidden = b === 'erase';
    $('drawSizeLabel').textContent = t(b === 'line' ? 'Толщина' : 'Размер');
    $('drawSize').value = draw.size;
    $('outlineGap').value = draw.gap ?? 3;
    $('drawLineBox').hidden = b !== 'line';
    const dash = $('drawDash');
    dash.replaceChildren();
    [['', 'Сплошная'], ['dash', 'Пунктир'], ['dots', 'Точки']].forEach(([v, name]) => chip(dash, t(name), (draw.dash || '') === v, () => { draw.dash = v; saveDraw(); syncDraw(); }));
    const arrow = $('drawArrow');
    arrow.replaceChildren();
    [[false, 'Без стрелки'], [true, 'Со стрелкой']].forEach(([v, name]) => chip(arrow, t(name), !!draw.arrow === v, () => { draw.arrow = v; saveDraw(); syncDraw(); }));
    $('drawCallBox').hidden = b !== 'callout';
    if ($('drawLabel').value !== draw.label) $('drawLabel').value = draw.label;
    const ls = $('drawLabelStyle');
    ls.replaceChildren();
    [['', 'Без фона'], ['haze', 'На дымке'], ['outline', 'С контуром']].forEach(([v, name]) => chip(ls, t(name), (draw.labelStyle || '') === v, () => { draw.labelStyle = v; saveDraw(); syncDraw(); }));
    $('drawTextBox').hidden = b !== 'text';
    $('drawFontBox').hidden = b !== 'text' && b !== 'callout';
    if ($('drawText').value !== draw.text) $('drawText').value = draw.text;
    const fonts = $('drawFont');
    fonts.replaceChildren();
    DRAW_FONTS.forEach((id) => {
      const f = Render.FONTS.find((x) => x.id === id);
      if (f) chip(fonts, t(f.name), draw.font === id, () => { draw.font = id; saveDraw(); syncDraw(); });
    });
    $('drawSymBox').hidden = b !== 'symbols';
    const syms = $('drawSyms');
    syms.replaceChildren();
    DRAW_SYMS.forEach(([v, label]) => chip(syms, label, draw.syms.includes(v), () => {
      /* можно выбрать несколько: они пойдут по очереди; хотя бы один остаётся */
      const next = draw.syms.includes(v) ? draw.syms.filter((x) => x !== v) : [...draw.syms, v];
      draw.syms = next.length ? next : [v];
      saveDraw();
      syncDraw();
    }));
    $('drawDoodleBox').hidden = b !== 'doodle';
    const grid = $('drawDoodles');
    if (b === 'doodle') {
      grid.replaceChildren();
      Render.DOODLES.forEach(([id, name]) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.title = t(name);
        btn.setAttribute('aria-label', t(name));
        btn.classList.toggle('on', draw.doodle === id);
        const c = canvas(64, 64);
        Render.drawVector(c.getContext('2d'), id, 32, 32, 52, '#ffffff');
        btn.append(c);
        btn.onclick = () => { draw.doodle = id; saveDraw(); syncDraw(); };
        grid.append(btn);
      });
    }
  }

  function bindDraw() {
    $('drawSize').addEventListener('input', (e) => { draw.size = Number(e.target.value); saveDraw(); });
    $('drawText').addEventListener('input', (e) => { draw.text = e.target.value; saveDraw(); });
    $('drawLabel').addEventListener('input', (e) => { draw.label = e.target.value; saveDraw(); });
    $('drawClear').onclick = () => {
      /* весь рисунок: штрихи, дудлы и выноски, созданные кистью; стикеры из «Стикеры → Дудлы» не трогаем */
      const drawn = (l) => l.type === 'ink' || l.drawLabel || (l.vec && l.brush);
      if (!state.layers.some(drawn)) return;
      state.layers = state.layers.filter((l) => !drawn(l));
      selectedLayer = -1;
      update();
      toast(t('Рисунок стёрт.'), { label: t('Отменить'), run: undo });
    };

    let cur = null;
    const at = (e) => {
      const r = card.getBoundingClientRect();
      return [((e.clientX - r.left) / r.width) * card.width, ((e.clientY - r.top) / r.height) * card.height];
    };
    /* Дудлы и надписи стираются при касании рамки с учётом поворота. Старые подписи сохранены как обычный текст. */
    const doodleIds = new Set(Render.DOODLES.map(([id]) => id));
    const erasableLayerHit = (l, px, py, r) => {
      if (!doodleIds.has(l.vec) && (l.type !== 'text' || l.card)) return false;
      const b = Render.layerBox(ctx, l, assets, card.width, card.height);
      const dx = px - l.x * card.width;
      const dy = py - l.y * card.height;
      const a = -(l.rot || 0);
      const lx = dx * Math.cos(a) - dy * Math.sin(a);
      const ly = dx * Math.sin(a) + dy * Math.cos(a);
      return Math.abs(lx) <= b.w / 2 + r && Math.abs(ly) <= b.h / 2 + r;
    };
    /* Ластик стирает целые штрихи, дудлы и надписи, которых коснулся. */
    const eraseAt = (px, py) => {
      const r = Math.min(card.width, card.height) * 0.03;
      const keep = state.layers.filter((l) => !(l.type === 'ink' ? Render.inkHit(l, px, py, card.width, card.height, r) : erasableLayerHit(l, px, py, r * 0.3)));
      if (keep.length === state.layers.length) return false;
      state.layers = keep;
      selectedLayer = -1;
      invalidate();
      return true;
    };
    /* обработчики в фазе захвата: в «Рисунке» палец по карточке только рисует, остальные жесты молчат */
    card.addEventListener('pointerdown', (e) => {
      if (!drawMode() || e.button > 0) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      if (cur) return; /* второй палец во время штриха не мешает */
      /* каждый штрих — отдельный шаг отмены, даже если рисовать быстро подряд */
      commitHistory();
      try { card.setPointerCapture(e.pointerId); } catch { /* без захвата тоже рисует */ }
      const [px, py] = at(e);
      const W = card.width;
      const H = card.height;
      if (draw.brush === 'erase') {
        cur = { id: e.pointerId, erase: true, changed: eraseAt(px, py), last: [px, py] };
        return;
      }
      if (draw.brush === 'doodle') {
        /* дудл ставится туда, куда нажали, чуть наклонённым, как от руки */
        /* brush: дудл поставлен кистью — его стирает «Стереть весь рисунок», а дудлы-стикеры остаются */
        state.layers = [...state.layers, { type: 'sticker', vec: draw.doodle, brush: true, color: draw.color, size: drawWidth('doodle'), x: px / W, y: py / H, rot: (Math.random() - 0.5) * 0.35 }];
        remember('sticker', `v:${draw.doodle}`);
        update();
        commitHistory();
        return;
      }
      const l = newInk(draw.brush, px / W, py / H);
      state.layers = [...state.layers, l];
      cur = { id: e.pointerId, l, callout: draw.brush === 'callout' };
      invalidate();
    }, true);
    /* надпись подписи: рукописная, у начала линии, по другую сторону от стрелки */
    const addLabel = (sx, sy, dx, dy) => {
      const W = card.width;
      const H = card.height;
      const white = (draw.color || '').toLowerCase() === '#ffffff';
      const style = draw.labelStyle || '';
      const t0 = {
        type: 'text', drawLabel: true, text: draw.label || '♡', font: draw.font || 'caveat', size: 0.025 + draw.size * 0.008, rot: 0,
        /* на белой дымке белый текст пропал бы: тогда пишем зелёным, как на примерах */
        color: style === 'haze' && white ? '#5b8a3a' : draw.color,
        style, bg: style === 'outline' ? (white ? '#111111' : '#ffffff') : '#ffffff', shadow: style ? 'none' : undefined,
        x: sx / W, y: sy / H,
      };
      const b = Render.layerBox(ctx, t0, assets, W, H);
      const len = Math.hypot(dx, dy) || 1;
      const gap = b.w / 2 + b.size * 0.35;
      /* надпись целиком остаётся на карточке, даже если линию начали у самого края */
      const hx = Math.min(0.5, (b.w / 2 + b.size * 0.15) / W);
      const hy = Math.min(0.5, (b.h / 2 + b.size * 0.1) / H);
      t0.x = clamp((sx - (dx / len) * gap) / W, hx, 1 - hx);
      t0.y = clamp((sy - (dy / len) * (b.h / 2 + b.size * 0.2)) / H, hy, 1 - hy);
      if (!t0.shadow) delete t0.shadow;
      state.layers = [...state.layers, t0];
    };
    card.addEventListener('pointermove', (e) => {
      if (!cur || e.pointerId !== cur.id) return;
      e.stopImmediatePropagation();
      const [px, py] = at(e);
      if (cur.erase) {
        /* быстрый жест даёт редкие точки: проверяем и путь между ними, чтобы ластик не перепрыгивал линии */
        const [lx, ly] = cur.last || [px, py];
        const step = Math.min(card.width, card.height) * 0.015;
        const n = Math.max(1, Math.ceil(Math.hypot(px - lx, py - ly) / step));
        for (let k = 1; k <= n; k++) if (eraseAt(lx + ((px - lx) * k) / n, ly + ((py - ly) * k) / n)) cur.changed = true;
        cur.last = [px, py];
        return;
      }
      const m = Math.min(card.width, card.height);
      const { l } = cur;
      const p = [(px - l.x * card.width) / m, (py - l.y * card.height) / m];
      const last = l.pts[l.pts.length - 1];
      if (Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.004) { l.pts.push(p); invalidate(); }
    }, true);
    const end = (e) => {
      if (!cur || e.pointerId !== cur.id) return;
      e.stopImmediatePropagation();
      const was = cur;
      cur = null;
      if (was.erase) { if (was.changed) { update(); commitHistory(); } return; }
      /* штрих готов: центр слоя — середина рисунка, точки от неё; размер — его ширина или высота */
      const { l } = was;
      const m = Math.min(card.width, card.height);
      if (was.callout) {
        /* начало линии и куда она пошла: подпись встаёт перед началом */
        const sx = l.x * card.width + l.pts[0][0] * m;
        const sy = l.y * card.height + l.pts[0][1] * m;
        const q = l.pts[Math.min(l.pts.length - 1, 6)];
        const moved = Math.hypot(q[0] - l.pts[0][0], q[1] - l.pts[0][1]) * m;
        if (l.pts.length < 3 || moved < m * 0.02) {
          /* просто нажали: только надпись, без стрелки */
          state.layers = state.layers.filter((x) => x !== l);
          addLabel(sx, sy, 0, 0);
          update();
          commitHistory();
          return;
        }
        addLabel(sx, sy, (q[0] - l.pts[0][0]) * m, (q[1] - l.pts[0][1]) * m);
      }
      finishInk(l);
      update();
      commitHistory();
    };
    card.addEventListener('pointerup', end, true);
    card.addEventListener('pointercancel', end, true);

    $('outlineGap').addEventListener('input', (e) => { draw.gap = Number(e.target.value); saveDraw(); });
    $('outlineBtn').onclick = outlinePerson;
  }

  /* новый штрих выбранной кистью с началом в (x, y) — доли карточки; точки потом добавляются от этого места */
  function newInk(brushName, x, y) {
    /* подпись — это линия со стрелкой, а текст встанет у её начала, когда палец отпустят */
    const brush = brushName === 'callout' ? 'line' : brushName;
    const l = { type: 'ink', brush, x, y, rot: 0, base: 1, size: 1, pts: [[0, 0]], color: draw.color, w: drawWidth(brushName), seed: Math.floor(Math.random() * 1e6) };
    if (brushName === 'line' && draw.dash) l.dash = draw.dash;
    if ((brushName === 'line' && draw.arrow) || brushName === 'callout') l.arrow = true;
    if (brushName === 'text') { l.text = draw.text; l.font = draw.font; }
    if (brushName === 'symbols') l.symbols = [...draw.syms];
    return l;
  }
  /* штрих готов: центр слоя — середина рисунка, точки от неё; размер — его ширина или высота */
  function finishInk(l) {
    const m = Math.min(card.width, card.height);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    l.pts.forEach(([x, y]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const ext = Math.max(0.01, x1 - x0, y1 - y0);
    l.pts = l.pts.map(([x, y]) => [+(x - cx).toFixed(4), +(y - cy).toFixed(4)]);
    l.x += (cx * m) / card.width;
    l.y += (cy * m) / card.height;
    /* base — размер при рисовании: слой растягивают, меняя size, и рисунок масштабируется как size / base */
    l.base = ext;
    l.size = ext;
    return l;
  }

  /* ---------- автообводка человека (js/outline.js) ---------- */
  /* Карточка рисуется в маленькую картинку без стикеров и эффектов, модель находит на ней человека,
     контур с отступом становится обычным штрихом выбранной кисти: его двигают, перекрашивают и стирают. */
  let outlineLoaded = false;
  async function outlinePerson() {
    if (!window.Outline) return;
    const btn = $('outlineBtn');
    btn.disabled = true;
    toast(t(outlineLoaded ? 'Ищу человека…' : 'Загружаю распознавание: один раз, около 15 МБ…'));
    try {
      const k = 420 / Math.max(card.width, card.height);
      const c = canvas(card.width * k, card.height * k);
      const plain = { ...state, layers: [], fx: { ...state.fx, id: '' }, fx2: { ...state.fx2, id: '' }, scan: { ...state.scan, on: false } };
      renderCard(c.getContext('2d'), plain, slots, assets);
      const gap = (draw.gap ?? 3) * Math.min(c.width, c.height) * 0.008;
      const res = await window.Outline.find(c, gap);
      outlineLoaded = true;
      if (!res) {
        toast(t('Человека на фото не нашла. Лучше всего выходит, когда человек виден целиком или по пояс.'));
        return;
      }
      /* кисть та, что выбрана; у подписи, дудлов и ластика обводка обычной линией */
      const brush = ['line', 'text', 'symbols', 'scatter', 'haze'].includes(draw.brush) ? draw.brush : 'line';
      const m = Math.min(card.width, card.height);
      const sx = card.width / res.w;
      const sy = card.height / res.h;
      const [ax, ay] = res.pts[0];
      const l = newInk(brush, (ax * sx) / card.width, (ay * sy) / card.height);
      delete l.arrow;
      l.pts = res.pts.map(([x, y]) => [((x - ax) * sx) / m, ((y - ay) * sy) / m]);
      commitHistory();
      state.layers = [...state.layers, finishInk(l)];
      update();
      commitHistory();
      toast(t('Обвела. Линию можно сдвинуть во вкладке «Стикеры и надписи» или стереть ластиком.'));
    } catch (err) {
      console.warn('outline', err);
      toast(t('Не удалось запустить автообводку. Проверь подключение и попробуй ещё раз. Если сайт открыт внутри приложения, открой его в Chrome.'));
    } finally {
      btn.disabled = false;
    }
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

  let cutTimer = 0;
  /* делает копию картинки без фона и ставит её на выбранный стикер; исходник остаётся в l.src */
  function applyCut(tol, mode, edge) {
    const l = layerAt(selectedLayer);
    if (!l || !l.img) return;
    const srcId = l.cut ? l.cut.src : l.img;
    const orig = assets.stickers[srcId];
    if (!orig) return;
    const out = cutBackground(orig, tol, mode, edge);
    if (!out) return toast(t('Не получилось найти фон у этой картинки.'));
    const index = selectedLayer;
    out.toBlob(async (blob) => {
      const { el } = await imageSrc(blob);
      const id = `c${Date.now()}_${stickerCount++}`;
      assets.stickers[id] = el;
      assets.stickerBlobs[id] = blob;
      /* прежние копии не удаляем: к ним может вернуть «Назад»; в черновик попадают только нужные */
      state.layers = state.layers.map((x, i) => (i === index ? { ...x, img: id, cut: { src: srcId, tol, mode, edge } } : x));
      syncLayerTools();
      update();
    }, 'image/png');
  }
  function bindCut() {
    $('bgCut').onclick = () => applyCut(40, 'edge', 1);
    $('bgRestore').onclick = () => {
      const l = layerAt(selectedLayer);
      if (!l || !l.cut) return;
      editLayer({ img: l.cut.src, cut: null });
    };
    $('bgTol').oninput = (e) => {
      const l = layerAt(selectedLayer);
      if (!l || !l.cut) return;
      clearTimeout(cutTimer);
      const tol = Number(e.target.value);
      cutTimer = setTimeout(() => applyCut(tol, l.cut.mode, l.cut.edge ?? 1), 120);
    };
    $('bgEdge').oninput = (e) => {
      const l = layerAt(selectedLayer);
      if (!l || !l.cut) return;
      clearTimeout(cutTimer);
      const edge = Number(e.target.value);
      cutTimer = setTimeout(() => applyCut(l.cut.tol, l.cut.mode, edge), 120);
    };
    $('bgMode').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      const l = layerAt(selectedLayer);
      if (b && l && l.cut) applyCut(l.cut.tol, b.dataset.v, l.cut.edge ?? 1);
    });
  }

  function syncMulti() {
    multi = new Set([...multi].filter((i) => i < state.layers.length));
    $('multiToggle').textContent = t(multiMode ? 'Готово' : 'Несколько');
    $('multiToggle').classList.toggle('primary', multiMode);
    $('multiTools').hidden = !multiMode;
    $('multiCount').textContent = `${t('Выбрано')}: ${multi.size}`;
    ['multiCopy', 'multiDelete', 'multiNone', 'multiSize', 'multiUp', 'multiDown'].forEach((id) => { $(id).disabled = !multi.size; });
    $('multiAlign').querySelectorAll('button').forEach((b) => { b.disabled = multi.size < (b.dataset.a.startsWith('spread') ? 3 : 2); });
    $('multiToggle').hidden = state.layers.length < 2 && !multiMode;
  }

  function syncLayerTools() {
    syncMulti();
    syncLayerList();
    const l = !multiMode && layerAt(selectedLayer);
    /* выбран слой: его настройки; ничего не выбрано или нажат «+»: каталог стикеров */
    $('layerTools').hidden = !l || addingSticker;
    $('stickerCatalog').hidden = multiMode || (!!l && !addingSticker);
    if (!l) return;
    const isText = l.type === 'text';
    $('textTools').hidden = !isText;
    $('layerFlip').hidden = isText;
    $('layerLock').textContent = t(l.locked ? 'Открепить' : 'Закрепить');
    $('layerLock').classList.toggle('primary', !!l.locked);
    /* эффект наклейки включается у каждого стикера отдельно; у рисунка кистью его нет */
    const isInk = l.type === 'ink';
    $('dieTools').hidden = isText || isInk;
    if (!isText && !isInk) {
      markSeg($('dieSeg'), l.die ? 'on' : 'off');
      $('dieWidthField').hidden = !l.die;
      $('dieWidth').value = l.dieW ?? 0.05;
      $('dieColorField').hidden = !l.die;
      if (l.die) swatches($('dieColor'), ['#ffffff', '#111111', '#f4c6cf', '#f472b6', '#ffe27a', '#86c96b', '#6c9fe0', '#a78bfa', '#d64545'], l.dieColor || '#ffffff', (c) => editLayer({ dieColor: c }));
    }
    /* эффект стикера: только на сам стикер, не на фото */
    $('lookTools').hidden = isText || isInk;
    if (!isText && !isInk) {
      const fxRow = $('layerFx');
      fxRow.replaceChildren();
      const cur = (l.fx && l.fx.id) || '';
      [{ id: '', name: 'Без эффекта' }, ...Render.STICKER_FX].forEach((f) => chip(fxRow, t(f.name), f.id === cur, () => {
        editLayer({ fx: f.id ? { id: f.id, amount: (l.fx && l.fx.amount) ?? 1, seed: (l.fx && l.fx.seed) ?? 1 } : null });
      }));
      $('layerFxMore').hidden = !cur;
      $('layerFxAmount').value = (l.fx && l.fx.amount) ?? 1;
    }
    markSeg($('layerShadow'), l.shadow || 'auto');
    $('layerOpacity').value = l.opacity ?? 1;
    /* убрать фон можно только у своей картинки */
    const own = l.type === 'sticker' && !!l.img;
    $('cutTools').hidden = !own;
    if (own) {
      const cut = !!l.cut;
      $('bgCutOptions').hidden = !cut;
      $('bgRestore').disabled = !cut;
      $('bgCut').textContent = t(cut ? 'Фон убран' : 'Убрать фон');
      $('bgCut').disabled = cut;
      $('bgTol').value = l.cut ? l.cut.tol : 40;
      $('bgEdge').value = l.cut ? l.cut.edge ?? 1 : 1;
      markSeg($('bgMode'), l.cut ? l.cut.mode : 'edge');
    }
    /* у готовых значков меняется цвет */
    $('vecTools').hidden = !l.vec && !isInk;
    if (isInk) swatches($('vecColor'), DRAW_COLORS, l.color, (c) => editLayer({ color: c }));
    else if (l.vec) swatches($('vecColor'), ['#ff1a1a', '#ffffff', '#111111', '#39ff6a', '#f5c518', '#ff5a1f', '#6c9fe0', '#f472b6', '#a78bfa'], l.color, (c) => editLayer({ color: c }));
    $('layerSize').value = l.size;
    $('layerRot').value = Math.round(((l.rot || 0) * 180) / Math.PI);
    syncLayerSub(l);
    $('layerUp').disabled = selectedLayer >= state.layers.length - 1;
    $('layerDown').disabled = selectedLayer <= 0;
    if (!isText) return;
    if (document.activeElement !== $('layerText')) $('layerText').value = l.text;
    $('layerStyle').parentElement.hidden = !!l.card;
    $('playerCardTools').hidden = l.card !== 'player';
    if (l.card === 'player') {
      $('playerElapsed').value = l.elapsed || '1:03'; $('playerDuration').value = l.duration || '2:22';
      $('playerProgress').value = (l.progress ?? 0.45) * 100;
    }
    markSeg($('layerStyle'), l.style || 'none');
    const fonts = $('layerFonts');
    fonts.replaceChildren();
    FONTS.forEach((f) => {
      chip(fonts, f.own ? f.name : t(f.name), f.id === l.font, () => editLayer({ font: f.id })).style.fontFamily = f.css;
    });
    chip(fonts, t('+ Свой шрифт'), false, () => pickFont('layer'));
    swatches($('layerColor'), LAYER_COLORS, l.color, (c) => editLayer({ color: c }));
    swatches($('layerBg'), LAYER_COLORS, l.bg || '#ffffff', (c) => editLayer({ bg: c }));
  }

  /* правка выбранного слоя: новый объект, чтобы отмена видела разницу */
  function editLayer(patch, quiet) {
    const l = layerAt(selectedLayer);
    if (!l) return;
    state.layers = state.layers.map((x, i) => (i === selectedLayer ? { ...x, ...patch } : x));
    if (!quiet) syncLayerTools();
    update();
  }

  function bindLayers() {
    const pointers = new Map();
    let drag = null;
    let pinch = null;
    const toCard = (e) => {
      const box = card.getBoundingClientRect();
      return [((e.clientX - box.left) / box.width) * card.width, ((e.clientY - box.top) / box.height) * card.height];
    };
    /* какой слой под пальцем: сверху вниз, с учётом поворота */
    /* only: искать только такие слои, например текст под стикером */
    const hitLayer = (px, py, only) => {
      for (let i = state.layers.length - 1; i >= 0; i--) {
        const l = state.layers[i];
        if (only && !only(l)) continue;
        /* закреплённый слой пальцем не берётся: его выбирают в полосе слоёв */
        if (l.locked) continue;
        const b = window.Render.layerBox(ctx, l, assets, card.width, card.height);
        const dx = px - l.x * card.width;
        const dy = py - l.y * card.height;
        const r = -(l.rot || 0);
        const lx = dx * Math.cos(r) - dy * Math.sin(r);
        const ly = dx * Math.sin(r) + dy * Math.cos(r);
        const slack = Math.min(card.width, card.height) * 0.02;
        if (Math.abs(lx) <= b.w / 2 + slack && Math.abs(ly) <= b.h / 2 + slack) return i;
      }
      return -1;
    };
    card.addEventListener('pointerdown', (e) => {
      if (!layersMode()) return;
      e.preventDefault();
      pointers.set(e.pointerId, e);
      try { card.setPointerCapture(e.pointerId); } catch {}
      if (pointers.size === 2 && layerAt(selectedLayer) && !layerAt(selectedLayer).locked) {
        const [a, b] = [...pointers.values()];
        const l = layerAt(selectedLayer);
        commitHistory();
        pinch = { dist: Math.max(5, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)), ang: Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX), size: l.size, rot: l.rot || 0 };
        drag = null;
        return;
      }
      const [px, py] = toCard(e);
      const selected = !multiMode && layerAt(selectedLayer);
      if (selected && !selected.locked) {
        const handles = stickerHandles(selected);
        const kind = ['rotate', 'resize'].find(k => Math.hypot(px - handles[k].x, py - handles[k].y) <= 22 * handles.unit);
        if (kind) {
          commitHistory();
          const dx = px - selected.x * card.width, dy = py - selected.y * card.height;
          drag = { handle: kind, dist: Math.max(1, Math.hypot(dx, dy)), angle: Math.atan2(dy, dx), size: selected.size, rot: selected.rot || 0 };
          return;
        }
      }
      const hit = hitLayer(px, py);
      /* Shift на компьютере тоже включает выбор нескольких */
      if (e.shiftKey && !multiMode && hit >= 0) {
        multiMode = true;
        multi = new Set(selectedLayer >= 0 ? [selectedLayer] : []);
      }
      if (multiMode) {
        if (hit < 0) return;
        /* тап по невыбранному добавляет его; по выбранному можно сразу тянуть всю группу */
        const fresh = !multi.has(hit);
        if (fresh) multi.add(hit);
        drag = { group: true, px, py, start: [...multi].map((i) => [i, state.layers[i].x, state.layers[i].y]), moved: false, fresh, hit };
        syncLayerTools();
        invalidate();
        return;
      }
      selectedLayer = hit;
      if (hit >= 0) addingSticker = false;
      syncLayerTools();
      invalidate();
      if (hit < 0) return;
      const l = layerAt(hit);
      drag = { dx: l.x - px / card.width, dy: l.y - py / card.height };
    });
    card.addEventListener('pointermove', (e) => {
      if (!pointers.has(e.pointerId) || !layersMode()) return;
      pointers.set(e.pointerId, e);
      if (pinch && pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        const ang = Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX);
        editLayer({ size: clamp(pinch.size * (dist / pinch.dist), 0.005, 1.5), rot: stickerAngle(pinch.rot + stickerAngle(ang - pinch.ang)) }, true);
        syncLayerTools();
        return;
      }
      if (!drag) return;
      const [px, py] = toCard(e);
      if (drag.handle) {
        const l = layerAt(selectedLayer); if (!l) return;
        const dx = px - l.x * card.width, dy = py - l.y * card.height;
        editLayer(drag.handle === 'resize'
          ? { size: clamp(drag.size * Math.hypot(dx, dy) / drag.dist, 0.005, 1.5) }
          : { rot: stickerAngle(drag.rot + stickerAngle(Math.atan2(dy, dx) - drag.angle)) }, true);
        syncLayerTools(); return;
      }
      if (drag.group) {
        const dx = (px - drag.px) / card.width;
        const dy = (py - drag.py) / card.height;
        if (Math.abs(dx) + Math.abs(dy) > 0.004) drag.moved = true;
        const list = [...state.layers];
        drag.start.forEach(([i, x, y]) => { list[i] = { ...list[i], x: clamp(x + dx, 0, 1), y: clamp(y + dy, 0, 1) }; });
        state.layers = list;
        update();
        return;
      }
      /* середина карточки притягивает стикер, Alt отключает; на телефоне короткая вибрация при прилипании */
      let nx = clamp(px / card.width + drag.dx, 0, 1);
      let ny = clamp(py / card.height + drag.dy, 0, 1);
      const near = 0.012;
      const sx = !e.altKey && Math.abs(nx - 0.5) < near;
      const sy = !e.altKey && Math.abs(ny - 0.5) < near;
      if (sx) nx = 0.5;
      if (sy) ny = 0.5;
      if ((sx && !snapGuides.x) || (sy && !snapGuides.y)) { try { if (navigator.vibrate) navigator.vibrate(8); } catch { /* без вибрации */ } }
      snapGuides = { x: sx, y: sy };
      const l = layerAt(selectedLayer);
      if (!l) return;
      state.layers = state.layers.map((layer, i) => i === selectedLayer ? { ...l, x: nx, y: ny } : layer);
      /* Нижние слои и фото одинаковы на всех кадрах перемещения. */
      if (stickerMovePreview?.index !== selectedLayer) stickerMovePreview = { index: selectedLayer };
      dirty = true;
      scheduleDraft();
      recordHistory();
    });
    const end = (e) => {
      /* короткий тап по уже выбранному стикеру снимает с него выбор */
      if (drag && drag.group && !drag.moved && !drag.fresh) {
        multi.delete(drag.hit);
        syncLayerTools();
        invalidate();
      }
      pointers.delete(e.pointerId);
      const wasPinch = !!pinch;
      if (pointers.size < 2) pinch = null;
      if (wasPinch && pointers.size === 1 && layerAt(selectedLayer)) {
        const remaining = [...pointers.values()][0], l = layerAt(selectedLayer), [px, py] = toCard(remaining);
        drag = { dx: l.x - px / card.width, dy: l.y - py / card.height };
      }
      if (!pointers.size) {
        drag = null;
        stickerMovePreview = null;
        commitHistory();
        if (snapGuides.x || snapGuides.y) { snapGuides = { x: false, y: false }; invalidate(); }
      }
    };
    card.addEventListener('pointerup', end);
    card.addEventListener('pointercancel', end);
    card.addEventListener('lostpointercapture', e => { if (pointers.has(e.pointerId)) end(e); });
    card.addEventListener('wheel', (e) => {
      const l = layersMode() && layerAt(selectedLayer);
      if (!l) return;
      e.preventDefault();
      editLayer(e.shiftKey ? { rot: stickerAngle((l.rot || 0) + (e.deltaY < 0 ? 1 : -1) * Math.PI / 60) } : { size: clamp(l.size * (e.deltaY < 0 ? 1.06 : 0.94), 0.005, 1.5) });
    }, { passive: false });

    $('stickerUpload').onclick = () => $('fileSticker').click();
    $('fileSticker').onchange = (e) => { addStickerFiles(e.target.files); e.target.value = ''; };
    $('textAdd').onclick = () => {
      addLayer({ type: 'text', text: t('мой день'), font: 'caveat', color: inkAt(0.5, 0.45), bg: '#ffffff', style: 'none', size: 0.09 });
      /* поле текста сразу в фокусе, слово выделено: начинаешь печатать — и оно заменяется своим.
         Панель могла ещё выезжать: тогда пробуем ещё раз чуть позже */
      const focusText = (tries) => {
        const f = $('layerText');
        if (!f) return;
        if (f.offsetParent === null) { if (tries) setTimeout(() => focusText(tries - 1), 150); return; }
        /* по центру панели: сверху её закрывает закреплённый ряд слоёв */
        f.focus({ preventScroll: true });
        f.select();
        f.scrollIntoView({ block: 'center' });
      };
      requestAnimationFrame(() => focusText(3));
    };
    $('layerText').oninput = (e) => editLayer({ text: e.target.value }, true);
    $('playerElapsed').oninput = e => editLayer({ elapsed: e.target.value }, true);
    $('playerDuration').oninput = e => editLayer({ duration: e.target.value }, true);
    $('playerProgress').oninput = e => editLayer({ progress: Number(e.target.value) / 100 }, true);
    $('playerCoverPick').onclick = () => $('playerCoverFile').click();
    $('playerCoverFile').onchange = async e => {
      const file = e.target.files[0], index = selectedLayer; e.target.value = '';
      if (!file || layerAt(index)?.card !== 'player') return;
      try {
        const { el } = await imageSrc(file), id = `player-cover-${Date.now()}`;
        if (layerAt(index)?.card !== 'player') return;
        assets.stickers[id] = el; assets.stickerBlobs[id] = file;
        state.layers = state.layers.map((l, i) => i === index ? { ...l, cover: id } : l); update();
      } catch { toast(t('Не получилось открыть картинку.')); }
    };
    $('layerStyle').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b) editLayer({ style: b.dataset.v });
    });
    $('layerSize').oninput = (e) => editLayer({ size: Number(e.target.value) }, true);
    $('layerRot').oninput = (e) => editLayer({ rot: (Number(e.target.value) * Math.PI) / 180 }, true);
    $('layerFlip').onclick = () => editLayer({ flip: !layerAt(selectedLayer).flip });
    $('layerLock').onclick = () => {
      const l = layerAt(selectedLayer);
      if (!l) return;
      editLayer({ locked: !l.locked });
      toast(t(l.locked ? 'Слой откреплён: снова двигается пальцем.' : 'Слой закреплён: пальцем не сдвинется. Выбрать его можно в полосе слоёв.'));
    };
    /* выравнивание: один слой — по карточке, несколько — между собой (js/align.js) */
    const alignLayers = (ids, mode) => {
      const W = card.width, H = card.height;
      const boxes = ids.map((i) => {
        const l = state.layers[i];
        const b = Render.layerBox(ctx, l, assets, W, H);
        return { x: l.x * W, y: l.y * H, w: b.w, h: b.h };
      });
      const at = Align.align(boxes, mode, W, H);
      commitHistory();
      state.layers = state.layers.map((l, i) => {
        const k = ids.indexOf(i);
        return k < 0 ? l : { ...l, x: at[k].x / W, y: at[k].y / H };
      });
      syncLayerTools();
      update();
      if (window.tick) window.tick(8);
    };
    $('layerAlign').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b && selectedLayer >= 0) alignLayers([selectedLayer], b.dataset.a);
    });
    $('multiAlign').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || multi.size < 2) return;
      alignLayers([...multi].sort((x, y) => x - y), b.dataset.a);
    });
    bindCut();
    $('dieSeg').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b) editLayer({ die: b.dataset.v === 'on' });
    });
    $('dieWidth').oninput = (e) => editLayer({ dieW: Number(e.target.value) }, true);
    $('layerFxAmount').oninput = (e) => {
      const l = layerAt(selectedLayer);
      if (l && l.fx) editLayer({ fx: { ...l.fx, amount: Number(e.target.value) } }, true);
    };
    $('layerFxShuffle').onclick = () => {
      const l = layerAt(selectedLayer);
      if (l && l.fx) editLayer({ fx: { ...l.fx, seed: Math.floor(Math.random() * 1e6) } });
    };
    $('layerShadow').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b) editLayer({ shadow: b.dataset.v === 'auto' ? undefined : b.dataset.v });
    });
    $('layerOpacity').oninput = (e) => editLayer({ opacity: Number(e.target.value) }, true);
    /* двойное нажатие по тексту: поле ввода прямо поверх него, Enter или нажатие мимо закрывает */
    const editor = document.createElement('textarea');
    editor.className = 'text-edit';
    editor.hidden = true;
    editor.rows = 1;
    editor.setAttribute('aria-label', t('Текст'));
    $('stage').append(editor);
    let editing = -1;
    const placeEditor = () => {
      const l = state.layers[editing];
      if (!l) return;
      const cb = card.getBoundingClientRect();
      const sb = $('stage').getBoundingClientRect();
      const k = cb.width / card.width;
      const b = window.Render.layerBox(ctx, l, assets, card.width, card.height);
      const f = FONTS.find((x) => x.id === l.font) || FONTS[0];
      editor.style.left = `${cb.left - sb.left + l.x * card.width * k}px`;
      editor.style.top = `${cb.top - sb.top + l.y * card.height * k}px`;
      editor.style.width = `${Math.min(sb.width - 16, Math.max(160, b.w * k + 32))}px`;
      editor.style.fontFamily = f.css;
      editor.style.fontSize = `${Math.max(16, b.size * k)}px`;
      editor.rows = Math.max(1, editor.value.split('\n').length);
    };
    const closeEditor = () => {
      if (editing < 0) return;
      editing = -1;
      editor.hidden = true;
      syncLayerTools();
      update();
    };
    editor.oninput = () => {
      if (editing < 0) return;
      state.layers = state.layers.map((x, j) => (j === editing ? { ...x, text: editor.value } : x));
      placeEditor();
      update();
    };
    editor.onkeydown = (e) => {
      e.stopPropagation();
      if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Escape') { e.preventDefault(); closeEditor(); editor.blur(); }
    };
    editor.onblur = closeEditor;
    /* нажатие мимо поля тоже заканчивает правку */
    document.addEventListener('pointerdown', (e) => { if (editing >= 0 && e.target !== editor) closeEditor(); }, true);
    card.addEventListener('dblclick', (e) => {
      if (phase !== 'edit') return;
      const [px, py] = toCard(e);
      const hit = hitLayer(px, py, (l) => l.type === 'text');
      if (hit < 0) return;
      /* двойной тап по тексту правит его, а не открывает полный экран */
      e.preventDefault();
      e.stopImmediatePropagation();
      if (tab !== 'layers') openTool('layers');
      multiMode = false;
      selectedLayer = hit;
      addingSticker = false;
      editing = hit;
      editor.value = state.layers[hit].text || '';
      editor.hidden = false;
      placeEditor();
      editor.focus();
      editor.select();
      syncLayerTools();
      invalidate();
    });
    /* правая кнопка мыши по стикеру: выбрать его и открыть его эффекты */
    card.addEventListener('contextmenu', (e) => {
      if (phase !== 'edit') return;
      const [px, py] = toCard(e);
      const hit = hitLayer(px, py);
      if (hit < 0) return;
      e.preventDefault();
      if (tab !== 'layers') setTab('layers');
      multiMode = false;
      selectedLayer = hit;
      addingSticker = false;
      if (state.layers[hit].type !== 'text') layerSub = 'fx';
      syncLayerTools();
      invalidate();
      document.querySelector('.panels').scrollTop = 0;
    });
    $('layerCopy').onclick = () => {
      const l = layerAt(selectedLayer);
      if (l) addLayer({ ...l, x: clamp(l.x + 0.05, 0, 1), y: clamp(l.y + 0.05, 0, 1) });
    };
    $('layerDelete').onclick = () => {
      state.layers = state.layers.filter((_, i) => i !== selectedLayer);
      selectedLayer = -1;
      syncLayerTools();
      update();
      /* как и в остальных местах: удалённое можно вернуть прямо из сообщения */
      toast(t('Удалено.'), { label: t('Отменить'), run: undo });
    };
    /* выше и ниже: меняем порядок, чтобы стикер лёг поверх соседа или под него */
    const move = (d) => {
      const j = selectedLayer + d;
      if (!layerAt(selectedLayer) || j < 0 || j >= state.layers.length) return;
      const list = [...state.layers];
      [list[selectedLayer], list[j]] = [list[j], list[selectedLayer]];
      state.layers = list;
      selectedLayer = j;
      syncLayerTools();
      update();
    };
    $('layerUp').onclick = () => move(1);
    $('layerDown').onclick = () => move(-1);

    /* ---------- несколько стикеров сразу ---------- */
    const done = () => { syncLayerTools(); update(); };
    $('multiToggle').onclick = () => {
      multiMode = !multiMode;
      multi = new Set(multiMode && selectedLayer >= 0 ? [selectedLayer] : []);
      selectedLayer = -1;
      syncLayerTools();
      invalidate();
    };
    $('multiAll').onclick = () => { multi = new Set(state.layers.map((_, i) => i)); syncLayerTools(); invalidate(); };
    $('multiNone').onclick = () => { multi = new Set(); syncLayerTools(); invalidate(); };
    $('multiDelete').onclick = () => {
      const n = multi.size;
      state.layers = state.layers.filter((_, i) => !multi.has(i));
      multi = new Set();
      done();
      toast(`${t('Удалено')}: ${n}.`, { label: t('Отменить'), run: undo });
    };
    $('multiCopy').onclick = () => {
      const copies = [...multi].sort((a, b) => a - b).map((i) => ({ ...state.layers[i], x: clamp(state.layers[i].x + 0.05, 0, 1), y: clamp(state.layers[i].y + 0.05, 0, 1) }));
      const from = state.layers.length;
      state.layers = [...state.layers, ...copies];
      multi = new Set(copies.map((_, k) => from + k));
      done();
    };
    /* размер группы: стикеры растут вместе и расходятся от общего центра */
    let sizeStart = null;
    $('multiSize').oninput = (e) => {
      const k = Number(e.target.value);
      if (!sizeStart) {
        const ids = [...multi];
        const cx = ids.reduce((a, i) => a + state.layers[i].x, 0) / ids.length;
        const cy = ids.reduce((a, i) => a + state.layers[i].y, 0) / ids.length;
        sizeStart = { cx, cy, list: ids.map((i) => [i, { ...state.layers[i] }]) };
      }
      const list = [...state.layers];
      sizeStart.list.forEach(([i, l0]) => {
        list[i] = { ...list[i], size: clamp(l0.size * k, 0.03, 1.5), x: clamp(sizeStart.cx + (l0.x - sizeStart.cx) * k, 0, 1), y: clamp(sizeStart.cy + (l0.y - sizeStart.cy) * k, 0, 1) };
      });
      state.layers = list;
      update();
    };
    $('multiSize').onchange = (e) => { sizeStart = null; e.target.value = 1; };
    /* выше и ниже: вся группа целиком поверх остальных или под ними */
    const restack = (top) => {
      const picked = state.layers.filter((_, i) => multi.has(i));
      const rest = state.layers.filter((_, i) => !multi.has(i));
      state.layers = top ? [...rest, ...picked] : [...picked, ...rest];
      multi = new Set(picked.map((_, k) => (top ? rest.length + k : k)));
      done();
    };
    $('multiUp').onclick = () => restack(true);
    $('multiDown').onclick = () => restack(false);
  }

  /* ---------- отмена и повтор ---------- */
  /* Запоминаем снимок настроек после каждой паузы в правках. Фото в ячейках сюда не входят. */
  const past = [];
  let future = [];
  let lastSnap = null;
  let histTimer = 0;
  let restoring = false;
  const snapshot = () => JSON.stringify(state);
  function syncHistory() {
    $('undoBtn').disabled = !past.length;
    $('redoBtn').disabled = !future.length;
    /* в подсказке кнопки сказано, что именно отменится или вернётся */
    const u = past.length ? changeOf(past[past.length - 1], lastSnap) : '';
    const r = future.length ? changeOf(lastSnap, future[future.length - 1]) : '';
    $('undoBtn').title = u ? `${t('Отменить')}: ${u} (Ctrl+Z)` : t('Отменить (Ctrl+Z)');
    $('redoBtn').title = r ? `${t('Вернуть')}: ${r} (Ctrl+Shift+Z)` : t('Вернуть (Ctrl+Shift+Z)');
  }
  function commitHistory() {
    clearTimeout(histTimer);
    const now = snapshot();
    if (lastSnap !== null && now !== lastSnap) {
      past.push(lastSnap);
      if (past.length > 80) past.shift();
      future = [];
    }
    lastSnap = now;
    syncHistory();
  }
  function recordHistory() {
    if (restoring) return;
    clearTimeout(histTimer);
    histTimer = setTimeout(commitHistory, 450);
  }
  function resetHistory() {
    past.length = 0;
    future = [];
    lastSnap = snapshot();
    syncHistory();
  }
  function applySnap(json) {
    restoring = true;
    const before = state.collage;
    const pvBefore = state.pv || 0;
    state = JSON.parse(json);
    /* у этого шага истории были другие снимки: достаём их из банка */
    let photosBack = false;
    if ((state.pv || 0) !== pvBefore && photoBank.has(state.pv || 0)) {
      const b = photoBank.get(state.pv || 0);
      slots = cloneSlots(b.slots);
      spare = cloneSlots(b.spare || []);
      series = b.series ? { items: cloneSlots(b.series.items), i: b.series.i } : null;
      activeSlot = Math.max(0, Math.min(activeSlot, slots.length - 1));
      photosBack = true;
      syncSeries();
      syncSlotUI();
    }
    selectedLayer = -1;
    selectedMark = -1;
    /* снимки этого шага уже из банка: раскладывать их заново не нужно */
    if (state.collage !== before) { if (photosBack) syncKind(); else setCollage(state.collage); }
    else syncSlotCount();
    syncAll();
    syncLayerTools();
    lastSnap = json;
    update();
    restoring = false;
    syncHistory();
  }
  function undo() {
    commitHistory();
    if (!past.length) return;
    const what = changeOf(past[past.length - 1], lastSnap);
    future.push(lastSnap);
    applySnap(past.pop());
    if (what) toast(`${t('Отменено')}: ${what}`);
  }
  function redo() {
    commitHistory();
    if (!future.length) return;
    const what = changeOf(lastSnap, future[future.length - 1]);
    past.push(lastSnap);
    applySnap(future.pop());
    if (what) toast(`${t('Возвращено')}: ${what}`);
  }
  function bindHistory() {
    $('undoBtn').onclick = undo;
    $('redoBtn').onclick = redo;
    document.addEventListener('keydown', (e) => {
      if (!(e.ctrlKey || e.metaKey) || /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
      const z = e.code === 'KeyZ';
      if (z && !e.shiftKey) { e.preventDefault(); undo(); }
      if ((z && e.shiftKey) || e.code === 'KeyY') { e.preventDefault(); redo(); }
    });
  }

  /* ---------- ряды, которые листаются вбок ----------
     На телефоне их листают пальцем. На компьютере колесо мыши крутит их вбок,
     а ещё их можно тянуть мышью, как пальцем. */
  const STRIPS = '.thumbs, .chips, .swatches, .tools, .sec-tabs, .layer-list';
  const stripAt = (el) => {
    for (let n = el && el.closest(STRIPS); n; n = n.parentElement && n.parentElement.closest(STRIPS)) {
      if (n.scrollWidth > n.clientWidth + 2 && getComputedStyle(n).overflowX !== 'visible') return n;
    }
    return null;
  };
  function syncStripFade(n) {
    if (!n || !n.classList) return;
    const wide = n.scrollWidth > n.clientWidth + 2 && getComputedStyle(n).overflowX !== 'visible';
    n.classList.toggle('more-l', wide && n.scrollLeft > 2);
    n.classList.toggle('more-r', wide && n.scrollLeft + n.clientWidth < n.scrollWidth - 2);
  }
  function syncAllStripFades(root = document) {
    requestAnimationFrame(() => root.querySelectorAll('.thumbs, .chips, .swatches, .sec-tabs, .layer-list').forEach(syncStripFade));
  }
  function bindStrips() {
    document.addEventListener('scroll', (e) => {
      if (e.target && e.target.matches && e.target.matches('.thumbs, .chips, .swatches, .sec-tabs, .layer-list')) syncStripFade(e.target);
    }, { capture: true, passive: true });
    window.addEventListener('resize', () => {
      syncAllStripFades();
      if (phase === 'edit' && !tab && desktopDock()) openTool(lastTab.color || 'color');
    });
    document.addEventListener('wheel', (e) => {
      if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const n = stripAt(e.target);
      if (!n) return;
      const max = n.scrollWidth - n.clientWidth;
      /* у края ряда колесо снова листает панель вниз */
      if ((e.deltaY < 0 && n.scrollLeft <= 0) || (e.deltaY > 0 && n.scrollLeft >= max - 1)) return;
      e.preventDefault();
      n.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 16 : 1);
    }, { passive: false });

    let pull = null;
    document.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      const n = stripAt(e.target);
      if (n) pull = { n, x: e.clientX, left: n.scrollLeft, moved: false };
    });
    document.addEventListener('pointermove', (e) => {
      if (!pull) return;
      const dx = e.clientX - pull.x;
      if (!pull.moved && Math.abs(dx) < 6) return;
      pull.moved = true;
      pull.n.classList.add('pulling');
      pull.n.scrollLeft = pull.left - dx;
    });
    document.addEventListener('pointerup', () => {
      if (!pull) return;
      const { n, moved } = pull;
      pull = null;
      n.classList.remove('pulling');
      /* после перетаскивания отпускание не должно нажать на кнопку под мышью */
      if (moved) window.addEventListener('click', (ev) => { ev.stopPropagation(); ev.preventDefault(); }, { capture: true, once: true });
    });
  }

  /* ---------- весь экран ---------- */
  function bindFullscreen() {
    const app = document.querySelector('.app');
    const grip = $('dockGrip');
    const setView = (on) => {
      const apply = () => {
        app.classList.toggle('view', on);
        $('expandCard').setAttribute('aria-pressed', on);
      };
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (document.startViewTransition && !calm) {
        /* переход прерывается, если окно меняет размер на ходу: это не ошибка, полный экран просто включается без анимации */
        const vt = document.startViewTransition(apply);
        vt.ready.catch(() => {});
        vt.finished.catch(() => {});
      }
      else apply();
    };
    const setFull = (on) => {
      app.classList.toggle('dock-full', on);
      grip.setAttribute('aria-expanded', on);
    };

    /* Полный экран открывает кнопка в углу или двойной тап по карточке. Одно нажатие оставляем для работы с фото.
       Пока карточку двигают пальцем или ставят рамки, двойной тап тоже занят, тогда только кнопка. */
    $('stage').addEventListener('click', (e) => {
      if (app.classList.contains('view')) return setView(false);
      if (e.target.closest('#expandCard')) setView(true);
    });
    card.addEventListener('dblclick', (e) => {
      if (app.classList.contains('view') || card.classList.contains('grab') || marksMode()) return;
      e.preventDefault();
      setView(true);
    });

    /* полоску над панелью можно тянуть: панель встаёт на нужную высоту и запоминает её.
       Дотянула почти до верха — панель на весь экран */
    let startY = 0;
    let startH = 0;
    let swiped = false;
    let dragging = false;
    const dock = document.querySelector('.dock');
    try {
      const k = Number(localStorage.getItem('lunajour-dock'));
      if (k > 0.25 && k < 0.9) app.style.setProperty('--dock-open', `${Math.round(k * 100)}dvh`);
    } catch { /* высота по умолчанию */ }
    grip.addEventListener('pointerdown', (e) => {
      startY = e.clientY;
      startH = dock.getBoundingClientRect().height;
      swiped = false;
      dragging = true;
      grip.setPointerCapture(e.pointerId);
    });
    grip.addEventListener('pointermove', (e) => {
      if (!dragging || app.classList.contains('dock-full')) return;
      const dy = e.clientY - startY;
      if (Math.abs(dy) < 6 && !swiped) return;
      swiped = true;
      app.classList.add('dock-drag');
      const h = Math.min(innerHeight * 0.92, Math.max(innerHeight * 0.28, startH - dy));
      app.style.setProperty('--dock-open', `${Math.round(h)}px`);
    });
    grip.addEventListener('pointerup', (e) => {
      dragging = false;
      app.classList.remove('dock-drag');
      const dy = e.clientY - startY;
      if (app.classList.contains('dock-full')) {
        if (dy > 24) { swiped = true; setFull(false); }
        return;
      }
      if (!swiped) return;
      const h = dock.getBoundingClientRect().height;
      if (h > innerHeight * 0.85) {
        setFull(true);
        return;
      }
      try { localStorage.setItem('lunajour-dock', String(h / innerHeight)); } catch { /* только на этот раз */ }
    });
    grip.addEventListener('click', () => {
      if (!swiped) setFull(!app.classList.contains('dock-full'));
      swiped = false;
    });

    /* На весь экран панель закрывает карточку, поэтому после выбора показываем результат. */
    document.querySelector('.panels').addEventListener('click', (e) => {
      if (e.target.closest('.thumb')) setFull(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      setView(false);
      setFull(false);
    });
  }

  /* ---------- экспорт ---------- */
  function exportButtons(disabled) {
    ['saveCard', 'shareCard', 'saveAll', 'shareAll'].forEach((id) => { $(id).disabled = disabled; });
  }

  /* ---------- план ленты: сетка 3 × 3, как профиль ---------- */
  /* После каждого сохранения карточка встаёт в план. В профиле видна середина в пропорции 3:4,
     у карусели первый слайд. Свои старые посты можно добавить картинками. */
  let feed = [];
  const FEED_MAX = 30;
  function cropFeed(src, sw, sh) {
    const out = canvas(300, 400);
    const x = out.getContext('2d');
    let cw = sw, ch = sh;
    if (sw / sh > 3 / 4) cw = (sh * 3) / 4;
    else ch = (sw * 4) / 3;
    x.drawImage(src, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, 300, 400);
    return out.toDataURL('image/jpeg', 0.82);
  }
  function feedThumb() {
    const [W, H] = RATIOS[state.ratio];
    const n = carouselN();
    const k = 420 / (W / n);
    const c = canvas(Math.round(W * k), Math.round(H * k));
    renderCard(c.getContext('2d'), state, slots, assets);
    return cropFeed(c, c.width / n, c.height);
  }
  function addToFeed() {
    try {
      feed = [{ id: `f${Date.now()}`, thumb: feedThumb() }, ...feed].slice(0, FEED_MAX);
      Store.set('feed', feed).catch(() => {});
    } catch { /* план ленты не главное, сохранение уже прошло */ }
  }
  function syncFeed() {
    const grid = $('feedGrid');
    grid.replaceChildren();
    const now = document.createElement('div');
    now.className = 'feed-cell now';
    const img = document.createElement('img');
    img.alt = t('Эта карточка');
    img.src = feedThumb();
    const tag = document.createElement('span');
    tag.textContent = t('сейчас');
    now.append(img, tag);
    grid.append(now);
    feed.forEach((it) => {
      const cell = document.createElement('div');
      cell.className = 'feed-cell';
      const pic = document.createElement('img');
      pic.alt = '';
      pic.src = it.thumb;
      const del = document.createElement('button');
      del.type = 'button';
      del.textContent = '×';
      del.title = t('Убрать из плана');
      del.setAttribute('aria-label', t('Убрать из плана'));
      del.onclick = () => {
        feed = feed.filter((f) => f.id !== it.id);
        Store.set('feed', feed).catch(() => {});
        syncFeed();
      };
      cell.append(pic, del);
      grid.append(cell);
    });
    /* пустые клетки до полного ряда, чтобы сетка читалась как профиль */
    for (let i = (feed.length + 1) % 3 ? 3 - ((feed.length + 1) % 3) : 0; i > 0; i--) {
      const empty = document.createElement('div');
      empty.className = 'feed-cell empty';
      grid.append(empty);
    }
  }
  function openFeed() {
    setMore(false);
    if ($('exportSheet').open) $('exportSheet').close();
    syncFeed();
    $('feedSheet').showModal();
  }
  async function importFeed(files) {
    for (const f of [...files]) {
      try {
        const src = await imageSrc(f);
        feed = [...feed, { id: `f${Date.now()}${Math.random().toString(36).slice(2, 6)}`, thumb: cropFeed(src.el, src.sw, src.sh) }].slice(0, FEED_MAX);
      } catch { /* эта картинка не открылась, остальные добавятся */ }
    }
    Store.set('feed', feed).catch(() => {});
    syncFeed();
  }
  function bindFeed() {
    $('feedBtn').onclick = openFeed;
    $('feedFromExport').onclick = openFeed;
    $('feedClose').onclick = () => $('feedSheet').close();
    $('feedImport').onclick = () => $('fileFeed').click();
    $('fileFeed').onchange = (e) => { importFeed(e.target.files); e.target.value = ''; };
    Store.get('feed').then((list) => { if (Array.isArray(list)) feed = list; }).catch(() => {});
  }

  /* карусель: каждый слайд отдельным файлом, по порядку */
  async function saveCarousel() {
    const status = $('exportStatus');
    exportButtons(true);
    status.textContent = t('Собираю файл…');
    try {
      if (state.adjust && state.adjust.lut) await Render.loadLut(state.adjust.lut);
      const blobs = await Export.slides(state, slots, assets, carouselN());
      const stamp = Date.now();
      const how = await deliver(blobs, blobs.map((b, k) => `lunajour-${stamp}-slide-${String(k + 1).padStart(2, '0')}.png`));
      status.textContent = how === 'cancelled' ? '' : `${t('Сохранено слайдов')}: ${blobs.length}`;
      if (how !== 'cancelled') { addToFeed(); recordJournal([snapCard(slots)]); }
    } catch {
      status.textContent = t('Не получилось сохранить карусель.');
    }
    exportButtons(false);
  }

  async function runExport(make, label) {
    const status = $('exportStatus');
    exportButtons(true);
    status.textContent = t('Собираю файл…');
    try {
      if (state.adjust && state.adjust.lut) await Render.loadLut(state.adjust.lut);
      const blob = await make();
      const how = await deliver([blob], [`lunajour-${label}-${Date.now()}.${Export.extension(blob)}`]);
      if (how !== 'cancelled') { addToFeed(); recordJournal([snapCard(slots)]); }
      status.textContent = how === 'shared' ? t('Готово. Если в меню выбрано «Сохранить изображение», карточка уже в «Фото».') : how === 'cancelled' ? '' : t('Файл сохранён в загрузки.');
    } catch {
      status.textContent = t(label === 'video' ? 'Этот браузер не умеет записывать видео. Сохрани карточку как картинку.' : 'Не получилось сохранить карточку.');
    }
    exportButtons(false);
    /* сохраняли без окна: итог во всплывашке, оттуда же видно ленту */
    if (!$('exportSheet').open && status.textContent) toast(status.textContent, { label: t('Как будет в ленте'), run: openFeed });
  }

  async function shareCard() {
    const blob = await Export.cardBlob(state, slots, assets);
    const file = new File([blob], 'lunajour.png', { type: 'image/png' });
    try {
      await navigator.share({ files: [file] });
    } catch (err) {
      if (err.name !== 'AbortError') $('exportStatus').textContent = t('Не получилось поделиться. Сохрани файл и отправь его вручную.');
    }
  }

  /* ---------- дневник: сохранённые карточки по дням месяца (чистые помощники в js/journal.js) ---------- */
  /* После каждого сохранения карточка встаёт в день из «Подписи»: картинка 1080 по ширине и миниатюра.
     Та же карточка с тем же фото заменяет свою запись, поэтому повторное сохранение не плодит дубли. */
  let journal = [];
  let journalMonth = Journal.monthOf(today());
  let journalDay = 0;
  let journalPick = '';
  let journalUrl = '';
  const JOURNAL_OFF = 'lunajour-journal-off';
  const journalOn = () => { try { return localStorage.getItem(JOURNAL_OFF) !== '1'; } catch { return true; } };
  const jrKey = (id) => `jr-${id}`;
  const isoDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
  const jpegOf = (c, q = 0.9) => new Promise((r) => c.toBlob(r, 'image/jpeg', q));
  /* фото карточки для отпечатка: файл по размеру и типу, у примера просто его вид */
  const photoSig = (list) => list.map((sl) => (sl && sl.src ? (sl.src.blob ? `${sl.src.blob.size}:${sl.src.blob.type}` : sl.src.kind) : '-')).join('|');
  const snapCard = (list) => ({ s: JSON.parse(JSON.stringify(state)), slots: cloneSlots(list) });
  async function recordJournal(cards) {
    if (!journalOn()) return;
    let added = 0;
    try {
      for (const one of cards) {
        /* пример без своих фото в дневник не идёт */
        if (!one.slots.some(hasPhoto)) continue;
        const [W, H] = RATIOS[one.s.ratio];
        const c = canvas(1080, Math.round((1080 * H) / W));
        if (one.s.adjust && one.s.adjust.lut) await Render.loadLut(one.s.adjust.lut).catch(() => {});
        renderCard(c.getContext('2d'), one.s, one.slots, assets);
        const blob = await jpegOf(c);
        if (!blob) continue;
        const th = canvas(240, Math.round((240 * c.height) / c.width));
        th.getContext('2d').drawImage(c, 0, 0, th.width, th.height);
        const entry = {
          id: `j${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
          sig: `${one.s.cid}|${photoSig(one.slots)}`,
          cid: one.s.cid,
          date: isoDay(one.s.note.date) ? one.s.note.date : today(),
          at: Date.now(),
          mood: one.s.note.mood || '',
          title: one.s.note.title === SAMPLE_TITLE ? '' : one.s.note.title || '',
          thumb: th.toDataURL('image/jpeg', 0.8),
        };
        const res = Journal.add(journal, entry);
        if (!(await Store.set(jrKey(res.replaced || entry.id), blob))) return;
        journal = res.list;
        res.dropped.forEach((id) => Store.del(jrKey(id)));
        added++;
      }
      if (!added) return;
      await Store.set('journal', journal);
      if ($('journalSheet').open) syncJournal();
      let told = true;
      try { told = localStorage.getItem('lunajour-journal-told') === '1'; localStorage.setItem('lunajour-journal-told', '1'); } catch { /* подсказка просто повторится */ }
      if (!told) setTimeout(() => toast(t('Карточка встала в дневник, в день из «Подписи».'), { label: t('Открыть дневник'), run: openJournal }), 3500);
    } catch { /* дневник не главное: файл уже сохранён */ }
  }

  const locale = () => (I18n.lang === 'en' ? 'en-GB' : 'ru-RU');
  function monthName(key) {
    const [y, m] = key.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString(locale(), { month: 'long', year: 'numeric' }).replace(/\s*г\.$/, '');
  }
  function dayName(iso) {
    return new Date(`${iso}T12:00:00`).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' }).replace(/\s*г\.$/, '');
  }
  function moonIcon(iso, size) {
    const c = canvas(size * 2, size * 2);
    const ph = Moon.phase(iso);
    if (!ph) return c;
    const x = c.getContext('2d');
    Moon.draw(x, size, size, size - 1.5, ph.p, '#f6f1dc', 'rgba(140,140,140,.35)');
    /* тонкий контур: полная луна видна и на светлой клетке */
    x.strokeStyle = 'rgba(120,120,120,.7)';
    x.lineWidth = 1;
    x.beginPath();
    x.arc(size, size, size - 1.5, 0, Math.PI * 2);
    x.stroke();
    return c;
  }
  const moonText = (iso) => {
    const ph = Moon.phase(iso);
    return ph ? `${t(ph.name)}, ${t('освещено')} ${Math.round(ph.lit * 100)}%` : '';
  };
  function syncJournal() {
    const key = journalMonth;
    const G = Journal.monthGrid(key);
    const days = Journal.byDay(journal, key);
    const now = today();
    const p = Journal.promptFor(now);
    $('journalPrompt').replaceChildren();
    const head = document.createElement('b');
    head.textContent = `${t('Задание дня')}:`;
    $('journalPrompt').append(head, `${t(p.text)}. ${t('Луна сегодня')}: ${moonText(now).toLowerCase()}.`);
    $('journalMonth').textContent = monthName(key);
    $('journalNext').disabled = key >= Journal.monthOf(now);
    const grid = $('journalGrid');
    grid.replaceChildren();
    for (let k = 0; k < 7; k++) {
      const wd = document.createElement('span');
      wd.className = 'wd';
      /* 1 января 2024 года — понедельник */
      wd.textContent = new Date(2024, 0, 1 + k).toLocaleDateString(locale(), { weekday: 'short' });
      grid.append(wd);
    }
    for (let k = 0; k < G.offset; k++) {
      const blank = document.createElement('span');
      blank.className = 'journal-day blank';
      grid.append(blank);
    }
    for (let d = 1; d <= G.days; d++) {
      const iso = `${key}-${String(d).padStart(2, '0')}`;
      const list = days.get(d);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'journal-day';
      b.classList.toggle('has', !!list);
      b.classList.toggle('today', iso === now);
      b.classList.toggle('on', d === journalDay);
      const n = document.createElement('span');
      n.className = 'n';
      n.textContent = String(d);
      b.append(n, moonIcon(iso, 12));
      if (list) {
        b.style.backgroundImage = `url("${list[0].thumb}")`;
        if (list[0].mood) {
          const m = document.createElement('span');
          m.className = 'm';
          m.textContent = list[0].mood;
          b.append(m);
        }
      }
      const name = `${dayName(iso)}. ${moonText(iso)}`;
      b.title = list ? `${name}. ${t('Карточек')}: ${list.length}` : name;
      b.setAttribute('aria-label', b.title);
      b.onclick = () => {
        if (!list) { toast(name); return; }
        journalDay = journalDay === d ? 0 : d;
        journalPick = journalDay ? list[0].id : '';
        syncJournal();
      };
      grid.append(b);
    }
    const count = [...days.values()].reduce((s, l) => s + l.length, 0);
    $('journalStats').textContent = count ? `${t('Карточек за месяц')}: ${count}, ${t('дней с карточкой')}: ${days.size}.` : '';
    $('journalStats').hidden = !count;
    const moods = $('journalMoods');
    moods.replaceChildren();
    Journal.moods(journal, key).forEach(([m, k]) => { chip(moods, `${m} ×${k}`, false, () => {}).tabIndex = -1; });
    $('journalEmpty').hidden = days.size > 0;
    $('journalCollage').hidden = !days.size;
    $('journalZine').hidden = !days.size;
    $('journalOn').checked = journalOn();
    syncJournalView(days);
  }
  async function syncJournalView(days) {
    const list = journalDay ? days.get(journalDay) : null;
    const view = $('journalView');
    if (!list) { view.hidden = true; return; }
    const entry = list.find((e) => e.id === journalPick) || list[0];
    journalPick = entry.id;
    view.hidden = false;
    const strip = $('journalStrip');
    strip.replaceChildren();
    if (list.length > 1) {
      list.forEach((e) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.style.backgroundImage = `url("${e.thumb}")`;
        b.classList.toggle('on', e.id === entry.id);
        b.setAttribute('aria-label', e.title || dayName(e.date));
        b.onclick = () => { journalPick = e.id; syncJournalView(days); };
        strip.append(b);
      });
    }
    $('journalMeta').textContent = [dayName(entry.date), entry.title, entry.mood, moonText(entry.date)].filter(Boolean).join(' · ');
    /* сохранённую карточку можно открыть и поправить, если она ещё лежит на устройстве */
    $('journalEdit').hidden = true;
    if (entry.cid) Store.get(cardKey(entry.cid)).then((d) => { if (journalPick === entry.id) $('journalEdit').hidden = !d; });
    $('journalEdit').onclick = () => { $('journalSheet').close(); openCard(entry.cid); };
    /* сначала миниатюра, потом полная картинка из памяти */
    const img = $('journalImg');
    img.src = entry.thumb;
    const blob = await Store.get(jrKey(entry.id));
    if (journalPick !== entry.id || !blob) return;
    if (journalUrl) URL.revokeObjectURL(journalUrl);
    journalUrl = URL.createObjectURL(blob);
    img.src = journalUrl;
  }
  function openJournal() {
    setMore(false);
    journalMonth = Journal.monthOf(today());
    journalDay = 0;
    syncJournal();
    $('journalSheet').showModal();
  }
  async function deleteJournalEntry() {
    const entry = journal.find((e) => e.id === journalPick);
    if (!entry) return;
    const blob = await Store.get(jrKey(entry.id));
    journal = journal.filter((e) => e !== entry);
    await Store.del(jrKey(entry.id));
    await Store.set('journal', journal);
    journalPick = '';
    syncJournal();
    toast(t('Карточка убрана из дневника.'), {
      label: t('Вернуть'),
      run: async () => {
        if (blob) await Store.set(jrKey(entry.id), blob);
        journal = [entry, ...journal].sort((a, b) => (b.at || 0) - (a.at || 0));
        await Store.set('journal', journal);
        if ($('journalSheet').open) syncJournal();
      },
    });
  }
  /* картинки месяца по одной на день; если их больше, чем надо, берём ровно по месяцу */
  async function journalImages(max) {
    let rec = Journal.recap(journal, journalMonth);
    if (max && rec.length > max) rec = Array.from({ length: max }, (_, i) => rec[Math.round((i * (rec.length - 1)) / (max - 1))]);
    const out = [];
    for (const r of rec) {
      try {
        const blob = await Store.get(jrKey(r.entry.id));
        if (blob) out.push({ day: r.day, src: await imageSrc(blob) });
      } catch { /* испорченная картинка просто не войдёт */ }
    }
    return out;
  }
  /* Итог месяца: коллаж «Календарь», каждая карточка в свой день. Текущая карточка меняется, «Отменить» вернёт её. */
  async function journalCollage() {
    const btn = $('journalCollage');
    btn.disabled = true;
    const items = await journalImages(0);
    btn.disabled = false;
    if (!items.length) { toast(t('Картинки дневника не открылись.')) ; return; }
    $('journalSheet').close();
    const wasEdit = phase === 'edit';
    /* живая камера заняла бы первую ячейку календаря */
    if (!wasEdit) Camera.stop();
    bankBefore();
    series = null;
    spare = [];
    slots = items.map((it) => newSlot(it.src));
    state.note = { ...state.note, date: Journal.monthOf(state.note.date) === journalMonth ? state.note.date : `${journalMonth}-01` };
    /* заголовок календаря берётся из подписи: подпись прежней карточки ему не подходит, пусть будет «месяц dump» */
    state.note = { ...state.note, title: '' };
    state.calDays = items.map((it) => it.day);
    state.tints = { ...state.tints, calendar: { ...(state.tints.calendar || {}), bg: 'none' } };
    state.collage = '';
    activeSlot = 0;
    setCollage('calendar');
    bankAfter();
    if (!wasEdit) goEdit();
    syncAll();
    update();
    const text = `${t('Месяц собран')}: ${items.length}. ${t('Вид календаря и цвета в «Макете».')}`;
    if (wasEdit) toast(text, { label: t('Отменить'), run: undo });
    else toast(text);
  }
  async function journalZine() {
    const btn = $('journalZine');
    btn.disabled = true;
    const label = btn.textContent;
    btn.textContent = t('Собираю зин…');
    try {
      const items = await journalImages(8);
      await document.fonts.load('400 80px "Yeseva One"').catch(() => {});
      const moods = Journal.moods(journal, journalMonth).slice(0, 3).map(([m]) => m);
      const sheet = Print.zine({
        cover: items[0] && items[0].src.el,
        pages: items.slice(1).map((it) => it.src.el),
        title: monthName(journalMonth),
        sub: moods.join(' · '),
        font: '"Yeseva One", Georgia, serif',
      });
      const blob = await jpegOf(sheet, 0.92);
      await deliver([blob], [`lunajour-zine-${journalMonth}.jpg`]);
    } catch {
      toast(t('Не получилось собрать зин.'));
    }
    btn.textContent = label;
    btn.disabled = false;
  }
  function bindJournal() {
    $('journalBtn').onclick = openJournal;
    $('journalClose').onclick = () => $('journalSheet').close();
    $('journalPrev').onclick = () => { journalMonth = Journal.shiftMonth(journalMonth, -1); journalDay = 0; syncJournal(); };
    $('journalNext').onclick = () => { journalMonth = Journal.shiftMonth(journalMonth, 1); journalDay = 0; syncJournal(); };
    $('journalDel').onclick = deleteJournalEntry;
    $('journalSave').onclick = async () => {
      const entry = journal.find((e) => e.id === journalPick);
      const blob = entry && (await Store.get(jrKey(entry.id)));
      if (blob) deliver([blob], [`lunajour-${entry.date}.jpg`]);
    };
    $('journalCollage').onclick = journalCollage;
    $('journalZine').onclick = journalZine;
    $('journalOn').onchange = (e) => {
      try { localStorage.setItem(JOURNAL_OFF, e.target.checked ? '0' : '1'); } catch { /* выбор действует до перезагрузки */ }
    };
    $('journalSheet').addEventListener('close', () => { if (journalUrl) { URL.revokeObjectURL(journalUrl); journalUrl = ''; } });
    Store.get('journal').then((list) => { if (Array.isArray(list)) journal = list; }).catch(() => {});
  }

  /* ---------- задание дня на стартовом экране: фигура и бумага подбираются сами ---------- */
  let promptPending = null;
  function syncPrompt() {
    $('promptText').textContent = t(Journal.promptFor(today()).text);
  }
  function applyPrompt() {
    const p = promptPending;
    promptPending = null;
    if (!p || collageTpl()) return;
    state.motif = p.motif;
    state.paper = p.paper;
    category = byId(p.motif).cat;
    syncAll();
    update();
    resetHistory();
    toast(`${t('Задание дня')}: ${t(p.text)}. ${t('Фигура и бумага уже подобраны, их можно поменять.')}`);
  }

  /* ---------- варианты: девять оформлений этого фото на выбор (js/variants.js) ---------- */
  let variantSeed = 1;
  let variantJob = 0;
  function variantState(v) {
    const s = JSON.parse(JSON.stringify(state));
    if (v.motif) { s.motif = v.motif; s.seed = v.seed; }
    s.paper = v.paper;
    s.paperColor = v.paperColor;
    const look = v.look ? lookById(v.look) : null;
    s.adjust = look ? lookAdjust(look, 1) : { ...defaults().adjust };
    return s;
  }
  async function drawVariants() {
    const job = ++variantJob;
    const grid = $('variantGrid');
    grid.replaceChildren();
    const list = Variants.make(9, variantSeed, { motifs: MOTIFS, papers: PAPERS, looks: Render.LOOKS, colors: PAPER_COLORS, collage: !!collageTpl() });
    const [W, H] = RATIOS[state.ratio];
    const w = 240;
    const h = Math.round((w * H) / W);
    const cells = list.map((v, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', `${t('Вариант')} ${i + 1}`);
      const c = canvas(w, h);
      b.append(c);
      b.onclick = () => applyVariant(v);
      grid.append(b);
      return [v, c];
    });
    for (const [v, c] of cells) {
      /* по одному, чтобы окно открылось сразу, а не после всех девяти */
      await new Promise((r) => setTimeout(r, 0));
      if (job !== variantJob || !$('variantsSheet').open) break;
      const s = variantState(v);
      if (s.adjust.lut) await Render.loadLut(s.adjust.lut).catch(() => {});
      try { renderCard(c.getContext('2d'), s, slots, assets); } catch { /* этот вариант останется пустым */ }
    }
    /* миниатюры рисовались в те же буферы, что и карточка: перерисуем её */
    invalidate();
  }
  function openVariants() {
    setMore(false);
    variantSeed = Math.floor(Math.random() * 1e6) + 1;
    $('variantsSheet').showModal();
    drawVariants();
  }
  function applyVariant(v) {
    commitHistory();
    const s = variantState(v);
    state = { ...state, motif: s.motif, seed: s.seed, paper: s.paper, paperColor: s.paperColor, adjust: s.adjust };
    category = byId(state.motif).cat;
    if (v.motif) remember('motif', v.motif);
    $('variantsSheet').close();
    syncAll();
    update();
    toast(t('Вариант применён.'), { label: t('Отменить'), run: undo });
  }
  function bindVariants() {
    $('variantsBtn').onclick = openVariants;
    $('variantsClose').onclick = () => $('variantsSheet').close();
    $('variantsMore').onclick = () => { variantSeed += 7919; drawVariants(); };
    $('variantsSheet').addEventListener('close', () => { variantJob++; invalidate(); });
  }

  /* ---------- лист стикеров для печати (js/print.js) ---------- */
  /* печатаются наклейки: свои картинки, значки и эмодзи; надписи, карточки-плашки и рисунок нет */
  const printable = (l) => l.type !== 'text' && l.type !== 'ink' && !l.card && !!(l.img || l.emoji || l.vec);
  async function stickerSheet() {
    const list = state.layers.filter(printable);
    if (!list.length) return;
    setMore(false);
    toast(t('Собираю лист стикеров…'));
    try {
      const maxSize = Math.max(...list.map((l) => Number(l.size) || 0.2));
      const seen = new Set();
      const arts = [];
      for (const l of list) {
        const key = [l.img, l.emoji, l.vec, l.color, l.die, l.dieColor, l.fx && l.fx.id].join('|');
        if (seen.has(key)) continue;
        seen.add(key);
        const art = Print.trim(Render.layerThumb({ ...l, shadow: 'none', opacity: 1 }, assets, 800));
        if (art) arts.push({ img: art, rel: 0.6 + (0.6 * (Number(l.size) || 0.2)) / maxSize });
      }
      if (!arts.length) throw new Error('empty');
      const { canvas: sheet, count } = Print.stickerSheet(arts);
      const blob = await new Promise((r) => sheet.toBlob(r, 'image/png'));
      const how = await deliver([blob], [`lunajour-stickers-${Date.now()}.png`]);
      if (how !== 'cancelled') toast(`${t('Лист готов, стикеров на нём')}: ${count}. ${t('Печать A4 без масштабирования.')}`);
    } catch {
      toast(t('Не получилось собрать лист стикеров.'));
    }
  }
  /* что в меню «⋯» зависит от карточки */
  function syncMoreExtras() {
    const edit = phase === 'edit';
    $('variantsBtn').parentElement.hidden = !edit;
    $('stickerSheetBox').hidden = !edit || !state.layers.some(printable);
  }

  /* ---------- «Сделать роликом»: карточка уходит в ролик (влог) ---------- */
  /* Карточка — картинка, а всё, что двигается (музыка, появление надписей, движение фото, видео внутри фигур),
     делается в ролике. Фото карточки становятся клипами, её оформление — карточкой на клипах.
     У коллажа фото в ячейках разные, поэтому он уходит одной готовой картинкой. */
  const extOf = (type) => (/webm/.test(type) ? 'webm' : /quicktime/.test(type) ? 'mov' : /video/.test(type) ? 'mp4' : /png/.test(type) ? 'png' : 'jpg');
  async function slotFile(sl, k) {
    const src = sl.src;
    if (src.blob) return src.blob instanceof File ? src.blob : new File([src.blob], `photo-${k + 1}.${extOf(src.blob.type || '')}`, { type: src.blob.type || 'image/jpeg' });
    /* пример или кадр камеры: снимаем картинку с него */
    const c = canvas(src.sw, src.sh);
    c.getContext('2d').drawImage(src.el, 0, 0, src.sw, src.sh);
    return new File([await jpegOf(c, 0.92)], `photo-${k + 1}.jpg`, { type: 'image/jpeg' });
  }
  async function makeVideo() {
    if (phase !== 'edit' || !window.Vlog) return;
    setMore(false);
    try {
      if (state.adjust && state.adjust.lut) await Render.loadLut(state.adjust.lut);
      let files;
      let cardState = null;
      if (collageTpl()) {
        const blob = await Export.cardBlob(state, slots, assets);
        files = [new File([blob], 'card.png', { type: 'image/png' })];
      } else {
        const items = series && series.items.length > 1 ? (series.items[series.i] = slots[0], series.items) : slots.slice(0, 1);
        files = [];
        for (let k = 0; k < items.length; k++) if (items[k] && items[k].src) files.push(await slotFile(items[k], k));
        cardState = styleState(true);
      }
      if (!files.length) return;
      clearTimeout(draftTimer);
      await writeDraft();
      const title = state.note.title === SAMPLE_TITLE ? '' : state.note.title;
      /* свои картинки-стикеры едут вместе с карточкой */
      const stickers = cardState ? [...new Set(cardState.layers.filter((l) => l.img).map((l) => l.img))].map((id) => [id, assets.stickerBlobs[id]]).filter(([, b]) => b) : [];
      openVlog({ start: { files, card: cardState, stickers, ratio: state.ratio, name: title } });
    } catch {
      toast(t('Не получилось сделать ролик из этой карточки.'));
    }
  }
  /* видео в карточку не встаёт: оно открывается в ролике, а оформление карточки едет с ним */
  function videoToVlog(files) {
    const edit = phase === 'edit';
    if (edit) { clearTimeout(draftTimer); writeDraft(); }
    openVlog({ start: { files: [...files], card: edit ? styleState() : null, ratio: edit ? state.ratio : null } });
  }

  /* ---------- главный экран и «Мои работы» ---------- */
  /* На главный экран: карточка остаётся черновиком, её можно продолжить с того же места. */
  async function goHome() {
    setMore(false);
    setTab('');
    if (phase === 'edit') {
      clearTimeout(draftTimer);
      await writeDraft();
    }
    series = null;
    slots = [];
    spare = [];
    state = { ...defaults(), ratio: state.ratio };
    selectedLayer = -1;
    setPhase('shoot');
    setCollage('');
    resetHistory();
    resetSlots();
    syncAll();
    const draft = await currentDraft();
    if (draft) showResume(draft);
  }
  function workRow(thumb, name, meta, label, run) {
    const row = document.createElement('div');
    row.className = 'work-row';
    const img = document.createElement(thumb ? 'img' : 'i');
    if (thumb) { img.src = thumb; img.alt = ''; }
    const text = document.createElement('div');
    text.className = 'work-text';
    const b = document.createElement('b');
    b.textContent = name;
    const m = document.createElement('span');
    m.textContent = meta;
    text.append(b, m);
    const go = document.createElement('button');
    go.type = 'button';
    go.className = 'btn small';
    go.textContent = label;
    go.onclick = run;
    row.append(img, text, go);
    return row;
  }
  const clipsWord = (n) => {
    const a = n % 10, b = n % 100;
    if (I18n.lang === 'en') return `${n} ${n === 1 ? 'clip' : 'clips'}`;
    return `${n} ${a === 1 && b !== 11 ? 'клип' : a >= 2 && a <= 4 && (b < 12 || b > 14) ? 'клипа' : 'клипов'}`;
  };
  async function openWorks() {
    setMore(false);
    const box = $('worksCard');
    box.replaceChildren();
    if (phase === 'edit') { clearTimeout(draftTimer); await writeDraft(); }
    const fmtDay = (ms) => new Date(ms).toLocaleDateString(I18n.lang === 'en' ? 'en-GB' : 'ru-RU', { day: 'numeric', month: 'long' });
    cardsIndex.forEach((c) => {
      const open = phase === 'edit' && c.id === state.cid;
      const row = workRow(c.thumb, c.title || t('Карточка'), open ? t('Открыта сейчас') : fmtDay(c.updated), open ? t('Вернуться') : t('Открыть'), () => {
        $('worksSheet').close();
        if (!open) openCard(c.id);
      });
      /* удалить можно любую, кроме открытой: второе нажатие подтверждает */
      if (!open) {
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'btn small';
        del.textContent = '×';
        del.title = t('Удалить карточку');
        del.setAttribute('aria-label', `${t('Удалить карточку')}: ${c.title || fmtDay(c.updated)}`);
        del.onclick = async () => {
          if (!del.dataset.armed) { del.dataset.armed = '1'; del.textContent = t('Точно?'); setTimeout(() => { if (del.isConnected) { delete del.dataset.armed; del.textContent = '×'; } }, 3000); return; }
          await deleteCard(c.id);
          row.remove();
          $('worksCardEmpty').hidden = cardsIndex.length > 0;
        };
        row.append(del);
      }
      box.append(row);
    });
    $('worksCardEmpty').hidden = cardsIndex.length > 0;
    const list = $('worksVlogs');
    list.replaceChildren();
    const vlogs = window.Vlog ? await window.Vlog.list() : [];
    vlogs.filter((x) => x.clips).forEach((x) => {
      const when = x.updated ? new Date(x.updated).toLocaleDateString(I18n.lang === 'en' ? 'en-GB' : 'ru-RU', { day: 'numeric', month: 'long' }) : '';
      list.append(workRow(x.thumb || '', x.name, [clipsWord(x.clips || 0), when].filter(Boolean).join(' · '), t('Открыть'), () => {
        $('worksSheet').close();
        openVlog({ project: x.id });
      }));
    });
    $('worksVlogsEmpty').hidden = list.children.length > 0;
    $('worksSheet').showModal();
  }
  /* открыть карточку из «Моих работ» или дневника; открытая сейчас сначала записывается */
  async function openCard(id) {
    const d = await Store.get(cardKey(id));
    if (!d || !d.slots) { toast(t('Эта карточка не нашлась на устройстве.')); return; }
    if (phase === 'edit') { clearTimeout(draftTimer); await writeDraft(); }
    $('resumeCard').hidden = true;
    Camera.stop();
    restoreDraft(d).catch(() => toast(t('Карточка не открылась.')));
  }
  async function deleteCard(id) {
    await Store.del(cardKey(id));
    cardsIndex = cardsIndex.filter((x) => x.id !== id);
    await Store.set('cards', cardsIndex);
    if ((await Store.get('currentCard')) === id) await Store.del('currentCard');
  }
  function bindHome() {
    $('homeBtn').onclick = goHome;
    $('homeVideo').onclick = () => openVlog({ fresh: true });
    $('homeWorks').onclick = openWorks;
    $('homeJournal').onclick = openJournal;
    $('worksBtn').onclick = openWorks;
    $('worksClose').onclick = () => $('worksSheet').close();
    $('worksNewVideo').onclick = () => { $('worksSheet').close(); openVlog({ fresh: true }); };
    $('worksJournal').onclick = () => { $('worksSheet').close(); openJournal(); };
  }

  /* ---------- как у приложения на телефоне: кнопка «Назад», клавиатура, запись ---------- */
  /* Системная «Назад» (Android, жест назад, кнопка браузера) закрывает по очереди: окно, меню, ролик, панель,
     полный экран, карточку. Для этого в истории браузера всегда лежит одна лишняя запись: «Назад» съедает её,
     мы закрываем верхнее и кладём запись снова. Если закрывать нечего (главный экран), запись не возвращается,
     и следующее «Назад» выходит из приложения, как везде. Любое касание кладёт её обратно. */
  let backArmed = false;
  function armBack() {
    if (backArmed) return;
    backArmed = true;
    try { history.pushState({ lunajour: true }, ''); } catch { backArmed = false; }
  }
  function handleBack() {
    const dialogs = [...document.querySelectorAll('dialog[open]')];
    if (dialogs.length) { dialogs[dialogs.length - 1].close(); return true; }
    if (!$('keysSheet').hidden) { $('keysClose').click(); return true; }
    if (!$('moreMenu').hidden) { setMore(false); return true; }
    if (window.Vlog && window.Vlog.isOpen) { window.Vlog.back(); return true; }
    const app = document.querySelector('.app');
    if (app.classList.contains('view')) { $('expandCard').click(); return true; }
    if (tab) { closeTool(true); return true; }
    if (phase === 'edit') { goHome(); return true; }
    /* камера на главном экране: выключаем её, а не выходим */
    if (Camera.active) { Camera.stop(); resetSlots(); syncStarter(); return true; }
    return false;
  }
  function bindBack() {
    window.addEventListener('popstate', () => {
      backArmed = false;
      if (handleBack()) armBack();
    });
    document.addEventListener('pointerdown', armBack, true);
    document.addEventListener('keydown', armBack, true);
  }

  /* Клавиатура на телефоне выезжает поверх нижней панели: поднимаем панель над ней, чтобы было видно, что печатаешь.
     Высоту клавиатуры даёт visualViewport: видимая часть экрана становится ниже окна. */
  const typing = (el) => !!el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'button', 'file', 'color'].includes(el.type)) || el.isContentEditable);
  function syncKeyboard() {
    const vv = window.visualViewport;
    const kb = vv ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) : 0;
    const on = kb > 80 && typing(document.activeElement);
    const root = document.documentElement;
    root.style.setProperty('--kb', `${on ? kb : 0}px`);
    root.classList.toggle('kb', on);
    if (on) document.activeElement.scrollIntoView({ block: 'nearest' });
  }
  function bindKeyboard() {
    const vv = window.visualViewport;
    if (!vv) return;
    vv.addEventListener('resize', syncKeyboard);
    vv.addEventListener('scroll', syncKeyboard);
    document.addEventListener('focusin', () => setTimeout(syncKeyboard, 250));
    document.addEventListener('focusout', () => setTimeout(syncKeyboard, 50));
  }

  /* Файлы из «Поделиться» галереи: service worker сложил их в кэш и открыл приложение с ?shared.
     Фото открываются карточкой (несколько — серией), видео — в ролике. */
  async function takeShared() {
    if (!/[?&]shared=/.test(location.search) || !window.caches) return;
    try { history.replaceState(null, '', location.pathname); } catch { /* адрес просто останется */ }
    try {
      const cache = await caches.open('lunajour-share');
      const files = [];
      for (const req of await cache.keys()) {
        const res = await cache.match(req);
        if (res) {
          const blob = await res.blob();
          files.push(new File([blob], decodeURIComponent(res.headers.get('X-Name') || 'shared'), { type: blob.type || res.headers.get('Content-Type') || '' }));
        }
        await cache.delete(req);
      }
      if (!files.length) return;
      $('resumeCard').hidden = true;
      handleFiles(files);
    } catch {
      toast(t('Файлы из «Поделиться» не открылись. Выбери их в приложении.'));
    }
  }

  /* ---------- свои шрифты (js/fonts.js) ---------- */
  /* куда встанет шрифт после загрузки: подпись или выбранная надпись */
  let fontTarget = '';
  function pickFont(target) {
    fontTarget = target;
    $('fileFont').click();
  }
  async function addFont(file) {
    if (!file) return;
    try {
      const f = await MyFonts.add(file);
      if (fontTarget === 'note') { state.note.font = f.id; syncSlotCount(); update(); }
      else if (fontTarget === 'layer' && layerAt(selectedLayer)) editLayer({ font: f.id });
      toast(`${t('Шрифт добавлен')}: ${f.name}. ${t('Он есть везде, где выбирают шрифт.')}`);
    } catch {
      toast(t('Этот файл не открылся как шрифт. Нужен TTF, OTF или WOFF.'));
    }
    fontTarget = '';
  }
  function syncMyFonts() {
    const box = $('myFontsList');
    box.replaceChildren();
    MyFonts.list().forEach((f) => {
      const row = workRow('', f.name, t('Свой шрифт'), t('Удалить'), () => MyFonts.remove(f.id));
      row.querySelector('b').style.fontFamily = f.css;
      box.append(row);
    });
  }
  function bindFonts() {
    $('fileFont').onchange = (e) => { addFont(e.target.files[0]); e.target.value = ''; };
    $('myFontAdd').onclick = () => pickFont('');
    window.addEventListener('fonts-change', () => {
      clearMasks();
      syncNote();
      syncLayerTools();
      syncMyFonts();
      if ($('brandSheet').open) syncBrand();
      invalidate();
    });
    MyFonts.load().catch(() => {});
  }

  /* лёгкая отдача пальцу: прилипание, смена раздела. На iPhone браузер вибрацию не даёт, там просто тихо */
  window.tick = (ms = 8) => { try { if (navigator.vibrate && matchMedia('(pointer: coarse)').matches) navigator.vibrate(ms); } catch { /* без вибрации */ } };

  /* ---------- резервная копия всего одним файлом (js/backup.js) ---------- */
  const BACKUP_AT = 'lunajour-backup-at';
  const localKeys = () => {
    const out = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.startsWith('lunajour') || k.startsWith('vlog-'))) out[k] = localStorage.getItem(k);
      }
    } catch { /* без настроек */ }
    return out;
  };
  const sizeText = (b) => (b >= 1073741824 ? `${(b / 1073741824).toFixed(1)} ${t('ГБ')}` : b >= 1048576 ? `${(b / 1048576).toFixed(1)} ${t('МБ')}` : `${Math.max(1, Math.round(b / 1024))} ${t('КБ')}`);
  let backupFound = null;
  const longDate = (ms) => new Date(ms).toLocaleDateString(I18n.lang === 'en' ? 'en-GB' : 'ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/\s*г\.$/, '');
  function syncBackup() {
    let last = 0;
    try { last = Number(localStorage.getItem(BACKUP_AT)) || 0; } catch { /* нет памяти */ }
    $('backupLast').textContent = last
      ? `${t('Последняя копия')}: ${longDate(last)}.`
      : t('Копии ещё не было. Всё хранится только в этом браузере: очистка памяти или новый телефон сотрут работу.');
    $('backupFound').hidden = !backupFound;
  }
  function openBackup() {
    setMore(false);
    backupFound = null;
    $('backupStatus').textContent = '';
    syncBackup();
    $('backupSheet').showModal();
  }
  async function saveBackup() {
    const btn = $('backupSave');
    btn.disabled = true;
    $('backupStatus').textContent = t('Собираю копию…');
    try {
      /* черновик открытой карточки сначала записываем, чтобы в копию попало последнее */
      if (phase === 'edit') { clearTimeout(draftTimer); await writeDraft(); }
      const entries = [];
      for (const key of await Store.keys()) entries.push([key, await Store.get(key)]);
      const blob = Backup.pack(entries, localKeys());
      const name = `lunajour-${today()}.${Backup.EXT}`;
      const how = await deliver([blob], [name]);
      if (how !== 'cancelled') {
        try { localStorage.setItem(BACKUP_AT, String(Date.now())); } catch { /* дата не запомнится */ }
        $('backupStatus').textContent = `${t('Копия сохранена')}: ${name}, ${sizeText(blob.size)}.`;
      } else $('backupStatus').textContent = '';
      syncBackup();
    } catch {
      $('backupStatus').textContent = t('Не получилось собрать копию.');
    }
    btn.disabled = false;
  }
  async function readBackup(file) {
    if (!file) return;
    $('backupStatus').textContent = t('Читаю файл…');
    try {
      backupFound = await Backup.unpack(file);
      const s = Backup.summary(backupFound.entries);
      const when = backupFound.at ? longDate(backupFound.at) : '';
      const parts = [
        s.cards && `${t('карточек')}: ${s.cards}`,
        s.vlogs && `${t('роликов')}: ${s.vlogs}`,
        s.journal && `${t('карточек в дневнике')}: ${s.journal}`,
        s.styles && `${t('стилей')}: ${s.styles}`,
        s.sounds && `${t('звуков')}: ${s.sounds}`,
        s.fonts && `${t('шрифтов')}: ${s.fonts}`,
      ].filter(Boolean);
      $('backupWhat').textContent = `${t('Копия')}${when ? ` ${t('от')} ${when}` : ''}: ${parts.join(', ') || t('почти пустая')}.`;
      $('backupStatus').textContent = '';
    } catch {
      backupFound = null;
      $('backupStatus').textContent = t('Это не резервная копия Lunajour или файл обрезан.');
    }
    syncBackup();
  }
  async function applyBackup() {
    const btn = $('backupApply');
    /* второе нажатие подтверждает: замена стирает то, что сейчас на устройстве */
    if (!btn.dataset.armed) {
      btn.dataset.armed = '1';
      btn.textContent = t('Точно заменить? Нажми ещё раз');
      btn.classList.add('danger');
      setTimeout(() => { delete btn.dataset.armed; btn.textContent = t('Заменить всё на копию'); btn.classList.remove('danger'); }, 4000);
      return;
    }
    if (!backupFound) return;
    btn.disabled = true;
    $('backupStatus').textContent = t('Восстанавливаю…');
    clearTimeout(draftTimer);
    try {
      if (!(await Store.clear())) throw new Error('clear');
      for (const [key, value] of backupFound.entries) {
        if (!(await Store.set(key, value))) throw new Error('set');
      }
      try { Object.entries(backupFound.local).forEach(([k, v]) => localStorage.setItem(k, v)); } catch { /* настройки не вернутся */ }
      $('backupStatus').textContent = t('Готово. Приложение перезапускается…');
      setTimeout(() => location.reload(), 600);
    } catch {
      btn.disabled = false;
      $('backupStatus').textContent = t('Не всё восстановилось: в браузере не хватило места. Освободи место и попробуй снова.');
    }
  }
  function bindBackup() {
    $('backupBtn').onclick = openBackup;
    $('backupClose').onclick = () => $('backupSheet').close();
    $('backupSave').onclick = saveBackup;
    $('backupOpen').onclick = () => $('fileBackup').click();
    $('fileBackup').onchange = (e) => { readBackup(e.target.files[0]); e.target.value = ''; };
    $('backupApply').onclick = applyBackup;
  }

  /* ---------- данные не стираются, обновления видны, ошибки записываются ---------- */
  /* Браузер вправе сам удалить данные сайта, когда на телефоне мало места. Просим так не делать сразу при запуске. */
  function keepData() {
    try {
      if (navigator.storage && navigator.storage.persist) navigator.storage.persisted().then((ok) => ok || navigator.storage.persist()).catch(() => {});
    } catch { /* старый браузер: просто без просьбы */ }
  }

  /* Вышло обновление: build.mjs кладёт номер выкладки в version.txt. Сверяем при запуске и при возвращении в приложение. */
  let appVersion = '';
  let updateShown = false;
  async function checkUpdate() {
    /* на компьютере разработчика номера выкладки нет: он появляется только в сборке для сайта */
    if (updateShown || ['localhost', '127.0.0.1'].includes(location.hostname)) return;
    try {
      const res = await fetch(`version.txt?${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      const v = (await res.text()).trim();
      if (!/^\d+$/.test(v)) return;
      if (!appVersion) { appVersion = v; return; }
      if (v === appVersion) return;
      updateShown = true;
      toast(t('Вышло обновление Lunajour.'), { label: t('Перезапустить'), run: async () => { clearTimeout(draftTimer); await writeDraft().catch(() => {}); location.reload(); } });
      clearTimeout(toastTimer);
    } catch { /* нет сети: проверим в другой раз */ }
  }

  /* Ошибки пишутся только на устройстве (последние 30). «Сообщить о проблеме» сохраняет отчёт файлом,
     его можно отправить разработчику. Сам по себе отчёт никуда не уходит. */
  const ERR_KEY = 'lunajour-errors';
  function logError(message, stack) {
    try {
      const list = JSON.parse(localStorage.getItem(ERR_KEY) || '[]');
      const where = `${phase}${tab ? `/${tab}` : ''}${window.Vlog && window.Vlog.isOpen ? '/vlog' : ''}`;
      list.push({ at: new Date().toISOString(), where, message: String(message || '').slice(0, 300), stack: String(stack || '').split('\n').slice(0, 6).join('\n') });
      localStorage.setItem(ERR_KEY, JSON.stringify(list.slice(-30)));
    } catch { /* без памяти браузера */ }
  }
  async function saveReport() {
    setMore(false);
    let errors = [];
    try { errors = JSON.parse(localStorage.getItem(ERR_KEY) || '[]'); } catch { /* нет записей */ }
    let space = '';
    try {
      const e = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate() : null;
      if (e) space = `${Math.round((e.usage || 0) / 1048576)} / ${Math.round((e.quota || 0) / 1048576)} MB`;
    } catch { /* неизвестно */ }
    const persisted = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted().catch(() => null) : null;
    const vlogs = window.Vlog ? await window.Vlog.list().catch(() => []) : [];
    const lines = [
      'Lunajour — отчёт о проблеме',
      `Дата: ${new Date().toISOString()}`,
      `Версия: ${appVersion || 'локальная'}`,
      `Браузер: ${navigator.userAgent}`,
      `Экран: ${screen.width}×${screen.height}, окно ${innerWidth}×${innerHeight}, плотность ${devicePixelRatio}`,
      `Язык: ${I18n.lang}, тема: ${document.documentElement.dataset.theme || 'dark'}, установлено: ${matchMedia('(display-mode: standalone)').matches ? 'да' : 'нет'}`,
      `Память: ${space || 'неизвестно'}, защищена от очистки: ${persisted == null ? 'неизвестно' : persisted ? 'да' : 'нет'}`,
      `Карточек: ${cardsIndex.length}, роликов: ${vlogs.filter((x) => x.clips).length}, в дневнике: ${journal.length}`,
      `Сейчас: ${phase}${tab ? `/${tab}` : ''}`,
      '',
      errors.length ? `Ошибки (${errors.length}):` : 'Ошибок не записано.',
      ...errors.map((e) => `— ${e.at} [${e.where}] ${e.message}${e.stack ? `\n${e.stack.replace(/^/gm, '    ')}` : ''}`),
      '',
      'Что случилось (допиши своими словами):',
      '',
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
    const how = await deliver([blob], [`lunajour-report-${today()}.txt`]);
    if (how !== 'cancelled') toast(t('Отчёт сохранён. Допиши в нём, что случилось, и отправь разработчику.'));
  }
  function bindCare() {
    window.addEventListener('error', (e) => logError(e.message, e.error && e.error.stack));
    window.addEventListener('unhandledrejection', (e) => logError(e.reason && (e.reason.message || e.reason), e.reason && e.reason.stack));
    $('reportBtn').onclick = saveReport;
    keepData();
    checkUpdate();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(); });
    setInterval(() => { if (!document.hidden) checkUpdate(); }, 30 * 60 * 1000);
  }

  /* ---------- привязка событий ---------- */
  function bindEvents() {
    document.querySelectorAll('[data-bind]').forEach((el) => {
      el.addEventListener('input', () => {
        const value = el.type === 'checkbox' ? el.checked : el.type === 'range' ? Number(el.value) : el.value;
        setPath(el.dataset.bind, value);
        if (el.dataset.bind === 'note.mood') syncNote();
        if (el.dataset.bind.startsWith('scan.')) syncScan();
        if (el.dataset.bind === 'note.title' || el.dataset.bind === 'note.font' || el.dataset.bind === 'note.date') syncSlotCount();
      });
    });
    document.querySelectorAll('[data-seg]').forEach((seg) => {
      seg.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        setPath(seg.dataset.seg, b.dataset.v);
        markSeg(seg, b.dataset.v);
      });
    });

    $('langSeg').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      I18n.set(b.dataset.v);
      markSeg($('langSeg'), I18n.lang);
      collageThumbs.clear();
      buildPalette();
      syncAll();
    });

    $('tools').addEventListener('click', (e) => {
      const b = e.target.closest('[data-sec]');
      if (!b) return;
      /* разделы видны и при открытой панели: нажатие на другой переключает сразу, правки прошлого остаются,
         нажатие на открытый закрывает его (только на телефоне; на ПК правая панель всегда открыта). */
      const sec = SECTIONS.find((x) => x.id === b.dataset.sec);
      if (secOf(tab) === sec) return desktopDock() ? undefined : closeTool(true);
      const list = visibleTabs(sec);
      openTool(list.some(([id]) => id === lastTab[sec.id]) ? lastTab[sec.id] : list[0][0]);
    });
    $('toolDone').onclick = () => closeTool(true);
    $('toolCancel').onclick = () => closeTool(false);
    /* удерживай, чтобы увидеть фото без эффектов и сканера */
    const cmp = $('compareBtn');
    const cmpOn = (on) => { comparing = on; cmp.classList.toggle('primary', on || splitX != null); invalidate(); };
    /* короткое нажатие включает и выключает шторку, удержание показывает «до» целиком */
    let holdTimer = null;
    let held = false;
    cmp.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      held = false;
      holdTimer = setTimeout(() => { held = true; holdTimer = null; cmpOn(true); }, 260);
    });
    cmp.addEventListener('pointerup', () => {
      if (holdTimer) {
        clearTimeout(holdTimer);
        holdTimer = null;
        setSplit(splitX == null);
      } else if (held) cmpOn(false);
      held = false;
    });
    ['pointerleave', 'pointercancel'].forEach((ev) => cmp.addEventListener(ev, () => {
      clearTimeout(holdTimer);
      holdTimer = null;
      if (held) cmpOn(false);
      held = false;
    }));
    cmp.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && tab && !document.querySelector('.app').classList.contains('view')) {
        if (!desktopDock()) closeTool(true);
        else if (tab === 'styles') openTool(lastTab.color || 'color');
      }
    });
    $('modeSeg').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || busy || recording) return;
      if (b.dataset.v === 'vlog') openVlog();
      else setMode(b.dataset.v);
    });
    $('slotSeg').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      activeSlot = Number(b.dataset.v);
      syncSlotUI();
    });

    $('shutter').onclick = shutter;
    $('uploadBtn').onclick = () => $('filePhoto').click();
    $('startSample').onclick = goEdit;
    $('flipCam').onclick = () => {
      if (!Camera.active) return openCamera(Camera.start);
      if (!busy && !recording) openCamera(Camera.switchFacing);
    };
    $('zoomBtn').onclick = () => {
      const s = slots[boothIndex] || slots[0];
      s.zoom = s.zoom > 1.5 ? 1 : 2;
      $('zoomBtn').textContent = `${s.zoom}×`;
      invalidate();
    };
    $('torchBtn').onclick = async () => {
      const on = await Camera.toggleTorch().catch(() => false);
      $('torchBtn').classList.toggle('primary', on);
    };

    $('finish').onclick = () => {
      $('exportStatus').textContent = '';
      $('saveCard').textContent = t(phoneSave() ? 'Сохранить в «Фото»' : 'Сохранить карточку');
      syncSeries();
      const slidesN = carouselN();
      $('exportTitle').textContent = t('Сохранить или поделиться');
      $('shareCard').hidden = !canShareFiles();
      $('saveCard').hidden = false;
      if (slidesN > 1) {
        $('saveCard').textContent = `${t(phoneSave() ? 'Сохранить слайды в «Фото»' : 'Сохранить карусель')}: ${slidesN}`;
        $('shareCard').hidden = true;
        $('saveAll').hidden = true;
        $('shareAll').hidden = true;
      }
      /* выбирать не из чего (одна карточка, поделиться браузер не умеет): сохраняем сразу, без окна */
      if (slidesN < 2 && $('shareCard').hidden && $('saveAll').hidden) {
        $('saveCard').click();
        return;
      }
      $('exportSheet').showModal();
    };
    $('exportClose').onclick = () => $('exportSheet').close();
    $('saveCard').onclick = () => (carouselN() > 1 ? saveCarousel() : runExport(() => Export.cardBlob(state, slots, assets), 'card'));
    $('makeVideo').onclick = makeVideo;
    $('exportToVideo').onclick = () => { $('exportSheet').close(); makeVideo(); };
    $('shareCard').hidden = !(navigator.canShare && navigator.canShare({ files: [new File([''], 'a.png', { type: 'image/png' })] }));
    $('shareCard').onclick = shareCard;

    $('filePhoto').onchange = (e) => { handleFiles(e.target.files); e.target.value = ''; };
    $('fileBg').onchange = (e) => {
      if (e.target.files[0]) setBackground(e.target.files[0]).catch(() => toast(t('Эта картинка не открывается.')));
      e.target.value = '';
    };
    $('maskUpload').onclick = () => $('fileMask').click();
    $('fileMask').onchange = (e) => {
      if (e.target.files[0]) setMask(e.target.files[0]).catch(() => toast(t('Эта картинка не открывается.')));
      e.target.value = '';
    };

    $('cellUpload').onclick = () => $('filePhoto').click();
    $('cellShoot').onclick = () => {
      if (busy || recording) return;
      setPhase('shoot');
      openCamera(Camera.start).then((ok) => { if (!ok) syncStarter(); });
    };
    /* из «Подписи» в «Макет», где у шаблона свой текст или можно выбрать другой */
    $('noteOffGo').onclick = () => {
      document.querySelector('.panels').scrollTop = 0;
      setTab('collage');
      showHint('collage');
    };
    /* текст фраз живёт в «Подписи»: кнопка ведёт туда */
    $('collageText').onclick = () => {
      document.querySelector('.panels').scrollTop = 0;
      setTab('note');
      showHint('note');
    };
    $('cellClear').onclick = () => {
      if (!hasPhoto(slots[activeSlot])) return;
      bankBefore();
      slots[activeSlot] = newSlot(null);
      bankAfter();
      syncSlotUI();
      update();
      undoToast('Ячейка очищена.');
    };

    $('shuffle').onclick = () => {
      state.seed = Math.floor(Math.random() * 1e6);
      update();
    };
    $('slotZoom').oninput = (e) => setZoom(Number(e.target.value));
    ['x', 'y'].forEach((axis) => {
      $(axis === 'x' ? 'slotX' : 'slotY').oninput = (e) => {
        const s = slots[activeSlot];
        if (!s) return;
        s[axis] = Number(e.target.value);
        update();
      };
    });
    $('slotFlip').onclick = () => {
      const s = slots[activeSlot];
      if (s) { s.flip = !s.flip; update(); }
    };
    /* У отражённого снимка поворот идёт в обратную сторону, а на экране всегда по часовой. */
    $('slotTilt').oninput = (e) => {
      const s = slots[activeSlot];
      if (s) { s.tilt = Number(e.target.value); update(); }
    };
    $('slotTurn').onclick = () => {
      const s = slots[activeSlot];
      if (s) { s.turn = (s.turn + (s.flip ? 270 : 90)) % 360; update(); }
    };
    $('slotReset').onclick = () => {
      const s = slots[activeSlot];
      if (!s) return;
      Object.assign(s, { x: 0, y: 0, zoom: 1, turn: 0, tilt: 0 });
      syncSlotUI();
      update();
    };
    $('adjReset').onclick = () => {
      state.adjust = defaults().adjust;
      syncInputs();
      syncColor();
      update();
    };

    bindDrag();
    bindPieces();
    bindMarks();
    bindFx();
    bindScan();
    bindLayers();
    bindHistory();
    bindFullscreen();
    bindStrips();
    bindSliderReset();
    bindMore();
    bindSplit();
    bindPhotos();
    bindColor();
    bindLowRes();
    bindKeysSheet();
    bindSliding();
    bindLayerList();
    bindDraw();
    bindDesk();
    buildPalette();
  }

  /* ---------- разделы: пять снизу, внутри вкладки ---------- */
  /* Раздел — это задача («что я сейчас делаю»), вкладки внутри — её части. Сами панели прежние. */
  const SECTIONS = [
    { id: 'photo', name: 'Фото', tabs: [['photo', 'Кадр']] },
    { id: 'color', name: 'Цвет', tabs: [['color', 'Цвет']] },
    { id: 'fx', name: 'Эффекты', tabs: [['motif', 'Фигуры'], ['fx', 'Эффекты'], ['film', 'Блёстки и плёнка']] },
    { id: 'layout', name: 'Макет', tabs: [['collage', 'Коллаж'], ['paper', 'Бумага'], ['format', 'Формат']] },
    { id: 'text', name: 'Декор', tabs: [['note', 'Подпись'], ['layers', 'Стикеры и надписи'], ['draw', 'Рисунок']] },
  ];
  const lastTab = {};
  const secOf = (id) => SECTIONS.find((x) => x.tabs.some(([tb]) => tb === id));
  /* в коллаже фигур нет */
  const visibleTabs = (sec) => sec.tabs.filter(([id]) => !(id === 'motif' && collageTpl()));
  function tabEdited(id) {
    const d = defaults();
    const a = state.adjust || d.adjust;
    if (id === 'photo') {
      const s = slots[activeSlot];
      return !!(s && (Math.abs((s.zoom || 1) - 1) > 1e-3 || Math.abs(s.x || 0) > 1e-3 || Math.abs(s.y || 0) > 1e-3 || s.flip || s.turn || Math.abs(s.tilt || 0) > 1e-3));
    }
    if (id === 'color') {
      return !!(a.look || a.lut || ['b', 'c', 's', 'w', 't', 'sh', 'hl', 'f', 'v', 'k', 'cl', 'gl', 'ca', 'tsA', 'thA', 'stA'].some((k) => Number(a[k] || 0) !== Number(d.adjust[k] || 0)));
    }
    if (id === 'motif') return state.motif !== d.motif;
    if (id === 'fx') return !!(state.fx.id || state.fx2.id || (state.scan && state.scan.on));
    if (id === 'film') return !!(a.g || a.lkA || a.spA || a.fl || a.ds);
    if (id === 'collage') return !!state.collage;
    if (id === 'paper') return state.paperPos !== d.paperPos || state.paper !== d.paper || state.paperColor !== d.paperColor;
    if (id === 'format') return state.ratio !== d.ratio;
    if (id === 'note') {
      const n = state.note || d.note;
      return !!((n.title && n.title !== SAMPLE_TITLE) || n.place || n.showDate || n.moon || n.mood);
    }
    if (id === 'layers') return state.layers.some((l) => l.type !== 'ink');
    if (id === 'draw') return state.layers.some((l) => l.type === 'ink');
    return false;
  }
  function syncSecDots() {
    document.querySelectorAll('#tools [data-sec]').forEach((b) => {
      const sec = SECTIONS.find((x) => x.id === b.dataset.sec);
      b.classList.toggle('has-edit', !!sec && visibleTabs(sec).some(([id]) => tabEdited(id)));
    });
    document.querySelectorAll('#secTabs [data-tab]').forEach((b) => {
      b.classList.toggle('has-edit', tabEdited(b.dataset.tab));
    });
  }
  function syncSecTabs() {
    const sec = secOf(tab);
    document.querySelectorAll('#tools [data-sec]').forEach((b) => b.classList.toggle('on', !!sec && b.dataset.sec === sec.id));
    const box = $('secTabs');
    const list = sec ? visibleTabs(sec) : [];
    box.hidden = list.length < 2;
    box.replaceChildren();
    list.forEach(([id, name]) => {
      const b = chip(box, t(name), id === tab, () => {
        if (id === tab) return;
        document.querySelector('.panels').scrollTop = 0;
        setTab(id);
        showHint(id);
      });
      b.dataset.tab = id;
    });
    syncSecDots();
    /* открытая вкладка видна целиком, даже если ряд не помещается */
    const on = box.querySelector('.on');
    if (on) requestAnimationFrame(() => {
      const b = box.getBoundingClientRect();
      const r = on.getBoundingClientRect();
      /* если открытая вкладка видна и без прокрутки, ряд стоит в начале: первую вкладку не обрезает */
      const right = r.right - b.left + box.scrollLeft;
      if (right + 8 <= box.clientWidth) box.scrollLeft = 0;
      else if (r.right > b.right) box.scrollLeft += r.right - b.right + 8;
      else if (r.left < b.left) box.scrollLeft -= b.left - r.left + 8;
      syncStripFade(box);
    });
  }

  /* ---------- поиск функций: пишешь, что нужно, и сразу попадаешь в нужное место ---------- */
  /* [название, слова для поиска, куда, что подсветить, уточнение]. «Куда» — вкладка или особое место с «#». */
  const FIND = [
    ['Заменить фото', 'фото поменять другое галерея replace photo', 'photo', 'photoReplace'],
    ['Ещё фото с этой обработкой', 'серия добавить несколько фотодамп series more photos', 'photo', 'photoAdd'],
    ['Снять заново', 'камера переснять camera reshoot', 'photo', 'photoReshoot'],
    ['Кадрирование и масштаб', 'обрезать приблизить сдвинуть кадр crop zoom', 'photo', 'slotZoom'],
    ['Наклон горизонта', 'выпрямить повернуть tilt horizon rotate', 'photo', 'slotTilt'],
    ['Шаблоны цвета', 'фильтр пресет лут look filter preset polarr', 'color', 'lookGrid'],
    ['Яркость и контраст', 'свет тени света выцветание brightness contrast', 'color', 'adjB', 'light'],
    ['Насыщенность и теплота', 'цвет тёплый холодный оттенок saturation warmth', 'color', 'adjS', 'color'],
    ['Тонировка теней и светов', 'кино бирюза персик toning tint', 'color', 'adjTsA', 'tone'],
    ['Резкость и чёткость', 'резче мягче размыть sharpen clarity blur', 'color', 'adjK', 'detail'],
    ['Свечение', 'сияние glow', 'color', 'adjGl', 'detail'],
    ['Виньетка', 'края темнее vignette', 'color', 'adjV', 'detail'],
    ['Загрузить LUT', 'cube таблица lut photoshop lightroom', 'color', 'lookCube'],
    ['Эффекты', 'глитч буквы точки ascii пиксели слова glitch effects', 'fx', 'fxCats'],
    ['Рисунок и дудлы', 'рисовать кисть обвести обводка дудл цветочки искры сердечки текст вдоль линии draw doodle brush', 'draw', 'drawBrush'],
    ['Сканер', 'рамки распознавание камера наблюдения досье scanner', 'fx', 'fxCats', 'scan'],
    ['Блёстки', 'искры звёздочки сердечки боке пыль sparkles glitter', 'film', 'adjSp'],
    ['Засветка', 'плёнка свет пятно light leak', 'film', 'adjLk'],
    ['Вспышка мыльницы', 'вспышка мыльница y2k flash', 'film', 'adjFl'],
    ['Дата в углу', 'дата штамп мыльница цифры date stamp', 'film', 'stampType'],
    ['Зерно', 'плёнка шум grain noise', 'film', 'adjG'],
    ['Фигуры', 'звёзды сердечки вырезы формы дырки shapes', 'motif', null],
    ['Коллаж', 'сетка шаблон несколько фото фотобудка полароид collage', 'collage', null],
    ['Бумага и фон', 'фон текстура цвет бумаги paper background', 'paper', null],
    ['Размер карточки', 'формат 9:16 4:5 1:1 сторис размер ratio size', 'format', 'ratioList'],
    ['Карусель', 'слайды панорама instagram carousel slides', 'format', 'carouselN'],
    ['Где лежит бумага', 'раскладка снизу сверху сбоку layout', 'format', 'paperPosGroup'],
    ['Подпись', 'текст заголовок место дата штамп настроение caption', 'note', 'noteTitle'],
    ['Шрифт подписи', 'шрифт буквы font', 'note', 'fontList'],
    ['Стикеры и эмодзи', 'наклейки эмодзи картинка значки stickers emoji', 'layers', null],
    ['Добавить надпись', 'текст надпись стикер text', 'layers', 'textAdd'],
    ['Своя картинка-стикер', 'картинка png вырезать фон sticker image', 'layers', 'stickerUpload'],
    ['Мой ник', 'ник подпись водяной знак автор handle watermark', '#brand', 'brandHandle'],
    ['Фирменные цвета', 'цвета бренд палитра brand colors', '#brand', 'brandColors'],
    ['План ленты', 'профиль сетка лента инстаграм feed grid', '#feed', null],
    ['Резервная копия', 'копия бэкап резервная перенести телефон сохранить всё backup restore transfer', '#backup', null],
    ['Мои работы', 'работы черновик ролики влоги проекты открыть главная works projects drafts home', '#works', null],
    ['Новый ролик', 'влог ролик видео монтаж клипы новый vlog video new', '#newvideo', null],
    ['Дневник по дням', 'дневник календарь месяц настроение итог journal diary calendar mood', '#journal', null],
    ['Зин для печати', 'зин книжечка печать a4 zine print booklet', '#journal', 'journalZine'],
    ['Итог месяца календарём', 'итог месяц календарь дамп recap month dump', '#journal', 'journalCollage'],
    ['Подобрать варианты', 'варианты случайно удиви идеи подобрать variants random ideas', '#variants', null],
    ['Лист стикеров для печати', 'печать наклейки стикеры вырезать print stickers sheet', '#more', 'stickerSheetBtn'],
    ['Фаза луны', 'луна фаза полнолуние moon phase', 'note', 'noteMoon'],
    ['Задание дня', 'задание идея что снять prompt daily idea', '#journal', 'journalPrompt'],
    ['Безопасные зоны', 'сторис reels tiktok кнопки обрезка safe zones', '#more', 'zoneSeg'],
    ['Мои стили', 'стиль сохранить оформление шаблон styles', '#styles', 'styleGrid'],
    ['Другое фото, то же оформление', 'новый снимок новое фото камера заменить new photo replace', 'photo', 'photoReplace'],
    ['Сбросить оформление', 'начать заново сбросить очистить reset', '#more', 'resetCard'],
    ['Язык', 'english русский language', '#more', 'langSeg'],
    ['Тема', 'светлая тёмная темная оформление light dark theme', '#more', 'themeSeg'],
    ['Сделать роликом', 'ролик видео анимация движение музыка шторка до после влог reel video music motion', '#video', null],
    ['Сравнить с исходным', 'до после сравнить шторка compare', '#el', 'compareBtn'],
    ['Сохранить', 'экспорт скачать сохранить поделиться save export share', '#save', null],
    ['Клавиши', 'горячие клавиши shortcuts keys', '#keys', null],
  ];
  const WHERE = { '#styles': 'Меню ⋯ → Эта карточка', '#backup': 'Меню ⋯', '#works': 'Главный экран', '#newvideo': 'Главный экран', '#brand': 'Меню ⋯ → Мой набор', '#feed': 'Меню ⋯', '#journal': 'Меню ⋯ → Дневник', '#variants': 'Меню ⋯', '#more': 'Меню ⋯', '#keys': 'Меню ⋯', '#video': 'Над карточкой', '#el': 'Справа над карточкой', '#save': 'Сохранить' };
  const placeOf = (where) => {
    if (WHERE[where]) return t(WHERE[where]);
    const sec = secOf(where);
    if (!sec) return '';
    const sub = sec.tabs.find(([id]) => id === where);
    return sec.tabs.length > 1 ? `${t(sec.name)} → ${t(sub[1])}` : t(sec.name);
  };
  const norm = (str) => String(str).toLowerCase().replace(/ё/g, 'е');
  let found = [];
  let foundSel = 0;
  function renderFind() {
    const words = norm($('searchInput').value).split(/\s+/).filter(Boolean);
    found = FIND.filter((e) => !(e[2] === 'motif' && collageTpl()))
      .filter((e) => {
        const hay = norm(`${t(e[0])} ${e[0]} ${e[1]}`);
        return words.every((w) => hay.includes(w));
      });
    foundSel = Math.min(foundSel, Math.max(0, found.length - 1));
    const list = $('searchList');
    list.replaceChildren();
    found.forEach((e, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'option');
      b.classList.toggle('on', i === foundSel);
      b.setAttribute('aria-selected', String(i === foundSel));
      const name = document.createElement('b');
      name.textContent = t(e[0]);
      const where = document.createElement('span');
      where.textContent = placeOf(e[2]);
      b.append(name, where);
      b.onclick = () => goFind(e);
      list.append(b);
    });
    if (!found.length) {
      const none = document.createElement('p');
      none.className = 'hint';
      none.textContent = t('Ничего не нашлось. Попробуй другое слово.');
      list.append(none);
    }
  }
  function openSearch() {
    setMore(false);
    $('searchInput').value = '';
    foundSel = 0;
    renderFind();
    $('searchSheet').showModal();
    $('searchInput').focus();
  }
  /* найденное место мягко подсвечивается */
  function flashEl(id) {
    setTimeout(() => {
      const el = $(id);
      if (!el) return;
      const target = el.closest('label, .group, .row') || el;
      target.scrollIntoView({ block: 'center', behavior: 'smooth' });
      target.classList.remove('found');
      void target.offsetWidth;
      target.classList.add('found');
      setTimeout(() => target.classList.remove('found'), 1900);
    }, 160);
  }
  function goFind([, , where, el, sub]) {
    $('searchSheet').close();
    const anywhere = ['#more', '#keys', '#brand', '#journal', '#works', '#newvideo', '#backup'].includes(where);
    if (!anywhere && phase !== 'edit') {
      toast(t('Сначала открой фото: «Галерея» или «Пример».'));
      return;
    }
    if (where === '#more') setMore(true);
    else if (where === '#brand') openBrand();
    else if (where === '#feed') openFeed();
    else if (where === '#journal') openJournal();
    else if (where === '#works') openWorks();
    else if (where === '#styles') { setMore(false); openTool('styles'); }
    else if (where === '#backup') openBackup();
    else if (where === '#newvideo') openVlog({ fresh: true });
    else if (where === '#variants') openVariants();
    else if (where === '#keys') $('keysBtn').click();
    else if (where === '#video') makeVideo();
    else if (where === '#save') $('finish').click();
    else if (where[0] !== '#') {
      if (where === 'color' && sub) adjSub = sub;
      if (where === 'fx') fxCat = sub === 'scan' ? 'scan' : fxCat === 'scan' ? 'all' : fxCat;
      if (tab === where) setTab(where);
      else openTool(where);
    }
    if (el) flashEl(el);
  }
  function bindSearch() {
    $('searchBtn').onclick = openSearch;
    $('searchInput').addEventListener('input', () => { foundSel = 0; renderFind(); });
    $('searchInput').addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        foundSel = (foundSel + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % Math.max(1, found.length);
        renderFind();
        const on = $('searchList').querySelector('.on');
        if (on) on.scrollIntoView({ block: 'nearest' });
      }
      if (e.key === 'Enter' && found[foundSel]) {
        e.preventDefault();
        goFind(found[foundSel]);
      }
    });
    /* нажатие мимо окна закрывает его */
    $('searchSheet').addEventListener('click', (e) => { if (e.target === $('searchSheet')) $('searchSheet').close(); });
  }

  /* Открытый инструмент: панель с ✕ и ✓ вместо ряда инструментов. ✕ возвращает всё, как было до открытия. */
  let toolSnap = null;
  let comparing = false;
  function setTab(next) {
    if ((next || '') !== tab && $('panelTip')) $('panelTip').hidden = true;
    tab = next || '';
    const app = document.querySelector('.app');
    app.classList.toggle('tool-open', !!tab);
    app.classList.toggle('tool-styles', tab === 'styles');
    if (!tab) app.classList.remove('dock-full');
    document.querySelectorAll('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== tab; });
    /* в «Рисунке» палец по карточке рисует, а не двигает фото */
    card.classList.toggle('drawing', tab === 'draw');
    if (tab === 'draw') syncDraw();
    const sec = secOf(tab);
    if (sec) lastTab[sec.id] = tab;
    syncSecTabs();
    const btn = sec && document.querySelector(`#tools [data-sec="${sec.id}"]`);
    /* панель вне разделов (мои стили из меню ⋯): заголовок по самой панели */
    $('toolTitle').textContent = btn ? btn.querySelector('span').textContent : tab === 'styles' ? t('Мои стили') : '';
    /* открытая вкладка всегда видна в полосе, даже если до неё надо было листать */
    if (btn) requestAnimationFrame(() => btn.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
    $('scanSub').hidden = !(scanOpen() && state.scan.on);
    if (!scanOpen()) unselect();
    syncGrab();
    if (tab === 'layers') syncLayerTools();
    if (tab === 'motif') syncMotifs();
    if (tab === 'collage') syncCollages();
    if (tab === 'styles') syncStyles();
    if (tab === 'note') syncNoteOff();
    if (tab === 'color') {
      /* миниатюрам шаблонов нужны все таблицы: подгружаем их, когда вкладку открыли */
      Render.LOOKS.forEach((l) => { if (l.adjust.lut) Render.loadLut(l.adjust.lut); });
      syncColor();
    }
    /* открытая вкладка: ряды встают на выбранное, давно знакомые подсказки сворачиваются в «?» */
    const openPanel = tab && document.querySelector(`[data-panel="${tab}"]`);
    if (openPanel) {
      openPanel.querySelectorAll('.thumbs').forEach((row) => keepInView(row, true));
      foldHints(openPanel);
      syncAllStripFades(openPanel);
    }
    if (tab === 'fx') syncFx();
    if (tab === 'film') syncColor();
    syncCtx();
    invalidate();
    /* панель открылась или закрылась: сообщение переезжает к её новому краю, а не висит посреди карточки */
    setTimeout(() => { if (!$('toast').hidden) placeToast($('toast')); }, 350);
  }
  function openTool(name) {
    toolSnap = JSON.stringify(state);
    document.querySelector('.panels').scrollTop = 0;
    setTab(name);
    showHint(name);
  }
  function closeTool(keep) {
    const now = JSON.stringify(state);
    const undone = !keep && toolSnap && toolSnap !== now ? now : null;
    if (undone) applySnap(toolSnap);
    toolSnap = null;
    setTab('');
    /* отмена не молчит: можно передумать */
    if (undone) toast(t('Изменения в разделе отменены.'), { label: t('Вернуть'), run: () => applySnap(undone) });
  }

  /* Подсказка при первом открытии инструмента, потом больше не показывается. */
  const HINTS = {
    scan: 'Выбери набор. Нажми на фото, чтобы добавить рамку, а нажатие на рамку откроет её меню.',
    fx: 'Можно наложить два эффекта: переключатель «Эффект 1 / Эффект 2» сверху.',
    layers: 'Стикер двигается пальцем или мышью. Маркеры меняют размер и поворот; на телефоне можно двумя пальцами.',
    collage: 'Нажми на ячейку коллажа, чтобы выбрать, куда встанет следующее фото.',
  };
  function showHint(name) {
    if (!HINTS[name]) return;
    /* про ячейки говорим, только когда коллаж правда выбран: у обычной карточки ячеек нет */
    if (name === 'collage' && !collageTpl()) return;
    try {
      const raw = JSON.parse(localStorage.getItem(TIPS_KEY) || '[]');
      const seen = Array.isArray(raw) ? raw : [];
      if (seen.includes(name)) return;
      localStorage.setItem(TIPS_KEY, JSON.stringify([...seen, name]));
    } catch { return; }
    /* подсказка встаёт строкой над настройками открытой панели, а не всплывает поверх карточки */
    if (!tab) return toast(t(HINTS[name]));
    $('panelTip').querySelector('span').textContent = t(HINTS[name]);
    $('panelTip').hidden = false;
  }

  function syncAll() {
    syncMotion();
    syncSign();
    syncFx();
    syncColor();
    syncStyles();
    syncScan();
    syncStickers();
    syncInputs();
    syncMotifs();
    syncPaper();
    syncNote();
    syncRatios();
    syncKind();
    syncSlotUI();
    sizeCanvas();
  }

  /* Шрифты приезжают позже первого кадра, поэтому слова перерисовываем после их загрузки. */
  function whenFontsReady() {
    const faces = [...WORD_FONTS.map((f) => `${f.weight} 40px ${f.css}`), '900 40px Unbounded', '400 40px "Yeseva One"', '700 40px Caveat', '600 40px "Golos Text"', '500 40px "JetBrains Mono"'];
    Promise.all(faces.map((f) => document.fonts.load(f, 'Яя'))).catch(() => {}).then(() => {
      clearMasks();
      syncMotifs();
      invalidate();
    });
  }

  /* ---------- ползунки: значение, отметка «изменено» и кнопка «↺» ---------- */
  /* Значение по умолчанию: data-def у ползунка или то, что в новой карточке. */
  function sliderDef(el) {
    if (el.dataset.def != null) return el.dataset.def;
    if (el.dataset.bind) {
      const v = el.dataset.bind.split('.').reduce((o, k) => (o == null ? o : o[k]), defaults());
      if (v != null) return v;
    }
    return null;
  }
  function sliderText(el) {
    const v = Number(el.value);
    /* свой вид значения: размер в процентах, поворот в градусах */
    if (el.dataset.fmt === 'pct') return `${Math.round(v * 100)}%`;
    if (el.dataset.fmt === 'deg') return `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(Math.round(v))}°`;
    const min = Number(el.min);
    const max = Number(el.max);
    if (min >= 0 && max <= 1) return `${Math.round(v * 100)}%`;
    const step = Number(el.step) || 1;
    const digits = step >= 1 ? 0 : step >= 0.1 ? 1 : 2;
    const text = (min < 0 && v > 0 ? '+' : '') + v.toFixed(digits);
    return I18n.lang === 'ru' ? text.replace('.', ',') : text;
  }
  function paintRange(el) {
    if (!el) return;
    const min = Number(el.min) || 0;
    const max = Number(el.max) || 100;
    const pct = max > min ? ((Number(el.value) - min) / (max - min)) * 100 : 0;
    el.style.setProperty('--pct', `${Math.max(0, Math.min(100, pct)).toFixed(1)}%`);
  }
  function refreshSlider(lab) {
    const el = lab.querySelector('input[type="range"]');
    const head = lab.querySelector('.sl-head');
    if (!el || !head) return;
    paintRange(el);
    head.querySelector('.sl-val').textContent = sliderText(el);
    const def = sliderDef(el);
    const changed = def != null && Math.abs(Number(el.value) - Number(def)) > 1e-6;
    lab.classList.toggle('changed', changed);
    head.querySelector('.sl-reset').hidden = !changed;
  }
  function decorateSliders() {
    document.querySelectorAll('label.slider').forEach((lab) => {
      const el = lab.querySelector('input[type="range"]');
      if (!el || lab.querySelector('.sl-head')) return;
      const head = document.createElement('span');
      head.className = 'sl-head';
      const name = document.createElement('span');
      name.className = 'sl-name';
      [...lab.childNodes].forEach((n) => { if (n.nodeType === 3 && n.textContent.trim()) name.append(n); });
      const val = document.createElement('span');
      val.className = 'sl-val';
      const reset = document.createElement('button');
      reset.type = 'button';
      reset.className = 'sl-reset';
      reset.textContent = '↺';
      reset.title = 'Вернуть как было';
      reset.setAttribute('aria-label', 'Вернуть как было');
      reset.hidden = true;
      reset.addEventListener('click', (e) => {
        e.preventDefault();
        const def = sliderDef(el);
        if (def == null) return;
        el.value = def;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        refreshSlider(lab);
      });
      head.append(name, val, reset);
      lab.insertBefore(head, el);
    });
    /* значения меняются и из кода (шаблоны, отмена), поэтому видимые ползунки сверяются сами */
    document.addEventListener('input', (e) => {
      if (e.target && e.target.type === 'range') paintRange(e.target);
      const lab = e.target.closest && e.target.closest('label.slider');
      if (lab) refreshSlider(lab);
    });
    setInterval(() => {
      if (document.hidden) return;
      document.querySelectorAll('label.slider').forEach((lab) => { if (lab.offsetParent) refreshSlider(lab); });
      document.querySelectorAll('input[type="range"]').forEach((el) => { if (el.offsetParent && !el.closest('label.slider')) paintRange(el); });
    }, 400);
  }

  async function boot() {
    if (Collages.ready) await Collages.ready;
    prepHints();
    decorateSliders();
    I18n.capture();
    I18n.apply();
    markSeg($('langSeg'), I18n.lang);
    resetSlots();
    bindEvents();
    setTab('');
    Store.get('recent').then((r) => { if (r && typeof r === 'object') { recent = r; syncMotifs(); syncFx(); syncStickers(); } }).catch(() => {});
    Store.get('looks').then((list) => {
      if (!Array.isArray(list)) return;
      /* свои таблицы .cube хранятся вместе с шаблоном */
      list.forEach((l) => { if (l.lutData) Render.registerLut(l.lutId || l.adjust.lut, l.lutData); });
      myLooks = list;
      syncColor();
      invalidate();
    }).catch(() => {});
    bindBrand();
    bindFeed();
    bindJournal();
    bindVariants();
    bindSearch();
    syncPrompt();
    $('promptGo').onclick = () => { promptPending = Journal.promptFor(today()); $('shutter').click(); };
    $('stickerSheetBtn').onclick = stickerSheet;
    ['noteDate', 'noteMoon'].forEach((id) => $(id).addEventListener('input', syncMoonName));
    $('starterPick').onclick = () => $('uploadBtn').click();
    $('starterDrop').onclick = () => $('uploadBtn').click();
    $('starterCam').onclick = () => $('shutter').click();
    $('starterSample').onclick = () => $('startSample').click();
    bindHome();
    bindBack();
    bindFonts();
    bindBackup();
    bindCare();
    $('panelTipOk').onclick = () => { $('panelTip').hidden = true; };
    bindKeyboard();
    Store.get('styles').then((list) => { if (Array.isArray(list)) myStyles = list; syncStyles(); }).catch(() => syncStyles());
    Store.get('scanPresets').then((list) => { if (Array.isArray(list)) { userPresets = list; buildScanGrid(); syncScan(); } }).catch(() => {});
    markSeg($('modeSeg'), mode);
    syncAll();
    setPhase('shoot');
    requestAnimationFrame(loop);
    whenFontsReady();
    resetHistory();

    await loadCards().catch(() => {});
    const draft = await currentDraft();
    if (draft && phase === 'shoot') showResume(draft);
    takeShared();
    const local = ['localhost', '127.0.0.1'].includes(location.hostname);
    if ('serviceWorker' in navigator && !local) navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  boot();
})();
