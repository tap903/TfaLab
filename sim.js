// TFA simulator core: rooms, HP by team size, log-based downtime, Monte Carlo kills.
(function (G) {
  const T = 0.6;
  // share of Bork's damage dealt while he's stunned by a heavy cannonball (every melee hit lands)
  const BORK_STUN = 0.3;
  const ROOMS = [
    { key: 'ag', name: 'Archive Guardian', log: 'Archive Guardian', slot: 1, transition: 0, kind: 'ag',
      // flying: takes a fixed chunk of damage, ranged/magic only; grounded: a timed window, anything hits
      phases: [
        { label: 'Flying', id: 16659, version: 'Flying', noMelee: true },
        { label: 'Grounded', id: 16659, version: 'Grounded' },
        { label: 'Enraged', id: 16659, version: 'Grounded' }] },
    { key: 'bork', name: 'Bork + Smorks', log: 'Bork', slot: 2, transition: 12, baseHp: 2100,
      // Bork 1,500 and the Smorks 600 base HP; teams keep damage even, and each 25% off the Smorks gives Bork more armour
      phases: [0, 1, 2, 3].flatMap((q) => {
        const p = ['Smork HP 100% - 75%', 'Smork HP 75% - 50%', 'Smork HP 50% - 25%', 'Smork HP 25% - 0%'][q];
        return [{ label: 'Bork (' + p.replace('Smork HP ', 'Smorks ') + ')', id: 16640, version: '', share: 1500 / 2100 / 4 * (1 - BORK_STUN), phase: p, target: 'bork' },
          { label: 'Bork stunned', id: 16640, version: '', share: 1500 / 2100 / 4 * BORK_STUN, phase: 'Stunned', target: 'bork' },
          { label: 'Smorks', id: 16641, version: '', share: 600 / 2100 / 4, target: 'smorks' }];
      }) },
    { key: 'ezekiel', name: 'Ezekiel', log: 'Ezekiel', slot: 2, transition: 20,
      phases: [{ label: 'Ezekiel', id: 16652, version: '', share: 1 }] },
    { key: 'moia', name: 'Moia', log: 'Moia', slot: 3, transition: 21,
      phases: [{ label: 'Moia', id: 16667, version: '', share: 1 }] },
    { key: 'dreadnoth', name: 'Dreadnoth the Jellied', log: 'Dreadnoth the Jellied', slot: 3, transition: 28,
      phases: [{ label: 'Dreadnoth', id: 16665, version: '', share: 1 }] },
    { key: 'xarth', name: 'Xarth', log: 'Xarth', slot: 4, transition: 32,
      phases: [{ label: 'Xarth', id: 16684, version: '', share: 1 }] },
    { key: 'ocellus', name: 'Ocellus', log: 'Ocellus', slot: 5, transition: 40,
      phases: [
        { label: 'Phase 1', id: 16673, version: 'Phase 1', share: 2500 / 8750 },
        { label: 'Phase 2', id: 16675, version: 'Phase 2', share: 1000 / 8750 },
        { label: 'Phase 3', id: 16677, version: 'Phase 3', share: 2625 / 8750, phase: 'Phase 3' },
        { label: 'Phase 4', id: 16677, version: 'Phase 3', share: 2625 / 8750, phase: 'Phase 4 Standard' }] },
  ];

  // Archive Guardian. HP and the enrage rule from blert.io (225 kills); shield and grounded lengths from my logs.
  // Flying: damage only breaks its shield (shield HP), then it's grounded for a set time and takes real damage.
  // When it lifts off, if its HP is at or below a third it enrages: one more shield, then it stays grounded until it dies.
  const FORM_SD = 0;
  const BOSS_SHARE = { 2: { first: 0.7, later: 0.9, enraged: 1.3, final: 1.0 }, 3: { first: 0.85, later: 0.9, enraged: 1.45, final: 1.15 } };
  const AG = {
    hp: { 1: 1100, 2: 1100, 3: 1600, 4: 2060, 5: 2520 },
    shield: { 1: 550, 2: 550, 3: 800, 4: 1030, 5: 1260 },
    // lifts off at 34% HP or less: enrage (exact: 0.336 skipped, 0.341 didn't, across blert.io and my logs)
    enrageAt: 0.34,
    // thrall damage per player per tick while grounded (my logs: about 6 per player in a 35-tick grounded phase)
    thrall: 0.18,
    // kill-to-kill spread in grounded-phase damage beyond hit luck, fitted to my logs (first grounded phase: 16% spread in trio)
    formSd: FORM_SD,
    firstDown: 35,
    // Inert Guardian kills while it flies: each takes 40% of the shield off. Kill times (ticks into the flying phase), from my logs
    inertKills: {"3|first": [[21, 26], [28], [21, 27], [23, 25], [26], [27], [30], [24], [29], [26, 27], [31], [33], [23, 25], [22, 29], [20, 29], [24, 25], [24, 27], [25], [22], [23], [26], [25], [29], [29]], "3|later": [[33], [30], [24], [22], [31], [28], [32], [23], [], [], [48], [25], [23], [25], [27], [23], [28]], "3|enraged": [[], [], [24], [34], [24], [24], [24], [24], [24], [24], [24], [24], [22], [44], [24], [24], [22], [24], [24], [], [], [22], [], [22]], "2|first": [[27], [27, 28], [29], [25, 25], [27, 27], [24, 27], [26, 31], [27], [23, 31], [28], [30, 33], [29], [26], [25]], "2|later": [[], [31], [], [27], [], [36], [34]], "2|enraged": [[24], [], [24], [24], [], [21], [24, 32], [22, 25], [22], [24], [24], [22], [24], [22]], "1|first": [[38], [33], [33], [40], [39]], "1|later": [[48], [], [61], [], [], [29], [], [37], [], [82], []], "1|enraged": [[24], [24], [24], [24], [24]], "5|first": [[22]], "5|later": [[28]], "5|enraged": [[24]]},
    // share of the team's ranged damage that goes into the boss while it flies (the rest is on the Inert Guardians); fitted to my logs
    bossShare: BOSS_SHARE,
    // Death Charge: an inert kill gives one player some spec back
    inertSpec: 15,
    // flying and later grounded lengths (ticks) by team size, from my logs
    flyTicks: {"3": {"first": [28, 30, 30, 30, 31, 32, 32, 33, 33, 33, 33, 34, 34, 34, 34, 34, 34, 35, 36, 39, 39, 41, 41, 42], "later": [37, 37, 38, 40, 41, 42, 42, 42, 43, 45, 46, 47, 49, 49, 55, 58, 61], "enraged": [23, 24, 24, 24, 24, 24, 24, 24, 25, 25, 27, 28, 29, 30, 31, 31, 32, 35, 36, 37, 37, 44, 50, 50], "laterDown": [14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 14, 17, 17, 17, 17, 17, 29]}, "2": {"first": [32, 32, 33, 33, 34, 34, 35, 36, 37, 37, 38, 40, 41, 42], "later": [37, 42, 45, 47, 49, 60, 70], "enraged": [24, 24, 24, 25, 27, 29, 29, 29, 30, 30, 31, 34, 36, 40], "laterDown": [14, 14, 14, 14, 14, 17, 23]}, "1": {"first": [95, 96, 97, 98, 101], "later": [86, 99, 100, 100, 101, 106, 110, 115, 116, 121, 127], "enraged": [38, 55, 65, 65, 65], "laterDown": [14, 14, 17, 20, 41, 41, 41, 41, 41, 47, 47]}, "5": {"first": [35], "later": [33], "enraged": [29], "laterDown": [14]}},
    // kisten specs on the grounded Guardian land harder than the calculator predicts (my logs: 65 a spec over 75 specs, calculator 58)
    kistenScale: 1.11,
    laterDown: { 1: [41, 47, 58], 2: [14, 14, 15, 17, 17, 20, 23, 27], 3: [14, 14, 15, 17, 17, 17, 19, 22], 4: [14, 15, 16, 17, 18, 20], 5: [14, 14, 15, 16, 17] },
    // share of kills that skip the second grounded phase on blert.io
    blertSkip: { 1: 0, 2: 0.22, 3: 0.27, 4: 0.2, 5: 0.18 },
  };

  // Extra boss HP per player beyond two, as a share of the duo HP (seen in the logs: 0.43-0.49)
  const PER_PLAYER = 0.44;

  function median(a) { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : NaN; }

  /** Boss HP for a team size, from the logs where seen, else scaled; returns {hp, seen}. */
  function hpFor(room, n, logs) {
    const d = logs[room.log] || {};
    if (d[n]) return { hp: median(d[n].map((x) => x.hp)), seen: true };
    const sizes = Object.keys(d).map(Number).sort((a, b) => a - b);
    const at = (k) => median(d[k].map((x) => x.hp));
    const team = sizes.filter((k) => k >= 2);
    if (n >= 2 && team.length >= 2) {
      let lo = team.filter((k) => k <= n).pop(); let hi = team.find((k) => k >= n);
      if (lo == null) { lo = team[0]; hi = team[1]; }
      if (hi == null || hi === lo) { hi = team[team.length - 1]; lo = team[team.length - 2]; }
      const slope = (at(hi) - at(lo)) / (hi - lo);
      return { hp: Math.round(at(lo) + slope * (n - lo)), seen: false };
    }
    const base = sizes.includes(2) ? at(2) : sizes.includes(1) ? at(1) : (room.baseHp || 1000);
    if (n <= 2) return { hp: Math.round(base), seen: false };
    return { hp: Math.round(base * (1 + PER_PLAYER * (n - 2))), seen: false };
  }

  function templatesFor(room, n, logs) {
    const d = logs[room.log] || {};
    if (d[n]) return { list: d[n], from: n };
    const sizes = Object.keys(d).map(Number);
    if (!sizes.length) return { list: [], from: null };
    const best = sizes.sort((a, b) => Math.abs(a - n) - Math.abs(b - n) || a - b)[0];
    return { list: d[best], from: best };
  }

  /** Damage per tick per player that isn't from normal hits (thralls, mechanics), from the logs. */
  function extraFor(room, n, extra) {
    const keys = Object.keys(extra).filter((k) => k.startsWith(room.log + '|')).map((k) => +k.split('|')[1]);
    if (!keys.length) return 0;
    const best = keys.sort((a, b) => Math.abs(a - n) - Math.abs(b - n) || b - a)[0];
    return Math.max(0, extra[room.log + '|' + best]) / best;
  }

  function gauss(R) { let u = 0; while (u === 0) u = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * R()); }
  function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; }

  /**
   * A phase profile: {opts: [{cum, vals, speed, w}], spec: {cum, vals, speed, cost} | null}.
   * Each attack picks a loadout by its share (the weapon mix); a spec is used whenever the player has the energy.
   */
  function attack(p, R, st, i, t) {
    let o;
    // specs: each player has a list of spec weapons to use, in order, whenever they have the energy
    const sp = p.specs && !st.noSpec ? p.specs[i % p.specs.length] : null;
    const use = sp && sp.find((x) => st.energy[i] >= x.cost);
    if (use) { o = use; st.energy[i] -= use.cost; st.specs++; }
    else { const r = R(); let a = 0; o = p.opts[p.opts.length - 1]; for (const x of p.opts) { a += x.w; if (r < a) { o = x; break; } } }
    const r = R(); let k = 0; while (k < o.cum.length - 1 && r > o.cum[k]) k++;
    st.debt[i] += o.speed * st.slack; const late = Math.floor(st.debt[i]); st.debt[i] -= late;
    st.next[i] = t + o.speed + late;
    return o.vals[k];
  }
  function newState(n, R, t, uptime, spec) {
    return { next: Array.from({ length: n }, () => t + Math.floor(R() * 4)), debt: new Array(n).fill(0), slack: uptime && uptime < 1 ? 1 / uptime - 1 : 0,
      energy: new Array(n).fill(spec ? spec.start : 0), regen: spec ? spec.regen : 0, specs: 0 };
  }
  function tick(st) { if (st.regen) for (let i = 0; i < st.energy.length; i++) st.energy[i] = Math.min(100, st.energy[i] + st.regen); }

  /** One kill: profiles[phase], same for every player; thrall = damage per tick per player. */
  function simulateRoom(room, hp, profiles, tmpl, R, thrall, uptime, n, spec) {
    let t = tmpl ? tmpl.lead : 6;
    const gaps = tmpl ? tmpl.gaps : [];
    let gi = 0; let dmg = 0;
    const st = newState(n, R, t, uptime, spec);
    const bounds = []; let acc = 0;
    for (const ph of room.phases) { acc += ph.share; bounds.push(acc * hp); }
    let guard = 0;
    while (dmg < hp && guard++ < 100000) {
      if (gi < gaps.length && dmg >= gaps[gi][0] * hp) {
        t += gaps[gi][1];
        for (let i = 0; i < n; i++) st.next[i] = Math.max(st.next[i], t + Math.floor(R() * 2));
        gi++; continue;
      }
      let pi = 0; while (pi < bounds.length - 1 && dmg >= bounds[pi]) pi++;
      const p = profiles[pi];
      for (let i = 0; i < n; i++) if (p && st.next[i] <= t) dmg += attack(p, R, st, i, t);
      if (thrall) dmg += thrall * n;
      tick(st); t++;
    }
    return { time: (t + (tmpl ? tmpl.tail : 6)) * T, specs: st.specs };
  }

  /**
   * Archive Guardian, rebuilt from my logs and blert.io:
   * - flying phases: the shield is mostly broken by mechanics, so their length comes straight from my logs
   * - grounded: 35 ticks the first time, then 14-17; everyone stacked on it, first hits the tick after it lands
   * - lifts off at 34% HP or less: enrage, one more flying phase, then it lands for good until it dies
   */
  function simulateAG(n, profiles, tmpl, R, _extra, uptime, spec, mates) {
    const mate = mates != null ? mates : 1;
    const k = Math.min(5, Math.max(1, n));
    const fk = AG.flyTicks[k] && AG.flyTicks[k].first.length >= 5 ? k : (k <= 2 ? k : 3);
    const FL = AG.flyTicks[fk];
    const pick = (a) => a[Math.floor(R() * a.length)];
    const hp0 = AG.hp[k], S0 = AG.shield[k];
    let t = tmpl ? tmpl.lead : 5; let hp = hp0; let downs = 0; let afterFirst = null;
    const st = newState(n, R, t, uptime, spec);
    const base = st.slack;
    let state, until = 0, enraged = false, guard = 0, flyStart = 0, kills = [], kind = 'first', shield = S0;
    const flyLens = [];
    const fly = (kd) => {
      state = 'fly'; kind = kd; flyStart = t; shield = S0;
      const list = AG.inertKills[fk + '|' + kd] || AG.inertKills['3|' + kd] || [[25]];
      kills = pick(list).slice();
    };
    fly('first');
    while (hp > 0 && guard++ < 100000) {
      if (state === 'fly' && shield <= 0) {
        flyLens.push([kind, t - flyStart]);
        if (enraged) state = 'final';
        else { state = 'down'; downs++; until = t + (downs === 1 ? AG.firstDown : pick(FL.laterDown)); }
        for (let i = 0; i < n; i++) st.next[i] = t + 1;
      } else if (state === 'down' && t >= until) {
        if (downs === 1) afterFirst = hp / hp0;
        if (hp <= hp0 * AG.enrageAt) enraged = true;
        fly(enraged ? 'enraged' : 'later');
      }
      const flying = state === 'fly';
      st.noSpec = flying; // specs are saved for when it's grounded
      st.slack = flying ? base : 0;
      if (flying) {
        while (kills.length && t - flyStart >= kills[0]) {
          kills.shift(); shield -= 0.4 * S0;
          st.energy[0] = Math.min(100, st.energy[0] + AG.inertSpec);
        }
        const share = (AG.bossShare[k] || AG.bossShare[3])[kind];
        for (let i = 0; i < n; i++) if (st.next[i] <= t) shield -= attack(profiles[0], R, st, i, t) * share * (i ? mate : 1);
        shield -= AG.thrall * n;
      } else {
        const p = profiles[state === 'final' && profiles[2] ? 2 : 1];
        const f = state === 'final' ? (AG.bossShare[k] || AG.bossShare[3]).final : 1;
        for (let i = 0; i < n; i++) if (st.next[i] <= t) hp -= attack(p, R, st, i, t) * f * (i ? mate : 1);
        hp -= AG.thrall * n;
      }
      tick(st); t++;
    }
    return { time: (t + (tmpl ? tmpl.tail : 6)) * T, specs: st.specs, downs, afterFirst, flyLens };
  }

  function stats(a) {
    const s = [...a].sort((x, y) => x - y); const q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
    return { mean: s.reduce((x, y) => x + y, 0) / s.length, median: q(0.5), p10: q(0.1), p90: q(0.9), min: s[0], max: s[s.length - 1], all: s };
  }

  G.TFASim = { ROOMS, AG, hpFor, extraFor, templatesFor, simulateRoom, simulateAG, rng, stats, median, PER_PLAYER };
})(typeof window !== 'undefined' ? window : globalThis);

