/* Petasia sound: every effect and the music are synthesised with Web Audio, so there are no audio files to download. */
(function (G) {
  'use strict';
  const PT = (G.PT = G.PT || {});
  const A = (PT.audio = { sfxOn: true, musicOn: true, mood: 'calm' });
  let ctx = null, master = null, sfxBus = null, musBus = null, noiseBuf = null;
  const last = {};

  function ensure() {
    if (ctx) return ctx;
    const AC = G.AudioContext || G.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createDynamicsCompressor(); master.threshold.value = -14; master.ratio.value = 6; master.connect(ctx.destination);
      sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
      musBus = ctx.createGain(); musBus.gain.value = 0.0001; musBus.connect(master);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ctx = null; }
    return ctx;
  }
  // Browsers only allow sound after a tap or key press.
  A.unlock = function () {
    if (!A.sfxOn && !A.musicOn) return;
    if (!ensure()) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    A.setMusic(A.musicOn);
  };
  const ready = () => ctx && ctx.state === 'running';

  // One note. o: f (Hz), to (glide target), d (seconds), type, v (volume), at (delay), a (attack), bus
  function tone(o) {
    const t = ctx.currentTime + (o.at || 0), d = o.d || 0.12, osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + d);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.v || 0.1, t + (o.a || 0.006));
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    osc.connect(g); g.connect(o.bus || sfxBus);
    osc.start(t); osc.stop(t + d + 0.03);
  }
  // Filtered noise burst. o: d, v, f (filter Hz), to (filter glide), q, type (filter type), at
  function noise(o) {
    const t = ctx.currentTime + (o.at || 0), d = o.d || 0.1, src = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuf; src.loop = true;
    fl.type = o.type || 'bandpass'; fl.Q.value = o.q || 1;
    fl.frequency.setValueAtTime(o.f || 1200, t);
    if (o.to) fl.frequency.exponentialRampToValueAtTime(o.to, t + d);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.v || 0.1, t + (o.a || 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    src.connect(fl); fl.connect(g); g.connect(o.bus || sfxBus);
    src.start(t, Math.random() * 0.5); src.stop(t + d + 0.03);
  }
  const N = (semi) => 440 * Math.pow(2, semi / 12); // semitones from A4
  const arp = (notes, step, o) => notes.forEach((n, i) => tone(Object.assign({ f: N(n), at: i * step }, o)));
  const jit = (x, by) => x * (1 + (Math.random() - 0.5) * (by || 0.12));

  // name → [minimum gap in seconds, function]
  const S = {
    hit:      [0.05, () => { noise({ d: 0.07, v: 0.16, f: jit(900), to: 300, q: 0.8 }); tone({ f: jit(170), to: 70, d: 0.08, type: 'triangle', v: 0.16 }); }],
    slash:    [0.06, () => { noise({ d: 0.11, v: 0.13, f: jit(2600), to: 700, q: 1.6 }); tone({ f: jit(150), to: 60, d: 0.07, type: 'triangle', v: 0.1, at: 0.03 }); }],
    shot:     [0.07, () => { tone({ f: jit(900), to: 320, d: 0.09, type: 'triangle', v: 0.07 }); noise({ d: 0.05, v: 0.05, f: 4000, type: 'highpass' }); }],
    magic:    [0.08, () => { tone({ f: jit(660), to: 1500, d: 0.16, type: 'sine', v: 0.07 }); tone({ f: jit(990), to: 2200, d: 0.14, type: 'sine', v: 0.035, at: 0.03 }); }],
    crit:     [0.07, () => { noise({ d: 0.14, v: 0.2, f: 3200, to: 500, q: 1.2 }); tone({ f: 220, to: 55, d: 0.16, type: 'sawtooth', v: 0.12 }); tone({ f: N(19), d: 0.16, type: 'triangle', v: 0.07, at: 0.02 }); }],
    tap:      [0.04, () => { tone({ f: jit(520), to: 760, d: 0.06, type: 'triangle', v: 0.1 }); noise({ d: 0.04, v: 0.07, f: 1800 }); }],
    die:      [0.06, () => { tone({ f: jit(420), to: 90, d: 0.16, type: 'square', v: 0.055 }); noise({ d: 0.16, v: 0.1, f: 700, to: 200, q: 0.7 }); }],
    coin:     [0.07, () => { tone({ f: N(14), d: 0.07, type: 'triangle', v: 0.07 }); tone({ f: N(19), d: 0.16, type: 'triangle', v: 0.07, at: 0.06 }); }],
    hurt:     [0.12, () => { tone({ f: jit(240), to: 150, d: 0.1, type: 'square', v: 0.045 }); }],
    homeHit:  [0.15, () => { tone({ f: 95, to: 45, d: 0.2, type: 'sine', v: 0.22 }); noise({ d: 0.12, v: 0.1, f: 350, type: 'lowpass' }); tone({ f: N(22), d: 0.2, type: 'sine', v: 0.03 }); }],
    cannon:   [0.2,  () => { tone({ f: 130, to: 38, d: 0.26, type: 'sine', v: 0.24 }); noise({ d: 0.2, v: 0.14, f: 900, to: 150, type: 'lowpass' }); }],
    down:     [0.3,  () => { arp([3, 0, -4], 0.09, { d: 0.16, type: 'triangle', v: 0.08 }); }],
    revive:   [0.3,  () => { arp([-2, 3, 7, 10], 0.06, { d: 0.14, type: 'sine', v: 0.08 }); }],
    heal:     [0.4,  () => { tone({ f: N(10), d: 0.12, type: 'sine', v: 0.04 }); tone({ f: N(15), d: 0.18, type: 'sine', v: 0.04, at: 0.07 }); }],
    skill:    [0.12, () => { tone({ f: 260, to: 1040, d: 0.22, type: 'sawtooth', v: 0.05 }); noise({ d: 0.26, v: 0.08, f: 600, to: 5000, q: 2 }); tone({ f: N(15), d: 0.28, type: 'triangle', v: 0.07, at: 0.16 }); }],
    boss:     [1,    () => { tone({ f: 55, to: 49, d: 1.2, type: 'sawtooth', v: 0.14, a: 0.1 }); tone({ f: 110, to: 98, d: 1.2, type: 'square', v: 0.05, a: 0.1 }); arp([-12, -11, -12, -6], 0.22, { d: 0.3, type: 'sawtooth', v: 0.08 }); noise({ d: 1, v: 0.07, f: 200, to: 80, type: 'lowpass', a: 0.2 }); }],
    alpha:    [1,    () => { arp([-5, -2, -5, 1], 0.12, { d: 0.2, type: 'square', v: 0.05 }); }],
    bossDie:  [0.5,  () => { noise({ d: 0.7, v: 0.22, f: 1400, to: 90, type: 'lowpass' }); tone({ f: 160, to: 30, d: 0.6, type: 'sine', v: 0.24 }); arp([3, 7, 10, 15, 19], 0.09, { d: 0.32, type: 'triangle', v: 0.09, at: 0.35 }); }],
    clear:    [0.3,  () => { arp([3, 7, 10, 15], 0.075, { d: 0.2, type: 'triangle', v: 0.08 }); }],
    victory:  [0.5,  () => { arp([3, 3, 3, 7, 5, 7, 10, 15], 0.11, { d: 0.26, type: 'triangle', v: 0.09 }); arp([-9, -9, -9, -5, -7, -5, -2, 3], 0.11, { d: 0.26, type: 'square', v: 0.03 }); }],
    fail:     [0.5,  () => { arp([3, 2, -2, -9], 0.16, { d: 0.34, type: 'sawtooth', v: 0.06 }); tone({ f: 70, to: 40, d: 0.7, type: 'sine', v: 0.16, at: 0.4 }); }],
    feed:     [0.05, () => { noise({ d: 0.05, v: 0.1, f: 1500, q: 3 }); noise({ d: 0.05, v: 0.1, f: 1100, q: 3, at: 0.09 }); tone({ f: N(7), d: 0.12, type: 'sine', v: 0.06, at: 0.16 }); }],
    levelup:  [0.1,  () => { arp([3, 7, 10, 15, 19], 0.055, { d: 0.18, type: 'triangle', v: 0.08 }); }],
    buy:      [0.05, () => { tone({ f: N(10), d: 0.07, type: 'square', v: 0.035 }); tone({ f: N(17), d: 0.14, type: 'triangle', v: 0.08, at: 0.05 }); noise({ d: 0.05, v: 0.05, f: 5000, type: 'highpass', at: 0.05 }); }],
    build:    [0.05, () => { for (let i = 0; i < 3; i++) { noise({ d: 0.05, v: 0.14, f: 1900, q: 4, at: i * 0.11 }); tone({ f: 300, to: 180, d: 0.05, type: 'square', v: 0.05, at: i * 0.11 }); } tone({ f: N(15), d: 0.2, type: 'triangle', v: 0.07, at: 0.36 }); }],
    equip:    [0.05, () => { noise({ d: 0.09, v: 0.12, f: 5200, q: 6 }); tone({ f: 2100, d: 0.2, type: 'sine', v: 0.04 }); tone({ f: 3150, d: 0.14, type: 'sine', v: 0.025 }); tone({ f: 190, to: 110, d: 0.08, type: 'triangle', v: 0.1 }); }],
    salvage:  [0.05, () => { noise({ d: 0.16, v: 0.1, f: 3000, to: 600, q: 2 }); tone({ f: N(12), d: 0.1, type: 'triangle', v: 0.06, at: 0.1 }); }],
    click:    [0.03, () => { tone({ f: 620, to: 420, d: 0.045, type: 'triangle', v: 0.07 }); }],
    tab:      [0.03, () => { tone({ f: 420, to: 640, d: 0.05, type: 'triangle', v: 0.07 }); noise({ d: 0.03, v: 0.03, f: 3000 }); }],
    open:     [0.05, () => { tone({ f: 330, to: 660, d: 0.1, type: 'sine', v: 0.06 }); }],
    close:    [0.05, () => { tone({ f: 520, to: 300, d: 0.08, type: 'sine', v: 0.05 }); }],
    deny:     [0.15, () => { tone({ f: 170, d: 0.09, type: 'square', v: 0.045 }); tone({ f: 130, d: 0.14, type: 'square', v: 0.045, at: 0.1 }); }],
    moth:     [0.2,  () => { arp([15, 19, 22, 27, 31], 0.05, { d: 0.22, type: 'sine', v: 0.07 }); }],
    quest:    [0.2,  () => { arp([7, 10, 15, 19, 22], 0.07, { d: 0.22, type: 'triangle', v: 0.08 }); }],
    adopt:    [0.3,  () => { arp([3, 7, 10, 7, 10, 15, 19], 0.08, { d: 0.24, type: 'triangle', v: 0.08 }); arp([27, 31], 0.1, { d: 0.4, type: 'sine', v: 0.04, at: 0.5 }); }],
    move:     [0.5,  () => { arp([-2, 3, 7, 10, 15, 10, 15, 19, 22], 0.1, { d: 0.3, type: 'triangle', v: 0.09 }); arp([-14, -9, -14, -9], 0.22, { d: 0.3, type: 'square', v: 0.035 }); }],
  };
  // Loot chime: brighter and longer the rarer the item.
  S.loot = [0.15, (r) => { r = Math.max(0, Math.min(5, r | 0)); arp([3, 7, 10, 15, 19, 22, 27].slice(0, 2 + r), 0.06, { d: 0.2 + r * 0.05, type: r >= 3 ? 'triangle' : 'sine', v: 0.07 }); if (r >= 4) noise({ d: 0.6, v: 0.04, f: 6000, type: 'highpass', at: 0.2 }); }];

  A.play = function (name, arg) {
    if (!A.sfxOn || !ready() || G.document && G.document.hidden) return;
    const s = S[name]; if (!s) return;
    const now = ctx.currentTime;
    if (now - (last[name] || -9) < s[0]) return;
    last[name] = now;
    try { s[1](arg); } catch (e) { A.lastError = e; /* audio is never worth a crash */ }
  };
  A.names = Object.keys(S);

  // ── Music: a small looping tune. "calm" for normal stages, "boss" for boss fights. ──
  const TUNES = {
    calm: { bpm: 96, chords: [[-9, -2, 3], [-14, -5, 0], [-12, -5, 3], [-7, -2, 5]], lead: [15, 0, 10, 12, 15, 0, 19, 0, 17, 0, 12, 15, 17, 0, 12, 0, 15, 0, 10, 12, 15, 0, 22, 0, 19, 17, 15, 0, 12, 0, 10, 0], wave: 'triangle' },
    boss: { bpm: 132, chords: [[-12, -5, 0], [-12, -5, 0], [-16, -9, -4], [-14, -7, -2]], lead: [12, 0, 12, 15, 0, 12, 19, 0, 17, 0, 15, 0, 12, 0, 10, 0, 12, 0, 12, 15, 0, 12, 20, 0, 19, 0, 17, 15, 12, 0, 15, 0], wave: 'square' },
  };
  let timer = null, step = 0, nextT = 0;
  function schedule() {
    if (!ready()) return;
    const T = TUNES[A.mood] || TUNES.calm, sp = 60 / T.bpm / 2; // eighth notes
    if (nextT < ctx.currentTime) nextT = ctx.currentTime + 0.05;
    while (nextT < ctx.currentTime + 0.35) {
      const at = nextT - ctx.currentTime, bar = Math.floor(step / 8) % 4, ch = T.chords[bar], i = step % 8;
      if (i === 0) for (const n of ch) tone({ f: N(n), d: sp * 8, type: 'sine', v: 0.05, a: 0.25, at, bus: musBus });
      if (i % 4 === 0 || (A.mood === 'boss' && i % 2 === 0)) tone({ f: N(ch[0] - 12), d: sp * 1.6, type: 'triangle', v: 0.12, at, bus: musBus });
      if (i % 2 === 1) tone({ f: N(ch[(i >> 1) % 3] + 12), d: sp * 0.9, type: 'sine', v: 0.03, at, bus: musBus });
      const n = T.lead[step % T.lead.length];
      if (n) tone({ f: N(n), d: sp * 1.7, type: T.wave, v: A.mood === 'boss' ? 0.028 : 0.05, at, bus: musBus });
      if (A.mood === 'boss') { if (i % 4 === 0) tone({ f: 120, to: 40, d: 0.12, type: 'sine', v: 0.16, at, bus: musBus }); if (i % 4 === 2) noise({ d: 0.07, v: 0.05, f: 2500, at, bus: musBus }); }
      step++; nextT += sp;
    }
  }
  A.setMusic = function (on) {
    A.musicOn = !!on;
    if (!ctx) return;
    const want = A.musicOn && !(G.document && G.document.hidden);
    musBus.gain.cancelScheduledValues(ctx.currentTime);
    musBus.gain.setTargetAtTime(want ? 0.5 : 0.0001, ctx.currentTime, 0.25);
    if (want && !timer) { nextT = 0; timer = setInterval(schedule, 100); }
    if (!want && timer) { clearInterval(timer); timer = null; }
  };
  A.setMood = function (m) { if (m !== A.mood && TUNES[m]) { A.mood = m; step = 0; } };
  if (G.document && G.document.addEventListener) G.document.addEventListener('visibilitychange', () => { if (ctx) A.setMusic(A.musicOn); });
})(typeof globalThis !== 'undefined' ? globalThis : this);
