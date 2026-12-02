/* Выравнивание стикеров и надписей, как в Canva: по краю, по центру, распределить поровну.
   Чистая функция: на входе рамки {x, y, w, h} (x, y — центр) в пикселях карточки, на выходе новые центры.
   Поворот слоя не учитывается: берётся рамка без поворота. Один слой выравнивается по карточке. */
(function (root) {
  const MODES = ['left', 'centerX', 'right', 'top', 'middle', 'bottom', 'spreadX', 'spreadY'];

  function align(boxes, mode, W, H) {
    const out = boxes.map((b) => ({ x: b.x, y: b.y }));
    if (!boxes.length || !MODES.includes(mode)) return out;
    /* границы: у одного слоя — сама карточка, у нескольких — общая рамка выбранных */
    const one = boxes.length === 1;
    const L = one ? 0 : Math.min(...boxes.map((b) => b.x - b.w / 2));
    const R = one ? W : Math.max(...boxes.map((b) => b.x + b.w / 2));
    const T = one ? 0 : Math.min(...boxes.map((b) => b.y - b.h / 2));
    const B = one ? H : Math.max(...boxes.map((b) => b.y + b.h / 2));
    boxes.forEach((b, i) => {
      if (mode === 'left') out[i].x = L + b.w / 2;
      if (mode === 'right') out[i].x = R - b.w / 2;
      if (mode === 'centerX') out[i].x = (L + R) / 2;
      if (mode === 'top') out[i].y = T + b.h / 2;
      if (mode === 'bottom') out[i].y = B - b.h / 2;
      if (mode === 'middle') out[i].y = (T + B) / 2;
    });
    /* распределить: крайние остаются, между остальными одинаковые промежутки */
    if ((mode === 'spreadX' || mode === 'spreadY') && boxes.length > 2) {
      const ax = mode === 'spreadX' ? 'x' : 'y';
      const size = mode === 'spreadX' ? 'w' : 'h';
      const order = boxes.map((b, i) => i).sort((a, b) => boxes[a][ax] - boxes[b][ax]);
      const first = boxes[order[0]];
      const last = boxes[order[order.length - 1]];
      const start = first[ax] - first[size] / 2;
      const end = last[ax] + last[size] / 2;
      const total = order.reduce((s, i) => s + boxes[i][size], 0);
      const gap = (end - start - total) / (order.length - 1);
      let at = start;
      order.forEach((i) => {
        out[i][ax] = at + boxes[i][size] / 2;
        at += boxes[i][size] + gap;
      });
    }
    return out;
  }

  root.Align = { MODES, align };
})(typeof window !== 'undefined' ? window : globalThis);
