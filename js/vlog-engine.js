/* Влог: файлы, кадр в момент t, воспроизведение со звуком и запись ролика.
   Один и тот же drawFrame рисует и просмотр, и кадры сохранённого ролика: что видно, то и выйдет. */
window.VlogEngine = (function () {
  const { Timeline, Store, Render } = window;
  /* больше трёх живых видео телефоны не любят: аппаратных декодеров мало, iOS начинает выгружать вкладку */
  /* текущий клип, следующий, второй клип перехода и видео в окне поверх кадра */
  const POOL = 4;
  const IMAGE_MAX = 1920;
  const THUMB_H = 96;
  const PRELOAD_MS = 1500;
  const DRIFT_MS = 180;

  const blobKey = (id) => `vlog-m-${id}`;
  const isMov = (blob) => blob.type === 'video/quicktime' || /\.(mov|qt)$/i.test(blob.name || '');
  /* MOV с айфона внутри обычный MP4: Chrome открывает его, если назвать тип иначе */
  const playable = (blob) => (isMov(blob) ? new Blob([blob], { type: 'video/mp4' }) : blob);

  /* ---------- звук: один контекст на просмотр и запись ---------- */
  /* Звук клипов идёт через общую шину clips: по ней слушаем, есть ли в клипе голос.
     Музыка идёт через duck: эта ступень приглушает музыку, пока звучит клип. */
  let ac = null;
  let master = null;
  let clips = null;
  let meter = null;
  let duckNode = null;
  let speakers = true;
  function audio() {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain();
      master.connect(ac.destination);
      clips = ac.createGain();
      clips.connect(master);
      meter = ac.createAnalyser();
      meter.fftSize = 1024;
      clips.connect(meter);
      duckNode = ac.createGain();
      duckNode.connect(master);
    }
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    return ac;
  }
  function muteSpeakers(off) {
    if (!master || speakers === !off) return;
    speakers = !off;
    if (off) master.disconnect(ac.destination);
    else master.connect(ac.destination);
  }

  /* ---------- файлы ---------- */
  const blobs = new Map();
  const images = new Map();
  async function blobOf(id) {
    if (blobs.has(id)) return blobs.get(id);
    const b = await Store.get(blobKey(id));
    if (b) blobs.set(id, b);
    return b || null;
  }

  function loadImage(blob) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad image')); };
      img.src = url;
    });
  }
  /* большие фото сразу уменьшаем: 12 Мп в памяти на каждый кадр не нужны */
  function shrink(img, max) {
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = Render.canvas(img.naturalWidth * k, img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c;
  }

  function videoEl(blob) {
    const el = document.createElement('video');
    el.playsInline = true;
    el.setAttribute('playsinline', '');
    el.preload = 'auto';
    el.src = URL.createObjectURL(playable(blob));
    return el;
  }
  const once = (el, name, ms = 15000) => new Promise((resolve, reject) => {
    const t = setTimeout(() => { el.removeEventListener(name, ok); reject(new Error(`${name} timeout`)); }, ms);
    function ok() { clearTimeout(t); resolve(); }
    el.addEventListener(name, ok, { once: true });
  });
  /* у роликов, снятых в браузере, длина бывает Infinity, пока не прыгнешь в конец */
  async function realDuration(el) {
    if (Number.isFinite(el.duration)) return el.duration;
    el.currentTime = 1e9;
    await once(el, 'durationchange', 5000).catch(() => {});
    const d = el.duration;
    el.currentTime = 0;
    return Number.isFinite(d) ? d : 5;
  }

  function thumbOf(source, w, h) {
    const th = Render.canvas(Math.max(1, Math.round((THUMB_H * w) / h)), THUMB_H);
    th.getContext('2d').drawImage(source, 0, 0, th.width, th.height);
    return th.toDataURL('image/jpeg', 0.7);
  }

  /* когда снято: дата из файла (EXIF у фото, mvhd у видео), иначе дата изменения файла */
  async function takenOf(file, kind) {
    let ms = 0;
    try {
      const head = new Uint8Array(await file.slice(0, 256 * 1024).arrayBuffer());
      ms = window.VlogData.takenFromBytes(head, kind);
      /* у видео с телефона сведения о ролике часто лежат в конце файла */
      if (!ms && kind === 'video' && file.size > 256 * 1024) {
        const tail = new Uint8Array(await file.slice(Math.max(256 * 1024, file.size - 2 * 1024 * 1024)).arrayBuffer());
        ms = window.VlogData.takenFromBytes(tail, kind);
      }
    } catch { ms = 0; }
    return ms || file.lastModified || 0;
  }

  /* новый файл: кладём в базу и узнаём размер, длину и картинку для ленты */
  async function importFile(file) {
    const video = file.type.startsWith('video/') || (!file.type.startsWith('image/') && /\.(mp4|m4v|mov|webm|mkv|3gp)$/i.test(file.name));
    const id = Timeline.uid();
    const m = { id, kind: video ? 'video' : 'image', name: file.name || '', w: 0, h: 0, dur: 0, thumb: '' };
    if (video) {
      const el = videoEl(file);
      el.muted = true;
      try {
        await once(el, 'loadeddata');
        m.dur = Math.round((await realDuration(el)) * 1000);
        m.w = el.videoWidth;
        m.h = el.videoHeight;
        el.currentTime = Math.min(0.2, m.dur / 2000);
        await once(el, 'seeked', 5000).catch(() => {});
        m.thumb = thumbOf(el, m.w, m.h);
      } finally {
        URL.revokeObjectURL(el.src);
        el.removeAttribute('src');
        el.load();
      }
      if (!m.w) throw new Error('no picture');
    } else {
      const img = await loadImage(file);
      const small = shrink(img, IMAGE_MAX);
      images.set(id, small);
      m.w = small.width;
      m.h = small.height;
      m.thumb = thumbOf(small, m.w, m.h);
    }
    m.taken = await takenOf(file, m.kind);
    /* файл не лёг в базу (чаще всего кончилось место): в этот раз клип работает, но после перезагрузки его не будет */
    if (!(await Store.set(blobKey(id), file))) m.unsaved = true;
    blobs.set(id, file);
    return m;
  }

  /* Картинка для ленты с нужного места видео: после «Разрезать» у каждой части своя.
     Помним в памяти; видео открываем по одному, чтобы телефон не тратил память на десяток плееров. */
  const frameThumbs = new Map();
  let thumbQueue = Promise.resolve();
  function frameThumb(id, ms) {
    const key = `${id}@${Math.round(ms / 100)}`;
    if (frameThumbs.has(key)) return frameThumbs.get(key);
    const job = thumbQueue.then(async () => {
      const blob = await blobOf(id);
      if (!blob) return '';
      const el = videoEl(blob);
      el.muted = true;
      try {
        await once(el, 'loadeddata', 8000);
        el.currentTime = Math.max(0, ms / 1000);
        await once(el, 'seeked', 5000).catch(() => {});
        return el.videoWidth ? thumbOf(el, el.videoWidth, el.videoHeight) : '';
      } catch { return ''; } finally {
        URL.revokeObjectURL(el.src);
        el.removeAttribute('src');
        el.load();
      }
    });
    thumbQueue = job.catch(() => '');
    frameThumbs.set(key, job);
    return job;
  }

  /* ещё раз положить файл в базу (в прошлый раз не хватило места); true — получилось */
  async function persist(id) {
    const b = blobs.get(id);
    return !!(b && (await Store.set(blobKey(id), b)));
  }
  /* файл есть в памяти вкладки или в базе */
  const inMemory = (id) => blobs.has(id) || images.has(id);

  async function forget(id) {
    blobs.delete(id);
    images.delete(id);
    drop(id);
    await Store.del(blobKey(id));
  }

  /* ---------- живые видео: маленький пул, самые старые освобождаем ---------- */
  const pool = new Map();
  function drop(id) {
    const v = pool.get(id);
    if (!v) return;
    v.el.pause();
    if (v.node) v.node.disconnect();
    URL.revokeObjectURL(v.el.src);
    v.el.removeAttribute('src');
    v.el.load();
    pool.delete(id);
  }
  function video(id) {
    if (pool.has(id)) {
      const v = pool.get(id);
      pool.delete(id);
      pool.set(id, v);
      return v;
    }
    const blob = blobs.get(id);
    if (!blob) { blobOf(id).then((b) => b && changed()); return null; }
    while (pool.size >= POOL) drop(pool.keys().next().value);
    const el = videoEl(blob);
    const v = { el, node: null, gain: null, ready: false, want: -1 };
    el.addEventListener('loadeddata', () => { v.ready = true; changed(); });
    el.addEventListener('seeked', changed);
    /* звук клипа идёт через общий контекст: так его можно и слышать, и записать в ролик */
    try {
      const c = audio();
      v.node = c.createMediaElementSource(el);
      v.gain = c.createGain();
      v.node.connect(v.gain).connect(clips);
    } catch { el.muted = true; }
    pool.set(id, v);
    return v;
  }

  async function image(id) {
    if (images.has(id)) return images.get(id);
    const b = await blobOf(id);
    if (!b) return null;
    const small = shrink(await loadImage(b), IMAGE_MAX);
    images.set(id, small);
    return small;
  }

  /* перерисовать, когда видео докрутилось или файл подгрузился */
  let onChange = () => {};
  function changed() { if (!exporting) onChange(); }

  /* ---------- кадр ---------- */
  const FX_BASE = { id: '', color: '', text: '', font: '', style: '', amount: 1, seed: 1, boxes: [], mask: 'all', brush: [], brushSize: 1, live: true };
  /* встроенные шаблоны цвета и свои из редактора */
  const looks = () => [...Render.LOOKS, ...(Render.userLooks ? Render.userLooks() : [])];
  const lookOf = (id) => (id ? looks().find((l) => l.id === id) : null);
  /* два буфера: на стыке с переходом нужны оба кадра сразу */
  const bufs = [null, null];
  function buf(k, W, H) {
    let b = bufs[k];
    if (!b || b.c.width !== W || b.c.height !== H) {
      const c = Render.canvas(W, H);
      b = { c, x: c.getContext('2d', { willReadFrequently: true }) };
      bufs[k] = b;
    }
    return b;
  }

  /* ---------- кадр клипа: как вписан, сдвиг, масштаб и движение фото ---------- */
  /* c.fit: '' заполнить кадр (края обрезаются), 'blur' целиком на размытом фоне, 'black' целиком на чёрном.
     c.zoom от 1 до 4. c.x, c.y от -1 до 1: доля возможного сдвига, поэтому в «заполнить» пустых краёв не бывает.
     c.move у фото: 'in' (по умолчанию, лёгкий наезд), 'out', 'left', 'right', 'up', 'down', 'none'. */
  const FITS = [
    { id: '', name: 'Заполнить' },
    { id: 'blur', name: 'Целиком, размытый фон' },
    { id: 'black', name: 'Целиком, чёрный фон' },
  ];
  const MOVES = [
    { id: 'none', name: 'Без движения' },
    { id: 'in', name: 'Приближение' },
    { id: 'out', name: 'Отдаление' },
    { id: 'left', name: 'Влево' },
    { id: 'right', name: 'Вправо' },
    { id: 'up', name: 'Вверх' },
    { id: 'down', name: 'Вниз' },
  ];
  const ZOOM_MAX = 4;
  const clamp1 = (v) => Math.max(-1, Math.min(1, v));
  /* у фото по умолчанию лёгкий наезд, у видео движения нет, пока его не выбрать */
  const moveOf = (clip) => (clip.kind === 'image' ? clip.move || 'in' : clip.move || 'none');

  /* где рисовать источник sw×sh в кадре W×H; into01 — доля показа клипа, для движения фото */
  function framing(clip, sw, sh, W, H, into01 = 0) {
    const fit = clip.fit === 'blur' || clip.fit === 'black';
    let zoom = Math.max(1, Math.min(ZOOM_MAX, clip.zoom || 1));
    let fx = clip.x || 0;
    let fy = clip.y || 0;
    const mv = moveOf(clip);
    const e = Math.max(0, Math.min(1, into01));
    if (mv === 'in') zoom *= 1 + 0.08 * e;
    else if (mv === 'out') zoom *= 1.08 - 0.08 * e;
    else if (mv !== 'none') {
      /* проезд: кадр чуть крупнее, чтобы было куда ехать, и едет от края до края */
      zoom *= 1.12;
      const d = (e - 0.5) * 1.8;
      if (mv === 'left') fx -= d;
      if (mv === 'right') fx += d;
      if (mv === 'up') fy -= d;
      if (mv === 'down') fy += d;
    }
    const k = (fit ? Math.min(W / sw, H / sh) : Math.max(W / sw, H / sh)) * zoom;
    const dw = sw * k;
    const dh = sh * k;
    const mx = Math.max(0, (dw - W) / 2);
    const my = Math.max(0, (dh - H) / 2);
    return { dx: (W - dw) / 2 + clamp1(fx) * mx, dy: (H - dh) / 2 + clamp1(fy) * my, dw, dh, mx, my, fit };
  }

  /* размытый фон: кадр сжимается до крошечного и растягивается обратно, так размытие дешёвое и на телефоне */
  const tiny = { c: null, mid: null };
  function blurBg(x, src, sw, sh, W, H) {
    const k = 36 / Math.max(sw, sh);
    const tw = Math.max(1, Math.round(sw * k));
    const th = Math.max(1, Math.round(sh * k));
    if (!tiny.c || tiny.c.width !== tw || tiny.c.height !== th) tiny.c = Render.canvas(tw, th);
    tiny.c.getContext('2d').drawImage(src, 0, 0, tw, th);
    const mw = Math.max(1, Math.round(W / 4));
    const mh = Math.max(1, Math.round(H / 4));
    if (!tiny.mid || tiny.mid.width !== mw || tiny.mid.height !== mh) tiny.mid = Render.canvas(mw, mh);
    const m = tiny.mid.getContext('2d');
    m.save();
    if ('filter' in m) m.filter = `blur(${Math.max(2, Math.round(mw / 60))}px)`;
    /* чуть крупнее кадра: у размытия по краям светлая кайма */
    const s = Math.max(mw / tw, mh / th) * 1.15;
    m.drawImage(tiny.c, (mw - tw * s) / 2, (mh - th * s) / 2, tw * s, th * s);
    m.restore();
    x.save();
    x.imageSmoothingEnabled = true;
    x.imageSmoothingQuality = 'high';
    x.drawImage(tiny.mid, 0, 0, W, H);
    x.fillStyle = 'rgba(0,0,0,.2)';
    x.fillRect(0, 0, W, H);
    x.restore();
  }

  function place(x, src, sw, sh, W, H, clip, into01) {
    const f = framing(clip, sw, sh, W, H, into01);
    if (clip.fit === 'blur') blurBg(x, src, sw, sh, W, H);
    x.drawImage(src, f.dx, f.dy, f.dw, f.dh);
  }

  /* source: что показать для клипа; false, если файл ещё не готов */
  function source(clip, local, seek) {
    if (clip.kind === 'image') {
      const img = images.get(clip.media);
      if (!img) { image(clip.media).then((r) => r && changed()).catch(() => {}); return null; }
      return { el: img, w: img.width, h: img.height };
    }
    if (exporting && overrides.has(clip.media)) return overrides.get(clip.media);
    const v = video(clip.media);
    if (!v || !v.ready) return null;
    /* пока идёт быстрая запись, видео ставит на место только она: просмотр не должен его перематывать */
    if (seek && !exporting) {
      const want = local / 1000;
      if (Math.abs(v.el.currentTime - want) > 0.04 && !v.el.seeking) v.el.currentTime = want;
    }
    return { el: v.el, w: v.el.videoWidth, h: v.el.videoHeight };
  }

  /* ---------- клип в карточке ---------- */
  /* clip.card: оформление карточки из редактора (бумага, фигуры, коллаж, эффекты, подпись).
     Клип становится фото этой карточки и играет внутри неё; в коллаже он стоит во всех ячейках.
     Своё фото-фон и свою фигуру-вырез стиль с собой не несёт, вместо них обычная бумага и без выреза. */
  const cardAssets = { stickers: {} };
  let quick = false;
  const cardCache = new WeakMap();
  /* фигура клипа (clip.shape: мотив, размер, плотность, бумага): вырез поверх кадра, как фигура в карточке.
     Без карточки клип кладётся в пустую карточку редактора; с карточкой фигура заменяет её фигуру. */
  const shapeOf = (clip) => (clip.shape && clip.shape.motif && clip.shape.motif !== 'none' ? clip.shape : null);
  /* макет клипа (clip.layout: коллаж, бумага, подпись): клип стоит во всех ячейках коллажа */
  const layoutOf = (clip) => (clip.layout && (clip.layout.collage || clip.layout.paper) ? clip.layout : null);
  const dressed = (clip) => !!(clip.card || shapeOf(clip) || layoutOf(clip));
  function cardOf(clip) {
    const shape = shapeOf(clip);
    const lay = layoutOf(clip);
    const hit = cardCache.get(clip);
    if (hit && hit.card === clip.card && hit.shape === shape && hit.lay === lay) return hit.s;
    let s = clip.card ? { ...clip.card } : { ...(window.CardDefaults ? window.CardDefaults() : {}), paperPos: 'photo' };
    if (shape) s = { ...s, ...shape };
    if (lay) {
      s = { ...s, collage: lay.collage || '', paper: lay.paper || s.paper, paperColor: lay.paperColor || s.paperColor };
      /* цвета элементов шаблона и его варианты (скобки, подписи) лежат там же, где у карточки: tints[шаблон] */
      if (lay.collage && lay.tints) s.tints = { ...(s.tints || {}), [lay.collage]: { ...lay.tints } };
      if (lay.title != null) s.note = { ...(s.note || {}), title: lay.title };
    }
    /* своя фигура карточки с собой не приходит (картинка осталась в редакторе), своя фигура клипа — приходит */
    if (s.motif === 'own-mask' && !(shape && shape.mask)) s.motif = 'none';
    if (s.paper === 'own') s.paper = 'crumple';
    s.note = { ...(s.note || {}), date: (s.note && s.note.date) || new Date().toLocaleDateString('sv-SE') };
    /* шторка «до / после» и надписи по времени живут в длине ролика карточки, во влоге их нет */
    s.motion = { ...(s.motion || {}), wipe: false, txt: '' };
    /* свои картинки-стикеры остаются, если их файлы лежат во влоге (карточка пришла кнопкой «Сделать роликом»);
       пока картинка не загрузилась, слой просто не рисуется */
    s.layers = s.layers || [];
    cardCache.set(clip, { card: clip.card, shape, lay, s });
    return s;
  }

  /* своя фигура (shape.motif 'own-mask', shape.mask — файл картинки): маска как в редакторе.
     PNG с прозрачностью режется по прозрачности, обычная картинка — тёмное режет, светлое остаётся. */
  const masks = new Map();
  function maskOf(img) {
    const k = Math.min(1, 1400 / Math.max(img.width, img.height));
    const c = Render.canvas(Math.max(1, Math.round(img.width * k)), Math.max(1, Math.round(img.height * k)));
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, c.width, c.height);
    const data = x.getImageData(0, 0, c.width, c.height);
    const d = data.data;
    let opaque = true;
    for (let i = 3; i < d.length; i += 4) if (d[i] < 250) { opaque = false; break; }
    for (let i = 0; i < d.length; i += 4) {
      const a = opaque ? 255 - (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) : d[i + 3];
      d[i] = d[i + 1] = d[i + 2] = 255;
      d[i + 3] = a;
    }
    x.putImageData(data, 0, 0);
    return c;
  }
  function assetsFor(clip) {
    const id = clip.shape && clip.shape.motif === 'own-mask' ? clip.shape.mask : '';
    if (!id) return cardAssets;
    if (masks.has(id)) return masks.get(id);
    image(id).then((img) => { if (img && !masks.has(id)) { masks.set(id, { stickers, mask: maskOf(img), maskId: id }); changed(); } }).catch(() => {});
    return cardAssets;
  }

  /* сканер клипа (clip.scan): поверх кадра, по времени ролика */
  function paintScan(x, clip, t, W, H) {
    const S = window.Scanner;
    if (!S || !clip.scan || !clip.scan.on) return;
    const st = { scan: clip.scan, note: { title: '', place: '', date: new Date().toLocaleDateString('sv-SE'), mood: '' } };
    const T = t / 1000;
    S.clock = T;
    if (S.animates(st)) S.time = T;
    if (window.Effects) window.Effects.clock = T;
    try {
      S.draw(x, st, W, H);
    } finally {
      S.clock = null;
      S.time = null;
      if (window.Effects) window.Effects.clock = null;
    }
  }
  function paintCard(x, src, clip, t) {
    const s = cardOf(clip);
    (s.layers || []).forEach((l) => { if (l.img) stickerReady(l.img); });
    const slot = { src: { kind: clip.kind === 'video' ? 'video' : 'image', el: src.el, sw: src.w, sh: src.h }, x: clip.cx || 0, y: clip.cy || 0, zoom: Math.max(1, clip.zoom || 1), flip: false, turn: 0, tilt: 0 };
    const n = s.collage && window.Collages && window.Collages.byId(s.collage) ? window.Collages.count(s.collage, s) : 1;
    const T = t / 1000;
    const { Effects, Scanner } = window;
    /* живые эффекты, сканер и блёстки идут по времени ролика, как в сохранённом видео карточки */
    if (Effects) Effects.clock = T;
    if (Scanner) { Scanner.clock = T; if (Scanner.animates(s)) Scanner.time = T; }
    Render.setClock(T);
    try {
      Render.renderCard(x, s, Array.from({ length: n }, () => slot), assetsFor(clip));
    } finally {
      Render.setClock(null);
      if (Effects) Effects.clock = null;
      if (Scanner) { Scanner.clock = null; Scanner.time = null; }
    }
  }

  /* один клип со своим цветом и эффектом в буфер k; null, если кадр ещё не готов */
  function paintClip(k, W, H, clip, local, into, t, seek) {
    const src = source(clip, local, seek);
    if (!src) return null;
    /* при проигрывании в просмотре эффекты и сканер берут разбор кадра из недавнего (см. Effects.reuse) */
    const E = window.Effects;
    if (E) {
      E.reuse = quick ? `${clip.id}|${k}` : null;
      /* рамки сканера и эффектов запоминаются у каждого клипа свои (и при записи ролика тоже) */
      E.track = `${clip.id}|${k}`;
    }
    try {
      return paintClipBody(k, W, H, clip, src, into, t);
    } finally {
      if (E) { E.reuse = null; E.track = null; }
    }
  }
  function paintClipBody(k, W, H, clip, src, into, t) {
    const { c, x } = buf(k, W, H);
    x.fillStyle = '#0a0a0a';
    x.fillRect(0, 0, W, H);
    /* фото движется за время показа (по умолчанию чуть наезжает), чтобы кадр не стоял */
    const into01 = Math.max(0, Math.min(1, into / Math.max(1, Timeline.len(clip))));
    if (dressed(clip)) paintCard(x, src, clip, t);
    else place(x, src.el, src.w, src.h, W, H, clip, into01);
    const look = lookOf(clip.look);
    if (look) Render.applyAdjust(x, W, H, look.adjust);
    if (clip.fx && window.Effects) {
      window.Effects.clock = t / 1000;
      /* вид, сила, цвет и слова эффекта: как в карточке (clip.fxs), пустое — «как в эффекте» */
      window.Effects.draw(x, { fx: { ...FX_BASE, seed: 3, ...(clip.fxs || {}), id: clip.fx } }, W, H);
      window.Effects.clock = null;
    }
    paintScan(x, clip, t, W, H);
    return c;
  }

  /* ---------- переходы ---------- */
  const TRANSITIONS = [
    { id: '', name: 'Без перехода' },
    { id: 'fade', name: 'Растворение' },
    { id: 'black', name: 'Через чёрное' },
    { id: 'flash', name: 'Вспышка' },
    { id: 'zoom', name: 'Зум' },
    { id: 'slide', name: 'Свайп' },
    { id: 'up', name: 'Шторка вверх' },
  ];
  const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  function compose(ctx, id, k, A, B, W, H) {
    const e = smooth(k);
    ctx.save();
    if (id === 'fade') {
      ctx.drawImage(A, 0, 0);
      ctx.globalAlpha = e;
      ctx.drawImage(B, 0, 0);
    } else if (id === 'black' || id === 'flash') {
      /* до середины гаснет первый кадр, после середины проявляется второй */
      ctx.drawImage(k < 0.5 ? A : B, 0, 0);
      ctx.globalAlpha = id === 'flash' ? Math.pow(1 - Math.abs(k - 0.5) * 2, 1.5) : 1 - Math.abs(k - 0.5) * 2;
      ctx.fillStyle = id === 'flash' ? '#ffffff' : '#000000';
      ctx.fillRect(0, 0, W, H);
    } else if (id === 'zoom') {
      const grow = (img, s, a) => {
        ctx.globalAlpha = a;
        ctx.drawImage(img, (W - W * s) / 2, (H - H * s) / 2, W * s, H * s);
      };
      grow(A, 1 + e * 0.6, 1);
      grow(B, 1.35 - e * 0.35, e);
    } else if (id === 'slide') {
      ctx.drawImage(A, -e * W, 0);
      ctx.drawImage(B, W - e * W, 0);
    } else if (id === 'up') {
      ctx.drawImage(A, 0, 0);
      ctx.drawImage(B, 0, H - e * H);
      ctx.fillStyle = 'rgba(0,0,0,.35)';
      ctx.fillRect(0, H - e * H - 3, W, 3);
    } else ctx.drawImage(k < 0.5 ? A : B, 0, 0);
    ctx.restore();
  }

  /* ---------- текст и стикеры ---------- */
  const ANIMS = [
    { id: '', name: 'Без анимации' },
    { id: 'fade', name: 'Проявление' },
    { id: 'rise', name: 'Всплытие' },
    { id: 'pop', name: 'Прыжок' },
    { id: 'type', name: 'Печать', text: true },
  ];
  const IN_MS = 450;
  const OUT_MS = 300;
  const easeOut = (x) => 1 - Math.pow(1 - x, 3);
  const easeBack = (x) => 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2);
  /* одни и те же картинки-стикеры для наложений и для стикеров внутри карточки клипа */
  const stickers = cardAssets.stickers;
  const assets = { stickers };
  /* своя картинка-стикер лежит в базе, как фото: подгружаем при первом показе */
  function stickerReady(id) {
    if (stickers[id]) return true;
    image(id).then((img) => { if (img) { stickers[id] = img; changed(); } }).catch(() => {});
    return false;
  }
  /* слой в момент t с учётом анимации появления и ухода */
  function overlayLayer(o, t, calm) {
    const l = { ...o.layer };
    const a = t - o.start;
    let op = l.opacity ?? 1;
    /* выбранную надпись на паузе показываем целиком, без анимации: её правят */
    if (calm) return l;
    if (o.anim === 'type' && l.type === 'text' && !l.card) {
      const full = String(l.text || '');
      const dur = Math.max(400, Math.min(2500, full.length * 60));
      l.text = full.slice(0, Math.ceil(full.length * Math.min(1, a / dur)));
    } else if (o.anim) {
      const p = Math.min(1, a / IN_MS);
      const e = easeOut(p);
      if (o.anim === 'fade') op *= e;
      if (o.anim === 'rise') { op *= e; l.y += (1 - e) * 0.05; }
      if (o.anim === 'pop') { op *= Math.min(1, p * 3); l.size *= Math.max(0.05, 0.3 + 0.7 * easeBack(p)); }
    }
    if (o.fadeOut && o.end - t < OUT_MS) op *= Math.max(0, (o.end - t) / OUT_MS);
    l.opacity = op;
    return l;
  }
  const visible = (p, t) => (p.overlays || []).filter((o) => t >= o.start && t < o.end);
  /* Эффект на время (полоска на ленте, layer.type 'effect'): эффект и/или сканер поверх всего кадра,
     вместе с переходами, но под надписями и стикерами. Поля те же, что у клипа: fx, fxs, scan. */
  /* плавное появление (o.anim 'fade') и затухание (o.fadeOut): кадр без эффекта просвечивает сквозь эффект */
  const FX_FADE_MS = 500;
  const fxBefore = Render.canvas(1, 1);
  function drawEffect(ctx, o, t, W, H) {
    const l = o.layer;
    const E = window.Effects;
    let k = 1;
    if (o.anim === 'fade') k = Math.min(k, (t - o.start) / FX_FADE_MS);
    if (o.fadeOut) k = Math.min(k, (o.end - t) / FX_FADE_MS);
    k = Math.max(0, Math.min(1, k));
    if (k <= 0) return;
    if (k < 1) {
      if (fxBefore.width !== W || fxBefore.height !== H) { fxBefore.width = W; fxBefore.height = H; }
      const b = fxBefore.getContext('2d');
      b.clearRect(0, 0, W, H);
      b.drawImage(ctx.canvas, 0, 0);
    }
    if (E) {
      E.reuse = quick ? `ov:${o.id}` : null;
      /* полоска идёт через стыки: после стыка рамки ищутся заново по новому клипу */
      const under = Timeline.at(drawing, Math.min(t, Math.max(0, Timeline.duration(drawing) - 1)));
      E.track = `ov:${o.id}|${under ? under.clip.id : ''}`;
    }
    try {
      if (l.fx && E) {
        E.clock = t / 1000;
        E.draw(ctx, { fx: { ...FX_BASE, seed: 3, ...(l.fxs || {}), id: l.fx } }, W, H);
        E.clock = null;
      }
      /* живое сканирование начинается с начала полоски: рамки появляются по одной от её старта */
      paintScan(ctx, l, Math.max(0, t - o.start), W, H);
    } finally {
      if (E) { E.reuse = null; E.clock = null; E.track = null; }
    }
    if (k < 1) {
      ctx.save();
      ctx.globalAlpha = 1 - k;
      ctx.drawImage(fxBefore, 0, 0);
      ctx.restore();
    }
  }
  let drawing = null;
  function drawOverlays(ctx, p, t, W, H, calm) {
    drawing = p;
    const now = visible(p, t);
    now.filter((o) => o.layer.type === 'effect').forEach((o) => drawEffect(ctx, o, t, W, H));
    now.forEach((o) => {
      if (o.layer.type === 'effect' || o.layer.type === 'voice') return;
      if (o.layer.type === 'pip') return drawPip(ctx, o, t, W, H, o.id === calm);
      if (o.layer.img && !stickerReady(o.layer.img)) return;
      Render.drawLayers(ctx, { layers: [overlayLayer(o, t, o.id === calm)] }, assets, W, H);
    });
  }
  /* ---------- окно поверх кадра (layer.type 'pip'): второе видео или фото ----------
     layer.media — файл, layer.kind — video или image, layer.from — с какой мс видео начинается,
     size — ширина окна в долях кадра, ar — высота к ширине, shape: rect, round, circle; border — белая рамка.
     Звук окна не играет: в ролике звучит основной клип. */
  function pipSize(l, W) {
    const w = (l.size || 0.38) * W;
    return { w, h: l.shape === 'circle' ? w : w * (l.ar || 1) };
  }
  let pipSeek = true;
  function pipSource(l, o, t) {
    if (l.kind === 'image') {
      const img = images.get(l.media);
      if (!img) { image(l.media).then((r) => r && changed()).catch(() => {}); return null; }
      return { el: img, w: img.width, h: img.height };
    }
    const v = video(l.media);
    if (!v || !v.ready) return null;
    setClipGain(v, 0);
    if (pipSeek && !playing) {
      const want = ((l.from || 0) + (t - o.start)) / 1000;
      if (Math.abs(v.el.currentTime - want) > 0.04 && !v.el.seeking) v.el.currentTime = want;
    }
    return { el: v.el, w: v.el.videoWidth, h: v.el.videoHeight };
  }
  function drawPip(ctx, o, t, W, H, calm) {
    const l = overlayLayer(o, t, calm);
    const src = pipSource(o.layer, o, t);
    if (!src || !src.w) return;
    const { w, h } = pipSize(l, W);
    const u = Math.min(W, H) / 1080;
    ctx.save();
    ctx.globalAlpha *= l.opacity ?? 1;
    ctx.translate(l.x * W, l.y * H);
    ctx.rotate(l.rot || 0);
    const path = () => {
      ctx.beginPath();
      if (l.shape === 'circle') ctx.arc(0, 0, w / 2, 0, Math.PI * 2);
      else if (ctx.roundRect) ctx.roundRect(-w / 2, -h / 2, w, h, l.shape === 'rect' ? 0 : Math.min(w, h) * 0.08);
      else ctx.rect(-w / 2, -h / 2, w, h);
    };
    /* тень и рамка под окном, само окно — кадр «по заполнению» */
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.35)';
    ctx.shadowBlur = 24 * u;
    ctx.shadowOffsetY = 6 * u;
    path();
    ctx.fillStyle = l.border === false ? '#000' : '#ffffff';
    if (l.border !== false) { ctx.lineWidth = 10 * u; ctx.strokeStyle = '#ffffff'; ctx.stroke(); }
    ctx.fill();
    ctx.restore();
    path();
    ctx.clip();
    const k = Math.max(w / src.w, h / src.h);
    ctx.drawImage(src.el, -src.w * k / 2, -src.h * k / 2, src.w * k, src.h * k);
    ctx.restore();
  }
  /* видео окон, которые сейчас на экране: играют вместе с роликом, без звука */
  function steerPips(p, t) {
    const keep = new Set();
    (p.overlays || []).forEach((o) => {
      if (o.layer.type !== 'pip' || o.layer.kind !== 'video' || t < o.start || t >= o.end) return;
      const v = video(o.layer.media);
      if (!v) return;
      keep.add(o.layer.media);
      setClipGain(v, 0);
      v.el.playbackRate = 1;
      const want = ((o.layer.from || 0) + (t - o.start)) / 1000;
      if (Math.abs(v.el.currentTime - want) > DRIFT_MS / 1000) v.el.currentTime = want;
      if (v.el.paused && v.ready) v.el.play().catch(() => {});
    });
    return keep;
  }

  /* рамка слоя на кадре: центр, размер и поворот в пикселях холста */
  function overlayBox(ctx, o, W, H) {
    if (o.layer.type === 'pip') {
      const { w, h } = pipSize(o.layer, W);
      return { cx: o.layer.x * W, cy: o.layer.y * H, w, h, rot: o.layer.rot || 0 };
    }
    const b = Render.layerBox(ctx, o.layer, assets, W, H);
    return { cx: o.layer.x * W, cy: o.layer.y * H, w: b.w, h: b.h, rot: o.layer.rot || 0 };
  }

  /* opts.seek: на паузе ставим видео точно на кадр; во время игры оно идёт само */
  function drawFrame(ctx, p, t, opts = {}) {
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;
    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, W, H);
    const hit = Timeline.at(p, t);
    if (!hit) return true;
    const seek = opts.seek !== false;
    /* quick: кадр просмотра во время проигрывания, точность разбора кадра можно чуть уступить ради плавности */
    quick = !!opts.quick && !exporting;
    const tr = Timeline.transitionAt(p, hit);
    let ok = true;
    /* один и тот же файл не может стоять на двух местах сразу: такой стык показываем склейкой */
    if (tr && (tr.a.media !== tr.b.media || tr.a.kind === 'image')) {
      const A = paintClip(0, W, H, tr.a, tr.aLocal, tr.aInto, t, seek);
      const B = paintClip(1, W, H, tr.b, tr.bLocal, tr.bInto, t, seek);
      if (A && B) compose(ctx, tr.id, tr.k, A, B, W, H);
      else if (A || B) ctx.drawImage(A || B, 0, 0);
      ok = !!(A && B);
    } else {
      const C = paintClip(0, W, H, hit.clip, hit.local, hit.into, t, seek);
      if (C) ctx.drawImage(C, 0, 0);
      ok = !!C;
    }
    drawOverlays(ctx, p, t, W, H, opts.calm);
    return ok;
  }

  /* LUT из шаблонов цвета грузятся по сети: подтягиваем заранее и перерисовываем */
  function preloadLooks(p) {
    p.clips.forEach((c) => {
      const l = lookOf(c.look);
      if (l && l.adjust.lut) Render.loadLut(l.adjust.lut).then(changed);
      /* у карточки свой цвет, тоже может быть по таблице; и украшения коллажей грузятся картинками */
      if (c.card && c.card.adjust && c.card.adjust.lut) Render.loadLut(c.card.adjust.lut).then(changed);
      if (((c.card && c.card.collage) || (c.layout && c.layout.collage)) && window.Collages) window.Collages.ready.then(changed);
    });
  }

  /* ---------- воспроизведение ---------- */
  let project = null;
  let playing = false;
  let t0 = 0;
  let from = 0;
  let music = null;
  let musicFile = { id: '', buf: null };

  async function musicBuffer(p) {
    const m = p.music;
    if (m.fileId) {
      if (musicFile.id === m.fileId && musicFile.buf) return musicFile.buf;
      const b = await blobOf(m.fileId);
      if (!b) return null;
      const data = await b.arrayBuffer();
      const buf = await new Promise((resolve, reject) => {
        const r = audio().decodeAudioData(data, resolve, reject);
        if (r && r.then) r.then(resolve, reject);
      });
      musicFile = { id: m.fileId, buf };
      return buf;
    }
    return m.track && window.Music ? window.Music.buffer(m.track) : null;
  }

  /* ---------- волна и такты музыки для дорожки ---------- */
  /* peaks: громкость трека по 10 мс (0..1); beats: такты в секундах трека; bpm: темп.
     У встроенной мелодии темп известен, у своего трека такты ищутся по звуку. Считается один раз на трек. */
  const WAVE_RATE = 100;
  const waveCache = new Map();
  function musicInfo(p) {
    const m = p.music;
    const key = m.fileId ? `f:${m.fileId}` : m.track ? `t:${m.track}` : '';
    if (!key) return Promise.resolve(null);
    if (!waveCache.has(key)) {
      const job = musicBuffer(p).then((buf) => {
        if (!buf) return null;
        const peaks = window.VlogBeats.peaks(buf, WAVE_RATE);
        const def = !m.fileId && window.Music && window.Music.TRACKS.find((x) => x.id === m.track);
        let beats;
        let bpm;
        if (def && def.bpm) {
          bpm = def.bpm;
          const step = 60 / bpm;
          beats = [];
          for (let s = 0; s < buf.duration - 1e-6; s += step) beats.push(s);
        } else ({ beats, bpm } = window.VlogBeats.find(buf));
        return { key, peaks, beats, bpm, dur: buf.duration, loop: !m.fileId };
      }).catch(() => { waveCache.delete(key); return null; });
      waveCache.set(key, job);
    }
    return waveCache.get(key);
  }
  /* такты на времени ролика (мс): у своего трека от выбранного начала, встроенная мелодия идёт по кругу */
  /* until: до какого времени нужны такты (по умолчанию длина ролика; при подгонке берут с запасом) */
  function beatTimes(info, p, until) {
    if (!info || !info.beats.length) return [];
    const T = until != null ? until : Timeline.duration(p);
    const out = [];
    if (info.loop) {
      for (let rep = 0; rep * info.dur * 1000 < T; rep++) {
        info.beats.forEach((b) => { const ms = (rep * info.dur + b) * 1000; if (ms <= T) out.push(ms); });
      }
    } else {
      const s0 = Number(p.music.start) || 0;
      info.beats.forEach((b) => { const ms = (b - s0) * 1000; if (ms >= 0 && ms <= T) out.push(ms); });
    }
    return out;
  }

  let musicRun = 0;
  async function startMusic(p, at, total) {
    stopMusic();
    /* если за время ожидания ролик перемотали, этот запуск устарел: иначе зазвучали бы две музыки сразу */
    const run = ++musicRun;
    const buf = await musicBuffer(p).catch(() => null);
    if (!buf || !playing || run !== musicRun) return;
    /* мелодия собирается не мгновенно: пока ждали, ролик ушёл вперёд. Считаем от того места, где он сейчас,
       иначе затухание съезжает за конец и музыка обрывается */
    at = Math.max(at, from + (ac.currentTime - t0) * 1000);
    if (at >= total - 50) return;
    const c = audio();
    const s = c.createBufferSource();
    s.buffer = buf;
    const own = !!p.music.fileId;
    if (!own) { s.loop = true; s.loopEnd = buf.duration; }
    const g = c.createGain();
    const v = Math.max(0.0001, p.music.vol / 100);
    const now = c.currentTime;
    const pos = at / 1000;
    const left = Math.max(0.1, (total - at) / 1000);
    /* плавное начало от начала ролика и затухание к его концу (по умолчанию за секунду);
       если включили посередине, громкость сразу такая, какой была бы в этот момент */
    const fi = Math.max(0, Number(p.music.fadeIn) || 0);
    const fo = Math.max(0, Number(p.music.fadeOut ?? 1));
    const level = (x) => (fi > 0 ? v * Math.min(1, x / fi) : v);
    const outAt = Math.max(0.06, left - fo);
    const inEnd = Math.min(outAt, Math.max(0.05, fi - pos));
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(Math.max(0.0001, level(pos + 0.05)), now + 0.05);
    if (fi > pos + 0.05) g.gain.linearRampToValueAtTime(Math.max(0.0001, level(pos + inEnd)), now + inEnd);
    g.gain.setValueAtTime(Math.max(0.0001, level(pos + outAt)), now + outAt);
    g.gain.linearRampToValueAtTime(0.0001, now + left);
    s.connect(g).connect(duckNode);
    const offset = own ? (p.music.start || 0) + at / 1000 : (at / 1000) % buf.duration;
    if (own && offset >= buf.duration) return;
    s.start(now, offset);
    music = { s, g };
  }
  /* ---------- чистый голос ----------
     Без нейросетей: срезаем гул и низ ниже 90 Гц, шипение выше 8 кГц, чуть поднимаем разборчивость около 3 кГц
     и выравниваем громкость компрессором. Шум улицы так не убрать, а гул, ветер в микрофоне и шипение заметно тише. */
  function cleanChain(ctx) {
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 90;
    hp.Q.value = 0.7;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = Math.min(8000, ctx.sampleRate / 2 - 100);
    lp.Q.value = 0.7;
    const pres = ctx.createBiquadFilter();
    pres.type = 'peaking';
    pres.frequency.value = 3000;
    pres.Q.value = 1;
    pres.gain.value = 3;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -26;
    comp.ratio.value = 3;
    comp.knee.value = 8;
    comp.attack.value = 0.005;
    comp.release.value = 0.2;
    const make = ctx.createGain();
    make.gain.value = 1.4;
    hp.connect(lp).connect(pres).connect(comp).connect(make);
    return { input: hp, output: make };
  }
  /* у живого видео цепочка включается и выключается переключением проводов: без неё звук идёт напрямую */
  function setClean(v, on) {
    if (!v.node || !v.gain || !!v.clean === on) return;
    if (on && !v.chain) {
      v.chain = cleanChain(audio());
      v.chain.output.connect(v.gain);
    }
    v.node.disconnect();
    v.node.connect(on ? v.chain.input : v.gain);
    v.clean = on;
  }

  /* ---------- озвучка: полоски layer.type 'voice' (layer.media — запись, layer.from — откуда в записи, мс) ----------
     Голос идёт через шину клипов: музыка под ним приглушается так же, как под голосом в клипе. */
  const voiceBufs = new Map();
  let voiceRun = 0;
  let voicesOn = [];
  async function voiceBuffer(id) {
    if (!voiceBufs.has(id)) {
      voiceBufs.set(id, blobOf(id).then(async (b) => {
        if (!b) return null;
        const data = await b.arrayBuffer();
        return new Promise((resolve, reject) => {
          const r = audio().decodeAudioData(data, resolve, reject);
          if (r && r.then) r.then(resolve, reject);
        });
      }).catch(() => { voiceBufs.delete(id); return null; }));
    }
    return voiceBufs.get(id);
  }
  async function startVoices(p, at) {
    stopVoices();
    const run = ++voiceRun;
    const list = (p.overlays || []).filter((o) => o.layer.type === 'voice' && o.end > at);
    for (const o of list) {
      const buf = await voiceBuffer(o.layer.media);
      if (!buf || !playing || run !== voiceRun) continue;
      const c = audio();
      /* пока ждали расшифровку, ролик ушёл вперёд */
      const nowMs = from + (c.currentTime - t0) * 1000;
      const begin = Math.max(nowMs, o.start);
      if (begin >= o.end) continue;
      const s = c.createBufferSource();
      s.buffer = buf;
      const g = c.createGain();
      g.gain.value = Math.max(0, (o.layer.vol ?? 100) / 100);
      if (o.layer.clean) {
        const ch = cleanChain(c);
        s.connect(ch.input);
        ch.output.connect(g);
      } else s.connect(g);
      /* звуковые эффекты идут мимо шины клипов: музыка под ними не приглушается */
      g.connect(o.layer.sfx ? master : clips);
      const offset = ((o.layer.from || 0) + (begin - o.start)) / 1000;
      if (offset >= buf.duration) continue;
      s.start(c.currentTime + (begin - nowMs) / 1000, offset, (o.end - begin) / 1000);
      voicesOn.push(s);
    }
  }
  function stopVoices() {
    voiceRun++;
    voicesOn.forEach((s) => { try { s.stop(); } catch { /* уже кончилась */ } s.disconnect(); });
    voicesOn = [];
  }
  function stopMusic() {
    stopVoices();
    unduck();
    if (!music) return;
    try { music.s.stop(); } catch { /* уже остановлена */ }
    music.s.disconnect();
    music = null;
  }

  const now = () => (playing ? from + (audio().currentTime - t0) * 1000 : from);

  function pauseVideos(except, keep) {
    pool.forEach((v, id) => { if (id !== except && !(keep && keep.has(id)) && !v.el.paused) v.el.pause(); });
  }

  /* ---------- звук на стыках ---------- */
  /* Клип не обрывается на склейке, а за пару кадров затихает и так же проявляется: без щелчков.
     На стыке с переходом звук уходит и приходит за половину перехода, вместе с картинкой. */
  const EDGE_MS = 60;
  /* сколько мс звук клипа нарастает в начале и затихает в конце */
  function edgeMs(p, i) {
    const fin = i > 0 ? Math.max(EDGE_MS, Timeline.trDur(p, i - 1) / 2) : EDGE_MS;
    const fout = i < p.clips.length - 1 ? Math.max(EDGE_MS, Timeline.trDur(p, i) / 2) : EDGE_MS;
    return [fin, fout];
  }
  function edgeLevel(p, i, into, l) {
    const [fin, fout] = edgeMs(p, i);
    return Math.max(0, Math.min(1, into / fin, (l - into) / fout));
  }
  function setClipGain(v, value) {
    if (!v.gain || Math.abs((v.level ?? -1) - value) < 0.005) return;
    v.level = value;
    v.gain.gain.setTargetAtTime(value, ac.currentTime, 0.012);
  }

  /* ---------- музыка тише, пока в клипе звучит голос ---------- */
  /* Слушаем шину клипов: громче порога — музыка быстро уходит вниз, тишина дольше HOLD — медленно возвращается. */
  const DUCK_TO = 0.3;
  const DUCK_RMS = 0.02;
  const DUCK_HOLD = 0.35;
  let meterBuf = null;
  let lastVoice = -1;
  let duckTarget = 1;
  function duck(p) {
    if (!meter || !duckNode) return;
    if (!meterBuf) meterBuf = new Float32Array(meter.fftSize);
    meter.getFloatTimeDomainData(meterBuf);
    let sum = 0;
    for (let k = 0; k < meterBuf.length; k++) sum += meterBuf[k] * meterBuf[k];
    if (Math.sqrt(sum / meterBuf.length) > DUCK_RMS) lastVoice = ac.currentTime;
    const on = p.music.duck !== false && !!music && lastVoice >= 0 && ac.currentTime - lastVoice < DUCK_HOLD;
    const target = on ? DUCK_TO : 1;
    if (target === duckTarget) return;
    duckTarget = target;
    duckNode.gain.setTargetAtTime(target, ac.currentTime, on ? 0.06 : 0.3);
  }
  function unduck() {
    lastVoice = -1;
    duckTarget = 1;
    if (!duckNode) return;
    duckNode.gain.cancelScheduledValues(ac.currentTime);
    duckNode.gain.setValueAtTime(1, ac.currentTime);
  }

  /* каждый кадр: текущее видео играет со своей скоростью, следующее ждёт на первом кадре */
  function steer(p, t) {
    const hit = Timeline.at(p, t);
    if (!hit) return;
    const { i, clip, local, into } = hit;
    duck(p);
    const pips = steerPips(p, t);
    if (clip.kind === 'video') {
      const v = video(clip.media);
      if (v) {
        setClipGain(v, (clip.vol / 100) * edgeLevel(p, i, into, Timeline.len(clip)));
        setClean(v, !!clip.clean);
        v.el.playbackRate = clip.speed;
        if (Math.abs(v.el.currentTime * 1000 - local) > DRIFT_MS * clip.speed) v.el.currentTime = local / 1000;
        if (v.el.paused && v.ready) v.el.play().catch(() => {});
      }
      pauseVideos(clip.media, pips);
    } else pauseVideos(null, pips);
    /* следующий клип загружаем заранее, чтобы стык был без чёрного кадра */
    const next = p.clips[i + 1];
    if (next && Timeline.len(clip) - into < PRELOAD_MS) {
      if (next.kind === 'video' && next.media !== clip.media) {
        const v = video(next.media);
        if (v && v.ready && v.el.paused && Math.abs(v.el.currentTime * 1000 - next.in) > 60) v.el.currentTime = next.in / 1000;
      } else if (next.kind === 'image') image(next.media).catch(() => {});
    }
  }

  function play(p, at) {
    project = p;
    const total = Timeline.duration(p);
    if (!total) return false;
    audio();
    from = at >= total - 50 ? 0 : at;
    t0 = ac.currentTime;
    playing = true;
    steer(p, from);
    startMusic(p, from, total);
    startVoices(p, from);
    return true;
  }
  function pause() {
    if (!playing) return from;
    from = now();
    playing = false;
    stopMusic();
    pauseVideos(null);
    return from;
  }
  function seek(t) {
    from = t;
    if (playing) { const p = project; playing = false; stopMusic(); play(p, t); }
  }

  /* ---------- запись ролика ---------- */
  /* В реальном времени, как в остальном приложении: ролик играет с начала, кадры пишутся с холста.
     Динамики на время записи выключаем, звук идёт только в файл. */
  function recordMime(withSound) {
    const list = withSound
      ? ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
      : ['video/mp4;codecs=avc1.42E01F', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
    return list.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
  }
  const canRecord = () => !!(window.MediaRecorder && HTMLCanvasElement.prototype.captureStream && recordMime(false));

  /* все нужные файлы, таблицы цвета, музыка, стикеры и шрифты заранее, чтобы запись не ждала */
  async function preload(p) {
    await Promise.all(p.clips.map((cl) => blobOf(cl.media)));
    await Promise.all(p.clips.filter((cl) => cl.kind === 'image').map((cl) => image(cl.media)));
    await Promise.all(p.clips.map((cl) => lookOf(cl.look)).filter((l) => l && l.adjust.lut).map((l) => Render.loadLut(l.adjust.lut)));
    await Promise.all(p.clips.filter((cl) => cl.card && cl.card.adjust && cl.card.adjust.lut).map((cl) => Render.loadLut(cl.card.adjust.lut)));
    if (p.clips.some((cl) => (cl.card && cl.card.collage) || (cl.layout && cl.layout.collage)) && window.Collages) await window.Collages.ready;
    await musicBuffer(p).catch(() => null);
    await Promise.all((p.overlays || []).filter((o) => o.layer.img).map((o) => image(o.layer.img).then((img) => { if (img) stickers[o.layer.img] = img; })));
    /* свои картинки-стикеры внутри карточек клипов */
    const cardImgs = new Set(p.clips.flatMap((cl) => ((cl.card && cl.card.layers) || []).map((l) => l.img).filter(Boolean)));
    await Promise.all([...cardImgs].map((id) => image(id).then((img) => { if (img) stickers[id] = img; })));
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
  }

  /* ---------- точный кадр для быстрой записи ---------- */
  /* Видео ставится ровно на нужное место, и мы ждём, пока кадр готов: так ни один кадр не пропадает.
     Ждём только события видео, без таймеров: они не засыпают, если вкладку свернули. */
  let exporting = false;
  async function videoReady(id) {
    let v = video(id);
    if (!v) { await blobOf(id); v = video(id); }
    if (!v) return null;
    if (!v.ready) await once(v.el, 'loadeddata', 20000).catch(() => {});
    return v;
  }
  /* какие клипы нужны кадру в момент t и с какого места файла (на стыке с переходом их два) */
  function frameNeeds(p, t) {
    const hit = Timeline.at(p, t);
    if (!hit) return [];
    const tr = Timeline.transitionAt(p, hit);
    return tr && (tr.a.media !== tr.b.media || tr.a.kind === 'image') ? [[tr.a, tr.aLocal], [tr.b, tr.bLocal]] : [[hit.clip, hit.local]];
  }
  /* видео ставится точно на место, ждём готовый кадр */
  async function seekClip(clip, local) {
    if (clip.kind === 'image') { await image(clip.media); return; }
    const v = await videoReady(clip.media);
    if (!v) return;
    const want = Math.max(0, local / 1000);
    if (Math.abs(v.el.currentTime - want) > 0.0005 || v.el.seeking) {
      v.el.currentTime = want;
      await once(v.el, 'seeked', 8000).catch(() => {});
    }
  }
  async function prepareFrame(p, t) {
    for (const [clip, local] of frameNeeds(p, t)) await seekClip(clip, local);
  }
  /* быстрая запись может сама декодировать видео и подставлять готовый кадр вместо элемента video */
  const overrides = new Map();
  function setFrame(id, frame) {
    if (frame) overrides.set(id, frame);
    else overrides.delete(id);
  }
  function setExporting(on) {
    exporting = on;
    if (!on) overrides.clear();
  }

  async function record(p, size, onProgress, signal) {
    const [RW, RH] = Render.RATIOS[p.ratio];
    const W = size;
    const H = Math.round((W * RH) / RW / 2) * 2;
    const c = Render.canvas(W, H);
    const x = c.getContext('2d');
    const total = Timeline.duration(p);
    await preload(p);
    /* первый клип ставим на начало и ждём картинку */
    const first = p.clips[0];
    if (first.kind === 'video') {
      const v = video(first.media);
      if (v && !v.ready) await once(v.el, 'loadeddata').catch(() => {});
      if (v) { v.el.currentTime = first.in / 1000; await once(v.el, 'seeked', 3000).catch(() => {}); }
    }

    const c0 = audio();
    const dest = c0.createMediaStreamDestination ? c0.createMediaStreamDestination() : null;
    const picture = c.captureStream(30);
    const withSound = !!dest && !!recordMime(true);
    const tracks = withSound ? [...picture.getVideoTracks(), ...dest.stream.getAudioTracks()] : picture.getVideoTracks();
    const mimeType = recordMime(withSound);
    const rec = new MediaRecorder(new MediaStream(tracks), { mimeType, videoBitsPerSecond: 8000000, audioBitsPerSecond: 160000 });
    const chunks = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const finished = new Promise((r) => { rec.onstop = r; });
    if (withSound) master.connect(dest);
    muteSpeakers(true);

    drawFrame(x, p, 0, { seek: false });
    const started = new Promise((r) => { rec.onstart = r; });
    rec.start(1000);
    /* кодировщик звука просыпается не сразу: если пустить ролик раньше, картинка в файле отстанет от звука почти на секунду */
    await started;
    play(p, 0);
    let stopped = false;
    try {
      await new Promise((resolve) => {
        const tick = () => {
          if (signal && signal.aborted) { stopped = true; return resolve(); }
          const t = now();
          if (t >= total) return resolve();
          steer(p, t);
          drawFrame(x, p, t, { seek: false });
          onProgress(t / total);
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
    } finally {
      pause();
      rec.stop();
      await finished;
      if (withSound) master.disconnect(dest);
      muteSpeakers(false);
    }
    if (stopped) return null;
    return new Blob(chunks, { type: rec.mimeType || mimeType });
  }

  return {
    importFile, frameThumb, forget, persist, cleanChain, inMemory, blobOf, muteSpeakers, voiceBuffer, drawFrame, preloadLooks, steer, play, pause, seek, record, canRecord,
    /* для быстрой записи (js/vlog-fast.js) */
    preload, prepareFrame, frameNeeds, seekClip, setFrame, setExporting, musicBuffer, musicInfo, beatTimes, WAVE_RATE, edgeMs, DUCK_TO, DUCK_RMS, DUCK_HOLD,
    audio, looks, lookOf, TRANSITIONS, ANIMS, FITS, MOVES, ZOOM_MAX, framing, visible, overlayBox, assets,
    get time() { return now(); },
    get playing() { return playing; },
    set onChange(fn) { onChange = fn; },
    resetMusic() { musicFile = { id: '', buf: null }; },
    release() { [...pool.keys()].forEach(drop); },
  };
})();
