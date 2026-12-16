/*
 * Petasia — all art is drawn in code on a canvas (no image files).
 * drawPet / drawEnemy draw at the current origin = the character's feet. Pets face right, enemies face left.
 */
(function (G) {
  'use strict';
  const PT = G.PT;
  const A = (PT.art = {});
  const INK = '#2a1a33';
  const TAU = Math.PI * 2;

  // ───────────────────────── helpers ─────────────────────────
  // Big shapes are filled with a soft light-to-dark gradient instead of a flat colour, so characters look rounded.
  const tones = {};
  function tone(hex) { return tones[hex] || (tones[hex] = [shade(hex, 0.3), shade(hex, -0.26), shade(hex, 0.16), shade(hex, -0.18)]); }
  const isHex = (f) => typeof f === 'string' && f.length === 7 && f.charCodeAt(0) === 35;
  function ball(c, fill, x, y, rx, ry) {
    if (!isHex(fill) || rx < 7 || ry < 5) return fill;
    const tn = tone(fill), g = c.createRadialGradient(x - rx * 0.32, y - ry * 0.4, Math.min(rx, ry) * 0.08, x, y, Math.max(rx, ry) * 1.12);
    g.addColorStop(0, tn[0]); g.addColorStop(0.5, fill); g.addColorStop(1, tn[1]);
    return g;
  }
  function slab(c, fill, x, y, w, h) {
    if (!isHex(fill) || w < 12 || h < 9) return fill;
    const tn = tone(fill), g = c.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, tn[2]); g.addColorStop(0.45, fill); g.addColorStop(1, tn[3]);
    return g;
  }
  function ell(c, x, y, rx, ry, fill, stroke, rot) {
    c.beginPath(); c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot || 0, 0, TAU);
    if (fill) { c.fillStyle = ball(c, fill, x, y, rx, ry); c.fill(); }
    if (stroke !== false) { c.strokeStyle = stroke || INK; c.stroke(); }
  }
  function poly(c, pts, fill, stroke) {
    c.beginPath(); c.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke !== false) { c.strokeStyle = stroke || INK; c.stroke(); }
  }
  function rr(c, x, y, w, h, r, fill, stroke) {
    c.beginPath();
    if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h);
    if (fill) { c.fillStyle = slab(c, fill, x, y, w, h); c.fill(); }
    if (stroke !== false) { c.strokeStyle = stroke || INK; c.stroke(); }
  }
  function line(c, x1, y1, x2, y2, col, w) {
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2);
    c.strokeStyle = col || INK; if (w) c.lineWidth = w; c.stroke();
  }
  function shade(hex, f) { // f < 0 darker, f > 0 lighter
    const n = parseInt(hex.slice(1), 16);
    let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    const t = f < 0 ? 0 : 255, p = Math.abs(f);
    r = Math.round(r + (t - r) * p); g = Math.round(g + (t - g) * p); b = Math.round(b + (t - b) * p);
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }
  A.shade = shade;
  function mix(h1, h2, p) {
    const x = parseInt(h1.slice(1), 16), y = parseInt(h2.slice(1), 16);
    const ch = (s) => Math.round(((x >> s) & 255) + (((y >> s) & 255) - ((x >> s) & 255)) * p);
    return '#' + ((1 << 24) + (ch(16) << 16) + (ch(8) << 8) + ch(0)).toString(16).slice(1);
  }
  const rgba = (hex, al) => { const n = parseInt(hex.slice(1), 16); return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + al + ')'; };

  // ───────────────────────── lit sprites ─────────────────────────
  // Draws a character through an off-screen canvas so it can be lit as one object: light from above, shade toward
  // the feet, a warm rim from the hearth side, a soft dark halo that lifts it off the background and a soft ground shadow.
  // fn(ctx) draws the character with its feet at the origin. o: { fly, aura (colour), gloom, t, flat }
  let scr = null, sx = null;
  A.lit = function (c, size, fn, o) {
    o = o || {}; size = size || 1;
    const m = c.getTransform ? c.getTransform() : null, ok = m && typeof m.a === 'number' && isFinite(m.a) && m.a > 0 && !m.b && G.document;
    // ground shadow
    c.save(); c.translate(0, o.fly ? 45 * size : 1); c.scale(1, 0.24);
    const sg = c.createRadialGradient(0, 0, 2, 0, 0, 34 * size); sg.addColorStop(0, 'rgba(14,4,34,.55)'); sg.addColorStop(0.6, 'rgba(14,4,34,.28)'); sg.addColorStop(1, 'rgba(14,4,34,0)');
    c.fillStyle = sg; c.beginPath(); c.arc(0, 0, 34 * size, 0, TAU); c.fill(); c.restore();
    const t = o.t || 0;
    if (o.aura) { // elite and boss glow, with slow turning rays for bosses
      c.save(); c.globalCompositeOperation = 'lighter'; c.translate(0, -28 * size);
      const R = (o.rays ? 70 : 52) * size * (1 + Math.sin(t * 3) * 0.06), ag = c.createRadialGradient(0, 0, 4, 0, 0, R);
      ag.addColorStop(0, rgba(o.aura, 0.55)); ag.addColorStop(0.5, rgba(o.aura, 0.2)); ag.addColorStop(1, rgba(o.aura, 0));
      c.fillStyle = ag; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill();
      if (o.rays) { c.rotate(t * 0.5); c.fillStyle = rgba(o.aura, 0.13); for (let i = 0; i < 8; i++) { c.rotate(TAU / 8); c.beginPath(); c.moveTo(0, 0); c.lineTo(-13 * size, -R * 1.35); c.lineTo(13 * size, -R * 1.35); c.fill(); } }
      c.restore();
    }
    if (o.gloom) { // wisps of gloom curl off every Gloomling
      for (let i = 0; i < 4; i++) {
        const p = (t * 0.55 + i / 4) % 1, wx = Math.sin(i * 2.1 + t * 1.3) * 16 * size, wy = -6 * size - p * 46 * size;
        c.globalAlpha = (1 - p) * 0.34; c.fillStyle = '#4a1f7a';
        c.beginPath(); c.arc(wx, wy, (7 + i * 2) * size * (1 - p * 0.45), 0, TAU); c.fill();
      }
      c.globalAlpha = 1;
    }
    if (!ok || o.flat) { fn(c); return; }
    const k = m.a, L = 150 * size, U = 220 * size, D = 50 * size, w = Math.ceil(2 * L * k), h = Math.ceil((U + D) * k);
    if (!scr) { scr = G.document.createElement('canvas'); scr.width = 512; scr.height = 512; sx = scr.getContext('2d'); }
    if (scr.width < w || scr.height < h) { scr.width = Math.max(scr.width, w); scr.height = Math.max(scr.height, h); }
    sx.setTransform(1, 0, 0, 1, 0, 0); sx.globalCompositeOperation = 'source-over'; sx.globalAlpha = 1; sx.clearRect(0, 0, w, h);
    sx.setTransform(k, 0, 0, k, L * k, U * k);
    fn(sx);
    sx.setTransform(k, 0, 0, k, L * k, U * k); sx.globalAlpha = 1; sx.globalCompositeOperation = 'source-atop';
    const hgt = 118 * size, lg = sx.createLinearGradient(0, -hgt, 0, 8 * size);
    lg.addColorStop(0, 'rgba(255,248,220,.2)'); lg.addColorStop(0.42, 'rgba(255,255,255,0)'); lg.addColorStop(0.72, 'rgba(46,16,84,.1)'); lg.addColorStop(1, 'rgba(46,16,84,.42)');
    sx.fillStyle = lg; sx.fillRect(-L, -U, 2 * L, U + D);
    const rg = sx.createLinearGradient(-44 * size, 0, 6 * size, 0);
    rg.addColorStop(0, 'rgba(255,176,84,.3)'); rg.addColorStop(1, 'rgba(255,176,84,0)');
    sx.fillStyle = rg; sx.fillRect(-L, -U, 2 * L, U + D);
    sx.globalCompositeOperation = 'source-over';
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
    c.shadowColor = 'rgba(20,6,44,.62)'; c.shadowBlur = 5 * k; c.shadowOffsetY = 1.5 * k;
    c.drawImage(scr, 0, 0, w, h, Math.round(m.e - L * k), Math.round(m.f - U * k), w, h);
    c.restore();
  };
  function star(c, x, y, r, fill) {
    c.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
    c.closePath(); c.fillStyle = fill; c.fill();
  }
  function setup(c) { c.lineWidth = 2.4; c.lineJoin = 'round'; c.lineCap = 'round'; }

  // ───────────────────────── PETS ─────────────────────────
  // o: { species, variant, armor (rarity or -1), weapon (rarity or -1), t, attack (0..1), dead, hurt }
  A.drawPet = function (c, o) {
    const sp = PT.SPECIES[o.species], v = sp.variants[o.variant] || sp.variants[0], cls = sp.cls;
    const t = o.t || 0, bob = Math.sin(t * 3.2) * 1.6, atk = o.attack || 0;
    c.save(); setup(c);
    if (o.scale) c.scale(o.scale, o.scale);
    if (o.face < 0) c.scale(-1, 1);
    const evo = o.evo || 0;
    if (evo) c.scale(1 + evo * 0.05, 1 + evo * 0.05); // evolved pets stand taller
    const gear = o.gear || {}, AR = gear.armor, cloak = AR && AR.n === 'Cloak';
    // shadow
    if (!o.lit) { c.globalAlpha = 0.22; ell(c, 0, 1, 24, 6, '#000', false); c.globalAlpha = 1; }
    if (o.dead) { c.translate(0, -8); c.rotate(-Math.PI / 2.2); c.globalAlpha = 0.75; }
    const fur = v.fur, belly = v.belly, dark = shade(fur, -0.22);
    const U = 7, gold = '#f0b93a', alive = !o.dead;
    c.translate(0, -U);

    if (evo >= 3 && alive) { // a legend's sunburst and wings of light, behind everything
      c.save(); c.globalCompositeOperation = 'lighter'; c.translate(0, -56 + bob);
      for (let i = 0; i < 12; i++) { const an = t * 0.5 + i * TAU / 12, len = 52 + Math.sin(t * 3 + i * 1.7) * 9; c.beginPath(); c.moveTo(Math.cos(an - 0.08) * 16, Math.sin(an - 0.08) * 16); c.lineTo(Math.cos(an) * len, Math.sin(an) * len); c.lineTo(Math.cos(an + 0.08) * 16, Math.sin(an + 0.08) * 16); c.fillStyle = 'rgba(255,216,74,.2)'; c.fill(); }
      c.restore();
      for (const sx of [-1, 1]) {
        c.save(); c.translate(sx * 9 - 3, -47 + bob); c.scale(sx, 1); c.rotate(-0.3 + Math.sin(t * 2.2) * 0.09);
        for (let k = 0; k < 4; k++) { c.save(); c.rotate(-0.55 + k * 0.34); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(22, -13, 42 - k * 6, -4 + k); c.quadraticCurveTo(20, 5, 0, 6); c.closePath(); c.fillStyle = k % 2 ? 'rgba(255,246,200,.88)' : 'rgba(255,216,74,.88)'; c.fill(); c.lineWidth = 1.2; c.strokeStyle = '#d98a12'; c.stroke(); c.restore(); }
        c.restore();
      }
      c.lineWidth = 2.4; c.strokeStyle = INK;
    }

    // cape (behind everything)
    const wave = Math.sin(t * 4) * 4;
    const cw = (cloak ? 9 : 0) + evo * 3; // evolved pets wear a longer, fuller cape
    c.beginPath(); c.moveTo(-8, -50 + bob); c.quadraticCurveTo(-30 - wave - cw, -34 + bob, -27 - wave * 1.4 - cw, -9 + cw * 0.6);
    c.lineTo(-10 + wave * 0.4, -12 + cw * 0.6); c.quadraticCurveTo(-10, -30 + bob, 2, -48 + bob); c.closePath();
    c.fillStyle = cloak ? PT.RARITIES[AR.r].color : v.cape; c.fill(); c.strokeStyle = INK; c.stroke();
    if (evo) { c.save(); c.lineWidth = 1.5; c.strokeStyle = '#ffd84a'; if (evo < 2) c.setLineDash([3, 3]); else { c.lineWidth = 3; c.lineJoin = 'round'; } c.stroke(); c.restore(); } // gold stitching, then a solid gold hem
    if (cloak) { c.beginPath(); c.moveTo(-24 - wave, -20); c.quadraticCurveTo(-16, -16, -11, -18); c.strokeStyle = shade(PT.RARITIES[AR.r].color, 0.5); c.stroke(); c.strokeStyle = INK; }

    tail(c, o.species, v, t, bob);
    if (o.species === 'turtle') ell(c, -9, -32 + bob, 19, 23, v.shell, INK);
    if (o.species === 'hedgehog') spikes(c, -8, -36 + bob, 24, v.spikes);

    // legs
    const step = o.walk ? Math.sin(t * 10) * 4 : 0;
    const legC = o.species === 'goldfish' ? '#8d99ae' : o.species === 'parrot' ? (v.beak || '#f2b233') : fur;
    for (const sx of [-8, 8]) {
      const lift = sx < 0 ? step : -step;
      const up = Math.max(0, lift), bare = o.species === 'goldfish' || o.species === 'parrot';
      rr(c, sx - 4.5, -18, 9, 21 + U - 7 - up, 3.5, legC);
      if (bare) ell(c, sx + 2, U - 2 - up, 7.5, 4.5, o.species === 'goldfish' ? '#6c757d' : shade(legC, -0.15));
      else {
        ell(c, sx + 2.5, U - 2.5 - up, 8.5, 4.4, '#4a2c15');
        rr(c, sx - 5.5, U - 12 - up, 11, 9.5, 2.5, '#6b4423');
        rr(c, sx - 6.2, U - 13.5 - up, 12.4, 3.4, 1.6, evo ? gold : shade(v.cape, -0.1));
      }
    }

    // back arm
    arm(c, -13, -45 + bob, -0.45 + Math.sin(t * 3) * 0.1, fur, evo ? gold : v.cape);

    // body
    if (o.species === 'goldfish') {
      rr(c, -16, -50 + bob, 32, 36, 10, '#adb5bd'); rr(c, -9, -40 + bob, 18, 12, 4, '#4cc9f0');
      ell(c, -4, -34 + bob, 2, 2, '#ffd166', false); ell(c, 3, -34 + bob, 2, 2, '#ef476f', false);
    } else {
      torso(c, bob, fur, belly);
    }
    if (AR) armor(c, AR, bob, t);
    if (evo >= 1 && !AR) { ell(c, 3, -38 + bob, evo >= 2 ? 6 : 4.6, evo >= 2 ? 6 : 4.6, gold); star(c, 3, -38 + bob, evo >= 2 ? 4.2 : 3.2, '#fff6c8'); } // crest on the chest
    if (evo >= 2) for (const sx of [-1, 1]) { // spiked pauldrons
      poly(c, [sx * 16, -54 + bob, sx * 25, -65 + bob - (evo - 2) * 4, sx * 22, -51 + bob], '#ffd84a');
      poly(c, [sx * 8, -52 + bob, sx * 17, -57 + bob, sx * 24, -52 + bob, sx * 22, -42 + bob, sx * 11, -44 + bob], gold);
      line(c, sx * 11, -49 + bob, sx * 21, -51 + bob, '#fff6c8', 1.6); c.lineWidth = 2.4;
      if (evo >= 3) ell(c, sx * 16.5, -47.5 + bob, 2.6, 2.6, '#ff3b6b');
    }
    // belt
    poly(c, [-6, -19 + bob, 7, -19 + bob, 6, -7 + bob, 0.5, -2 + bob, -5, -7 + bob], v.cape); // tabard
    if (evo) { c.lineWidth = 1.5; line(c, -4.4, -7.6 + bob, 0.5, -3.4 + bob, '#ffd84a', 1.5); line(c, 0.5, -3.4 + bob, 5.4, -7.6 + bob, '#ffd84a', 1.5); c.lineWidth = 2.4; }
    rr(c, -13.5, -23 + bob, 27, 5.5, 2.5, evo >= 2 ? gold : '#6b4423'); rr(c, -3.5, -24.5 + bob, 8, 8.5, 2, '#ffd166');
    if (evo) ell(c, 0.5, -20.2 + bob, 2.2, 2.2, evo >= 3 ? '#ff3b6b' : '#7cc4ff', false);

    // head
    c.save(); c.translate(1, -68 + bob * 1.4); c.rotate(Math.sin(t * 2.1) * 0.03 - atk * 0.08); c.scale(0.9, 0.9);
    head(c, o.species, v, t, cls, o);
    c.restore();
    if (evo >= 3 && !o.dead) { // a legend's floating crown and orbiting sparks
      const cy = -112 + bob * 1.4 + Math.sin(t * 2.4) * 2.5;
      poly(c, [-11, cy + 7, -12, cy - 5, -6, cy, 0, cy - 9, 6, cy, 12, cy - 5, 11, cy + 7], '#ffd84a');
      ell(c, 0, cy + 2.5, 2.2, 2.2, '#ff3b6b', false); ell(c, -6.5, cy + 3.5, 1.4, 1.4, '#7cc4ff', false); ell(c, 6.5, cy + 3.5, 1.4, 1.4, '#7cc4ff', false);
      for (let i = 0; i < 3; i++) { const an = t * 1.8 + i * 2.094; c.globalAlpha = 0.6 + 0.4 * Math.sin(t * 5 + i); star(c, Math.cos(an) * 30, -52 + Math.sin(an) * 16 + bob, 3.6, '#fff6c8'); } c.globalAlpha = 1;
    }
    if (gear.charm) charm(c, gear.charm, bob, t);

    // front arm + weapon
    c.save();
    c.translate(11, -40 + bob);
    const swing = atk > 0 ? Math.sin(atk * Math.PI) : 0;
    weapon(c, cls, gear.weapon, swing, t, fur, v);
    c.restore();

    if (evo >= 2 && alive) { // armour glints
      for (let i = 0; i < evo; i++) { const p = (t * 0.55 + i * 0.37) % 1; if (p < 0.22) { const s = Math.sin(p / 0.22 * Math.PI), gx = [18, -17, 2][i], gy = [-58, -55, -38][i] + bob; c.save(); c.translate(gx, gy); c.rotate(p * 3); c.globalCompositeOperation = 'lighter'; c.fillStyle = '#fffbe0'; c.beginPath(); for (let k = 0; k < 8; k++) { const r = k % 2 ? 1.6 : 9 * s, an = k * TAU / 8; c.lineTo(Math.cos(an) * r, Math.sin(an) * r); } c.fill(); c.restore(); } }
    }
    if (evo >= 3 && alive) for (let i = 0; i < 5; i++) { const p = (t * 0.5 + i / 5) % 1; c.globalAlpha = (1 - p) * 0.9; star(c, -22 + i * 11 + Math.sin(t * 2 + i) * 3, U - p * 80, 2 + (1 - p) * 2, '#ffe98a'); c.globalAlpha = 1; }
    if (v.star && !o.dead) { // Starlit sparkle
      for (let i = 0; i < 3; i++) { const a = t * 1.5 + i * 2.1; star(c, Math.cos(a) * 30, -45 + Math.sin(a * 1.3) * 34, 3 + Math.sin(t * 5 + i) * 1.2, '#fff6b0'); }
    }
    c.restore();
  };

  function arm(c, x, y, rot, col, cuff) {
    c.save(); c.translate(x, y); c.rotate(rot);
    rr(c, -4.2, 0, 8.4, 15, 3.5, col);
    if (cuff) rr(c, -5, 8, 10, 5, 2, cuff);   // bracer
    ell(c, 0, 16, 4.8, 4.4, col); c.restore();
  }
  // A hero's torso: broad shoulders tapering to the waist.
  function torso(c, y, fur, belly) {
    c.beginPath(); c.moveTo(-13, -50 + y); c.quadraticCurveTo(0, -54 + y, 13, -50 + y);
    c.quadraticCurveTo(20, -47 + y, 17.5, -38 + y); c.quadraticCurveTo(13, -29 + y, 12, -22 + y); c.quadraticCurveTo(13.5, -15 + y, 9, -12 + y);
    c.lineTo(-9, -12 + y); c.quadraticCurveTo(-13.5, -15 + y, -12, -22 + y); c.quadraticCurveTo(-13, -29 + y, -17.5, -38 + y); c.quadraticCurveTo(-20, -47 + y, -13, -50 + y); c.closePath();
    const g = c.createLinearGradient(-18, 0, 18, 0); g.addColorStop(0, shade(fur, 0.14)); g.addColorStop(0.55, fur); g.addColorStop(1, shade(fur, -0.24));
    c.fillStyle = g; c.fill(); c.strokeStyle = INK; c.stroke();
    c.beginPath(); c.moveTo(-5, -47 + y); c.quadraticCurveTo(4, -51 + y, 12.5, -45 + y); c.quadraticCurveTo(12, -31 + y, 9, -17 + y); c.lineTo(-3, -17 + y); c.quadraticCurveTo(-7, -32 + y, -5, -47 + y); c.closePath();
    c.fillStyle = belly; c.fill();
  }
  function spikes(c, x, y, r, col) {
    c.beginPath();
    for (let i = 0; i <= 9; i++) {
      const a = Math.PI * 0.55 + i * (Math.PI * 1.05 / 9);
      c.lineTo(x + Math.cos(a) * r * 0.75, y + Math.sin(a) * r * 0.85);
      c.lineTo(x + Math.cos(a + 0.06) * r * 1.25, y + Math.sin(a + 0.06) * r * 1.3);
    }
    c.closePath(); c.fillStyle = col; c.fill(); c.strokeStyle = INK; c.stroke();
  }
  function tail(c, sp, v, t, bob) {
    const w = Math.sin(t * 6) * 0.25, fur = v.fur;
    c.save(); c.translate(-14, -24 + bob);
    switch (sp) {
      case 'shiba': case 'pug':
        c.rotate(w * 0.6);
        c.beginPath(); c.arc(-6, -7, 8, 0, TAU); c.fillStyle = fur; c.fill(); c.strokeStyle = INK; c.stroke();
        ell(c, -6, -7, 3.2, 3.2, v.belly, false); break;
      case 'cat': case 'ferret':
        c.rotate(w);
        c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-20, 2, -22, -22, -12, -30);
        c.lineWidth = 7; c.strokeStyle = INK; c.stroke(); c.lineWidth = 4.4; c.strokeStyle = fur; c.stroke(); c.lineWidth = 2.4; break;
      case 'bunny': ell(c, -3, 2, 6.5, 6.5, '#fff'); break;
      case 'hamster': ell(c, -2, 3, 3.5, 3.5, v.belly); break;
      case 'parrot': case 'owl':
        c.rotate(0.3 + w * 0.3);
        poly(c, [0, -4, -24, 4, -20, 10, -2, 8], shade(fur, -0.15));
        if (sp === 'parrot') poly(c, [0, 0, -28, 10, -22, 16, -2, 8], v.cape); break;
      case 'turtle': poly(c, [0, 4, -10, 9, 0, 10], fur); break;
      case 'corgi': ell(c, -1, 0, 4, 4, fur); break;
      case 'goldfish': break;
      case 'hedgehog': break;
    }
    c.restore();
  }

  function face(c, o, eyeDx, eyeY, eyeR, opt) {
    opt = opt || {};
    // eyes
    for (const sx of [-1, 1]) {
      const ex = 3 + sx * eyeDx;
      if (o.dead) { line(c, ex - 3, eyeY - 3, ex + 3, eyeY + 3); line(c, ex - 3, eyeY + 3, ex + 3, eyeY - 3); continue; }
      ell(c, ex, eyeY, eyeR, eyeR * 1.15, opt.eyeCol || '#2a1a22', false);
      ell(c, ex + eyeR * 0.3, eyeY - eyeR * 0.4, eyeR * 0.38, eyeR * 0.38, '#fff', false);
      ell(c, ex - eyeR * 0.35, eyeY + eyeR * 0.4, eyeR * 0.2, eyeR * 0.2, '#fff', false);
      // heroic brow
      c.lineWidth = 2.6; line(c, ex - sx * (eyeR + 2), eyeY - eyeR - 4.5, ex + sx * (eyeR - 0.5), eyeY - eyeR - 1.5); c.lineWidth = 2.4;
    }
    // blush
    c.globalAlpha = 0.45; ell(c, -eyeDx - 3, eyeY + 7, 4.2, 2.6, '#ff7f9f', false); ell(c, eyeDx + 9, eyeY + 7, 4.2, 2.6, '#ff7f9f', false); c.globalAlpha = 1;
  }
  function mouth(c, x, y, noseCol) {
    ell(c, x, y, 2.8, 2, noseCol || '#3b2a35', false);
    c.beginPath(); c.moveTo(x, y + 2); c.lineTo(x, y + 4.5); c.moveTo(x - 4, y + 4); c.quadraticCurveTo(x - 2, y + 7, x, y + 4.5); c.quadraticCurveTo(x + 2, y + 7, x + 4, y + 4);
    c.strokeStyle = INK; c.lineWidth = 1.8; c.stroke(); c.lineWidth = 2.4;
  }
  function headband(c, v, t, y) {
    const w = Math.sin(t * 5) * 3;
    poly(c, [-22, y, -34 - w, y - 4, -36 - w, y + 3, -24, y + 4], v.cape);
    poly(c, [-22, y + 2, -32 + w, y + 8, -30 + w, y + 13, -22, y + 6], shade(v.cape, -0.15));
    c.beginPath(); c.moveTo(-23.5, y + 2); c.quadraticCurveTo(0, y - 7, 24, y + 2); c.lineTo(24, y + 7); c.quadraticCurveTo(0, y - 2, -23.5, y + 7); c.closePath();
    c.fillStyle = v.cape; c.fill(); c.strokeStyle = INK; c.stroke();
  }

  const FLUFF = { shiba: 1, corgi: 1, cat: 1, ferret: 1, bunny: 1, hamster: 1, pug: 1 };
  function head(c, sp, v, t, cls, o) {
    if (FLUFF[sp]) for (const sx of [-1, 1]) poly(c, [sx * 19, -3, sx * 31, 2, sx * 25, 6, sx * 30, 12, sx * 22, 12, sx * 24, 18, sx * 14, 15], v.fur); // cheek ruff, so the head is not a plain ball
    headArt(c, sp, v, t, cls, o);
    if (sp !== 'goldfish' && !o.dead) { c.globalAlpha = 0.2; ell(c, -9, -12, 9, 4.5, '#fff', false, -0.45); c.globalAlpha = 1; }
  }
  function headArt(c, sp, v, t, cls, o) {
    const fur = v.fur, belly = v.belly, dark = shade(fur, -0.22), pink = '#ffb3c6';
    const earTw = Math.sin(t * 2.6) * 0.06;
    switch (sp) {
      case 'shiba': case 'corgi': {
        const big = sp === 'corgi';
        for (const sx of [-1, 1]) { c.save(); c.translate(sx * 15, -17); c.rotate(sx * (0.25 + earTw));
          poly(c, [-9, 6, 0, big ? -24 : -17, 9, 6], fur); poly(c, [-4.5, 4, 0, big ? -15 : -9, 4.5, 4], pink, false); c.restore(); }
        ell(c, 0, 0, 25, 22, fur);
        ell(c, 3, 8, 16, 12, belly, false); ell(c, -12, 5, 7, 7, belly, false); ell(c, 17, 5, 6, 7, belly, false);
        if (big) poly(c, [0, -21, 5, -2, 1, -2], belly, false);
        ell(c, -6, -10, 2.4, 1.8, belly, false); ell(c, 12, -10, 2.4, 1.8, belly, false);
        face(c, o, 9, -1, 4.6); mouth(c, 4, 8);
        headband(c, v, t, -15); break; }
      case 'pug': {
        for (const sx of [-1, 1]) { c.save(); c.translate(sx * 19, -12); c.rotate(sx * 0.5); ell(c, 0, 4, 7, 11, '#3a2c2c'); c.restore(); }
        ell(c, 0, 0, 25, 22, fur);
        ell(c, 4, 8, 13, 10, '#3a2c2c', false);
        c.lineWidth = 1.6; line(c, -4, -14, 2, -12); line(c, 6, -12, 12, -14); c.lineWidth = 2.4;
        face(c, o, 10, -2, 5.2); mouth(c, 4, 6, '#111');
        ell(c, 4, 15, 3, 2.2, '#ff8fa3', false);
        headband(c, v, t, -16); break; }
      case 'cat': {
        for (const sx of [-1, 1]) { c.save(); c.translate(sx * 15, -17); c.rotate(sx * (0.2 + earTw));
          poly(c, [-9, 7, 1, -19, 10, 7], fur); poly(c, [-4, 5, 1, -10, 6, 5], pink, false); c.restore(); }
        ell(c, 0, 0, 25, 21, fur);
        ell(c, 3, 9, 11, 8, belly, false);
        c.lineWidth = 2; for (const dx of [-5, 2, 9]) line(c, dx, -20, dx + 1, -13, dark); c.lineWidth = 2.4;
        face(c, o, 9.5, -1, 4.8, { eyeCol: '#1e2b1a' }); mouth(c, 4, 7, '#ff8fa3');
        c.lineWidth = 1.2; for (const sy of [5, 9]) { line(c, 14, sy + 2, 30, sy); line(c, -8, sy + 2, -24, sy); } c.lineWidth = 2.4;
        headband(c, v, t, -15); break; }
      case 'ferret': {
        for (const sx of [-1, 1]) ell(c, sx * 16, -16, 6, 6, fur);
        ell(c, 0, 0, 23, 20, fur); ell(c, 4, 8, 12, 9, belly, false);
        ell(c, 3, -1, 20, 7, shade(fur, -0.4), false);
        face(c, o, 9, -1, 4.2); mouth(c, 6, 7, '#ff8fa3');
        headband(c, v, t, -15); break; }
      case 'bunny': {
        for (const sx of [-1, 1]) { c.save(); c.translate(sx * 9, -18); c.rotate(sx * 0.14 + earTw * 2 * sx);
          ell(c, 0, -17, 7, 21, fur); ell(c, 0, -15, 3.2, 14, pink, false); c.restore(); }
        ell(c, 0, 0, 24, 21, fur); ell(c, 3, 9, 10, 7, belly, false);
        face(c, o, 9.5, -1, 5); mouth(c, 4, 6, '#ff8fa3');
        rr(c, 2, 11.5, 4.5, 4, 1, '#fff');
        headband(c, v, t, -15); break; }
      case 'hamster': {
        for (const sx of [-1, 1]) { ell(c, sx * 17, -16, 7, 7, fur); ell(c, sx * 17, -16, 3.5, 3.5, pink, false); }
        ell(c, 0, 0, 26, 22, fur);
        ell(c, -11, 8, 10, 8, belly, false); ell(c, 15, 8, 10, 8, belly, false); ell(c, 3, 8, 9, 7, belly, false);
        face(c, o, 9, -2, 4.6); mouth(c, 4, 6, '#ff8fa3');
        // goggles on forehead
        rr(c, -18, -19, 38, 6, 3, '#6b4423');
        for (const dx of [-5, 11]) { ell(c, dx, -17, 7, 6, '#9bdcff'); ell(c, dx - 2, -19, 2, 1.5, '#fff', false); }
        break; }
      case 'parrot': {
        // crest
        for (let i = 0; i < 3; i++) { c.save(); c.translate(-4 + i * 5, -20); c.rotate(-0.5 + i * 0.3 + earTw * 2); ell(c, 0, -8, 4, 11, i === 1 ? v.belly : shade(fur, 0.15)); c.restore(); }
        ell(c, 0, 0, 23, 22, fur); ell(c, 6, 2, 13, 12, '#fff', false);
        face(c, o, 8, -2, 4.4);
        c.beginPath(); c.moveTo(14, 2); c.quadraticCurveTo(33, 2, 23, 17); c.quadraticCurveTo(17, 13, 13, 9); c.closePath();
        c.fillStyle = v.beak || '#f2b233'; c.fill(); c.strokeStyle = INK; c.stroke();
        // wizard hat brim hint: tiny star pin
        star(c, -14, -12, 4.5, '#fff6b0'); break; }
      case 'owl': {
        for (const sx of [-1, 1]) poly(c, [sx * 10, -16, sx * 22, -30, sx * 21, -10], fur);
        ell(c, 0, 0, 25, 23, fur);
        ell(c, -7, -1, 10.5, 11, belly, false); ell(c, 12, -1, 10.5, 11, belly, false);
        face(c, o, 9.5, -1, 5.6, { eyeCol: '#2a1a22' });
        poly(c, [0, 6, 6, 6, 3, 13], '#f2b233');
        // tiny spectacles
        c.lineWidth = 1.6; for (const dx of [-6.5, 12.5]) { c.beginPath(); c.arc(dx, -1, 8.5, 0, TAU); c.strokeStyle = '#c9a227'; c.stroke(); } c.lineWidth = 2.4;
        break; }
      case 'turtle': {
        ell(c, 0, 0, 23, 21, fur); ell(c, 4, 9, 11, 7, belly, false);
        face(c, o, 9.5, -2, 4.8);
        c.beginPath(); c.moveTo(-1, 8); c.quadraticCurveTo(4, 12, 10, 8); c.strokeStyle = INK; c.lineWidth = 1.8; c.stroke(); c.lineWidth = 2.4;
        // little helmet
        c.beginPath(); c.arc(0, -4, 23.5, Math.PI * 1.08, Math.PI * 1.92); c.closePath(); c.fillStyle = v.shell; c.fill(); c.strokeStyle = INK; c.stroke();
        rr(c, -3, -30, 6, 8, 2, v.cape); break; }
      case 'hedgehog': {
        spikes(c, -3, -1, 25, v.spikes);
        for (const sx of [-1, 1]) ell(c, sx * 15 + 2, -15, 5, 5, fur);
        ell(c, 3, 2, 21, 19, belly);
        face(c, o, 8, -1, 4.4);
        poly(c, [14, 4, 27, 8, 14, 12], belly); ell(c, 27, 8, 3, 2.6, '#3b2a35', false);
        headband(c, v, t, -13); break; }
      case 'goldfish': {
        // glass helmet full of water, with the fish inside
        c.globalAlpha = 0.9; ell(c, 0, 0, 26, 25, '#bfefff'); c.globalAlpha = 1;
        const sw = Math.sin(t * 3) * 2;
        poly(c, [-8 + sw, 2, -20 + sw, -7, -20 + sw, 11], shade(fur, 0.1));
        ell(c, 4 + sw, 2, 15, 11.5, fur); ell(c, 8 + sw, 6, 8, 5, belly, false);
        poly(c, [2 + sw, -9, 8 + sw, -17, 12 + sw, -8], shade(fur, 0.1));
        c.save(); c.translate(sw + 2, 2); face(c, o, 6, -2, 3.6); c.restore();
        c.globalAlpha = 0.6; ell(c, -12, -12, 5, 8, '#fff', false, 0.6); ell(c, -15, 10, 2, 2, '#fff', false); ell(c, 14, -14, 1.6, 1.6, '#fff', false); c.globalAlpha = 1;
        c.beginPath(); c.ellipse(0, 0, 26, 25, 0, 0, TAU); c.strokeStyle = INK; c.stroke();
        rr(c, -14, 21, 28, 6, 3, '#8d99ae'); break; }
    }
  }

  function weapon(c, cls, W, swing, t, fur, v) {
    if (W) return held(c, cls, W, swing, t, fur);
    const R = '#cfd6de';
    const metal = '#e8edf2', wood = '#8b5a2b';
    const paw = () => ell(c, 0, 0, 5.2, 5.2, fur);
    switch (cls) {
      case 'knight': case 'paladin': case 'berserk': case 'duelist': case 'rogue': case 'spiker': {
        const wr = 1.1 + swing * 2.4;
        c.rotate(-0.6 - swing * 1.2);
        rr(c, -4, 0, 8, 14, 4, fur);            // arm
        c.translate(0, 14); c.rotate(wr);
        if (cls === 'knight') { rr(c, -2.6, -34, 5.2, 30, 2, metal); poly(c, [-2.6, -34, 0, -41, 2.6, -34], metal); rr(c, -8, -5, 16, 4, 2, R); rr(c, -2, -1, 4, 8, 2, wood); }
        if (cls === 'duelist') { rr(c, -1.4, -40, 2.8, 37, 1.4, metal); c.beginPath(); c.arc(0, -3, 6, 0, Math.PI, true); c.fillStyle = R; c.fill(); c.stroke(); rr(c, -2, -1, 4, 7, 2, wood); }
        if (cls === 'rogue') { poly(c, [-3.5, -3, 0, -24, 3.5, -3], metal); rr(c, -6, -4, 12, 3.5, 1.5, R); rr(c, -2, -1, 4, 7, 2, wood); }
        if (cls === 'paladin') { rr(c, -2, -36, 4, 38, 2, wood); rr(c, -11, -46, 22, 14, 4, R); c.globalAlpha = 0.5 + Math.sin(t * 5) * 0.2; star(c, 0, -39, 5, '#fff6b0'); c.globalAlpha = 1; }
        if (cls === 'berserk') { rr(c, -2, -40, 4, 44, 2, wood); c.beginPath(); c.moveTo(2, -42); c.quadraticCurveTo(24, -40, 18, -18); c.quadraticCurveTo(10, -26, 2, -24); c.closePath(); c.fillStyle = R; c.fill(); c.strokeStyle = INK; c.stroke(); }
        if (cls === 'spiker') { rr(c, -2.5, -26, 5, 28, 2, wood); ell(c, 0, -30, 9, 9, R); for (let i = 0; i < 6; i++) { const a = i * TAU / 6; poly(c, [Math.cos(a) * 8, -30 + Math.sin(a) * 8, Math.cos(a) * 15, -30 + Math.sin(a) * 15, Math.cos(a + 0.5) * 8, -30 + Math.sin(a + 0.5) * 8], metal); } }
        paw();
        if (cls === 'knight') { c.rotate(-wr + 0.6); c.translate(-12, 2); shield(c, 11, R); }
        break; }
      case 'guardian': {
        c.rotate(-0.6 + swing * 0.9);
        rr(c, -4, 0, 8, 14, 4, fur); c.translate(6, 12);
        shield(c, 19, R); break; }
      case 'ranger': {
        c.rotate(-1.2 - swing * 0.25);
        rr(c, -4, 0, 8, 14, 4, fur); c.translate(0, 15);
        c.beginPath(); c.arc(-10, 0, 22, -1.15, 1.15); c.lineWidth = 4.5; c.strokeStyle = INK; c.stroke(); c.lineWidth = 2.6; c.strokeStyle = R === '#cfd6de' ? wood : R; c.stroke();
        c.lineWidth = 1.2; const pull = swing * 8;
        c.beginPath(); c.moveTo(-1, -20); c.lineTo(-10 - pull, 0); c.lineTo(-1, 20); c.strokeStyle = '#fff'; c.stroke(); c.lineWidth = 2.4;
        // carrot arrow
        if (swing < 0.6) { poly(c, [-10 - pull, -2.5, 18 - pull, 0, -10 - pull, 2.5], '#ff8c2e'); poly(c, [-10 - pull, 0, -17 - pull, -4, -15 - pull, 0, -17 - pull, 4], '#4caf50'); }
        paw(); break; }
      case 'mage': case 'sage': case 'tide': {
        c.rotate(-0.6 - swing * 0.5);
        rr(c, -4, 0, 8, 14, 4, fur); c.translate(0, 14); c.rotate(0.85 + swing * 0.7);
        rr(c, -2, -38, 4, 46, 2, cls === 'tide' ? '#8ecae6' : wood);
        if (cls === 'tide') { for (const dx of [-7, 0, 7]) poly(c, [dx - 2, -38, dx, -50 - (dx ? 0 : 4), dx + 2, -38], R === '#cfd6de' ? '#48cae4' : R); rr(c, -9, -40, 18, 4, 2, '#8ecae6'); }
        else {
          const gem = cls === 'sage' ? '#c9b8ff' : v.cape;
          c.globalAlpha = 0.35 + Math.sin(t * 5) * 0.15; ell(c, 0, -44, 12, 12, gem, false); c.globalAlpha = 1;
          if (cls === 'sage') { c.beginPath(); c.arc(0, -44, 8, 0.6, TAU - 0.6); c.arc(4, -44, 6, TAU - 0.9, 0.9, true); c.closePath(); c.fillStyle = '#fff6b0'; c.fill(); c.strokeStyle = INK; c.stroke(); }
          else { ell(c, 0, -44, 7, 7, R === '#cfd6de' ? gem : R); ell(c, -2, -46, 2, 2, '#fff', false); }
        }
        paw(); break; }
      case 'tinker': {
        c.rotate(-0.6 - swing * 1.2);
        rr(c, -4, 0, 8, 14, 4, fur); c.translate(0, 14); c.rotate(1.1 + swing * 2.4);
        rr(c, -2.5, -28, 5, 30, 2, R);
        c.beginPath(); c.arc(0, -32, 8, 0.9 - Math.PI / 2, Math.PI * 2 - 0.9 - Math.PI / 2); c.lineWidth = 6.5; c.strokeStyle = INK; c.stroke(); c.lineWidth = 4; c.strokeStyle = metal; c.stroke(); c.lineWidth = 2.4;
        paw(); break; }
    }
  }
  // An equipped weapon is drawn as what it is (the last word of its name), in its rarity colour.
  function held(c, cls, W, swing, t, fur) {
    const R = PT.RARITIES[W.r].color, hi = shade(R, 0.55), lo = shade(R, -0.3), metal = '#e8edf2', wood = '#8b5a2b', n = W.n;
    c.save();
    const wr = 1.1 + swing * 2.4;
    c.rotate(-0.6 - swing * 1.2);
    if (cls !== '') rr(c, -4, 0, 8, 14, 4, fur);
    c.translate(0, 14); c.rotate(wr);
    if (W.r >= 3) { c.globalAlpha = 0.28 + Math.sin(t * 5) * 0.1; ell(c, 0, -26, 15, 24, R, false); c.globalAlpha = 1; }
    switch (n) {
      case 'Blade': rr(c, -3, -38, 6, 34, 2, metal); poly(c, [-3, -38, 0, -46, 3, -38], metal); line(c, 0, -36, 0, -8, hi, 1.6); c.lineWidth = 2.4; rr(c, -9, -6, 18, 5, 2, R); rr(c, -2, -1, 4, 8, 2, wood); ell(c, 0, 8, 3, 3, R); break;
      case 'Fang': c.beginPath(); c.moveTo(-4, -3); c.quadraticCurveTo(-8, -26, 6, -36); c.quadraticCurveTo(4, -16, 5, -3); c.closePath(); c.fillStyle = '#fffbe6'; c.fill(); c.strokeStyle = INK; c.stroke(); rr(c, -7, -5, 14, 4, 2, R); rr(c, -2, -1, 4, 7, 2, lo); break;
      case 'Claws': for (const dx of [-7, 0, 7]) { c.beginPath(); c.moveTo(dx - 2.5, -2); c.quadraticCurveTo(dx - 3, -18, dx + 5, -28 - (dx ? 0 : 4)); c.quadraticCurveTo(dx + 3, -14, dx + 2.5, -2); c.closePath(); c.fillStyle = metal; c.fill(); c.strokeStyle = INK; c.stroke(); } rr(c, -10, -4, 20, 8, 3, R); break;
      case 'Wand': rr(c, -1.8, -30, 3.6, 34, 1.8, wood); rr(c, -2.5, -8, 5, 4, 1, R); c.globalAlpha = 0.4; ell(c, 0, -36, 10, 10, hi, false); c.globalAlpha = 1; star(c, 0, -36, 9, R); star(c, 0, -36, 4, '#fff'); break;
      case 'Hammer': rr(c, -2.5, -36, 5, 40, 2, wood); rr(c, -13, -48, 26, 15, 4, R); rr(c, -13, -48, 6, 15, 2, lo, false); rr(c, 7, -48, 6, 15, 2, lo, false); ell(c, -3, -44, 4, 2, hi, false); break;
      case 'Spear': rr(c, -1.8, -46, 3.6, 54, 1.8, wood); poly(c, [-6, -44, 0, -62, 6, -44, 0, -40], metal); line(c, 0, -58, 0, -44, hi, 1.4); c.lineWidth = 2.4; rr(c, -4, -42, 8, 4, 1, R); poly(c, [2, -38, 12, -34, 2, -30], R); break;
      case 'Bow': c.beginPath(); c.arc(-10, -14, 24, -1.15, 1.15); c.lineWidth = 5; c.strokeStyle = INK; c.stroke(); c.lineWidth = 3; c.strokeStyle = R; c.stroke(); c.lineWidth = 1.2; c.beginPath(); c.moveTo(-0.5, -36); c.lineTo(-0.5, 8); c.strokeStyle = '#fff'; c.stroke(); c.lineWidth = 2.4; ell(c, 14, -14, 3, 3, hi); break;
      case 'Scepter': rr(c, -2, -36, 4, 44, 2, '#f4c430'); ell(c, 0, -42, 8, 8, R); ell(c, -2.5, -44.5, 2.4, 2.4, '#fff', false); poly(c, [-7, -50, -7, -58, -3, -53, 0, -60, 3, -53, 7, -58, 7, -50], '#f4c430'); rr(c, -4, -6, 8, 3, 1, lo); break;
      default: rr(c, -2.6, -34, 5.2, 30, 2, metal); rr(c, -8, -5, 16, 4, 2, R);
    }
    if (cls !== '') ell(c, 0, 0, 5.2, 5.2, fur);
    if (cls === 'knight' || cls === 'guardian') { c.rotate(-wr + 0.6); c.translate(cls === 'guardian' ? 2 : -12, cls === 'guardian' ? 4 : 2); shield(c, cls === 'guardian' ? 17 : 11, R); }
    c.restore();
  }
  // Equipped armour on the torso, drawn as what it is.
  function armor(c, AR, bob, t) {
    const R = PT.RARITIES[AR.r].color, hi = shade(R, 0.5), lo = shade(R, -0.3), y = bob;
    const plate = () => { c.beginPath(); c.moveTo(-15, -42 + y); c.quadraticCurveTo(0, -50 + y, 15, -42 + y); c.lineTo(13, -26 + y); c.quadraticCurveTo(0, -17 + y, -13, -26 + y); c.closePath(); };
    switch (AR.n) {
      case 'Cuirass': case 'Plate':
        plate(); c.fillStyle = R; c.fill(); c.strokeStyle = INK; c.stroke();
        c.globalAlpha = 0.5; ell(c, -5, -38 + y, 4, 2.5, '#fff', false); c.globalAlpha = 1;
        line(c, 0, -46 + y, 0, -21 + y, lo, 1.6); c.lineWidth = 2.4; star(c, 2, -34 + y, 5, hi);
        if (AR.n === 'Plate') { ell(c, -15, -44 + y, 7, 5.5, R); ell(c, 15, -44 + y, 7, 5.5, R); ell(c, -16, -45.5 + y, 2.5, 1.5, hi, false); }
        break;
      case 'Mail':
        plate(); c.fillStyle = '#c3cad3'; c.fill(); c.strokeStyle = INK; c.stroke();
        c.fillStyle = '#7d8793'; for (let r = 0; r < 4; r++) for (let k = 0; k < 6; k++) c.fillRect(-11 + k * 4.2 + (r % 2) * 2, -43 + y + r * 5, 1.6, 1.6);
        c.beginPath(); c.moveTo(-15, -42 + y); c.quadraticCurveTo(0, -50 + y, 15, -42 + y); c.lineWidth = 4; c.strokeStyle = R; c.stroke(); c.lineWidth = 2.4; break;
      case 'Vest':
        for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(sx * 15, -43 + y); c.quadraticCurveTo(sx * 7, -47 + y, sx * 3, -43 + y); c.lineTo(sx * 6, -22 + y); c.quadraticCurveTo(sx * 12, -22 + y, sx * 14, -26 + y); c.closePath(); c.fillStyle = R; c.fill(); c.strokeStyle = INK; c.stroke(); }
        ell(c, 7, -36 + y, 1.6, 1.6, hi, false); ell(c, 7.5, -29 + y, 1.6, 1.6, hi, false); break;
      case 'Harness':
        c.lineWidth = 6; line(c, -13, -43 + y, 12, -25 + y, INK); line(c, 13, -43 + y, -12, -25 + y, INK);
        c.lineWidth = 3.6; line(c, -13, -43 + y, 12, -25 + y, R); line(c, 13, -43 + y, -12, -25 + y, R); c.lineWidth = 2.4;
        ell(c, 0, -34 + y, 5, 5, '#f4c430'); ell(c, 0, -34 + y, 2, 2, lo, false); break;
      case 'Sweater':
        plate(); c.fillStyle = R; c.fill(); c.strokeStyle = INK; c.stroke();
        c.lineWidth = 2.2; for (const yy of [-40, -33]) { c.beginPath(); for (let k = 0; k <= 6; k++) c.lineTo(-12 + k * 4, yy + y + (k % 2 ? -2.5 : 2.5)); c.strokeStyle = hi; c.stroke(); } c.lineWidth = 2.4;
        rr(c, -11, -49 + y, 22, 6, 3, lo); break;
      case 'Bandana':
        poly(c, [-14, -47 + y, 14, -47 + y, 2, -30 + y], R); c.fillStyle = hi; for (const [dx, dy] of [[-5, -43], [3, -42], [0, -37]]) c.fillRect(dx, dy + y, 2, 2);
        ell(c, -14, -46 + y, 3.5, 3.5, R); break;
      case 'Cloak':
        rr(c, -14, -49 + y, 28, 6, 3, R); ell(c, 0, -46 + y, 4, 4, '#f4c430'); ell(c, -1, -47 + y, 1.3, 1.3, '#fff', false); break;
      default: plate(); c.fillStyle = R; c.fill(); c.strokeStyle = INK; c.stroke();
    }
  }
  // Equipped charm, worn at the neck.
  function charm(c, CH, bob, t) {
    const R = PT.RARITIES[CH.r].color, hi = shade(R, 0.55), y = -46 + bob * 1.2, sw = Math.sin(t * 4) * 1.2, n = CH.n;
    const band = (col) => { c.beginPath(); c.moveTo(-11, y - 1); c.quadraticCurveTo(2, y + 6, 14, y - 1); c.lineWidth = 5.5; c.strokeStyle = INK; c.stroke(); c.lineWidth = 3.2; c.strokeStyle = col; c.stroke(); c.lineWidth = 2.4; };
    const chain = () => { c.beginPath(); c.moveTo(-10, y - 2); c.quadraticCurveTo(2 + sw, y + 12, 14, y - 2); c.lineWidth = 1.6; c.strokeStyle = '#f4c430'; c.stroke(); c.lineWidth = 2.4; };
    if (CH.r >= 3) { c.globalAlpha = 0.3 + Math.sin(t * 5) * 0.1; ell(c, 3 + sw, y + 9, 9, 9, R, false); c.globalAlpha = 1; }
    switch (n) {
      case 'Collar': band(R); for (const dx of [-5, 2, 9]) ell(c, dx, y + 2.6, 1.5, 1.5, '#f4c430', false); break;
      case 'Tag': band('#8b5a2b'); ell(c, 3 + sw, y + 9, 5, 5, R); ell(c, 2 + sw, y + 8, 1.5, 1.5, hi, false); break;
      case 'Bell': band('#c0392b'); c.beginPath(); c.arc(3 + sw, y + 9, 5.5, Math.PI, 0); c.lineTo(9.5 + sw, y + 12); c.lineTo(-3.5 + sw, y + 12); c.closePath(); c.fillStyle = R; c.fill(); c.strokeStyle = INK; c.stroke(); ell(c, 3 + sw, y + 13, 1.6, 1.6, INK, false); break;
      case 'Amulet': chain(); poly(c, [3 + sw, y + 4, 8 + sw, y + 10, 3 + sw, y + 17, -2 + sw, y + 10], R); poly(c, [3 + sw, y + 6, 5.5 + sw, y + 10, 3 + sw, y + 12], hi, false); break;
      case 'Charm': chain(); star(c, 3 + sw, y + 10, 7.5, INK); star(c, 3 + sw, y + 10, 5.5, R); break;
      case 'Ribbon': poly(c, [2, y + 2, -9, y - 4, -9, y + 9], R); poly(c, [2, y + 2, 13, y - 4, 13, y + 9], R); poly(c, [0, y + 4, -4, y + 14, 2, y + 10], R); poly(c, [4, y + 4, 8, y + 14, 2, y + 10], R); ell(c, 2, y + 2, 3, 3, hi); break;
      case 'Pawprint': chain(); ell(c, 3 + sw, y + 10, 6.5, 6.5, R); ell(c, 3 + sw, y + 11.5, 2.4, 2, '#fff', false); for (const dx of [-2.8, 0, 2.8]) ell(c, 3 + sw + dx, y + 7.6 - (dx ? 0 : 0.8), 1.1, 1.2, '#fff', false); break;
      case 'Locket': chain(); c.save(); c.translate(3 + sw, y + 10); c.beginPath(); c.moveTo(0, 6); c.bezierCurveTo(-10, -1, -5, -9, 0, -3.5); c.bezierCurveTo(5, -9, 10, -1, 0, 6); c.fillStyle = R; c.fill(); c.strokeStyle = INK; c.stroke(); ell(c, -2.2, -2, 1.4, 1.2, '#fff', false); c.restore(); break;
      default: band(R);
    }
  }
  function shield(c, r, col) {
    c.beginPath(); c.moveTo(-r, -r); c.lineTo(r, -r); c.lineTo(r, r * 0.2); c.quadraticCurveTo(r * 0.8, r * 1.1, 0, r * 1.4); c.quadraticCurveTo(-r * 0.8, r * 1.1, -r, r * 0.2); c.closePath();
    c.fillStyle = col; c.fill(); c.strokeStyle = INK; c.stroke();
    // paw emblem
    ell(c, 0, r * 0.2, r * 0.3, r * 0.26, '#fff', false);
    for (const dx of [-0.42, 0, 0.42]) ell(c, dx * r, -r * 0.25 - (dx ? 0 : r * 0.12), r * 0.14, r * 0.16, '#fff', false);
  }

  // ───────────────────────── ENEMIES ─────────────────────────
  // o: { kind, t, size, alpha, boss, hurt, walking, attack }
  function evilEyes(c, x, y, dx, r, opt) {
    opt = opt || {};
    for (const sx of [-1, 1]) {
      const ex = x + sx * dx;
      ell(c, ex, y, r, r * 1.1, opt.white || '#fffbe6');
      ell(c, ex - r * 0.3, y + r * 0.15, r * 0.45, r * 0.5, opt.pupil || '#7b1fa2', false);
      ell(c, ex - r * 0.45, y - r * 0.1, r * 0.16, r * 0.16, '#fff', false);
      // angry brow (slanting down toward the middle)
      c.lineWidth = 3; line(c, ex + sx * (r + 2.5), y - r - 4.5, ex - sx * (r - 1), y - r + 0.5); c.lineWidth = 2.4;
    }
  }
  function fangs(c, x, y, w) {
    c.beginPath(); c.moveTo(x - w, y); c.quadraticCurveTo(x, y + w * 0.55, x + w, y); c.strokeStyle = INK; c.stroke();
    poly(c, [x - w * 0.6, y + 1.5, x - w * 0.35, y + 6.5, x - w * 0.1, y + 2.6], '#fff');
    poly(c, [x + w * 0.6, y + 1.5, x + w * 0.35, y + 6.5, x + w * 0.1, y + 2.6], '#fff');
  }
  function feet(c, t, walking, col, y, dx) {
    const s = walking ? Math.sin(t * 9) * 3 : 0;
    ell(c, -(dx || 9), (y || 0) - Math.max(0, s), 6.5, 4, col); ell(c, dx || 9, (y || 0) - Math.max(0, -s), 6.5, 4, col);
  }

  A.drawEnemy = function (c, o) {
    const T = PT.ENEMIES[o.kind], t = o.t || 0, size = o.size || 1;
    c.save(); setup(c);
    c.scale(size, size);
    if (o.face < 0) c.scale(-1, 1);
    const fly = T.fly, hover = fly ? Math.sin(t * 3) * 4 : 0, squish = 1 + Math.sin(t * 5) * 0.03;
    if (!o.lit) { c.globalAlpha = 0.2; ell(c, 0, fly ? 45 : 1, 22, 5.5, '#000', false); c.globalAlpha = 1; }
    // gloom aura
    const lunge = o.attack ? -Math.sin(o.attack * Math.PI) * 9 : 0;
    c.translate(lunge, hover);
    if ((o.boss || o.alpha) && !o.lit) { c.globalAlpha = 0.25 + Math.sin(t * 4) * 0.08; ell(c, 0, -26, 38, 36, o.boss ? '#ff3b6b' : '#b06bff', false); c.globalAlpha = 1; }
    c.scale(1 / squish, squish);
    const W = o.walking;
    switch (T.shape) {
      case 'dustling': {
        c.beginPath(); for (let i = 0; i <= 14; i++) { const a = i / 14 * TAU, r = 21 + Math.sin(i * 2.7 + t * 3) * 3.5; c.lineTo(Math.cos(a) * r, -22 + Math.sin(a) * r * 0.9); }
        c.closePath(); c.fillStyle = '#a79fb5'; c.fill(); c.strokeStyle = INK; c.stroke();
        feet(c, t, W, '#7d7590'); evilEyes(c, -2, -25, 8, 5.5); fangs(c, -2, -13, 6); break; }
      case 'sock': {
        c.beginPath(); c.moveTo(-6, -52); c.lineTo(12, -52); c.lineTo(12, -20); c.quadraticCurveTo(14, -2, -6, -2); c.lineTo(-20, -2); c.quadraticCurveTo(-28, -10, -18, -18); c.lineTo(-6, -22); c.closePath();
        c.fillStyle = '#ef6f8f'; c.fill(); c.strokeStyle = INK; c.stroke();
        rr(c, -8, -56, 22, 8, 3, '#fff'); for (const y of [-40, -30]) line(c, -5, y, 11, y, '#fff', 3); c.lineWidth = 2.4;
        ell(c, -19, -8, 6, 5, '#ffd166', false);
        evilEyes(c, 1, -41, 5.5, 4.2); fangs(c, -6, -13, 7); break; }
      case 'plug': {
        for (const dx of [-7, 7]) rr(c, dx - 2.5, -12 + (W ? Math.sin(t * 9 + dx) * 2 : 0), 5, 13, 1.5, '#d9dee4');
        rr(c, -17, -44, 34, 32, 9, '#f4f1ea');
        c.beginPath(); c.moveTo(0, -44); c.bezierCurveTo(4, -60, 18, -52, 22, -62); c.strokeStyle = INK; c.lineWidth = 5; c.stroke(); c.strokeStyle = '#555'; c.lineWidth = 2.6; c.stroke(); c.lineWidth = 2.4;
        evilEyes(c, -1, -31, 7, 5, { pupil: '#e6a100' }); fangs(c, -1, -21, 5);
        if (Math.sin(t * 9) > 0.6) { c.strokeStyle = '#ffe066'; c.lineWidth = 2; c.beginPath(); c.moveTo(-22, -40); c.lineTo(-27, -34); c.lineTo(-21, -33); c.lineTo(-27, -26); c.stroke(); c.lineWidth = 2.4; }
        break; }
      case 'puff': {
        c.beginPath(); for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; c.moveTo(Math.cos(a) * 14 + 11, -28 + Math.sin(a) * 11); c.arc(Math.cos(a) * 14, -28 + Math.sin(a) * 11, 11, 0, TAU); }
        c.fillStyle = '#6f4bb0'; c.fill(); c.strokeStyle = INK; c.stroke(); ell(c, 0, -28, 18, 15, '#6f4bb0', false);
        poly(c, [-8, -12, -2, -2 + Math.sin(t * 6) * 2, 4, -12], '#6f4bb0');
        evilEyes(c, -2, -31, 7.5, 5.5, { pupil: '#ff3b6b' }); fangs(c, -2, -20, 6);
        star(c, 16, -44, 3.5, '#d7c2ff'); star(c, -18, -40, 2.5, '#d7c2ff'); break; }
      case 'bath': {
        feet(c, t, W, '#c9a227', 0, 13);
        rr(c, -26, -30, 52, 28, 12, '#f8f9fa'); rr(c, -29, -34, 58, 8, 4, '#e9ecef');
        for (const [bx, by, br] of [[-14, -38, 8], [0, -42, 10], [14, -37, 7], [8, -50, 5]]) { c.globalAlpha = 0.85; ell(c, bx, by + Math.sin(t * 3 + bx) * 1.5, br, br, '#bde0fe'); c.globalAlpha = 1; }
        poly(c, [20, -34, 27, -52, 31, -50, 26, -34], '#adb5bd');
        evilEyes(c, -3, -19, 8.5, 5.5, { pupil: '#1d7fbf' }); fangs(c, -3, -9, 7); break; }
      case 'toaster': {
        feet(c, t, W, '#6c757d', 0, 12);
        rr(c, -22, -38, 44, 34, 8, '#ced4da'); rr(c, -14, -42, 28, 6, 2, '#343a40');
        const pop = Math.max(0, Math.sin(t * 2.5)) * 7;
        rr(c, -11, -52 - pop, 22, 16, 4, '#5a3a1a'); rr(c, -7, -48 - pop, 14, 9, 2, '#2b1a0a', false);
        ell(c, 24, -24, 3.5, 5, '#ff6b35');
        evilEyes(c, -3, -25, 8, 5.2, { pupil: '#d62828' }); fangs(c, -3, -14, 6); break; }
      case 'mail': {
        feet(c, t, W, '#1d4e89');
        c.save(); c.rotate(Math.sin(t * 6) * 0.05);
        rr(c, -24, -40, 48, 32, 4, '#fff8e7');
        c.beginPath(); c.moveTo(-24, -40); c.lineTo(0, -20); c.lineTo(24, -40); c.strokeStyle = INK; c.stroke();
        rr(c, 10, -38, 10, 10, 1, '#e63946');
        evilEyes(c, -3, -32, 7.5, 4.6, { pupil: '#1d4e89' });
        c.beginPath(); for (let i = 0; i <= 6; i++) c.lineTo(-12 + i * 4, -15 + (i % 2 ? 4 : 0)); c.strokeStyle = INK; c.stroke();
        c.restore(); break; }
      case 'shroom': {
        feet(c, t, W, '#d8c9a8');
        rr(c, -11, -26, 22, 26, 9, '#f3e9d2');
        c.beginPath(); c.moveTo(-27, -24); c.quadraticCurveTo(-26, -58, 0, -58); c.quadraticCurveTo(26, -58, 27, -24); c.quadraticCurveTo(0, -31, -27, -24); c.closePath(); c.fillStyle = '#7b4fa6'; c.fill(); c.strokeStyle = INK; c.stroke();
        ell(c, -12, -44, 5, 4, '#cdb4f0', false); ell(c, 9, -48, 4, 3, '#cdb4f0', false); ell(c, 15, -35, 3, 2.5, '#cdb4f0', false);
        evilEyes(c, -2, -16, 5.5, 3.8, { pupil: '#4a2a6b' }); fangs(c, -2, -8, 4); break; }
      case 'cone': {
        c.globalAlpha = 0.9;
        c.beginPath(); c.moveTo(-12, -14); c.quadraticCurveTo(-18, 4, -8, 2 + Math.sin(t * 5) * 2); c.quadraticCurveTo(0, -4, 8, 2 - Math.sin(t * 5) * 2); c.quadraticCurveTo(18, 4, 12, -14); c.closePath(); c.fillStyle = '#e0f4ff'; c.fill(); c.strokeStyle = INK; c.stroke();
        c.globalAlpha = 1;
        ell(c, 0, -26, 14, 14, '#e0f4ff');
        evilEyes(c, -2, -28, 5.5, 4, { pupil: '#3a86a8' }); fangs(c, -2, -19, 4);
        c.globalAlpha = 0.6; poly(c, [-13, -18, -30, -52, 30, -52, 13, -18], '#f8f9fa'); c.globalAlpha = 1;
        c.beginPath(); c.ellipse(0, -52, 30, 7, 0, 0, TAU); c.strokeStyle = INK; c.stroke(); break; }
      case 'vacuum': {
        ell(c, -14, -5, 7, 7, '#343a40'); ell(c, 14, -5, 7, 7, '#343a40');
        rr(c, -22, -48, 44, 42, 12, '#e63946'); rr(c, -14, -44, 28, 12, 5, '#ffb3b3', false);
        c.beginPath(); c.moveTo(18, -44); c.quadraticCurveTo(34, -66, 10, -68); c.strokeStyle = INK; c.lineWidth = 7; c.stroke(); c.strokeStyle = '#6c757d'; c.lineWidth = 4; c.stroke(); c.lineWidth = 2.4;
        evilEyes(c, -3, -27, 8.5, 5.5, { pupil: '#111' });
        rr(c, -16, -17, 26, 9, 4, '#212529'); for (let i = 0; i < 4; i++) poly(c, [-13 + i * 6, -17, -10 + i * 6, -12, -7 + i * 6, -17], '#fff', false);
        break; }
      case 'cloud': {
        c.beginPath(); for (const [bx, by, br] of [[-16, -26, 13], [0, -34, 16], [16, -26, 13], [0, -22, 15]]) { c.moveTo(bx + br, by); c.arc(bx, by, br, 0, TAU); }
        c.fillStyle = '#5c677d'; c.fill(); c.strokeStyle = INK; c.stroke(); ell(c, 0, -27, 22, 12, '#5c677d', false);
        evilEyes(c, -2, -29, 8, 5, { pupil: '#ffd60a' }); fangs(c, -2, -19, 5);
        if (Math.sin(t * 7) > 0.3) poly(c, [-4, -10, 4, -10, -1, -2, 5, -2, -6, 12, -2, 1, -8, 1], '#ffd60a');
        break; }
      case 'robot': {
        feet(c, t, W, '#8d6e63', 0, 11);
        rr(c, -19, -40, 38, 34, 5, '#b08968'); rr(c, -14, -35, 28, 16, 3, '#ddb892', false);
        line(c, 0, -40, 0, -52); ell(c, 0, -54, 3.5, 3.5, '#e63946');
        c.save(); c.translate(21, -26); c.rotate(t * 3); rr(c, -2, -7, 4, 14, 1, '#ffd166'); rr(c, -7, -2, 14, 4, 1, '#ffd166'); c.restore();
        evilEyes(c, -3, -28, 7, 4.4, { white: '#ffe8a1', pupil: '#d62828' });
        c.beginPath(); for (let i = 0; i <= 6; i++) c.lineTo(-13 + i * 3.5, -13 + (i % 2 ? 3 : 0)); c.strokeStyle = INK; c.stroke();
        ell(c, -12, -37, 3, 2, '#7f5539', false); ell(c, 11, -10, 4, 2.5, '#7f5539', false); break; }
      case 'bell': {
        c.save(); c.translate(0, -52); c.rotate(Math.sin(t * 8) * 0.18); c.translate(0, 52);
        c.beginPath(); c.moveTo(-22, -10); c.quadraticCurveTo(-18, -14, -16, -30); c.quadraticCurveTo(-14, -52, 0, -52); c.quadraticCurveTo(14, -52, 16, -30); c.quadraticCurveTo(18, -14, 22, -10); c.closePath();
        c.fillStyle = '#f4c430'; c.fill(); c.strokeStyle = INK; c.stroke();
        ell(c, 0, -5, 5, 5, '#b8860b'); ell(c, 0, -55, 4, 4, '#b8860b');
        evilEyes(c, -2, -31, 6.5, 4.6, { pupil: '#8b0000' }); fangs(c, -2, -20, 5);
        c.restore();
        c.globalAlpha = 0.6; c.lineWidth = 1.8; for (const sx of [-1, 1]) { c.beginPath(); c.arc(sx * 26, -30, 6 + (t * 12 % 8), -0.6 + (sx < 0 ? Math.PI : 0), 0.6 + (sx < 0 ? Math.PI : 0)); c.strokeStyle = '#f4c430'; c.stroke(); } c.globalAlpha = 1; c.lineWidth = 2.4;
        break; }
      case 'imp': {
        feet(c, t, W, '#a4551f', 0, 7);
        poly(c, [-10, -30, -15, -44, -5, -34], '#c26a2a'); poly(c, [10, -30, 15, -44, 5, -34], '#c26a2a');
        ell(c, 0, -20, 15, 16, '#e09f5a');
        for (const [dx, dy] of [[-7, -27], [6, -10], [9, -24], [-9, -12]]) ell(c, dx, dy, 1.8, 1.8, '#8a4b17', false);
        evilEyes(c, -2, -23, 5.5, 4, { pupil: '#8a2b0a' }); fangs(c, -2, -13, 5);
        c.beginPath(); c.moveTo(12, -12); c.quadraticCurveTo(26, -10, 22, -24); c.strokeStyle = INK; c.stroke(); poly(c, [22, -24, 18, -30, 27, -29], '#c26a2a'); break; }
      case 'mud': {
        c.beginPath(); c.moveTo(-26, 0); c.quadraticCurveTo(-30, -18, -16, -22 + Math.sin(t * 4) * 2); c.quadraticCurveTo(-12, -40, 2, -38 + Math.sin(t * 4 + 1) * 2); c.quadraticCurveTo(16, -40, 18, -22); c.quadraticCurveTo(30, -18, 26, 0); c.closePath();
        c.fillStyle = '#7f5539'; c.fill(); c.strokeStyle = INK; c.stroke();
        ell(c, -14, -8, 4, 2.5, '#9c6644', false); ell(c, 14, -12, 3, 2, '#9c6644', false);
        evilEyes(c, -1, -24, 7, 5, { pupil: '#3a5a40' }); fangs(c, -1, -13, 6);
        // paw print
        ell(c, 16, -3, 2.5, 2, '#5e3b22', false); for (const d of [-3, 0, 3]) ell(c, 16 + d, -7, 1, 1, '#5e3b22', false); break; }
      case 'clock': {
        feet(c, t, W, '#c1121f');
        for (const sx of [-1, 1]) { ell(c, sx * 15, -51 + Math.abs(Math.sin(t * 14)) * 2, 8, 6, '#ffd166'); }
        rr(c, -2, -58, 4, 6, 1, '#343a40');
        ell(c, 0, -27, 23, 23, '#e63946'); ell(c, 0, -27, 17.5, 17.5, '#fffbe6');
        c.lineWidth = 2.6; line(c, 0, -27, 0, -39); line(c, 0, -27, 8, -23); c.lineWidth = 2.4;
        evilEyes(c, -1, -31, 7, 4.2, { white: '#fffbe6', pupil: '#c1121f' }); fangs(c, -1, -18, 5); break; }
    }
    // crown
    if (o.boss || o.alpha) {
      const cy = (T.shape === 'cone' || T.shape === 'toaster' || T.shape === 'vacuum' || T.shape === 'clock' || T.shape === 'bell') ? -66 : -58;
      const col = o.boss ? '#ffd700' : '#dfe6ee';
      poly(c, [-13, cy + 10, -15, cy - 5, -7, cy + 2, 0, cy - 9, 7, cy + 2, 15, cy - 5, 13, cy + 10], col);
      ell(c, 0, cy + 5, 2.6, 2.6, o.boss ? '#e63946' : '#b06bff', false);
    }
    c.restore();
  };

  // ───────────────────────── SCENERY ─────────────────────────
  // Drawn over the fighters: light shafts, the hearth's glow, drifting motes and a dark foreground for depth.
  A.drawAtmos = function (c, tier, t) {
    const r = PT.realmOf(tier), W = 1000, H = 500, night = r.deco === 'city' || r.deco === 'reeds' || r.deco === 'stars';
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) {
      const x = 560 + i * 140 + Math.sin(t * 0.13 + i * 1.7) * 36, g = c.createLinearGradient(x, 0, x - 250, H);
      g.addColorStop(0, night ? 'rgba(150,170,255,' + (0.06 + 0.02 * Math.sin(t * 0.5 + i)) + ')' : 'rgba(255,226,150,' + (0.05 + 0.02 * Math.sin(t * 0.5 + i)) + ')');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 60 + i * 12, 0); c.lineTo(x - 210, H); c.lineTo(x - 330, H); c.fill();
    }
    const hg = c.createRadialGradient(125, 345, 10, 125, 345, 250);
    hg.addColorStop(0, 'rgba(255,186,90,' + (0.3 + 0.05 * Math.sin(t * 2.2)) + ')'); hg.addColorStop(1, 'rgba(255,186,90,0)');
    c.fillStyle = hg; c.fillRect(0, 90, 380, 410);
    for (let i = 0; i < 28; i++) {
      const p = (t * 0.028 * (1 + (i % 3) * 0.45) + i * 0.137) % 1, x = (i * 173.7 + Math.sin(t * 0.5 + i) * 34) % W, y = H - 30 - p * 390;
      c.globalAlpha = Math.sin(p * Math.PI) * (night ? 0.85 : 0.5);
      c.fillStyle = night || i % 4 === 0 ? '#ffe9a6' : '#ffffff';
      c.beginPath(); c.arc(x, y, 1.4 + (i % 3) * 0.9, 0, TAU); c.fill();
    }
    c.restore();
    // foreground: out-of-focus foliage in the corners and a fringe of grass along the bottom edge
    const dark = shade(r.ground, -0.62), mid = shade(r.ground, -0.45);
    c.fillStyle = dark; c.globalAlpha = 0.92;
    c.beginPath(); c.ellipse(-30, H + 14, 150, 62, 0.25, 0, TAU); c.fill();
    c.beginPath(); c.ellipse(W + 30, H + 14, 170, 70, -0.25, 0, TAU); c.fill();
    c.globalAlpha = 1;
    for (let x = -6; x < W + 10; x += 13) {
      const k = Math.sin(x * 12.9898) * 43758.5453, rr0 = k - Math.floor(k), hgt = 12 + rr0 * 20, sw = Math.sin(t * 1.6 + x * 0.05) * 4;
      c.fillStyle = rr0 > 0.5 ? dark : mid;
      c.beginPath(); c.moveTo(x - 5, H + 2); c.quadraticCurveTo(x - 1 + sw * 0.4, H - hgt * 0.6, x + sw, H - hgt); c.quadraticCurveTo(x + 3 + sw * 0.4, H - hgt * 0.5, x + 6, H + 2); c.fill();
    }
    // shade under the HUD so the bars read against any sky
    const tg = c.createLinearGradient(0, 0, 0, 84); tg.addColorStop(0, 'rgba(16,10,40,.5)'); tg.addColorStop(1, 'rgba(16,10,40,0)');
    c.fillStyle = tg; c.fillRect(0, 0, W, 84);
  };
  let bg = null, bgKey = '', bgT = -9;
  A.drawScene = function (c, tier, t, W, H) {
    const m = c.getTransform ? c.getTransform() : null;
    if (!m || typeof m.a !== 'number' || !isFinite(m.a) || m.a <= 0 || !G.document) return paintScene(c, tier, t, W, H);
    const k = m.a, w = Math.ceil(W * k), h = Math.ceil(H * k), key = tier + ':' + w + ':' + h;
    if (!bg) bg = G.document.createElement('canvas');
    if (key !== bgKey || t - bgT > 0.09 || t < bgT) {
      if (bg.width !== w || bg.height !== h) { bg.width = w; bg.height = h; }
      const b = bg.getContext('2d'); b.setTransform(k, 0, 0, k, 0, 0); b.globalAlpha = 1;
      paintScene(b, tier, t, W, H); bgKey = key; bgT = t;
    }
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(bg, Math.round(m.e), Math.round(m.f)); c.restore();
  };
  function paintScene(c, tier, t, W, H) {
    const r = PT.realmOf(tier), GY = PT.FIELD.GROUND - 70, FH = H - GY;
    const night = r.deco === 'city' || r.deco === 'reeds' || r.deco === 'stars';
    const rnd = (i) => { const k = Math.sin(i * 127.1 + tier * 311.7) * 43758.5453; return k - Math.floor(k); };
    // sky: deep overhead, glowing at the horizon
    const top = night ? shade(r.sky[0], -0.4) : mix(r.sky[0], '#33238a', 0.62), mid = night ? r.sky[0] : mix(r.sky[0], r.sky[1], 0.35), hor = night ? mix(r.sky[1], '#ffb38a', 0.2) : mix(r.sky[1], '#ffe6b0', 0.5);
    const g = c.createLinearGradient(0, 0, 0, GY);
    g.addColorStop(0, top); g.addColorStop(0.5, mid); g.addColorStop(1, hor);
    c.fillStyle = g; c.fillRect(0, 0, W, GY + 2);
    // stars (faint by day, where the sky is darkest)
    for (let i = 0; i < (night ? 70 : 22); i++) {
      const x = rnd(i) * W, y = rnd(i + 99) * (night ? GY - 70 : 110);
      c.globalAlpha = (night ? 0.35 + 0.6 * Math.abs(Math.sin(t * 0.9 + i)) : 0.3 * (1 - y / 110) * (0.5 + 0.5 * Math.sin(t + i)));
      c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, i % 7 === 0 ? 1.8 : 1, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
    // sun or moon, with bloom
    const SX = 800, SY = night ? 78 : 104;
    c.save(); c.globalCompositeOperation = 'lighter';
    const bl = c.createRadialGradient(SX, SY, 6, SX, SY, night ? 170 : 250);
    bl.addColorStop(0, night ? 'rgba(210,220,255,.5)' : 'rgba(255,238,170,.75)'); bl.addColorStop(0.35, night ? 'rgba(160,170,255,.14)' : 'rgba(255,200,120,.26)'); bl.addColorStop(1, 'rgba(255,200,120,0)');
    c.fillStyle = bl; c.fillRect(SX - 260, SY - 260, 520, 520);
    c.restore();
    const dg = c.createRadialGradient(SX - 9, SY - 10, 2, SX, SY, night ? 31 : 37);
    dg.addColorStop(0, '#ffffff'); dg.addColorStop(0.6, night ? '#f1eede' : '#fff3bd'); dg.addColorStop(1, night ? '#cfcbe0' : '#ffd77a');
    c.fillStyle = dg; c.beginPath(); c.arc(SX, SY, night ? 31 : 37, 0, TAU); c.fill();
    if (night) { c.fillStyle = 'rgba(150,140,190,.35)'; for (const [dx, dy, rr0] of [[-9, -6, 6], [8, 5, 8], [3, -14, 4], [-12, 11, 4]]) { c.beginPath(); c.arc(SX + dx, SY + dy, rr0, 0, TAU); c.fill(); } }
    // clouds: two drifting layers, lit from above and shaded underneath
    const cloud = (x, y, s, al) => {
      const cg = c.createLinearGradient(0, y - 26 * s, 0, y + 16 * s);
      cg.addColorStop(0, night ? '#8f8cc4' : '#ffffff'); cg.addColorStop(1, night ? mix(top, '#6a5aa8', 0.5) : mix(mid, '#c79ad6', 0.55));
      c.globalAlpha = al; c.fillStyle = cg; c.beginPath();
      for (const [dx, dy, rr0] of [[-34, 4, 15], [-14, -6, 22], [12, -12, 26], [38, -2, 19], [58, 6, 12]]) { c.moveTo(x + dx * s + rr0 * s, y + dy * s); c.arc(x + dx * s, y + dy * s, rr0 * s, 0, TAU); }
      c.rect(x - 40 * s, y + 2 * s, 100 * s, 12 * s); c.fill();
    };
    for (let i = 0; i < 3; i++) cloud(((i * 420 + 90 + t * 4) % (W + 320)) - 160, 150 + i * 26, 1.25, night ? 0.3 : 0.55);
    for (let i = 0; i < 4; i++) cloud(((i * 300 + t * (9 + i * 2)) % (W + 260)) - 130, 56 + i * 30, 0.8 + (i % 2) * 0.25, night ? 0.4 : 0.9);
    c.globalAlpha = 1;
    // three ranges of hills, each fading into the horizon haze
    const range = (fn, c0, c1, peak) => {
      const hg = c.createLinearGradient(0, GY - peak, 0, GY); hg.addColorStop(0, c0); hg.addColorStop(1, c1);
      c.fillStyle = hg; c.beginPath(); c.moveTo(0, GY + 2);
      for (let x = 0; x <= W; x += 10) c.lineTo(x, fn(x));
      c.lineTo(W, GY + 2); c.fill();
    };
    const f0 = (x) => GY - 78 - Math.abs(Math.sin(x * 0.0085 + tier * 1.3)) * 78 - Math.sin(x * 0.023 + 1) * 12;
    const f1 = (x) => GY - 66 - Math.sin(x * 0.006 + tier) * 38 - Math.sin(x * 0.017) * 14;
    const f2 = (x) => GY - 30 - Math.sin(x * 0.009 + 2 + tier) * 24 - Math.sin(x * 0.023) * 8;
    range(f0, mix(r.hill2, top, 0.5), mix(r.hill2, hor, 0.72), 170);
    // snow or light catching the far peaks
    c.fillStyle = rgba(night ? '#b9b6e8' : '#ffffff', 0.2);
    for (let x = 40; x < W; x += 10) { const y = f0(x); if (y < f0(x - 10) && y < f0(x + 10)) { c.beginPath(); c.moveTo(x, y); c.lineTo(x - 26, y + 30); c.lineTo(x - 8, y + 22); c.lineTo(x + 4, y + 34); c.lineTo(x + 22, y + 24); c.closePath(); c.fill(); } }
    const mist = (y0, y1, al) => { const mg = c.createLinearGradient(0, y0, 0, y1); mg.addColorStop(0, rgba(hor, 0)); mg.addColorStop(1, rgba(hor, al)); c.fillStyle = mg; c.fillRect(0, y0, W, y1 - y0); };
    mist(GY - 110, GY, 0.5);
    range(f1, mix(r.hill2, top, 0.12), mix(r.hill2, hor, 0.4), 120);
    mist(GY - 70, GY, 0.35);
    range(f2, shade(r.hill, 0.06), shade(r.hill, -0.2), 64);
    // a tree line along the nearest ridge
    c.fillStyle = shade(r.hill, -0.3);
    for (let x = 6; x < W; x += 17) { const y = f2(x), s = 5 + rnd(x) * 6; c.beginPath(); c.arc(x, y - s * 0.4, s, 0, TAU); c.arc(x + s * 0.9, y - s * 0.1, s * 0.7, 0, TAU); c.fill(); }
    // woods and field patches on the middle range, so the hills are not bare
    for (let i = 0; i < 70; i++) {
      const x = rnd(i + 500) * W, top = f1(x), y = top + 8 + rnd(i + 600) * Math.max(4, GY - top - 34);
      if (y > f2(x) - 2) continue;
      c.fillStyle = rgba(shade(r.hill2, rnd(i) > 0.4 ? -0.28 : 0.14), 0.5);
      c.beginPath(); c.ellipse(x, y, 9 + rnd(i + 1) * 16, 3 + rnd(i + 2) * 4, 0, 0, TAU); c.fill();
    }
    deco(c, r, t, W, GY);
    // birds far off by day
    if (!night) { c.strokeStyle = rgba(top, 0.55); c.lineWidth = 1.6; c.lineCap = 'round'; for (let i = 0; i < 5; i++) { const bx = ((i * 97 + t * 14) % (W + 80)) - 40, by = 120 + i * 13 + Math.sin(t * 0.7 + i) * 8, fl = Math.sin(t * 7 + i * 2) * 3; c.beginPath(); c.moveTo(bx - 6, by - fl); c.quadraticCurveTo(bx - 2, by - 3, bx, by); c.quadraticCurveTo(bx + 2, by - 3, bx + 6, by - fl); c.stroke(); } }
    // ground: bright at the horizon, darker toward the viewer, in soft bands
    const gg = c.createLinearGradient(0, GY, 0, H);
    gg.addColorStop(0, mix(r.ground, hor, 0.3)); gg.addColorStop(0.18, r.ground); gg.addColorStop(1, shade(r.ground, -0.45));
    c.fillStyle = gg; c.fillRect(0, GY, W, FH);
    c.fillStyle = rgba(hor, 0.5); c.fillRect(0, GY, W, 2);
    c.fillStyle = 'rgba(20,10,50,.055)';
    for (let i = 0; i < 7; i += 2) { const y0 = GY + FH * Math.pow(i / 7, 1.5), y1 = GY + FH * Math.pow((i + 1) / 7, 1.5); c.fillRect(0, y0, W, y1 - y0); }
    // mottled earth and grass, then slow cloud shadows drifting across
    for (let i = 0; i < 46; i++) {
      const y = GY + 6 + rnd(i + 700) * (FH - 10), s = 0.5 + (y - GY) / FH * 1.3, x = rnd(i + 800) * W;
      c.fillStyle = rgba(shade(r.ground, rnd(i) > 0.5 ? 0.22 : -0.3), 0.13);
      c.beginPath(); c.ellipse(x, y, (30 + rnd(i + 5) * 50) * s, (5 + rnd(i + 6) * 7) * s, 0, 0, TAU); c.fill();
    }
    for (let i = 0; i < 3; i++) {
      const x = ((i * 430 + t * 7) % (W + 500)) - 250, y = GY + 30 + i * 34, cs = c.createRadialGradient(x, y, 10, x, y, 190);
      cs.addColorStop(0, 'rgba(20,10,50,' + (night ? 0.1 : 0.16) + ')'); cs.addColorStop(1, 'rgba(20,10,50,0)');
      c.save(); c.translate(0, y); c.scale(1, 0.22); c.translate(0, -y); c.fillStyle = cs; c.beginPath(); c.arc(x, y, 190, 0, TAU); c.fill(); c.restore();
    }
    // the worn path to the door
    const PY = PT.FIELD.GROUND - 4, dirt = mix(r.ground, night ? '#8f86b0' : '#d6b47c', 0.6);
    const pth = (grow, col, al) => { c.globalAlpha = al; c.fillStyle = col; c.beginPath(); c.moveTo(70, PY + 4); c.bezierCurveTo(300, PY - 40 - grow, 700, PY - 6 - grow, W + 10, PY - 26 - grow); c.lineTo(W + 10, PY + 34 + grow); c.bezierCurveTo(700, PY + 46 + grow, 300, PY + 30 + grow, 70, PY + 4); c.closePath(); c.fill(); };
    pth(5, shade(r.ground, -0.3), 0.3); pth(0, dirt, 0.4);
    c.globalAlpha = 1;
    for (let i = 0; i < 34; i++) { const x = 170 + rnd(i + 7) * 820, y = PY - 18 + rnd(i + 40) * 46, s = 1.5 + rnd(i + 3) * 2.6; c.fillStyle = shade(dirt, rnd(i) > 0.5 ? 0.25 : -0.3); c.globalAlpha = 0.55; c.beginPath(); c.ellipse(x, y, s * 1.5, s, 0, 0, TAU); c.fill(); }
    c.globalAlpha = 1;
    // grass tufts, pebbles and little flowers, larger toward the viewer
    for (let i = 0; i < 54; i++) {
      const y = GY + 10 + rnd(i + 200) * (FH - 34), x = rnd(i + 300) * W, s = 0.55 + (y - GY) / FH * 1.1, kind = rnd(i + 400);
      if (y > PY - 22 && y < PY + 34 && kind < 0.8) continue; // keep the path clear
      if (kind < 0.62) {
        const sw = Math.sin(t * 1.5 + i) * 2.5 * s;
        c.strokeStyle = shade(r.ground, rnd(i) > 0.5 ? -0.3 : 0.2); c.lineWidth = 2 * s; c.lineCap = 'round';
        c.beginPath(); c.moveTo(x - 5 * s, y); c.quadraticCurveTo(x - 4 * s, y - 6 * s, x - 6 * s + sw, y - 11 * s); c.moveTo(x, y); c.quadraticCurveTo(x, y - 8 * s, x + sw, y - 15 * s); c.moveTo(x + 5 * s, y); c.quadraticCurveTo(x + 5 * s, y - 6 * s, x + 7 * s + sw, y - 10 * s); c.stroke();
      } else if (kind < 0.8) {
        c.fillStyle = 'rgba(14,4,34,.25)'; c.beginPath(); c.ellipse(x + 2 * s, y + 2 * s, 9 * s, 3 * s, 0, 0, TAU); c.fill();
        const rg0 = c.createLinearGradient(0, y - 8 * s, 0, y + 3 * s); rg0.addColorStop(0, night ? '#a9a6c8' : '#e9e4f0'); rg0.addColorStop(1, night ? '#4a4670' : '#8b84a6');
        c.fillStyle = rg0; c.beginPath(); c.ellipse(x, y - 2 * s, 8 * s, 5.5 * s, 0, 0, TAU); c.fill();
      } else {
        const col = [r.tint || '#ff8fab', '#ffd166', '#ffffff', '#c8b6ff'][i % 4];
        c.strokeStyle = shade(r.ground, -0.3); c.lineWidth = 1.6 * s; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 9 * s); c.stroke();
        c.fillStyle = col; for (let q = 0; q < 5; q++) { c.beginPath(); c.arc(x + Math.cos(q * 1.257) * 3 * s, y - 10 * s + Math.sin(q * 1.257) * 3 * s, 2.2 * s, 0, TAU); c.fill(); }
        c.fillStyle = '#ffb703'; c.beginPath(); c.arc(x, y - 10 * s, 1.6 * s, 0, TAU); c.fill();
      }
    }
    c.lineWidth = 2.4;
  }

  // A leafy tree, a pine and a ground shadow: the building blocks of the scenery.
  function gshadow(c, x, y, rx) { c.save(); c.translate(x, y); c.scale(1, 0.25); const g = c.createRadialGradient(0, 0, 1, 0, 0, rx); g.addColorStop(0, 'rgba(14,4,34,.42)'); g.addColorStop(1, 'rgba(14,4,34,0)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, rx, 0, TAU); c.fill(); c.restore(); }
  function tree(c, x, y, s, leaf, t, i) {
    gshadow(c, x + 6 * s, y, 34 * s);
    const tg = c.createLinearGradient(x - 6 * s, 0, x + 6 * s, 0); tg.addColorStop(0, '#8a5a34'); tg.addColorStop(1, '#4a2c15');
    c.fillStyle = tg; c.beginPath(); c.moveTo(x - 7 * s, y); c.quadraticCurveTo(x - 3 * s, y - 20 * s, x - 4 * s, y - 46 * s); c.lineTo(x + 4 * s, y - 46 * s); c.quadraticCurveTo(x + 3 * s, y - 20 * s, x + 8 * s, y); c.fill();
    const sw = Math.sin(t * 0.9 + i) * 1.5 * s, dk = shade(leaf, -0.3), lt = shade(leaf, 0.2);
    for (const [dx, dy, rr0, col] of [[-16, -52, 20, dk], [16, -50, 21, dk], [0, -42, 22, dk], [-12, -66, 19, leaf], [13, -68, 18, leaf], [0, -58, 24, leaf], [-4, -80, 17, lt], [8, -74, 12, lt]]) ell(c, x + dx * s + sw, y + dy * s, rr0 * s, rr0 * s * 0.92, col, false);
  }
  function pine(c, x, y, s, col, snow) {
    gshadow(c, x + 5 * s, y, 26 * s);
    c.fillStyle = '#5a3a20'; c.fillRect(x - 3 * s, y - 12 * s, 6 * s, 12 * s);
    for (let k = 0; k < 4; k++) {
      const by = y - 8 * s - k * 17 * s, hw = (26 - k * 5) * s, ty = by - 28 * s;
      c.fillStyle = col; c.beginPath(); c.moveTo(x - hw, by); c.lineTo(x, ty); c.lineTo(x + hw, by); c.closePath(); c.fill();
      c.fillStyle = shade(col, -0.32); c.beginPath(); c.moveTo(x, ty); c.lineTo(x + hw, by); c.lineTo(x + hw * 0.2, by); c.closePath(); c.fill();
      if (snow) { c.fillStyle = '#f4f9ff'; c.beginPath(); c.moveTo(x, ty); c.lineTo(x - hw * 0.62, by - 9 * s); c.lineTo(x - hw * 0.2, by - 12 * s); c.lineTo(x + hw * 0.1, by - 8 * s); c.lineTo(x + hw * 0.5, by - 12 * s); c.closePath(); c.fill(); }
    }
  }
  function deco(c, r, t, W, GY) {
    c.save(); c.lineWidth = 2;
    const each = (n, f) => { for (let i = 0; i < n; i++) f(170 + ((i * 263.7) % (W - 190)), i); };
    const far = (n, f) => { for (let i = 0; i < n; i++) f(((i * 197.3 + 60) % W), i); };
    const glow = (x, y, rad, col, al) => { c.save(); c.globalCompositeOperation = 'lighter'; const g = c.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, rgba(col, al)); g.addColorStop(1, rgba(col, 0)); c.fillStyle = g; c.beginPath(); c.arc(x, y, rad, 0, TAU); c.fill(); c.restore(); };
    switch (r.deco) {
      case 'flowers':
        far(9, (x, i) => tree(c, x, GY - 2, 0.42 + (i % 3) * 0.08, mix('#4f9a57', r.sky[1], 0.35), t, i));
        // a rail fence wandering along the meadow's edge
        for (let x = 300; x < W; x += 46) { c.fillStyle = '#8a5a34'; c.fillRect(x, GY - 14, 5, 18); c.fillStyle = '#b98556'; c.fillRect(x + 1, GY - 14, 2, 18); }
        c.fillStyle = '#a8703f'; c.fillRect(300, GY - 11, W - 300, 3); c.fillRect(300, GY - 4, W - 300, 3);
        each(9, (x, i) => { const y = GY + 6; line(c, x, y, x, y - 18, '#3f8a4a', 2.4); const col = ['#ff8fab', '#ffd166', '#c8b6ff', '#ffffff'][i % 4];
          for (let k = 0; k < 6; k++) ell(c, x + Math.cos(k * 1.047 + t * 0.4) * 6, y - 20 + Math.sin(k * 1.047 + t * 0.4) * 6, 4.2, 4.2, col, false); ell(c, x, y - 20, 3.2, 3.2, '#ffb703', false); });
        for (let i = 0; i < 3; i++) { const bx = 300 + i * 240 + Math.sin(t * 0.6 + i * 2) * 60, by = GY - 30 + Math.sin(t * 1.7 + i) * 16, fl = Math.abs(Math.sin(t * 9 + i)); c.fillStyle = ['#ffd166', '#ff8fab', '#bde0fe'][i]; c.beginPath(); c.ellipse(bx - 3, by, 4 * fl + 1, 5, 0, 0, TAU); c.ellipse(bx + 3, by, 4 * fl + 1, 5, 0, 0, TAU); c.fill(); }
        break;
      case 'trees':
        far(14, (x, i) => tree(c, x, GY - 4, 0.5 + (i % 3) * 0.1, mix('#2f6b3a', r.sky[1], 0.4), t, i));
        each(7, (x, i) => tree(c, x, GY + 8, 1 + (i % 3) * 0.22, i % 2 ? '#2f7a40' : '#3b8f4c', t, i));
        each(5, (x, i) => { const mx = x + 40, my = GY + 14; c.fillStyle = '#f5efe0'; c.fillRect(mx - 2, my - 7, 4, 7); ell(c, mx, my - 8, 8, 5.5, '#e0455a', false); ell(c, mx - 3, my - 9, 1.6, 1.4, '#fff', false); ell(c, mx + 3, my - 7.5, 1.2, 1.1, '#fff', false); });
        break;
      case 'palms': {
        const sg = c.createLinearGradient(0, GY - 34, 0, GY); sg.addColorStop(0, '#2b8fd0'); sg.addColorStop(1, '#7fe3ea');
        c.fillStyle = sg; c.fillRect(0, GY - 34, W, 34);
        for (let i = 0; i < 40; i++) { const x = (i * 53.7 + Math.sin(t * 0.8 + i) * 12 + t * 6) % W, y = GY - 30 + (i * 7.3) % 28; c.fillStyle = 'rgba(255,255,255,' + (0.25 + 0.35 * Math.abs(Math.sin(t * 2 + i))) + ')'; c.fillRect(x, y, 14 + (i % 4) * 6, 1.6); }
        glow(800, GY - 18, 130, '#fff3b0', 0.35);
        c.fillStyle = '#fff'; c.beginPath(); c.moveTo(430, GY - 26); c.lineTo(430, GY - 62); c.lineTo(456, GY - 30); c.closePath(); c.fill(); c.fillStyle = '#7a4a22'; c.fillRect(420, GY - 27, 42, 5);
        c.fillStyle = 'rgba(255,255,255,.75)'; c.beginPath(); for (let x = 0; x <= W; x += 20) c.lineTo(x, GY - 1 + Math.sin(x * 0.05 + t * 2) * 2); c.lineTo(W, GY + 4); c.lineTo(0, GY + 4); c.fill();
        each(5, (x, i) => { const y = GY + 6, h = 86 + (i % 2) * 24, lean = 14 + (i % 3) * 6, tx = x + lean, ty = y - h;
          gshadow(c, x + 14, y, 34);
          for (let k = 0; k < 9; k++) { const p0 = k / 9, p1 = (k + 1) / 9, q = (p) => [x + lean * p * p, y - h * p]; const [x0, y0] = q(p0), [x1, y1] = q(p1); c.strokeStyle = k % 2 ? '#9a7445' : '#7a5730'; c.lineWidth = 9 - p0 * 3; c.lineCap = 'butt'; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
          c.lineCap = 'round';
          for (let k = 0; k < 7; k++) { const an = -2.9 + k * 0.46 + Math.sin(t + i + k) * 0.05; c.beginPath(); c.moveTo(tx, ty); c.quadraticCurveTo(tx + Math.cos(an) * 30, ty + Math.sin(an) * 30 - 10, tx + Math.cos(an) * 52, ty + Math.sin(an) * 34 + 14); c.strokeStyle = k % 2 ? '#2f9450' : '#43b866'; c.lineWidth = 7; c.stroke(); }
          ell(c, tx - 3, ty + 4, 4.5, 4.5, '#6b4423', false); ell(c, tx + 4, ty + 5, 4.5, 4.5, '#5a3a20', false); });
        c.lineWidth = 2; break; }
      case 'city': {
        const tower = (x, h, w, col, lit) => { const bgr = c.createLinearGradient(x, 0, x + w, 0); bgr.addColorStop(0, shade(col, 0.16)); bgr.addColorStop(1, shade(col, -0.25)); c.fillStyle = bgr; c.fillRect(x, GY - h, w, h + 2);
          c.fillStyle = shade(col, -0.4); c.fillRect(x + w * 0.3, GY - h - 8, w * 0.4, 8); c.fillRect(x + w * 0.48, GY - h - 22, 2, 14);
          if (lit) for (let yy = GY - h + 9; yy < GY - 8; yy += 14) for (let xx = x + 6; xx < x + w - 8; xx += 12) { const on = (xx * 7 + yy * 3) % 5 < 3; c.fillStyle = on ? ['#ffe66d', '#ff8fd8', '#7df9ff'][Math.floor(xx + yy) % 3] : shade(col, -0.35); c.fillRect(xx, yy, 6, 8); } };
        far(12, (x, i) => tower(x, 70 + (i * 37) % 80, 44 + (i * 11) % 24, mix('#2b2a5c', r.sky[1], 0.45), false));
        each(9, (x, i) => tower(x, 90 + (i * 47) % 120, 52 + (i * 13) % 30, '#1d1c44', true));
        glow(420, GY - 150, 60, '#ff5fb8', 0.5); c.fillStyle = '#ff8fd8'; c.fillRect(398, GY - 156, 44, 12);
        each(6, (x, i) => { const lx = x + 26; c.fillStyle = '#14132e'; c.fillRect(lx - 1.5, GY - 46, 3, 50); c.fillRect(lx - 1.5, GY - 46, 14, 3); glow(lx + 12, GY - 40, 30, '#ffe6a0', 0.6); c.fillStyle = '#fff6d0'; c.beginPath(); c.arc(lx + 12, GY - 41, 3.5, 0, TAU); c.fill(); });
        break; }
      case 'snow':
        far(12, (x, i) => pine(c, x, GY - 3, 0.5 + (i % 3) * 0.1, mix('#3f7d6a', r.sky[1], 0.45), true));
        each(7, (x, i) => pine(c, x, GY + 8, 1 + (i % 3) * 0.24, '#2f6b5a', true));
        { const sx0 = 560, sy0 = GY + 12; gshadow(c, sx0 + 6, sy0, 26); ell(c, sx0, sy0 - 12, 15, 13, '#f4f9ff', false); ell(c, sx0, sy0 - 32, 10.5, 10, '#f4f9ff', false); c.fillStyle = '#ff8a3d'; c.beginPath(); c.moveTo(sx0 + 2, sy0 - 32); c.lineTo(sx0 + 14, sy0 - 30); c.lineTo(sx0 + 2, sy0 - 28); c.fill(); c.fillStyle = '#2a1a33'; c.fillRect(sx0 - 5, sy0 - 36, 2.4, 2.4); c.fillRect(sx0 + 2, sy0 - 36, 2.4, 2.4); c.fillStyle = '#c1121f'; c.fillRect(sx0 - 9, sy0 - 24, 18, 4); }
        for (let i = 0; i < 70; i++) { const x = (i * 97.3 + Math.sin(t + i) * 20) % W, y = (i * 61.7 + t * (30 + (i % 3) * 16)) % (GY + 110); c.fillStyle = 'rgba(255,255,255,' + (0.55 + (i % 3) * 0.2) + ')'; c.beginPath(); c.arc(x, y, 1.4 + (i % 3) * 0.9, 0, TAU); c.fill(); }
        break;
      case 'cactus':
        far(5, (x, i) => { const w = 110 + (i % 3) * 50, h = 52 + (i % 2) * 30, col = mix('#b8643a', r.sky[1], 0.4), mg = c.createLinearGradient(x, 0, x + w, 0); mg.addColorStop(0, shade(col, 0.15)); mg.addColorStop(1, shade(col, -0.25));
          c.fillStyle = mg; c.beginPath(); c.moveTo(x - 16, GY); c.lineTo(x + 6, GY - h); c.lineTo(x + w - 6, GY - h); c.lineTo(x + w + 16, GY); c.fill();
          c.strokeStyle = rgba(shade(col, -0.4), 0.5); c.lineWidth = 1.5; for (let k = 1; k < 4; k++) { c.beginPath(); c.moveTo(x - 16 + k * 5, GY - h * k / 4); c.lineTo(x + w + 16 - k * 5, GY - h * k / 4); c.stroke(); } });
        each(6, (x, i) => { const y = GY + 8, h = 50 + (i % 3) * 18, col = '#4f9d69'; gshadow(c, x + 6, y, 26);
          rr(c, x - 8, y - h, 16, h, 8, col, false); rr(c, x - 22, y - h * 0.7, 9, 24, 4.5, col, false); rr(c, x - 22, y - h * 0.7 + 15, 17, 9, 4.5, col, false); rr(c, x + 13, y - h * 0.55, 9, 20, 4.5, col, false); rr(c, x + 5, y - h * 0.55 + 11, 15, 9, 4.5, col, false);
          c.strokeStyle = 'rgba(20,60,30,.45)'; c.lineWidth = 1; for (const dx of [-4, 0, 4]) { c.beginPath(); c.moveTo(x + dx, y - h + 6); c.lineTo(x + dx, y - 2); c.stroke(); }
          ell(c, x, y - h - 2, 4, 3.4, '#ff5fa2', false); });
        { const tx = ((t * 40) % (W + 100)) - 50, ty = GY + 20 - Math.abs(Math.sin(t * 3)) * 10; c.save(); c.translate(tx, ty); c.rotate(t * 3); c.strokeStyle = '#a8763a'; c.lineWidth = 1.6; for (let k = 0; k < 6; k++) { c.rotate(TAU / 6); c.beginPath(); c.arc(4, 0, 8, 0, TAU); c.stroke(); } c.restore(); }
        break;
      case 'reeds': {
        const pg = c.createLinearGradient(0, GY - 4, 0, GY + 26); pg.addColorStop(0, mix(r.sky[1], '#1d2b4f', 0.5)); pg.addColorStop(1, '#16283a');
        c.fillStyle = pg; c.beginPath(); c.ellipse(590, GY + 10, 360, 18, 0, 0, TAU); c.fill();
        for (let i = 0; i < 9; i++) { c.fillStyle = 'rgba(255,246,214,' + (0.2 + 0.3 * Math.abs(Math.sin(t * 2 + i))) + ')'; c.fillRect(770 + Math.sin(t + i) * 8 - i * 2, GY - 2 + i * 2.6, 34 + i * 3, 1.5); }
        for (let i = 0; i < 6; i++) { const lx = 330 + i * 96, ly = GY + 8 + (i % 3) * 5; c.fillStyle = '#3f8a5a'; c.beginPath(); c.ellipse(lx, ly, 13, 4.5, 0, 0.5, TAU); c.fill(); if (i % 2) ell(c, lx + 2, ly - 3, 3.4, 3, '#ff9ecb', false); }
        each(16, (x, i) => { const y = GY + 12, h = 46 + (i % 4) * 14, sw = Math.sin(t * 1.5 + i) * 4; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + sw, y - h / 2, x + sw * 1.6, y - h); c.strokeStyle = i % 2 ? '#5a8f6a' : '#3f6f52'; c.lineWidth = 3; c.stroke(); c.lineWidth = 2; ell(c, x + sw * 1.6, y - h - 6, 3.6, 10, '#7a5c3a', false); });
        for (let i = 0; i < 16; i++) { const x = (i * 173.1 + Math.sin(t * 0.7 + i) * 30) % W, y = GY - 10 - (i * 37) % 150 + Math.sin(t + i * 2) * 10, al = 0.4 + 0.6 * Math.abs(Math.sin(t * 2 + i)); glow(x, y, 11, '#d9ffb3', al * 0.8); }
        break; }
      case 'clouds':
        ['#ff8fab', '#ffb36b', '#ffd166', '#90e0a0', '#8ecae6', '#b9a0ff'].forEach((col, k) => { c.globalAlpha = 0.5; c.lineWidth = 7; c.beginPath(); c.arc(560, GY + 50, 320 - k * 7, Math.PI * 1.06, Math.PI * 1.94); c.strokeStyle = col; c.stroke(); }); c.globalAlpha = 1; c.lineWidth = 2;
        each(9, (x, i) => { const y = GY - 4 - (i % 3) * 30 + Math.sin(t * 0.6 + i) * 4, cg = c.createLinearGradient(0, y - 36, 0, y + 22); cg.addColorStop(0, '#ffffff'); cg.addColorStop(1, mix(r.sky[0], '#b9a0e6', 0.6));
          c.fillStyle = cg; c.beginPath(); for (const [dx, dy, rr0] of [[0, 0, 26], [28, -14, 32], [62, -2, 25], [88, 6, 16], [-20, 8, 15]]) { c.moveTo(x + dx + rr0, y + dy); c.arc(x + dx, y + dy, rr0, 0, TAU); } c.fill(); });
        break;
      case 'stars': {
        c.save(); c.globalCompositeOperation = 'lighter';
        ['#6bffd0', '#8a7bff', '#ff7bd5'].forEach((col, k) => { c.beginPath(); for (let x = 0; x <= W; x += 20) c.lineTo(x, 70 + k * 30 + Math.sin(x * 0.006 + t * 0.4 + k * 2) * 26); for (let x = W; x >= 0; x -= 20) c.lineTo(x, 130 + k * 30 + Math.sin(x * 0.005 + t * 0.3 + k) * 30); const ag = c.createLinearGradient(0, 60 + k * 30, 0, 170 + k * 30); ag.addColorStop(0, rgba(col, 0)); ag.addColorStop(0.5, rgba(col, 0.16)); ag.addColorStop(1, rgba(col, 0)); c.fillStyle = ag; c.fill(); });
        c.restore();
        each(7, (x, i) => { const y = GY + 6, h = 80 + (i % 3) * 46, col = ['#7b6bff', '#4cc9f0', '#c77dff'][i % 3]; glow(x, y - h * 0.5, h * 0.75, col, 0.3);
          const cg = c.createLinearGradient(x - 16, 0, x + 16, 0); cg.addColorStop(0, shade(col, 0.45)); cg.addColorStop(0.5, col); cg.addColorStop(1, shade(col, -0.55));
          c.fillStyle = cg; c.beginPath(); c.moveTo(x - 15, y); c.lineTo(x - 9, y - h); c.lineTo(x, y - h - 28); c.lineTo(x + 9, y - h); c.lineTo(x + 15, y); c.closePath(); c.fill();
          c.fillStyle = 'rgba(255,255,255,.45)'; c.beginPath(); c.moveTo(x - 9, y - h); c.lineTo(x, y - h - 28); c.lineTo(x - 2, y); c.lineTo(x - 15, y); c.closePath(); c.fill(); });
        for (let i = 0; i < 5; i++) { const p = (t * 0.25 + i * 0.37) % 1; c.globalAlpha = 1 - p; line(c, 300 + i * 150 - p * 160, 20 + p * 160, 326 + i * 150 - p * 160, -6 + p * 160, '#fff6b0', 2); } c.globalAlpha = 1;
        break; }
    }
    c.restore();
  }

  // The home: grows with the tier. hpPct drives the barrier glow. d = defense levels.
  A.drawHome = function (c, tier, t, hpPct, d, fx, imp) {
    imp = imp || {};
    const X = PT.FIELD.HOME_X - 50, Y = PT.FIELD.GROUND - 28;
    c.save(); setup(c); c.translate(X, Y);
    const wallCols = ['#ffe5d0', '#fff1c9', '#e6f4ff', '#f2d6c9', '#d9b38c', '#f7e1b5', '#e9e4f5', '#ffffff', '#ddd6f3'];
    const roofCols = ['#e76f51', '#588157', '#219ebc', '#6d597a', '#7f5539', '#e09f3e', '#52528c', '#8ecae6', '#5a189a'];
    const k = Math.min(tier, 8), wall = wallCols[k], roof = roofCols[k];
    const w = 96 + Math.min(k, 6) * 5, h = 74 + Math.min(k, 8) * 7;
    const dx = 26, dy = -14, rh = 44 + k * 3, ov = 11, lerp = (p, q, f) => [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
    const path = (pts) => { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.closePath(); };
    // shadow the house throws on the ground
    c.save(); c.fillStyle = 'rgba(18,5,42,.34)'; path([[-w / 2 - 8, 2], [w / 2, 5], [w / 2 + dx + 58, dy + 16], [w / 2 + dx + 34, dy - 4], [w / 2 + dx, dy], [w / 2, 0]]); c.fill();
    c.translate(0, 5); c.scale(1, 0.2); const hs = c.createRadialGradient(0, 0, 4, 0, 0, w * 0.8); hs.addColorStop(0, 'rgba(18,5,42,.5)'); hs.addColorStop(1, 'rgba(18,5,42,0)'); c.fillStyle = hs; c.beginPath(); c.arc(0, 0, w * 0.8, 0, TAU); c.fill(); c.restore();
    // a lean-to on the left for the bigger homes
    if (k >= 2) { rr(c, -w / 2 - 16, -h * 0.5, 20, h * 0.5, 2, shade(wall, -0.1)); path([[-w / 2 - 20, -h * 0.5 + 2], [-w / 2 + 4, -h * 0.5 - 14], [-w / 2 + 4, -h * 0.5 + 2]]); c.fillStyle = shade(roof, -0.15); c.fill(); c.strokeStyle = INK; c.stroke(); rr(c, -w / 2 - 12, -h * 0.5 + 12, 10, 12, 2, '#ffd166'); }
    // side wall, in shade
    const sw = c.createLinearGradient(w / 2, 0, w / 2 + dx, 0); sw.addColorStop(0, shade(wall, -0.26)); sw.addColorStop(1, shade(wall, -0.44));
    path([[w / 2, 0], [w / 2 + dx, dy], [w / 2 + dx, -h + dy], [w / 2, -h]]); c.fillStyle = sw; c.fill(); c.strokeStyle = INK; c.stroke();
    c.strokeStyle = rgba(shade(wall, -0.6), 0.45); c.lineWidth = 1; for (let yy = -h + 12; yy < -12; yy += 11) { c.beginPath(); c.moveTo(w / 2, yy); c.lineTo(w / 2 + dx, yy + dy); c.stroke(); }
    path([[w / 2, 0], [w / 2 + dx, dy], [w / 2 + dx, dy - 10], [w / 2, -10]]); c.fillStyle = shade(wall, -0.6); c.fill();
    { const wy = -h * 0.66, a0 = [w / 2 + 6, wy + dy * 6 / dx], a1 = [w / 2 + dx - 6, wy + dy * (dx - 6) / dx]; path([a0, a1, [a1[0], a1[1] + 20], [a0[0], a0[1] + 20]]); c.fillStyle = 'rgba(255,196,92,.9)'; c.fill(); c.lineWidth = 1.8; c.strokeStyle = INK; c.stroke(); }
    c.lineWidth = 2.4;
    // front wall, lit
    const wg = c.createLinearGradient(-w / 2, 0, w / 2, 0); wg.addColorStop(0, shade(wall, 0.12)); wg.addColorStop(1, shade(wall, -0.1));
    rr(c, -w / 2, -h, w, h, 2, wg);
    c.strokeStyle = rgba(shade(wall, -0.45), 0.4); c.lineWidth = 1; for (let yy = -h + 12; yy < -12; yy += 11) { c.beginPath(); c.moveTo(-w / 2 + 3, yy); c.lineTo(w / 2 - 3, yy); c.stroke(); }
    const ao = c.createLinearGradient(0, -h, 0, -h + 22); ao.addColorStop(0, 'rgba(30,10,60,.42)'); ao.addColorStop(1, 'rgba(30,10,60,0)'); c.fillStyle = ao; c.fillRect(-w / 2 + 1, -h + 1, w - 2, 22);
    c.lineWidth = 2.4;
    rr(c, -w / 2 - 2, -10, w + 4, 10, 2, shade(wall, -0.42));
    c.strokeStyle = rgba('#1a0f2e', 0.4); c.lineWidth = 1; for (let xx = -w / 2 + 10; xx < w / 2; xx += 15) { c.beginPath(); c.moveTo(xx, -9); c.lineTo(xx, -1); c.stroke(); } c.lineWidth = 2.4;
    c.fillStyle = shade(wall, 0.28); c.fillRect(w / 2 - 4, -h + 1, 3.5, h - 11); c.fillRect(-w / 2 + 1, -h + 1, 3.5, h - 11);
    // roof
    if (k === 8) { // castle: battlements and two towers
      for (let i = 0; i < 5; i++) rr(c, -w / 2 + i * (w / 5) + 2, -h - 14, w / 5 - 6, 16, 2, shade(wall, -0.12));
      for (let i = 0; i < 2; i++) { const p0 = [w / 2 + 3 + i * 12, -h - 2 + dy * (3 + i * 12) / dx]; path([p0, [p0[0] + 8, p0[1] + dy * 8 / dx], [p0[0] + 8, p0[1] + dy * 8 / dx - 13], [p0[0], p0[1] - 13]]); c.fillStyle = shade(wall, -0.4); c.fill(); c.strokeStyle = INK; c.stroke(); }
      for (const sx of [-1, 1]) { const tx = sx * (w / 2 - 12); rr(c, tx - 13, -h - 30, 26, 32, 2, shade(wall, sx < 0 ? 0.05 : -0.15)); path([[tx - 18, -h - 28], [tx, -h - 72], [tx + 18, -h - 28]]); c.fillStyle = roof; c.fill(); c.strokeStyle = INK; c.stroke(); path([[tx, -h - 72], [tx + 18, -h - 28], [tx + 4, -h - 28]]); c.fillStyle = shade(roof, -0.35); c.fill(); rr(c, tx - 4, -h - 20, 8, 12, [4, 4, 0, 0], '#ffd166'); }
    } else {
      const E = [w / 2 + ov, -h + 5], Ap = [0, -h - rh], A2 = [dx, -h - rh + dy], E2 = [w / 2 + ov + dx, -h + 5 + dy];
      // the far slope, seen past the ridge
      const rp = c.createLinearGradient(Ap[0], Ap[1], E[0], E[1]); rp.addColorStop(0, shade(roof, 0.1)); rp.addColorStop(1, shade(roof, -0.34));
      path([E, Ap, A2, E2]); c.fillStyle = rp; c.fill(); c.strokeStyle = INK; c.stroke();
      c.strokeStyle = rgba(shade(roof, -0.6), 0.6); c.lineWidth = 1.2;
      for (let i = 1; i < 7; i++) { const p0 = lerp(Ap, E, i / 7), p1 = lerp(A2, E2, i / 7); c.beginPath(); c.moveTo(p0[0], p0[1]); c.lineTo(p1[0], p1[1]); c.stroke(); for (let q = 0; q < 4; q++) { const s0 = lerp(p0, p1, (q + (i % 2 ? 0.5 : 0.1)) / 4), n0 = lerp(lerp(Ap, E, (i + 1) / 7), lerp(A2, E2, (i + 1) / 7), (q + (i % 2 ? 0.5 : 0.1)) / 4); c.beginPath(); c.moveTo(s0[0], s0[1]); c.lineTo(n0[0], n0[1]); c.stroke(); } }
      // gable: the front triangle is wall, with planks and an attic window
      path([[-w / 2, -h + 1], [0, -h - rh + 8], [w / 2, -h + 1]]); c.fillStyle = shade(wall, -0.06); c.fill(); c.lineWidth = 2.4; c.strokeStyle = INK; c.stroke();
      c.save(); c.clip(); c.strokeStyle = rgba(shade(wall, -0.45), 0.4); c.lineWidth = 1; for (let xx = -w / 2 + 8; xx < w / 2; xx += 9) { c.beginPath(); c.moveTo(xx, -h); c.lineTo(xx, -h - rh); c.stroke(); }
      const go = c.createLinearGradient(0, -h - rh, 0, -h); go.addColorStop(0, 'rgba(30,10,60,.4)'); go.addColorStop(0.6, 'rgba(30,10,60,.08)'); go.addColorStop(1, 'rgba(30,10,60,0)'); c.fillStyle = go; c.fillRect(-w / 2, -h - rh, w, rh); c.restore();
      c.lineWidth = 2.4; ell(c, 0, -h - rh * 0.4, 8.5, 8.5, shade(roof, -0.3)); ell(c, 0, -h - rh * 0.4, 6, 6, '#ffd166', false); line(c, -6, -h - rh * 0.4, 6, -h - rh * 0.4, INK, 1.4); line(c, 0, -h - rh * 0.4 - 6, 0, -h - rh * 0.4 + 6, INK, 1.4);
      // barge boards: the thick front edge of the roof
      c.lineJoin = 'miter'; c.lineWidth = 10; c.strokeStyle = INK; c.beginPath(); c.moveTo(-w / 2 - ov, -h + 6); c.lineTo(0, -h - rh); c.lineTo(w / 2 + ov, -h + 6); c.stroke();
      c.lineWidth = 6; c.strokeStyle = roof; c.stroke();
      c.lineWidth = 2; c.strokeStyle = shade(roof, 0.4); c.beginPath(); c.moveTo(-w / 2 - ov + 2, -h + 3); c.lineTo(0, -h - rh - 2); c.stroke();
      c.lineJoin = 'round'; c.lineWidth = 2.4;
      line(c, Ap[0], Ap[1] - 1, A2[0], A2[1] - 1, shade(roof, 0.35), 2.5); c.lineWidth = 2.4;
      // chimney, as a box
      const cx = w / 4 + 8, ct = -h - rh * 0.5 - 30;
      path([[cx + 7, ct], [cx + 14, ct - 4], [cx + 14, ct + 26], [cx + 7, ct + 32]]); c.fillStyle = shade(roof, -0.55); c.fill(); c.strokeStyle = INK; c.stroke();
      rr(c, cx - 7, ct, 14, 32, 1, shade(roof, -0.2));
      c.strokeStyle = rgba('#1a0f2e', 0.4); c.lineWidth = 1; for (let yy = ct + 7; yy < ct + 30; yy += 7) { c.beginPath(); c.moveTo(cx - 6, yy); c.lineTo(cx + 6, yy); c.stroke(); } c.lineWidth = 2.4;
      path([[cx - 9, ct], [cx - 2, ct - 4], [cx + 16, ct - 4], [cx + 9, ct]]); c.fillStyle = shade(roof, 0.15); c.fill(); c.strokeStyle = INK; c.stroke();
      rr(c, cx - 9, ct, 18, 5, 1, shade(roof, -0.05));
      for (let i = 0; i < 4; i++) { const p = (t * 0.35 + i / 4) % 1; c.globalAlpha = 0.5 * (1 - p); ell(c, cx + 3 + Math.sin(p * 6 + i) * 7 + p * 10, ct - 8 - p * 46, 5 + p * 9, 5 + p * 8, '#ffffff', false); } c.globalAlpha = 1;
    }
    // doorstep, frame and door
    path([[-19, 2], [19, 2], [23, 7], [-23, 7]]); c.fillStyle = shade(wall, -0.5); c.fill(); c.strokeStyle = INK; c.stroke();
    path([[-17, -3], [17, -3], [19, 2], [-19, 2]]); c.fillStyle = shade(wall, -0.15); c.fill(); c.stroke();
    rr(c, -15, -42, 30, 40, [14, 14, 0, 0], '#5a3418');
    rr(c, -11, -38, 22, 36, [10, 10, 0, 0], '#9a6534');
    c.strokeStyle = rgba('#2a1505', 0.5); c.lineWidth = 1.2; c.beginPath(); c.moveTo(-4, -36); c.lineTo(-4, -3); c.moveTo(4, -36); c.lineTo(4, -3); c.stroke(); c.lineWidth = 2.4;
    ell(c, 6, -19, 2.2, 2.2, '#ffd166', false);
    // cat flap — the Whisker Gate
    c.globalAlpha = 0.6 + Math.sin(t * 3) * 0.3; rr(c, -7, -14, 14, 12, 3, '#b388ff'); c.globalAlpha = 1;
    // windows: frames, sills, shutters and warm light spilling out
    const glow = 0.78 + Math.sin(t * 2) * 0.14;
    for (const sx of [-1, 1]) for (let row = 0; row < 1 + Math.floor(k / 3); row++) {
      const wx = sx * (w / 2 - 22) - 9, wy = -h + 16 + row * 28;
      c.save(); c.globalCompositeOperation = 'lighter'; const gl = c.createRadialGradient(wx + 9, wy + 9, 2, wx + 9, wy + 9, 30); gl.addColorStop(0, 'rgba(255,190,90,' + 0.3 * glow + ')'); gl.addColorStop(1, 'rgba(255,190,90,0)'); c.fillStyle = gl; c.fillRect(wx - 22, wy - 22, 62, 62); c.restore();
      if (k < 5) { rr(c, wx - 8, wy - 1, 6, 20, 1, shade(roof, -0.05)); rr(c, wx + 20, wy - 1, 6, 20, 1, shade(roof, -0.25)); }
      rr(c, wx - 2, wy - 2, 22, 22, 3, '#5a3418');
      const pg = c.createLinearGradient(0, wy, 0, wy + 18); pg.addColorStop(0, 'rgba(255,244,190,' + glow + ')'); pg.addColorStop(1, 'rgba(255,170,70,' + glow + ')');
      rr(c, wx, wy, 18, 18, 2, pg, false); line(c, wx + 9, wy, wx + 9, wy + 18, '#5a3418', 1.8); line(c, wx, wy + 9, wx + 18, wy + 9, '#5a3418', 1.8); c.lineWidth = 2.4;
      c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.moveTo(wx + 1, wy + 7); c.lineTo(wx + 7, wy + 1); c.lineTo(wx + 1, wy + 1); c.fill();
      rr(c, wx - 4, wy + 19, 26, 4.5, 1, shade(wall, 0.3));
    }
    // bushes by the wall
    for (const [bx, br] of [[-w / 2 + 6, 12], [w / 2 - 12, 13], [w / 2 + 16, 10]]) { ell(c, bx, -6 + (bx > w / 2 ? -6 : 0), br, br * 0.82, '#2f8a4c', false); ell(c, bx - 4, -10 + (bx > w / 2 ? -6 : 0), br * 0.6, br * 0.5, '#58b872', false); ell(c, bx + 3, -12 + (bx > w / 2 ? -6 : 0), 2, 2, '#ff8fab', false); }
    // ── home improvements ──
    if (imp.kitchen) { const wx = (w / 2 - 20) - 9, wy = -h + 14; ell(c, wx + 9, wy + 19, 8, 3.2, '#e09f5a'); ell(c, wx + 9, wy + 17.5, 6, 2, '#ffd9a0', false);
      for (let i = 0; i < 2; i++) { const p = (t * 0.6 + i / 2) % 1; c.globalAlpha = 0.5 * (1 - p); c.beginPath(); c.moveTo(wx + 6 + i * 6, wy + 14 - p * 10); c.quadraticCurveTo(wx + 9 + i * 6, wy + 10 - p * 10, wx + 6 + i * 6, wy + 6 - p * 10); c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.stroke(); } c.globalAlpha = 1; c.lineWidth = 2.4; c.strokeStyle = INK; }
    if (imp.lantern) { for (const sx of [-1, 1]) { const lx = sx * 19, ly = -40; line(c, lx, ly - 8, lx, ly - 3, INK, 2); c.lineWidth = 2.4; c.globalAlpha = 0.3 + Math.sin(t * 3 + sx) * 0.1; ell(c, lx, ly + 3, 9 + imp.lantern * 0.4, 9 + imp.lantern * 0.4, '#ffd166', false); c.globalAlpha = 1; rr(c, lx - 4, ly - 3, 8, 11, 3, '#e63946'); rr(c, lx - 2, ly, 4, 5, 1.5, '#ffe9a8', false); }
      if (imp.lantern >= 10) for (let i = 0; i <= 8; i++) { const lx = -w / 2 + i * (w / 8), ly = -h + 8 + Math.sin(i / 8 * Math.PI) * 7; c.globalAlpha = 0.6 + 0.4 * Math.sin(t * 4 + i * 1.7); ell(c, lx, ly, 2.6, 2.6, ['#ffd166', '#ff8fab', '#8ecae6', '#7ae582'][i % 4], false); } c.globalAlpha = 1; }
    if (imp.night) { const px = -w / 2 + 16, top = -h - 34 - imp.night * 1.2; line(c, px, -h - 6, px, top, '#6c757d', 3); c.lineWidth = 2.4; c.globalAlpha = 0.3 + Math.sin(t * 2.2) * 0.12; ell(c, px, top - 6, 13 + imp.night * 0.3, 13 + imp.night * 0.3, '#fff6b0', false); c.globalAlpha = 1; star(c, px, top - 6, 8.5, INK); star(c, px, top - 6, 6.5, '#fff6b0'); }
    if (imp.beds) { const bx = -w / 2 - 24, n = imp.beds >= 12 ? 2 : 1; for (let i = 0; i < n; i++) { const x = bx - i * 30; ell(c, x, 0, 15, 6.5, i ? '#8ecae6' : '#ff8fab'); ell(c, x, -2, 10, 3.6, '#fff5f8', false); if (imp.beds >= 6) { c.beginPath(); c.arc(x, -2, 15, Math.PI, 0); c.strokeStyle = INK; c.stroke(); poly(c, [x - 3, -17, x, -23, x + 3, -17], '#ffd166'); } } }
    if (imp.garden) { const n = Math.min(14, 2 + imp.garden); for (let i = 0; i < n; i++) { const fxp = (i % 2 ? 1 : -1) * (26 + Math.floor(i / 2) * 9.5), fy = 6 + (i % 3) * 3; line(c, fxp, fy, fxp, fy - 9, '#3f9d5b', 2); const col = ['#ff8fab', '#ffd166', '#c8b6ff', '#fff', '#ff6b6b'][i % 5]; for (let q = 0; q < 5; q++) ell(c, fxp + Math.cos(q * 1.257) * 3.2, fy - 11 + Math.sin(q * 1.257) * 3.2, 2.3, 2.3, col, false); ell(c, fxp, fy - 11, 1.7, 1.7, '#ffb703', false); } c.lineWidth = 2.4;
      if (imp.garden >= 10) { rr(c, -w / 2 - 6, 9, w + 12, 4, 2, '#8b5a2b'); } }
    if (imp.fence) { const n = Math.min(12, 3 + Math.floor(imp.fence / 2)), x0 = w / 2 + 12, col = imp.fence >= 14 ? '#cfd6de' : '#fffaf0', hgt = 15 + Math.min(8, imp.fence * 0.4);
      rr(c, x0 - 3, 2 - hgt * 0.75, n * 9 + 4, 3, 1, col); rr(c, x0 - 3, 2 - hgt * 0.35, n * 9 + 4, 3, 1, col);
      for (let i = 0; i < n; i++) { const x = x0 + i * 9; poly(c, [x - 3, 4, x - 3, 4 - hgt, x, 0 - hgt, x + 3, 4 - hgt, x + 3, 4], col); if (imp.fence >= 18) ell(c, x, -hgt, 1.6, 1.6, '#ffd166', false); } }
    // Hearthstone glow above the roof
    { c.save(); c.globalCompositeOperation = 'lighter'; const hg = c.createRadialGradient(0, -h - 78, 2, 0, -h - 78, 34); hg.addColorStop(0, 'rgba(255,200,110,' + (0.6 + Math.sin(t * 2.4) * 0.15) + ')'); hg.addColorStop(1, 'rgba(255,200,110,0)'); c.fillStyle = hg; c.beginPath(); c.arc(0, -h - 78, 34, 0, TAU); c.fill(); c.restore(); }
    c.save(); c.translate(0, -h - 78 + Math.sin(t * 2) * 3);
    c.beginPath(); c.moveTo(0, 8); c.bezierCurveTo(-14, -2, -8, -13, 0, -6); c.bezierCurveTo(8, -13, 14, -2, 0, 8); c.fillStyle = '#ff8fab'; c.fill(); c.strokeStyle = INK; c.stroke();
    c.restore();

    // cannon on a little platform
    if (d && d.cannon) {
      c.save(); c.translate(w / 2 - 4, -h * 0.5 - 2);
      rr(c, -10, 0, 26, 7, 2, '#6b4423');
      c.rotate(-0.35 - (fx && fx.cannonKick ? fx.cannonKick * 0.3 : 0));
      rr(c, -4, -9, 30, 14, 6, '#495057'); ell(c, 25, -2, 4, 6.5, '#ccff33');
      c.restore();
    }
    if (d && d.laser) { c.save(); c.translate(-w / 2 + 6, -h - 4); rr(c, -3, -22, 6, 22, 2, '#adb5bd'); ell(c, 0, -25, 5, 5, '#ff2d55'); c.restore(); }
    if (d && d.sprinkler) { c.save(); c.translate(w / 2 + 34, 0); rr(c, -2, -12, 4, 12, 1, '#6c757d');
      for (let i = 0; i < 5; i++) { const p = (t * 1.2 + i / 5) % 1, a = -2.3 + i * 0.36; c.globalAlpha = 0.7 * (1 - p); ell(c, Math.cos(a) * p * 46, -12 + Math.sin(a) * p * 46 + p * p * 30, 2.2, 2.2, '#8ecae6', false); } c.globalAlpha = 1; c.restore(); }
    if (d && d.vacuum) { c.save(); c.translate(w / 2 + 62 + Math.sin(t * 1.3) * 12, 2); ell(c, 0, -5, 15, 6, '#343a40'); ell(c, 0, -8, 13, 5, '#f8f9fa'); ell(c, 0, -9, 3, 2, '#4cc9f0', false); c.restore(); }
    if (d && d.dispenser) { c.save(); c.translate(-w / 2 - 22, 0); rr(c, -8, -34, 16, 34, 3, '#ffb4a2'); rr(c, -5, -30, 10, 14, 2, '#fff'); ell(c, 0, -23, 3, 2, '#c9a227', false); c.restore(); }
    if (d && d.bell) { c.save(); c.translate(-4, -h - 30); c.rotate(Math.sin(t * 4) * 0.2); poly(c, [-7, 6, -5, -6, 5, -6, 7, 6], '#f4c430'); c.restore(); }
    c.restore();

    // barrier dome
    c.save();
    const bx = PT.FIELD.HOME_X - 40, by = PT.FIELD.GROUND + 6, br = 150 + Math.min(k, 8) * 6;
    const hit = fx && fx.barrierHit ? fx.barrierHit : 0;
    const grad = c.createRadialGradient(bx, by, br * 0.55, bx, by, br);
    const col = hpPct > 0.5 ? '120, 200, 255' : hpPct > 0.25 ? '255, 209, 102' : '255, 107, 107';
    grad.addColorStop(0, `rgba(${col}, 0)`); grad.addColorStop(0.85, `rgba(${col}, ${0.1 + hit * 0.3})`); grad.addColorStop(1, `rgba(${col}, ${0.5 + hit * 0.4})`);
    c.fillStyle = grad; c.beginPath(); c.arc(bx, by, br, Math.PI, TAU); c.fill();
    c.strokeStyle = `rgba(${col}, ${0.65 + Math.sin(t * 3) * 0.15})`; c.lineWidth = 3; c.beginPath(); c.arc(bx, by, br, Math.PI, TAU); c.stroke();
    c.restore();
  };

  // The Golden Moth (Petasia herself): tap it for a bonus.
  A.drawMoth = function (c, x, y, t) {
    c.save(); setup(c); c.translate(x, y);
    const flap = Math.abs(Math.sin(t * 14));
    c.globalAlpha = 0.35; ell(c, 0, 0, 30, 30, '#fff3b0', false); c.globalAlpha = 1;
    for (const sx of [-1, 1]) { c.save(); c.scale(sx * (0.35 + flap * 0.65), 1);
      c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(8, -26, 34, -24, 26, -4); c.bezierCurveTo(30, 12, 12, 16, 0, 4); c.closePath(); c.fillStyle = '#ffd166'; c.fill(); c.strokeStyle = '#b8860b'; c.stroke();
      ell(c, 16, -9, 4, 4, '#fff', false); c.restore(); }
    ell(c, 0, 1, 4, 10, '#8b5a2b'); ell(c, 0, -9, 4.5, 4.5, '#6b4423');
    c.lineWidth = 1.4; c.beginPath(); c.moveTo(-2, -12); c.quadraticCurveTo(-8, -22, -11, -19); c.moveTo(2, -12); c.quadraticCurveTo(8, -22, 11, -19); c.strokeStyle = '#6b4423'; c.stroke();
    c.restore();
  };

  // ───────────────────────── Portraits for the UI ─────────────────────────
  A.gearOf = function (s, pet) {
    const g = (slot) => { const it = PT.findItem(s, pet.equip[slot]); return it ? { r: it.rarity, n: it.name.split(' ').pop() } : null; };
    return { weapon: g('weapon'), armor: g('armor'), charm: g('charm') };
  };
  A.petCanvas = function (canvas, pet, s, t) {
    const dpr = Math.min(2, G.devicePixelRatio || 1), cw = canvas.clientWidth || 96, ch = canvas.clientHeight || 96;
    if (canvas.width !== cw * dpr) { canvas.width = cw * dpr; canvas.height = ch * dpr; }
    const c = canvas.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, cw, ch);
    const sc = ch / 128;
    c.save(); c.translate(cw / 2 + 4 * sc, ch - 8 * sc); c.scale(sc, sc);
    const ev = pet.evo || 0;
    if (ev) c.scale(1 - ev * 0.055, 1 - ev * 0.055); // keep taller pets inside the frame
    A.lit(c, 1, (k) => A.drawPet(k, { species: pet.species, variant: pet.variant, t: t || 0, gear: s ? A.gearOf(s, pet) : null, lit: true, evo: ev }), { t: t || 0, aura: ev >= 3 ? '#ffd84a' : ev === 2 ? '#7cc4ff' : null });
    c.restore();
  };
  // A single item, drawn large for the gear list.
  A.itemCanvas = function (canvas, it) {
    const dpr = Math.min(2, G.devicePixelRatio || 1), cw = canvas.clientWidth || 44, ch = canvas.clientHeight || 44;
    if (canvas.width !== cw * dpr) { canvas.width = cw * dpr; canvas.height = ch * dpr; }
    const c = canvas.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, cw, ch);
    const g = { r: it.rarity, n: it.name.split(' ').pop() }, k = cw / 44;
    c.save(); setup(c); c.scale(k, k);
    if (it.slot === 'weapon') { c.translate(13, 41); c.scale(0.7, 0.7); held(c, '', g, 0, 0, '#00000000'); }
    else if (it.slot === 'armor') { c.translate(22, 70); c.scale(1.35, 1.35); armor(c, g, 0, 0); }
    else { c.translate(18, 70); c.scale(1.6, 1.6); charm(c, g, 0, 0); }
    c.restore();
  };
  A.enemyCanvas = function (canvas, kind, t, known) {
    const dpr = Math.min(2, G.devicePixelRatio || 1), cw = canvas.clientWidth || 72, ch = canvas.clientHeight || 72;
    if (canvas.width !== cw * dpr) { canvas.width = cw * dpr; canvas.height = ch * dpr; }
    const c = canvas.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, cw, ch);
    const sc = ch / 92;
    c.save(); c.translate(cw / 2, ch - (PT.ENEMIES[kind].fly ? 14 : 8) * sc); c.scale(sc, sc);
    if (!known) c.filter = 'brightness(0)';
    A.lit(c, 1, (k) => A.drawEnemy(k, { kind, t: t || 0, lit: true }), { fly: PT.ENEMIES[kind].fly, flat: !known });
    c.restore();
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
