/* Живая карточка: тихое движение в ролике. Фото плывёт или дышит за вырезами бумаги, стикеры качаются,
   «Глубина» двигает фото и стикеры в разные стороны. Всё повторяется ровно за длину ролика,
   поэтому ролик зацикливается без скачка. Чистые функции: на входе кадрирование и слои, на выходе их копии. */
(function () {
  const KINDS = [
    ['', 'Без движения'],
    ['drift', 'Фото плывёт'],
    ['breathe', 'Дышит'],
    ['parallax', 'Глубина'],
    ['sway', 'Стикеры качаются'],
  ];
  const TAU = Math.PI * 2;
  const phase = (t, len) => (TAU * (((t % len) + len) % len)) / len;

  /* сдвиг фото: на сколько и с каким запасом увеличить, чтобы края снимка не показались */
  function slotsAt(kind, slots, t, len) {
    if (!kind || kind === 'sway') return slots;
    const p = phase(t, len);
    return slots.map((sl) => {
      if (!sl || !sl.src) return sl;
      const z = sl.zoom || 1;
      if (kind === 'drift') {
        const a = 0.03;
        return { ...sl, zoom: z * (1 + a * 2 + 0.02), x: (sl.x || 0) + a * Math.sin(p), y: (sl.y || 0) + a * 0.5 * Math.sin(2 * p) };
      }
      if (kind === 'breathe') return { ...sl, zoom: z * (1.03 + 0.05 * (1 - Math.cos(p)) / 2) };
      if (kind === 'parallax') return { ...sl, zoom: z * 1.08, x: (sl.x || 0) + 0.025 * Math.sin(p), y: (sl.y || 0) + 0.012 * Math.sin(2 * p) };
      return sl;
    });
  }

  /* стикеры и надписи; рисунок кистью стоит на месте: он часто обводит что-то на фото */
  function layersAt(kind, layers, t, len) {
    if (!layers || !layers.length || (kind !== 'parallax' && kind !== 'sway')) return layers;
    const p = phase(t, len);
    return layers.map((l, i) => {
      if (l.type === 'ink') return l;
      if (kind === 'parallax') {
        /* крупное ближе к зрителю и двигается сильнее, против движения фото */
        const depth = 0.6 + Math.min(1.4, (Number(l.size) || 0.2) * 3);
        return { ...l, x: l.x - 0.012 * depth * Math.sin(p), y: l.y - 0.006 * depth * Math.sin(2 * p) };
      }
      const k = i * 1.7;
      return { ...l, rot: (l.rot || 0) + 0.07 * Math.sin(2 * p + k), y: l.y + 0.004 * Math.sin(2 * p + k + 1) };
    });
  }

  /* карточка в момент t: новое состояние и кадрирование, исходные не меняются */
  function apply(s, slots, t) {
    const kind = s && s.motion && s.motion.live;
    if (!kind || t == null) return { s, slots };
    const len = Math.max(1, Number(s.motion.dur) || 5);
    const layers = layersAt(kind, s.layers, t, len);
    return { s: layers === s.layers ? s : { ...s, layers }, slots: slotsAt(kind, slots, t, len) };
  }

  window.Live = { KINDS, slotsAt, layersAt, apply };
})();
