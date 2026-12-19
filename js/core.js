// Loot council explorer: shared model, settings, tabs and class emblems. Other scripts use window.LCM.
(function () {
  const S = (window.LCS = window.LCS || {
    claim: 0.8, hit: 'capped', gear: 'gear', armor: 'own', unit: 'point', tcolor: 'winner', tview: '2d', trank: 1,
    classes: new Set(['Warrior', 'Paladin', 'Hunter', 'Rogue', 'Shaman', 'Druid', 'Priest', 'Mage', 'Warlock']),
    duelSpecs: null, yaw: -0.65, pitch: 0.95, pyaw: 0.45, ppitch: 0.25, mapOff: new Set(), wsort: { k: 'spec', dir: 1 }, wspec: null, wstat: null,
    wrole: 'all', wcolor: 'heat', wcols: 'core', dview: 'abs',
  });

  const CLASSES = ['Warrior', 'Paladin', 'Hunter', 'Rogue', 'Shaman', 'Druid', 'Priest', 'Mage', 'Warlock'];
  const CC_DARK = { Warrior: '#c69b6d', Paladin: '#f48cba', Hunter: '#aad372', Rogue: '#fff468', Shaman: '#2f8cf0', Druid: '#ff7c0a', Priest: '#e8e8ee', Mage: '#3fc7eb', Warlock: '#8788ee' };
  const CC_LIGHT = { Warrior: '#a87c4f', Paladin: '#e05f9e', Hunter: '#6f9e37', Rogue: '#b39d00', Shaman: '#0070dd', Druid: '#e86a00', Priest: '#7d7d8c', Mage: '#1aa3cc', Warlock: '#6466d8' };
  const ARMOR_RANK = { None: 0, Cloth: 1, Leather: 2, Mail: 3, Plate: 4 };

  // Item stats and the sim weights each one feeds. An item's attack power counts for melee and ranged.
  const STATS = [
    { k: 'str', label: 'Strength', short: 'Str', w: ['str'], core: true },
    { k: 'agi', label: 'Agility', short: 'Agi', w: ['agi'], core: true },
    { k: 'int', label: 'Intellect', short: 'Int', w: ['int'], core: true },
    { k: 'spi', label: 'Spirit', short: 'Spi', w: ['spi'] },
    { k: 'ap', label: 'Attack power', short: 'AP', w: ['ap', 'rap'], core: true },
    { k: 'rap', label: 'Ranged attack power', short: 'RAP', w: ['rap'] },
    { k: 'sp', label: 'Spell power', short: 'SP', w: ['sp'], core: true },
    { k: 'sp_shadow', label: 'Shadow damage', short: 'Shadow', w: ['sp_shadow'], school: true },
    { k: 'sp_fire', label: 'Fire damage', short: 'Fire', w: ['sp_fire'], school: true },
    { k: 'sp_frost', label: 'Frost damage', short: 'Frost', w: ['sp_frost'], school: true },
    { k: 'sp_arcane', label: 'Arcane damage', short: 'Arcane', w: ['sp_arcane'], school: true },
    { k: 'sp_nature', label: 'Nature damage', short: 'Nature', w: ['sp_nature'], school: true },
    { k: 'sp_holy', label: 'Holy damage', short: 'Holy', w: ['sp_holy'], school: true },
    { k: 'hit', label: 'Hit rating', short: 'Hit', w: ['hit'], core: true },
    { k: 'crit', label: 'Crit rating', short: 'Crit', w: ['crit'], core: true },
    { k: 'haste', label: 'Haste rating', short: 'Haste', w: ['haste'], core: true },
    { k: 'exp', label: 'Expertise rating', short: 'Exp', w: ['exp'], core: true },
    { k: 'arp', label: 'Armor penetration', short: 'ArP', w: ['arp'] },
    { k: 'spen', label: 'Spell penetration', short: 'SpPen', w: ['spen'] },
    { k: 'mp5', label: 'Mana per 5', short: 'MP5', w: ['mp5'] },
    { k: 'mh_dps', label: 'Main-hand weapon DPS', short: 'MH DPS', w: ['mh_dps'], weapon: true },
    { k: 'oh_dps', label: 'Off-hand weapon DPS', short: 'OH DPS', w: ['oh_dps'], weapon: true },
    { k: 'rng_dps', label: 'Ranged weapon DPS', short: 'Rng DPS', w: ['rng_dps'], weapon: true },
  ];
  const STAT = Object.fromEntries(STATS.map((s) => [s.k, s]));
  // Stat keys the game's item API returns (addon exports), mapped to the explorer's stats.
  const API_KEYS = {
    ITEM_MOD_STRENGTH_SHORT: 'str', ITEM_MOD_AGILITY_SHORT: 'agi', ITEM_MOD_INTELLECT_SHORT: 'int', ITEM_MOD_SPIRIT_SHORT: 'spi',
    ITEM_MOD_ATTACK_POWER_SHORT: 'ap', ITEM_MOD_RANGED_ATTACK_POWER_SHORT: 'rap', ITEM_MOD_SPELL_POWER_SHORT: 'sp', ITEM_MOD_SPELL_DAMAGE_DONE_SHORT: 'sp',
    ITEM_MOD_HIT_RATING_SHORT: 'hit', ITEM_MOD_HIT_MELEE_RATING_SHORT: 'hit', ITEM_MOD_HIT_SPELL_RATING_SHORT: 'hit', ITEM_MOD_HIT_RANGED_RATING_SHORT: 'hit',
    ITEM_MOD_CRIT_RATING_SHORT: 'crit', ITEM_MOD_CRIT_MELEE_RATING_SHORT: 'crit', ITEM_MOD_CRIT_SPELL_RATING_SHORT: 'crit', ITEM_MOD_CRIT_RANGED_RATING_SHORT: 'crit',
    ITEM_MOD_HASTE_RATING_SHORT: 'haste', ITEM_MOD_EXPERTISE_RATING_SHORT: 'exp', ITEM_MOD_ARMOR_PENETRATION_RATING_SHORT: 'arp',
    ITEM_MOD_SPELL_PENETRATION_SHORT: 'spen', ITEM_MOD_MANA_REGENERATION_SHORT: 'mp5', ITEM_MOD_POWER_REGEN0_SHORT: 'mp5',
    ITEM_MOD_DAMAGE_PER_SECOND_SHORT: 'wdps',
  };
  const IGNORED_KEYS = new Set(['ITEM_MOD_STAMINA_SHORT', 'RESISTANCE0_NAME', 'ITEM_MOD_SPELL_HEALING_DONE_SHORT', 'ITEM_MOD_DEFENSE_SKILL_RATING_SHORT',
    'ITEM_MOD_DODGE_RATING_SHORT', 'ITEM_MOD_PARRY_RATING_SHORT', 'ITEM_MOD_BLOCK_RATING_SHORT', 'ITEM_MOD_BLOCK_VALUE_SHORT', 'ITEM_MOD_HEALTH_REGEN_SHORT']);
  const ASSUMED_COST = { haste: 'crit' }; // haste has no Forever items yet: cost assumed equal to crit's

  // ---------- data ----------
  // dash.data can hand back a new copy of a source on every call, and some sources have thousands of rows. So the page
  // asks once per task (L.data keeps the answer until the current task ends), and its caches compare a cheap
  // signature of the rows instead of the array itself.
  let tick = null;
  function data(id) {
    if (!tick) { tick = new Map(); Promise.resolve().then(() => { tick = null; }); }
    if (!tick.has(id)) tick.set(id, dash.data(id));
    return tick.get(id);
  }
  const sigOf = (a) => (Array.isArray(a) ? `${a.length}:${a.length ? JSON.stringify(a[0]) + JSON.stringify(a[a.length - 1]) : ''}` : String(a));
  // is the cached c still for these rows? (same array, or same signature: then it remembers this array too)
  function sameRows(c, arr) {
    if (!c) return false;
    if (c.src === arr) return true;
    const s = sigOf(arr);
    if (c.sig === s) { c.src = arr; return true; }
    return false;
  }

  // a drawing can skip its rebuild when what it shows has not changed: a window resize, another tab's data or a repeat run
  const ids = new WeakMap(); let nextId = 1;
  const idOf = (o) => { if (!o || typeof o !== 'object') return String(o); if (!ids.has(o)) ids.set(o, nextId++); return ids.get(o); };
  const lastKey = new WeakMap();
  function unchanged(el, key) {
    if (lastKey.get(el) === key && el.childElementCount) return true;
    lastKey.set(el, key);
    return false;
  }

  // ---------- model ----------
  let cache = null;
  // the hit sweep: [[rating from the set, % DPS vs the set], ...]
  function parseCurve(x) { try { const c = typeof x === 'string' ? JSON.parse(x) : x; return Array.isArray(c) && c.length > 1 ? c : null; } catch (e) { return null; } }
  // builds left out of every tab
  const DROPPED_SPECS = ['Paladin Retribution (Holy Shock)'];
  function model() {
    const w = data('spec_weights'), b = data('spec_builds'), c = data('stat_costs');
    const st = [w, b, c].map((x) => x.status);
    if (st.some((x) => x === 'error')) return { status: 'error' };
    if (st.some((x) => x !== 'ok')) return { status: 'loading' };
    if (cache && cache.w === w.data && cache.b === b.data && cache.c === c.data) return cache.m;
    const sig = sigOf(w.data) + '|' + sigOf(b.data) + '|' + sigOf(c.data);
    if (cache && cache.sig === sig) { cache.w = w.data; cache.b = b.data; cache.c = c.data; return cache.m; }
    const specs = b.data.filter((r) => !DROPPED_SPECS.includes(r.spec)).map((r, i) => ({ ...r, idx: i, base_dps: +r.base_dps, base_dps_geared: +r.base_dps_geared || null, hit_pct_at_gear: +r.hit_pct_at_gear,
      hit_rating_at_gear: r.hit_rating_at_gear != null && r.hit_rating_at_gear !== '' ? +r.hit_rating_at_gear : 10 * +r.hit_pct_at_gear, exp_rating_at_gear: +r.exp_rating_at_gear || 0,
      hcurve: parseCurve(r.hit_curve), hit_cap_rating: r.hit_cap_rating == null || r.hit_cap_rating === '' ? null : +r.hit_cap_rating, hit_cap2_rating: r.hit_cap2_rating == null || r.hit_cap2_rating === '' ? null : +r.hit_cap2_rating, hit_pre: +r.hit_pre || 0, hit_post: +r.hit_post || 0,
      ecurve: parseCurve(r.exp_curve), exp_cap_rating: r.exp_cap_rating == null || r.exp_cap_rating === '' ? null : +r.exp_cap_rating, exp_pre: +r.exp_pre || 0, exp_post: +r.exp_post || 0, w: {} }));
    const by = Object.fromEntries(specs.map((s) => [s.spec, s]));
    const num = (x, d) => (x == null || x === '' ? d : +x);
    for (const r of w.data) {
      const s = by[r.spec];
      if (!s) continue;
      s.w[r.stat] = { gear: num(r.pct_per_point_gear, 0), below_cap: num(r.pct_per_point_below_cap, num(r.pct_per_point_gear, 0)), geared: num(r.pct_per_point_geared, null),
        ci_gear: num(r.pct_ci90_gear, 0), ci_below_cap: num(r.pct_ci90_below_cap, 0), ci_geared: num(r.pct_ci90_geared, 0),
        hit_over: num(r.pct_per_point_hit_over, null), exp_over: num(r.pct_per_point_exp_over, null) };
    }
    const costs = {};
    for (const r of c.data) costs[r.stat] = +r.budget_cost;
    for (const [k, from] of Object.entries(ASSUMED_COST)) if (costs[k] == null && costs[from] != null) costs[k] = costs[from];
    const perClass = {};
    for (const s of specs) (perClass[s.class] = perClass[s.class] || []).push(s);
    for (const list of Object.values(perClass)) list.forEach((s, i) => { s.shade = list.length === 1 ? 0 : (i / (list.length - 1) - 0.5) * 0.55; });
    const m = { status: 'ok', specs, by, costs };
    cache = { w: w.data, b: b.data, c: c.data, sig, m };
    return m;
  }
  // Which sim run a weight comes from: the gear switch picks the run; the hit switch only changes hit's own value.
  const pickRun = (wk) => (wk === 'hit' && S.hit === 'below_cap' ? 'below_cap' : wk === 'hit' && S.hit === 'capped' ? 'hit_over' : wk === 'exp' && S.hit === 'capped' ? 'exp_over' : S.gear === 'geared' ? 'geared' : 'gear');
  function statValue(spec, k) { // % DPS per point of item stat k
    if ((k === 'hit' && spec.hcurve) || (k === 'exp' && spec.ecurve)) return curveAt(spec, k, startOf(k, spec) + 5);
    let v = 0;
    for (const wk of STAT[k].w) { const e = spec.w[wk]; if (!e) continue; const r = pickRun(wk); v += e[r] == null ? e.gear : e[r]; }
    return v;
  }
  // Value of a stat change that moves the raider across the hit cap: losing hit they need is valued as under the cap.
  // Hit and expertise are worth less the more a raider already has. The sim measured hit 4% under the set's level,
  // at it and 2% over it, and expertise at the set's level and 30 rating over it. Between measured levels the value
  // of a point is interpolated; past the last one it stays the same. x is rating relative to the sim's set.
  const CURVED = { hit: true, exp: true };
  function curveAt(spec, k, x) {
    const cv = k === 'hit' ? spec.hcurve : k === 'exp' ? spec.ecurve : null;
    if (cv) { // measured: the slope of the sweep where x falls
      const c = cv, sl = (i) => (c[i][1] - c[i - 1][1]) / (c[i][0] - c[i - 1][0]);
      if (x <= c[0][0]) return sl(1);
      for (let i = 1; i < c.length; i++) if (x <= c[i][0]) return sl(i);
      return Math.max(0, sl(c.length - 1));
    }
    const e = spec.w[k]; if (!e) return 0;
    const at0 = S.gear === 'geared' && e.geared != null ? e.geared : e.gear;
    const pts = k === 'hit' ? [[-40, e.below_cap], [0, at0]] : [[0, at0]];
    if (k === 'hit' && e.hit_over != null) pts.push([20, e.hit_over]);
    if (k === 'exp' && e.exp_over != null) pts.push([30, e.exp_over]);
    if (x <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0); }
    return pts[pts.length - 1][1];
  }
  // % DPS for moving from `from` to `to` rating, relative to the set
  function curveValue(spec, k, from, to) {
    if (to === from) return 0;
    const lo = Math.min(from, to), hi = Math.max(from, to), n = Math.max(4, Math.ceil((hi - lo) / 2));
    let v = 0;
    for (let i = 0; i < n; i++) v += (curveAt(spec, k, lo + ((i + 0.5) * (hi - lo)) / n) * (hi - lo)) / n;
    return to > from ? v : -v;
  }
  // capped: start past the last measured point, where hit and expertise are worth what they are once a raider has enough
  // where a spec's hit cap sits, in rating from its sim set (measured by the hit sweep)
  const capOff = (spec, k = 'hit') => {
    const c = spec ? (k === 'exp' ? spec.exp_cap_rating : spec.hit_cap_rating) : null;
    return c != null ? c - ((k === 'exp' ? spec.exp_rating_at_gear : spec.hit_rating_at_gear) || 0) : 0;
  };
  // the hit setting places hit and expertise alike: under the cap, at the sim set, or past the cap
  const startOf = (k, spec) => (k === 'hit' || (k === 'exp' && spec && spec.ecurve)
    ? (S.hit === 'below_cap' ? capOff(spec, k) - 40 : S.hit === 'capped' ? capOff(spec, k) + 1 : 0)
    : k === 'exp' && S.hit === 'capped' ? 30 : 0);
  // value of a stat change for a raider who starts at `start` rating relative to the set (default: the settings)
  function changeValue(spec, k, amount, start) {
    if (CURVED[k]) { const s0 = start != null ? start : startOf(k, spec); return curveValue(spec, k, s0, s0 + amount); }
    return amount * statValue(spec, k);
  }
  function statCI(spec, k) {
    let v = 0;
    for (const wk of STAT[k].w) { const e = spec.w[wk]; if (e) v += e['ci_' + pickRun(wk)] || 0; }
    return v;
  }
  function itemValue(spec, stats, start) {
    let v = 0;
    for (const k in stats) {
      if (!STAT[k] || !stats[k]) continue;
      v += changeValue(spec, k, stats[k], start && start[k] != null ? start[k] : null);
    }
    return v;
  }
  // How well an item's stat mix suits a spec, 0 to 1: what the item is worth to the spec against an item of the same
  // stat budget spent entirely on the spec's best stat. Budget a spec has no use for counts as wasted, so it says what
  // kind of item this is for, whatever how strong the spec is. Weapon damage is left out: it is not part of the budget.
  const bestCache = new Map();
  function bestPerBudget(spec, costs) {
    const key = spec.spec + '|' + S.hit + '|' + S.gear;
    if (bestCache.has(key)) return bestCache.get(key);
    let best = 0;
    for (const k in costs) { if (!STAT[k] || STAT[k].weapon || STAT[k].school) continue; best = Math.max(best, statValue(spec, k) / costs[k]); }
    bestCache.set(key, best); return best;
  }
  function fit(spec, stats, costs) {
    const st = {}; let B = 0;
    for (const k in stats) if (STAT[k] && !STAT[k].weapon && stats[k] > 0 && costs[k] > 0) { st[k] = stats[k]; B += costs[k] * stats[k]; }
    const best = bestPerBudget(spec, costs);
    return B > 0 && best > 0 ? Math.min(1, Math.max(0, itemValue(spec, st) / (B * best))) : 0;
  }
  // Fit for a list of builds. A weapon takes the better of two: how well its stats fit the build (fit()), and what it
  // adds (its DPS and its stats) as a share of what it adds to the build that gains most.
  function fitList(specs, stats, costs) {
    const weapon = Object.keys(stats).some((k) => STAT[k] && STAT[k].weapon && stats[k] > 0);
    const rows = specs.map((s) => ({ s, g: itemValue(s, stats), v: fit(s, stats, costs) }));
    // a weapon's claim: its stats fit the build, or its damage helps the build about as much as anyone
    if (weapon) { const top = Math.max(0, ...rows.map((r) => r.g)); rows.forEach((r) => { r.v = Math.max(r.v, top > 0 ? Math.max(0, r.g) / top : 0); }); }
    return rows;
  }
  function armorOk(spec, armor) {
    const r = ARMOR_RANK[armor] || 0;
    if (r === 0) return true;
    return S.armor === 'own' ? ARMOR_RANK[spec.armor] === r : ARMOR_RANK[spec.armor] >= r;
  }
  function eligible(spec, armor) { return S.classes.has(spec.class) && armorOk(spec, armor); }
  // Weapons: a build takes the kind of weapon its sim set uses; casters can take any weapon as a stat stick.
  // weapons each class can use (classic proficiencies); two-hand axes, maces and swords are skills of their own
  const WEAPONS = {
    Warrior: ['Axe', '2H Axe', 'Dagger', 'Fist', 'Mace', '2H Mace', 'Polearm', 'Staff', 'Sword', '2H Sword', 'Bow', 'Crossbow', 'Gun', 'Thrown', 'Shield'],
    Paladin: ['Axe', '2H Axe', 'Mace', '2H Mace', 'Polearm', 'Sword', '2H Sword', 'Libram', 'Shield'],
    Hunter: ['Axe', '2H Axe', 'Dagger', 'Fist', 'Polearm', 'Staff', 'Sword', '2H Sword', 'Bow', 'Crossbow', 'Gun', 'Thrown'],
    Rogue: ['Axe', 'Dagger', 'Fist', 'Mace', 'Sword', 'Bow', 'Crossbow', 'Gun', 'Thrown'],
    Shaman: ['Axe', '2H Axe', 'Dagger', 'Fist', 'Mace', '2H Mace', 'Staff', 'Totem', 'Shield'],
    Druid: ['Dagger', 'Fist', 'Mace', '2H Mace', 'Polearm', 'Staff', 'Idol'],
    Priest: ['Dagger', 'Mace', 'Staff', 'Wand'],
    Mage: ['Dagger', 'Sword', 'Staff', 'Wand'],
    Warlock: ['Dagger', 'Sword', 'Staff', 'Wand'],
  };
  const weaponKey = (slot, wtype) => (!wtype || wtype === 'Any' ? null : slot === 'Two-hand' && ['Axe', 'Mace', 'Sword'].includes(wtype) ? '2H ' + wtype : wtype);
  function canWield(cls, slot, wtype) { const k = weaponKey(slot, wtype); return !k || (WEAPONS[cls] || []).includes(k); }
  function slotOk(spec, slot, wtype) {
    if (!canWield(spec.class, slot, wtype)) return false;
    if (!['Two-hand', 'One-hand', 'Main hand', 'Off hand', 'Held in off hand'].includes(slot)) return true;
    const caster = spec.role === 'Caster', mh = spec.mh_hand, oh = spec.oh_kind;
    if (!mh) return true;
    if (slot === 'Two-hand') return caster || mh === 'Two-hand';
    if (slot === 'One-hand' || slot === 'Main hand') return caster || mh !== 'Two-hand';
    if (slot === 'Off hand') return oh === 'Weapon';
    if (slot === 'Held in off hand') return caster || oh === 'Held item';
    return true;
  }
  // stats of an item that puts share f[i] of its budget into stat keys[i] (classic budget formula, exponent 1.5)
  function splitItem(keys, f, budget, costs) {
    const out = {};
    keys.forEach((k, i) => { const c = costs[k]; if (c > 0 && f[i] > 0) out[k] = (out[k] || 0) + budget * Math.pow(f[i], 2 / 3) / c; });
    return out;
  }
  function isDarkTheme() {
    const el = document.querySelector('.lc') || document.body;
    const m = getComputedStyle(el).color.replace(/[^0-9.,]/g, '').split(',').filter((x) => x !== '');
    if (m.length < 3) return false;
    const [r, g, b] = m.map(Number);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.55;
  }
  const classColor = (cls) => (isDarkTheme() ? CC_DARK : CC_LIGHT)[cls] || '#888';
  function specColor(spec) {
    const h = d3.hsl(classColor(spec.class));
    h.l = Math.max(0.12, Math.min(0.9, h.l + (spec.shade || 0) * 0.5));
    if (!isDarkTheme()) h.l = Math.min(h.l, spec.class === 'Rogue' ? 0.42 : 0.56);
    return h.formatHex();
  }
  const QUALITY = ['#9d9d9d', '#b8b8b8', '#1eff00', '#0070dd', '#a335ee', '#ff8000'];
  const QUALITY_LIGHT = ['#7b7b7b', '#6b6b6b', '#1b9e00', '#0062c4', '#8f2bd6', '#d96c00'];
  const qualityColor = (q) => ((isDarkTheme() ? QUALITY : QUALITY_LIGHT)[+q] || 'var(--color-border-line)');
  function shortSpec(name) { return name.replace(/^(Warrior|Paladin|Hunter|Rogue|Shaman|Druid|Priest|Mage|Warlock) /, '').replace(/^Retribution \(Unsealed Wrath\)$/, 'Retribution'); }
  const fmtPct = (v, d = 2) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(d) + '%';
  function cssVar(name, el) { return getComputedStyle(el || document.querySelector('.lc') || document.body).getPropertyValue(name).trim(); }
  function placeholder(el, text) { el.replaceChildren(); const d = document.createElement('div'); d.className = 'lc-empty'; d.textContent = text; el.appendChild(d); }
  function statusText(m) { return m.status === 'error' ? 'The data for this chart did not load.' : '—'; }

  // Class emblems: simple original glyphs on the class colour.
  const GLYPH = {
    Warrior: 'M5 19L17 7M15 5l4 4M19 19L7 7M5 9l4-4M4 20l2-2M20 20l-2-2',
    Paladin: 'M7 4h10v6H7zM12 10v10M9 20h6',
    Hunter: 'M4 20L19 5M19 5h-6M19 5v6M4 20l1-4M4 20l4-1',
    Rogue: 'M12 3l2.5 10h-5zM7 13h10M12 13v6M10 21h4',
    Shaman: 'M13 2L5 13h6l-1 9 8-12h-6z',
    Druid: 'M5 19C5 10 11 5 19 5c0 8-5 14-14 14zM5 19l8-8',
    Priest: 'M12 3v18M3 12h18M7 7l10 10M17 7L7 17',
    Mage: 'M12 3c3 4 5 6.5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2.5-4.5 0 2 1 3 2 3 0-3-.5-6 .5-8.5z',
    Warlock: 'M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  };
  const NS = 'http://www.w3.org/2000/svg';
  // Small line icons drawn here: item slots, and a few marks (item level, enchant, people, open).
  const ICON = {
    spark: 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6',
    Head: 'M5 15a7 7 0 0 1 14 0v3H5zM12 8V5M9 18v2h6v-2',
    Neck: 'M6 4c0 6 3 9 6 9s6-3 6-9M12 13v2M12 15a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5',
    Shoulder: 'M4 16c0-5 4-8 8-8s8 3 8 8zM7 16v3M12 16v3M17 16v3',
    Back: 'M8 4h8l3 16-7-3-7 3z',
    Chest: 'M8 4L4 7v5l3 1v7h10v-7l3-1V7l-4-3c-1 2-2 3-4 3S9 6 8 4z',
    Wrist: 'M7 7h10v10H7zM7 12h10',
    Hands: 'M7 21v-8L5 10l2-1 2 2V5a1 1 0 0 1 2 0v5V4a1 1 0 0 1 2 0v6V5a1 1 0 0 1 2 0v7l1-2a1 1 0 0 1 2 1l-2 5v5z',
    Waist: 'M3 10h18v4H3zM10 9h4v6h-4z',
    Legs: 'M7 3h10l-1 18h-3l-1-11-1 11H8z',
    Feet: 'M8 3h5v10l6 3v4H6v-3l2-1z',
    Finger: 'M12 9a6 6 0 1 0 0 12 6 6 0 0 0 0-12M10 6l2-3 2 3-2 3z',
    Trinket: 'M7 4h10l3 5-8 11L4 9zM4 9h16',
    'One-hand': 'M19 5l-9 9M19 5h-4M19 5v4M10 14l-2 2M6 12l6 6M4 20l3-3',
    'Main hand': 'M19 5l-9 9M19 5h-4M19 5v4M10 14l-2 2M6 12l6 6M4 20l3-3',
    'Off hand': 'M5 5l9 9M5 5h4M5 5v4M14 14l2 2M18 12l-6 6M20 20l-3-3',
    'Two-hand': 'M5 20L18 7M13 4a6 6 0 0 1 7 7l-4-1-2-2z',
    'Held in off hand': 'M5 4h11a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h11',
    Shield: 'M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z',
    Ranged: 'M7 3c6 3 9 9 6 18M7 3v18M4 12h14M15 9l3 3-3 3',
    Relic: 'M9 3h6v18H9zM9 9h6M9 15h6',
    ilvl: 'M12 3l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.3l6-.8z',
    ench: 'M5 19L15 9M14 4l1 2 2 1-2 1-1 2-1-2-2-1 2-1zM19 11l.7 1.3L21 13l-1.3.7L19 15l-.7-1.3L17 13l1.3-.7z',
    people: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.3a3.5 3.5 0 0 1 0 6.4M18.5 14.4c1.9.8 3 2.8 3 5.6',
    open: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
    import: 'M12 3v12M7 10l5 5 5-5M4 19h16',
    close: 'M6 6l12 12M18 6L6 18',
  };
  function glyph(name, size = 16) {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('width', size); svg.setAttribute('height', size);
    svg.setAttribute('class', 'lc-glyph'); svg.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS(NS, 'path'); p.setAttribute('d', ICON[name] || ICON.Trinket); svg.appendChild(p);
    return svg;
  }

  // Your own pictures for a class (files of the page); a class without one gets the drawn emblem.
  const CLASS_ICON = {
    Rogue: 'assets/classes/rogue.png', Warlock: 'assets/classes/warlock.png',
    Paladin: 'assets/classes/paladin.png', Warrior: 'assets/classes/warrior.png',
    Mage: 'assets/classes/mage.png', Priest: 'assets/classes/priest.png',
    Shaman: 'assets/classes/shaman.png', Hunter: 'assets/classes/hunter.png',
    Druid: 'assets/classes/druid.png',
  };
  function emblem(cls, size = 22, inSvg = false) {
    // a plain image is far lighter for the browser than an SVG wrapping one; inside a chart's SVG it stays SVG
    if (CLASS_ICON[cls] && !inSvg) {
      const im = document.createElement('img');
      im.className = 'lc-emblem lc-emblem-img'; im.src = CLASS_ICON[cls]; im.width = size; im.height = size; im.alt = ''; im.decoding = 'async'; im.draggable = false;
      return im;
    }
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('width', size); svg.setAttribute('height', size);
    svg.setAttribute('class', 'lc-emblem'); svg.setAttribute('aria-hidden', 'true');
    if (CLASS_ICON[cls]) {
      const img = document.createElementNS(NS, 'image');
      img.setAttribute('href', CLASS_ICON[cls]); img.setAttribute('width', 24); img.setAttribute('height', 24);
      img.setAttribute('preserveAspectRatio', 'xMidYMid slice');
      img.style.clipPath = 'inset(0 round 5px)';
      svg.appendChild(img);
      return svg;
    }
    const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', 12); c.setAttribute('cy', 12); c.setAttribute('r', 12);
    c.style.fill = classColor(cls); svg.appendChild(c);
    const p = document.createElementNS(NS, 'path'); p.setAttribute('d', GLYPH[cls] || 'M8 12h8');
    p.setAttribute('transform', 'translate(4.2 4.2) scale(0.65)');
    p.style.fill = 'none'; p.style.stroke = isDarkTheme() && ['Priest', 'Rogue', 'Hunter'].includes(cls) ? '#1a1a1a' : '#fff';
    p.style.strokeWidth = '2.2'; p.style.strokeLinecap = 'round'; p.style.strokeLinejoin = 'round';
    svg.appendChild(p);
    return svg;
  }
  // A spec label: emblem + name, for tables and lists.
  function specLabel(spec, opts = {}) {
    const span = document.createElement('span'); span.className = 'lc-speclabel';
    span.appendChild(emblem(spec.class, opts.size || 18));
    const t = document.createElement('span'); t.textContent = opts.short ? shortSpec(spec.spec) : spec.spec;
    span.appendChild(t);
    return span;
  }

  // Drawings that follow the settings register here; a settings change redraws them all.
  const followers = new Set();
  function follow(...names) { names.forEach((n) => followers.add(n)); }
  function redrawAll() { followers.forEach((n) => dash.draw(n)); markChanged(); }


  // ---------- an item as the game's tooltip shows it: white base stats, green equip lines ----------
  const GAME_Q = ['#9d9d9d', '#ffffff', '#1eff00', '#0070dd', '#a335ee', '#ff8000'];
  const TT_SLOT = { 'One-hand': 'One-Hand', 'Two-hand': 'Two-Hand', 'Main hand': 'Main Hand', 'Off hand': 'Off Hand', 'Held in off hand': 'Held In Off-hand' };
  const TT_SCHOOL = { sp_fire: 'Fire', sp_frost: 'Frost', sp_shadow: 'Shadow', sp_arcane: 'Arcane', sp_nature: 'Nature', sp_holy: 'Holy' };
  const ttPct = (v) => String(Math.round(v * 100) / 100);
  // it: name, q, ilvl, slot, armor, wtype, the stat keys, effect, set, boss, drop. opt.extra(tt, line) adds lines at the end.
  function itemTip(it, opt = {}) {
    const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const tt = mk('div', 'lc-tt');
    const line = (cls, text) => tt.appendChild(mk('div', cls, text));
    const two = (l, r) => { const d = mk('div', 'lc-tt-two'); d.append(mk('span', null, l), mk('span', null, r || '')); tt.appendChild(d); };
    const nm = mk('div', 'lc-tt-name', it.name || 'Unknown item'); nm.style.color = GAME_Q[it.q != null ? +it.q : 4] || GAME_Q[4]; tt.appendChild(nm);
    if (it.ilvl) line('lc-tt-y', 'Item Level ' + it.ilvl);
    if (!opt.short) line('lc-tt-w', 'Binds when picked up');
    const isWeapon = ['One-hand', 'Two-hand', 'Main hand', 'Off hand'].includes(it.slot);
    if (it.slot) two(TT_SLOT[it.slot] || it.slot, isWeapon || it.slot === 'Ranged' ? it.wtype || '' : it.armor && it.armor !== 'None' ? it.armor : '');
    const wd = +it.mh_dps || +it.oh_dps || +it.rng_dps;
    if (wd) line('lc-tt-w', `(${wd.toFixed(1)} damage per second)`);
    for (const [k, n] of [['str', 'Strength'], ['agi', 'Agility'], ['sta', 'Stamina'], ['int', 'Intellect'], ['spi', 'Spirit']]) if (+it[k] > 0) line('lc-tt-w', `+${it[k]} ${n}`);
    if (it.token) line('lc-tt-g', 'Tier 1 token: Loren Ravenlock on Mount Hyjal turns it into the set piece for your class and spec.');
    if (it.cls) line('lc-tt-w', 'Classes: ' + [].concat(it.cls).join(', '));
    if (opt.enchant) line('lc-tt-g', opt.enchant);
    const eq = (t) => line('lc-tt-g', 'Equip: ' + t);
    if (+it.hit > 0) eq(`Improves your chance to hit by ${ttPct(it.hit / 10)}%.`);
    if (+it.crit > 0) eq(`Improves your chance to get a critical strike by ${ttPct(it.crit / 14)}%.`);
    if (+it.haste > 0) eq(`Increases your haste rating by ${it.haste}.`);
    if (+it.exp > 0) eq(`Increases your expertise rating by ${it.exp}.`);
    if (+it.sp > 0) eq(`Increases damage and healing done by magical spells and effects by up to ${it.sp}.`);
    if (+it.heal > 0 && +it.heal > (+it.sp || 0)) eq(`Increases healing done by spells and effects by up to ${it.heal}.`);
    if (+it.def > 0) eq(`Increased Defense +${it.def}.`);
    if (+it.dodge > 0) eq(`Increases your chance to dodge an attack by ${ttPct(it.dodge / 14)}%.`);
    if (+it.parry > 0) eq(`Increases your chance to parry an attack by ${ttPct(it.parry / 14)}%.`);
    if (+it.blk > 0) eq(`Increases your chance to block attacks with a shield by ${ttPct(it.blk / 10)}%.`);
    if (+it.blkv > 0) eq(`Increases the block value of your shield by ${it.blkv}.`);
    for (const k in TT_SCHOOL) if (+it[k] > 0) eq(`Increases damage done by ${TT_SCHOOL[k]} spells and effects by up to ${it[k]}.`);
    if (+it.ap > 0) eq(`+${it.ap} Attack Power.`);
    if (+it.rap > 0) eq(`+${it.rap} ranged Attack Power.`);
    if (+it.arp > 0) eq(`Your attacks ignore ${it.arp} of the target's armor.`);
    if (+it.spen > 0) eq(`Decreases the magical resistances of your spell targets by ${it.spen}.`);
    if (+it.mp5 > 0) eq(`Restores ${it.mp5} mana per 5 sec.`);
    if (it.effect || it.has_effect) line('lc-tt-g lc-tt-dim', 'Equip or use: special effect (not counted)');
    if (it.set) line('lc-tt-y lc-tt-gap', it.set);
    if (it.boss) { line('lc-tt-w lc-tt-gap', 'Dropped by: ' + it.boss); if (it.drop) line('lc-tt-w', `Drop Chance: ${it.drop}%`); }
    else if (it.raid && opt.source !== false) line('lc-tt-w lc-tt-gap', 'Source: ' + it.raid);
    if (opt.extra) opt.extra(tt, line);
    return tt;
  }
  // a game-style item icon: dark square, quality border, slot drawing, item level in the corner
  // item icons: one sheet of the classic icons the guild supplied, cell per item id
  const ICON_URL = 'assets/item_icons.webp';
  const ICONS = {"cols":20,"rows":18,"ids":{"871":280,"1263":322,"2099":324,"9533":165,"10136":48,"10268":97,"10455":278,"11122":275,"11662":22,"11822":32,"11832":155,"12103":185,"12545":167,"12587":146,"12590":328,"12640":142,"12653":315,"12927":230,"12936":59,"13098":174,"13170":216,"13285":323,"13340":203,"13345":173,"13349":289,"13938":245,"13965":244,"13967":39,"13968":185,"14112":239,"14136":77,"14152":73,"14153":78,"14794":36,"15062":218,"15063":115,"15065":218,"15283":295,"15411":184,"16675":42,"17064":277,"17067":249,"17068":279,"17075":302,"17078":201,"18048":284,"18102":32,"18202":257,"18203":257,"18204":195,"18205":8,"18289":161,"18296":49,"18306":112,"18316":259,"18372":327,"18404":161,"18405":24,"18407":109,"18497":56,"18534":297,"18686":225,"18695":248,"18720":239,"18727":147,"18813":172,"19107":318,"19120":263,"19289":258,"19315":250,"19323":287,"19325":164,"19491":158,"19812":262,"20220":310,"22150":154,"22253":248,"22267":151,"22268":186,"22269":203,"22321":276,"22339":164,"22342":213,"22383":303,"22384":285,"22403":162,"22408":312,"22433":173,"23199":269,"23203":247,"226772":10,"226773":139,"226774":35,"226775":52,"226776":88,"226777":108,"226778":223,"226788":52,"226790":223,"226793":108,"226794":35,"226826":228,"226827":206,"226828":114,"226829":144,"226830":50,"226831":35,"226885":59,"226911":121,"226929":177,"226930":108,"226931":29,"226933":210,"226935":95,"226936":239,"226969":230,"226971":7,"226972":208,"226973":86,"226975":109,"226976":127,"227001":45,"227003":242,"227005":207,"227008":11,"227017":45,"227018":11,"227019":242,"227021":124,"227022":103,"227023":44,"228162":300,"228165":292,"228166":254,"252483":83,"252484":79,"252486":209,"252605":128,"254067":56,"254087":4,"266151":221,"269027":306,"270225":189,"270275":251,"272393":19,"272395":19,"272396":11,"272397":18,"272403":25,"272406":178,"272408":164,"272411":193,"272414":197,"272427":253,"272430":317,"272432":270,"272437":187,"272438":189,"276632":299,"278202":321,"278203":206,"278204":15,"278205":115,"278206":152,"278207":91,"278208":189,"278209":255,"278210":50,"278211":32,"278212":236,"278213":45,"278214":37,"278215":191,"278216":219,"278217":281,"278218":301,"278219":314,"278220":255,"278221":301,"278222":291,"278223":298,"278224":301,"278226":311,"278227":281,"278228":320,"278229":296,"278236":75,"278237":273,"278238":31,"278239":117,"278240":27,"278247":125,"278248":213,"278250":55,"278251":62,"278253":40,"278254":28,"278255":88,"278256":19,"278257":49,"278258":122,"278259":198,"278260":308,"278263":227,"278264":112,"278266":33,"278267":210,"278268":4,"278269":166,"278270":199,"278271":156,"278272":26,"278273":132,"278274":34,"278275":63,"278277":117,"278278":246,"278280":141,"278294":212,"278295":12,"278296":94,"278297":241,"278298":161,"278299":222,"278300":51,"278301":32,"278302":124,"278303":2,"278304":264,"278305":311,"278306":30,"278307":68,"278308":13,"278309":205,"278310":119,"278311":181,"278312":240,"278313":136,"278314":64,"278315":138,"278316":42,"278317":191,"278318":137,"278319":214,"278320":24,"278321":60,"278322":58,"278323":157,"278389":211,"278390":109,"278392":16,"278393":8,"278394":234,"278395":165,"278405":267,"278407":98,"278409":34,"278410":230,"278412":202,"278413":107,"278414":209,"278416":24,"278417":1,"278418":118,"278419":188,"278420":74,"278421":232,"278422":89,"278424":20,"278425":238,"278426":169,"278427":288,"278428":24,"278429":82,"278430":106,"278431":233,"278432":129,"278433":175,"278434":47,"278435":48,"278436":207,"278438":186,"278439":43,"278440":268,"278442":223,"278443":210,"278445":61,"278446":196,"278447":305,"278449":81,"278450":149,"278451":134,"278452":92,"278453":157,"278454":326,"278455":32,"278456":31,"278457":148,"278458":58,"278459":41,"278460":252,"278463":32,"278464":111,"278473":45,"278474":207,"278475":160,"278477":296,"278478":301,"278480":29,"278481":183,"278486":209,"278487":190,"278488":148,"278495":153,"278496":119,"278497":13,"278498":182,"278499":53,"278500":90,"278501":35,"278502":56,"278503":36,"278504":272,"278505":54,"278508":113,"278509":80,"278510":101,"278511":210,"278513":25,"278514":191,"278519":170,"278520":215,"278522":35,"278524":145,"278526":237,"278537":120,"278538":163,"278539":200,"278540":309,"278541":66,"278542":52,"278544":63,"278545":46,"278546":159,"278547":179,"278548":23,"278549":57,"278550":194,"278551":290,"278552":109,"278553":213,"278555":325,"278607":227,"278611":214,"278614":319,"278615":139,"278616":3,"278656":35,"278657":188,"278658":220,"278659":5,"278660":228,"278661":306,"278662":67,"278663":214,"278664":293,"278665":282,"278666":313,"278667":311,"278668":256,"278669":282,"278670":329,"278671":294,"278913":260,"278914":130,"278916":21,"278918":108,"278919":32,"278920":208,"278921":170,"278924":100,"278927":180,"278928":55,"278929":123,"278930":34,"278931":65,"278932":214,"278933":162,"278934":216,"278935":79,"278936":274,"278937":36,"278938":102,"278939":271,"278941":105,"278942":245,"278943":48,"278945":176,"278946":225,"278947":99,"278951":11,"278957":316,"278958":217,"278959":231,"278960":135,"278961":39,"278962":204,"278963":266,"278964":69,"278965":18,"278966":30,"278967":212,"278968":243,"278969":253,"278971":110,"278975":261,"278977":53,"278978":53,"278980":159,"278981":173,"278985":304,"278988":109,"278991":286,"278992":220,"279047":52,"279482":226,"279484":143,"279485":96,"279486":93,"279487":224,"279488":212,"279489":10,"279490":123,"279491":6,"279492":28,"279493":121,"279494":47,"279495":214,"279496":37,"279497":17,"279498":158,"279499":171,"279503":104,"279511":56,"279512":178,"279513":307,"279514":14,"279515":123,"279516":215,"279517":9,"279518":182,"279519":0,"280057":71,"280205":192,"280206":283,"280207":265,"280208":61,"280210":83,"280211":49,"280213":168,"280450":72,"280451":116,"280452":36,"280454":228,"280455":126,"280872":213,"280875":99,"280876":240,"280877":142,"280878":36,"280879":84,"280882":235,"280883":76,"280887":126,"280889":35,"280894":36,"280896":63,"280897":241,"280898":145,"280900":43,"280902":87,"280903":229,"280904":131,"280919":70,"280921":32,"280923":234,"280924":133,"280925":99,"280926":38,"280927":214,"280928":85,"280929":228,"280930":140,"280953":29,"280954":213,"280955":64,"280956":243,"280957":150,"280959":29,"280961":64,"280962":243,"280963":150,"280992":124,"280993":242,"280994":80,"280996":30,"280998":124,"280999":242,"281000":80,"281002":30,"287033":35,"291869":185,"T1-Head-Harbinger":330,"T1-Head-Sentinel":330,"T1-Head-Warden":330,"T1-Shoulder-Harbinger":238,"T1-Shoulder-Sentinel":238,"T1-Shoulder-Warden":238,"T1-Chest-Harbinger":331,"T1-Chest-Sentinel":331,"T1-Chest-Warden":331,"T1-Feet-Harbinger":39,"T1-Feet-Sentinel":39,"T1-Feet-Warden":39,"T1-Hands-Harbinger":116,"T1-Hands-Sentinel":116,"T1-Hands-Warden":116,"T1-Legs-Harbinger":208,"T1-Legs-Sentinel":208,"T1-Legs-Warden":208,"278940":127,"278556":28,"278608":332,"278678":333,"278925":224,"278944":26,"278970":334,"278972":330,"278976":28,"278979":335,"280212":167,"278411":210,"278506":336,"278408":210,"278461":337,"278507":338,"278448":206,"278441":339,"278444":30,"278476":340,"280209":341,"276786":306,"278655":342,"278915":343,"278917":200,"278922":344,"278923":114,"278926":345,"278956":346,"278973":347,"278974":348,"278986":22,"278990":349,"280573":350}};
  function gameIcon(glyphName, q, ilvl, size = 40, id) {
    const d = document.createElement('span'); d.className = 'lc-gi';
    d.style.setProperty('--q', GAME_Q[q != null ? +q : 1] || '#888'); d.style.width = d.style.height = size + 'px';
    const k = id != null ? ICONS.ids[String(id)] : undefined;
    if (k != null) {
      d.classList.add('lc-gi-img');
      d.style.backgroundImage = `url(${ICON_URL})`;
      d.style.backgroundSize = `${ICONS.cols * size}px ${ICONS.rows * size}px`;
      d.style.backgroundPosition = `${-(k % ICONS.cols) * size}px ${-Math.floor(k / ICONS.cols) * size}px`;
    } else d.appendChild(glyph(glyphName, Math.round(size * 0.55)));
    if (ilvl) { const n = document.createElement('span'); n.className = 'lc-gi-l'; n.textContent = ilvl; d.appendChild(n); }
    return d;
  }
  window.LCM = { S, CLASSES, STATS, STAT, API_KEYS, IGNORED_KEYS, ARMOR_RANK, model, statValue, changeValue, curveValue, curveAt, statCI, itemValue, armorOk, eligible, slotOk, canWield, fit, fitList, splitItem,
    isDarkTheme, classColor, specColor, qualityColor, shortSpec, fmtPct, cssVar, placeholder, statusText, emblem, glyph, specLabel, follow, redrawAll, data, sameRows, sigOf, idOf, unchanged, itemTip, gameIcon, GAME_Q };

  // ---------- calcs ----------
  dash.calc('summary', {
    inputs: ['spec_builds', 'spec_weights'],
    title: 'Headline facts',
    description: 'How many builds were simmed, and which build gains most per point of Strength, Agility and Spell power at its pre-BiS gear.',
    fn: (builds, weights) => {
      const top = (stat) => {
        const rows = weights.filter((r) => r.stat === stat).sort((a, b) => +b.pct_per_point_gear - +a.pct_per_point_gear);
        return rows.length ? rows[0].spec : '';
      };
      return [{ builds: builds.length, iterations: builds.length ? +builds[0].iterations : 0, top_str: top('str'), top_agi: top('agi'), top_sp: top('sp') }];
    },
  });
  dash.calc('agreement', {
    inputs: ['preset_check'],
    title: 'Agreement with the sim developers’ own weights',
    description: 'Share of stat weights within 15% (or 0.1 EP) of the weights the wowsims Forever site ships, and the median gap.',
    fn: (rows) => {
      const usable = rows.filter((r) => +r.preset_ep > 0);
      const gaps = usable.map((r) => Math.abs(+r.sim_ep - +r.preset_ep) / +r.preset_ep);
      const within = usable.filter((r) => Math.abs(+r.sim_ep - +r.preset_ep) <= Math.max(0.15 * +r.preset_ep, 0.1)).length;
      gaps.sort((a, b) => a - b);
      const med = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 0;
      return [{ compared: usable.length, within_15pct: within, share_within: usable.length ? Math.round((100 * within) / usable.length) : 0, median_gap_pct: Math.round(med * 1000) / 10, specs: new Set(usable.map((r) => r.spec)).size }];
    },
  });
  dash.calc('roster', {
    inputs: ['raiders'],
    title: 'Raiders imported',
    description: 'How many raiders are imported, and how many have a DPS build picked.',
    fn: (raiders) => [{ raiders: raiders.length, with_build: raiders.filter((r) => r.build).length }],
  });

  // ---------- tabs ----------
  // the tab bar stays at the top; its height is kept in --lc-hdr so each tab's filters pin just below it
  { const hdr = document.getElementById('top');
    if (hdr && window.ResizeObserver) new ResizeObserver(() => document.documentElement.style.setProperty('--lc-hdr', Math.ceil(hdr.getBoundingClientRect().height) + 'px')).observe(hdr); }
  const TABS = ['loot', 'raiders', 'examples', 'comp', 'stats', 'guide', 'method'];
  const SUBS = ['mix', 'duel', 'weights', 'map'];
  // the four stat views live in one tab; old links to them open it on that view
  function openSub(sub) {
    if (!SUBS.includes(sub)) sub = 'mix';
    S.statsView = sub;
    document.querySelectorAll('.lc-sub').forEach((d) => { d.hidden = d.dataset.sub !== sub; });
    document.querySelectorAll('[data-sub-go]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.subGo === sub)));
  }
  window.LCM.openSub = openSub;
  document.querySelectorAll('[data-sub-go]').forEach((b) => b.addEventListener('click', () => { openSub(b.dataset.subGo); dash.setLink('stats'); }));
  function openTab(id, push) {
    if (SUBS.includes(id)) { openSub(id); id = 'stats'; }
    if (!TABS.includes(id)) id = 'loot';
    document.querySelectorAll('.lc-tabpage').forEach((sec) => { sec.hidden = sec.id !== id; });
    document.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.getAttribute('data-tab') === id)));
    S.tab = id;
    if (push !== false) dash.setLink(id);
  }
  window.LCM.openTab = openTab;
  document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => openTab(b.getAttribute('data-tab'))));
  document.querySelectorAll('[data-goto]').forEach((b) => b.addEventListener('click', () => openTab(b.getAttribute('data-goto'))));
  openTab((location.hash || '').replace('#', '') || 'loot', false);
  // on a narrow screen the settings start folded
  if ((document.querySelector('.lc') || document.body).clientWidth < 960) document.querySelectorAll('.lc-side-box').forEach((d) => { d.open = false; });
  // print: every tab on its own page
  window.addEventListener('beforeprint', () => document.querySelectorAll('.lc-tabpage, .lc-sub').forEach((sec) => { sec.hidden = false; }));
  window.addEventListener('afterprint', () => { openSub(S.statsView); openTab(S.tab || 'loot', false); });

  // ---------- settings (listeners only) ----------
  function bindSeg(attr, key, after, conv) {
    document.querySelectorAll(`[data-${attr}]`).forEach((b) => b.addEventListener('click', () => {
      const v = b.getAttribute(`data-${attr}`);
      S[key] = conv ? conv(v) : v;
      document.querySelectorAll(`[data-${attr}]`).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      after();
    }));
  }
  window.LCM.bindSeg = bindSeg;
  bindSeg('hit', 'hit', redrawAll);
  bindSeg('gear', 'gear', redrawAll);
  bindSeg('armor', 'armor', redrawAll);
  document.querySelectorAll('[data-class]').forEach((b) => b.addEventListener('click', () => {
    // all on: a click picks that class alone; the last one left, clicked again, brings all back; otherwise it toggles
    const c = b.getAttribute('data-class');
    if (S.classes.size === CLASSES.length) { S.classes.clear(); S.classes.add(c); }
    else if (S.classes.has(c)) { if (S.classes.size > 1) S.classes.delete(c); else CLASSES.forEach((x) => S.classes.add(x)); }
    else S.classes.add(c);
    document.querySelectorAll('[data-class]').forEach((x) => x.setAttribute('aria-pressed', String(S.classes.has(x.getAttribute('data-class')))));
    redrawAll();
  }));
  document.querySelectorAll('[data-allclasses]').forEach((b) => b.addEventListener('click', () => {
    CLASSES.forEach((c) => S.classes.add(c));
    document.querySelectorAll('[data-class]').forEach((x) => x.setAttribute('aria-pressed', 'true'));
    redrawAll();
  }));
  const claim = document.getElementById('k-claim');
  if (claim) claim.addEventListener('input', (e) => { S.claim = +e.target.value / 100; redrawAll(); dash.draw('claim-out'); });

  // ---------- header drawings ----------
  dash.draw('claim-out', (el) => { el.textContent = Math.round(S.claim * 100) + '%'; });

  // ---------- settings bar: each chip shows its value; a changed chip is marked and Reset puts all back ----------
  const DEFAULTS = { claim: 0.8, gear: 'gear', hit: 'capped', armor: 'own' };
  function markChanged() {
    const changed = { claim: Math.abs(S.claim - DEFAULTS.claim) > 0.001, gear: S.gear !== DEFAULTS.gear, hit: S.hit !== DEFAULTS.hit, armor: S.armor !== DEFAULTS.armor, classes: S.classes.size < CLASSES.length };
    for (const [k, v] of Object.entries(changed)) { const d = document.getElementById('pop-' + k); if (d) d.classList.toggle('lc-changed', v); }
    const r = document.getElementById('set-reset'); if (r) r.hidden = !Object.values(changed).some(Boolean);
  }
  follow('set-claim', 'set-gear', 'set-hit', 'set-armor', 'set-classes');
  dash.draw('set-claim', (el) => { el.textContent = Math.round(S.claim * 100) + '%'; });
  dash.draw('set-gear', (el) => { el.textContent = S.gear === 'geared' ? 'pre-BiS + 20%' : 'pre-BiS'; });
  dash.draw('set-hit', (el) => { el.textContent = S.hit === 'below_cap' ? 'under the cap' : S.hit === 'capped' ? 'past the cap' : 'as on sim sets'; });
  dash.draw('set-armor', (el) => { el.textContent = S.armor === 'own' ? 'own type' : 'lower allowed'; });
  dash.draw('set-classes', (el) => { el.textContent = S.classes.size === CLASSES.length ? 'all 9' : `${S.classes.size} of 9`; });
  const reset = document.getElementById('set-reset');
  if (reset) reset.addEventListener('click', () => {
    S.claim = DEFAULTS.claim; S.gear = DEFAULTS.gear; S.hit = DEFAULTS.hit; S.armor = DEFAULTS.armor;
    CLASSES.forEach((c) => S.classes.add(c));
    const k = document.getElementById('k-claim'); if (k) k.value = '80';
    [['gear', S.gear], ['hit', S.hit], ['armor', S.armor]].forEach(([a, v]) => document.querySelectorAll(`[data-${a}]`).forEach((x) => x.setAttribute('aria-pressed', String(x.getAttribute(`data-${a}`) === v))));
    document.querySelectorAll('[data-class]').forEach((x) => x.setAttribute('aria-pressed', 'true'));
    redrawAll(); dash.draw('claim-out');
  });
  // one popover open at a time; a click elsewhere closes it
  document.addEventListener('click', (e) => { document.querySelectorAll('.lc-pop[open]').forEach((d) => { if (!d.contains(e.target)) d.open = false; }); });
  // a ? inside a summary explains, it doesn't open or close the fold
  document.querySelectorAll('summary .lc-i, h3 .lc-i').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); b.focus(); }));
  markChanged();
  dash.draw('lead', (el) => {
    const s = dash.data('summary');
    if (s.status !== 'ok' || !s.data || !s.data.length) { el.textContent = s.status === 'error' ? 'The sim results did not load.' : '—'; return; }
    const r = s.data[0];
    el.replaceChildren();
    const t = (x) => el.appendChild(document.createTextNode(x));
    const b = (x, field) => { const e = document.createElement('b'); e.textContent = x; e.setAttribute('data-source', 'summary'); e.setAttribute('data-field', field); e.setAttribute('data-row', '0'); el.appendChild(e); };
    t('Per point at pre-BiS gear, ');
    b(r.top_str, 'top_str'); t(' gains most from Strength, ');
    b(r.top_agi, 'top_agi'); t(' from Agility and ');
    b(r.top_sp, 'top_sp'); t(' from Spell power.');
  });
  const kpi = (src, field, fmt) => (el) => {
    const d = dash.data(src);
    el.classList.toggle('dash-skeleton', d.status === 'loading');
    if (d.status !== 'ok' || !d.data || !d.data.length) { el.textContent = '—'; return; }
    el.textContent = fmt ? fmt(d.data[0][field]) : String(d.data[0][field]);
  };
  dash.draw('kpi-builds', kpi('summary', 'builds'));
  dash.draw('kpi-iter', kpi('summary', 'iterations', (v) => d3.format(',')(v)));
  dash.draw('kpi-agree', kpi('agreement', 'share_within', (v) => v + '%'));
  dash.draw('kpi-raiders', kpi('roster', 'raiders'));
})();
