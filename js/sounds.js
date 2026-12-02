/* Звуки для ролика: короткие эффекты (собираются кодом, файлов не нужно), «Мои звуки» из видео и аудиофайлов,
   обрезка и громкость звука, запись в WAV. Чистые функции (wav, cut, peaks) проверяются тестами без браузера.
   «Мои звуки» общие для всех роликов: список в памяти браузера под ключом 'sounds', файлы — 'snd-<номер>'. */
(function (root) {
  /* ---------- звуковые эффекты: рецепты для OfflineAudioContext ---------- */
  const noise = (c, sec) => {
    const b = c.createBuffer(1, Math.ceil(c.sampleRate * sec), c.sampleRate);
    const d = b.getChannelData(0);
    let s = 7;
    for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = (s / 2147483647) * 2 - 1; }
    const src = c.createBufferSource();
    src.buffer = b;
    return src;
  };
  const env = (c, g, at, peak, attack, release) => {
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + attack + release);
  };
  const tone = (c, type, f0, f1, at, dur, peak, out) => {
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, at);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, at + dur);
    const g = c.createGain();
    env(c, g, at, peak, 0.005, dur);
    o.connect(g).connect(out);
    o.start(at);
    o.stop(at + dur + 0.05);
  };
  const SFX = [
    { id: 'whoosh', name: 'Вжух', sec: 0.7, make(c, out) {
      const n = noise(c, 0.7);
      const f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = 1.2;
      f.frequency.setValueAtTime(300, 0);
      f.frequency.exponentialRampToValueAtTime(3500, 0.35);
      f.frequency.exponentialRampToValueAtTime(600, 0.7);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, 0);
      g.gain.exponentialRampToValueAtTime(0.9, 0.3);
      g.gain.exponentialRampToValueAtTime(0.0001, 0.68);
      n.connect(f).connect(g).connect(out);
      n.start(0);
    } },
    { id: 'shutter', name: 'Затвор', sec: 0.25, make(c, out) {
      [0, 0.07].forEach((at) => {
        const n = noise(c, 0.06);
        const f = c.createBiquadFilter();
        f.type = 'highpass';
        f.frequency.value = 2500;
        const g = c.createGain();
        env(c, g, at, 0.9, 0.002, 0.05);
        n.connect(f).connect(g).connect(out);
        n.start(at);
      });
    } },
    { id: 'pop', name: 'Поп', sec: 0.2, make(c, out) { tone(c, 'sine', 900, 180, 0, 0.12, 0.9, out); } },
    { id: 'ding', name: 'Дзынь', sec: 1.2, make(c, out) {
      [[1318, 0.6], [2637, 0.25], [3951, 0.12]].forEach(([f, v]) => tone(c, 'sine', f, f, 0, 1.1, v, out));
    } },
    { id: 'sparkle', name: 'Блеск', sec: 0.9, make(c, out) {
      [1568, 2093, 2637, 3136, 4186].forEach((f, k) => tone(c, 'triangle', f, f, k * 0.07, 0.35, 0.35, out));
    } },
    { id: 'boom', name: 'Бум', sec: 1.0, make(c, out) {
      tone(c, 'sine', 120, 38, 0, 0.9, 1, out);
      const n = noise(c, 0.15);
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 400;
      const g = c.createGain();
      env(c, g, 0, 0.5, 0.003, 0.12);
      n.connect(f).connect(g).connect(out);
      n.start(0);
    } },
    { id: 'blip', name: 'Уведомление', sec: 0.35, make(c, out) {
      tone(c, 'sine', 880, 880, 0, 0.12, 0.6, out);
      tone(c, 'sine', 1320, 1320, 0.12, 0.18, 0.6, out);
    } },
    { id: 'typing', name: 'Печать', sec: 1.0, make(c, out) {
      [0, 0.11, 0.19, 0.33, 0.42, 0.57, 0.66, 0.8].forEach((at) => {
        const n = noise(c, 0.03);
        const f = c.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = 3000;
        const g = c.createGain();
        env(c, g, at, 0.7, 0.001, 0.025);
        n.connect(f).connect(g).connect(out);
        n.start(at);
      });
    } },
    { id: 'swipe', name: 'Свайп', sec: 0.35, make(c, out) { tone(c, 'sine', 300, 1400, 0, 0.25, 0.4, out); } },
    { id: 'drop', name: 'Падение', sec: 0.6, make(c, out) { tone(c, 'triangle', 1400, 120, 0, 0.5, 0.5, out); } },
  ];

  const SR = 44100;
  /* эффект → { channels: [Float32Array], sampleRate } */
  async function renderSfx(id) {
    const fx = SFX.find((x) => x.id === id);
    if (!fx) return null;
    const c = new OfflineAudioContext(1, Math.ceil(SR * fx.sec), SR);
    const out = c.createGain();
    out.gain.value = 0.8;
    out.connect(c.destination);
    fx.make(c, out);
    const buf = await c.startRendering();
    return { channels: [buf.getChannelData(0)], sampleRate: buf.sampleRate };
  }

  /* ---------- чистые помощники ---------- */
  /* звук из AudioBuffer (или похожего объекта) */
  function fromBuffer(buf) {
    const channels = [];
    for (let k = 0; k < Math.min(2, buf.numberOfChannels); k++) channels.push(buf.getChannelData(k));
    return { channels, sampleRate: buf.sampleRate };
  }

  /* Кусок звука с from до to (секунды), громкость gain (1 — как было), плавное начало и конец (секунды).
     Громче исходного звук не обрезается щелчками: значения ограничиваются от -1 до 1. */
  function cut(sound, { from = 0, to = Infinity, gain = 1, fadeIn = 0, fadeOut = 0 } = {}) {
    const sr = sound.sampleRate;
    const len = sound.channels[0].length;
    const a = Math.max(0, Math.min(len, Math.round(from * sr)));
    const b = Math.max(a, Math.min(len, Math.round(Math.min(to, len / sr) * sr)));
    const n = b - a;
    const fi = Math.min(n, Math.round(fadeIn * sr));
    const fo = Math.min(n, Math.round(fadeOut * sr));
    const channels = sound.channels.map((ch) => {
      const out = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        let k = gain;
        if (i < fi) k *= i / fi;
        if (i >= n - fo) k *= (n - 1 - i) / Math.max(1, fo);
        out[i] = Math.max(-1, Math.min(1, ch[a + i] * k));
      }
      return out;
    });
    return { channels, sampleRate: sr };
  }

  const duration = (sound) => sound.channels[0].length / sound.sampleRate;

  /* WAV 16 бит: открывается везде, включая «Файлы» на айфоне */
  function wav(sound) {
    const ch = sound.channels.length;
    const n = sound.channels[0].length;
    const bytes = new Uint8Array(44 + n * ch * 2);
    const v = new DataView(bytes.buffer);
    const str = (o, s) => { for (let i = 0; i < s.length; i++) bytes[o + i] = s.charCodeAt(i); };
    str(0, 'RIFF');
    v.setUint32(4, 36 + n * ch * 2, true);
    str(8, 'WAVE');
    str(12, 'fmt ');
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, ch, true);
    v.setUint32(24, sound.sampleRate, true);
    v.setUint32(28, sound.sampleRate * ch * 2, true);
    v.setUint16(32, ch * 2, true);
    v.setUint16(34, 16, true);
    str(36, 'data');
    v.setUint32(40, n * ch * 2, true);
    let o = 44;
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < ch; k++) {
        const s = Math.max(-1, Math.min(1, sound.channels[k][i]));
        v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
        o += 2;
      }
    }
    return bytes;
  }

  /* волна для рисования: n столбиков, в каждом пик громкости от 0 до 1 */
  function peaks(sound, n) {
    const d = sound.channels[0];
    const step = Math.max(1, Math.floor(d.length / n));
    const out = [];
    for (let k = 0; k < n; k++) {
      let m = 0;
      for (let i = k * step, e = Math.min(d.length, (k + 1) * step); i < e; i++) m = Math.max(m, Math.abs(d[i]));
      out.push(m);
    }
    return out;
  }

  /* ---------- «Мои звуки» ---------- */
  const Store = () => root.Store;
  async function list() {
    const l = Store() && (await Store().get('sounds'));
    return Array.isArray(l) ? l : [];
  }
  async function save(blob, name, dur) {
    const id = `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
    if (!(await Store().set(`snd-${id}`, blob))) return null;
    const item = { id, name: name || 'Звук', dur: Math.round(dur * 1000), at: Date.now() };
    await Store().set('sounds', [item, ...(await list())]);
    return item;
  }
  async function remove(id) {
    await Store().del(`snd-${id}`);
    await Store().set('sounds', (await list()).filter((x) => x.id !== id));
  }
  const blobOf = (id) => Store().get(`snd-${id}`);

  root.Sounds = { SFX, renderSfx, fromBuffer, cut, duration, wav, peaks, list, save, remove, blobOf };
})(typeof window !== 'undefined' ? window : globalThis);
