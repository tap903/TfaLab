// TFA simulator core: rooms, HP by team size, log-based downtime, Monte Carlo kills.
(function (G) {
  const T = 0.6;
  const ROOMS = [
    { key: 'ag', name: 'Archive Guardian', log: 'Archive Guardian', slot: 1, transition: 0,
      phases: [
        { label: 'Grounded', id: 16659, version: 'Grounded', share: 1 / 3 },
        { label: 'Flying', id: 16659, version: 'Flying', share: 1 / 6, noMelee: true },
        { label: 'Grounded', id: 16659, version: 'Grounded', share: 1 / 3 },
        { label: 'Flying', id: 16659, version: 'Flying', share: 1 / 6, noMelee: true }] },
    { key: 'bork', name: 'Bork', log: 'Bork', slot: 2, transition: 12, baseHp: 1500,
      phases: ['Smork HP 100% - 75%', 'Smork HP 75% - 50%', 'Smork HP 50% - 25%', 'Smork HP 25% - 0%']
        .map((p) => ({ label: p, id: 16640, version: '', share: 0.25, phase: p })) },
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

  function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; }

  /** profiles[player][phase] = {cum: Float64Array, vals: number[], speed} ; thrall dmg per tick per player */
  function simulateRoom(room, hp, profiles, tmpl, R, thrall, uptime) {
    const slack = uptime && uptime < 1 ? 1 / uptime - 1 : 0;
    let t = tmpl ? tmpl.lead : 6;
    const gaps = tmpl ? tmpl.gaps : [];
    let gi = 0; let dmg = 0;
    const n = profiles.length;
    const next = profiles.map((p) => t + Math.floor(R() * (p[0] ? p[0].speed : 5)));
    const debt = profiles.map(() => 0);
    const bounds = []; let acc = 0;
    for (const ph of room.phases) { acc += ph.share; bounds.push(acc * hp); }
    let guard = 0;
    while (dmg < hp && guard++ < 100000) {
      if (gi < gaps.length && dmg >= gaps[gi][0] * hp) {
        t += gaps[gi][1];
        for (let i = 0; i < n; i++) next[i] = Math.max(next[i], t + Math.floor(R() * 2));
        gi++; continue;
      }
      let pi = 0; while (pi < bounds.length - 1 && dmg >= bounds[pi]) pi++;
      for (let i = 0; i < n; i++) {
        const p = profiles[i][pi];
        if (!p || next[i] > t) continue;
        const r = R(); let k = 0; while (k < p.cum.length - 1 && r > p.cum[k]) k++;
        dmg += p.vals[k];
        // lost time (moving, eating, switching): spread as whole ticks over the attacks
        debt[i] += p.speed * slack; const late = Math.floor(debt[i]); debt[i] -= late;
        next[i] = t + p.speed + late;
      }
      if (thrall) dmg += thrall * n;
      t++;
    }
    return (t + (tmpl ? tmpl.tail : 6)) * T;
  }

  function stats(a) {
    const s = [...a].sort((x, y) => x - y); const q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
    return { mean: s.reduce((x, y) => x + y, 0) / s.length, median: q(0.5), p10: q(0.1), p90: q(0.9), min: s[0], max: s[s.length - 1], all: s };
  }

  G.TFASim = { ROOMS, hpFor, extraFor, templatesFor, simulateRoom, rng, stats, median, PER_PLAYER };
})(typeof window !== 'undefined' ? window : globalThis);

// ---- Batch runner (used by the page's worker and by tests) ----
(function (G) {
  const S = G.TFASim;
  const STYLES = ['melee', 'ranged', 'magic'];

  /** For each phase, the loadout of the set that does the most damage there (melee can't reach a flying Guardian). */
  function profilesFor(E, set, room, n, opts) {
    const red = (opts && opts.reductions && opts.reductions[room.key]) || null;
    const force = (opts && opts.styles && opts.styles[room.key]) || 'auto';
    return room.phases.map((ph) => {
      let best = null;
      // a forced style is used wherever it can hit; elsewhere (e.g. melee on a flying Guardian) fall back to the best
      const forced = force !== 'auto' && !(ph.noMelee && force === 'melee') && set[force] && set[force].equipment && set[force].equipment.weapon;
      for (const style of (forced ? [force] : STYLES)) {
        const l = set[style];
        if (!l || !l.equipment || !l.equipment.weapon) continue;
        if (ph.noMelee && style === 'melee') continue;
        let r;
        try { r = E.attackProfile(l, ph.id, ph.version, n, ph.phase, red || undefined); } catch (e) { (profilesFor.errors = profilesFor.errors || []).push(style + ': ' + (e && e.message)); continue; }
        if (r.dps > 0 && (!best || r.dps > best.dps)) best = Object.assign(r, { loadout: style });
      }
      if (!best) return null;
      let c = 0;
      return { cum: best.hits.map((h) => (c += h[1]) / 1), vals: best.hits.map((h) => h[0]), speed: best.speed,
        dps: best.dps, maxHit: best.maxHit, accuracy: best.accuracy, def: best.def, loadout: best.loadout, styleName: best.styleName, label: ph.label };
    });
  }

  function simulateUptime(room, hp, profiles, tmpl, R, extra, uptime) {
    return S.simulateRoom(room, hp, profiles, tmpl, R, extra, uptime);
  }

  /**
   * opts: {sets: [{name, melee, ranged, magic}], rooms: [keys], team, runs, seed, useExtra, uptime, logs, extra}
   * progress(fraction) is called now and then.
   */
  function runAll(E, opts, progress) {
    const rooms = S.ROOMS.filter((r) => opts.rooms.includes(r.key));
    const out = { sets: [], rooms: rooms.map((r) => r.key) };
    const totalWork = opts.sets.length * rooms.length * opts.runs; let done = 0;
    opts.sets.forEach((set, si) => {
      const R = S.rng((opts.seed || 1) * 7919 + si * 104729);
      const res = { name: set.name, rooms: {}, raid: [] };
      const perRoomTimes = [];
      for (const room of rooms) {
        const n = opts.team;
        const hpInfo = S.hpFor(room, n, opts.logs);
        const tm = S.templatesFor(room, n, opts.logs);
        const prof = profilesFor(E, set, room, n, opts);
        const ok = prof.every((p) => p);
        const extra = opts.useExtra ? S.extraFor(room, n, opts.extra) : 0;
        const times = [];
        if (ok) {
          for (let i = 0; i < opts.runs; i++) {
            const tmpl = tm.list.length ? tm.list[Math.floor(R() * tm.list.length)] : null;
            // each player has their own copy of the set's profiles
            const t = simulateUptime(room, hpInfo.hp, Array.from({ length: n }, () => prof), tmpl, R, extra, opts.uptime);
            times.push(t);
            done++; if (done % 200 === 0 && progress) progress(done / totalWork);
          }
        } else { done += opts.runs; }
        const logged = (opts.logs[room.log] || {})[n];
        res.rooms[room.key] = {
          ok, hp: hpInfo.hp, hpSeen: hpInfo.seen, templateFrom: tm.from, templates: tm.list.length, extra,
          phases: prof.map((p, i) => p && { label: room.phases[i].label, loadout: p.loadout, styleName: p.styleName, def: p.def, dps: p.dps, maxHit: p.maxHit, accuracy: p.accuracy, speed: p.speed }),
          stats: ok ? S.stats(times) : null,
          logged: logged ? { n: logged.length, median: S.median(logged.map((x) => x.dur)) } : null,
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
