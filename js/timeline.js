/* Влог: модель проекта. Только данные и операции над ними, без отрисовки.
   Время везде в миллисекундах. Файлы клипов лежат в IndexedDB отдельно (ключ vlog-m-<id>),
   в проекте только их описание: так проект легко копировать для отмены и сохранять. */
window.Timeline = (function () {
  const MIN_MS = 300;
  const IMAGE_MS = 3000;
  const HISTORY = 60;

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  function newProject() {
    return {
      v: 1,
      ratio: '9:16',
      media: {},
      clips: [],
      /* музыка идёт под всем роликом: встроенная мелодия по кругу или свой файл с выбранной секунды.
         fadeIn и fadeOut в секундах; duck: музыка тише, пока в клипе звучит голос */
      music: { track: '', fileId: '', name: '', start: 0, vol: 70, fadeIn: 0, fadeOut: 1, duck: true },
      /* текст и стикеры поверх ролика: слой в формате карточки (js/render.js) и отрезок времени */
      overlays: [],
    };
  }

  /* клип ссылается на файл и вырезает из него кусок [in, out] */
  function newClip(m) {
    const out = m.kind === 'image' ? IMAGE_MS : Math.max(MIN_MS, Math.round(m.dur || IMAGE_MS));
    const c = { id: uid(), media: m.id, kind: m.kind, in: 0, out, speed: 1, vol: 100, look: '', fx: '' };
    /* новое фото стоит на месте; наезд и проезды включаются в «Кадр → Движение фото».
       У фото из старых влогов поля нет, у них остаётся прежний наезд (moveOf в движке) */
    if (m.kind === 'image') c.move = 'none';
    return c;
  }

  const len = (c) => (c.out - c.in) / (c.speed || 1);
  const duration = (p) => p.clips.reduce((sum, c) => sum + len(c), 0);
  const starts = (p) => {
    let acc = 0;
    return p.clips.map((c) => { const s = acc; acc += len(c); return s; });
  };

  /* какой клип звучит в момент t и какое место файла показывать */
  function at(p, t) {
    let acc = 0;
    for (let i = 0; i < p.clips.length; i++) {
      const c = p.clips[i];
      const l = len(c);
      if (t < acc + l || i === p.clips.length - 1) {
        const into = Math.max(0, Math.min(l, t - acc));
        return { i, clip: c, start: acc, into, local: c.in + into * (c.speed || 1) };
      }
      acc += l;
    }
    return null;
  }

  function add(p, list, index = p.clips.length) {
    const fresh = list.map(newClip);
    p.clips.splice(index, 0, ...fresh);
    return fresh;
  }

  /* разрезать там, где стоит указатель; слишком короткие куски не оставляем */
  function canSplit(p, t) {
    const hit = at(p, t);
    return !!hit && hit.local - hit.clip.in >= MIN_MS && hit.clip.out - hit.local >= MIN_MS;
  }
  function split(p, t) {
    if (!canSplit(p, t)) return false;
    const { i, clip, local } = at(p, t);
    const right = { ...clip, id: uid(), in: Math.round(local) };
    /* переход после клипа уезжает вместе с правой частью, на новом стыке его нет */
    delete clip.tr;
    clip.out = Math.round(local);
    p.clips.splice(i + 1, 0, right);
    return true;
  }

  /* край клипа: у видео не дальше границ файла, у фото меняется только длина показа */
  function trim(p, i, edge, value) {
    const c = p.clips[i];
    const m = p.media[c.media];
    const max = c.kind === 'image' ? 60000 : (m && m.dur) || c.out;
    if (c.kind === 'image') {
      c.in = 0;
      c.out = Math.round(Math.max(MIN_MS, Math.min(max, value)));
      return;
    }
    if (edge === 'in') c.in = Math.round(Math.max(0, Math.min(c.out - MIN_MS, value)));
    else c.out = Math.round(Math.max(c.in + MIN_MS, Math.min(max, value)));
  }

  function move(p, from, to) {
    if (from === to || from < 0 || to < 0 || from >= p.clips.length || to >= p.clips.length) return false;
    const [c] = p.clips.splice(from, 1);
    p.clips.splice(to, 0, c);
    return true;
  }

  function remove(p, i) {
    p.clips.splice(i, 1);
  }

  function dup(p, i) {
    const c = { ...p.clips[i], id: uid(), tr: p.clips[i].tr ? { ...p.clips[i].tr } : undefined };
    p.clips.splice(i + 1, 0, c);
    return c;
  }

  /* ---------- переходы ---------- */
  /* Переход хранится у левого клипа (c.tr) и ложится на стык: половина до склейки, половина после.
     Длина ролика от этого не меняется. Переход не длиннее самих клипов. */
  const TR_MS = 600;
  function trDur(p, i) {
    const a = p.clips[i];
    const b = p.clips[i + 1];
    if (!a || !b || !a.tr || !a.tr.id) return 0;
    return Math.max(100, Math.min(a.tr.dur || TR_MS, len(a), len(b)));
  }
  /* что смешивать в момент t: левый клип стоит на последнем кадре, правый на первом; k от 0 до 1 */
  function transitionAt(p, hit) {
    if (!hit) return null;
    const { i, clip, into } = hit;
    const l = len(clip);
    const prev = p.clips[i - 1];
    const dIn = i > 0 ? trDur(p, i - 1) : 0;
    if (dIn && into < dIn / 2) {
      return { id: prev.tr.id, k: 0.5 + into / dIn, a: prev, aLocal: prev.out - 40, aInto: len(prev), b: clip, bLocal: hit.local, bInto: into };
    }
    const next = p.clips[i + 1];
    const dOut = trDur(p, i);
    if (dOut && l - into < dOut / 2) {
      return { id: clip.tr.id, k: 0.5 - (l - into) / dOut, a: clip, aLocal: hit.local, aInto: into, b: next, bLocal: next.in, bInto: 0 };
    }
    return null;
  }

  /* ---------- текст и стикеры ---------- */
  const OV_MS = 3000;
  function addOverlay(p, layer, t) {
    const total = duration(p);
    const start = Math.max(0, Math.min(t, total - MIN_MS));
    /* у эффекта на время нет появления и затухания: он просто идёт от начала до конца полоски */
    const fx = layer.type === 'effect' || layer.type === 'voice';
    const o = { id: uid(), start: Math.round(start), end: Math.round(Math.min(total, start + OV_MS)), anim: fx ? '' : 'pop', fadeOut: !fx, layer };
    p.overlays.push(o);
    return o;
  }
  /* после обрезки клипов надписи не должны висеть за концом ролика */
  function fitOverlays(p) {
    const total = duration(p);
    p.overlays.forEach((o) => {
      if (o.end > total) o.end = Math.round(total);
      if (o.start > o.end - MIN_MS) o.start = Math.round(Math.max(0, o.end - MIN_MS));
    });
  }
  /* ряды дорожки: надписи, которые идут одновременно, ложатся друг под друга */
  /* which: какие наложения раскладывать (по умолчанию все); у эффектов на время своя дорожка */
  function overlayRows(p, which = () => true) {
    const rows = [];
    const out = new Map();
    p.overlays.filter(which).sort((a, b) => a.start - b.start).forEach((o) => {
      let r = rows.findIndex((end) => end <= o.start);
      if (r < 0) { r = rows.length; rows.push(0); }
      rows[r] = o.end;
      out.set(o.id, r);
    });
    return { rows: rows.length, of: out };
  }

  /* ближайшее к ms значение из list не дальше near, или null */
  function nearest(list, ms, near) {
    let best = null;
    let d = near;
    list.forEach((v) => { if (Math.abs(v - ms) < d) { d = Math.abs(v - ms); best = v; } });
    return best;
  }
  /* Стыки под такт: конец каждого клипа встаёт на ближайший такт (мс ролика), до которого клип достаёт по длине.
     Фото тянется до 60 с, видео не длиннее своего файла. Возвращает, сколько клипов поменялось. */
  function fitToBeats(p, beats) {
    let moved = 0;
    p.clips.forEach((c, i) => {
      const start = starts(p)[i];
      const end = start + len(c);
      const m = p.media[c.media];
      const maxLen = c.kind === 'image' ? 60000 : (((m && m.dur) || c.out) - c.in) / (c.speed || 1);
      let best = null;
      beats.forEach((b) => {
        const L = b - start;
        if (L < MIN_MS || L > maxLen) return;
        if (best == null || Math.abs(b - end) < Math.abs(best - end)) best = b;
      });
      if (best == null || Math.abs(best - end) < 1) return;
      const L = best - start;
      if (c.kind === 'image') trim(p, i, 'out', L);
      else trim(p, i, 'out', c.in + L * (c.speed || 1));
      moved++;
    });
    return moved;
  }

  /* ---------- привязка к клипам ----------
     Надписи, стикеры, эффекты на время, озвучка и кадр обложки держатся за клип, на котором начинаются.
     anchors() запоминает, где они стоят, до правки ленты; reanchor() после неё сдвигает их вслед за своим клипом.
     Если клип удалили: то, что целиком лежало на нём, уходит вместе с ним, остальное встаёт на его бывшее место. */
  function anchors(p) {
    const st = starts(p);
    const pin = (t) => {
      const h = at(p, t);
      return h ? { id: h.clip.id, start: h.start, end: h.start + len(h.clip) } : null;
    };
    return {
      order: p.clips.map((c) => c.id),
      starts: st,
      ov: p.overlays.map((o) => ({ id: o.id, start: o.start, end: o.end, a: pin(o.start) })),
      cover: p.cover ? { at: p.cover.at || 0, a: pin(p.cover.at || 0) } : null,
    };
  }
  function reanchor(p, keep) {
    const st = starts(p);
    const idx = new Map(p.clips.map((c, i) => [c.id, i]));
    const total = duration(p);
    /* новое начало клипа; у удалённого — начало следующего уцелевшего (или конец ролика) */
    const newStart = (id) => {
      if (idx.has(id)) return st[idx.get(id)];
      for (let k = keep.order.indexOf(id) + 1; k > 0 && k < keep.order.length; k++) {
        if (idx.has(keep.order[k])) return st[idx.get(keep.order[k])];
      }
      return total;
    };
    const gone = new Set();
    keep.ov.forEach((k) => {
      const o = p.overlays.find((x) => x.id === k.id);
      /* наложение сдвинули саму этой же правкой: его не трогаем */
      if (!o || !k.a || o.start !== k.start || o.end !== k.end) return;
      const s = newStart(k.a.id);
      if (idx.has(k.a.id)) {
        const d = s - k.a.start;
        o.start = Math.round(k.start + d);
        o.end = Math.round(k.end + d);
        return;
      }
      /* клип удалили: целиком на нём — удаляем, длиннее — остаток встаёт на его место */
      const rest = k.end - k.a.end;
      if (rest < MIN_MS) { gone.add(o.id); return; }
      o.start = Math.round(s);
      o.end = Math.round(s + rest);
    });
    if (gone.size) p.overlays = p.overlays.filter((o) => !gone.has(o.id));
    if (keep.cover && keep.cover.a && p.cover && (p.cover.at || 0) === keep.cover.at) {
      const s = newStart(keep.cover.a.id);
      const off = idx.has(keep.cover.a.id) ? keep.cover.at - keep.cover.a.start : 0;
      p.cover.at = Math.round(Math.max(0, Math.min(Math.max(0, total - 1), s + off)));
    }
    fitOverlays(p);
  }

  /* Оставить у клипа i только куски keep ([{ from, to }], мс от c.in): клип делится на части, первая остаётся тем же клипом.
     Надписи и озвучка, которые начинаются на этом клипе, сдвигаются на вырезанное перед ними: остаются на тех же словах. */
  function keepOnly(p, i, keep) {
    const c = p.clips[i];
    if (!c || !keep.length) return false;
    const S = starts(p)[i];
    const L = len(c);
    const sp = c.speed || 1;
    const was = c.out - c.in;
    const gaps = [];
    let prev = 0;
    keep.forEach((r) => { if (r.from > prev) gaps.push([prev, r.from]); prev = Math.max(prev, r.to); });
    if (prev < was) gaps.push([prev, was]);
    const squeeze = (rel) => rel - gaps.reduce((s, [a, b]) => s + Math.max(0, Math.min(b, rel) - a), 0);
    /* время ролика внутри клипа → после вырезания; за концом клипа всё сдвигается на всё вырезанное */
    const cut = squeeze(was) - was;
    const map = (t) => (t >= S + L ? t + cut / sp : S + squeeze((t - S) * sp) / sp);
    p.overlays.forEach((o) => {
      if (o.start < S || o.start >= S + L) return;
      o.start = Math.round(map(o.start));
      o.end = Math.round(Math.max(o.start + MIN_MS, map(o.end)));
    });
    const tr = c.tr;
    const pieces = keep.map((r, k) => ({ ...JSON.parse(JSON.stringify(c)), id: k ? uid() : c.id, in: Math.round(c.in + r.from), out: Math.round(Math.min(c.out, c.in + r.to)) }));
    pieces.forEach((x) => { delete x.tr; });
    if (tr) pieces[pieces.length - 1].tr = tr;
    p.clips.splice(i, 1, ...pieces);
    return true;
  }

  /* файлы, на которые больше не ссылается ни один клип, стикер и не музыка */
  function unused(p) {
    const used = new Set(p.clips.map((c) => c.media));
    (p.overlays || []).forEach((o) => { if (o.layer.img) used.add(o.layer.img); if (o.layer.media) used.add(o.layer.media); });
    /* своя фигура-вырез у клипа тоже файл */
    p.clips.forEach((c) => { if (c.shape && c.shape.mask) used.add(c.shape.mask); });
    /* свои картинки-стикеры в карточке клипа */
    p.clips.forEach((c) => ((c.card && c.card.layers) || []).forEach((l) => { if (l.img) used.add(l.img); }));
    if (p.music.fileId) used.add(p.music.fileId);
    return Object.keys(p.media).filter((id) => !used.has(id));
  }

  /* отмена: копии проекта до каждого действия */
  /* Картинки-миниатюры файлов (m.thumb) в копии не кладём: они не меняются, а весят больше всего проекта.
     Держим их один раз по номеру файла и возвращаем при отмене. */
  function history() {
    let back = [];
    let ahead = [];
    const thumbs = new Map();
    const pack = (p) => {
      const media = {};
      Object.entries(p.media || {}).forEach(([k, m]) => {
        if (m.thumb) thumbs.set(k, m.thumb);
        media[k] = { ...m, thumb: '' };
      });
      return JSON.stringify({ ...p, media });
    };
    const unpack = (s) => {
      const q = JSON.parse(s);
      Object.entries(q.media || {}).forEach(([k, m]) => { m.thumb = thumbs.get(k) || ''; });
      return q;
    };
    return {
      push(p) {
        back.push(pack(p));
        if (back.length > HISTORY) back.shift();
        ahead = [];
      },
      undo(p) {
        if (!back.length) return null;
        ahead.push(pack(p));
        return unpack(back.pop());
      },
      redo(p) {
        if (!ahead.length) return null;
        back.push(pack(p));
        return unpack(ahead.pop());
      },
      clear() { back = []; ahead = []; thumbs.clear(); },
      get canUndo() { return back.length > 0; },
      get canRedo() { return ahead.length > 0; },
    };
  }

  return {
    MIN_MS, IMAGE_MS, TR_MS, uid, newProject, newClip, len, duration, starts, at, add, canSplit, split, trim, move, remove, dup, unused, history, nearest, fitToBeats,
    trDur, transitionAt, addOverlay, fitOverlays, overlayRows, anchors, reanchor, keepOnly,
  };
})();
