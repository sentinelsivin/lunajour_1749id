/* Приложение роликов (video.html): только монтаж, без экрана карточки.
   Карточки живут в index.html. Сайт один, поэтому память браузера общая: ролики, стили, свои шрифты, «Недавние».
   Карточка открывает ролик так: кладёт в память запись vlogHandoff (файлы, оформление, какой ролик открыть)
   и переходит сюда; мы забираем запись и сразу стираем её. */
(function () {
  const { Store, I18n, Render, Collages, CardKit, MyFonts } = window;
  const $ = (id) => document.getElementById(id);

  /* ---------- то, что ролик раньше брал у экрана карточки ---------- */
  window.CardDefaults = CardKit.defaults;
  window.PaperColors = CardKit.PAPER_COLORS;
  window.TintColors = CardKit.TINT_COLORS;
  /* наборы стикеров те же, что в карточке; недавние стикеры общие: эмодзи (e:) и значки с дудлами (v:) */
  window.StickerLib = {
    PACK_TABS: CardKit.PACK_TABS,
    fill: CardKit.fillStickerPack,
    vecDef: CardKit.vecDef,
    recent: () => CardKit.recentOf('sticker').filter((k) => k.startsWith('e:') || !!CardKit.vecDef(k.slice(2))),
    remember: (key) => CardKit.remember('sticker', key),
  };
  /* миниатюра шаблона коллажа на примере: своих фото карточки здесь нет */
  const sample = Render.sampleScene();
  const sampleSrc = { kind: 'sample', el: sample, sw: sample.width, sh: sample.height };
  const thumbs = new Map();
  window.CollageThumb = (id) => {
    const key = `${id}|${I18n.lang}`;
    if (thumbs.has(key)) return thumbs.get(key);
    const c = Render.canvas(120, 150);
    const base = CardKit.defaults();
    const s = { ...base, paper: 'smooth', collage: id, note: { ...base.note, title: '', showDate: false } };
    const n = id ? Collages.count(id, s) : 1;
    try {
      Render.renderCard(c.getContext('2d'), s, Array.from({ length: n }, () => ({ src: sampleSrc, x: 0, y: 0, zoom: 1, flip: false, turn: 0, tilt: 0 })), {});
    } catch (err) {
      console.warn('collage thumb', id, err);
    }
    thumbs.set(key, c);
    return c;
  };
  /* ошибки общего набора стикеров: короткая подсказка внизу */
  let toastTimer = 0;
  window.KitToast = (text) => {
    const el = $('toast');
    el.textContent = text;
    el.style.top = '';
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 3500);
  };

  /* неудачная запись в память не должна пройти молча: иначе клип пропадёт только после перезагрузки */
  let storeWarned = 0;
  window.addEventListener('store-error', (e) => {
    if (Date.now() - storeWarned < 20000) return;
    storeWarned = Date.now();
    window.KitToast(I18n.t(e.detail && e.detail.full
      ? 'В памяти браузера кончилось место: последние изменения не сохранились. Сохрани ролик файлом: нажми на его название. Место освобождается в приложении карточек: меню ⋯ → Память на устройстве.'
      : 'Не получилось сохранить на этом устройстве. Сохрани работу файлом, пока вкладка открыта.'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('toast').hidden = true; }, 9000);
  });

  /* ---------- что открыть ---------- */
  /* запись от карточки годится полчаса: старая (вкладку закрыли на полпути) уже никому не нужна */
  async function takeHandoff() {
    const h = await Store.get('vlogHandoff').catch(() => null);
    if (h) await Store.del('vlogHandoff');
    return h && Date.now() - (h.at || 0) < 30 * 60e3 ? h : null;
  }

  /* пришли из приложения карточек: «Выйти» возвращает туда (к карточке или на главный экран).
     Открыли как отдельное приложение: выходить некуда, кнопку прячем */
  let fromCard = false;
  function markExit(from) {
    const b = $('vlogBack');
    b.hidden = !fromCard;
    b.textContent = I18n.t(from === 'card' ? '‹ К карточке' : '‹ Карточки');
    b.title = I18n.t(from === 'card' ? 'Вернуться к карточке' : 'В приложение карточек');
    b.setAttribute('aria-label', b.title);
  }

  /* ---------- системная «Назад» ---------- */
  /* В истории всегда лежит одна лишняя запись: «Назад» съедает её, мы закрываем верхнее и кладём запись снова.
     Закрывать нечего: запись не возвращаем, следующее «Назад» выходит из приложения. */
  let backArmed = false;
  function armBack() {
    if (backArmed) return;
    backArmed = true;
    try { history.pushState({ lunajour: true }, ''); } catch { backArmed = false; }
  }
  function handleBack() {
    const dialogs = [...document.querySelectorAll('dialog[open]')];
    if (dialogs.length) { dialogs[dialogs.length - 1].close(); return true; }
    return window.Vlog.back(fromCard);
  }
  function bindBack() {
    window.addEventListener('popstate', () => {
      backArmed = false;
      if (handleBack()) armBack();
    });
    document.addEventListener('pointerdown', armBack, true);
    document.addEventListener('keydown', armBack, true);
  }

  /* ---------- обновление сайта ---------- */
  let appVersion = '';
  let updateShown = false;
  async function checkUpdate() {
    if (updateShown || ['localhost', '127.0.0.1'].includes(location.hostname)) return;
    try {
      const res = await fetch(`version.txt?${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      const v = (await res.text()).trim();
      if (!/^\d+$/.test(v)) return;
      if (!appVersion) { appVersion = v; return; }
      if (v === appVersion) return;
      updateShown = true;
      const el = $('toast');
      el.textContent = I18n.t('Вышло обновление Lunajour.');
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = I18n.t('Перезапустить');
      /* ролик сохраняется сам при каждом изменении, поэтому перезапуск ничего не теряет */
      b.onclick = () => location.reload();
      el.append(b);
      el.style.top = '';
      el.hidden = false;
    } catch { /* нет сети: проверим в другой раз */ }
  }

  async function boot() {
    if (Collages.ready) await Collages.ready;
    I18n.capture();
    I18n.apply();
    MyFonts.load().catch(() => {});
    await CardKit.loadRecent();
    const h = await takeHandoff();
    const params = new URLSearchParams(location.search);
    fromCard = !!(h && (h.from === 'card' || h.from === 'home'));
    markExit(h && h.from);
    const opts = {
      /* оформление карточки, с которой пришли: его можно надеть на клип */
      card: () => (h && h.card) || null,
      onClose: () => { location.href = h && h.from === 'card' ? './?resume' : './'; },
    };
    if (h && h.start) opts.start = h.start;
    else if (h && h.project) opts.project = h.project;
    else if ((h && h.fresh) || params.has('new')) opts.fresh = true;
    await window.Vlog.open(opts);
    /* адрес без ?new: после перезагрузки откроется тот же ролик, а не ещё один новый */
    if (params.has('new')) history.replaceState(null, '', location.pathname);
    bindBack();
    checkUpdate();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(); });
    const local = ['localhost', '127.0.0.1'].includes(location.hostname);
    if ('serviceWorker' in navigator && !local) navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  boot();
})();
