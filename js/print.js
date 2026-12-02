/* Печать: зин из одного листа A4 и лист стикеров с белым контуром для вырезания.
   Раскладки — чистые функции (их проверяют тесты), рисование — на обычном canvas, 300 точек на дюйм. */
(function () {
  const A4 = { long: 3508, short: 2480 };

  /* Зин из одного листа: альбомный A4, 4 × 2 страницы. Верхний ряд вверх ногами.
     Снизу слева направо 6, 7, 8 (задняя обложка), 1 (обложка); сверху 5, 4, 3, 2.
     После сгибов и разреза посередине страницы идут подряд. */
  const ZINE_ORDER = [[5, 4, 3, 2], [6, 7, 8, 1]];
  function zineSlots(W, H) {
    const w = W / 4;
    const h = H / 2;
    const out = [];
    ZINE_ORDER.forEach((row, r) => row.forEach((page, c) => out.push({ page, x: c * w, y: r * h, w, h, flip: r === 0 })));
    return out.sort((a, b) => a.page - b.page);
  }

  /* Раскладка полками: слева направо, ряд за рядом. Что не влезло на лист, не попадает. */
  function shelfPack(items, W, H, gap) {
    const out = [];
    let x = gap;
    let y = gap;
    let row = 0;
    for (let i = 0; i < items.length; i++) {
      const { w, h } = items[i];
      if (w + gap * 2 > W) continue;
      if (x + w + gap > W) {
        x = gap;
        y += row + gap;
        row = 0;
      }
      if (y + h + gap > H) break;
      out.push({ i, x, y, w, h });
      x += w + gap;
      row = Math.max(row, h);
    }
    return out;
  }

  /* сколько раз повторить набор, чтобы заполнить лист: перебираем, пока следующий круг влезает целиком */
  function fillCount(sizes, W, H, gap, max = 40) {
    let best = 1;
    for (let n = 1; n <= max; n++) {
      const list = Array.from({ length: n }, () => sizes).flat();
      if (shelfPack(list, W, H, gap).length < list.length) break;
      best = n;
    }
    return best;
  }

  function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.round(w);
    c.height = Math.round(h);
    return c;
  }
  const sizeOf = (img) => [img.naturalWidth || img.videoWidth || img.width, img.naturalHeight || img.videoHeight || img.height];

  /* картинка целиком в прямоугольник, по центру */
  function contain(ctx, img, x, y, w, h) {
    const [sw, sh] = sizeOf(img);
    const k = Math.min(w / sw, h / sh);
    ctx.drawImage(img, x + (w - sw * k) / 2, y + (h - sh * k) / 2, sw * k, sh * k);
    return { x: x + (w - sw * k) / 2, y: y + (h - sh * k) / 2, w: sw * k, h: sh * k };
  }

  /* Зин. pages: до 7 картинок для страниц 2–8 (и обложки, если отдельной нет), cover: картинка обложки,
     title и sub: надписи на обложке, paper и ink: цвета. Возвращает canvas альбомного A4. */
  function zine({ cover, pages = [], title = '', sub = '', paper = '#f4efe4', ink = '#1b2522', font = 'serif' }) {
    const W = A4.long;
    const H = A4.short;
    const c = canvas(W, H);
    const x = c.getContext('2d');
    x.fillStyle = paper;
    x.fillRect(0, 0, W, H);
    const slots = zineSlots(W, H);
    const m = W * 0.018;
    const inner = pages.slice(0, 7);
    slots.forEach((s) => {
      x.save();
      /* страница вверх ногами: поворот вокруг её середины */
      if (s.flip) {
        x.translate(s.x + s.w / 2, s.y + s.h / 2);
        x.rotate(Math.PI);
        x.translate(-(s.x + s.w / 2), -(s.y + s.h / 2));
      }
      if (s.page === 1) {
        const img = cover || inner[0];
        const area = { x: s.x + m * 1.4, y: s.y + m * 1.4, w: s.w - m * 2.8, h: s.h * 0.7 };
        if (img) contain(x, img, area.x, area.y, area.w, area.h);
        x.fillStyle = ink;
        x.textAlign = 'center';
        x.textBaseline = 'alphabetic';
        let size = s.w * 0.11;
        x.font = `700 ${size}px ${font}`;
        const tw = x.measureText(title).width;
        if (tw > s.w - m * 3) { size *= (s.w - m * 3) / tw; x.font = `700 ${size}px ${font}`; }
        x.fillText(title, s.x + s.w / 2, s.y + s.h * 0.84);
        x.font = `400 ${s.w * 0.045}px ${font}`;
        x.fillText(sub, s.x + s.w / 2, s.y + s.h * 0.91);
      } else if (s.page === 8) {
        /* задняя обложка: маленькая луна и название приложения */
        x.fillStyle = ink;
        x.globalAlpha = 0.55;
        x.textAlign = 'center';
        x.font = `400 ${s.w * 0.04}px ${font}`;
        x.fillText('made with lunajour', s.x + s.w / 2, s.y + s.h * 0.9);
        x.globalAlpha = 1;
        const img = inner[6];
        if (img) contain(x, img, s.x + m * 1.4, s.y + m * 1.4, s.w - m * 2.8, s.h * 0.78);
      } else {
        const img = inner[s.page - 2];
        if (img) contain(x, img, s.x + m, s.y + m, s.w - m * 2, s.h - m * 2);
        x.fillStyle = ink;
        x.globalAlpha = 0.5;
        x.textAlign = 'center';
        x.font = `400 ${s.w * 0.03}px ${font}`;
        x.fillText(String(s.page), s.x + s.w / 2, s.y + s.h - m * 0.35);
        x.globalAlpha = 1;
      }
      x.restore();
    });
    /* сгибы пунктиром, разрез сплошной линией между средними страницами по горизонтали */
    x.save();
    x.strokeStyle = 'rgba(0,0,0,.22)';
    x.lineWidth = 3;
    x.setLineDash([18, 16]);
    for (let i = 1; i < 4; i++) { x.beginPath(); x.moveTo((W / 4) * i, 0); x.lineTo((W / 4) * i, H); x.stroke(); }
    x.beginPath(); x.moveTo(0, H / 2); x.lineTo(W / 4, H / 2); x.moveTo((W * 3) / 4, H / 2); x.lineTo(W, H / 2); x.stroke();
    x.setLineDash([]);
    x.strokeStyle = 'rgba(0,0,0,.6)';
    x.lineWidth = 4;
    x.beginPath(); x.moveTo(W / 4, H / 2); x.lineTo((W * 3) / 4, H / 2); x.stroke();
    x.restore();
    return c;
  }

  /* обрезать прозрачные края картинки; пустая картинка — null */
  function trim(src) {
    const [w, h] = sizeOf(src);
    const c = canvas(w, h);
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(src, 0, 0);
    const d = x.getImageData(0, 0, w, h).data;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) {
      for (let xx = 0; xx < w; xx++) {
        if (d[(y * w + xx) * 4 + 3] > 8) {
          if (xx < x0) x0 = xx;
          if (xx > x1) x1 = xx;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      }
    }
    if (x1 < 0) return null;
    const out = canvas(x1 - x0 + 1, y1 - y0 + 1);
    out.getContext('2d').drawImage(c, -x0, -y0);
    return out;
  }

  /* силуэт картинки, раздутый на r: картинка по кругу со сдвигом, перекрашенная в цвет */
  function silhouette(art, w, h, r, color, pad) {
    const c = canvas(w + pad * 2, h + pad * 2);
    const x = c.getContext('2d');
    const steps = 32;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      x.drawImage(art, pad + Math.cos(a) * r, pad + Math.sin(a) * r, w, h);
    }
    x.drawImage(art, pad, pad, w, h);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = color;
    x.fillRect(0, 0, c.width, c.height);
    return c;
  }

  /* Наклейка для печати: серая линия реза, под ней белый контур, сверху картинка. */
  function sticker(art, maxSide, border) {
    const [sw, sh] = sizeOf(art);
    const k = maxSide / Math.max(sw, sh);
    const w = Math.max(1, Math.round(sw * k));
    const h = Math.max(1, Math.round(sh * k));
    const pad = Math.ceil(border + 8);
    const c = canvas(w + pad * 2, h + pad * 2);
    const x = c.getContext('2d');
    x.drawImage(silhouette(art, w, h, border + 4, '#9a9a9a', pad), 0, 0);
    x.drawImage(silhouette(art, w, h, border, '#ffffff', pad), 0, 0);
    x.drawImage(art, pad, pad, w, h);
    return c;
  }

  /* Лист стикеров: книжный A4. arts: картинки с прозрачным фоном и их относительный размер (rel от 0.5 до 1.5).
     fill: повторять набор, пока лист не заполнится. */
  function stickerSheet(arts, { fill = true, bg = '#ffffff' } = {}) {
    const W = A4.short;
    const H = A4.long;
    /* около 5 см у самого крупного: три в ряд на A4 */
    const base = 520;
    const border = 26;
    const made = arts.map((a) => sticker(a.img, base * Math.max(0.5, Math.min(1.5, a.rel || 1)), border));
    const sizes = made.map((m) => ({ w: m.width, h: m.height }));
    const gap = 40;
    const times = fill ? fillCount(sizes, W, H, gap) : 1;
    const list = Array.from({ length: times }, () => made).flat();
    const placed = shelfPack(list.map((m) => ({ w: m.width, h: m.height })), W, H, gap);
    const c = canvas(W, H);
    const x = c.getContext('2d');
    x.fillStyle = bg;
    x.fillRect(0, 0, W, H);
    placed.forEach((p) => x.drawImage(list[p.i], p.x, p.y));
    return { canvas: c, count: placed.length, of: list.length };
  }

  window.Print = { A4, ZINE_ORDER, zineSlots, shelfPack, fillCount, zine, trim, sticker, stickerSheet };
})();
