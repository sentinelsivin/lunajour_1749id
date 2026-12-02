/* Варианты: несколько разных оформлений одного фото на выбор. Чистая функция: из каталогов и зерна
   получается список правок (фигура, бумага, цвет бумаги, шаблон цвета). Одно и то же зерно — те же варианты. */
(function () {
  /* фигуры, которым не нужно ничего своего: ни расстановки, ни картинки, ни текста */
  function usableMotifs(motifs) {
    return motifs.filter((m) => !['none', 'hand', 'mine', 'words'].includes(m.cat) && !m.usesPieces && !m.usesImage && !m.usesText);
  }

  function rng(seed) {
    let a = (seed >>> 0) || 1;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const pickFrom = (r, list) => list[Math.floor(r() * list.length)];

  /* n вариантов. В коллаже фигура не нужна: меняются бумага, её цвет и шаблон цвета.
     Фигуры в одном наборе стараются не повторяться. */
  function make(n, seed, cat) {
    const r = rng(seed);
    const motifs = cat.collage ? [] : usableMotifs(cat.motifs);
    const papers = cat.papers.filter((p) => p.id !== 'own');
    const out = [];
    const used = new Set();
    for (let i = 0; i < n; i++) {
      let motif = null;
      if (motifs.length) {
        for (let k = 0; k < 6; k++) {
          motif = pickFrom(r, motifs).id;
          if (!used.has(motif)) break;
        }
        used.add(motif);
      }
      const look = r() < 0.25 ? '' : pickFrom(r, cat.looks).id;
      out.push({
        motif,
        seed: 1 + Math.floor(r() * 9999),
        paper: pickFrom(r, papers).id,
        paperColor: pickFrom(r, cat.colors),
        look,
      });
    }
    return out;
  }

  window.Variants = { make, usableMotifs };
})();
