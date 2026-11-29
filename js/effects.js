/* Эффекты поверх фото: рамки слежения, метки, светящиеся точки, буквы, пиксели, ASCII, азбука Морзе.
   Эффект не режет снимок, а рисует слой сверху и сам смотрит на картинку: где края, где светло, где тёмно.
   Рамки берутся из state.fx.boxes (найденные или поставленные рукой), а если их нет, из самых контрастных мест. */
window.Effects = (function () {
  const MONO = '"JetBrains Mono", ui-monospace, monospace';
  const SANS = '"Golos Text", system-ui, sans-serif';
  const SERIF = '"Times New Roman", Georgia, serif';
  /* Шрифт, выбранный в панели. Пустой: у каждого эффекта свой. */
  let custom = null;
  const face = (def) => (custom ? custom.css : def);
  const wt = (def) => (custom ? custom.weight || 400 : def);
  const fonts = () => [{ id: 'times', name: 'Газета', css: SERIF, weight: 400 }, ...((window.Render && window.Render.FONTS) || [])];

  const EFFECTS = [
    { id: 'detect', name: 'Распознавание', color: '#f5c518', boxes: true, moved: true, text: 'Person',
      styles: [{ id: 'plate', name: 'Плашки' }, { id: 'tab', name: 'Флажки', color: '#ff2020' }] },
    { id: 'objects', name: 'Объекты', color: '#ffffff', boxes: true, moved: true, text: 'Object',
      styles: [{ id: 'boxes', name: 'Рамки' }, { id: 'rings', name: 'Кружки' }] },
    { id: 'hud', name: 'Координаты', color: '#ffffff', boxes: true, moved: true, text: '',
      styles: [{ id: 'lines', name: 'Лучи' }, { id: 'arcs', name: 'Дуги', color: '#ff3b3b' }] },
    { id: 'tags', name: 'Метки', color: '#39ff6a', boxes: true, moved: true, text: 'online, AFK, searching…, online, where am i, a way out ???, online' },
    { id: 'points', cat: 'light', name: 'Точки', color: '#ff5a1f', text: '' },
    { id: 'frameLetters', cat: 'letters', name: 'Буквы рамкой', color: '#ffffff', text: '' },
    { id: 'colLetters', cat: 'letters', name: 'Буквы столбцами', color: '#ffffff', text: '' },
    { id: 'pixels', cat: 'glitch', name: 'Пиксельный глитч', color: '#e01b1b', text: 'SUNBURN' },
    { id: 'ascii', cat: 'glitch', name: 'ASCII', color: '#c4161c', text: '',
      styles: [{ id: 'fade', name: 'С краю' }, { id: 'full', name: 'Весь кадр', color: '#c9d4ff' }, { id: 'boxed', name: 'Цифры в клетках', color: '#2a17f5' }, { id: 'paper', name: 'На бумаге' }] },
    { id: 'morse', cat: 'letters', name: 'Морзе', color: '#ffffff', text: 'STAY' },
    { id: 'threads', cat: 'letters', name: 'Слова на нитях', color: '#ffffff', text: 'One step at a time' },
    { id: 'graph', cat: 'charts', name: 'График', color: '#ffffff', text: 'JFMAMJJASOND' },
    { id: 'circle', cat: 'charts', name: 'Круг', color: '#ffffff', text: 'Body, Bees, Plants, Space, Water, Soil, Poop, Babies' },
    { id: 'chart', cat: 'charts', name: 'Диаграмма', color: '#ffffff', text: '' },
    { id: 'rays', cat: 'light', name: 'Лучи', color: '#ffffff', center: true, text: '',
      styles: [{ id: 'pulsar', name: 'С засечками' }, { id: 'lines', name: 'Прямые' }, { id: 'orbits', name: 'Орбиты' }] },
    { id: 'rain', cat: 'letters', name: 'Дождь', color: '#e8352b', text: 'rain on the lake, circles on the water, time slows down, a quiet nook, by the lake, softer now' },
    { id: 'split', cat: 'charts', name: 'Плашка с кругом', color: '#2f62c9', text: 'ereignis',
      styles: [{ id: 'bottom', name: 'Снизу' }, { id: 'left', name: 'Слева' }, { id: 'right', name: 'Справа' }, { id: 'top', name: 'Сверху' }] },
    { id: 'glass', cat: 'light', name: 'Стекло', color: '#2b5fd9', text: '',
      styles: [{ id: 'squares', name: 'Квадраты' }, { id: 'circles', name: 'Круги' },
        { id: 'labels', name: 'С подписями', color: '#9fb3c2', text: 'Eastern plateau -94°C, Vostok station -89.2°C, South pole -82.8°C, Denali -73°C, North ice -66.1°C' }] },
    { id: 'glitch', cat: 'glitch', name: 'Глитч', color: '#ff5a1f', text: '',
      styles: [{ id: 'smear', name: 'Потёки' }, { id: 'shift', name: 'Сдвиг' }] },
    { id: 'stretch', cat: 'glitch', name: 'Растяжка', color: '#ffffff', center: true, text: '', styles: [{ id: 'down', name: 'Вниз' }, { id: 'up', name: 'Вверх' }, { id: 'right', name: 'Вправо' }, { id: 'left', name: 'Влево' }] },
    { id: 'sort', cat: 'glitch', name: 'Сортировка пикселей', color: '#ffffff', text: '', styles: [{ id: 'down', name: 'Вниз' }, { id: 'up', name: 'Вверх' }, { id: 'right', name: 'Вправо' }, { id: 'left', name: 'Влево' }] },
    { id: 'bsod', cat: 'glitch', name: 'Ошибка системы', color: '#1414ff', text: '' },
    { id: 'blocks', cat: 'glitch', name: 'Пиксельные блоки', color: '#ffffff', text: '',
      styles: [{ id: 'plain', name: 'Блоки' }, { id: 'grid', name: 'С крестиками' }] },
    { id: 'quads', cat: 'glitch', name: 'Квадраты-контуры', color: '#c9ccd2', text: '',
      styles: [{ id: 'dark', name: 'В темноту' }, { id: 'photo', name: 'Только контуры' }] },
    { id: 'curve', cat: 'charts', name: 'Линия с подписями', color: '#ffffff', text: '+17°C, +19°C, +28°C, +25°C',
      styles: [{ id: 'wiggle', name: 'Дрожит' }, { id: 'smooth', name: 'Плавная' }] },
    { id: 'vwords', cat: 'letters', name: 'Слова столбиками', color: '#ffffff', text: 'where the tall trees keep the quiet of everything we never said out loud and the light comes down slowly to find us' },
    { id: 'formula', cat: 'charts', name: 'Формула', color: '#ffffff', text: 'e^(-x^2) [-2.5, 2.5]',
      styles: [
        { id: 'bell', name: 'Колокол', text: 'e^(-x^2) [-2.5, 2.5]' },
        { id: 'peak', name: 'Вершина', text: '-4/5*abs(x) [-5, 5]' },
        { id: 'drop', name: 'Капля', text: 'x = 2*sin(t) - sin(2*t)/50; y = cos(t) - cos(2*t)/3' },
        { id: 'wave', name: 'Волна', text: 'sin(x)/x [-12, 12]' },
        { id: 'heart', name: 'Сердце', text: 'x = 16*sin(t)^3; y = 13*cos(t) - 5*cos(2*t) - 2*cos(3*t) - cos(4*t)' },
      ] },
    /* пиксели: их тоже можно положить кистью только на часть фото */
    { id: 'lego', cat: 'pixel', mask: true, name: 'Лего', color: '#9fb4c8', text: '',
      styles: [{ id: 'photo', name: 'Цвета фото' }, { id: 'mono', name: 'Одним цветом' }, { id: 'scatter', name: 'Россыпь' }] },
    { id: 'mosaic', cat: 'pixel', mask: true, name: 'Клетки', color: '#ffffff', text: '',
      styles: [{ id: 'half', name: 'Половина на бумаге' }, { id: 'light', name: 'На фото' }, { id: 'mono', name: 'Силуэт', color: '#2f6bff' }, { id: 'paper', name: 'На бумаге' }] },
    { id: 'pixelate', cat: 'pixel', mask: true, name: 'Пикселизация', color: '#1a1a1a', text: '',
      styles: [{ id: 'all', name: 'Весь кадр' }, { id: 'cutout', name: 'Без фона' }, { id: 'callouts', name: 'Со сносками' }] },
    { id: 'hatch', cat: 'pixel', mask: true, name: 'Штриховка', color: '#ffffff', text: '',
      styles: [{ id: 'diag', name: 'Косые' }, { id: 'cross', name: 'Крестиком' }, { id: 'dots', name: 'Точками' }] },
    { id: 'wordTrail', cat: 'letters', name: 'Шлейф слов', color: '#ffffff', center: true, text: 'Thinking, spring',
      styles: [{ id: 'neon', name: 'Разноцветный' }, { id: 'mono', name: 'Одним цветом' }] },
    { id: 'typewriter', cat: 'letters', name: 'Печатная машинка', color: '#f2f2f2', text: 'not who you know, who you do not know, yet, not yet, what you do know now',
      styles: [{ id: 'dark', name: 'На чёрном' }, { id: 'photo', name: 'Поверх фото' }] },
  ];
  /* разделы вкладки «Эффекты», как у фигур; сканер тоже раздел, но со своими настройками */
  const CATS = [
    { id: 'all', name: 'Все' },
    { id: 'scan', name: 'Сканер' },
    { id: 'letters', name: 'Буквы' },
    { id: 'charts', name: 'Графики' },
    { id: 'light', name: 'Лучи и точки' },
    { id: 'glitch', name: 'Глитч' },
    { id: 'pixel', name: 'Пиксели' },
  ];
  const byId = (id) => EFFECTS.find((e) => e.id === id) || null;
  /* вид эффекта: первый из списка, если не выбран */
  const styleOf = (def, fx) => (def.styles ? def.styles.find((x) => x.id === fx.style) || def.styles[0] : null);
  const usesBoxes = (id) => !!(byId(id) && byId(id).boxes);

  function makeRng(seed) {
    let a = (seed * 2654435761) >>> 0 || 1;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- взгляд на картинку: яркость и края на маленькой копии ---------- */
  /* Чтение копии с видеокарты дорогое (несколько мс на кадр, на телефоне больше), поэтому при проигрывании
     во влоге разбор кадра берётся из недавнего: api.reuse — ключ клипа, обновление раз в REUSE_S по часам ролика.
     Без ключа (карточка, пауза, запись ролика) кадр разбирается заново каждый раз. */
  const REUSE_S = 0.12;
  /* найденные рамки эффекта во влоге: по ключу клипа, см. box() в draw */
  const found = new Map();
  const reused = new Map();
  function look(ctx, W, H, r) {
    const key = api.reuse;
    const now = api.clock;
    if (key == null || now == null) return analyze(ctx, W, H, r);
    const k = `${key}|${W}x${H}|${r ? `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.w)},${Math.round(r.h)}` : ''}`;
    const hit = reused.get(k);
    if (hit && now >= hit.t && now - hit.t < REUSE_S) return hit.A;
    const A = analyze(ctx, W, H, r);
    if (reused.size > 16) reused.clear();
    reused.set(k, { t: now, A });
    return A;
  }
  const probe = document.createElement('canvas');
  function analyze(ctx, W, H, r) {
    const gw = 160;
    const gh = Math.max(1, Math.round((gw * H) / W));
    probe.width = gw;
    probe.height = gh;
    const p = probe.getContext('2d', { willReadFrequently: true });
    p.drawImage(ctx.canvas, r.x, r.y, r.w, r.h, 0, 0, gw, gh);
    const d = p.getImageData(0, 0, gw, gh).data;
    const lum = new Float32Array(gw * gh);
    for (let i = 0; i < lum.length; i++) lum[i] = (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 255;
    const edge = new Float32Array(gw * gh);
    let max = 0.0001;
    for (let y = 1; y < gh - 1; y++) {
      for (let x = 1; x < gw - 1; x++) {
        const i = y * gw + x;
        const gx = lum[i - gw + 1] + 2 * lum[i + 1] + lum[i + gw + 1] - lum[i - gw - 1] - 2 * lum[i - 1] - lum[i + gw - 1];
        const gy = lum[i + gw - 1] + 2 * lum[i + gw] + lum[i + gw + 1] - lum[i - gw - 1] - 2 * lum[i - gw] - lum[i - gw + 1];
        edge[i] = Math.hypot(gx, gy);
        if (edge[i] > max) max = edge[i];
      }
    }
    for (let i = 0; i < edge.length; i++) edge[i] /= max;
    return { gw, gh, lum, edge, sx: W / gw, sy: H / gh };
  }

  const lumAt = (A, x, y) => {
    const gx = Math.min(A.gw - 1, Math.max(0, Math.floor(x / A.sx)));
    const gy = Math.min(A.gh - 1, Math.max(0, Math.floor(y / A.sy)));
    return A.lum[gy * A.gw + gx];
  };

  /* Рамки без поиска: клетки, где больше всего краёв, с небольшим разбросом. Доли карточки. */
  function autoBoxes(A, n, rng, W, H, gap) {
    const cols = 9;
    const rows = Math.max(6, Math.round((cols * H) / W));
    const cw = A.gw / cols;
    const ch = A.gh / rows;
    const cells = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        let e = 0;
        for (let y = Math.floor(r * ch); y < Math.floor((r + 1) * ch); y++) {
          for (let x = Math.floor(c * cw); x < Math.floor((c + 1) * cw); x++) e += A.edge[y * A.gw + x];
        }
        cells.push({ r, c, e: e / (cw * ch) + rng() * 0.04 });
      }
    }
    cells.sort((a, b) => b.e - a.e);
    const out = [];
    const taken = new Set();
    for (const cell of cells) {
      if (out.length >= n) break;
      const key = `${cell.r},${cell.c}`;
      if (taken.has(key)) continue;
      taken.add(key);
      [[0, 1], [1, 0], [0, -1], [-1, 0]].forEach(([dr, dc]) => { if (rng() < 0.5) taken.add(`${cell.r + dr},${cell.c + dc}`); });
      const span = rng() < 0.3 ? 2 : 1;
      const w = (span * (0.7 + rng() * 0.5)) / cols;
      const h = (span * (0.8 + rng() * 0.9)) / rows;
      const x = (cell.c + 0.5) / cols - w / 2 + (rng() - 0.5) * 0.3 / cols;
      const y = (cell.r + 0.5) / rows - h / 2 + (rng() - 0.5) * 0.3 / rows;
      const b = { x: Math.max(0.01, Math.min(0.99 - w, x)), y: Math.max(0.01, Math.min(0.99 - h, y)), w, h };
      /* рамки не налезают друг на друга, иначе подписи сливаются */
      const g = gap || 0;
      if (out.some((o) => b.x < o.x + o.w + g && o.x < b.x + b.w + g && b.y < o.y + o.h + g * 1.6 && o.y < b.y + b.h + g * 1.6)) continue;
      out.push(b);
    }
    return out;
  }

  const words = (text, def) => {
    const list = String(text || def || '').split(/[,\n]/).map((w) => w.trim()).filter(Boolean);
    return list.length ? list : [''];
  };

  function plate(ctx, text, x, y, size, bg, fg, pad) {
    ctx.font = `${wt(600)} ${size}px ${face(SANS)}`;
    const w = ctx.measureText(text).width + pad * 2;
    const h = size * 1.35;
    ctx.fillStyle = bg;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = fg;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + pad, y + h / 2 + size * 0.04);
    return { w, h };
  }

  /* ---------- эффекты с рамками ---------- */
  function detect(ctx, boxes, W, H, u, col, fx, rng) {
    if (fx.style === 'tab') {
      /* тонкая рамка и залитый флажок на верхнем крае справа */
      ctx.strokeStyle = col;
      ctx.fillStyle = col;
      ctx.lineWidth = 1.6 * u;
      boxes.forEach((b) => {
        const x = b.x * W, y = b.y * H, w = b.w * W, h = b.h * H;
        ctx.strokeRect(x, y, w, h);
        const tw = Math.max(28 * u, w * (0.35 + rng() * 0.2));
        const th = Math.max(9 * u, Math.min(18 * u, h * 0.12));
        ctx.fillRect(x + w - tw, y - th, tw, th);
      });
      return;
    }
    const name = words(fx.text, 'Person');
    ctx.lineWidth = 2.2 * u;
    boxes.forEach((b, i) => {
      const x = b.x * W, y = b.y * H, w = b.w * W, h = b.h * H;
      ctx.strokeStyle = col;
      ctx.strokeRect(x, y, w, h);
      const pct = b.score != null ? Math.round(b.score * 100) : Math.round(11 + rng() * 80);
      const label = `${b.label && !fx.own ? b.label : name[i % name.length]} ${pct}%`;
      plate(ctx, label, x - 1 * u, y - 30 * u, 22 * u, col, '#111', 6 * u);
    });
  }

  /* овалы, на каждом точка, точки соединены по порядку, номера у точки и у края */
  function rings(ctx, boxes, W, H, u, col, fx, rng) {
    const list = boxes.map((b) => ({ cx: (b.x + b.w / 2) * W, cy: (b.y + b.h / 2) * H, w: b.w * W, h: b.h * H })).sort((a, b) => a.cy - b.cy);
    ctx.save();
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = 1.3 * u;
    list.forEach((b) => {
      ctx.beginPath();
      ctx.ellipse(b.cx, b.cy, Math.max(b.w, 60 * u) * (1 + rng() * 0.6), Math.max(b.h, 40 * u) * (0.4 + rng() * 0.25), 0, 0, Math.PI * 2);
      ctx.stroke();
    });
    const dots = list.map((b) => [b.cx + (rng() - 0.5) * b.w * 0.6, b.cy + (rng() - 0.5) * b.h * 0.3]);
    ctx.lineWidth = 2.2 * u;
    ctx.beginPath();
    dots.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
    ctx.font = `${wt(300)} ${24 * u}px ${face(SANS)}`;
    ctx.textBaseline = 'middle';
    dots.forEach(([x, y], i) => {
      ctx.beginPath();
      ctx.ellipse(x, y, 13 * u, 8 * u, 0, 0, Math.PI * 2);
      ctx.fill();
      const n = String(i + 1).padStart(2, '0');
      ctx.fillText(n, x + 26 * u, y);
      ctx.fillText(n, 28 * u, y);
    });
    ctx.restore();
  }

  function objects(ctx, boxes, W, H, u, col, fx, rng) {
    if (fx.style === 'rings') return rings(ctx, boxes, W, H, u, col, fx, rng);
    const name = words(fx.text, 'Object')[0];
    const c = boxes.map((b) => [(b.x + b.w / 2) * W, (b.y + b.h / 2) * H]);
    ctx.save();
    ctx.strokeStyle = col;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 1.8 * u;
    ctx.setLineDash([7 * u, 6 * u]);
    ctx.beginPath();
    c.forEach((p, i) => {
      const near = c.map((q, j) => [j, Math.hypot(q[0] - p[0], q[1] - p[1])]).filter(([j]) => j !== i).sort((a, b) => a[1] - b[1]);
      near.slice(0, 2).forEach(([j]) => { if (j > i || rng() < 0.4) { ctx.moveTo(p[0], p[1]); ctx.lineTo(c[j][0], c[j][1]); } });
      if (rng() < 0.25 && c.length > 3) { const j = Math.floor(rng() * c.length); ctx.moveTo(p[0], p[1]); ctx.lineTo(c[j][0], c[j][1]); }
    });
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.6 * u;
    boxes.forEach((b, i) => {
      const x = b.x * W, y = b.y * H, w = b.w * W, h = b.h * H;
      ctx.strokeRect(x, y, w, h);
      plate(ctx, `${name} ${i + 1}`.trim(), x, y, 19 * u, col, '#111', 5 * u);
    });
  }

  function hudArcs(ctx, boxes, W, H, u, col, fx, rng) {
    const c = boxes.map((b) => [(b.x + b.w / 2) * W, (b.y + b.h / 2) * H]);
    ctx.save();
    /* пунктирные дуги со стрелками между рамками */
    ctx.strokeStyle = '#ffffff';
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 1.4 * u;
    ctx.setLineDash([6 * u, 5 * u]);
    const arc = (a, b, lift) => {
      const mx = (a[0] + b[0]) / 2;
      const my = Math.min(a[1], b[1]) - lift;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.quadraticCurveTo(mx, my, b[0], b[1]);
      ctx.stroke();
      /* стрелка в вершине дуги */
      const tx = 0.25 * a[0] + 0.5 * mx + 0.25 * b[0];
      const ty = 0.25 * a[1] + 0.5 * my + 0.25 * b[1];
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      ctx.save();
      ctx.setLineDash([]);
      ctx.translate(tx, ty);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(-5 * u, -4 * u);
      ctx.lineTo(2 * u, 0);
      ctx.lineTo(-5 * u, 4 * u);
      ctx.stroke();
      ctx.restore();
    };
    c.forEach((p, i) => {
      if (rng() < 0.55) {
        const j = Math.floor(rng() * c.length);
        if (j !== i) arc(p, c[j], H * (0.04 + rng() * 0.16));
      }
    });
    if (c.length > 1) {
      const xs = c.slice().sort((a, b) => a[0] - b[0]);
      arc(xs[0], xs[xs.length - 1], H * 0.45);
    }
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = 1.3 * u;
    /* пара длинных линий через весь кадр, как направляющие */
    if (c.length) {
      const g = boxes[Math.floor(rng() * boxes.length)];
      ctx.beginPath();
      ctx.moveTo(0, g.y * H);
      ctx.lineTo(W, g.y * H);
      ctx.moveTo(g.x * W + g.w * W * 2, 0);
      ctx.lineTo(g.x * W + g.w * W * 2, H);
      ctx.stroke();
    }
    ctx.font = `${wt(400)} ${12 * u}px ${face(MONO)}`;
    ctx.textBaseline = 'bottom';
    boxes.forEach((b) => {
      const x = b.x * W, y = b.y * H, w = b.w * W, h = b.h * H;
      ctx.strokeStyle = col;
      ctx.strokeRect(x, y, w, h);
      ctx.fillRect(x + w / 2 - 2.5 * u, y + h / 2 - 2.5 * u, 5 * u, 5 * u);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`x: ${Math.round(x * 2.4)}  y: ${Math.round(y * 2.4)}`, x, y - 3 * u);
      ctx.fillStyle = col;
    });
    ctx.restore();
  }

  function hud(ctx, boxes, W, H, u, col, fx, rng) {
    if (fx.style === 'arcs') return hudArcs(ctx, boxes, W, H, u, col, fx, rng);
    const cx = W / 2, cy = H * 0.42;
    const hub = 46 * u;
    ctx.save();
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    /* столбики цифр, как бегущие данные */
    ctx.globalAlpha = 0.55;
    ctx.font = `${wt(400)} ${12 * u}px ${face(MONO)}`;
    ctx.textBaseline = 'top';
    const strips = 3 + Math.floor(rng() * 3);
    for (let s = 0; s < strips; s++) {
      const sx = (0.08 + rng() * 0.84) * W;
      const sy = rng() * H * 0.5;
      const len = 10 + Math.floor(rng() * 30);
      for (let k = 0; k < len; k++) {
        if (rng() < 0.25) continue;
        const v = rng() < 0.5 ? '0' : rng() < 0.5 ? '00' : rng() < 0.5 ? '0 0' : '1';
        ctx.fillText(v, sx + (rng() < 0.2 ? 12 * u : 0), sy + k * 16 * u);
      }
    }
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 1.1 * u;
    ctx.beginPath();
    boxes.forEach((b) => {
      const bx = (b.x + b.w / 2) * W, by = (b.y + b.h / 2) * H;
      ctx.moveTo(cx, cy);
      ctx.lineTo(bx, by);
    });
    ctx.stroke();
    ctx.lineWidth = 1.5 * u;
    ctx.strokeRect(cx - hub / 2, cy - hub * 0.35, hub, hub * 0.7);
    ctx.font = `${wt(400)} ${15 * u}px ${face(MONO)}`;
    ctx.textBaseline = 'alphabetic';
    boxes.forEach((b) => {
      const x = b.x * W, y = b.y * H, w = b.w * W, h = b.h * H;
      const s = Math.min(w, h) * (0.35 + rng() * 0.4);
      const bx = x + w / 2, by = y + h / 2;
      ctx.lineWidth = 1.5 * u;
      ctx.strokeRect(bx - s / 2, by - s / 2, s, s);
      ctx.fillRect(bx - 2.5 * u, by - 2.5 * u, 5 * u, 5 * u);
      if (rng() < 0.35) { ctx.lineWidth = 1 * u; ctx.strokeRect(x, y, w, h); }
      const label = `x: ${Math.round(bx)} y: ${Math.round(by)}`;
      ctx.fillText(label, bx + s / 2 + 5 * u, by - s / 2 + 12 * u);
    });
    ctx.restore();
  }

  function tags(ctx, boxes, W, H, u, col, fx, rng) {
    const list = words(fx.text, byId('tags').text);
    ctx.save();
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.shadowColor = col;
    ctx.shadowBlur = 14 * u;
    ctx.lineWidth = 5 * u;
    ctx.font = `${wt(300)} ${38 * u}px ${face(SANS)}`;
    ctx.textBaseline = 'top';
    boxes.forEach((b, i) => {
      const x = b.x * W, y = b.y * H, w = b.w * W, h = b.h * H;
      const word = list[i % list.length];
      const leader = word.includes('?') || (i % 4 === 3);
      ctx.strokeRect(x, y, w, h);
      const tw = ctx.measureText(word).width;
      if (leader) {
        const lx = Math.max(16 * u, Math.min(W - tw - 16 * u, x - tw * 0.6));
        const ly = Math.min(H - 50 * u, y + h + 70 * u);
        ctx.lineWidth = 4 * u;
        ctx.beginPath();
        ctx.moveTo(x, y + h);
        ctx.lineTo(lx + tw * 0.6, ly - 6 * u);
        ctx.stroke();
        ctx.lineWidth = 5 * u;
        ctx.fillText(word, lx, ly);
      } else {
        const lx = Math.max(10 * u, Math.min(W - tw - 10 * u, x + w - tw));
        ctx.fillText(word, lx, Math.min(H - 46 * u, y + h + 8 * u));
      }
    });
    ctx.restore();
  }

  /* ---------- точки по краям ---------- */
  let dotSprite = null;
  let dotColor = '';
  function sprite(col) {
    if (dotSprite && dotColor === col) return dotSprite;
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, '#fff6e0');
    g.addColorStop(0.18, col);
    g.addColorStop(0.45, col + '66');
    g.addColorStop(1, col + '00');
    x.fillStyle = g;
    x.fillRect(0, 0, 32, 32);
    dotSprite = c;
    dotColor = col;
    return c;
  }

  function grain(ctx, W, H, amount, rng) {
    const n = document.createElement('canvas');
    n.width = n.height = 128;
    const x = n.getContext('2d');
    const img = x.createImageData(128, 128);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = rng() * 255;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    ctx.save();
    ctx.globalAlpha = amount;
    ctx.globalCompositeOperation = 'overlay';
    ctx.fillStyle = ctx.createPattern(n, 'repeat');
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  function points(ctx, A, W, H, u, col, fx, rng) {
    ctx.save();
    ctx.fillStyle = 'rgba(10,10,12,.35)';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    grain(ctx, W, H, 0.35, rng);
    const cand = [];
    for (let i = 0; i < A.edge.length; i++) if (A.edge[i] > 0.28) cand.push(i);
    const n = Math.round(220 * (fx.amount || 1));
    const spr = sprite(col.length === 7 ? col : '#ff5a1f');
    const r = 12 * u;
    const picked = [];
    for (let k = 0; k < n && cand.length; k++) {
      const i = cand[Math.floor(rng() * cand.length)];
      const x = ((i % A.gw) + rng()) * A.sx;
      const y = (Math.floor(i / A.gw) + rng()) * A.sy;
      picked.push([x, y]);
      ctx.drawImage(spr, x - r, y - r, r * 2, r * 2);
    }
    /* две рамки-прицела на самых густых местах */
    const best = (skip) => {
      let bi = -1, be = -1;
      picked.forEach(([x, y], i) => {
        if (skip && Math.hypot(x - skip[0], y - skip[1]) < W * 0.3) return;
        let e = 0;
        picked.forEach(([a, b]) => { if (Math.abs(a - x) < 60 * u && Math.abs(b - y) < 60 * u) e++; });
        if (e > be) { be = e; bi = i; }
      });
      return picked[bi];
    };
    const a = best(null);
    const b = a && best(a);
    ctx.save();
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    [[a, 150 * u], [b, 80 * u]].forEach(([p, s], k) => {
      if (!p) return;
      ctx.lineWidth = 2 * u;
      ctx.strokeRect(p[0] - s / 2, p[1] - s / 2, s, s);
      ctx.fillRect(p[0] - s / 2 - 4 * u, p[1] - s / 2 - 4 * u, 8 * u, 8 * u);
      const q = s * 0.22;
      ctx.strokeRect(p[0] - q / 2, p[1] - q / 2, q, q);
      ctx.lineWidth = 2.4 * u;
      ctx.beginPath();
      ctx.moveTo(p[0] + q / 2, p[1] - q / 2);
      ctx.lineTo(k === 0 ? W * 0.94 : p[0] + s * 1.6, k === 0 ? p[1] - H * 0.12 : p[1] - s * 0.9);
      ctx.stroke();
    });
    ctx.restore();
  }

  /* ---------- буквы ---------- */
  /* по умолчанию латиница: строчные чаще, немного заглавных и цифр */
  const GLYPHS = 'abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ69';
  function glyph(ctx, ch, x, y, size, rng) {
    const flip = rng() < 0.3;
    ctx.save();
    ctx.translate(x, y);
    if (flip) ctx.rotate(Math.PI);
    ctx.font = `${wt(400)} ${size}px ${face(SERIF)}`;
    ctx.fillText(ch, 0, 0);
    ctx.restore();
  }

  function letterField(ctx, W, H, u, col, fx, rng, inBand) {
    const step = 36 * u / Math.sqrt(fx.amount || 1);
    const cols = Math.floor(W / step);
    const rows = Math.floor(H / (step * 1.15));
    const word = String(fx.text || '').replace(/\s+/g, '').split('');
    ctx.save();
    ctx.fillStyle = col;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let wi = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const p = inBand(c / cols, r / rows);
        if (p <= 0) continue;
        const x = (c + 0.5) * step + (W - cols * step) / 2;
        const y = (r + 0.5) * step * 1.15 + (H - rows * step * 1.15) / 2;
        /* своё слово прячется по порядку среди случайных букв */
        if (word.length && wi < word.length && rng() < 0.08 * p) {
          ctx.save();
          ctx.font = `${wt(600)} ${28 * u}px ${face(SERIF)}`;
          ctx.fillText(word[wi++], x, y);
          ctx.restore();
          continue;
        }
        if (rng() > p) continue;
        glyph(ctx, GLYPHS[Math.floor(rng() * GLYPHS.length)], x, y, (22 + rng() * 8) * u, rng);
      }
    }
    ctx.restore();
  }

  function frameLetters(ctx, W, H, u, col, fx, rng) {
    letterField(ctx, W, H, u, col, fx, rng, (fx0, fy0) => {
      const ix = 0.12, iy = 0.1, band = 0.11;
      if (fx0 < ix || fx0 > 1 - ix || fy0 < iy || fy0 > 1 - iy) return 0;
      const d = Math.min(fx0 - ix, 1 - ix - fx0, (fy0 - iy) * (H / W), (1 - iy - fy0) * (H / W));
      if (d > band) return 0.04;
      return d < 0.03 ? 0.9 : 0.5 - d * 2;
    });
  }

  function colLetters(ctx, W, H, u, col, fx, rng) {
    const n = 5 + Math.floor(rng() * 4);
    const colsX = Array.from({ length: n }, () => 0.06 + rng() * 0.88);
    const spans = colsX.map(() => [rng() * 0.3, 0.55 + rng() * 0.4]);
    letterField(ctx, W, H, u, col, fx, rng, (fx0, fy0) => {
      for (let i = 0; i < n; i++) {
        if (Math.abs(fx0 - colsX[i]) < 0.035 && fy0 > spans[i][0] && fy0 < spans[i][1]) return 0.55;
      }
      return 0.008;
    });
  }

  /* ---------- пиксели со словом ---------- */
  function pixels(ctx, W, H, u, col, fx, rng) {
    const S = 50 * u / Math.sqrt(fx.amount || 1);
    const x0 = W * 0.13, y0 = H * 0.18;
    const cols = Math.floor((W * 0.74) / S);
    const rows = Math.floor((H * 0.64) / S);
    const on = new Set();
    const walks = Math.round(cols * rows * 0.035);
    for (let k = 0; k < walks; k++) {
      let c = Math.floor(rng() * cols), r = Math.floor(rng() * rows);
      const dc = rng() < 0.5 ? 1 : -1;
      const len = rng() < 0.35 ? 1 : 2 + Math.floor(rng() * 4);
      for (let i = 0; i < len; i++) {
        if (c >= 0 && c < cols && r >= 0 && r < rows) on.add(r * cols + c);
        if (rng() < 0.75) c += dc;
        r += rng() < 0.85 ? 1 : 0;
      }
    }
    const cells = [...on].sort((a, b) => a - b);
    const word = String(fx.text || '').toUpperCase().replace(/\s+/g, '').split('');
    const marks = new Map();
    word.forEach((ch, i) => {
      if (!cells.length) return;
      const k = Math.floor(((i + 0.5) / word.length) * cells.length);
      marks.set(cells[Math.min(cells.length - 1, k)], ch);
    });
    ctx.save();
    ctx.fillStyle = col;
    cells.forEach((i) => {
      const x = x0 + (i % cols) * S;
      const y = y0 + Math.floor(i / cols) * S;
      ctx.fillRect(x + 0.6 * u, y + 0.6 * u, S - 1.2 * u, S - 1.2 * u);
    });
    ctx.fillStyle = '#ffffff';
    ctx.font = `${wt(700)} ${S * 0.5}px ${face(SANS)}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    marks.forEach((ch, i) => {
      ctx.fillText(ch, x0 + (i % cols) * S + S / 2, y0 + Math.floor(i / cols) * S + S / 2 + S * 0.03);
    });
    ctx.restore();
  }

  /* ---------- ASCII ---------- */
  const RAMP = '@%#$&8B*+=~^;:-,.` ';
  const JUNK = '()<>{}[]¥$§±×÷¿¡©®µ°ÆØÔÛ%#@&';
  function ascii(ctx, A, W, H, u, col, fx, rng) {
    const style = fx.style || 'fade';
    /* свои знаки из поля текста: например ? или 0123%{} */
    const own = fx.own && fx.text ? [...String(fx.text).replace(/\s+/g, '')] : null;
    const pick = (l) => (own ? own[Math.floor(rng() * own.length)] : RAMP[Math.min(RAMP.length - 1, Math.floor(l * RAMP.length))]);
    const step = 19 * u / Math.sqrt(fx.amount || 1);
    let lo = 1, hi = 0;
    A.lum.forEach((v) => { if (v < lo) lo = v; if (v > hi) hi = v; });
    const span = Math.max(0.05, hi - lo);
    const L = (x, y) => (lumAt(A, x, y) - lo) / span;
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    if (style === 'full') {
      /* весь кадр знаками на чёрном: светлое плотнее и ярче */
      ctx.fillStyle = '#05060a';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = col;
      ctx.font = `${wt(500)} ${step * 1.05}px ${face(MONO)}`;
      for (let y = step / 2; y < H; y += step * 1.05) {
        for (let x = step / 2; x < W; x += step * 0.62) {
          const l = L(x, y);
          if (l < 0.12 || rng() > l * 1.2) continue;
          ctx.globalAlpha = Math.min(1, 0.25 + l * 0.75);
          ctx.fillText(pick(1 - l), x, y);
        }
      }
    } else if (style === 'boxed' || style === 'paper') {
      /* boxed: цифры на цветном листе, часть в рамках и на белых плашках; paper: тёмные знаки на бумаге */
      const boxed = style === 'boxed';
      ctx.fillStyle = boxed ? col : '#ecebe7';
      ctx.fillRect(0, 0, W, H);
      const s = boxed ? step * 1.6 : step * 0.8;
      const set = own || (boxed ? [...'0123456789%{}'] : null);
      ctx.font = `${wt(boxed ? 700 : 500)} ${s * 0.82}px ${face(MONO)}`;
      ctx.lineWidth = Math.max(1, 1.4 * u);
      /* знаки встают на предмет: фон узнаём по краю кадра, чем дальше яркость от фона, тем гуще */
      const rim = [];
      for (let i = 0; i < A.lum.length; i++) {
        const gx = i % A.gw, gy = Math.floor(i / A.gw);
        if (gx === 0 || gy === 0 || gx === A.gw - 1 || gy === A.gh - 1) rim.push((A.lum[i] - lo) / span);
      }
      rim.sort((a, b) => a - b);
      const bg = rim[Math.floor(rim.length / 2)] || 0;
      const far = Math.max(0.05, bg, 1 - bg);
      for (let y = s / 2; y < H; y += s * (boxed ? 1.15 : 1.1)) {
        for (let x = s / 2; x < W; x += s * (boxed ? 0.9 : 0.75)) {
          const dark = Math.abs(L(x, y) - bg) / far;
          if (dark < (boxed ? 0.5 : 0.35) || rng() > dark * 1.15) continue;
          const ch = set ? set[Math.floor(rng() * set.length)] : RAMP[Math.min(RAMP.length - 1, Math.floor((1 - dark) * RAMP.length))];
          if (!boxed) {
            ctx.fillStyle = '#1d1d1d';
            ctx.globalAlpha = Math.min(1, 0.35 + dark * 0.65);
            ctx.fillText(ch, x, y);
            continue;
          }
          const k = rng();
          const bw = s * 0.8, bh = s * 1.05;
          if (k < 0.1) {
            /* белая плашка, знак цветом листа */
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(x - bw / 2, y - bh / 2, bw, bh);
            ctx.fillStyle = col;
            ctx.fillText(ch, x, y);
          } else if (k < 0.14) {
            ctx.fillStyle = rng() < 0.5 ? '#ff5ad1' : '#3fc0ff';
            ctx.fillText('[]', x, y);
          } else {
            ctx.fillStyle = '#ffffff';
            ctx.fillText(ch, x, y);
            if (k > 0.82) {
              ctx.strokeStyle = '#ffffff';
              ctx.strokeRect(x - bw / 2, y - bh / 2, bw, bh);
            }
          }
        }
      }
    } else {
      /* знаки с одной стороны кадра, к краю редеют */
      const edgeX = (y) => W * (0.42 + 0.2 * Math.sin(y / H * 5.2 + rng() * 0.3));
      ctx.textAlign = 'left';
      ctx.fillStyle = col;
      ctx.font = `${wt(600)} ${step * 1.05}px ${face(MONO)}`;
      for (let y = step / 2; y < H; y += step * 1.1) {
        const lim = edgeX(y);
        for (let x = step / 2; x < W; x += step * 0.62) {
          const fade = 1 - Math.max(0, (x - lim) / (W * 0.18));
          if (fade <= 0 || rng() > fade) continue;
          const l = L(x, y);
          const dark = 1 - l;
          if (dark < 0.25 || rng() > dark * 0.95) continue;
          const ch = own ? pick(l) : rng() < 0.25 ? JUNK[Math.floor(rng() * JUNK.length)] : pick(l);
          ctx.globalAlpha = Math.min(1, 0.25 + dark * 0.75);
          ctx.fillText(ch, x, y);
        }
      }
    }
    ctx.restore();
  }

  /* ---------- азбука Морзе со звёздами на нитях ---------- */
  const MORSE = {
    A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..', M: '--',
    N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
    А: '.-', Б: '-...', В: '.--', Г: '--.', Д: '-..', Е: '.', Ё: '.', Ж: '...-', З: '--..', И: '..', Й: '.---', К: '-.-', Л: '.-..', М: '--',
    Н: '-.', О: '---', П: '.--.', Р: '.-.', С: '...', Т: '-', У: '..-', Ф: '..-.', Х: '....', Ц: '-.-.', Ч: '---.', Ш: '----', Щ: '--.-',
    Ъ: '--.--', Ы: '-.--', Ь: '-..-', Э: '..-..', Ю: '..--', Я: '.-.-',
    0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.',
  };
  function sparkle(ctx, x, y, r) {
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      const rr = k % 2 ? r * 0.35 : r;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
  }
  function morse(ctx, W, H, u, col, fx, rng) {
    const text = String(fx.text || 'STAY').toUpperCase().slice(0, 14);
    const dot = 9 * u, dash = 38 * u, gap = 8 * u, letterGap = 24 * u;
    const items = [];
    let x = 0;
    [...text].forEach((ch) => {
      if (ch === ' ') { x += letterGap; return; }
      const code = MORSE[ch];
      if (!code) return;
      [...code].forEach((m) => {
        const w = m === '.' ? dot * 2 : dash;
        items.push({ x, w, m });
        x += w + gap;
      });
      x += letterGap - gap;
    });
    const total = Math.max(1, x - letterGap);
    const k = Math.min(1, (W * 0.72) / total);
    const left = W * 0.17;
    const base = H * 0.86;
    ctx.save();
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    items.forEach((it) => {
      const cx = left + (it.x + it.w / 2) * k;
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = 1.1 * u;
      ctx.beginPath();
      ctx.moveTo(cx, rng() < 0.45 ? 0 : H * (0.1 + rng() * 0.3));
      ctx.lineTo(cx, base);
      ctx.stroke();
      ctx.globalAlpha = 1;
      if (rng() < 0.85) sparkle(ctx, cx, H * (0.12 + rng() * 0.32), 9 * u);
      if (it.m === '.') {
        ctx.beginPath();
        ctx.arc(cx, base, dot * k + 1.5 * u, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(left + it.x * k, base - 5 * u, it.w * k, 10 * u);
      }
    });
    /* подпись мелко внизу */
    ctx.font = `${wt(500)} ${15 * u}px ${face(MONO)}`;
    ctx.textBaseline = 'top';
    ctx.globalAlpha = 0.9;
    ctx.fillText([...text].join(' '), left, base + 40 * u);
    ctx.restore();
  }

  /* ---------- слова на нитях: нить тянется от слова вниз до первого края на фото ---------- */
  function threads(ctx, A, W, H, u, col, fx, rng) {
    const list = String(fx.text || '').trim().split(/\s+/).filter(Boolean).slice(0, 12);
    if (!list.length) return;
    const top = H * (0.3 + rng() * 0.12);
    const left = W * 0.26;
    const right = W * 0.74;
    ctx.save();
    ctx.fillStyle = col;
    ctx.strokeStyle = col;
    ctx.font = `${wt(700)} ${24 * u}px ${face(SANS)}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineWidth = 2 * u;
    list.forEach((word, i) => {
      const x = list.length === 1 ? W / 2 : left + ((right - left) * i) / (list.length - 1);
      const gx = Math.min(A.gw - 2, Math.max(1, Math.round(x / A.sx)));
      /* яркость полоской в 5 клеток; мелкие блики вроде звёзд не считаются, нужен устойчивый перепад */
      const band = (gy) => {
        let v = 0;
        for (let dx = -2; dx <= 2; dx++) v += A.lum[gy * A.gw + Math.min(A.gw - 1, Math.max(0, gx + dx))];
        return v / 5;
      };
      let end = H * (0.55 + rng() * 0.2);
      const start = Math.round((top + 30 * u) / A.sy);
      let base = 0;
      for (let k = 0; k < 4; k++) base += band(start + k);
      base /= 4;
      for (let gy = start + Math.round((H * 0.06) / A.sy); gy < A.gh - 4; gy++) {
        if (Math.abs(band(gy) - base) > 0.16 && Math.abs(band(gy + 2) - base) > 0.16 && Math.abs(band(gy + 4) - base) > 0.16) { end = gy * A.sy; break; }
        base = base * 0.97 + band(gy) * 0.03;
      }
      ctx.fillText(word, x, top);
      ctx.beginPath();
      ctx.moveTo(x, top + 12 * u);
      ctx.lineTo(x, end);
      ctx.stroke();
    });
    ctx.restore();
  }

  /* ---------- научный график: панели с осями и точками по месяцам ---------- */
  function graph(ctx, W, H, u, col, fx, rng) {
    const raw = String(fx.text || '');
    const ticks = raw.includes(',') ? raw.split(',').map((x) => x.trim()) : [...raw.replace(/\s+/g, '')];
    const cols = 2;
    const rows = (fx.amount || 1) > 1.3 ? 4 : (fx.amount || 1) < 0.7 ? 2 : 3;
    const x0 = W * 0.16, x1 = W * 0.86, y0 = H * 0.08, y1 = H * 0.88;
    const pw = (x1 - x0) / cols, ph = (y1 - y0) / rows;
    ctx.save();
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = 2 * u;
    ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
    ctx.beginPath();
    for (let c = 1; c < cols; c++) { ctx.moveTo(x0 + c * pw, y0); ctx.lineTo(x0 + c * pw, y1); }
    for (let r = 1; r < rows; r++) { ctx.moveTo(x0, y0 + r * ph); ctx.lineTo(x1, y0 + r * ph); }
    ctx.stroke();
    const vals = ['0,4', '0,2', '0', '-0,2', '-0,4'];
    let letter = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const px = x0 + c * pw, py = y0 + r * ph;
        const mid = py + ph / 2;
        const k = (ph * 0.42) / 0.45;
        ctx.lineWidth = 1.4 * u;
        ctx.beginPath();
        ctx.moveTo(px, mid);
        ctx.lineTo(px + pw, mid);
        ctx.stroke();
        if (c === 0) {
          ctx.font = `${wt(500)} ${12 * u}px ${face(SANS)}`;
          ctx.textAlign = 'right';
          ctx.textBaseline = 'middle';
          vals.forEach((v, i) => {
            const y = mid - (0.4 - i * 0.2) * k;
            ctx.fillText(v, px - 12 * u, y);
            ctx.fillRect(px - 7 * u, y - 0.7 * u, 7 * u, 1.4 * u);
          });
        }
        ctx.font = `${wt(500)} ${24 * u}px ${face(SANS)}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(String.fromCharCode(65 + letter++), px + 12 * u, py + 10 * u);
        /* точки идут плавной волной с небольшим шумом */
        const n = Math.max(2, ticks.length || 12);
        const amp = 0.15 + rng() * 0.25;
        const ph0 = rng() * Math.PI * 2;
        const trend = (rng() - 0.5) * 0.4;
        for (let i = 0; i < n; i++) {
          const t = i / (n - 1);
          const v = Math.max(-0.45, Math.min(0.45, amp * Math.sin(ph0 + t * Math.PI * 1.6) + trend * (t - 0.5) + (rng() - 0.5) * 0.12));
          ctx.beginPath();
          ctx.arc(px + pw * (0.06 + t * 0.88), mid - v * k, 3.6 * u, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.font = `${wt(700)} ${15 * u}px ${face(SANS)}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let c = 0; c < cols; c++) {
      ticks.forEach((tk, i) => {
        const t = ticks.length > 1 ? i / (ticks.length - 1) : 0.5;
        ctx.fillText(tk, x0 + c * pw + pw * (0.06 + t * 0.88), y1 + 10 * u);
      });
    }
    ctx.restore();
  }

  /* ---------- круг со спицами и подписями по краям ---------- */
  function circle(ctx, A, W, H, u, col, fx, rng) {
    const list = words(fx.text, '').slice(0, 12);
    const k = Math.ceil(list.length / 2);
    const cx = W / 2, cy = H / 2;
    const R = Math.min(W, H) * 0.4;
    ctx.save();
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    /* точки внутри круга, гуще там, где на фото есть детали */
    const n = Math.round(260 * (fx.amount || 1));
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2;
      const d = Math.sqrt(rng()) * R * 0.95;
      const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
      const gx = Math.min(A.gw - 1, Math.floor(x / A.sx)), gy = Math.min(A.gh - 1, Math.floor(y / A.sy));
      if (rng() > 0.35 + A.edge[gy * A.gw + gx] * 1.5) continue;
      ctx.beginPath();
      ctx.arc(x, y, (1.5 + rng() * 3) * u, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.lineWidth = 3.2 * u;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.stroke();
    const size = 30 * u;
    ctx.font = `${wt(400)} ${size}px ${face(SANS)}`;
    ctx.textAlign = 'center';
    const topY = Math.max(size * 1.2, cy - R - size * 1.4);
    const botY = Math.min(H - size * 0.5, cy + R + size * 1.6);
    const xs = Array.from({ length: k }, (_, i) => (k === 1 ? cx : W * (0.1 + (0.8 * i) / (k - 1))));
    ctx.lineWidth = 1.6 * u;
    xs.forEach((x, i) => {
      const top = list[i];
      const bottom = list[k + (k - 1 - i)];
      const ax = x, ay = topY + 10 * u;
      const bx = 2 * cx - x, by = 2 * cy - ay;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.textBaseline = 'bottom';
      if (top) ctx.fillText(top, ax, topY);
      ctx.textBaseline = 'top';
      if (bottom) ctx.fillText(bottom, bx, by + 6 * u);
    });
    void botY;
    ctx.restore();
  }

  /* ---------- диаграмма: сетка, косые линии, кривые и шкалы ---------- */
  function chart(ctx, W, H, u, col, fx, rng) {
    const x0 = W * 0.2, x1 = W * 0.84, y0 = H * 0.05, y1 = H * 0.92;
    const w = x1 - x0, h = y1 - y0;
    const step = (w / 16) / Math.sqrt(fx.amount || 1);
    ctx.save();
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, y0, w, h);
    ctx.clip();
    ctx.globalAlpha = 0.8;
    ctx.lineWidth = 1 * u;
    ctx.beginPath();
    for (let x = x0; x <= x1 + 1; x += step) { ctx.moveTo(x, y0); ctx.lineTo(x, y1); }
    for (let y = y0; y <= y1 + 1; y += step * 1.5) { ctx.moveTo(x0, y); ctx.lineTo(x1, y); }
    ctx.stroke();
    /* косые линии */
    ctx.lineWidth = 1.2 * u;
    ctx.beginPath();
    const slope = 0.8 + rng() * 0.5;
    for (let k = -h; k < w + h; k += step * 2.2) {
      ctx.moveTo(x0 + k, y0);
      ctx.lineTo(x0 + k - h / slope, y1);
    }
    ctx.stroke();
    /* кривые, расходятся веером снизу слева */
    ctx.lineWidth = 1.6 * u;
    for (let i = 1; i <= 9; i++) {
      ctx.beginPath();
      for (let t = 0; t <= 1.001; t += 0.02) {
        const x = x0 + t * w;
        const y = y1 - h * (i / 9) * 1.1 * Math.pow(t, 0.55 + i * 0.05);
        if (t === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
    ctx.lineWidth = 1.6 * u;
    ctx.strokeRect(x0, y0, w, h);
    /* толстый пунктир по диагонали */
    ctx.lineWidth = 5 * u;
    ctx.setLineDash([14 * u, 7 * u]);
    ctx.beginPath();
    ctx.moveTo(x0 + w * 0.05, y0 + h * 0.86);
    ctx.lineTo(x1, y0 + h * 0.53);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = `${wt(400)} ${13 * u}px ${face(SANS)}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= 14; i++) ctx.fillText(String(45 - i * 5), x0 - 8 * u, y0 + (h * i) / 14);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ['0,000', '0,005', '0,010', '0,015'].forEach((v, i) => ctx.fillText(v, x0 + (w * i) / 3.3, y0 - 4 * u));
    /* небольшой блок «условных обозначений» */
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const lines = [fx.text || 'SYMBOLS', 'h = enthalpy, kJ/kg', 'x = moisture, kg/kg', 'φ = relative humidity', 't = dry-bulb, °C'];
    lines.forEach((l, i) => {
      ctx.font = `${wt(i ? 400 : 700)} ${(i ? 12 : 15) * u}px ${face(SANS)}`;
      ctx.fillText(l, x0 + w * 0.6, y0 + h * 0.74 + i * 18 * u);
    });
    ctx.restore();
  }

  /* ---------- слова столбиками: каждое слово повёрнуто и стоит в своей колонке ---------- */
  function vwords(ctx, W, H, u, col, fx, rng) {
    const list = String(fx.text || '').trim().toUpperCase().split(/\s+/).filter(Boolean).slice(0, 40);
    if (!list.length) return;
    const step = (W * 0.92) / list.length;
    const size = Math.min(30 * u, step * 0.62) * Math.sqrt(fx.amount || 1);
    const top = H * (0.3 + rng() * 0.1);
    ctx.save();
    ctx.fillStyle = col;
    ctx.font = `${wt(700)} ${size}px ${face(SANS)}`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${size * 0.35}px`;
    ctx.textBaseline = 'middle';
    list.forEach((w, i) => {
      ctx.save();
      ctx.translate(W * 0.04 + step * (i + 0.5), top);
      ctx.rotate(Math.PI / 2);
      ctx.fillText(w, 0, 0);
      ctx.restore();
    });
    ctx.restore();
  }

  /* ---------- формула: свой разбор выражений без eval ---------- */
  const FUNCS = { sin: Math.sin, cos: Math.cos, tan: Math.tan, abs: Math.abs, sqrt: Math.sqrt, exp: Math.exp, ln: Math.log, log: Math.log10, floor: Math.floor, round: Math.round };
  function compile(src) {
    const toks = String(src).toLowerCase().replace(/π/g, 'pi').replace(/,/g, '.').match(/\d*\.?\d+(?:e[-+]?\d+)?|[a-z]+|[-+*/^()|]/g) || [];
    let i = 0;
    const peek = () => toks[i];
    const take = () => toks[i++];
    function primary() {
      const tk = take();
      if (tk === undefined) throw new Error('end');
      if (/^[\d.]/.test(tk)) { const v = parseFloat(tk); return () => v; }
      if (tk === '(') { const e = expr(); if (take() !== ')') throw new Error(')'); return e; }
      if (tk === '|') { const e = expr(); if (take() !== '|') throw new Error('|'); return (v) => Math.abs(e(v)); }
      if (tk === '-') { const e = power(); return (v) => -e(v); }
      if (tk === '+') return power();
      if (tk === 'pi') return () => Math.PI;
      if (tk === 'e') return () => Math.E;
      if (tk === 'x' || tk === 't') return (v) => v;
      if (FUNCS[tk]) { const f = FUNCS[tk]; const a = primary(); return (v) => f(a(v)); } /* sin(t)^3 = (sin t)^3 */
      throw new Error(tk);
    }
    function power() {
      const b = primary();
      if (peek() === '^') { take(); const ex = unary(); return (v) => Math.pow(b(v), ex(v)); }
      return b;
    }
    function unary() {
      if (peek() === '-') { take(); const e = unary(); return (v) => -e(v); }
      return power();
    }
    function term() {
      let a = unary();
      for (;;) {
        const op = peek();
        if (op === '*' || op === '/') {
          take();
          const b = unary();
          const l = a;
          a = op === '*' ? (v) => l(v) * b(v) : (v) => l(v) / b(v);
        } else if (op !== undefined && /^[\d.a-z(]/.test(op) && !(op === '|')) {
          /* неявное умножение: 2x, 2sin(x), (x+1)(x-1) */
          const b = unary();
          const l = a;
          a = (v) => l(v) * b(v);
        } else return a;
      }
    }
    function expr() {
      let a = term();
      while (peek() === '+' || peek() === '-') {
        const op = take();
        const b = term();
        const l = a;
        a = op === '+' ? (v) => l(v) + b(v) : (v) => l(v) - b(v);
      }
      return a;
    }
    const f = expr();
    if (i < toks.length) throw new Error('rest');
    return f;
  }

  /* Разбор поля: «выражение [a, b]» или «x = …; y = …» для кривой по t. */
  function parseFormula(text) {
    const src = String(text || '').trim();
    const m = src.match(/\[\s*([^,\]]+?)\s*[,;]\s*([^\]]+?)\s*\]\s*$/);
    let body = m ? src.slice(0, m.index).trim() : src;
    const num = (v, d) => { try { return compile(v)(0); } catch { return d; } };
    const range = m ? [num(m[1], -5), num(m[2], 5)] : null;
    const px = body.match(/x\s*=\s*([^;]+)/i);
    const py = body.match(/y\s*=\s*([^;]+)/i);
    if (px && py) {
      return { kind: 'param', fx: compile(px[1]), fy: compile(py[1]), a: range ? range[0] : 0, b: range ? range[1] : Math.PI * 2, xs: px[1].trim(), ys: py[1].trim() };
    }
    body = body.replace(/^\s*(f\s*\(\s*x\s*\)|y)\s*=\s*/i, '');
    return { kind: 'fn', f: compile(body), a: range ? range[0] : -5, b: range ? range[1] : 5, body, range: m ? `[${m[1]}, ${m[2]}]` : '' };
  }

  /* Красивая запись: степень мелко сверху, |x| вместо abs, π, без звёздочек. */
  function prettyParts(src) {
    let s = String(src).replace(/\s+/g, ' ').replace(/abs\(([^()]*)\)/g, '|$1|').replace(/\bpi\b/g, 'π').replace(/sqrt/g, '√').replace(/\s*\*\s*/g, '');
    s = s.replace(/(\d)\.(\d)/g, '$1,$2');
    const parts = [];
    let i = 0;
    let buf = '';
    while (i < s.length) {
      if (s[i] === '^') {
        if (buf) parts.push([buf, false]);
        buf = '';
        i++;
        let sup = '';
        if (s[i] === '(') {
          let depth = 0;
          for (; i < s.length; i++) {
            if (s[i] === '(') depth++;
            if (s[i] === ')') depth--;
            sup += s[i];
            if (depth === 0) { i++; break; }
          }
          sup = sup.slice(1, -1);
        } else {
          while (i < s.length && /[\w.,]/.test(s[i])) sup += s[i++];
        }
        parts.push([sup, true]);
      } else buf += s[i++];
    }
    if (buf) parts.push([buf, false]);
    return parts;
  }

  function drawPretty(ctx, parts, x, y, size, center) {
    const font = (sup) => `italic ${wt(400)} ${sup ? size * 0.6 : size}px ${face(SERIF)}`;
    const width = parts.reduce((w, [t, sup]) => { ctx.font = font(sup); return w + ctx.measureText(t).width; }, 0);
    let cx = center ? x - width / 2 : x;
    parts.forEach(([t, sup]) => {
      ctx.font = font(sup);
      ctx.fillText(t, cx, sup ? y - size * 0.42 : y);
      cx += ctx.measureText(t).width;
    });
    return width;
  }

  const niceStep = (span, n) => {
    const raw = span / n;
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const k = raw / p;
    return (k < 1.5 ? 1 : k < 3.5 ? 2 : k < 7.5 ? 5 : 10) * p;
  };
  const fmt = (v) => String(Math.round(v * 1000) / 1000).replace('.', ',');

  function formula(ctx, W, H, u, col, fx) {
    let F;
    try { F = parseFormula(fx.text); } catch { F = null; }
    const gx0 = W * 0.05, gx1 = W * 0.95;
    const gy0 = H * 0.2, gy1 = H * 0.76;
    /* точки кривой */
    const pts = [];
    if (F) {
      const n = 600;
      for (let i = 0; i <= n; i++) {
        const t = F.a + ((F.b - F.a) * i) / n;
        const p = F.kind === 'fn' ? [t, F.f(t)] : [F.fx(t), F.fy(t)];
        pts.push(Number.isFinite(p[0]) && Number.isFinite(p[1]) ? p : null);
      }
    }
    const ok = pts.filter(Boolean);
    let xmin = F && F.kind === 'fn' ? F.a : Math.min(...ok.map((p) => p[0]));
    let xmax = F && F.kind === 'fn' ? F.b : Math.max(...ok.map((p) => p[0]));
    let ymin = Math.min(...ok.map((p) => p[1]));
    let ymax = Math.max(...ok.map((p) => p[1]));
    if (!ok.length) { xmin = -2; xmax = 2; ymin = -1; ymax = 1; }
    if (ymax - ymin < 1e-6) { ymin -= 1; ymax += 1; }
    if (F && F.kind === 'param') { const px = (xmax - xmin) * 0.25; xmin -= px; xmax += px; }
    const pad = (ymax - ymin) * 0.6;
    ymin -= pad;
    ymax += pad;
    const X = (v) => gx0 + ((v - xmin) / (xmax - xmin)) * (gx1 - gx0);
    const Y = (v) => gy1 - ((v - ymin) / (ymax - ymin)) * (gy1 - gy0);
    ctx.save();
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    /* сетка: мелкие и основные линии */
    const sx = niceStep(xmax - xmin, 8);
    const sy = niceStep(ymax - ymin, 5);
    const lines = (stepX, stepY, alpha, lw) => {
      ctx.globalAlpha = alpha;
      ctx.lineWidth = lw;
      ctx.beginPath();
      for (let v = Math.ceil(xmin / stepX) * stepX; v <= xmax + 1e-9; v += stepX) { ctx.moveTo(X(v), gy0); ctx.lineTo(X(v), gy1); }
      for (let v = Math.ceil(ymin / stepY) * stepY; v <= ymax + 1e-9; v += stepY) { ctx.moveTo(gx0, Y(v)); ctx.lineTo(gx1, Y(v)); }
      ctx.stroke();
    };
    lines(sx / 4, sy / 4, 0.28, 0.8 * u);
    lines(sx, sy, 0.55, 1 * u);
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 2 * u;
    ctx.strokeRect(gx0, gy0, gx1 - gx0, gy1 - gy0);
    ctx.font = `${wt(400)} ${13 * u}px ${face(SANS)}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let v = Math.ceil(ymin / sy) * sy; v <= ymax + 1e-9; v += sy) ctx.fillText(fmt(v), gx0 + 18 * u, Y(v) - 8 * u);
    for (let v = Math.ceil(xmin / sx) * sx; v <= xmax + 1e-9; v += sx) {
      ctx.save();
      ctx.translate(X(v), gy1 - 6 * u);
      ctx.rotate(-Math.PI / 2);
      ctx.textAlign = 'left';
      ctx.fillText(fmt(v), 0, 0);
      ctx.restore();
    }
    /* кривая */
    ctx.globalAlpha = 1;
    ctx.lineWidth = 2.4 * u;
    ctx.save();
    ctx.beginPath();
    ctx.rect(gx0, gy0, gx1 - gx0, gy1 - gy0);
    ctx.clip();
    ctx.beginPath();
    let pen = false;
    pts.forEach((p) => {
      if (!p) { pen = false; return; }
      if (pen) ctx.lineTo(X(p[0]), Y(p[1]));
      else ctx.moveTo(X(p[0]), Y(p[1]));
      pen = true;
    });
    ctx.stroke();
    ctx.restore();
    /* подпись формулы */
    const size = 40 * u;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    if (!F) {
      ctx.font = `italic ${size * 0.7}px ${face(SERIF)}`;
      ctx.textAlign = 'center';
      ctx.fillText('?', W / 2, gy1 + size * 2);
    } else if (F.kind === 'fn') {
      const parts = [['f(x) = ', false], ...prettyParts(F.body), [F.range ? `    ${F.range.replace(/\./g, ',').replace(/\bpi\b/gi, 'π')}` : '', false]];
      drawPretty(ctx, parts, W / 2, gy1 + size * 2, size, true);
    } else {
      const s2 = size * 0.75;
      const yA = gy0 - s2 * 2.2;
      drawPretty(ctx, [['x = ', false], ...prettyParts(F.xs)], W / 2, yA, s2, true);
      drawPretty(ctx, [['y = ', false], ...prettyParts(F.ys)], W / 2, yA + s2 * 1.3, s2, true);
    }
    ctx.restore();
  }

  /* ---------- лучи из одной точки: карта пульсаров, прямые, орбиты ---------- */
  function rays(ctx, W, H, u, col, fx, rng) {
    const c = fx.center || { x: fx.style === 'pulsar' ? 0.3 : 0.5, y: 0.5 };
    const cx = c.x * W, cy = c.y * H;
    const far = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy));
    const am = fx.amount || 1;
    ctx.save();
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    if (fx.style === 'orbits') {
      const tilt = -0.45 + (rng() - 0.5) * 0.4;
      const n = 2 + Math.round(rng() * 2 * am);
      ctx.lineWidth = 2 * u;
      for (let i = 0; i < n; i++) {
        const rx = Math.min(W, H) * (0.22 + i * 0.1 + rng() * 0.05);
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, rx * (0.38 + rng() * 0.15), tilt + (rng() - 0.5) * 0.9, 0, Math.PI * 2);
        ctx.stroke();
      }
      const m = Math.round(46 * am);
      for (let i = 0; i < m; i++) {
        const r = (1.5 + Math.pow(rng(), 3) * 12) * u;
        ctx.beginPath();
        ctx.ellipse(rng() * W, rng() * H, r, r * (0.7 + rng() * 0.3), rng() * 3, 0, Math.PI * 2);
        if (rng() < 0.2) { ctx.lineWidth = 1.2 * u; ctx.stroke(); } else ctx.fill();
      }
      ctx.restore();
      return;
    }
    const n = Math.round((fx.style === 'lines' ? 18 : 15) * am);
    for (let i = 0; i < n; i++) {
      const a = i === 0 ? 0 : rng() * Math.PI * 2;
      const dx = Math.cos(a), dy = Math.sin(a);
      const len = i === 0 ? far : far * (0.18 + rng() * 0.62);
      if (fx.style === 'lines') {
        ctx.lineWidth = (1 + rng() * 1.2) * u;
        const back = rng() < 0.6 ? len * (0.3 + rng() * 0.7) : 0;
        ctx.beginPath();
        ctx.moveTo(cx - dx * back, cy - dy * back);
        ctx.lineTo(cx + dx * len, cy + dy * len);
        ctx.stroke();
        continue;
      }
      /* сплошная часть, потом пунктир с засечками по одной, две, три */
      const r0 = 14 * u;
      const solid = len * (0.25 + rng() * 0.45);
      ctx.lineWidth = 1.5 * u;
      ctx.beginPath();
      ctx.moveTo(cx + dx * r0, cy + dy * r0);
      ctx.lineTo(cx + dx * solid, cy + dy * solid);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + dx * r0, cy + dy * r0);
      ctx.lineTo(cx + dx * r0 * 2.4 - dy * 3 * u, cy + dy * r0 * 2.4 + dx * 3 * u);
      ctx.lineTo(cx + dx * r0 * 2.4 + dy * 3 * u, cy + dy * r0 * 2.4 - dx * 3 * u);
      ctx.closePath();
      ctx.fill();
      let t = solid + 8 * u;
      while (t < len) {
        const seg = (6 + rng() * 14) * u;
        ctx.beginPath();
        ctx.moveTo(cx + dx * t, cy + dy * t);
        ctx.lineTo(cx + dx * Math.min(len, t + seg), cy + dy * Math.min(len, t + seg));
        ctx.stroke();
        t += seg + 4 * u;
        const ticks = rng() < 0.55 ? 0 : 1 + Math.floor(rng() * 4);
        for (let k = 0; k < ticks && t < len; k++) {
          ctx.beginPath();
          ctx.moveTo(cx + dx * t - dy * 5 * u, cy + dy * t + dx * 5 * u);
          ctx.lineTo(cx + dx * t + dy * 5 * u, cy + dy * t - dx * 5 * u);
          ctx.stroke();
          t += 3.2 * u;
        }
        t += 4 * u;
      }
      ctx.lineWidth = 2 * u;
      ctx.beginPath();
      ctx.moveTo(cx + dx * len - dy * 6 * u, cy + dy * len + dx * 6 * u);
      ctx.lineTo(cx + dx * len + dy * 6 * u, cy + dy * len - dx * 6 * u);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* ---------- дождь: косые линии со словами и круги на воде ---------- */
  function rain(ctx, W, H, u, col, fx, rng) {
    const list = words(fx.text, '');
    const a = (70 * Math.PI) / 180;
    const dx = Math.cos(a), dy = Math.sin(a);
    const n = Math.round(14 * (fx.amount || 1));
    ctx.save();
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = 2.6 * u;
    ctx.font = `${wt(400)} ${24 * u}px ${face(SERIF)}`;
    ctx.textBaseline = 'middle';
    let wi = 0;
    for (let i = 0; i < n; i++) {
      const x = (rng() * 1.1 - 0.1) * W;
      const y = rng() * H * 0.62;
      const len = H * (0.06 + rng() * 0.32);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + dx * len, y + dy * len);
      ctx.stroke();
      if (i % 2 === 0 && wi < Math.ceil(list.length / 2) && list[wi]) {
        ctx.save();
        ctx.translate(x - dy * 16 * u, y + dx * 16 * u);
        ctx.rotate(a);
        ctx.fillText(list[wi++], 0, 0);
        ctx.restore();
      }
    }
    /* круги расходятся по воде в нижней части */
    const m = Math.max(3, Math.round(5 * (fx.amount || 1)));
    ctx.lineWidth = 2.4 * u;
    for (let i = 0; i < m; i++) {
      const x = W * (0.12 + rng() * 0.76), y = H * (0.62 + rng() * 0.28);
      const rx = (40 + rng() * 110) * u;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, rx * 0.32, 0, 0, Math.PI * 2);
      ctx.stroke();
      if (rng() < 0.6) {
        ctx.beginPath();
        ctx.ellipse(x + rx * 0.1, y, rx * 1.35, rx * 0.45, 0, Math.PI * (1.05 + rng() * 0.2), Math.PI * (1.75 + rng() * 0.2));
        ctx.stroke();
      }
      if (list[wi]) {
        ctx.save();
        ctx.translate(x - rx * 0.6, y + (rng() < 0.5 ? -1 : 1) * rx * 0.55);
        ctx.rotate((rng() - 0.3) * 0.25);
        ctx.fillText(list[wi++], 0, 0);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  /* ---------- плашка цвета на полфото, большой круг, тонкая рамка, точки по углам ---------- */
  function split(ctx, W, H, u, col, fx, rng) {
    const side = fx.style || 'bottom';
    ctx.save();
    ctx.fillStyle = col;
    const k = 0.48 + (rng() - 0.5) * 0.08;
    if (side === 'bottom') ctx.fillRect(0, H * k, W, H * (1 - k));
    if (side === 'top') ctx.fillRect(0, 0, W, H * (1 - k));
    if (side === 'left') ctx.fillRect(0, 0, W * k, H);
    if (side === 'right') ctx.fillRect(W * (1 - k), 0, W * k, H);
    grain(ctx, W, H, 0.12, rng);
    const ink = '#ffffff';
    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;
    const m = Math.min(W, H) * 0.035;
    ctx.lineWidth = 1.6 * u;
    ctx.strokeRect(m, m, W - m * 2, H - m * 2);
    const R = Math.min(W, H) * 0.44;
    ctx.lineWidth = 2 * u;
    ctx.beginPath();
    ctx.arc(W / 2, H / 2 + (side === 'bottom' ? H * 0.04 : 0), R, 0, Math.PI * 2);
    ctx.stroke();
    [[m * 2, m * 2], [W - m * 2, m * 2], [m * 2, H - m * 2], [W - m * 2, H - m * 2]].forEach(([x, y]) => {
      ctx.beginPath();
      ctx.arc(x, y, 9 * u, 0, Math.PI * 2);
      ctx.fill();
    });
    /* подпись на плашке и мелкие цифры по краям */
    ctx.font = `${wt(500)} ${26 * u}px ${face(SANS)}`;
    ctx.textBaseline = 'middle';
    const tx = side === 'right' ? W * (1 - k) + W * 0.08 : W * 0.1;
    const ty = side === 'top' ? H * 0.3 : side === 'bottom' ? H * (k + 0.1) : H * 0.42;
    ctx.fillText(String(fx.text || ''), tx, ty);
    ctx.font = `${wt(400)} ${14 * u}px ${face(SANS)}`;
    const d = new Date();
    const p2 = (v) => String(v).padStart(2, '0');
    ctx.save();
    ctx.translate(m * 2 - 4 * u, m * 4);
    ctx.rotate(Math.PI / 2);
    ctx.fillText(`${p2(d.getDate())}.${p2(d.getMonth() + 1)}.${String(d.getFullYear()).slice(2)}`, 0, 0);
    ctx.restore();
    ctx.fillText(`${p2(d.getHours())}:${p2(d.getMinutes())}`, m * 3.2, H - m * 2);
    ctx.restore();
  }

  /* ---------- стекло: полупрозрачные плитки или слитые круги ---------- */
  function glass(ctx, W, H, u, col, fx, rng) {
    const S = 52 * u / Math.sqrt(fx.amount || 1);
    const cols = Math.ceil(W / S), rows = Math.ceil(H / S);
    const on = new Set();
    const band = fx.style === 'labels';
    const walks = Math.round(cols * rows * (band ? 0.07 : 0.05));
    for (let k = 0; k < walks; k++) {
      let c = band ? Math.floor(cols * (0.18 + rng() * 0.55)) : Math.floor(rng() * cols);
      let r = Math.floor(rng() * rows);
      const len = 2 + Math.floor(rng() * 6);
      const horiz = rng() < 0.5;
      for (let i = 0; i < len; i++) {
        if (c >= 0 && c < cols && r >= 0 && r < rows) on.add(r * cols + c);
        if (horiz) c += 1; else r += 1;
      }
    }
    ctx.save();
    if (fx.style === 'circles') {
      /* круги рисуем на отдельном слое одной заливкой: там, где они перекрываются, сливаются в пятно */
      const c = document.createElement('canvas');
      c.width = Math.ceil(W);
      c.height = Math.ceil(H);
      const x = c.getContext('2d');
      x.fillStyle = col;
      x.beginPath();
      on.forEach((i) => {
        const px = (i % cols + 0.5) * S, py = (Math.floor(i / cols) + 0.5) * S;
        const r = S * (0.55 + rng() * 0.35);
        x.moveTo(px + r, py);
        x.arc(px, py, r, 0, Math.PI * 2);
      });
      x.fill();
      ctx.globalAlpha = 0.6;
      ctx.drawImage(c, 0, 0);
      ctx.restore();
      return;
    }
    on.forEach((i) => {
      const x = (i % cols) * S, y = Math.floor(i / cols) * S;
      ctx.globalAlpha = 0.25 + rng() * 0.6;
      ctx.fillStyle = col;
      ctx.fillRect(x, y, S, S);
    });
    ctx.globalAlpha = 1;
    if (band) {
      const list = words(fx.text, '');
      ctx.fillStyle = '#ffffff';
      ctx.textBaseline = 'top';
      list.forEach((line, i) => {
        const y = H * (0.08 + (0.84 * i) / Math.max(1, list.length - 1));
        const m = line.match(/^(.*?)\s*([-+]?\d[\d.,]*\s*°?\w*)$/);
        ctx.font = `${wt(600)} ${15 * u}px ${face(SANS)}`;
        ctx.fillText((m ? m[1] : line).toUpperCase(), W * 0.19, y);
        if (m) {
          ctx.font = `${wt(400)} ${15 * u}px ${face(SANS)}`;
          ctx.fillText(m[2], W * 0.19, y + 20 * u);
        }
      });
    }
    ctx.restore();
  }

  /* ---------- глитч: потёки вниз или сдвиг полос ---------- */
  function glitch(ctx, W, H, u, col, fx, rng, r) {
    const snap = document.createElement('canvas');
    snap.width = Math.ceil(W);
    snap.height = Math.ceil(H);
    snap.getContext('2d').drawImage(ctx.canvas, r.x, r.y, W, H, 0, 0, W, H);
    const am = fx.amount || 1;
    ctx.save();
    if (fx.style === 'shift') {
      const n = Math.round(18 * am);
      for (let i = 0; i < n; i++) {
        const y = rng() * H, h = (4 + rng() * 50) * u, d = (rng() - 0.5) * 120 * u;
        ctx.drawImage(snap, 0, y, W, h, d, y, W, h);
        if (rng() < 0.3) {
          ctx.globalCompositeOperation = 'screen';
          ctx.fillStyle = rng() < 0.5 ? 'rgba(255,0,60,.35)' : 'rgba(0,200,255,.35)';
          ctx.fillRect(0, y, W, h);
          ctx.globalCompositeOperation = 'source-over';
        }
      }
    } else {
      /* полоса пикселей тянется вниз, как сломанный кадр */
      let x = 0;
      while (x < W) {
        const bw = (8 + rng() * 55) * u;
        if (rng() < 0.55 * am + 0.1) {
          const y0 = rng() * H * 0.85;
          const len = H * (0.08 + rng() * 0.55);
          ctx.drawImage(snap, x, y0, bw, 1, x, y0, bw, len);
        }
        x += bw;
      }
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.4 * u;
      const px = W * (0.2 + rng() * 0.2);
      for (let k = 0; k < 6; k++) {
        const y = H * (0.1 + k * 0.08), xx = px + (k % 2 ? W * 0.07 : 0);
        ctx.beginPath();
        ctx.moveTo(xx - 7 * u, y); ctx.lineTo(xx + 7 * u, y);
        ctx.moveTo(xx, y - 7 * u); ctx.lineTo(xx, y + 7 * u);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /* ---------- линия с подписями в точках ---------- */
  function curve(ctx, W, H, u, col, fx, rng) {
    const labels = words(fx.text, '');
    const n = Math.max(2, labels.length);
    const key = Array.from({ length: n }, (_, i) => {
      const t = i / (n - 1);
      return [W * (0.12 + t * 0.76), H * (0.62 - Math.sin(t * Math.PI * 0.95) * 0.16 + (rng() - 0.5) * 0.06)];
    });
    /* сглаживаем Catmull-Rom и при «Дрожит» добавляем мелкую дрожь поперёк */
    const pts = [];
    for (let i = 0; i < n - 1; i++) {
      const p0 = key[Math.max(0, i - 1)], p1 = key[i], p2 = key[i + 1], p3 = key[Math.min(n - 1, i + 2)];
      for (let t = 0; t < 1; t += 0.01) {
        const t2 = t * t, t3 = t2 * t;
        pts.push([0, 1].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)));
      }
    }
    pts.push(key[n - 1]);
    ctx.save();
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = 2.2 * u;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach(([x, y], i) => {
      let yy = y;
      if (fx.style !== 'smooth') yy += Math.sin(i * 1.7) * 3.2 * u + (rng() - 0.5) * 2.4 * u;
      if (i) ctx.lineTo(x, yy); else ctx.moveTo(x, yy);
    });
    ctx.stroke();
    ctx.font = `${wt(500)} ${30 * u}px ${face(SANS)}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    key.forEach(([x, y], i) => { if (labels[i]) ctx.fillText(labels[i], x, y - 16 * u); });
    ctx.restore();
  }

  /* lastBoxes помнит рамки, показанные на карточке, чтобы их можно было сразу двигать рукой. */
  /* ---------- новые глитчи: растяжка, сортировка, ошибка, блоки, квадраты ---------- */
  /* кусок кадра под эффектом, чтобы тянуть и сортировать пиксели исходного фото */
  function snapOf(ctx, W, H, r) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(W));
    c.height = Math.max(1, Math.ceil(H));
    c.getContext('2d').drawImage(ctx.canvas, r.x, r.y, W, H, 0, 0, W, H);
    return c;
  }
  const dirOf = (fx) => fx.style || 'down';

  /* Растяжка: одна строка (или столбец) пикселей тянется от линии до края кадра.
     Каждый столбик начинается чуть в своём месте, поэтому край получается рваным. */
  function stretch(ctx, W, H, u, col, fx, rng, r) {
    const snap = snapOf(ctx, W, H, r);
    const dir = dirOf(fx);
    const c = fx.center || { x: 0.5, y: 0.45 };
    const t = fx.t;
    /* в видео линия медленно плавает */
    const wob = t == null ? 0 : Math.sin(t * 0.9) * 0.05;
    const jag = 0.02 + (fx.amount || 1) * 0.06;
    const vertical = dir === 'down' || dir === 'up';
    const len = vertical ? W : H;
    const span = vertical ? H : W;
    const line = (vertical ? c.y : c.x) + wob;
    let p = 0;
    while (p < len) {
      const bw = Math.max(1, (1 + rng() * 4) * u);
      const shift = (rng() * rng()) * jag * span * (rng() < 0.15 ? 3 : 1);
      if (dir === 'down') {
        const y = Math.min(H - 1, Math.max(0, line * H + shift));
        ctx.drawImage(snap, p, y, bw, 1, p, y, bw, H - y);
      } else if (dir === 'up') {
        const y = Math.min(H - 1, Math.max(1, line * H - shift));
        ctx.drawImage(snap, p, y, bw, 1, p, 0, bw, y);
      } else if (dir === 'right') {
        const x = Math.min(W - 1, Math.max(0, line * W + shift));
        ctx.drawImage(snap, x, p, 1, bw, x, p, W - x, bw);
      } else {
        const x = Math.min(W - 1, Math.max(1, line * W - shift));
        ctx.drawImage(snap, x, p, 1, bw, 0, p, x, bw);
      }
      p += bw;
    }
  }

  /* Сортировка пикселей: светлые места в каждом столбике стекают и выстраиваются по яркости.
     Считаем на уменьшенной копии, а обратно кладём только сами потёки, чтобы фото не мылилось. */
  function pixelSort(ctx, W, H, u, col, fx, rng, r) {
    const dir = dirOf(fx);
    const k = Math.min(1, 640 / Math.max(W, H));
    const w = Math.max(2, Math.round(W * k));
    const h = Math.max(2, Math.round(H * k));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(ctx.canvas, r.x, r.y, W, H, 0, 0, w, h);
    const img = x.getImageData(0, 0, w, h);
    const d = img.data;
    const out = new Uint8ClampedArray(d.length);
    const lum = (i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    /* «Сколько» опускает порог: больше — течёт и то, что потемнее */
    const thr = Math.max(40, 235 - (fx.amount || 1) * 85);
    /* в видео потёки растут первые две секунды */
    const grow = fx.t == null ? 1 : Math.min(1, 0.15 + fx.t / 2.2);
    const vertical = dir === 'down' || dir === 'up';
    const lines = vertical ? w : h;
    const len = vertical ? h : w;
    const at = (a, b) => (vertical ? (b * w + a) * 4 : (a * w + b) * 4);
    const forward = dir === 'down' || dir === 'right';
    for (let a = 0; a < lines; a++) {
      let b = 0;
      while (b < len) {
        if (lum(at(a, forward ? b : len - 1 - b)) < thr) { b++; continue; }
        let e = b;
        while (e < len && lum(at(a, forward ? e : len - 1 - e)) >= thr) e++;
        /* потёк продолжается за светлым местом, как капля */
        const tail = Math.round((e - b) * (0.4 + rng() * 1.6) * grow + rng() * 6);
        const end = Math.min(len, e + tail);
        const px = [];
        for (let q = b; q < end; q++) {
          const i = at(a, forward ? q : len - 1 - q);
          px.push([lum(i), d[i], d[i + 1], d[i + 2]]);
        }
        px.sort((p1, p2) => p2[0] - p1[0]);
        for (let q = b; q < end; q++) {
          const i = at(a, forward ? q : len - 1 - q);
          const p = px[q - b];
          out[i] = p[1]; out[i + 1] = p[2]; out[i + 2] = p[3]; out[i + 3] = 255;
        }
        b = end + 1;
      }
    }
    img.data.set(out);
    x.putImageData(img, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(c, 0, 0, W, H);
    ctx.restore();
  }

  /* Ошибка системы: пятна из клеток залиты цветом, по ним идёт текст ошибки. */
  const BSOD = 'a problem has been detected and your heart has been paused to prevent damage. FEELINGS_NOT_LESS_OR_EQUAL. if this is the first time you have seen this screen, close your eyes and restart slowly. check to make sure any new person or memory is properly installed. if problems continue, call someone you love. technical information: *** STOP: 0x0000LOVE (0x0000000C, 0x00000002) address F86B5A89 base at F8657000 DateStamp 3dd991eb';
  function bsod(ctx, W, H, u, col, fx, rng) {
    const cs = Math.max(8, 30 * u);
    const cols = Math.ceil(W / cs), rows = Math.ceil(H / cs);
    const on = new Uint8Array(cols * rows);
    const blobs = Math.round(13 * (fx.amount || 1));
    for (let b = 0; b < blobs; b++) {
      const cx = Math.floor(rng() * cols), cy = Math.floor(rng() * rows);
      const parts = 5 + Math.floor(rng() * 8);
      for (let p = 0; p < parts; p++) {
        const x0 = cx + Math.floor((rng() - 0.5) * 10), y0 = cy + Math.floor((rng() - 0.5) * 6);
        const bw = 2 + Math.floor(rng() * 9), bh = 1 + Math.floor(rng() * 3);
        for (let y = y0; y < y0 + bh; y++) for (let x = x0; x < x0 + bw; x++) if (x >= 0 && y >= 0 && x < cols && y < rows) on[y * cols + x] = 1;
      }
    }
    ctx.save();
    ctx.beginPath();
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (on[y * cols + x]) ctx.rect(x * cs, y * cs, cs + 0.5, cs + 0.5);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.clip();
    /* текст ошибки идёт строками по всему кадру, а виден только на пятнах */
    const size = cs * 0.78;
    ctx.font = `${wt(500)} ${size}px ${face(MONO)}`;
    ctx.fillStyle = isLightHex(col) ? '#111' : '#e8ecff';
    ctx.textBaseline = 'middle';
    const text = (fx.own ? fx.text : BSOD).replace(/\s+/g, ' ');
    let pos = Math.floor(rng() * text.length);
    for (let y = 0; y < rows; y++) {
      let line = '';
      while (ctx.measureText(line).width < W + size * 2) { line += text[pos % text.length]; pos++; }
      ctx.fillText(line, -size * 0.3, y * cs + cs / 2);
    }
    ctx.restore();
  }
  const isLightHex = (hex) => {
    const n = parseInt(String(hex || '#000').replace('#', '').padEnd(6, '0').slice(0, 6), 16) || 0;
    return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 150;
  };

  /* Пиксельные блоки: куски кадра съезжают вбок, последний столбик куска тянется шлейфом. */
  function blocks(ctx, A, W, H, u, col, fx, rng, r) {
    const snap = snapOf(ctx, W, H, r);
    /* блоки ложатся туда, где на фото детали: из нескольких случайных мест берём самое резкое */
    const spot = () => {
      let best = null;
      for (let k = 0; k < 6; k++) {
        const x = rng() * W, y = rng() * H;
        const e = A.edge[Math.min(A.gh - 1, Math.floor(y / A.sy)) * A.gw + Math.min(A.gw - 1, Math.floor(x / A.sx))];
        if (!best || e > best[2]) best = [x, y, e];
      }
      return best;
    };
    const n = Math.round(30 * (fx.amount || 1));
    for (let i = 0; i < n; i++) {
      const bh = (6 + rng() * 60) * u;
      const [sx0, sy0] = spot();
      const bw = (60 + rng() * 380) * u;
      const y = Math.max(0, Math.min(H - bh, sy0 - bh / 2));
      const x0 = Math.max(0, Math.min(W - bw, sx0 - bw / 2));
      const dx = (rng() - 0.3) * 320 * u;
      ctx.drawImage(snap, x0, y, bw, bh, x0 + dx, y, bw, bh);
      if (rng() < 0.7) {
        const sx = Math.min(W - 1, x0 + bw - 1);
        ctx.drawImage(snap, sx, y, 1, bh, x0 + dx + bw, y, (60 + rng() * 420) * u, bh);
      }
      if (rng() < 0.35) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = rng() < 0.5 ? 'rgba(255,90,170,.28)' : 'rgba(60,220,255,.28)';
        ctx.fillRect(x0 + dx, y, bw, bh);
        ctx.restore();
      }
    }
    if (fx.style === 'grid') {
      /* сетка крестиков, как на постере */
      ctx.save();
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.8;
      ctx.lineWidth = 1.2 * u;
      const step = 74 * u;
      ctx.beginPath();
      for (let y = step / 2; y < H; y += step) {
        for (let x = step / 2; x < W; x += step) {
          ctx.moveTo(x - 9 * u, y); ctx.lineTo(x + 9 * u, y);
          ctx.moveTo(x, y - 9 * u); ctx.lineTo(x, y + 9 * u);
        }
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  /* Квадраты-контуры: кадр делится на квадраты, ровные места крупнее и уходят в темноту,
     от них остаются только тонкие контуры, а в деталях фото видно. */
  function quads(ctx, A, W, H, u, col, fx) {
    const gw = A.gw, gh = A.gh;
    const S = new Float64Array((gw + 1) * (gh + 1));
    const Q = new Float64Array((gw + 1) * (gh + 1));
    for (let y = 0; y < gh; y++) {
      let rs = 0, rq = 0;
      for (let x = 0; x < gw; x++) {
        const v = A.lum[y * gw + x];
        rs += v; rq += v * v;
        S[(y + 1) * (gw + 1) + x + 1] = S[y * (gw + 1) + x + 1] + rs;
        Q[(y + 1) * (gw + 1) + x + 1] = Q[y * (gw + 1) + x + 1] + rq;
      }
    }
    const sum = (T, x0, y0, x1, y1) => T[y1 * (gw + 1) + x1] - T[y0 * (gw + 1) + x1] - T[y1 * (gw + 1) + x0] + T[y0 * (gw + 1) + x0];
    /* в видео порог дышит, и квадраты то дробятся, то сливаются */
    const breathe = fx.t == null ? 1 : 1 + Math.sin(fx.t * 1.6) * 0.35;
    const thr = (0.0016 / (fx.amount || 1)) * breathe;
    const leaves = [];
    const split = (x0, y0, x1, y1) => {
      const n = (x1 - x0) * (y1 - y0);
      if (n <= 0) return;
      const m = sum(S, x0, y0, x1, y1) / n;
      const v = sum(Q, x0, y0, x1, y1) / n - m * m;
      if (v > thr && x1 - x0 > 1 && y1 - y0 > 1) {
        const mx = (x0 + x1) >> 1, my = (y0 + y1) >> 1;
        split(x0, y0, mx, my); split(mx, y0, x1, my); split(x0, my, mx, y1); split(mx, my, x1, y1);
      } else leaves.push([x0, y0, x1, y1]);
    };
    split(0, 0, gw, gh);
    ctx.save();
    const big = Math.max(gw, gh) / 22;
    ctx.fillStyle = fx.style === 'photo' ? 'rgba(0,0,0,0)' : 'rgba(6,6,8,.9)';
    ctx.strokeStyle = col;
    ctx.lineWidth = 1 * u;
    leaves.forEach(([x0, y0, x1, y1]) => {
      const x = x0 * A.sx, y = y0 * A.sy, w = (x1 - x0) * A.sx, h = (y1 - y0) * A.sy;
      const large = x1 - x0 >= big || y1 - y0 >= big;
      if (large && fx.style !== 'photo') ctx.fillRect(x, y, w, h);
      ctx.globalAlpha = large ? 0.85 : 0.4;
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      if (large) {
        /* вложенные рамки внутри крупного квадрата, как на сломанном кадре */
        const k = ((x0 * 7 + y0 * 13) % 5) / 10;
        ctx.strokeRect(x + w * (0.12 + k * 0.3), y + h * (0.15 + k * 0.2), w * (0.5 - k * 0.3), h * (0.35 + k * 0.2));
        if ((x0 + y0) % 3 === 0) ctx.strokeRect(x + w * 0.06, y + h * 0.62, w * 0.3, h * 0.28);
      }
      ctx.globalAlpha = 1;
    });
    ctx.restore();
  }

  /* ---------- пиксели: лего, клетки, пикселизация, штриховка ---------- */
  const rgbOf = (hex) => {
    const n = parseInt(String(hex || '#000').replace('#', '').padEnd(6, '0').slice(0, 6), 16) || 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  /* Средний цвет каждой клетки: снимок ужимается до сетки cols × rows. lum уже растянута на 0…1 по снимку. */
  const gridProbe = document.createElement('canvas');
  function cellGrid(ctx, W, H, r, cs) {
    const cols = Math.max(1, Math.ceil(W / cs));
    const rows = Math.max(1, Math.ceil(H / cs));
    gridProbe.width = cols;
    gridProbe.height = rows;
    const p = gridProbe.getContext('2d', { willReadFrequently: true });
    p.imageSmoothingEnabled = true;
    p.imageSmoothingQuality = 'high';
    p.clearRect(0, 0, cols, rows);
    p.drawImage(ctx.canvas, r.x, r.y, W, H, 0, 0, W / cs, H / cs);
    const d = p.getImageData(0, 0, cols, rows).data;
    const lum = new Float32Array(cols * rows);
    let lo = 1, hi = 0;
    for (let i = 0; i < lum.length; i++) {
      lum[i] = (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 255;
      if (lum[i] < lo) lo = lum[i];
      if (lum[i] > hi) hi = lum[i];
    }
    const span = Math.max(0.05, hi - lo);
    for (let i = 0; i < lum.length; i++) lum[i] = (lum[i] - lo) / span;
    /* фон: средняя яркость клеток по краю кадра. sub — насколько клетка отличается от фона, 0…1:
       так светлый предмет на тёмном и тёмный на светлом выделяются одинаково */
    const rim = [];
    for (let i = 0; i < lum.length; i++) {
      const c = i % cols, r = Math.floor(i / cols);
      if (c === 0 || r === 0 || c === cols - 1 || r === rows - 1) rim.push(lum[i]);
    }
    rim.sort((a, b) => a - b);
    const bg = rim[Math.floor(rim.length / 2)] || 0;
    const sub = new Float32Array(lum.length);
    let top = 0.05;
    for (let i = 0; i < lum.length; i++) { sub[i] = Math.abs(lum[i] - bg); if (sub[i] > top) top = sub[i]; }
    for (let i = 0; i < lum.length; i++) sub[i] /= top;
    return { cols, rows, d, lum, sub, cs };
  }
  const cellRgb = (G, i) => `rgb(${G.d[i * 4]},${G.d[i * 4 + 1]},${G.d[i * 4 + 2]})`;

  /* кубик лего: плитка со скосом и круглый шип с тенью и бликом */
  function brick(ctx, x, y, s, fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, s + 0.5, s + 0.5);
    ctx.fillStyle = 'rgba(255,255,255,.16)';
    ctx.fillRect(x, y, s, s * 0.06);
    ctx.fillRect(x, y, s * 0.06, s);
    ctx.fillStyle = 'rgba(0,0,0,.22)';
    ctx.fillRect(x, y + s * 0.94, s, s * 0.06);
    ctx.fillRect(x + s * 0.94, y, s * 0.06, s);
    const cx = x + s / 2, cy = y + s / 2, rr = s * 0.29;
    ctx.fillStyle = 'rgba(0,0,0,.3)';
    ctx.beginPath();
    ctx.arc(cx + s * 0.04, cy + s * 0.05, rr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(cx, cy, rr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.4)';
    ctx.lineWidth = Math.max(1, s * 0.04);
    ctx.beginPath();
    ctx.arc(cx, cy, rr * 0.78, Math.PI * 0.95, Math.PI * 1.55);
    ctx.stroke();
  }
  /* Лего: снимок собирается из кубиков. «Россыпь» кладёт кубики сгустками, остальное фото видно. */
  function lego(ctx, W, H, u, col, fx, rng, r) {
    const cs = (36 * u) / Math.sqrt(fx.amount || 1);
    const G = cellGrid(ctx, W, H, r, cs);
    const style = fx.style || 'photo';
    const tint = rgbOf(col);
    const blobs = style === 'scatter' ? Array.from({ length: 4 + Math.floor(rng() * 3) }, () => [rng() * W, rng() * H, (0.1 + rng() * 0.18) * Math.min(W, H)]) : null;
    for (let i = 0; i < G.cols * G.rows; i++) {
      const x = (i % G.cols) * cs;
      const y = Math.floor(i / G.cols) * cs;
      if (blobs) {
        const k = rng();
        if (!blobs.some(([bx, by, br]) => Math.hypot(x + cs / 2 - bx, y + cs / 2 - by) < br * (0.55 + k * 0.7))) continue;
      }
      let fill = cellRgb(G, i);
      if (style === 'mono') {
        const v = 0.45 + G.lum[i] * 0.75;
        fill = `rgb(${Math.min(255, tint[0] * v)},${Math.min(255, tint[1] * v)},${Math.min(255, tint[2] * v)})`;
      }
      brick(ctx, x, y, cs, fill);
    }
  }

  /* Клетки: кадр делится на квадраты, по яркости клетка залита, пустая с точкой, мелкая или пропадает.
     «Половина на бумаге»: сверху бумага с тёмными клетками, снизу фото со светлыми. */
  function mosaic(ctx, W, H, u, col, fx, rng, r) {
    const cs = (22 * u) / Math.sqrt(fx.amount || 1);
    const G = cellGrid(ctx, W, H, r, cs);
    const style = fx.style || 'half';
    const split = style === 'half' ? Math.round(G.rows / 2) * cs : style === 'paper' ? H + cs : 0;
    if (split > 0) {
      ctx.fillStyle = '#efede8';
      ctx.fillRect(0, 0, W, Math.min(H, split));
    }
    const cell = (x, y, v, fill) => {
      const m = cs * 0.06;
      ctx.fillStyle = fill;
      ctx.strokeStyle = fill;
      if (v > 0.78) ctx.fillRect(x + m, y + m, cs - m * 2, cs - m * 2);
      else if (v > 0.56) {
        const lw = cs * 0.15;
        ctx.lineWidth = lw;
        ctx.strokeRect(x + m + lw / 2, y + m + lw / 2, cs - m * 2 - lw, cs - m * 2 - lw);
        ctx.fillRect(x + cs * 0.41, y + cs * 0.41, cs * 0.18, cs * 0.18);
      } else if (v > 0.4) ctx.fillRect(x + cs * 0.28, y + cs * 0.28, cs * 0.44, cs * 0.44);
      else if (v > 0.26 && rng() < 0.55) ctx.fillRect(x + cs * 0.4, y + cs * 0.4, cs * 0.2, cs * 0.2);
    };
    for (let i = 0; i < G.cols * G.rows; i++) {
      const x = (i % G.cols) * cs;
      const y = Math.floor(i / G.cols) * cs;
      /* клетки встают на предмет: чем сильнее клетка отличается от фона, тем она плотнее */
      const v = G.sub[i];
      if (y < split) cell(x, y, v, style === 'paper' ? cellRgb(G, i) : '#141414');
      else cell(x, y, v, col);
    }
  }

  /* Пикселизация: крупные квадраты цвета снимка. «Без фона» уводит фон (цвет края кадра) в бумагу,
     «Со сносками» добавляет к этому увеличенные кусочки в рамках с линиями к месту. */
  function pixelate(ctx, W, H, u, col, fx, rng, r) {
    const cs = (30 * u) / Math.sqrt(fx.amount || 1);
    const G = cellGrid(ctx, W, H, r, cs);
    const style = fx.style || 'all';
    const cut = style !== 'all';
    if (cut) {
      ctx.fillStyle = '#f7f6f3';
      ctx.fillRect(0, 0, W, H);
    }
    const kept = [];
    for (let i = 0; i < G.cols * G.rows; i++) {
      if (cut && G.sub[i] < 0.22) continue;
      kept.push(i);
      ctx.fillStyle = cellRgb(G, i);
      ctx.fillRect((i % G.cols) * cs, Math.floor(i / G.cols) * cs, cs + 0.5, cs + 0.5);
    }
    if (style !== 'callouts' || !kept.length) return;
    /* сноски: четыре места на рисунке, крупно в рамке у края, линия к месту */
    const snap = snapOf(ctx, W, H, r);
    const box = Math.min(W, H) * 0.17;
    const n = 4;
    for (let k = 0; k < n; k++) {
      const i = kept[Math.floor(((k + 0.3 + rng() * 0.4) / n) * kept.length)];
      const sx = (i % G.cols) * cs + cs / 2;
      const sy = Math.floor(i / G.cols) * cs + cs / 2;
      const left = k % 2 === 0;
      const bx = left ? W * 0.06 : W * 0.94 - box;
      const by = H * (0.12 + (0.7 * k) / (n - 1)) - box / 2 + (rng() - 0.5) * H * 0.04;
      ctx.strokeStyle = col;
      ctx.lineWidth = Math.max(1.5, 2.2 * u);
      ctx.beginPath();
      ctx.moveTo(left ? bx + box : bx, by + box / 2);
      ctx.lineTo(sx, sy);
      ctx.stroke();
      const src = cs * 3.2;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(bx, by, box, box);
      ctx.drawImage(snap, Math.max(0, sx - src / 2), Math.max(0, sy - src / 2), src, src, bx, by, box, box);
      ctx.restore();
      ctx.strokeRect(bx, by, box, box);
    }
  }

  /* Штриховка: светлые места фото покрываются короткими штрихами, самые яркие точки становятся звёздами. */
  function hatch(ctx, A, W, H, u, col, fx, rng) {
    const cs = (10 * u) / Math.sqrt(fx.amount || 1);
    const style = fx.style || 'diag';
    let lo = 1, hi = 0;
    A.lum.forEach((v) => { if (v < lo) lo = v; if (v > hi) hi = v; });
    const span = Math.max(0.05, hi - lo);
    /* фото чуть темнее и серее, чтобы светлые штрихи читались */
    ctx.fillStyle = 'rgba(40,40,44,.42)';
    ctx.fillRect(0, 0, W, H);
    const buckets = [[], [], [], []];
    const stars = [];
    for (let y = 0; y < H; y += cs) {
      for (let x = 0; x < W; x += cs) {
        const l = (lumAt(A, x + cs / 2, y + cs / 2) - lo) / span;
        if (l < 0.3 || rng() > (l - 0.3) / 0.6) continue;
        buckets[Math.min(3, Math.floor(l * 4))].push([x, y]);
        if (l > 0.94 && rng() < 0.05) stars.push([x + cs / 2, y + cs / 2]);
      }
    }
    ctx.save();
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = Math.max(1, 1.1 * u);
    const m = cs * 0.18;
    buckets.forEach((list, b) => {
      ctx.globalAlpha = 0.35 + b * 0.2;
      ctx.beginPath();
      list.forEach(([x, y]) => {
        if (style === 'dots') {
          ctx.rect(x + cs * 0.4, y + cs * 0.4, cs * 0.22, cs * 0.22);
          return;
        }
        ctx.moveTo(x + m, y + cs - m);
        ctx.lineTo(x + cs - m, y + m);
        if (style === 'cross') {
          ctx.moveTo(x + m, y + m);
          ctx.lineTo(x + cs - m, y + cs - m);
        }
      });
      if (style === 'dots') ctx.fill();
      else ctx.stroke();
    });
    ctx.globalAlpha = 1;
    ctx.shadowColor = col;
    ctx.shadowBlur = 8 * u;
    stars.forEach(([x, y]) => {
      ctx.beginPath();
      ctx.arc(x, y, (2 + rng() * 5) * u, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  /* ---------- буквы: шлейф слов, печатная машинка ---------- */
  const NEON = ['#ff5ad1', '#ffe94a', '#4dff8a', '#5ad1ff', '#ffffff'];
  /* Шлейф слов: слова и звёздочки поднимаются от точки на фото дугой вверх, к верху шлейф шире и мельче. */
  function wordTrail(ctx, W, H, u, col, fx, rng) {
    const list = String(fx.text || '').split(',').map((s) => s.trim()).filter(Boolean);
    const words = list.length ? list : ['Thinking', 'spring'];
    const c = fx.center || { x: 0.45, y: 0.75 };
    const p0 = [c.x * W, c.y * H];
    const p2 = [Math.min(W * 0.95, p0[0] + W * 0.42), H * 0.02];
    const p1 = [p0[0] + W * 0.02, H * 0.35];
    const at = (t) => [
      (1 - t) * (1 - t) * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0],
      (1 - t) * (1 - t) * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1],
    ];
    const neon = (fx.style || 'neon') === 'neon';
    const n = Math.round(150 * (fx.amount || 1));
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let k = 0; k < n; k++) {
      const t = rng();
      const [px, py] = at(t);
      const spread = W * (0.03 + 0.09 * Math.sin(Math.PI * Math.min(1, t * 1.3)));
      const x = px + (rng() - 0.5) * 2 * spread;
      const y = py + (rng() - 0.5) * H * 0.02;
      const size = (12 + rng() * 24) * u * (1 - t * 0.5);
      if (rng() < 0.12) {
        ctx.fillStyle = neon ? '#5ad1ff' : col;
        ctx.font = `700 ${size * 1.6}px ${SANS}`;
        ctx.fillText('✱', x, y);
        continue;
      }
      ctx.fillStyle = neon ? NEON[Math.floor(rng() * (NEON.length - 1))] : col;
      ctx.font = `${wt(rng() < 0.3 ? 700 : 400)} ${size}px ${face(SERIF)}`;
      ctx.fillText(words[k % words.length], x, y);
    }
    ctx.restore();
  }

  /* Печатная машинка: фразы печатаются строками там, где фото светлое, с повторами внахлёст. */
  function typewriter(ctx, A, W, H, u, col, fx, rng) {
    const style = fx.style || 'dark';
    ctx.fillStyle = style === 'dark' ? '#050505' : 'rgba(0,0,0,.5)';
    ctx.fillRect(0, 0, W, H);
    const list = String(fx.text || '').split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
    const lines = list.length ? list : ['not who you know', 'who you do not know', 'yet', 'not yet', 'what you do know now'];
    let lo = 1, hi = 0;
    A.lum.forEach((v) => { if (v < lo) lo = v; if (v > hi) hi = v; });
    const span = Math.max(0.05, hi - lo);
    const size = (19 * u) / Math.sqrt(fx.amount || 1);
    ctx.save();
    ctx.fillStyle = col;
    ctx.textBaseline = 'middle';
    ctx.font = `${wt(700)} ${size}px ${face('"Courier New", Courier, monospace')}`;
    for (let y = size; y < H - size / 2; y += size * 1.05) {
      for (let x = rng() * size * 4; x < W; x += size * (3 + rng() * 5)) {
        const l = (lumAt(A, x + size * 2, y) - lo) / span;
        if (l < 0.5 || rng() > (l - 0.4) * 1.3) continue;
        const s = lines[Math.floor(rng() * lines.length)];
        ctx.globalAlpha = 0.55 + rng() * 0.45;
        ctx.fillText(s, x, y);
        /* двойной удар: та же строка чуть сдвинута */
        if (rng() < 0.35) ctx.fillText(s, x + (rng() - 0.5) * size * 0.4, y + (rng() - 0.5) * size * 0.5);
        x += ctx.measureText(s).width * (0.3 + rng() * 0.6);
      }
    }
    ctx.restore();
  }

  /* ---------- где лежит глитч: везде, в рамках сканера или там, где провели кистью ---------- */
  let maskCanvas = null;
  function maskFor(state, fx, W, H, u) {
    if (!maskCanvas) maskCanvas = document.createElement('canvas');
    maskCanvas.width = Math.max(1, Math.ceil(W));
    maskCanvas.height = Math.max(1, Math.ceil(H));
    const m = maskCanvas.getContext('2d');
    m.clearRect(0, 0, W, H);
    m.fillStyle = '#fff';
    m.strokeStyle = '#fff';
    if (fx.mask === 'scan') {
      const sc = state.scan;
      const list = sc && sc.on ? (sc.boxes && sc.boxes.length ? sc.boxes : (window.Scanner && window.Scanner.lastBoxes) || []) : [];
      list.forEach((b) => m.fillRect(b.x * W, b.y * H, b.w * W, b.h * H));
    } else if (fx.mask === 'brush') {
      m.lineCap = 'round';
      m.lineJoin = 'round';
      m.lineWidth = Math.min(W, H) * 0.07 * (fx.brushSize || 1);
      (fx.brush || []).forEach((stroke) => {
        m.beginPath();
        stroke.forEach(([x, y], i) => (i ? m.lineTo(x * W, y * H) : m.moveTo(x * W, y * H)));
        if (stroke.length === 1) m.lineTo(stroke[0][0] * W + 0.1, stroke[0][1] * H);
        m.stroke();
      });
    }
    return maskCanvas;
  }
  let maskOff = null;

  /* analyze для сканера тоже идёт через look: без api.reuse это обычный разбор */
  const api = { EFFECTS, CATS, byId, usesBoxes, fonts, styleOf, analyze: look, autoBoxes, makeRng, lastBoxes: {}, reuse: null, track: null };

  /* часы ролика в секундах: глитчи в видео живут, null у фото */
  api.clock = null;
  const isGlitch = (def) => def.cat === 'glitch';
  /* живой эффект: глитч, у которого не выключено «Живой в видео» */
  api.animates = (state) => ['fx', 'fx2'].some((k) => {
    const f = state[k];
    const def = f && f.id && byId(f.id);
    return !!def && isGlitch(def) && f.live !== false;
  });

  /* rect: где лежит фото на карточке. Эффект рисуется только там, рамки в долях этой области. */
  api.draw = function (ctx, state, CW, CH, rect, key = 'fx') {
    const src = state[key];
    if (!src || !src.id) return;
    const def = byId(src.id);
    if (!def) return;
    const s = { fx: src };
    /* пустое поле текста значит «как в эффекте» */
    const st0 = styleOf(def, s.fx);
    const fx = { ...s.fx, text: s.fx.text || (st0 && st0.text) || def.text, own: !!s.fx.text };
    custom = fx.font ? fonts().find((f) => f.id === fx.font) || null : null;
    const r = rect || { x: 0, y: 0, w: CW, h: CH };
    const W = r.w;
    const H = r.h;
    const u = Math.min(CW, CH) / 1080;
    const st = styleOf(def, s.fx);
    if (st) fx.style = st.id;
    const col = fx.color || (st && st.color) || def.color;
    /* живой глитч: время идёт, и раз в несколько долей секунды он ломается заново */
    const live = isGlitch(def) && fx.live !== false && api.clock != null;
    fx.t = live ? api.clock : null;
    const tick = live ? Math.floor(api.clock * ({ bsod: 2.5, blocks: 7, quads: 3, stretch: 4, sort: 3 }[def.id] || 5)) : 0;
    const rng = makeRng((fx.seed || 1) * 31 + 7 + tick * 101);

    /* глитч только в рамках сканера или под кистью: рисуем на копии и вырезаем по маске */
    const masked = (isGlitch(def) || def.mask) && fx.mask && fx.mask !== 'all';
    let c = ctx;
    let rr = r;
    if (masked) {
      if (!maskOff) maskOff = document.createElement('canvas');
      maskOff.width = Math.max(1, Math.ceil(W));
      maskOff.height = Math.max(1, Math.ceil(H));
      c = maskOff.getContext('2d', { willReadFrequently: true });
      c.drawImage(ctx.canvas, r.x, r.y, W, H, 0, 0, W, H);
      rr = { x: 0, y: 0, w: W, h: H };
    }
    const A = look(c, W, H, rr);
    const find = () => autoBoxes(A, Math.round((def.id === 'tags' ? 6 : fx.style === 'arcs' ? 16 : 10) * (fx.amount || 1)), makeRng(fx.seed || 1), W, H, def.id === 'tags' ? 0.05 : def.id === 'objects' ? -0.02 : 0.01);
    const box = () => {
      let list = fx.boxes && fx.boxes.length ? fx.boxes : null;
      /* во влоге (api.track) рамки ищутся один раз на клип и дальше следят за объектом, а не прыгают каждый кадр */
      if (!list && api.track && api.clock != null && window.Scanner && window.Scanner.follow) {
        const place = `fx:${api.track}|${def.id}|${fx.style}|${fx.amount}|${fx.seed}|${W}x${H}`;
        const kept = found.get(place);
        list = kept && api.clock >= kept.at ? kept.boxes : null;
        if (!list) {
          list = find();
          if (found.size > 64) found.clear();
          found.set(place, { boxes: list, at: api.clock });
        }
        list = window.Scanner.follow(place, A, list, api.clock);
      }
      if (!list) list = find();
      api.lastBoxes[key] = list;
      return list;
    };
    c.save();
    if (!masked) {
      c.beginPath();
      c.rect(r.x, r.y, r.w, r.h);
      c.clip();
      c.translate(r.x, r.y);
    }
    run(c);
    c.restore();
    if (masked) {
      c.globalCompositeOperation = 'destination-in';
      c.drawImage(maskFor(state, fx, W, H, u), 0, 0);
      c.globalCompositeOperation = 'source-over';
      ctx.drawImage(maskOff, r.x, r.y, W, H);
    }

    function run(ctx) {
      const r = rr;
      switch (fx.id) {
        case 'detect': detect(ctx, box(), W, H, u, col, fx, rng); break;
        case 'objects': objects(ctx, box(), W, H, u, col, fx, rng); break;
        case 'hud': hud(ctx, box(), W, H, u, col, fx, rng); break;
        case 'tags': tags(ctx, box(), W, H, u, col, fx, rng); break;
        case 'points': points(ctx, A, W, H, u, col, fx, rng); break;
        case 'frameLetters': frameLetters(ctx, W, H, u, col, fx, rng); break;
        case 'colLetters': colLetters(ctx, W, H, u, col, fx, rng); break;
        case 'pixels': pixels(ctx, W, H, u, col, fx, rng); break;
        case 'ascii': ascii(ctx, A, W, H, u, col, fx, rng); break;
        case 'morse': morse(ctx, W, H, u, col, fx, rng); break;
        case 'threads': threads(ctx, A, W, H, u, col, fx, rng); break;
        case 'graph': graph(ctx, W, H, u, col, fx, rng); break;
        case 'circle': circle(ctx, A, W, H, u, col, fx, rng); break;
        case 'chart': chart(ctx, W, H, u, col, fx, rng); break;
        case 'rays': rays(ctx, W, H, u, col, fx, rng); break;
        case 'rain': rain(ctx, W, H, u, col, fx, rng); break;
        case 'split': split(ctx, W, H, u, col, fx, rng); break;
        case 'glass': glass(ctx, W, H, u, col, fx, rng); break;
        case 'glitch': glitch(ctx, W, H, u, col, fx, rng, r); break;
        case 'stretch': stretch(ctx, W, H, u, col, fx, rng, r); break;
        case 'sort': pixelSort(ctx, W, H, u, col, fx, rng, r); break;
        case 'bsod': bsod(ctx, W, H, u, col, fx, rng); break;
        case 'blocks': blocks(ctx, A, W, H, u, col, fx, rng, r); break;
        case 'quads': quads(ctx, A, W, H, u, col, fx); break;
        case 'curve': curve(ctx, W, H, u, col, fx, rng); break;
        case 'vwords': vwords(ctx, W, H, u, col, fx, rng); break;
        case 'formula': formula(ctx, W, H, u, col, fx); break;
        case 'lego': lego(ctx, W, H, u, col, fx, rng, r); break;
        case 'mosaic': mosaic(ctx, W, H, u, col, fx, rng, r); break;
        case 'pixelate': pixelate(ctx, W, H, u, col, fx, rng, r); break;
        case 'hatch': hatch(ctx, A, W, H, u, col, fx, rng); break;
        case 'wordTrail': wordTrail(ctx, W, H, u, col, fx, rng); break;
        case 'typewriter': typewriter(ctx, A, W, H, u, col, fx, rng); break;
        default: break;
      }
    }
  };

  return api;
})();
