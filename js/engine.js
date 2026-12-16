/*
 * Petasia — game engine: state, formulas, economy, items and the auto-battle simulation.
 * No DOM here, so tools/sim.js can run the same battles headless in Node.
 */
(function (G) {
  'use strict';
  const PT = G.PT;
  const SAVE_KEY = 'petasia.save.v1';
  const VERSION = 1;

  // ───────────────────────── Number formatting ─────────────────────────
  const SUFFIX = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
  PT.fmt = function (n) {
    if (!isFinite(n)) return '∞';
    if (n < 0) return '-' + PT.fmt(-n);
    if (n < 1000) return n < 10 && n % 1 ? n.toFixed(1) : Math.floor(n).toString();
    let i = Math.floor(Math.log10(n) / 3);
    if (i < SUFFIX.length) { const v = n / Math.pow(1000, i); return (v < 100 ? v.toFixed(v < 10 ? 2 : 1) : Math.floor(v)) + SUFFIX[i]; }
    // beyond Dc: aa, ab, ac... like many idle games
    i -= SUFFIX.length;
    const a = String.fromCharCode(97 + Math.floor(i / 26) % 26), b = String.fromCharCode(97 + i % 26);
    const v = n / Math.pow(1000, i + SUFFIX.length);
    return v.toFixed(v < 10 ? 2 : 1) + a + b;
  };
  PT.fmtTime = function (sec) {
    sec = Math.max(0, Math.floor(sec));
    const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
    if (h) return h + 'h ' + m + 'm';
    if (m) return m + 'm ' + s + 's';
    return s + 's';
  };

  // ───────────────────────── Core formulas ─────────────────────────
  // g = global stage number (realm tier * 100 + stage in realm), starting at 1.
  const F = (PT.F = {
    enemyHp: (g) => 13 * Math.pow(1.093, g - 1),
    enemyAtk: (g) => 3 * Math.pow(1.087, g - 1),
    killBucks: (g) => 1.6 * Math.pow(1.083, g - 1),
    petGrowth: (L) => Math.pow(1.08, L - 1),
    levelCost: (L) => Math.ceil(6 * Math.pow(1.088, L - 1)),
    houseMul: (tier) => 1 + 0.5 * tier,          // Hearth Blessing on pet stats
    houseBucksMul: (tier) => 1 + 0.35 * tier,
    housePrice: (tier) => Math.ceil(500 * F.killBucks(tier * 100 + 100)), // price to move INTO tier+1
    itemPow: (ilvl) => Math.pow(1.08, ilvl - 1),
    bondMul: (bond) => 1 + 0.03 * bond,
    slotG: [1, 6, 30, 60, 101],                 // global stage at which team slot n opens
  });

  // Defense formulas. off = effective level offset so late-unlocked defenses are relevant on arrival.
  PT.DEF_STATS = {
    barrier:   { c0: 8,  off: 0,   pow: (l) => 40 * Math.pow(1.083, l - 1) },  // home max HP
    cannon:    { c0: 6,  off: 0,   pow: (l) => 3.2 * Math.pow(1.085, l - 1) }, // dmg per ball, every 1.6s
    sprinkler: { c0: 10, off: 90,  pow: (l) => 1.2 * Math.pow(1.085, l - 1) }, // dps to enemies in zone
    vacuum:    { c0: 12, off: 190, pow: (l) => 10 * Math.pow(1.085, l - 1) },  // dmg to all every 6s
    laser:     { c0: 14, off: 290, pow: (l) => 4 * Math.pow(1.085, l - 1) },   // dps on toughest
    dispenser: { c0: 16, off: 390, max: 111, pow: (l) => Math.min(0.08, 0.025 + 0.0005 * (l - 391)) }, // heal % every 2s
    bell:      { c0: 18, off: 490, max: 126, pow: (l) => Math.min(0.6, 0.1 + 0.004 * (l - 491)) },     // team aspd bonus
  };
  PT.defenseCost = function (id, lvl) { // cost to go from lvl to lvl+1 (lvl 0 = buy it)
    const d = PT.DEF_STATS[id];
    return Math.ceil(d.c0 * Math.pow(1.09, lvl + d.off));
  };
  PT.defensePow = function (id, lvl) {
    if (!lvl) return 0;
    const d = PT.DEF_STATS[id];
    return d.pow(lvl + d.off);
  };

  // ───────────────────────── RNG ─────────────────────────
  PT.rng = Math.random;
  const rnd = () => PT.rng();
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  PT.uid = () => Date.now().toString(36) + Math.floor(rnd() * 1e9).toString(36);

  // ───────────────────────── State ─────────────────────────
  PT.newState = function () {
    const now = Date.now();
    return {
      v: VERSION, createdAt: now, updatedAt: now, lastSeen: now,
      started: false,
      bucks: 0, lifetimeBucks: 0,
      tier: 0, stage: 1, maxStage: 0,   // maxStage = highest stage cleared in the current realm
      bestG: 0,                         // highest global stage ever cleared
      auto: true,                       // auto-advance after a clear; off = farm the same stage
      pets: [], team: [],
      inv: [],
      defense: { barrier: 1, cannon: 1, sprinkler: 0, vacuum: 0, laser: 0, dispenser: 0, bell: 0 },
      improve: { fence: 0, garden: 0, beds: 0, lantern: 0, kitchen: 0, night: 0 },
      bestiary: {},
      legend: { bones: 0, total: 0, runs: 0, bestG: 0, up: { might: 0, vital: 0, fortune: 0, study: 0 } }, // survives a Legend reset
      codex: {},                        // Gloomling kind → number of codex ranks claimed
      stats: { kills: 0, clears: 0, elites: 0, bosses: 0, lords: 0, feeds: 0, moths: 0, taps: 0, fails: 0, playSec: 0 },
      daily: null, streak: { day: '', count: 0 },
      settings: { speed: 1, sound: true, music: true, barks: true, reduceMotion: false },
      cloud: { uid: null, lastSync: 0 },
    };
  };

  PT.migrate = function (s) {
    const base = PT.newState();
    s = Object.assign(base, s || {});
    s.defense = Object.assign(base.defense, s.defense || {});
    s.improve = Object.assign(PT.newState().improve, s.improve || {});
    s.stats = Object.assign(PT.newState().stats, s.stats || {});
    s.settings = Object.assign(PT.newState().settings, s.settings || {});
    s.cloud = Object.assign({ uid: null, lastSync: 0 }, s.cloud || {});
    s.streak = Object.assign({ day: '', count: 0 }, s.streak || {});
    for (const k of ['bucks', 'lifetimeBucks', 'tier', 'stage', 'maxStage', 'bestG']) { const n = Number(s[k]); s[k] = isFinite(n) && n >= 0 ? n : (k === 'stage' ? 1 : 0); }
    if (s.stage < 1) s.stage = 1;
    for (const k of ['pets', 'team', 'inv']) if (!Array.isArray(s[k])) s[k] = [];
    if (!s.bestiary || typeof s.bestiary !== 'object') s.bestiary = {};
    if (!s.codex || typeof s.codex !== 'object') s.codex = {};
    { const L = PT.newState().legend, old = s.legend && typeof s.legend === 'object' ? s.legend : {};
      s.legend = Object.assign(L, old); s.legend.up = Object.assign(PT.newState().legend.up, old.up && typeof old.up === 'object' ? old.up : {});
      for (const k of ['bones', 'total', 'runs', 'bestG']) { const n = Number(s.legend[k]); s.legend[k] = isFinite(n) && n >= 0 ? Math.floor(n) : 0; }
      for (const k in s.legend.up) { const n = Number(s.legend.up[k]); s.legend.up[k] = isFinite(n) && n >= 0 ? Math.floor(n) : 0; } }
    for (const p of s.pets) if (p && typeof p.evo !== 'number') p.evo = PT.evoFor(p.level || 1); // saves from before evolution
    s.v = VERSION;
    return s;
  };
  // Is this (already migrated) save safe to load? Guards imports and cloud saves against damaged or hand-made data.
  PT.validSave = function (s) {
    try {
      const id = (v) => typeof v === 'string' && /^[\w-]{1,40}$/.test(v), num = (v) => typeof v === 'number' && isFinite(v);
      if (!s || !s.started || !s.pets.length || !s.team.length) return false;
      for (const p of s.pets) {
        if (!p || !id(p.id) || !PT.SPECIES[p.species] || !num(p.level) || p.level < 1 || typeof p.name !== 'string') return false;
        if (!p.equip || typeof p.equip !== 'object' || !PT.SPECIES[p.species].variants[p.variant]) return false;
      }
      if (!s.team.every((t) => s.pets.some((p) => p.id === t))) return false;
      for (const it of s.inv) {
        if (!it || !id(it.id) || !PT.ITEM_WORDS[it.slot] || !PT.RARITIES[it.rarity] || !Number.isInteger(it.rarity) || !num(it.ilvl) || typeof it.name !== 'string') return false;
      }
      for (const k in s.defense) if (!num(s.defense[k]) || s.defense[k] < 0) return false;
      for (const k in s.improve) if (!num(s.improve[k]) || s.improve[k] < 0) return false;
      return true;
    } catch (err) { return false; }
  };

  PT.saveLocal = function (s) {
    s.updatedAt = Date.now();
    s.lastSeen = s.updatedAt;
    try { G.localStorage && G.localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch (e) { /* storage full or blocked */ }
  };
  PT.loadLocal = function () {
    try {
      const raw = G.localStorage && G.localStorage.getItem(SAVE_KEY);
      return raw ? PT.migrate(JSON.parse(raw)) : null;
    } catch (e) { return null; }
  };
  PT.clearLocal = function () { try { G.localStorage.removeItem(SAVE_KEY); } catch (e) {} };

  // Progress score: used to pick the better save when local and cloud disagree.
  PT.progressScore = (s) => (s && s.started ? (s.lifetimeBucks || 0) : -1);
  // Which of two saves of the same game is further along? Real progress (house, stage, levels) counts before Petbucks,
  // so a device that only collected offline earnings does not beat one that was actually played.
  PT.saveRank = function (s) {
    if (!s || !s.started) return [-1, 0, 0, 0, 0];
    let lv = 0;
    for (const p of s.pets) lv += p.level || 0;
    for (const k in s.defense) lv += s.defense[k] || 0;
    for (const k in s.improve) lv += s.improve[k] || 0;
    return [(s.legend && s.legend.runs) || 0, s.tier, s.bestG, lv, s.lifetimeBucks || 0]; // a Legend reset outranks the run it ended
  };
  PT.isAhead = function (a, b) {
    const x = PT.saveRank(a), y = PT.saveRank(b);
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] > y[i];
    return false;
  };

  // ───────────────────────── Realm helpers ─────────────────────────
  PT.realmOf = function (tier) {
    const r = PT.REALMS[Math.min(tier, PT.REALMS.length - 1)];
    if (tier < PT.REALMS.length) return r;
    const n = tier - PT.REALMS.length + 1;
    return Object.assign({}, r, { realm: 'Endless Gloomrift ' + roman(n), house: 'Starlight Castle ' + roman(n + 1) });
  };
  function roman(n) {
    const m = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
    let o = ''; for (const [v, t] of m) while (n >= v) { o += t; n -= v; } return o;
  }
  PT.gOf = (s, stage) => s.tier * 100 + (stage || s.stage);
  PT.stageKind = function (stage) {
    if (stage % 100 === 0) return 'lord';
    if (stage % 10 === 0) return 'boss';
    return 'normal';
  };
  PT.bossFor = function (tier, stage) {
    const chapter = Math.floor((stage - 1) / 10); // 0..9
    return PT.BOSSES[(tier * 7 + chapter * 3) % PT.BOSSES.length];
  };
  PT.chapterRoster = function (tier, stage) {
    const realm = PT.realmOf(tier);
    const chapter = Math.min(9, Math.floor((stage - 1) / 10));
    // Each chapter adds one new kind of Gloomling; the last three kinds are in the mix.
    const kinds = realm.roster.slice(Math.max(0, chapter - 2), chapter + 1);
    return { kinds, fresh: realm.roster[chapter] };
  };

  // ───────────────────────── Pets ─────────────────────────
  PT.makePet = function (species, variant, name) {
    return { id: PT.uid(), species, variant: variant || 0, name: name || PT.SPECIES[species].hero,
             level: 1, bond: 0, feeds: 0, equip: { weapon: null, armor: null, charm: null } };
  };
  PT.findItem = (s, id) => (id ? s.inv.find((i) => i.id === id) || null : null);
  // One number for how strong a pet is: damage per second plus toughness.
  PT.petPower = function (s, pet) { const st = PT.petStats(s, pet); return Math.round(st.atk * st.aspd * (1 + st.crit) * 4 + st.hp * 0.5); };
  PT.teamPower = function (s) { let n = 0; for (const id of s.team) { const p = s.pets.find((q) => q.id === id); if (p) n += PT.petPower(s, p); } return n; };
  // ── Evolution: a pet evolves for good when it first reaches these levels. It grows, gains new trim and gets stronger.
  PT.EVO_LEVELS = [25, 75, 150];
  PT.EVO_NAMES = ['Recruit', 'Guardian', 'Champion', 'Legend'];
  PT.EVO_BONUS = 0.15; // +15% attack and health per evolution
  PT.evoFor = (level) => PT.EVO_LEVELS.filter((l) => level >= l).length;
  PT.syncEvo = function (pet) { const ev = PT.evoFor(pet.level); if (ev > (pet.evo || 0)) { pet.evo = ev; return ev; } return 0; };

  // ── Legend: restart from the first house in exchange for Golden Bones, which buy permanent boosts.
  PT.LEGEND = {
    might:   { name: 'Lionheart',   icon: '⚔️', desc: 'Pet attack', per: 0.1, max: 50 },
    vital:   { name: 'Nine Lives',  icon: '❤️', desc: 'Pet health', per: 0.1, max: 50 },
    fortune: { name: 'Golden Bowl', icon: '🪙', desc: 'Petbucks earned', per: 0.1, max: 50 },
    study:   { name: 'Old Tricks',  icon: '📘', desc: 'Cheaper level-ups', per: 0.03, max: 15 },
  };
  PT.LEGEND_ORDER = ['might', 'vital', 'fortune', 'study'];
  PT.LEGEND_MIN_G = 150; // House 2, stage 50
  PT.bonesFor = (bestG) => (bestG < PT.LEGEND_MIN_G ? 0 : Math.floor(Math.pow((bestG - 100) / 20, 1.3)));
  PT.lg = (s, id) => (s.legend && s.legend.up && s.legend.up[id]) || 0;
  PT.legendCost = (lvl) => lvl + 1;
  PT.buyLegend = function (s, id) {
    const d = PT.LEGEND[id]; if (!d) return false;
    const lvl = PT.lg(s, id), c = PT.legendCost(lvl);
    if (lvl >= d.max || s.legend.bones < c) return false;
    s.legend.bones -= c; s.legend.up[id] = lvl + 1;
    return true;
  };
  PT.canPrestige = (s) => PT.bonesFor(s.bestG) > 0;
  // Keeps: pets (with bond and evolution), team size, home improvements, codex, records, Legend boosts.
  // Resets: house, stage, Petbucks, pet levels, gear, home defenses.
  PT.prestige = function (s) {
    const b = PT.bonesFor(s.bestG); if (!b) return 0;
    const L = s.legend; L.bones += b; L.total += b; L.runs++; L.bestG = Math.max(L.bestG, s.bestG);
    s.tier = 0; s.stage = 1; s.maxStage = 0; s.bestG = 0; s.bucks = 0; s.auto = true; s._frenzy = 0;
    s.inv = [];
    for (const p of s.pets) { p.level = 1; p.equip = { weapon: null, armor: null, charm: null }; }
    s.defense = PT.newState().defense;
    return b;
  };

  // ── The one thing most worth doing next, for the goal strip. p is progress 0..1.
  PT.nextGoal = function (s) {
    if (s.daily && s.daily.quests.some((q) => q.done && !q.claimed)) return { text: 'Quest reward ready to claim', p: 1, tab: 'quests', ready: true };
    const pend = PT.codexPending(s);
    if (pend.length) return { text: 'Codex rank ready: ' + PT.ENEMIES[pend[0]].name, p: 1, tab: 'book', ready: true };
    if (PT.canMove(s)) { const price = F.housePrice(s.tier), ok = s.bucks >= price, nx = PT.realmOf(s.tier + 1).house; return { text: ok ? 'Move to the ' + nx + '!' : 'Save up for the ' + nx, p: Math.min(1, s.bucks / price), tab: 'home', ready: ok, cur: s.bucks, max: price }; }
    if (s.team.length < PT.teamSlots(s)) {
      if (s.pets.some((p) => !s.team.includes(p.id))) return { text: 'A team slot is free: send out a resting hero', p: 1, tab: 'pets', ready: true };
      if (PT.adoptable(s).length) { const price = PT.adoptPrice(s), ok = s.bucks >= price; return { text: ok ? 'Adopt a new hero!' : 'Save up to adopt a new hero', p: Math.min(1, s.bucks / price), tab: 'adopt', ready: ok, cur: s.bucks, max: price }; }
    }
    const c = [];
    for (const id of s.team) { const p = s.pets.find((q) => q.id === id); if (!p || (p.evo || 0) >= PT.EVO_LEVELS.length) continue; const L = PT.EVO_LEVELS[p.evo || 0]; c.push({ text: p.name + ' evolves into a ' + PT.EVO_NAMES[(p.evo || 0) + 1] + ' at Lv ' + L, p: Math.min(0.999, p.level / L), tab: 'pets', cur: p.level, max: L }); }
    const n = PT.teamSlots(s);
    if (n < F.slotG.length) { const g = F.slotG[n], st = g - s.tier * 100; c.push({ text: 'Hero slot ' + (n + 1) + ' opens at ' + (st > 100 ? 'your next house' : 'stage ' + st), p: Math.min(0.999, s.bestG / Math.max(1, g - 1)), tab: 'adopt' }); }
    if (s.maxStage < 100) { const nb = Math.min(100, (Math.floor(s.maxStage / 10) + 1) * 10); c.push({ text: (nb === 100 ? 'Realm Lord' : 'Boss') + ' at stage ' + nb, p: (s.maxStage - (nb - 10)) / 10, cur: s.maxStage - (nb - 10), max: 10 }); }
    if (!PT.canPrestige(s) && (s.bestG >= 100 || s.legend.runs)) c.push({ text: 'Legend reset unlocks at House 2, stage 50', p: s.bestG / PT.LEGEND_MIN_G, tab: 'home' });
    c.sort((a, b) => b.p - a.p);
    return c[0] || { text: 'Defend the home!', p: 0 };
  };

  PT.petStats = function (s, pet) {
    const sp = PT.SPECIES[pet.species], c = PT.CLASSES[sp.cls];
    const grow = F.petGrowth(pet.level) * F.houseMul(s.tier) * F.bondMul(pet.bond) * (1 + PT.EVO_BONUS * (pet.evo || 0));
    let atk = c.atk * grow, hp = c.hp * grow, crit = c.crit, aspd = c.aspd, atkPct = 0, hpPct = 0;
    for (const slot of ['weapon', 'armor', 'charm']) {
      const it = PT.findItem(s, pet.equip[slot]);
      if (!it) continue;
      atk += it.atk || 0; hp += it.hp || 0; crit += it.crit || 0; aspd *= 1 + (it.aspd || 0);
      atkPct += it.atkPct || 0; hpPct += it.hpPct || 0;
    }
    atk *= (1 + atkPct) * (1 + 0.025 * PT.imp(s, 'lantern')) * (1 + PT.LEGEND.might.per * PT.lg(s, 'might')); hp *= (1 + hpPct) * (1 + PT.LEGEND.vital.per * PT.lg(s, 'vital'));
    return { atk, hp, crit: Math.min(0.75, crit), aspd, range: c.range, cls: sp.cls };
  };
  PT.teamPower = function (s) {
    let p = 0;
    for (const id of s.team) {
      const pet = s.pets.find((x) => x.id === id); if (!pet) continue;
      const st = PT.petStats(s, pet);
      p += st.atk * st.aspd * (1 + st.crit) * 10 + st.hp;
    }
    return p;
  };
  PT.teamSlots = (s) => F.slotG.filter((g) => Math.max(s.bestG, (s.legend && s.legend.bestG) || 0, PT.gOf(s) - 1) + 1 >= g).length; // slots stay open after a Legend reset

  // Home improvements: permanent renovations that change how the house looks and give small bonuses.
  PT.imp = (s, id) => (s.improve && s.improve[id]) || 0;
  PT.improveCost = (id, lvl) => Math.ceil(PT.IMPROVEMENTS[id].c0 * Math.pow(2.2, lvl));
  PT.buyImprovement = function (s, id) {
    const lvl = PT.imp(s, id), d = PT.IMPROVEMENTS[id];
    if (lvl >= d.max) return false;
    const c = PT.improveCost(id, lvl);
    if (s.bucks < c) return false;
    s.bucks -= c; s.improve[id] = lvl + 1;
    return true;
  };
  PT.levelCost = (s, L) => Math.ceil(F.levelCost(L) * (1 - 0.015 * PT.imp(s, 'kitchen')) * (1 - PT.LEGEND.study.per * PT.lg(s, 'study')));
  PT.feedCost = (s, pet, n) => { let c = 0; for (let i = 0; i < (n || 1); i++) c += PT.levelCost(s, pet.level + i); return c; };
  PT.feed = function (s, pet, n) {
    n = n || 1;
    let done = 0;
    for (let i = 0; i < n; i++) {
      const c = PT.levelCost(s, pet.level);
      if (s.bucks < c) break;
      s.bucks -= c; pet.level++; pet.feeds++; done++;
      if (pet.feeds % 10 === 0 && pet.bond < 50) pet.bond++;
    }
    s.stats.feeds += done;
    { const ev = PT.syncEvo(pet); if (ev) pet._evolved = ev; } // the interface announces it, then clears the flag
    PT.questProgress(s, 'feed', done);
    return done;
  };
  PT.feedMaxCount = function (s, pet) {
    let n = 0, c = 0;
    while (n < 1000) { const k = PT.levelCost(s, pet.level + n); if (c + k > s.bucks) break; c += k; n++; }
    return n;
  };

  // Adoption: species unlocked by house tier; price grows with how many pets you have.
  PT.adoptPrice = function (s) {
    const n = s.pets.length;
    return Math.ceil(60 * F.killBucks(n < 5 ? F.slotG[n] : n * 60) * (1 + n * 0.5));
  };
  PT.adoptable = function (s) {
    const owned = new Set(s.pets.map((p) => p.species));
    return PT.SPECIES_ORDER.filter((k) => !owned.has(k) && (PT.SPECIES[k].starter || s.tier >= PT.SPECIES[k].unlockTier));
  };
  PT.adopt = function (s, species, variant) {
    const price = PT.adoptPrice(s);
    if (s.bucks < price) return null;
    s.bucks -= price;
    const pet = PT.makePet(species, variant);
    // New recruits start at level 1, like the first pet did.
    s.pets.push(pet);
    if (s.team.length < PT.teamSlots(s)) s.team.push(pet.id);
    return pet;
  };
  PT.rollVariant = function (species) {
    const vs = PT.SPECIES[species].variants;
    if (rnd() < 0.05) return vs.length - 1; // 5% Starlit
    return Math.floor(rnd() * (vs.length - 1));
  };

  // ───────────────────────── Items ─────────────────────────
  PT.rollRarity = function (luck) { // luck: 0 normal, 1 elite, 2 boss, 3 lord
    const w = [[60, 28, 9, 2.5, 0.45, 0.05], [20, 40, 27, 10, 2.6, 0.4], [0, 10, 50, 30, 8.5, 1.5], [0, 0, 20, 45, 28, 7]][luck || 0];
    let r = rnd() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < w.length; i++) { if ((r -= w[i]) < 0) return i; }
    return 0;
  };
  PT.makeItem = function (slot, rarity, ilvl) {
    const R = PT.RARITIES[rarity], p = F.itemPow(ilvl) * R.mul;
    const it = { id: PT.uid(), slot, rarity, ilvl,
      name: pick(PT.ITEM_PREFIX[rarity]) + ' ' + pick(PT.ITEM_WORDS[slot].nouns) };
    if (slot === 'weapon') { it.atk = 2.2 * p; if (rarity >= 3) it.crit = 0.02 * (rarity - 2); }
    else if (slot === 'armor') { it.hp = 14 * p; if (rarity >= 3) it.hpPct = 0.04 * (rarity - 2); }
    else { it.atkPct = 0.04 + 0.03 * rarity; it.aspd = 0.03 * (rarity + 1); it.crit = 0.01 * (rarity + 1); }
    return it;
  };
  PT.dropItem = function (s, g, luck) {
    const slot = pick(['weapon', 'weapon', 'armor', 'armor', 'charm']);
    const it = PT.makeItem(slot, PT.rollRarity(luck), Math.max(1, g + Math.floor(rnd() * 3) - 1));
    s.inv.push(it);
    PT.trimInventory(s);
    return it;
  };
  PT.itemScore = function (it) {
    if (!it) return 0;
    const p = F.itemPow(it.ilvl) * PT.RARITIES[it.rarity].mul;
    return p * (it.slot === 'charm' ? 1.2 : 1) + (it.crit || 0) * 10 + (it.hpPct || 0) * 10;
  };
  PT.salvageValue = (it) => Math.ceil(3 * F.killBucks(it.ilvl) * PT.RARITIES[it.rarity].mul);
  PT.isEquipped = (s, id) => s.pets.some((p) => p.equip.weapon === id || p.equip.armor === id || p.equip.charm === id);
  PT.trimInventory = function (s) { // keep 60 unequipped items: auto-salvage the weakest
    const free = s.inv.filter((i) => !PT.isEquipped(s, i.id) && !i.lock);
    if (free.length <= 60) return 0;
    free.sort((a, b) => PT.itemScore(a) - PT.itemScore(b));
    let gained = 0;
    for (const it of free.slice(0, free.length - 60)) { gained += PT.salvageValue(it); s.inv.splice(s.inv.indexOf(it), 1); }
    s.bucks += gained; s.lifetimeBucks += gained;
    return gained;
  };
  PT.salvage = function (s, id) {
    const it = PT.findItem(s, id);
    if (!it || PT.isEquipped(s, id)) return 0;
    const v = PT.salvageValue(it);
    s.inv.splice(s.inv.indexOf(it), 1); s.bucks += v; s.lifetimeBucks += v;
    return v;
  };
  PT.equip = function (s, pet, id) {
    const it = PT.findItem(s, id); if (!it) return;
    for (const p of s.pets) if (p.equip[it.slot] === id) p.equip[it.slot] = null;
    pet.equip[it.slot] = id;
  };
  PT.autoEquip = function (s) { // best items go to the team, strongest pet first
    const team = s.team.map((id) => s.pets.find((p) => p.id === id)).filter(Boolean);
    for (const p of team) p.equip = { weapon: null, armor: null, charm: null };
    for (const slot of ['weapon', 'armor', 'charm']) {
      const items = s.inv.filter((i) => i.slot === slot).sort((a, b) => PT.itemScore(b) - PT.itemScore(a));
      const order = team.slice().sort((a, b) => {
        const ca = PT.CLASSES[PT.SPECIES[a.species].cls], cb = PT.CLASSES[PT.SPECIES[b.species].cls];
        if (slot === 'armor') return cb.hp - ca.hp;
        return cb.atk * cb.aspd - ca.atk * ca.aspd;
      });
      order.forEach((p, i) => { if (items[i]) p.equip[slot] = items[i].id; });
      // resting pets keep what they wear unless the team took it
      const taken = new Set(order.map((p) => p.equip[slot]));
      for (const p of s.pets) if (!team.includes(p) && taken.has(p.equip[slot])) p.equip[slot] = null;
    }
  };
  PT.chestPrice = (s) => Math.ceil(40 * F.killBucks(Math.max(1, s.bestG)));
  PT.buyChest = function (s) {
    const c = PT.chestPrice(s);
    if (s.bucks < c) return null;
    s.bucks -= c;
    return PT.dropItem(s, Math.max(1, s.bestG), 1);
  };

  // ───────────────────────── Defenses & houses ─────────────────────────
  PT.defenseMaxed = (s, id) => s.defense[id] >= (PT.DEF_STATS[id].max || Infinity);
  PT.defenseUnlocked = (s, id) => s.tier >= PT.DEFENSES[id].tier;
  PT.upgradeDefense = function (s, id) {
    if (!PT.defenseUnlocked(s, id) || PT.defenseMaxed(s, id)) return false;
    const c = PT.defenseCost(id, s.defense[id]);
    if (s.bucks < c) return false;
    s.bucks -= c; s.defense[id]++;
    PT.questProgress(s, 'defense', 1);
    return true;
  };
  PT.canMove = (s) => s.maxStage >= 100;
  PT.moveHouse = function (s) {
    const price = F.housePrice(s.tier);
    if (!PT.canMove(s) || s.bucks < price) return false;
    s.bucks -= price; s.tier++; s.stage = 1; s.maxStage = 0; s.auto = true;
    for (const id of PT.DEFENSE_ORDER) if (PT.defenseUnlocked(s, id) && !s.defense[id]) s.defense[id] = 1;
    return true;
  };

  // ───────────────────────── Rewards ─────────────────────────
  // ── Codex: defeat enough of one kind of Gloomling to earn a rank. Each rank pays Petbucks once, and every rank
  //    claimed adds a little to all Petbucks earned from then on.
  PT.CODEX_STEPS = [10, 50, 250, 1000, 5000, 25000];
  PT.CODEX_RANKS = ['Spotted', 'Studied', 'Tracker', 'Hunter', 'Expert', 'Nemesis'];
  PT.CODEX_PAY = [150, 300, 600, 1200, 2500, 5000];   // × the Petbucks of one kill at your best stage
  PT.CODEX_BONUS = 0.005;                             // +0.5% Petbucks per rank claimed
  PT.codexRank = (s, kind) => Math.max(0, Math.min(PT.CODEX_STEPS.length, Math.floor(Number(s.codex[kind]) || 0)));
  PT.codexReady = (s, kind) => { const r = PT.codexRank(s, kind); return r < PT.CODEX_STEPS.length && (s.bestiary[kind] || 0) >= PT.CODEX_STEPS[r]; };
  PT.codexReward = (s, rank) => Math.ceil(PT.CODEX_PAY[rank] * F.killBucks(Math.max(1, s.bestG)));
  PT.codexRanks = (s) => { let n = 0; for (const k of PT.ENEMY_ORDER) n += PT.codexRank(s, k); return n; };
  PT.codexPending = (s) => PT.ENEMY_ORDER.filter((k) => PT.codexReady(s, k));
  PT.claimCodex = function (s, kind) { // claims one rank; returns the Petbucks paid, or 0
    if (!PT.ENEMIES[kind] || !PT.codexReady(s, kind)) return 0;
    const r = PT.codexRank(s, kind);
    s.codex[kind] = r + 1;
    return PT.gain(s, PT.codexReward(s, r));
  };
  PT.bucksMul = (s) => F.houseBucksMul(s.tier) * (1 + PT.LEGEND.fortune.per * PT.lg(s, 'fortune')) * (1 + 0.03 * PT.imp(s, 'garden')) * (1 + PT.CODEX_BONUS * PT.codexRanks(s)) * (s._frenzy && s._frenzy > Date.now() ? 2 : 1);
  PT.gain = function (s, amount) {
    amount = Math.ceil(amount);
    s.bucks += amount; s.lifetimeBucks += amount;
    return amount;
  };

  // ───────────────────────── Daily quests & streak ─────────────────────────
  const QUESTS = [
    { id: 'kill',    text: (n) => `Defeat ${n} Gloomlings`, base: 250 },
    { id: 'clear',   text: (n) => `Clear ${n} stages`,      base: 40 },
    { id: 'elite',   text: (n) => `Beat ${n} Alpha${n > 1 ? 's' : ''}`, base: 3 },
    { id: 'boss',    text: (n) => `Defeat ${n} boss${n > 1 ? 'es' : ''}`, base: 2 },
    { id: 'feed',    text: (n) => `Feed your pets ${n} times`, base: 25 },
    { id: 'moth',    text: (n) => `Catch ${n} Golden Moth${n > 1 ? 's' : ''}`, base: 2 },
    { id: 'tap',     text: (n) => `Paw-tap enemies ${n} times`, base: 150 },
    { id: 'defense', text: (n) => `Upgrade home defenses ${n} times`, base: 10 },
  ];
  PT.QUESTS = QUESTS;
  const dayOf = (ms) => { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  PT.today = () => dayOf(Date.now()); // the player's own calendar day
  PT.ensureDaily = function (s) {
    const day = PT.today();
    if (s.daily && s.daily.day === day) return false;
    if (s.daily && Array.isArray(s.daily.quests)) for (let i = 0; i < s.daily.quests.length; i++) PT.claimQuest(s, i); // finished but unclaimed: pay out
    const pool = QUESTS.slice(); const list = [];
    for (let i = 0; i < 3; i++) { const q = pool.splice(Math.floor(rnd() * pool.length), 1)[0]; list.push({ id: q.id, need: q.base, have: 0, done: false, claimed: false }); }
    s.daily = { day, quests: list };
    return true;
  };
  PT.questProgress = function (s, id, n) {
    if (!s.daily) return;
    for (const q of s.daily.quests) if (q.id === id && !q.done) { q.have += n; if (q.have >= q.need) { q.have = q.need; q.done = true; } }
  };
  PT.questReward = (s) => Math.ceil(120 * F.killBucks(Math.max(1, s.bestG)));
  PT.claimQuest = function (s, i) {
    const q = s.daily && s.daily.quests[i];
    if (!q || !q.done || q.claimed) return 0;
    q.claimed = true;
    return PT.gain(s, PT.questReward(s));
  };
  PT.checkStreak = function (s) { // returns reward if this is a new day
    const day = PT.today();
    if (s.streak.day === day) return 0;
    const yd = new Date(); yd.setDate(yd.getDate() - 1); const y = dayOf(yd.getTime());
    s.streak.count = s.streak.day === y ? s.streak.count + 1 : 1;
    s.streak.day = day;
    return PT.gain(s, 60 * Math.min(7, s.streak.count) * F.killBucks(Math.max(1, s.bestG)));
  };

  // ───────────────────────── Battle ─────────────────────────
  // Field: 1000 × 500 logical units. Home on the left, enemies march in from the right.
  const HOME_X = 120, GROUND = 430;
  PT.FIELD = { W: 1000, H: 500, HOME_X, GROUND };

  PT.MELEE_SLOTS = [[-1, 0], [1, 0], [-1, -36], [-1, 36], [1, -36], [1, 36]];

  class Battle {
    constructor(s, opts) {
      this.s = s; this.opts = opts || {};
      this.stage = s.stage; this.tier = s.tier; this.g = PT.gOf(s);
      this.kind = PT.stageKind(this.stage);
      this.elite = this.kind === 'normal' && this.stage > 3 && (this.opts.forceElite != null ? this.opts.forceElite : rnd() < 0.14);
      this.t = 0; this.over = false; this.result = null;
      this.enemies = []; this.shots = []; this.fx = [];
      this.buffs = { fort: 0, snort: 0, overclk: 0 };
      this.earned = 0; this.kills = 0; this.drops = [];
      this.ev = this.opts.events || {};
      this.setupPets(); this.setupHome(); this.setupWaves();
    }
    emit(name, a, b) { const f = this.ev[name]; if (f) f(a, b); }

    setupPets() {
      const s = this.s;
      const team = s.team.map((id) => s.pets.find((p) => p.id === id)).filter(Boolean);
      const fronts = team.filter((p) => PT.CLASSES[PT.SPECIES[p.species].cls].front);
      const backs = team.filter((p) => !PT.CLASSES[PT.SPECIES[p.species].cls].front);
      this.hasTinker = team.some((p) => PT.SPECIES[p.species].cls === 'tinker');
      this.pets = [];
      const place = (list, x0, dx) => list.forEach((p, i) => {
        const st = PT.petStats(s, p);
        const lane = list.length === 1 ? 0.5 : i / (list.length - 1);
        const x = x0 - i * dx, y = GROUND - 60 + lane * 80, c = PT.CLASSES[st.cls];
        this.pets.push({ pet: p, cls: st.cls, x, y, hx: x, hy: y, walk: false, spd: c.front ? (c.taunt ? 130 : st.cls === 'rogue' || st.cls === 'duelist' ? 240 : 180) : 150, hp: st.hp, max: st.hp, st,
          cd: 0.3 + rnd() * 0.6, sk: PT.CLASSES[st.cls].skill.cd * (0.4 + rnd() * 0.3), dead: 0, anim: 0, dance: 0, face: 1 });
      });
      place(fronts, 330, fronts.length > 3 ? 34 : 44); place(backs, backs.length > 2 ? 250 : 230, 40);
      this.pets.sort((a, b) => a.y - b.y);
    }
    setupHome() {
      const d = this.s.defense;
      this.homeMax = PT.defensePow('barrier', d.barrier);
      this.home = this.homeMax;
      this.cannonCd = 1; this.vacCd = 3; this.dispCd = 2; this.slowZone = 520;
    }
    setupWaves() {
      const { kinds, fresh } = PT.chapterRoster(this.tier, this.stage);
      this.fresh = fresh;
      const g = this.g, n = 6 + Math.floor(((this.stage - 1) % 10) / 3);
      const waves = [];
      const mk = (kind, mod) => Object.assign({ kind }, mod || {});
      if (this.kind === 'normal') {
        const list = [];
        for (let i = 0; i < n; i++) list.push(mk(i < 2 ? fresh : pick(kinds)));
        if (this.elite) list.push(mk(pick(kinds), { alpha: true }));
        waves.push(list.slice(0, 3), list.slice(3, 6), list.slice(6));
      } else {
        const boss = this.kind === 'lord' ? { name: PT.REALM_LORDS[Math.min(this.tier, PT.REALM_LORDS.length - 1)], base: kinds[kinds.length - 1], quote: 'You will not keep that Hearthstone!' } : PT.bossFor(this.tier, this.stage);
        this.bossInfo = boss;
        waves.push([mk(pick(kinds)), mk(pick(kinds))], [mk(boss.base, { boss: this.kind })], [mk(pick(kinds)), mk(pick(kinds))]);
      }
      this.waves = waves.filter((w) => w.length);
      this.waveTimer = 0.6; this.waveIdx = 0; this.total = this.waves.reduce((a, w) => a + w.length, 0);
      this.g = g;
    }
    spawnWave() {
      const w = this.waves[this.waveIdx++]; if (!w) return;
      w.forEach((e, i) => this.spawn(e, i));
      if (this.waveIdx < this.waves.length) this.waveTimer = this.kind === 'normal' ? 5 : 9;
    }
    spawn(e, i) {
      const T = PT.ENEMIES[e.kind], g = this.g;
      let hp = F.enemyHp(g) * T.hp, atk = F.enemyAtk(g) * T.atk, size = 1, spd = 55 * T.spd;
      if (e.alpha) { hp *= 6; atk *= 2; size = 1.45; spd *= 0.85; }
      if (e.boss === 'boss') { hp *= 22 * Math.min(1, 0.45 + g / 40); atk *= 3; size = 2; spd *= 0.6; }
      if (e.boss === 'lord') { hp *= 55; atk *= 4; size = 2.4; spd *= 0.5; }
      const fly = !!T.fly;
      const gy = GROUND - 55 + rnd() * 80;
      const en = { id: PT.uid(), kind: e.kind, x: 1040 + i * 60 + rnd() * 30, gy, y: gy - (fly ? 55 : 0), yo: rnd() * 36 - 18, face: 1, raider: !!T.raider && !e.boss && !e.alpha,
        hp, max: hp, atk, spd, range: T.range, cd: 0.5 + rnd(), size, alpha: !!e.alpha, boss: e.boss || null,
        slow: 0, stun: 0, flash: 0, anim: rnd() * 10, fly, name: e.boss ? this.bossInfo.name : (e.alpha ? 'Alpha ' + T.name : T.name) };
      this.enemies.push(en);
      if (e.boss) this.emit('boss', en, this.bossInfo);
      if (e.alpha) this.emit('alpha', en);
    }

    alivePets() { return this.pets.filter((p) => !p.dead); }
    nearestEnemy(p, maxX) {
      let best = null, bd = 1e9;
      for (const e of this.enemies) {
        if (e.hp <= 0 || e.x > maxX) continue;
        const d = Math.hypot(e.x - p.x, (e.gy - p.y) * 1.5);
        if (d < bd) { bd = d; best = e; }
      }
      return best;
    }
    nearestPet(e, alive) {
      let best = null, bd = 1e9;
      for (const p of alive) {
        if (p.dead) continue;
        let d = Math.hypot(e.x - p.x, (e.gy - p.y) * 1.5);
        if (PT.CLASSES[p.cls].taunt && d < 520) d *= 0.25; // Guardians draw attention
        if (d < bd) { bd = d; best = p; }
      }
      return best;
    }
    // Step o toward (x, y); yKey is the name of its ground-y field. Returns true on arrival.
    moveTo(o, yKey, x, y, step) {
      const dx = x - o.x, dy = y - o[yKey], d = Math.hypot(dx, dy);
      if (d <= step || d < 0.5) { o.x = x; o[yKey] = y; return true; }
      o.x += dx / d * step; o[yKey] += dy / d * step;
      return false;
    }
    dmgPet(p, dmg, attacker) {
      if (this.buffs.fort > 0) dmg *= 0.4;
      p.hp -= dmg; p.flash = 0.15;
      this.emit('hitPet', p, dmg);
      if (attacker && PT.CLASSES[p.cls].thorns && !attacker.range) this.dmgEnemy(attacker, dmg * PT.CLASSES[p.cls].thorns, false, null);
      if (p.hp <= 0) { p.hp = 0; p.dead = 10 - 0.3 * PT.imp(this.s, 'beds'); this.emit('petDown', p); }
    }
    dmgEnemy(e, dmg, crit, src, quiet) {
      if (e.hp <= 0) return;
      e.hp -= dmg;
      if (!quiet) { e.flash = 0.12; this.emit('hit', e, { dmg, crit, src }); }
      if (e.hp <= 0) this.kill(e, src);
    }
    kill(e, src) {
      this.kills++;
      const s = this.s, g = this.g;
      let b = F.killBucks(g) * (e.alpha ? 12 : e.boss === 'boss' ? 30 : e.boss === 'lord' ? 120 : 1) * PT.bucksMul(s);
      b = PT.gain(s, b); this.earned += b;
      s.stats.kills++; s.bestiary[e.kind] = (s.bestiary[e.kind] || 0) + 1;
      PT.questProgress(s, 'kill', 1);
      if (src && src.cls === 'duelist' && src.dance > 0) src.dance += 1.5;
      if (e.alpha) { s.stats.elites++; PT.questProgress(s, 'elite', 1); this.drops.push(PT.dropItem(s, g, 1)); }
      if (e.boss) { s.stats.bosses++; PT.questProgress(s, 'boss', 1); this.drops.push(PT.dropItem(s, g, e.boss === 'lord' ? 3 : 2)); if (e.boss === 'lord') s.stats.lords++; }
      this.emit('kill', e, b);
    }

    // Melee pets run to the nearest enemy; ranged pets hold their post, step forward to get in range and back away when crowded.
    petAttack(p, dt) {
      const st = p.st, c = PT.CLASSES[p.cls], melee = st.range <= 150;
      const aspd = st.aspd * (1 + PT.defensePow('bell', this.s.defense.bell)) * (p.dance > 0 ? 2 : 1);
      if (p.cd > 0) p.cd -= dt * aspd;
      p.sk -= dt;
      const step = p.spd * (p.dance > 0 ? 1.3 : 1) * dt;
      const tgt = this.nearestEnemy(p, melee ? 940 : 985);
      let inReach = false;
      p.walk = false;
      p.tgt = melee ? tgt : null;
      if (!tgt) { if (!this.moveTo(p, 'y', p.hx, p.hy, step)) { p.walk = true; p.face = p.hx >= p.x ? 1 : -1; } else p.face = 1; }
      else if (melee) {
        // Pets on the same enemy each take their own spot around it: front, behind, then above and below.
        let rank = 0;
        for (const q of this.pets) { if (q === p) break; if (!q.dead && q.tgt === tgt) rank++; }
        const reach = 34 + 24 * tgt.size, slot = PT.MELEE_SLOTS[rank % PT.MELEE_SLOTS.length];
        let sy = tgt.gy + slot[1];
        if (sy < GROUND - 75 || sy > GROUND + 35) sy = tgt.gy - slot[1] * 2;
        sy = Math.max(GROUND - 75, Math.min(GROUND + 35, sy));
        const sx = Math.max(150, Math.min(985, tgt.x + slot[0] * (reach + (slot[1] ? 14 : 0))));
        const off = Math.hypot(sx - p.x, sy - p.y);
        inReach = off <= 10 || (Math.abs(tgt.x - p.x) <= reach + 30 && Math.abs(tgt.gy - p.y) <= 44);
        if (off > 3) { this.moveTo(p, 'y', sx, sy, step); p.walk = off > 8; }
        p.face = tgt.x >= p.x ? 1 : -1;
      } else {
        const d = tgt.x - p.x, near = Math.hypot(d, tgt.gy - p.y);
        p.face = d >= 0 ? 1 : -1;
        if (near < 140 && p.x > 165) { p.x -= step * 0.8; p.walk = true; }
        else if (Math.abs(d) > st.range) { p.x += Math.sign(d) * step; p.walk = true; }
        else if (near > 320 && Math.abs(p.x - p.hx) > 6) { this.moveTo(p, 'y', p.hx, p.hy, step * 0.6); p.walk = true; }
        inReach = Math.abs(d) <= st.range;
      }
      if (!tgt) return;
      const meleeSkill = c.skill.id === 'bash' || c.skill.id === 'flurry' || c.skill.id === 'roll';
      if (p.sk <= 0 && (inReach || !meleeSkill)) { this.skill(p); p.sk = c.skill.cd; }
      if (!inReach || p.cd > 0 || tgt.hp <= 0) return;
      p.cd = 1; p.anim = 0.25;
      const hit = this.roll(p);
      if (!melee) this.shots.push({ x: p.x + 20 * p.face, y: p.y - 30, t: tgt, dmg: hit.dmg, crit: hit.crit, kind: p.cls, src: p, spd: 900, splash: c.splash || 0 });
      else this.dmgEnemy(tgt, hit.dmg, hit.crit, p);
    }
    roll(p, mul) {
      const crit = rnd() < p.st.crit;
      const dmg = p.st.atk * (mul || 1) * (crit ? 2 : 1) * (this.buffs.snort > 0 ? 1.6 : 1) * (0.9 + rnd() * 0.2);
      return { dmg, crit };
    }
    pickTarget(p) { return this.nearestEnemy(p, 985); }
    skill(p) {
      const live = this.enemies.filter((e) => e.hp > 0 && e.x < 990);
      const c = PT.CLASSES[p.cls];
      this.emit('skill', p, c.skill);
      switch (c.skill.id) {
        case 'bash': { const t = this.pickTarget(p) || live[0]; if (t) { this.dmgEnemy(t, this.roll(p, 4).dmg, true, p); t.stun = 1.5; } break; }
        case 'flurry': { for (let i = 0; i < 5; i++) { const t = this.pickTarget(p) || live[0]; if (t) { const h = this.roll(p, 1.2); this.dmgEnemy(t, h.dmg, h.crit, p); } } break; }
        case 'volley': live.slice().sort((a, b) => a.x - b.x).slice(0, 5).forEach((t) => this.shots.push({ x: p.x + 20, y: p.y - 30, t, dmg: this.roll(p, 2.2).dmg, crit: false, kind: 'ranger', src: p, spd: 1000 })); break;
        case 'overclk': this.buffs.overclk = 4; break;
        case 'storm': live.forEach((t) => { const h = this.roll(p, 2.5); this.dmgEnemy(t, h.dmg, h.crit, p); }); this.emit('flashFx', 'storm'); break;
        case 'fort': this.buffs.fort = 4; break;
        case 'zoomies': {
          for (const q of this.pets) { if (!q.dead) q.hp = Math.min(q.max, q.hp + q.max * 0.35); }
          const down = this.pets.find((q) => q.dead); if (down) { down.dead = 0; down.hp = down.max * 0.5; }
          break; }
        case 'roll': live.forEach((t) => this.dmgEnemy(t, this.roll(p, 3).dmg, false, p)); break;
        case 'bubble': live.forEach((t) => { this.dmgEnemy(t, this.roll(p, 1.8).dmg, false, p); t.slow = Math.max(t.slow, 3); t.bubble = 3; }); break;
        case 'dance': p.dance = 5; break;
        case 'snort': this.buffs.snort = 5; break;
        case 'hoot': {
          const weak = live.find((e) => e.hp / e.max < 0.25 && !e.boss);
          if (weak) this.dmgEnemy(weak, weak.hp + 1, true, p);
          else { const t = live.sort((a, b) => b.hp - a.hp)[0]; if (t) this.dmgEnemy(t, this.roll(p, 6).dmg, true, p); }
          break; }
      }
    }

    defenses(dt) {
      const d = this.s.defense, rate = this.buffs.overclk > 0 ? 3 : 1, mul = this.hasTinker ? 1.15 : 1;
      const live = this.enemies.filter((e) => e.hp > 0 && e.x < 990);
      // Cannon
      this.cannonCd -= dt * rate;
      if (this.cannonCd <= 0 && live.length) {
        this.cannonCd = 1.6;
        const t = live.reduce((a, b) => (b.x < a.x ? b : a));
        this.shots.push({ x: HOME_X - 10, y: GROUND - 150, t, dmg: PT.defensePow('cannon', d.cannon) * mul, kind: 'ball', src: null, spd: 700, arc: true, sx: HOME_X - 10, sy: GROUND - 150 });
      }
      // Sprinkler
      if (d.sprinkler) {
        const dps = PT.defensePow('sprinkler', d.sprinkler) * mul;
        for (const e of live) if (e.x < this.slowZone) { e.slow = Math.max(e.slow, 0.2); this.dmgEnemy(e, dps * dt * rate, false, null, true); }
      }
      // Robo-vac
      if (d.vacuum) {
        this.vacCd -= dt * rate;
        if (this.vacCd <= 0 && live.length) {
          this.vacCd = 6; this.emit('flashFx', 'vacuum');
          const dmg = PT.defensePow('vacuum', d.vacuum) * mul;
          for (const e of live) if (e.x < 700) { this.dmgEnemy(e, dmg, false, null); if (!e.boss) e.x = Math.min(990, e.x + 35); }
        }
      }
      // Laser
      this.laserTarget = null;
      if (d.laser && live.length) {
        const t = live.reduce((a, b) => (b.hp > a.hp ? b : a));
        this.laserTarget = t;
        this.dmgEnemy(t, PT.defensePow('laser', d.laser) * mul * dt * rate, false, null, true);
      }
      // Treat dispenser
      if (d.dispenser) {
        this.dispCd -= dt;
        if (this.dispCd <= 0) {
          this.dispCd = 2; const pct = PT.defensePow('dispenser', d.dispenser);
          for (const p of this.pets) if (!p.dead && p.hp < p.max) { p.hp = Math.min(p.max, p.hp + p.max * pct); this.emit('heal', p); }
        }
      }
    }

    // Player tap: deals damage based on the team's strongest attacker.
    tap(e) {
      if (!e || e.hp <= 0 || this.over) return 0;
      const best = this.pets.reduce((m, p) => Math.max(m, p.st.atk), 1);
      const dmg = best * 0.6;
      this.dmgEnemy(e, dmg, false, { cls: 'tap' });
      this.s.stats.taps++; PT.questProgress(this.s, 'tap', 1);
      return dmg;
    }

    update(dt) {
      if (this.over) return;
      this.t += dt;
      for (const k in this.buffs) if (this.buffs[k] > 0) this.buffs[k] -= dt;
      // Waves
      this.waveTimer -= dt;
      const liveCount = this.enemies.filter((e) => e.hp > 0).length;
      if (this.waveIdx < this.waves.length && (this.waveTimer <= 0 || liveCount === 0)) this.spawnWave();

      // Pets
      for (const p of this.pets) {
        if (p.flash > 0) p.flash -= dt;
        if (p.anim > 0) p.anim -= dt;
        if (p.dance > 0) p.dance -= dt;
        if (p.dead) { p.walk = false; p.dead -= dt; if (p.dead <= 0) { p.dead = 0; p.hp = p.max * 0.5; this.emit('revive', p); } continue; }
        this.petAttack(p, dt);
      }

      // Pets keep a little space between each other instead of standing on the same spot.
      for (let i = 0; i < this.pets.length; i++) for (let j = i + 1; j < this.pets.length; j++) {
        const a = this.pets[i], b = this.pets[j];
        if (a.dead || b.dead) continue;
        let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d >= 36) continue;
        if (d < 0.01) { dx = 0; dy = 1; d = 1; }
        const push = Math.min((36 - d) / 2, 260 * dt), ux = dx / d, uy = dy / d;
        a.x = Math.max(150, a.x - ux * push); b.x = Math.max(150, b.x + ux * push);
        a.y = Math.max(GROUND - 75, Math.min(GROUND + 35, a.y - uy * push)); b.y = Math.max(GROUND - 75, Math.min(GROUND + 35, b.y + uy * push));
      }

      // Enemies: each one goes for the nearest pet. Raiders ignore the pets and run for the home.
      const alive = this.alivePets();
      const enraged = this.kind !== 'normal' && this.t > 45;
      const fence = 1 - 0.02 * PT.imp(this.s, 'fence');
      for (const e of this.enemies) {
        if (e.hp <= 0) continue;
        e.anim += dt; if (e.flash > 0) e.flash -= dt; if (e.bubble > 0) e.bubble -= dt;
        if (e.stun > 0) { e.stun -= dt; e.walking = false; continue; }
        if (e.slow > 0) e.slow -= dt;
        const step = e.spd * (e.slow > 0 ? (e.bubble > 0 ? 0.4 : 0.7) : 1) * dt;
        let tgt = e.raider || !alive.length ? null : this.nearestPet(e, alive);
        if (tgt && tgt.dead) tgt = null;
        let ready;
        if (!tgt) ready = this.moveTo(e, 'gy', HOME_X + 25, e.gy, step);
        else if (e.range) {
          ready = Math.hypot(e.x - tgt.x, e.gy - tgt.y) <= e.range && e.x < 985;
          if (!ready) this.moveTo(e, 'gy', tgt.x, tgt.y + e.yo, step);
        } else {
          const reach = 34 + 24 * e.size, side = e.x >= tgt.x ? 1 : -1;
          ready = Math.abs(e.x - tgt.x) <= reach + 12 && Math.abs(e.gy - tgt.y) <= 30;
          if (!ready) this.moveTo(e, 'gy', tgt.x + side * reach, tgt.y + e.yo, step);
        }
        e.face = tgt ? (tgt.x <= e.x ? 1 : -1) : 1;
        e.y = e.gy - (e.fly ? 55 : 0);
        e.walking = !ready;
        if (!ready) continue;
        e.cd -= dt;
        if (e.cd > 0) continue;
        e.cd = e.range ? 1.6 : 1.2; e.atkAnim = 0.25;
        const atk = e.atk * (enraged && e.boss ? 2.5 : 1);
        if (!tgt) { this.home -= atk * fence; this.emit('hitHome', atk * fence); }
        else if (e.range) this.shots.push({ x: e.x - 20 * e.face, y: e.y - 30 * e.size, tp: tgt, dmg: atk, kind: 'enemy-' + e.kind, src: e, spd: 500 });
        else this.dmgPet(tgt, atk, e);
      }

      // Projectiles
      for (const sh of this.shots) {
        const tx = sh.t ? sh.t.x : sh.tp ? sh.tp.x : 0, ty = sh.t ? sh.t.y - 25 * sh.t.size : sh.tp ? sh.tp.y - 30 : 0;
        const dx = tx - sh.x, dy = ty - sh.y, dist = Math.hypot(dx, dy), step = sh.spd * dt;
        if (dist <= step + 5) {
          sh.done = true;
          if (sh.t && sh.t.hp > 0) {
            this.dmgEnemy(sh.t, sh.dmg, sh.crit, sh.src);
            if (sh.splash) for (const e of this.enemies) if (e !== sh.t && e.hp > 0 && Math.abs(e.x - sh.t.x) < 90) this.dmgEnemy(e, sh.dmg * sh.splash, false, sh.src);
          } else if (sh.tp && !sh.tp.dead) this.dmgPet(sh.tp, sh.dmg, null);
        } else { sh.x += dx / dist * step; sh.y += dy / dist * step; }
      }
      this.shots = this.shots.filter((s) => !s.done);

      this.defenses(dt);

      // Home regen
      this.home = Math.min(this.homeMax, this.home + this.homeMax * 0.01 * dt);

      // Cleanup & result
      this.enemies = this.enemies.filter((e) => e.hp > 0 || (e.dying = (e.dying || 0) + dt) < 0.5);
      if (this.home <= 0) return this.finish(false);
      if (this.waveIdx >= this.waves.length && !this.enemies.some((e) => e.hp > 0)) return this.finish(true);
      if (this.t > 180) this.finish(false); // stalemate safety
    }

    finish(win) {
      this.over = true; this.result = win ? 'win' : 'lose';
      const s = this.s, g = this.g;
      if (win) {
        const bonus = PT.gain(s, F.killBucks(g) * (this.kind === 'normal' ? 6 : 15) * PT.bucksMul(s));
        this.earned += bonus; this.clearBonus = bonus;
        s.stats.clears++; PT.questProgress(s, 'clear', 1);
        if (this.kind === 'normal' && !this.elite && rnd() < 0.08) this.drops.push(PT.dropItem(s, g, 0));
        if (this.stage > s.maxStage) { s.maxStage = this.stage; this.firstClear = true; }
        s.bestG = Math.max(s.bestG, g);
        if (s.auto && s.stage < 100) s.stage++;
      } else {
        s.stats.fails++;
        if (s.stage > 1) s.stage--;
        s.auto = false; // farm the previous stage until stronger
      }
      this.emit('end', this);
    }
  }
  PT.Battle = Battle;

  // ───────────────────────── Offline progress ─────────────────────────
  // Runs the farm stage headless a couple of times to measure bucks/second, then pays out the time away.
  PT.simulateRate = function (s) {
    const copy = JSON.parse(JSON.stringify(s));
    copy.auto = false;
    let stage = Math.max(1, Math.min(s.stage, s.maxStage || 1));
    const saveRng = PT.rng;
    for (let attempt = 0; attempt < 3; attempt++) {
      copy.stage = stage;
      let time = 0, wins = 0, earned = 0;
      for (let i = 0; i < 2; i++) {
        copy.stage = stage;
        const b = new Battle(copy, { forceElite: false });
        while (!b.over) b.update(0.1);
        time += b.t + 1.5; earned += b.earned;
        if (b.result === 'win') wins++;
      }
      PT.rng = saveRng;
      if (wins === 2) return { stage, perSec: earned / time, clearSec: time / 2 };
      if (stage === 1) break;
      stage = Math.max(1, stage - 3);
    }
    return { stage, perSec: F.killBucks(PT.gOf(s, stage)) * 0.5, clearSec: 30 };
  };
  PT.offlineCapSec = (s) => (8 + 2 * Math.min(8, s.tier) + 0.5 * PT.imp(s, 'night')) * 3600;
  PT.applyOffline = function (s, now) {
    now = now || Date.now();
    const away = Math.min((now - (s.lastSeen || now)) / 1000, PT.offlineCapSec(s));
    if (away < 60 || !s.started || !s.team.length) return null;
    const lifeBefore = s.lifetimeBucks, killsBefore = s.stats.kills;
    const rate = PT.simulateRate(s); // also mutates nothing on s (works on a copy)
    s.lifetimeBucks = lifeBefore; s.stats.kills = killsBefore;
    const clears = Math.floor(away / rate.clearSec);
    const bucks = PT.gain(s, rate.perSec * away * 0.6);
    const kills = clears * 7;
    s.stats.kills += kills; s.stats.clears += clears;
    const items = [];
    const nItems = Math.min(8, Math.floor(clears / 25));
    for (let i = 0; i < nItems; i++) items.push(PT.dropItem(s, PT.gOf(s, rate.stage), rnd() < 0.15 ? 1 : 0));
    return { away, bucks, kills, clears, items, stage: rate.stage };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
