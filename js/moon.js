/* Фаза луны по дате. Считается формулой, без сети: от известного новолуния 6 января 2000 года
   прибавляется лунный месяц. Точности хватает, чтобы не ошибиться с фазой на день. */
(function () {
  const SYNODIC = 29.530588853;
  /* новолуние 2000-01-06 18:14 UTC, в миллисекундах */
  const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
  const DAY = 86400000;
  const NAMES = ['Новолуние', 'Растущий серп', 'Первая четверть', 'Растущая луна', 'Полнолуние', 'Убывающая луна', 'Последняя четверть', 'Убывающий серп'];

  /* дата 'YYYY-MM-DD' (берём полдень) или Date; неверная дата — null */
  function toTime(date) {
    if (date instanceof Date) return isNaN(date) ? null : date.getTime();
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date || ''));
    if (!m) return null;
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
  }

  /* возраст луны в днях от новолуния, от 0 до 29.53 */
  function age(date) {
    const time = toTime(date);
    if (time == null) return null;
    const days = (time - NEW_MOON) / DAY;
    return ((days % SYNODIC) + SYNODIC) % SYNODIC;
  }

  /* всё о фазе: доля цикла (0 новолуние, 0.5 полнолуние), освещённость, номер из восьми и название */
  function phase(date) {
    const a = age(date);
    if (a == null) return null;
    const p = a / SYNODIC;
    const index = Math.floor(p * 8 + 0.5) % 8;
    return { age: a, p, lit: (1 - Math.cos(2 * Math.PI * p)) / 2, index, name: NAMES[index], waxing: p < 0.5 };
  }

  /* Луна кружком: тёмная часть полупрозрачная, светлая цветом light. Растущая светится справа. */
  function draw(ctx, cx, cy, r, p, light = '#f6f1dc', dark = 'rgba(0,0,0,.28)') {
    const k = Math.cos(2 * Math.PI * p);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = dark;
    ctx.fill();
    if (p >= 0.5) ctx.scale(-1, 1);
    /* светлая половина и линия терминатора: эллипс, выпуклый к свету у серпа и в тень у растущей луны */
    if (Math.abs(k) < 0.999 || k < 0) {
      ctx.beginPath();
      ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false);
      const rx = Math.abs(k) * r;
      if (k > 0) ctx.ellipse(0, 0, rx, r, 0, Math.PI / 2, -Math.PI / 2, true);
      else ctx.ellipse(0, 0, rx, r, 0, Math.PI / 2, Math.PI * 1.5, false);
      ctx.closePath();
      ctx.fillStyle = light;
      ctx.fill();
    }
    ctx.restore();
  }

  window.Moon = { SYNODIC, NAMES, age, phase, draw };
})();