// ---- Batch runner (used by the page's worker and by tests) ----
(function (G) {
  const S = G.TFASim;
  const KEYS = ['melee', 'ranged', 'ranged2', 'magic'];
  const has = (l) => l && l.equipment && l.equipment.weapon;
  const err = (m) => { (profilesFor.errors = profilesFor.errors || []).push(m); };
  function prof(E, l, ph, n, red, spec) {
    try {
      const r = E.attackProfile(l, ph.id, ph.version, n, ph.phase, red || undefined, !!spec);
      if (!(r.dps > 0)) return null;
      let c = 0; return Object.assign(r, { cum: r.hits.map((h) => (c += h[1])), vals: r.hits.map((h) => h[0]) });
    } catch (e) { err(e && e.message); return null; }
  }
  /** Spec loadout: the chosen loadout's gear with the spec weapon (and ammo) swapped in. */
  function specLoadout(set, sp) {
    if (!sp || !sp.weapon) return null;
    const base = set[sp.from] || { equipment: {}, potions: [], prayers: [] };
    const equipment = Object.assign({}, base.equipment, { weapon: sp.weapon });
    if (sp.ammo != null) equipment.ammo = sp.ammo;
    return Object.assign({}, base, { equipment, styleIndex: sp.styleIndex || 0, spellName: null, skills: set.skills || base.skills });
  }

  /**
   * For each phase: the loadouts used and how often. mode: 'auto' (best DPS), 'mine' / 'blert' (weapon mix), or one loadout.
   */
  function profilesFor(E, set, room, n, opts) {
    const o = opts || {};
    // spec plan: 'spec1', 'spec2', 'both' (spec 1 when affordable, else spec 2), 'split' (players alternate: one uses spec 1, the next spec 2)
    const plan = (o.specs || {})[room.key] || '';
    const specKeys = plan === 'both' || plan === 'split' ? ['spec1', 'spec2'] : plan ? [plan] : [];
    const sls = specKeys.map((k) => [k, specLoadout(set, set[k])]).filter(([, l]) => l);
    return room.phases.map((ph) => {
      const target = ph.target || room.key;
      const red = (o.reductions || {})[target] || null;
      const mode = (o.styles || {})[target] || (o.styles || {})[room.key] || 'auto';
      const avail = {};
      for (const k of KEYS) { if (!has(set[k]) || (ph.noMelee && k === 'melee')) continue; const p = prof(E, set[k], ph, n, red); if (p) avail[k] = p; }
      const keys = Object.keys(avail);
      if (!keys.length) return null;
      let w = {};
      const best = keys.reduce((a, k) => (avail[k].dps > avail[a].dps ? k : a), keys[0]);
      if (mode === 'mine' || mode === 'blert') {
        const src = (mode === 'mine' ? o.myMix : o.blertMix) || {};
        const mix = src[room.key + '|' + ph.label] || src[room.key] || {};
        for (const [k, v] of Object.entries(mix)) {
          let to = k;
          if (!avail[to] && k === 'ranged2') to = 'ranged';
          if (!avail[to] && k === 'ranged') to = 'ranged2';
          if (!avail[to]) continue;
          w[to] = (w[to] || 0) + v;
        }
        if (!Object.keys(w).length) w = { [best]: 1 };
      } else if (mode !== 'auto' && avail[mode]) w = { [mode]: 1 };
      else w = { [best]: 1 };
      const tot = Object.values(w).reduce((a, b) => a + b, 0);
      const list = Object.entries(w).map(([k, v]) => Object.assign({}, avail[k], { w: v / tot, loadout: k })).sort((a, b) => b.w - a.w);
      const made = sls.map(([k, l]) => {
        const p = prof(E, l, ph, n, red, true); if (!(p && p.specCost)) return null;
        const wname = ((E.items.find((x) => x.id === l.equipment.weapon) || {}).name) || '';
        if (room.kind === 'ag' && wname === 'Crimson kisten') { const f = S.AG.kistenScale; p.vals = p.vals.map((v) => v * f); p.expected *= f; }
        return Object.assign(p, { cost: p.specCost, loadout: k });
      }).filter(Boolean);
      const specs = !made.length ? null : plan === 'split' ? made.map((x) => [x]) : [made];
      const spec = made[0] || null;
      // average damage per tick when not speccing, for the results table
      const dps = list.reduce((a, x) => a + x.w * x.expected, 0) / list.reduce((a, x) => a + x.w * x.speed, 0) / 0.6;
      return { opts: list, spec, specs, dps, def: list[0].def, label: ph.label };
    });
  }

  /**
   * opts: {sets, rooms, team, runs, seed, useExtra, uptime, logs, extra, reductions, styles, specs, myMix, blertMix, spec: {start, regen}}
   */
  function runAll(E, opts, progress) {
    const rooms = S.ROOMS.filter((r) => opts.rooms.includes(r.key));
    const out = { sets: [], rooms: rooms.map((r) => r.key) };
    const totalWork = opts.sets.length * rooms.length * opts.runs; let done = 0;
    const specCfg = { start: opts.specStart != null ? opts.specStart : 100, regen: opts.lightbearer ? 0.4 : 0.2 };
    opts.sets.forEach((set, si) => {
      const R = S.rng((opts.seed || 1) * 7919 + si * 104729);
      const res = { name: set.name, rooms: {}, raid: [] };
      const perRoomTimes = [];
      for (const room of rooms) {
        const n = opts.team;
        const hpInfo = room.kind === 'ag' ? { hp: S.AG.hp[Math.min(5, Math.max(1, n))], seen: true } : S.hpFor(room, n, opts.logs);
        const tm = S.templatesFor(room, n, opts.logs);
        const prof = profilesFor(E, set, room, n, opts);
        const ok = prof.every((p) => p);
        const extra = opts.useExtra ? S.extraFor(room, n, opts.extra) : 0;
        const times = []; const downs = {}; let specs = 0; const firstLeft = [];
        if (ok) {
          for (let i = 0; i < opts.runs; i++) {
            const tmpl = tm.list.length ? tm.list[Math.floor(R() * tm.list.length)] : null;
            const r = room.kind === 'ag'
              ? S.simulateAG(n, prof, tmpl, R, extra, opts.uptime, specCfg, opts.mateScale)
              : S.simulateRoom(room, hpInfo.hp, prof, tmpl, R, extra, opts.uptime, n, specCfg);
            times.push(r.time); specs += r.specs;
            if (r.downs != null) downs[r.downs] = (downs[r.downs] || 0) + 1;
            if (r.afterFirst != null) firstLeft.push(r.afterFirst);
            done++; if (done % 200 === 0 && progress) progress(done / totalWork);
          }
        } else { done += opts.runs; }
        const logged = (opts.logs[room.log] || {})[n];
        const bl = opts.blertRooms && opts.blertRooms[room.key] && opts.blertRooms[room.key][n];
        res.rooms[room.key] = {
          ok, hp: hpInfo.hp, hpSeen: hpInfo.seen, templateFrom: tm.from, templates: tm.list.length, extra,
          phases: prof.map((p) => p && { label: p.label, dps: p.dps, def: p.def,
            uses: p.opts.map((x) => ({ loadout: x.loadout, w: x.w, styleName: x.styleName, maxHit: x.maxHit, dps: x.dps })),
            spec: p.spec && { loadout: p.spec.loadout, maxHit: p.spec.maxHit, cost: p.spec.cost, expected: p.spec.expected } }),
          stats: ok ? S.stats(times) : null,
          specsPerPlayer: ok ? specs / opts.runs / n : 0,
          downs: room.kind === 'ag' && ok ? Object.fromEntries(Object.entries(downs).map(([k, v]) => [k, v / opts.runs])) : null,
          agFirstLeft: firstLeft.length ? S.median(firstLeft) : null,
          agBlertSkip: room.kind === 'ag' ? S.AG.blertSkip[Math.min(5, Math.max(1, n))] : null,
          logged: logged ? { n: logged.length, median: S.median(logged.map((x) => x.dur)) } : null,
          blert: bl || null,
        };
        perRoomTimes.push(ok ? times : null);
      }
      if (perRoomTimes.every((x) => x)) {
        const trans = rooms.reduce((a, r, i) => a + (i ? r.transition : 0), 0);
        for (let i = 0; i < opts.runs; i++) res.raid.push(perRoomTimes.reduce((a, t) => a + t[i], 0) + trans);
        res.raidStats = S.stats(res.raid); res.transitions = trans;
      }
      out.sets.push(res);
    });
    return out;
  }
  S.profilesFor = profilesFor; S.runAll = runAll;
})(typeof window !== 'undefined' ? window : globalThis);
