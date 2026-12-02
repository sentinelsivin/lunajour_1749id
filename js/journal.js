/* Дневник: чистые помощники без экрана. Задание дня, сетка месяца, записи по дням, итоги настроения.
   Сами записи лежат в памяти браузера (ключ 'journal', картинки 'jr-<номер>'), экран — в app.js. */
(function () {
  /* Задание дня: что снять и с каким оформлением начать. Оформление только из того, что есть всегда. */
  const PROMPTS = [
    { text: 'Сними что-то круглое', motif: 'star-ring', paper: 'smooth' },
    { text: 'Свет из окна', motif: 'star-fall', paper: 'crumple' },
    { text: 'Твоя чашка сегодня', motif: 'spark-flock', paper: 'kraft' },
    { text: 'Небо прямо сейчас', motif: 'star-sky', paper: 'smooth' },
    { text: 'Что-то розовое', motif: 'px-heart', paper: 'blossom' },
    { text: 'Тень на стене', motif: 'star-scatter', paper: 'lines' },
    { text: 'Вид из окна', motif: 'star-flock', paper: 'fold4' },
    { text: 'Твои руки', motif: 'spark-scatter', paper: 'lace' },
    { text: 'Что ты ешь сегодня', motif: 'px-shroom', paper: 'tablecloth' },
    { text: 'Отражение', motif: 'star-whirl', paper: 'tulle' },
    { text: 'Любимая вещь в комнате', motif: 'star-solo', paper: 'damask' },
    { text: 'Дорога домой', motif: 'star-spiral', paper: 'gridfold' },
    { text: 'Цветы где угодно', motif: 'px-tulip', paper: 'blossom' },
    { text: 'Что-то старое', motif: 'star-nebula', paper: 'kraft' },
    { text: 'Самое яркое пятно за день', motif: 'star-flare', paper: 'dotfold' },
    { text: 'Кто-то, кто рядом', motif: 'star-crown', paper: 'crochet' },
    { text: 'Ночной огонёк', motif: 'star-fall', paper: 'smooth' },
    { text: 'Узор, который заметишь', motif: 'px-ornament', paper: 'squares' },
  ];

  const pad = (n) => String(n).padStart(2, '0');
  const isoOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  /* номер дня от 1970 года: одна и та же дата даёт одно и то же задание на любом устройстве */
  function dayNumber(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    if (!m) return 0;
    return Math.floor(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000);
  }
  function promptFor(iso) {
    const n = dayNumber(iso);
    return PROMPTS[((n % PROMPTS.length) + PROMPTS.length) % PROMPTS.length];
  }

  /* месяц 'YYYY-MM' */
  const monthOf = (iso) => String(iso || '').slice(0, 7);
  function shiftMonth(key, d) {
    const [y, m] = key.split('-').map(Number);
    const t = new Date(y, m - 1 + d, 1);
    return `${t.getFullYear()}-${pad(t.getMonth() + 1)}`;
  }
  /* сколько дней и с какой клетки недели начинается месяц; неделя с понедельника */
  function monthGrid(key, fromMonday = true) {
    const [y, m] = key.split('-').map(Number);
    const days = new Date(y, m, 0).getDate();
    const first = new Date(y, m - 1, 1).getDay();
    const offset = fromMonday ? (first + 6) % 7 : first;
    return { year: y, month: m, days, offset, rows: Math.ceil((offset + days) / 7) };
  }

  /* записи месяца по дням: день → записи, самая новая первой */
  function byDay(entries, key) {
    const out = new Map();
    entries
      .filter((e) => monthOf(e.date) === key)
      .sort((a, b) => (b.at || 0) - (a.at || 0))
      .forEach((e) => {
        const d = Number(e.date.slice(8, 10));
        if (!out.has(d)) out.set(d, []);
        out.get(d).push(e);
      });
    return out;
  }

  /* на каждый день месяца одна запись (самая новая), по порядку дней: для итога месяца и зина */
  function recap(entries, key) {
    return [...byDay(entries, key).entries()].sort((a, b) => a[0] - b[0]).map(([day, list]) => ({ day, entry: list[0] }));
  }

  /* настроения месяца: штамп и сколько раз, частые первыми */
  function moods(entries, key) {
    const count = new Map();
    entries.filter((e) => monthOf(e.date) === key && e.mood).forEach((e) => {
      const m = String(e.mood).trim().toLowerCase();
      if (m) count.set(m, (count.get(m) || 0) + 1);
    });
    return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }

  /* месяцы, где есть записи, новые первыми */
  function months(entries) {
    return [...new Set(entries.map((e) => monthOf(e.date)).filter((k) => /^\d{4}-\d{2}$/.test(k)))].sort().reverse();
  }

  /* Новая запись: если та же карточка уже сохранялась (тот же отпечаток), запись заменяется, а не повторяется. */
  function add(entries, entry, limit = 400) {
    const same = entry.sig ? entries.find((e) => e.sig === entry.sig) : null;
    const rest = entries.filter((e) => e !== same);
    return { list: [{ ...entry, id: same ? same.id : entry.id }, ...rest].slice(0, limit), replaced: same ? same.id : null, dropped: [...rest].slice(limit - 1).map((e) => e.id) };
  }

  window.Journal = { PROMPTS, promptFor, dayNumber, isoOf, monthOf, shiftMonth, monthGrid, byDay, recap, moods, months, add };
})();
