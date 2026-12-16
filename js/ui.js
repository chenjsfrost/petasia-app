/*
 * Petasia — the interface: battlefield rendering, panels, modals, saving, offline progress.
 */
(function () {
  'use strict';
  const PT = window.PT, A = PT.art, F = PT.F, fmt = PT.fmt;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let S = null, battle = null, tab = 'pets', gearFilter = 'all';
  let T = 0, last = 0, pause = 0, floaters = [], coins = [], moth = null, mothIn = 40, shake = 0;
  const fx = { cannonKick: 0, barrierHit: 0, flash: 0, flashCol: '#fff' };
  let awayMs = 0, lastAnim = 0;
  let parts = [];
  function part(o) { o.max = o.life; parts.push(o); if (parts.length > 220) parts.shift(); }
  function burst(x, y, n, col, spd, kind) { for (let i = 0; i < n; i++) { const an = Math.random() * 6.283, v = (spd || 160) * (0.4 + Math.random() * 0.6); part({ kind: kind || 'spark', x, y, vx: Math.cos(an) * v, vy: Math.sin(an) * v - 60, life: 0.35 + Math.random() * 0.25, col, r: 3 + Math.random() * 2.5 }); } }
  function puffs(x, y, n, col, r) { for (let i = 0; i < n; i++) part({ kind: 'puff', x: x + (Math.random() - 0.5) * 30, y: y + (Math.random() - 0.5) * 24, vx: (Math.random() - 0.5) * 60, vy: -20 - Math.random() * 40, life: 0.45 + Math.random() * 0.25, col, r: (r || 9) * (0.7 + Math.random() * 0.6) }); }
  let seenItems = 0, lastSave = 0, lastBtn = 0, hiddenAt = 0, bannerT = null;

  // ───────────────────────── sound (see js/audio.js) ─────────────────────────
  const snd = (name, arg) => PT.audio.play(name, arg);
  const sfx = { coin: () => snd('coin'), clear: () => snd('clear'), fail: () => snd('fail'), skill: () => snd('skill'), feed: () => { snd('feed'); snd('levelup'); }, buy: () => snd('buy'), boss: () => snd('boss') };
  function syncAudio() { const st = (S && S.settings) || {}; PT.audio.sfxOn = st.sound !== false; if (PT.audio.musicOn !== (st.music !== false)) PT.audio.setMusic(st.music !== false); }
  const unlockAudio = () => { syncAudio(); PT.audio.unlock(); };
  document.addEventListener('pointerdown', unlockAudio, { passive: true });
  document.addEventListener('keydown', unlockAudio, { passive: true });
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('button'); if (b && !b.closest('#tabs')) snd('click'); }, true);

  // ───────────────────────── toasts, banner, modal ─────────────────────────
  function toast(html) {
    const d = document.createElement('div'); d.className = 'toast'; d.innerHTML = html;
    $('toasts').appendChild(d); setTimeout(() => d.remove(), 3300);
    while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
  }
  function banner(html) {
    const b = $('banner'); b.hidden = true; void b.offsetWidth; b.innerHTML = html; b.hidden = false;
    clearTimeout(bannerT); bannerT = setTimeout(() => { b.hidden = true; }, 2200);
  }
  let modalResolve = null;
  function modal(html, onAct) {
    $('modal-card').innerHTML = html; $('modal').hidden = false; snd('open');
    if (S) paint($('modal-card'));
    $('modal-card').onclick = (e) => {
      const b = e.target.closest('[data-m]'); if (!b) return;
      const r = onAct ? onAct(b.dataset.m, b) : undefined;
      if (r !== false) closeModal();
    };
    return new Promise((res) => { modalResolve = res; });
  }
  function closeModal(v) { $('modal').hidden = true; $('modal-card').onclick = null; if (modalResolve) { const r = modalResolve; modalResolve = null; r(v); } }

  // ───────────────────────── battle lifecycle ─────────────────────────
  function startBattle() {
    battle = new PT.Battle(S, { events: {
      hit: (e, info) => {
        if (info.dmg < 0.5) return;
        const tap = info.src && info.src.cls === 'tap';
        floaters.push({ x: e.x + (Math.random() - 0.5) * 24, y: e.y - 55 * e.size, vy: -60, life: 0.7, text: fmt(info.dmg), col: tap ? '#ff8fab' : info.crit ? '#ffd166' : '#fff', size: info.crit ? 22 : 15 });
        const src = info.src, cy = e.y - 26 * e.size;
        snd(tap ? 'tap' : info.crit ? 'crit' : !src || !src.st ? 'hit' : src.st.range <= 150 ? 'slash' : src.cls === 'mage' || src.cls === 'sage' || src.cls === 'tide' ? 'magic' : 'shot');
        if (src && src.st && src.st.range <= 150) part({ kind: 'slash', x: e.x, y: cy, life: 0.2, r: 26 * e.size + 8, dir: src.face || 1, col: info.crit ? '#ffd166' : '#ffffff' });
        burst(e.x, cy, info.crit ? 6 : tap ? 4 : 2, tap ? '#ff8fab' : info.crit ? '#ffd166' : '#fff', info.crit ? 220 : 140);
      },
      kill: (e, b) => {
        floaters.push({ x: e.x, y: e.y - 70 * e.size, vy: -40, life: 1, text: '+' + fmt(b), col: '#ffd166', size: 15 });
        for (let i = 0; i < (e.boss ? 14 : e.alpha ? 8 : 3); i++) coins.push({ x: e.x, y: e.y - 20, vx: (Math.random() - 0.5) * 260, vy: -200 - Math.random() * 200, life: 0.9 });
        puffs(e.x, e.y - 24 * e.size, e.boss ? 16 : e.alpha ? 10 : 6, '#9d8ec4', 10 * e.size); burst(e.x, e.y - 24 * e.size, e.boss ? 14 : 5, '#fff6b0', 200, 'star');
        if (e.boss) { shake = 0.5; snd('bossDie'); } else { snd('die'); sfx.coin(); }
        bumpBucks();
      },
      hitPet: (p, dmg) => { snd('hurt'); floaters.push({ x: p.x, y: p.y - 100, vy: -50, life: 0.6, text: '-' + fmt(dmg), col: '#ff6b6b', size: 13 }); },
      hitHome: () => { snd('homeHit'); fx.barrierHit = 1; shake = Math.max(shake, 0.15); burst(PT.FIELD.HOME_X + 30, PT.FIELD.GROUND - 40, 3, '#8ecae6', 150); },
      petDown: (p) => { snd('down'); floaters.push({ x: p.x, y: p.y - 110, vy: -30, life: 1.4, text: p.pet.name + ' needs a nap!', col: '#ffb3c6', size: 14 }); },
      revive: (p) => { snd('revive'); part({ kind: 'ring', x: p.x, y: p.y - 40, life: 0.5, r: 60, col: '#7ae582' }); floaters.push({ x: p.x, y: p.y - 110, vy: -30, life: 1.2, text: 'Back up! 💪', col: '#7ae582', size: 14 }); },
      heal: (p) => { snd('heal'); burst(p.x, p.y - 50, 3, '#7ae582', 90, 'star'); floaters.push({ x: p.x + 14, y: p.y - 90, vy: -40, life: 0.6, text: '🦴', col: '#fff', size: 14 }); },
      skill: (p, sk) => {
        floaters.push({ x: p.x, y: p.y - 122, vy: -26, life: 1.3, text: '✦ ' + sk.name + '!', col: '#fff6b0', size: 16 });
        if (S.settings.barks && Math.random() < 0.5) { const lines = PT.BARKS[p.cls]; floaters.push({ x: p.x + 10, y: p.y - 142, vy: -18, life: 1.6, text: '“' + lines[Math.floor(Math.random() * lines.length)] + '”', col: '#fff', size: 12 }); }
        sfx.skill();
        part({ kind: 'ring', x: p.x, y: p.y - 40, life: 0.45, r: sk.id === 'fort' || sk.id === 'snort' || sk.id === 'zoomies' ? 190 : 70, col: sk.id === 'fort' ? '#8ecae6' : sk.id === 'zoomies' ? '#ff8fab' : '#fff6b0' });
        if (sk.id === 'storm') for (let i = 0; i < 26; i++) part({ kind: 'feather', x: 300 + Math.random() * 680, y: -20 - Math.random() * 160, vx: -60 + Math.random() * 40, vy: 420 + Math.random() * 180, life: 1.1, col: ['#ff8fd8', '#ffd166', '#7ae582', '#8ecae6'][i % 4], r: 7, rot: Math.random() * 6 });
        if (sk.id === 'bubble') for (let i = 0; i < 18; i++) part({ kind: 'bubble', x: 350 + Math.random() * 600, y: PT.FIELD.GROUND - Math.random() * 60, vx: (Math.random() - 0.5) * 30, vy: -70 - Math.random() * 80, life: 1.2, col: '#bde0fe', r: 5 + Math.random() * 8 });
        if (sk.id === 'zoomies') for (const q of battle.pets) floaters.push({ x: q.x, y: q.y - 100, vy: -40, life: 1, text: '💗', col: '#fff', size: 18 });
        if (sk.id === 'roll') for (let i = 0; i < 10; i++) puffs(p.x + i * 55, p.y - 8, 1, '#e8dcc0', 8);
      },
      flashFx: (kind) => { fx.flash = 0.35; fx.flashCol = kind === 'storm' ? '#fff6b0' : '#bde0fe'; },
      boss: (e, info) => { banner(`⚠️ ${esc(info.name)}<small>“${esc(info.quote)}”</small>`); sfx.boss(); },
      alpha: (e) => { banner(`👑 ${esc(e.name)} appears!<small>Alpha stage: guaranteed loot</small>`); snd('alpha'); },
      end: onBattleEnd,
    } });
    PT.audio.setMood(battle.kind === 'boss' || battle.kind === 'lord' ? 'boss' : 'calm');
    updateStageBar();
  }

  function onBattleEnd(b) {
    pause = 1.2;
    if (b.result === 'win') {
      floaters.push({ x: 560, y: 170, vy: -22, life: 1.5, text: 'STAGE CLEAR  +' + fmt(b.clearBonus), col: '#ffe28a', size: 26 });
      snd(b.kind !== 'normal' ? 'victory' : 'clear');
      if (b.drops.length) snd('loot', Math.max.apply(null, b.drops.map((it) => it.rarity)));
      for (const it of b.drops) toast(`🎁 Found <b style="color:${PT.RARITIES[it.rarity].color}">${esc(it.name)}</b> <span class="dim">(${PT.RARITIES[it.rarity].name})</span>`);
      if (b.firstClear && b.kind === 'lord') {
        pause = 2.5;
        const next = PT.realmOf(S.tier + 1);
        modal(`<h2>🏆 ${esc(PT.realmOf(S.tier).realm)} is safe!</h2>
          <p>${esc(b.bossInfo.name)} is beaten! Buy the <b class="gold">${esc(next.house)}</b> to reach <b>${esc(next.realm)}</b>.</p>
          <div class="modal-actions"><button class="btn alt" data-m="x">Keep farming</button><button class="btn" data-m="home">See the new house</button></div>`,
          (m) => { if (m === 'home') setTab('home'); });
      } else if (b.firstClear && b.kind === 'boss') {
        const r = PT.chapterRoster(S.tier, Math.min(100, b.stage + 1));
        toast(`⚔️ Boss down! New enemy ahead: <b>${esc(PT.ENEMIES[r.fresh].name)}</b>`);
      }
      const slots = PT.teamSlots(S);
      if (b.firstClear && F.slotG.includes(PT.gOf(S, b.stage) + 1) && slots > S.team.length) toast('💖 New team slot! Visit <b>Adopt</b>.');
    } else {
      banner('🏠 The barrier fell!<small>Back one stage. Level up and try again.</small>');
      sfx.fail(); shake = 0.4;
    }
    renderPanel(); updateDots();
  }

  // ───────────────────────── main loop ─────────────────────────
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = Math.min(0.1, (now - last) / 1000 || 0); last = now;
    if (!S || !S.started) { return; }
    T += dt; S.stats.playSec += dt;
    const speed = S.settings.speed || 1;
    if (!$('modal').hidden && !battle) return;
    if (battle) {
      if (battle.over) { pause -= dt; if (pause <= 0) startBattle(); }
      else { let left = dt * speed; while (left > 0) { const h = Math.min(0.04, left); battle.update(h); left -= h; if (battle.over) break; } }
    }
    // moth
    mothIn -= dt;
    if (!moth && mothIn <= 0) { moth = { p: 0, y0: 90 + Math.random() * 120 }; }
    if (moth) { moth.p += dt / 11; if (moth.p >= 1) { moth = null; mothIn = 50 + Math.random() * 60; } }
    // effects
    for (const f of floaters) { f.life -= dt; f.y += f.vy * dt; }
    floaters = floaters.filter((f) => f.life > 0); if (floaters.length > 60) floaters.splice(0, floaters.length - 60);
    for (const c of coins) { c.life -= dt; c.vy += 900 * dt; c.x += c.vx * dt; c.y += c.vy * dt; if (c.y > PT.FIELD.GROUND && c.vy > 0) { c.y = PT.FIELD.GROUND; c.vy *= -0.4; } }
    coins = coins.filter((c) => c.life > 0);
    for (const q of parts) { q.life -= dt; q.x += (q.vx || 0) * dt; q.y += (q.vy || 0) * dt; if (q.kind === 'spark' || q.kind === 'star') q.vy += 500 * dt; if (q.rot != null) q.rot += dt * 5; }
    parts = parts.filter((q) => q.life > 0);
    if (battle && !battle.over) for (const p of battle.pets) if (p.walk && !p.dead) { p._dust = (p._dust || 0) - dt * speed; if (p._dust <= 0) { p._dust = 0.13; part({ kind: 'puff', x: p.x - 10 * (p.face || 1), y: p.y - 3, vx: -30 * (p.face || 1), vy: -18, life: 0.35, col: '#efe6d0', r: 5 }); } }
    if (shake > 0) shake -= dt; if (fx.barrierHit > 0) fx.barrierHit -= dt * 3; if (fx.flash > 0) fx.flash -= dt; if (fx.cannonKick > 0) fx.cannonKick -= dt * 5;
    draw();
    // periodic chores
    if (now - lastBtn > 350) { lastBtn = now; refreshLive(); }
    if (now - lastAnim > 90 && S && S.started && !document.hidden) {
      lastAnim = now;
      const lead = petById(S.team[0]); if (lead) A.petCanvas($('hud-avatar'), lead, S, T);
      if ($('modal').hidden && (tab === 'pets' || tab === 'adopt')) for (const cv of $('panel').querySelectorAll('canvas[data-pet]')) { const r = cv.getBoundingClientRect(); if (r.bottom < 0 || r.top > window.innerHeight) continue; const p = petById(cv.dataset.pet); if (p) A.petCanvas(cv, p, S, T + cv.offsetTop * 0.01); }
    }
    if (now - lastSave > 10000) { lastSave = now; if (S && S.started && PT.ensureDaily(S)) { updateDots(); if (tab === 'quests' && $('modal').hidden) renderPanel(); } save(); }
    if (awayMs && S && S.started && $('modal').hidden) { S.lastSeen = Date.now() - awayMs; awayMs = 0; resume(); }
  }

  function save() {
    if (!S || !S.started) return;
    PT.saveLocal(S);
    PT.cloud.dirty = true; PT.cloud.push();
  }

  // ───────────────────────── drawing ─────────────────────────
  const canvas = $('field');
  function draw() {
    const dpr = Math.min(2, window.devicePixelRatio || 1), cw = canvas.clientWidth, ch = canvas.clientHeight;
    if (!cw) return;
    if (canvas.width !== Math.round(cw * dpr)) { canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr); }
    const c = canvas.getContext('2d'), k = canvas.width / 1000;
    c.setTransform(k, 0, 0, k, 0, 0);
    if (shake > 0 && !S.settings.reduceMotion) c.translate((Math.random() - 0.5) * 10 * shake, (Math.random() - 0.5) * 10 * shake);
    A.drawScene(c, S.tier, T, 1000, 500);
    const b = battle;
    A.drawHome(c, S.tier, T, b ? b.home / b.homeMax : 1, S.defense, fx, S.improve);
    if (!b) return;
    // sprinkler zone hint
    if (S.defense.sprinkler) { c.globalAlpha = 0.08; c.fillStyle = '#4cc9f0'; c.fillRect(PT.FIELD.HOME_X + 40, PT.FIELD.GROUND - 70, b.slowZone - PT.FIELD.HOME_X - 40, 140); c.globalAlpha = 1; }
    // actors sorted by depth
    const actors = [];
    for (const p of b.pets) actors.push({ y: p.y, p });
    for (const e of b.enemies) actors.push({ y: e.y + (e.fly ? 55 : 0), e });
    actors.sort((a, z) => a.y - z.y);
    const canFilter = 'filter' in c;
    for (const a of actors) {
      c.save();
      if (a.p) {
        const p = a.p; c.translate(p.x, p.y);
        if (canFilter && p.flash > 0) c.filter = 'brightness(1.6) saturate(1.4)';
        A.lit(c, 1, (k) => A.drawPet(k, { species: p.pet.species, variant: p.pet.variant, t: T + p.hx * 0.01, attack: p.anim > 0 ? 1 - p.anim / 0.25 : 0, dead: !!p.dead, gear: A.gearOf(S, p.pet), face: p.face, walk: p.walk, lit: true, evo: p.pet.evo || 0 }), { t: T, aura: p.dead ? null : (p.pet.evo || 0) >= 3 ? '#ffd84a' : p.pet.evo === 2 ? '#7cc4ff' : null });
        c.filter = 'none';
        if (!p.dead) bar(c, -22, -119 - (p.pet.evo || 0) * 6 - ((p.pet.evo || 0) >= 3 ? 16 : 0), 44, 5, p.hp / p.max, '#7ae582');
        else { c.fillStyle = '#fff'; c.font = '700 13px system-ui'; c.textAlign = 'center'; c.fillText('💤 ' + Math.ceil(p.dead) + 's', 0, -50); }
        if (b.buffs.fort > 0) { c.globalAlpha = 0.35; c.strokeStyle = '#8ecae6'; c.lineWidth = 3; c.beginPath(); c.arc(0, -45, 52, 0, 7); c.stroke(); c.globalAlpha = 1; }
      } else {
        const e = a.e; c.translate(e.x, e.y);
        if (e.hp <= 0) { c.globalAlpha = Math.max(0, 1 - (e.dying || 0) * 2); c.translate(0, -(e.dying || 0) * 40); }
        if (canFilter && e.flash > 0) c.filter = 'brightness(1.9)';
        A.lit(c, e.size, (k) => A.drawEnemy(k, { kind: e.kind, t: e.anim, size: e.size, alpha: e.alpha, boss: !!e.boss, walking: e.walking, face: e.face, attack: e.atkAnim > 0 ? 1 - e.atkAnim / 0.25 : 0, lit: true }), { t: T + e.x * 0.01, fly: e.fly, gloom: e.hp > 0, aura: e.boss ? '#ff3b6b' : e.alpha ? '#b06bff' : null, rays: !!e.boss });
        if (e.atkAnim > 0) e.atkAnim -= 1 / 60;
        c.filter = 'none';
        if (e.bubble > 0) { c.globalAlpha = 0.45; c.fillStyle = '#bde0fe'; c.beginPath(); c.arc(0, -28 * e.size, 34 * e.size, 0, 7); c.fill(); c.globalAlpha = 1; }
        if (e.stun > 0) { c.font = '16px system-ui'; c.textAlign = 'center'; c.fillText('💫', 0, -70 * e.size); }
        if (e.hp > 0 && e.hp < e.max && !e.boss) bar(c, -20 * e.size, -66 * e.size - (e.fly ? 4 : 0), 40 * e.size, 4, e.hp / e.max, e.alpha ? '#b06bff' : '#ff6b6b');
      }
      c.restore();
    }
    // laser
    if (b.laserTarget && b.laserTarget.hp > 0) {
      const t = b.laserTarget; c.strokeStyle = 'rgba(255,45,85,.85)'; c.lineWidth = 3; c.beginPath(); { const k = Math.min(S.tier, 8), hw = 96 + Math.min(k, 6) * 5, hh = 74 + k * 7; c.moveTo(PT.FIELD.HOME_X - 56 - hw / 2, PT.FIELD.GROUND - 57 - hh); } c.lineTo(t.x, t.y - 25 * t.size); c.stroke();
      c.fillStyle = '#ff2d55'; c.beginPath(); c.arc(t.x, t.y - 25 * t.size, 6 + Math.sin(T * 30) * 2, 0, 7); c.fill();
    }
    // shots
    for (const sh of b.shots) {
      c.save(); c.translate(sh.x, sh.y);
      if (sh.kind === 'ball') { if (!sh.seen) { sh.seen = 1; fx.cannonKick = 1; snd('cannon'); } c.fillStyle = '#ccff33'; c.strokeStyle = '#3b2a35'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 8, 0, 7); c.fill(); c.stroke(); c.beginPath(); c.arc(-3, 0, 7, -0.9, 0.9); c.strokeStyle = '#fff'; c.stroke(); }
      else if (sh.kind === 'ranger') { c.rotate(Math.atan2((sh.t ? sh.t.y - 25 : 0) - sh.y, (sh.t ? sh.t.x : 0) - sh.x)); c.fillStyle = '#ff8c2e'; c.beginPath(); c.moveTo(14, 0); c.lineTo(-10, -4); c.lineTo(-10, 4); c.fill(); c.fillStyle = '#4caf50'; c.fillRect(-16, -3, 6, 6); }
      else if (sh.kind.startsWith('enemy')) { c.fillStyle = sh.kind === 'enemy-toaster' ? '#5a3a1a' : '#ffe066'; c.beginPath(); c.arc(0, 0, 7, 0, 7); c.fill(); c.strokeStyle = '#3b2a35'; c.lineWidth = 2; c.stroke(); }
      else { const col = sh.kind === 'tide' ? '#48cae4' : sh.kind === 'sage' ? '#c9b8ff' : sh.kind === 'tinker' ? '#ffd166' : '#ff8fd8'; c.globalAlpha = 0.4; c.fillStyle = col; c.beginPath(); c.arc(0, 0, 13, 0, 7); c.fill(); c.globalAlpha = 1; c.beginPath(); c.arc(0, 0, 6.5, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(-2, -2, 2.2, 0, 7); c.fill(); }
      c.restore();
    }
    // particles
    for (const q of parts) {
      const k = Math.max(0, q.life / q.max);
      c.save(); c.translate(q.x, q.y);
      if (q.kind === 'puff') { c.globalAlpha = k * 0.7; c.fillStyle = q.col; c.beginPath(); c.arc(0, 0, q.r * (2 - k), 0, 7); c.fill(); }
      else if (q.kind === 'spark') { c.globalAlpha = k; c.fillStyle = q.col; c.beginPath(); c.arc(0, 0, q.r * k, 0, 7); c.fill(); }
      else if (q.kind === 'star') { c.globalAlpha = k; c.fillStyle = q.col; c.rotate(q.life * 8); c.beginPath(); for (let i = 0; i < 10; i++) { const an = i * Math.PI / 5, rr = (i % 2 ? 0.45 : 1) * q.r * 1.6 * k; c.lineTo(Math.cos(an) * rr, Math.sin(an) * rr); } c.fill(); }
      else if (q.kind === 'slash') { c.globalAlpha = k; c.strokeStyle = q.col; c.lineWidth = 7 * k + 1; c.lineCap = 'round'; c.scale(q.dir, 1); c.beginPath(); c.arc(-q.r * 0.5, 0, q.r, -1.1 + (1 - k) * 1.2, 0.2 + (1 - k) * 1.2); c.stroke(); }
      else if (q.kind === 'ring') { c.globalAlpha = k * 0.8; c.strokeStyle = q.col; c.lineWidth = 5 * k + 1; c.beginPath(); c.ellipse(0, 0, q.r * (1 - k * 0.8), q.r * (1 - k * 0.8) * 0.55, 0, 0, 7); c.stroke(); }
      else if (q.kind === 'feather') { c.globalAlpha = Math.min(1, k * 3); c.rotate(q.rot); c.fillStyle = q.col; c.beginPath(); c.ellipse(0, 0, q.r * 1.8, q.r * 0.6, 0, 0, 7); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 1; c.beginPath(); c.moveTo(-q.r * 1.8, 0); c.lineTo(q.r * 1.8, 0); c.stroke(); }
      else if (q.kind === 'bubble') { c.globalAlpha = k * 0.8; c.strokeStyle = '#fff'; c.fillStyle = 'rgba(189,224,254,.35)'; c.lineWidth = 1.5; c.beginPath(); c.arc(0, 0, q.r, 0, 7); c.fill(); c.stroke(); }
      c.restore();
    }
    c.globalAlpha = 1;
    // coins
    for (const co of coins) { c.globalAlpha = Math.min(1, co.life * 2); c.fillStyle = '#ffd166'; c.strokeStyle = '#b8860b'; c.lineWidth = 2; c.beginPath(); c.arc(co.x, co.y, 6, 0, 7); c.fill(); c.stroke(); } c.globalAlpha = 1;
    // moth
    if (moth) { const mx = 1040 - moth.p * 1120, my = moth.y0 + Math.sin(moth.p * 16) * 34; moth.x = mx; moth.y = my; A.drawMoth(c, mx, my, T); }
    A.drawAtmos(c, S.tier, T);
    // soft vignette
    { const vg = c.createRadialGradient(500, 250, 300, 500, 250, 640); vg.addColorStop(0, 'rgba(20,10,40,0)'); vg.addColorStop(1, 'rgba(20,10,40,.38)'); c.fillStyle = vg; c.fillRect(0, 0, 1000, 500); }
    // flash
    if (fx.flash > 0) { c.globalAlpha = fx.flash; c.fillStyle = fx.flashCol; c.fillRect(0, 0, 1000, 500); c.globalAlpha = 1; }
    // floaters
    c.textAlign = 'center'; c.lineJoin = 'round';
    for (const f of floaters) {
      c.globalAlpha = Math.min(1, f.life * 2.5); c.font = `900 ${f.size + 2}px "Segoe UI", system-ui, sans-serif`;
      c.lineWidth = 5; c.strokeStyle = '#140a26'; c.strokeText(f.text, f.x, f.y); c.fillStyle = f.col; c.fillText(f.text, f.x, f.y);
    }
    c.globalAlpha = 1;
  }
  function bar(c, x, y, w, h, pct, col) {
    c.fillStyle = '#00000090'; c.fillRect(x - 1, y - 1, w + 2, h + 2);
    c.fillStyle = col; c.fillRect(x, y, w * Math.max(0, Math.min(1, pct)), h);
  }

  // Tapping the field: catch the moth, or paw-tap an enemy.
  canvas.addEventListener('pointerdown', (ev) => {
    if (!battle) return;
    const r = canvas.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * 1000, y = (ev.clientY - r.top) / r.height * 500;
    if (moth && Math.hypot(x - moth.x, y - moth.y) < 60) return catchMoth();
    let best = null, bd = 90;
    for (const e of battle.enemies) { if (e.hp <= 0) continue; const d = Math.hypot(x - e.x, y - (e.y - 28 * e.size)) / Math.max(1, e.size * 0.8); if (d < bd) { bd = d; best = e; } }
    if (best) { battle.tap(best); floaters.push({ x, y, vy: -30, life: 0.4, text: '🐾', col: '#fff', size: 18 }); }
  });
  function catchMoth() {
    const mx = moth.x, my = moth.y; moth = null; mothIn = 50 + Math.random() * 60;
    S.stats.moths++; PT.questProgress(S, 'moth', 1);
    if (Math.random() < 0.5) {
      S._frenzy = Date.now() + 30000;
      banner('🦋 Golden Moth!<small>2× Petbucks for 30 seconds</small>');
    } else {
      const got = PT.gain(S, 45 * F.killBucks(PT.gOf(S)) * F.houseBucksMul(S.tier));
      banner(`🦋 Golden Moth!<small>+${fmt(got)} Petbucks</small>`); bumpBucks();
    }
    for (let i = 0; i < 12; i++) coins.push({ x: mx, y: my, vx: (Math.random() - 0.5) * 300, vy: -100 - Math.random() * 200, life: 1 });
    snd('moth'); updateDots();
  }

  // ───────────────────────── top & stage bar ─────────────────────────
  let shownBucks = -1, shownPower = -1, shownGoal = '', goalTab = null;
  $('goal').onclick = () => { if (goalTab && S && S.started) { setTab(goalTab); $('panel').scrollTop = 0; } };
  function bumpBucks() { const el = $('bucks'); el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
  function updateStageBar() {
    const r = PT.realmOf(S.tier), b = battle;
    $('realm-name').textContent = r.realm;
    $('hud-house').textContent = r.house;
    $('stage-n').textContent = `STAGE ${S.tier + 1}-${S.stage}`;
    const k = $('stage-kind');
    k.className = 'badge' + (b && b.kind === 'lord' ? ' lord' : b && b.kind === 'boss' ? ' boss' : b && b.elite ? ' elite' : '');
    k.textContent = b ? (b.kind === 'lord' ? 'Realm Lord' : b.kind === 'boss' ? 'Boss' : b.elite ? 'Alpha' : '') : '';
    // chapter pips: the 10 stages of this chapter
    const base = Math.floor((S.stage - 1) / 10) * 10;
    let h = '';
    for (let i = 1; i <= 10; i++) { const st = base + i; h += `<i class="${st <= S.maxStage ? 'done' : ''}${st === S.stage ? ' cur' : ''}${i === 10 ? ' boss' : ''}"></i>`; }
    $('pips').innerHTML = h;
    $('btn-prev').disabled = S.stage <= 1;
    $('btn-next').disabled = S.stage > S.maxStage || S.stage >= 100;
    $('btn-auto').classList.toggle('on', S.auto);
    $('btn-auto').textContent = S.auto ? 'AUTO' : 'FARM';
    $('btn-speed').textContent = (S.settings.speed || 1) + '×';
  }
  function refreshLive() {
    syncAudio();
    { const pw = PT.teamPower(S); if (pw !== shownPower) { shownPower = pw; $('power-n').textContent = fmt(pw); } }
    if (Math.floor(S.bucks) !== shownBucks) { shownBucks = Math.floor(S.bucks); $('bucks-n').textContent = fmt(S.bucks); }
    const b = battle;
    if (b) {
      const hp = $('home-hp'); hp.firstElementChild.style.width = Math.max(0, b.home / b.homeMax * 100) + '%';
      hp.lastElementChild.textContent = `HOME ${fmt(Math.max(0, b.home))} / ${fmt(b.homeMax)}`;
      const boss = b.enemies.find((e) => e.boss && e.hp > 0), bh = $('boss-hp');
      bh.hidden = !boss;
      if (boss) { bh.firstElementChild.textContent = boss.name + (b.t > 45 ? ' — ENRAGED!' : ''); bh.lastElementChild.firstElementChild.style.width = boss.hp / boss.max * 100 + '%'; }
    }
    $('frenzy').hidden = !(S._frenzy && S._frenzy > Date.now());
    { const g = PT.nextGoal(S), pct = Math.round(Math.max(0, Math.min(1, g.p)) * 100), right = g.ready ? 'GO' : g.max ? fmt(g.cur) + ' / ' + fmt(g.max) : pct + '%', key = g.text + '|' + right + '|' + pct;
      if (key !== shownGoal) { shownGoal = key; goalTab = g.tab || null; const el = $('goal'); el.classList.toggle('ready', !!g.ready); el.firstElementChild.style.width = pct + '%'; $('goal-text').textContent = g.text; $('goal-pct').textContent = right; } }
    // enable/disable anything with a price
    for (const el of document.querySelectorAll('[data-cost]')) el.disabled = S.bucks < +el.dataset.cost;
    updateCloudLabel();
  }
  function updateDots() {
    $('dot-gear').hidden = S.inv.length <= seenItems || tab === 'gear';
    $('dot-home').hidden = !(PT.canMove(S) && S.bucks >= F.housePrice(S.tier));
    $('dot-adopt').hidden = !(S.team.length < PT.teamSlots(S) && PT.adoptable(S).length && S.bucks >= PT.adoptPrice(S));
    $('dot-book').hidden = !PT.codexPending(S).length;
    $('dot-quests').hidden = !(S.daily && S.daily.quests.some((q) => q.done && !q.claimed));
  }

  $('btn-prev').onclick = () => { if (S.stage > 1) { S.stage--; S.auto = false; startBattle(); } };
  $('btn-next').onclick = () => { if (S.stage <= S.maxStage && S.stage < 100) { S.stage++; startBattle(); } };
  $('btn-auto').onclick = () => { S.auto = !S.auto; updateStageBar(); toast(S.auto ? '⏩ AUTO: advance after each win.' : '🔁 FARM: repeat this stage.'); };
  $('btn-speed').onclick = () => { S.settings.speed = S.settings.speed >= 3 ? 1 : (S.settings.speed || 1) + 1; updateStageBar(); };

  // ───────────────────────── panels ─────────────────────────
  function setTab(t) {
    if (t !== tab) snd('tab');
    tab = t;
    for (const b of document.querySelectorAll('#tabs button')) b.classList.toggle('on', b.dataset.tab === t);
    if (t === 'gear') seenItems = S.inv.length;
    renderPanel(); updateDots();
  }
  $('tabs').onclick = (e) => { const b = e.target.closest('button[data-tab]'); if (b) setTab(b.dataset.tab); };

  const petById = (id) => S.pets.find((p) => p.id === id);
  function itemStats(it) {
    const out = [];
    if (it.atk) out.push('+' + fmt(it.atk) + ' ATK');
    if (it.hp) out.push('+' + fmt(it.hp) + ' HP');
    if (it.atkPct) out.push('+' + Math.round(it.atkPct * 100) + '% ATK');
    if (it.hpPct) out.push('+' + Math.round(it.hpPct * 100) + '% HP');
    if (it.aspd) out.push('+' + Math.round(it.aspd * 100) + '% speed');
    if (it.crit) out.push('+' + Math.round(it.crit * 100) + '% crit');
    return out.join(' · ');
  }
  function itemRow(it, extra, act) {
    const R = PT.RARITIES[it.rarity], owner = S.pets.find((p) => p.equip[it.slot] === it.id);
    return `<button class="item${owner ? ' eq' : ''}" style="border-left-color:${R.color}" data-act="${act || 'item'}" data-id="${it.id}">
      <canvas class="ico" data-item="${it.id}" style="border-color:${R.color}"></canvas>
      <span class="grow"><span class="nm" style="color:${R.color}">${it.lock ? '🔒 ' : ''}${esc(it.name)}</span><br><span class="st">${R.name} · Lv ${it.ilvl} · ${itemStats(it)}</span></span>
      <span class="st">${owner ? '🐾 ' + esc(owner.name) : ''}${extra || ''}</span></button>`;
  }

  const ROLE_COL = { Frontline: '#5aa9ff', Tank: '#4fd1c5', Striker: '#ff6b8d', Assassin: '#c77dff', Archer: '#7dea8f', Engineer: '#ffab3d', Caster: '#9d7bff', Healer: '#ff8fc0', Bruiser: '#ff8a4c', Controller: '#4cc9f0' };
  function petCard(p, inTeam) {
    const sp = PT.SPECIES[p.species], c = PT.CLASSES[sp.cls], st = PT.petStats(S, p), v = sp.variants[p.variant];
    const cost1 = PT.feedCost(S, p, 1), cost10 = PT.feedCost(S, p, 10);
    const slots = ['weapon', 'armor', 'charm'].map((slot) => {
      const it = PT.findItem(S, p.equip[slot]);
      return it ? `<button class="slot full" style="border-color:${PT.RARITIES[it.rarity].color}" data-act="slot" data-pet="${p.id}" data-slot="${slot}"><b style="color:${PT.RARITIES[it.rarity].color}">${PT.ITEM_WORDS[slot].icon} ${esc(it.name)}</b><span class="dim">${itemStats(it)}</span></button>`
        : `<button class="slot" data-act="slot" data-pet="${p.id}" data-slot="${slot}"><b>${PT.ITEM_WORDS[slot].icon} Empty</b><span class="dim">tap to equip ${slot}</span></button>`;
    }).join('');
    return `<div class="card pet-card" style="--acc:${ROLE_COL[c.role] || '#7cc4ff'}">
      <div class="row">
        <div class="pframe${v.star ? ' star' : ''} evo${p.evo || 0}"><canvas class="portrait" data-pet="${p.id}"></canvas><span class="lv">Lv ${p.level}</span><span class="role">${c.role}</span></div>
        <div class="grow">
          <div class="pet-name">${esc(p.name)}${v.star ? '<span class="tag" style="color:#ffd166">★ Starlit</span>' : ''}<span class="pw">${fmt(PT.petPower(S, p))}</span></div>
          <div class="pet-sub"><b class="evo-t evo${p.evo || 0}">${PT.EVO_NAMES[p.evo || 0]}</b> ${v.name} ${sp.name} · ${c.name}</div>
          <div class="stats"><span><i>ATK</i><b>${fmt(st.atk)}</b></span><span><i>HP</i><b>${fmt(st.hp)}</b></span><span><i>CRIT</i><b>${Math.round(st.crit * 100)}%</b></span><span><i>SPD</i><b>${st.aspd.toFixed(2)}</b></span></div>
          <div class="bond"><span class="stars">${'★'.repeat(Math.min(5, Math.ceil(p.bond / 10)))}<s>${'★'.repeat(5 - Math.min(5, Math.ceil(p.bond / 10)))}</s></span> Bond ${p.bond} <span class="dim">(+${p.bond * 3}% stats · next in ${10 - p.feeds % 10} feeds)</span></div>
          ${(p.evo || 0) < PT.EVO_LEVELS.length ? `<div class="evo-bar" title="Evolution"><i style="width:${Math.min(100, p.level / PT.EVO_LEVELS[p.evo || 0] * 100)}%"></i><span>Evolves into ${PT.EVO_NAMES[(p.evo || 0) + 1]} at Lv ${PT.EVO_LEVELS[p.evo || 0]}</span></div>` : '<div class="evo-bar done"><i style="width:100%"></i><span>Fully evolved</span></div>'}
        </div>
      </div>
      <div class="slots">${slots}</div>
      ${inTeam ? `<div class="feed">
        <button class="btn pink" data-act="feed" data-pet="${p.id}" data-n="1" data-cost="${cost1}">Level up<small>${fmt(cost1)} <i class="pb"></i></small></button>
        <button class="btn pink" data-act="feed" data-pet="${p.id}" data-n="10" data-cost="${cost10}">×10<small>${fmt(cost10)} <i class="pb"></i></small></button>
        <button class="btn pink" data-act="feed" data-pet="${p.id}" data-n="max" data-cost="${cost1}">Max<small>spend all</small></button>
      </div>` : ''}
      <p class="small"><b class="gold">✦ ${c.skill.name}:</b> ${c.skill.desc}${c.passive ? ' <i>' + c.passive + '</i>' : ''}</p>
      <div class="row"><span class="small dim grow">Loves: ${sp.food}</span>
        <button class="btn alt" data-act="rename" data-pet="${p.id}">✏️ Name</button>
        ${inTeam ? (S.team.length > 1 ? `<button class="btn alt" data-act="bench" data-pet="${p.id}">Rest</button>` : '') : `<button class="btn" data-act="field" data-pet="${p.id}">Send out</button>`}
      </div>
    </div>`;
  }

  const panels = {
    pets() {
      const team = S.team.map(petById).filter(Boolean), bench = S.pets.filter((p) => !S.team.includes(p.id));
      const slots = PT.teamSlots(S), nextSlot = F.slotG[slots];
      let h = `<h2 class="sec">The Hearthguard — ${team.length}/${slots} on duty</h2><div class="grid">${team.map((p) => petCard(p, true)).join('')}</div>`;
      if (slots < 5) h += `<p class="small dim" style="margin:0 4px">Next team slot opens at ${nextSlot > 100 ? 'your next house' : 'stage ' + nextSlot}.</p>`;
      if (bench.length) h += `<h2 class="sec">Resting at home</h2><div class="grid">${bench.map((p) => petCard(p, false)).join('')}</div>`;
      return h;
    },
    gear() {
      const items = S.inv.filter((i) => gearFilter === 'all' || i.slot === gearFilter).sort((a, b) => PT.itemScore(b) - PT.itemScore(a));
      const chest = PT.chestPrice(S), junk = S.inv.filter((i) => !PT.isEquipped(S, i.id) && !i.lock && i.rarity <= 1);
      return `<div class="card"><div class="row wrap">
          <button class="btn" data-act="autoequip">✨ Equip best</button>
          <button class="btn" data-act="chest" data-cost="${chest}">🎁 Treasure chest<small>${fmt(chest)} <i class="pb"></i></small></button>
          <button class="btn alt" data-act="junk" ${junk.length ? '' : 'disabled'}>♻️ Salvage ${junk.length} Common/Sturdy</button>
        </div><p class="small">Alphas and bosses drop gear. Over 60 items, spares are salvaged — lock your favourites.</p></div>
        <div class="filters">${['all', 'weapon', 'armor', 'charm'].map((f) => `<button class="chip${gearFilter === f ? ' on' : ''}" data-act="filter" data-f="${f}">${f === 'all' ? 'All' : PT.ITEM_WORDS[f].icon + ' ' + f[0].toUpperCase() + f.slice(1)}</button>`).join('')}<span class="small dim right">${S.inv.length} items</span></div>
        ${items.length ? items.map((it) => itemRow(it)).join('') : '<div class="card"><p>No gear yet. Beat an 👑 Alpha or a boss.</p></div>'}`;
    },
    home() {
      const r = PT.realmOf(S.tier), next = PT.realmOf(S.tier + 1), price = F.housePrice(S.tier), can = PT.canMove(S);
      const newDef = PT.DEFENSE_ORDER.find((id) => PT.DEFENSES[id].tier === S.tier + 1);
      const newPet = PT.SPECIES_ORDER.find((k) => PT.SPECIES[k].unlockTier === S.tier + 1);
      let h = `<div class="card"><h3>🏠 ${esc(r.house)}</h3><p>${esc(r.blurb)}</p>
        <p><b class="gold">Hearth Blessing:</b> ×${F.houseMul(S.tier).toFixed(1)} stats · ×${F.houseBucksMul(S.tier).toFixed(2)} Petbucks · ${Math.round(PT.offlineCapSec(S) / 3600)}h offline</p></div>
        <div class="card"><h3>📦 Move house → ${esc(next.house)}</h3>
          <div class="progress"><i style="width:${S.maxStage}%"></i></div>
          <p>${can ? 'Ready to move!' : `Clear all 100 stages first: <b>${S.maxStage}/100</b>`}</p>
          <p class="small">Unlocks: ${newDef ? PT.DEFENSES[newDef].icon + ' ' + PT.DEFENSES[newDef].name + ' · ' : ''}${newPet ? '💖 ' + PT.SPECIES[newPet].name + ' to adopt · ' : ''}Hearth Blessing ×${F.houseMul(S.tier + 1).toFixed(1)} · stronger loot</p>
          <button class="btn big" data-act="move" data-cost="${can ? price : Infinity}" ${can ? '' : 'disabled'}>🚚 Buy & move in<small>${fmt(price)} <i class="pb"></i></small></button>
        </div>` + legendCard() + `<h2 class="sec">Home defenses</h2><div class="grid">`;
      for (const id of PT.DEFENSE_ORDER) {
        const d = PT.DEFENSES[id], lvl = S.defense[id], open = PT.defenseUnlocked(S, id);
        if (!open) { h += `<div class="card def" style="opacity:.6"><span class="ico">🔒</span><div class="grow"><h3>${d.name}</h3><p>${d.desc}</p><p class="small">Unlocks in the ${esc(PT.realmOf(d.tier).house)}.</p></div></div>`; continue; }
        const cost = PT.defenseCost(id, lvl), now = PT.defensePow(id, lvl), nx = PT.defensePow(id, lvl + 1);
        const show = (v) => id === 'dispenser' || id === 'bell' ? (v * 100).toFixed(1) + '%' : fmt(v);
        const unit = { barrier: 'Home HP', cannon: 'damage per ball', sprinkler: 'damage/s + slow', vacuum: 'damage per sweep', laser: 'damage/s', dispenser: 'heal per 2s', bell: 'attack speed' }[id];
        h += `<div class="card def"><span class="ico">${d.icon}</span><div class="grow"><h3>${d.name} <span class="tag">Lv ${lvl}</span></h3><p>${d.desc}</p>
          <p class="small"><b class="gold">${show(now)}</b>${PT.defenseMaxed(S, id) ? "" : ` → <b class="green">${show(nx)}</b>`} ${unit}</p></div>
          <div ${PT.defenseMaxed(S, id) ? "hidden" : ""}><button class="btn" data-act="def" data-id="${id}" data-n="1" data-cost="${cost}">Upgrade<small>${fmt(cost)} <i class="pb"></i></small></button><br><button class="btn alt" style="margin-top:4px;width:100%" data-act="def" data-id="${id}" data-n="max" data-cost="${cost}">Max</button></div>${PT.defenseMaxed(S, id) ? '<div><span class="tag">Max</span></div>' : ''}</div>`;
      }
      h += '</div><h2 class="sec">Home improvements</h2><div class="grid">';
      for (const id of PT.IMPROVE_ORDER) {
        const d = PT.IMPROVEMENTS[id], lvl = PT.imp(S, id), maxed = lvl >= d.max, cost = PT.improveCost(id, lvl);
        h += `<div class="card def"><span class="ico">${d.icon}</span><div class="grow"><h3>${d.name} <span class="tag">${lvl}/${d.max}</span></h3><p>${d.desc}</p>
          <p class="small"><b class="gold">${d.val(lvl)}</b>${maxed ? '' : ' → <b class="green">' + d.val(lvl + 1) + '</b>'} ${d.per}</p></div>
          <div>${maxed ? '<span class="tag">Max</span>' : `<button class="btn" data-act="imp" data-id="${id}" data-cost="${cost}">Build<small>${fmt(cost)} <i class="pb"></i></small></button>`}</div></div>`;
      }
      return h + '</div>';
    },
    adopt() {
      const slots = PT.teamSlots(S), price = PT.adoptPrice(S), open = PT.adoptable(S);
      let h = `<div class="card"><h3>💖 The Adoption Center</h3><p>New pets start at level 1. 1 in 20 has a rare <b class="gold">★ Starlit</b> coat.</p>
        <p>Team slots: <b>${S.team.length}/${slots}</b>${slots < 5 ? ` · next slot at ${F.slotG[slots] > 100 ? 'your next house' : 'stage ' + F.slotG[slots]}` : ''}</p></div><div class="grid">`;
      for (const k of PT.SPECIES_ORDER) {
        const sp = PT.SPECIES[k], c = PT.CLASSES[sp.cls];
        if (S.pets.some((p) => p.species === k)) continue;
        const ok = open.includes(k);
        h += `<div class="card"><div class="row"><canvas class="portrait" data-species="${k}" style="width:84px;height:92px;${ok ? '' : 'filter:brightness(.25)'}"></canvas><div class="grow">
          <div class="pet-name">${ok ? esc(sp.hero) : '???'} <span class="tag">${sp.name}</span></div><div class="pet-sub">${esc(sp.title)} · ${c.name} (${c.role})</div>
          <p class="small">${ok ? esc(sp.title) : 'Unlocks at the ' + esc(PT.realmOf(sp.unlockTier).house) + '.'}</p></div></div>
          ${ok ? `<p class="small"><b class="gold">✦ ${c.skill.name}:</b> ${c.skill.desc}</p><button class="btn pink" data-act="adopt" data-sp="${k}" data-cost="${price}">💖 Adopt<small>${fmt(price)} <i class="pb"></i></small></button>` : ''}</div>`;
      }
      return h + '</div>';
    },
    quests() {
      PT.ensureDaily(S);
      const rw = PT.questReward(S);
      let h = `<div class="card"><h3>🔥 Daily streak: ${S.streak.count} day${S.streak.count === 1 ? '' : 's'}</h3><p class="small">Come back daily for a bigger gift.</p></div><h2 class="sec">Today's missions</h2>`;
      S.daily.quests.forEach((q, i) => {
        const def = PT.QUESTS.find((x) => x.id === q.id);
        h += `<div class="card"><div class="row"><div class="grow"><h3>${def.text(q.need)}</h3><div class="progress"><i style="width:${q.have / q.need * 100}%"></i></div><p class="small">${Math.floor(q.have)}/${q.need}</p></div>
          <button class="btn" data-act="claim" data-i="${i}" ${q.done && !q.claimed ? '' : 'disabled'}>${q.claimed ? 'Claimed ✓' : 'Claim'}<small>${fmt(rw)} <i class="pb"></i></small></button></div></div>`;
      });
      const st = S.stats;
      h += `<h2 class="sec">Hearthguard records</h2><div class="card"><p>Gloomlings defeated: <b class="gold">${fmt(st.kills)}</b> · Stages cleared: <b class="gold">${fmt(st.clears)}</b> · Alphas: <b class="gold">${st.elites}</b> · Bosses: <b class="gold">${st.bosses}</b> · Realm Lords: <b class="gold">${st.lords}</b></p>
        <p>Feeds: <b class="gold">${fmt(st.feeds)}</b> · Golden Moths: <b class="gold">${st.moths}</b> · Paw-taps: <b class="gold">${fmt(st.taps)}</b> · Lifetime Petbucks: <b class="gold">${fmt(S.lifetimeBucks)}</b> · Time played: <b class="gold">${PT.fmtTime(st.playSec)}</b></p></div>`;
      return h;
    },
    book() {
      const known = PT.ENEMY_ORDER.filter((k) => S.bestiary[k]).length, ranks = PT.codexRanks(S), maxRanks = PT.ENEMY_ORDER.length * PT.CODEX_STEPS.length, pending = PT.codexPending(S);
      let h = `<div class="card"><h3>Codex mastery <span class="tag">${ranks}/${maxRanks} ranks</span></h3>
        <p class="small">Defeat Gloomlings to earn ranks. Each rank pays Petbucks and adds <b class="gold">+${PT.CODEX_BONUS * 100}%</b> Petbucks for good.</p>
        <div class="progress"><i style="width:${ranks / maxRanks * 100}%"></i></div>
        <div class="row wrap"><span class="small">Petbucks bonus now: <b class="green">+${(ranks * PT.CODEX_BONUS * 100).toFixed(1)}%</b></span>${pending.length > 1 ? `<button class="btn right" data-act="codexall">Claim all (${pending.length})</button>` : ''}</div></div>
        <h2 class="sec">Gloomling field guide — ${known}/${PT.ENEMY_ORDER.length} discovered</h2><div class="beasts">`;
      for (const k of PT.ENEMY_ORDER) {
        const e = PT.ENEMIES[k], n = S.bestiary[k] || 0, r = PT.codexRank(S, k), maxed = r >= PT.CODEX_STEPS.length, need = maxed ? 0 : PT.CODEX_STEPS[r], ready = PT.codexReady(S, k);
        h += `<div class="card beast${ready ? ' ready' : ''}"><canvas data-enemy="${k}" data-known="${n ? 1 : 0}"></canvas><h3>${n ? esc(e.name) : '???'}</h3>
          <div class="stars">${'★'.repeat(r)}<s>${'★'.repeat(PT.CODEX_STEPS.length - r)}</s></div>
          <p class="small">${n ? esc(e.lore) : 'Not met yet.'}</p>
          ${n ? `<p class="small"><b class="gold">${r ? PT.CODEX_RANKS[r - 1] : 'Unranked'}</b> · defeated ${fmt(n)}${maxed ? '' : ' / ' + fmt(need)}</p>` : ''}
          ${maxed ? '<span class="tag">Codex complete</span>' : `<div class="progress"><i style="width:${Math.min(100, n / need * 100)}%"></i></div>`}
          ${ready ? `<button class="btn" data-act="codex" data-k="${k}">Claim ${PT.CODEX_RANKS[r]}<small>+${fmt(PT.codexReward(S, r))} <i class="pb"></i></small></button>` : maxed || !n ? '' : `<p class="small dim">Next: ${PT.CODEX_RANKS[r]} · +${fmt(PT.codexReward(S, r))} <i class="pb"></i></p>`}</div>`;
      }
      h += `</div><h2 class="sec">The story so far</h2>` + PT.STORY.map((s) => `<div class="card"><h3>${esc(s.t)}</h3><p>${esc(s.s)}</p></div>`).join('');
      return h;
    },
    more() {
      const C = PT.cloud, set = S.settings;
      let acct;
      if (!C.enabled) acct = `<p>Cloud save isn't set up, so progress stays on this device.</p><button class="btn" disabled>Sign in with Google</button>`;
      else if (C.user) acct = `<p>Signed in as <b>${esc(C.user.name)}</b> <span class="dim">${esc(C.user.email)}</span></p><p>${cloudText()}</p><div class="row wrap"><button class="btn" data-act="syncnow">☁️ Save to cloud now</button><button class="btn alt" data-act="signout">Sign out</button></div>`;
      else acct = `<p>Sign in to save your progress and play on any device.</p><button class="btn big" data-act="signin">Sign in with Google</button><p class="small">${cloudText()}</p>`;
      return `<div class="card"><h3>☁️ Account & cloud save</h3>${acct}</div>
        <div class="card"><h3>⚙️ Settings</h3><div class="row wrap">
          <button class="chip${set.sound ? ' on' : ''}" data-act="set" data-k="sound">Sound effects</button>
          <button class="chip${set.music ? ' on' : ''}" data-act="set" data-k="music">Music</button>
          <button class="chip${set.barks ? ' on' : ''}" data-act="set" data-k="barks">Battle cries</button>
          <button class="chip${set.reduceMotion ? ' on' : ''}" data-act="set" data-k="reduceMotion">No screen shake</button>
        </div></div>
        <div class="card"><h3>💾 Save file</h3><p class="small">Back up or move your save as text.</p><div class="row wrap"><button class="btn alt" data-act="export">Export</button><button class="btn alt" data-act="import">Import</button><button class="btn alt" data-act="reset" style="border-color:var(--red)">Start over</button></div></div>
        <div class="card"><h3>🐾 About Petasia</h3><p class="small">Tip: tap enemies to help, and catch the 🦋 Golden Moth.</p></div>`;
    },
  };

  function cloudText() {
    const C = PT.cloud;
    return { off: 'Cloud save is off.', loading: 'Connecting…', 'signed-out': 'Not signed in.', syncing: 'Syncing…', synced: 'All progress saved to the cloud ✓' + (C.lastPush ? ' (' + new Date(C.lastPush).toLocaleTimeString() + ')' : ''), offline: 'You are offline. Progress is saved on this device and will be sent when you are back online.', error: 'Cloud save problem: ' + esc(C.error || 'unknown') }[C.status] || '';
  }
  let lastCloud = '';
  function updateCloudLabel() {
    const C = PT.cloud, txt = !C.enabled ? 'Local' : C.user ? ({ synced: 'Saved', syncing: 'Syncing', offline: 'Offline', error: 'Error' }[C.status] || 'Cloud') : C.status === 'offline' ? 'Offline' : 'Sign in';
    if (txt !== lastCloud) { lastCloud = txt; $('cloud-label').textContent = txt; }
  }
  $('btn-cloud').onclick = () => setTab('more');

  function paint(root) {
    for (const cv of root.querySelectorAll('canvas[data-pet]')) { const p = petById(cv.dataset.pet); if (p) A.petCanvas(cv, p, S, 0.4); }
    for (const cv of root.querySelectorAll('canvas[data-species]')) A.petCanvas(cv, { species: cv.dataset.species, variant: 0, equip: {} }, null, 0.4);
    for (const cv of root.querySelectorAll('canvas[data-enemy]')) A.enemyCanvas(cv, cv.dataset.enemy, 0.5, cv.dataset.known === '1');
    for (const cv of root.querySelectorAll('canvas[data-item]')) { const it = PT.findItem(S, cv.dataset.item); if (it) A.itemCanvas(cv, it); }
  }
  function renderPanel() {
    if (!S || !S.started) return;
    const panel = $('panel'), y = window.scrollY;
    panel.innerHTML = panels[tab]();
    paint(panel);
    for (const el of panel.querySelectorAll('[data-cost]')) el.disabled = S.bucks < +el.dataset.cost;
    window.scrollTo(0, y);
  }

  // Changes to the team/gear/defenses take effect at once: restart the current fight with the new stats.
  function restat() {
    if (!battle || battle.over) return;
    const old = battle;
    for (const p of old.pets) { const st = PT.petStats(S, p.pet), ratio = p.max ? p.hp / p.max : 1; p.st = st; p.max = st.hp; p.hp = st.hp * ratio; }
    const pct = old.home / old.homeMax; old.homeMax = PT.defensePow('barrier', S.defense.barrier); old.home = old.homeMax * pct;
  }

  $('panel').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
    const d = b.dataset, pet = d.pet ? petById(d.pet) : null;
    switch (d.act) {
      case 'feed': {
        const n = d.n === 'max' ? PT.feedMaxCount(S, pet) : +d.n;
        const done = PT.feed(S, pet, n);
        if (done && pet._evolved) { const st = pet._evolved; delete pet._evolved; restat(); save(); return evolved(pet, st); }
        if (done) { sfx.feed(); restat(); toast(`🍖 ${esc(pet.name)} <b>+${done} level${done > 1 ? 's' : ''}</b> (Lv ${pet.level})`); }
        break; }
      case 'slot': return slotPicker(pet, d.slot);
      case 'rename': return renamePet(pet);
      case 'bench': S.team = S.team.filter((id) => id !== pet.id); startBattle(); break;
      case 'field': {
        if (S.team.length < PT.teamSlots(S)) { S.team.push(pet.id); startBattle(); break; }
        return swapPicker(pet); }
      case 'autoequip': PT.autoEquip(S); restat(); sfx.buy(); toast('✨ Best gear equipped.'); break;
      case 'chest': { const it = PT.buyChest(S); if (it) { sfx.buy(); snd('loot', it.rarity); seenItems = S.inv.length; toast(`🎁 <b style="color:${PT.RARITIES[it.rarity].color}">${esc(it.name)}</b> (${PT.RARITIES[it.rarity].name})${PT.findItem(S, it.id) ? '' : ': bag full, salvaged'}`); } break; }
      case 'junk': { let v = 0; for (const it of S.inv.filter((i) => !PT.isEquipped(S, i.id) && !i.lock && i.rarity <= 1)) v += PT.salvage(S, it.id); snd('salvage'); seenItems = S.inv.length; toast(`♻️ Salvaged for <b>${fmt(v)}</b> <i class="pb"></i>`); break; }
      case 'filter': gearFilter = d.f; break;
      case 'item': return itemModal(PT.findItem(S, d.id));
      case 'def': {
        let n = 0; const max = d.n === 'max' ? 200 : 1;
        while (n < max && PT.upgradeDefense(S, d.id)) n++;
        if (n) { sfx.buy(); restat(); }
        break; }
      case 'imp': if (PT.buyImprovement(S, d.id)) { snd('build'); restat(); toast('🔨 ' + PT.IMPROVEMENTS[d.id].name + ' improved!'); } break;
      case 'move': return confirmMove();
      case 'adopt': return adopt(d.sp);
      case 'codex': { const r = PT.codexRank(S, d.k), got = PT.claimCodex(S, d.k); if (got) { snd('quest'); bumpBucks(); toast(`Codex: <b>${esc(PT.ENEMIES[d.k].name)}</b> is now <b class="gold">${PT.CODEX_RANKS[r]}</b> · +${fmt(got)} <i class="pb"></i>`); save(); } break; }
      case 'codexall': { let got = 0, n = 0; for (const k of PT.ENEMY_ORDER) for (let g; (g = PT.claimCodex(S, k)) > 0;) { got += g; n++; } if (n) { snd('quest'); bumpBucks(); toast(`Codex: <b>${n}</b> rank${n > 1 ? 's' : ''} claimed · +${fmt(got)} <i class="pb"></i>`); save(); } break; }
      case 'prestige': return confirmPrestige();
      case 'legend': if (PT.buyLegend(S, d.id)) { snd('levelup'); restat(); toast(`${PT.LEGEND[d.id].name} is now level <b class="gold">${PT.lg(S, d.id)}</b>`); save(); } break;
      case 'claim': { const got = PT.claimQuest(S, +d.i); if (got) { snd('quest'); bumpBucks(); toast(`📜 Mission complete: <b>+${fmt(got)}</b> <i class="pb"></i>`); } break; }
      case 'set': S.settings[d.k] = !S.settings[d.k]; syncAudio(); PT.audio.unlock(); break;
      case 'signin': PT.cloud.signIn().catch((err) => toast('Sign-in failed: ' + esc((err && err.message) || err))); return;
      case 'signout': PT.cloud.signOut().then(renderPanel); return;
      case 'syncnow': save(); PT.cloud.push(true).then(() => { renderPanel(); toast(cloudText()); }); return;
      case 'export': return modal(`<h2>💾 Export save</h2><p>Copy this text and keep it somewhere safe.</p><textarea readonly onclick="this.select()">${esc(btoa(unescape(encodeURIComponent(JSON.stringify(S)))))}</textarea><div class="modal-actions"><button class="btn" data-m="x">Done</button></div>`);
      case 'import': return modal(`<h2>📥 Import save</h2><p>Paste a save you exported earlier. This replaces the game on this device.</p><textarea id="imp"></textarea><div class="modal-actions"><button class="btn alt" data-m="x">Cancel</button><button class="btn" data-m="go">Import</button></div>`,
        (m) => { if (m !== 'go') return; try { const st = PT.migrate(JSON.parse(decodeURIComponent(escape(atob($('imp').value.trim()))))); if (!PT.validSave(st)) throw 0; adoptState(st, 'Save imported.'); } catch (err) { toast('That save text could not be read.'); return false; } });
      case 'reset': return modal(`<h2>Start over?</h2><p>This erases your pets, gear and houses on this device${PT.cloud.user ? '. Your cloud save is replaced as soon as the new game is saved' : ''}. It cannot be undone.</p><div class="modal-actions"><button class="btn alt" data-m="x">Keep playing</button><button class="btn" data-m="go" style="background:var(--red)">Erase everything</button></div>`,
        (m) => { if (m !== 'go') return; PT.clearLocal(); S = PT.newState(); battle = null; $('panel').innerHTML = ''; setTimeout(intro, 50); });
    }
    renderPanel(); updateDots(); updateStageBar();
  });

  function slotPicker(pet, slot) {
    const cur = PT.findItem(S, pet.equip[slot]);
    const items = S.inv.filter((i) => i.slot === slot && i.id !== (cur && cur.id)).sort((a, b) => PT.itemScore(b) - PT.itemScore(a));
    const rows = items.map((it) => { const d = PT.itemScore(it) - PT.itemScore(cur); return itemRow(it, d > 0 ? ' <b class="green">▲</b>' : ' <b class="red">▼</b>', 'pick').replace('data-act="pick"', 'data-m="pick"'); }).join('');
    modal(`<h2>${PT.ITEM_WORDS[slot].icon} ${esc(pet.name)}'s ${slot}</h2>${cur ? '<p>Equipped:</p>' + itemRow(cur).replace('data-act="item"', '') : '<p>Nothing equipped.</p>'}
      <p>${items.length ? 'Choose a replacement:' : 'No other ' + slot + ' in the bag.'}</p>${rows}
      <div class="modal-actions">${cur ? '<button class="btn alt" data-m="off">Unequip</button>' : ''}<button class="btn" data-m="x">Close</button></div>`,
      (m, b) => { if (m === 'pick') { PT.equip(S, pet, b.dataset.id); snd('equip'); } else if (m === 'off') pet.equip[slot] = null; restat(); renderPanel(); });
  }
  function itemModal(it) {
    if (!it) return;
    const R = PT.RARITIES[it.rarity], owner = S.pets.find((p) => p.equip[it.slot] === it.id), v = PT.salvageValue(it);
    const team = S.team.map(petById).filter(Boolean);
    modal(`<h2 style="color:${R.color}">${PT.ITEM_WORDS[it.slot].icon} ${esc(it.name)}</h2><p>${R.name} ${it.slot} · item level ${it.ilvl}</p><p><b class="gold">${itemStats(it)}</b></p>
      <p>${owner ? 'Worn by ' + esc(owner.name) + '.' : 'In the bag.'}</p><p>Give it to:</p><div class="row wrap">${team.map((p) => `<button class="btn" data-m="eq" data-pet="${p.id}">${esc(p.name)}</button>`).join('')}</div>
      <div class="modal-actions"><button class="btn alt" data-m="lock">${it.lock ? '🔓 Unlock' : '🔒 Lock'}</button>${owner ? '' : `<button class="btn alt" data-m="sal">♻️ Salvage (+${fmt(v)} <i class="pb"></i>)</button>`}<button class="btn" data-m="x">Close</button></div>`,
      (m, b) => { if (m === 'eq') { PT.equip(S, petById(b.dataset.pet), it.id); snd('equip'); } else if (m === 'lock') it.lock = !it.lock; else if (m === 'sal') { PT.salvage(S, it.id); snd('salvage'); } restat(); seenItems = S.inv.length; renderPanel(); });
  }
  function swapPicker(pet) {
    modal(`<h2>Send out ${esc(pet.name)}</h2><p>The team is full. Who takes a rest?</p><div class="row wrap">${S.team.map(petById).map((p) => `<button class="btn" data-m="${p.id}">${esc(p.name)} (Lv ${p.level})</button>`).join('')}</div><div class="modal-actions"><button class="btn alt" data-m="x">Cancel</button></div>`,
      (m) => { if (m === 'x') return; S.team[S.team.indexOf(m)] = pet.id; startBattle(); renderPanel(); });
  }
  function renamePet(pet) {
    modal(`<h2>Name your ${PT.SPECIES[pet.species].name}</h2><input type="text" id="nm" maxlength="16" value="${esc(pet.name)}"><div class="modal-actions"><button class="btn alt" data-m="x">Cancel</button><button class="btn" data-m="ok">Save</button></div>`,
      (m) => { if (m === 'ok') { const v = $('nm').value.trim().slice(0, 16); if (v) pet.name = v; renderPanel(); } });
  }
  function legendCard() {
    const L = S.legend, gain = PT.bonesFor(S.bestG), can = gain > 0;
    let h = `<h2 class="sec">Legend of the Neighbourhood</h2><div class="card legend"><h3><i class="bone"></i> ${fmt(L.bones)} Golden Bones <span class="tag">${L.runs} legend${L.runs === 1 ? '' : 's'} told</span></h3>
      <p class="small">Start again from the first house for <b class="gold">Golden Bones</b>, which buy permanent boosts.</p>
      <p>${can ? `Reset now for <b class="gold">${fmt(gain)}</b> Golden Bone${gain === 1 ? '' : 's'}.` : 'Unlocks at <b>House 2, stage 50</b>.'}</p>
      <button class="btn big" data-act="prestige" ${can ? '' : 'disabled'}>Begin a new legend${can ? `<small>+${fmt(gain)} Golden Bones</small>` : ''}</button></div><div class="grid">`;
    for (const id of PT.LEGEND_ORDER) {
      const d = PT.LEGEND[id], lvl = PT.lg(S, id), cost = PT.legendCost(lvl), maxed = lvl >= d.max, pc = (x) => (id === 'study' ? '-' : '+') + Math.round(x * d.per * 100) + '%';
      h += `<div class="card def"><span class="ico">${d.icon}</span><div class="grow"><h3>${d.name} <span class="tag">Lv ${lvl}</span></h3><p>${d.desc}</p>
        <p class="small"><b class="gold">${pc(lvl)}</b>${maxed ? '' : ' → <b class="green">' + pc(lvl + 1) + '</b>'}</p></div>
        <div>${maxed ? '<span class="tag">Max</span>' : `<button class="btn" data-act="legend" data-id="${id}" ${L.bones >= cost ? '' : 'disabled'}>Boost<small>${cost} <i class="bone"></i></small></button>`}</div></div>`;
    }
    return h + '</div>';
  }
  function confirmPrestige() {
    const gain = PT.bonesFor(S.bestG); if (!gain) return;
    modal(`<h2>Begin a new legend?</h2>
      <p>Restart at the first house and earn <b class="gold">${fmt(gain)} Golden Bone${gain === 1 ? '' : 's'}</b>.</p>
      <p><b class="green">Keep:</b> pets, bond, evolutions, team size, improvements, codex, boosts.</p>
      <p><b class="red">Lose:</b> house, stage, Petbucks, pet levels, gear, defenses. Cannot be undone.</p>
      <div class="modal-actions"><button class="btn alt" data-m="x">Not yet</button><button class="btn big" data-m="go">Begin again</button></div>`,
      (m) => { if (m !== 'go') return; const got = PT.prestige(S); if (!got) return; seenItems = 0; snd('move'); banner(`A new legend begins!<small>+${fmt(got)} Golden Bones · spend them in Home</small>`); startBattle(); restat(); setTab('home'); updateStageBar(); save(); PT.cloud.push(true); });
  }
  function evolved(pet, stage) {
    snd('adopt'); fx.flash = 0.5; fx.flashCol = '#fff6b0';
    banner(`${esc(pet.name)} evolved!<small>${PT.EVO_NAMES[stage]}</small>`);
    modal(`<div class="story-step"><h2>${esc(pet.name)} evolved!</h2>
      <div class="pframe evo${stage}" style="margin:6px auto 10px;width:130px;height:150px;--acc:#ffd84a"><canvas class="portrait" data-pet="${pet.id}"></canvas></div>
      <p><b class="gold">${PT.EVO_NAMES[stage - 1]} → ${PT.EVO_NAMES[stage]}</b></p>
      <p><b class="green">+${Math.round(PT.EVO_BONUS * 100)}% attack and health</b>, for good.</p>
      ${stage < PT.EVO_LEVELS.length ? `<p class="small dim">Next: ${PT.EVO_NAMES[stage + 1]} at Lv ${PT.EVO_LEVELS[stage]}</p>` : '<p class="small gold">This is their final form.</p>'}
      <div class="modal-actions"><button class="btn big" data-m="x">Onward!</button></div></div>`);
    renderPanel(); updateDots();
  }
  function confirmMove() {
    const next = PT.realmOf(S.tier + 1), price = F.housePrice(S.tier);
    modal(`<h2>🚚 Move to the ${esc(next.house)}?</h2><p>Everything comes with you. Stages restart at 1 in <b>${esc(next.realm)}</b>.</p><p>Price: <b class="gold">${fmt(price)} <i class="pb"></i></b></p>
      <div class="modal-actions"><button class="btn alt" data-m="x">Not yet</button><button class="btn big" data-m="go">Move in!</button></div>`,
      (m) => { if (m !== 'go') return; if (PT.moveHouse(S)) { snd('move'); banner(`🏡 Welcome to the ${esc(next.house)}!<small>The Whisker Gate opens onto ${esc(next.realm)}</small>`); startBattle(); save(); renderPanel(); updateDots(); } });
  }
  function adopt(species) {
    const variant = PT.rollVariant(species), pet = PT.adopt(S, species, variant);
    if (!pet) return;
    snd('adopt'); save();
    const sp = PT.SPECIES[species], v = sp.variants[variant];
    modal(`<div class="story-step"><h2>💖 ${esc(sp.hero)} joined the Hearthguard!</h2><canvas id="newpet" style="width:140px;height:154px"></canvas>
      <p><b>${v.star ? '★ Starlit ' : ''}${v.name} ${sp.name}</b> · ${esc(sp.title)}${v.star ? '<br><b class="gold">A rare Starlit coat! Lucky you.</b>' : ''}</p><p>${esc(sp.bio)}</p>
      <p class="small">${S.team.includes(pet.id) ? 'Joined the team.' : 'Resting at home — the team is full.'}</p></div><div class="modal-actions"><button class="btn big" data-m="x">Welcome!</button></div>`);
    A.petCanvas($('newpet'), pet, S, 0.4);
    startBattle(); renderPanel(); updateDots();
  }

  // ───────────────────────── intro: story + starter ─────────────────────────
  function intro() {
    let step = 0, chosen = 'shiba', variant = 0;
    const show = () => {
      if (step < PT.STORY.length) {
        const st = PT.STORY[step];
        modal(`<div class="story-step"><div style="font-size:46px">${['🏠', '🌑', '🚪', '⚔️'][step]}</div><h2>${esc(st.t)}</h2><p>${esc(st.s)}</p></div><div class="modal-actions"><button class="btn alt" data-m="skip">Skip</button><button class="btn big" data-m="next">Next ▶</button></div>`,
          (m) => { step = m === 'skip' ? PT.STORY.length : step + 1; setTimeout(show, 0); });
        return;
      }
      const starters = PT.SPECIES_ORDER.filter((k) => PT.SPECIES[k].starter);
      const sp = PT.SPECIES[chosen], c = PT.CLASSES[sp.cls];
      modal(`<h2>Who is your first hero?</h2><p class="small">You can adopt the others later.</p>
        <div class="starters">${starters.map((k) => `<button class="starter${k === chosen ? ' on' : ''}" data-m="sp" data-k="${k}"><canvas data-k="${k}"></canvas><b>${PT.SPECIES[k].name}</b><span>${PT.CLASSES[PT.SPECIES[k].cls].name}</span></button>`).join('')}</div>
        <div class="card"><h3>${esc(sp.hero)} ${esc(sp.title)}</h3><p class="small"><b class="gold">${c.name} · ${c.role}.</b> ✦ ${c.skill.name}: ${c.skill.desc}</p>
        <div class="variants">${sp.variants.filter((v) => !v.star).map((v, i) => `<button class="chip${i === variant ? ' on' : ''}" data-m="var" data-i="${i}">${v.name}</button>`).join('')}</div>
        <input type="text" id="nm" maxlength="16" placeholder="Name (${esc(sp.hero)})"></div>
        <div class="modal-actions"><button class="btn big" data-m="go">Open the Whisker Gate ▶</button></div>`,
        (m, b) => {
          if (m === 'sp') { chosen = b.dataset.k; variant = 0; setTimeout(show, 0); return; }
          if (m === 'var') { variant = +b.dataset.i; setTimeout(show, 0); return; }
          if (m === 'go') {
            const name = $('nm').value.trim().slice(0, 16);
            const pet = PT.makePet(chosen, variant, name || sp.hero);
            S.pets.push(pet); S.team.push(pet.id); S.started = true; S.createdAt = Date.now();
            PT.ensureDaily(S); PT.checkStreak(S); PT.gain(S, 20);
            setTimeout(begin, 0);
          }
        });
      for (const cv of document.querySelectorAll('.starter canvas')) A.petCanvas(cv, { species: cv.dataset.k, variant: cv.dataset.k === chosen ? variant : 0, equip: {} }, null, 0.4);
    };
    show();
  }

  // ───────────────────────── boot, offline, cloud ─────────────────────────
  function begin() {
    startBattle(); setTab('pets'); updateStageBar(); refreshLive(); save();
    banner('🐾 The Hearthguard is on duty!<small>Your pets fight on their own. Feed them to level up.</small>');
  }
  function welcomeBack(rep, streakGift) {
    let h = '';
    if (rep) {
      const lead = petById(S.team[0]);
      h += `<h2>🌙 While you were away…</h2><p>Away ${PT.fmtTime(rep.away)}: held stage ${rep.stage}, beat <b>${fmt(rep.kills)}</b> Gloomlings.</p>
        <p style="font-size:22px;text-align:center"><b class="gold">+${fmt(rep.bucks)} <i class="pb"></i></b></p>
        ${rep.items.length ? '<p>They also found:</p>' + rep.items.map((it) => itemRow(it).replace('data-act="item"', '')).join('') : ''}`;
    }
    if (streakGift) h += `<h2>🔥 Day ${S.streak.count} streak!</h2><p>Welcome-home gift: <b class="gold">+${fmt(streakGift)} <i class="pb"></i></b></p>`;
    if (h) modal(h + `<div class="modal-actions"><button class="btn big" data-m="x">Good pets! 🐾</button></div>`);
  }
  function resume() {
    const rep = PT.applyOffline(S), had = S.streak.day;
    PT.ensureDaily(S);
    const gift = PT.checkStreak(S);
    startBattle(); setTab(tab); updateStageBar(); refreshLive();
    welcomeBack(rep, had ? gift : 0);
    save();
  }
  function adoptState(st, msg) {
    S = PT.migrate(st); seenItems = S.inv.length; floaters = []; coins = [];
    PT.saveLocal(S); closeModal();
    if (S.started) { startBattle(); setTab(tab); updateStageBar(); }
    if (msg) toast('☁️ ' + msg);
  }

  PT.cloud.hooks.getState = () => S;
  PT.cloud.hooks.adopt = adoptState;
  PT.cloud.hooks.changed = () => { updateCloudLabel(); if (tab === 'more' && S && S.started && $('modal').hidden) renderPanel(); };
  PT.cloud.hooks.choose = (local, remote) => {
    const line = (s) => `${esc(PT.realmOf(s.tier).house)}, stage ${s.stage} · ${s.pets.length} pet${s.pets.length === 1 ? '' : 's'} · ${fmt(s.lifetimeBucks)} <i class="pb"></i> earned`;
    return modal(`<h2>☁️ Two saves found</h2><p>This device and your account have different games. Keep which one?</p>
      <div class="card"><h3>This device</h3><p>${line(local)}</p></div><div class="card"><h3>Cloud</h3><p>${line(remote)}</p></div>
      <div class="modal-actions"><button class="btn" data-m="local">Keep this device</button><button class="btn" data-m="cloud">Use cloud save</button></div>`,
      (m) => { closeModal(m); return false; });
  };

  document.addEventListener('visibilitychange', () => {
    if (!S || !S.started) return;
    if (document.hidden) { hiddenAt = Date.now(); PT.saveLocal(S); PT.cloud.dirty = true; PT.cloud.push(true); }
    else if (hiddenAt && Date.now() - hiddenAt > 60000) { awayMs += Date.now() - hiddenAt; hiddenAt = 0; last = performance.now(); } // paid out by the main loop as soon as no pop-up is open
  });
  window.addEventListener('pagehide', () => { if (S && S.started) PT.saveLocal(S); });

  // Offline play: the service worker is only active on the deployed site (see tools/build-site.js).
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').then((reg) => {
      reg.addEventListener('updatefound', () => {
        const w = reg.installing; if (!w) return;
        w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) { toast('✨ A new version is ready. <u>Reopen the game</u> to update.'); w.postMessage('skipWaiting'); } });
      });
    }).catch(() => {});
  }

  S = PT.loadLocal() || PT.newState();
  seenItems = S.inv.length;
  window.PT_DEBUG = { get state() { return S; }, get battle() { return battle; }, save };
  requestAnimationFrame(frame);
  if (S.started && S.team.length) resume(); else { S = PT.newState(); intro(); }
  PT.cloud.init();
})();
