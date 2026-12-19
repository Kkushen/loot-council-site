// Raiders: import from the LootCouncil addon, match talents to a simmed build, show gear and talents, and rank raiders for a drop.
(function () {
  const L = window.LCM, S = L.S;
  S.rfRole = S.rfRole || 'all'; S.rfArmor = S.rfArmor || 'all'; S.rfSim = S.rfSim || 'all'; S.rfSort = S.rfSort || 'class';
  S.raiderOff = S.raiderOff || new Set();
  S.openRaider = S.openRaider || null;
  S.editSlot = S.editSlot || null;
  L.follow('raiders', 'raider-detail', 'raider-rank');
  const PATH = 'data/team/raiders';
  const LEFT = ['Head', 'Neck', 'Shoulder', 'Back', 'Chest', 'Wrist', 'Hands'];
  const RIGHT = ['Waist', 'Legs', 'Feet', 'Finger1', 'Finger2', 'Trinket1', 'Trinket2'];
  const BOTTOM = ['MainHand', 'OffHand', 'Ranged'];
  // the character pane: weapons under the left column, like the BiS list
  const PANE_LEFT = [...LEFT, ...BOTTOM], PANE_RIGHT = RIGHT;
  const SLOT_LABEL = { Finger1: 'Ring 1', Finger2: 'Ring 2', Trinket1: 'Trinket 1', Trinket2: 'Trinket 2', MainHand: 'Main hand', OffHand: 'Off hand' };
  // slots with a damage enchant in Forever (shoulders only take resistance enchants, so they are left out)
  const ENCHANTABLE = ['Head', 'Back', 'Chest', 'Wrist', 'Hands', 'Legs', 'Feet', 'MainHand'];
  const CLASS_NAME = { WARRIOR: 'Warrior', PALADIN: 'Paladin', HUNTER: 'Hunter', ROGUE: 'Rogue', SHAMAN: 'Shaman', DRUID: 'Druid', PRIEST: 'Priest', MAGE: 'Mage', WARLOCK: 'Warlock' };
  const API_KEYS = L.API_KEYS, IGNORED_KEYS = L.IGNORED_KEYS;
  const STAT_KEYS = L.STATS.map((s) => s.k);
  const TOTAL_KEYS = ['str', 'agi', 'int', 'ap', 'sp', 'hit', 'crit', 'haste', 'exp', 'arp', 'mp5'];
  const parseMaybe = (v) => { if (typeof v === 'string') { try { return JSON.parse(v); } catch (e) { return null; } } return v; };
  const slug = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9_.~:@+-]/g, '_');
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  // ---------- lookups ----------
  let itemCache = null, enchCache = null, treeCache = null;
  function itemsById() {
    const d = L.data('raid_items');
    if (d.status !== 'ok') return null;
    if (!L.sameRows(itemCache, d.data)) itemCache = { src: d.data, sig: L.sigOf(d.data), map: new Map(d.data.map((r) => [String(r.item_id), r])), byName: new Map(d.data.map((r) => [r.name.toLowerCase(), r])) };
    return itemCache;
  }
  function enchantsById() {
    const d = L.data('enchants');
    if (d.status !== 'ok') return new Map();
    if (!L.sameRows(enchCache, d.data)) enchCache = { src: d.data, sig: L.sigOf(d.data), map: new Map(d.data.map((r) => [String(r.enchant_id), r])) };
    return enchCache.map;
  }
  // ---------- sim results: each raider simmed in their own gear, then with candidate items swapped in ----------
  let simIdx = null;
  // tanks and healers are simmed only when ticked; DPS unless unticked
  const isSim = (r) => (r.role === 'Tank' || r.role === 'Healer' ? r.sim === true : r.sim !== false);
  L.isSim = isSim;
  function sims() {
    const d = L.data('raider_sims');
    if (d.status !== 'ok') return null;
    if (L.sameRows(simIdx, d.data)) return simIdx;
    const by = new Map();
    for (const x of d.data) {
      if (!by.has(x.raider)) by.set(x.raider, { base: +x.base_dps, at: x.at, slots: new Map(), items: new Map() });
      const e = by.get(x.raider);
      if (!x.slot) continue;
      if (!e.items.has(String(x.item_id))) e.items.set(String(x.item_id), []);
      e.items.get(String(x.item_id)).push({ slot: x.slot, cur_id: x.cur_id, pct: +x.pct });
      // a tier piece simmed for a token is also found by the piece's own item id
      if (x.piece_id) { const k = String(x.piece_id); if (!e.items.has(k)) e.items.set(k, []); e.items.get(k).push({ slot: x.slot, cur_id: x.cur_id, pct: +x.pct }); }
      if (!e.slots.has(x.slot)) e.slots.set(x.slot, []);
      e.slots.get(x.slot).push({ ...x, pct: +x.pct });
    }
    for (const e of by.values()) for (const l of e.slots.values()) l.sort((a, b) => b.pct - a.pct);
    simIdx = { src: d.data, sig: L.sigOf(d.data), by };
    return simIdx;
  }
  // the best simmed upgrades for one slot, if the slot still holds the item the sim started from
  function simFor(r, slot) {
    const S2 = sims(); if (!S2) return null;
    const e = S2.by.get(r.id); if (!e) return null;
    const l = e.slots.get(slot); if (!l || !l.length) return { e, list: [] };
    const it = r.items[slot];
    if (!it || String(it.id) !== String(l[0].cur_id)) return { e, list: [], stale: true };
    return { e, list: l.filter((x) => x.pct >= 0.3) };
  }
  // a sim of this item in the raider's own gear, if one was run and the slot still holds the item it started from
  function simOfItem(r, id) {
    const S2 = sims(); if (!S2 || id == null || !isSim(r)) return null;
    const e = S2.by.get(r.id); if (!e) return null;
    const l = e.items.get(String(id)); if (!l) return null;
    let best = null;
    for (const x of l) { const cur = r.items[x.slot]; if (cur && String(cur.id) === String(x.cur_id) && (best == null || x.pct > best)) best = x.pct; }
    return best;
  }
  // every raider simmed with one item, best first
  L.simOfItem = (r, id) => simOfItem(r, id);
  L.simBase = (r) => { const S2 = sims(); const e = S2 && S2.by.get(r.id); return e ? e.base : null; };
  L.slotGlyphOf = (slot, row) => slotGlyphOf(slot, row);
  L.simsForItem = (id) => {
    const R = raiders(); if (R.status !== 'ok') return [];
    const out = [];
    for (const r of R.list) { if (S.raiderOff.has(r.id) || !isSim(r)) continue; const p = simOfItem(r, id); if (p != null) out.push({ r, pct: p }); }
    return out.sort((a, b) => b.pct - a.pct);
  };
  L.simStamp = () => sims();


  // ---------- enchants: the slots a build enchants, and the best enchant for a slot ----------
  // The sim's own gear set for each build says which slots it enchants (and with what). Shoulders are left out:
  // in Forever they only take resistance. The best enchant for a slot is the one worth most to the build by its
  // stat weights; where the sim's set uses an effect (Crusader and the like) that effect is the best, since weights can't price it.
  const ENCH_STATS = ['str', 'agi', 'int', 'spi', 'ap', 'rap', 'sp', 'sp_arcane', 'sp_fire', 'sp_frost', 'sp_holy', 'sp_nature', 'sp_shadow', 'mp5', 'haste'];
  const WEAPON_ROWS = ['One-hand', 'Main hand', 'Off hand', 'Two-hand'];
  // Zul'Gurub head and leg enchants: one class each
  const CLASS_ONLY = { 2583: 'Warrior', 2584: 'Paladin', 2585: 'Rogue', 2586: 'Hunter', 2587: 'Shaman', 2588: 'Mage', 2589: 'Warlock', 2590: 'Priest', 2591: 'Druid' };
  let enchIdx = null;
  function enchIndex() {
    const d = L.data('enchants');
    if (d.status !== 'ok') return null;
    if (L.sameRows(enchIdx, d.data)) return enchIdx;
    const rows = d.data.map((r) => ({ ...r, slotSet: new Set(String(r.slots || '').split('|').filter(Boolean)), presets: new Set(String(r.preset_for || '').split('|').filter(Boolean)),
      stats: Object.fromEntries(ENCH_STATS.filter((k) => +r[k] > 0).map((k) => [k, +r[k]])) }));
    const byId = new Map();
    for (const r of rows) { const k = String(r.enchant_id); if (!byId.has(k)) byId.set(k, []); byId.get(k).push(r); }
    const presetSlots = new Map();
    for (const r of rows) for (const p of r.presets) { const [sp, sl] = p.split('@'); if (sl === 'Shoulder') continue; if (!presetSlots.has(sp)) presetSlots.set(sp, new Set()); presetSlots.get(sp).add(sl); }
    enchIdx = { src: d.data, sig: L.sigOf(d.data), rows, byId, presetSlots, best: new Map() };
    return enchIdx;
  }
  function enchantSlots(r, spec) {
    const E = enchIndex();
    const out = new Set((E && spec && E.presetSlots.get(spec.spec)) || ENCHANTABLE);
    // an off-hand that is not a weapon takes no enchant
    if (out.has('OffHand')) { const row = statsOf(r.items.OffHand).row; if (!row || !WEAPON_ROWS.includes(row.slot)) out.delete('OffHand'); }
    for (const s of [...out]) if (!r.items[s]) out.delete(s);
    return out;
  }
  // Arcanum of Rapidity is 1% attack speed: worth nothing to a caster's spells
  const statsFor = (x, spec) => (x.enchant_id === 2543 && spec.role === 'Caster' ? {} : x.stats);
  const valuable = (x, spec) => Object.keys(spec ? statsFor(x, spec) : x.stats).length > 0;
  const enchShort = (x) => (x ? String(x.name).replace(/^Enchant [^-]+ - /, '') : '');
  // one slot: null (takes no enchant), missing, ok, or weak (a better one exists for the build)
  function enchantAdvice(r, spec, slot) {
    if (!spec) return null;
    const it = r.items[slot];
    if (!it || !enchantSlots(r, spec).has(slot)) return null;
    const id = +it.enchant > 0 ? String(it.enchant) : '';
    if (!id) return { state: 'missing' };
    const E = enchIndex();
    const curRows = E ? E.byId.get(id) || [] : [];
    const cur = curRows.find((x) => x.slotSet.has(slot)) || curRows[0] || null;
    if (!E || !spec || !cur) return { state: 'ok', cur };
    const row = statsOf(it).row;
    const twoH = slot === 'MainHand' && (row ? row.slot === 'Two-hand' : spec.mh_hand === 'Two-hand');
    // what counts as available: an enchant the sim's sets use, or one someone in the roster wears
    const R = raiders();
    if (E.bestRoster !== R) {
      E.bestRoster = R; E.best.clear(); E.worn = new Set();
      for (const rr of R.list || []) for (const x of Object.values(rr.items)) if (+x.enchant > 0) E.worn.add(String(x.enchant));
    }
    const key = `${spec.spec}|${slot}|${twoH}|${S.gear}|${S.hit}`;
    let b = E.best.get(key);
    if (!b) {
      const fits = (x) => x.slotSet.has(slot) && (slot !== 'MainHand' || !!x.two_hand === twoH) && !(slot === 'MainHand' && x.off_hand_only);
      const avail = (x) => (x.presets.size > 0 || E.worn.has(String(x.enchant_id))) && (!CLASS_ONLY[x.enchant_id] || CLASS_ONLY[x.enchant_id] === spec.class);
      const preset = E.rows.find((x) => x.presets.has(`${spec.spec}@${slot}`) && fits(x));
      // an effect the sim's set picked (Crusader, a scope, Holy Power gloves) can't be priced by weights: it is the best;
      // run speed on boots is a comfort pick, not damage, so there the best is found by stats
      if (preset && !valuable(preset, spec) && !/speed/i.test(preset.name)) b = { best: preset, fixed: true };
      else {
        let best = null, bv = -Infinity;
        for (const x of E.rows) {
          if (!fits(x) || !avail(x) || !valuable(x, spec)) continue;
          const v = L.itemValue(spec, statsFor(x, spec));
          if (v > bv) { bv = v; best = x; }
        }
        b = { best, bv };
      }
      E.best.set(key, b);
    }
    if (b.fixed) return cur.enchant_id === b.best.enchant_id ? { state: 'ok', cur } : { state: 'weak', cur, best: b.best };
    // an effect enchant (spell power to one school, run speed, ...) has no stats to compare: left alone
    if (!valuable(cur, spec) || !b.best) return { state: 'ok', cur };
    const cv = L.itemValue(spec, statsFor(cur, spec));
    if (b.bv - cv >= 0.1 && cv < 0.9 * b.bv) return { state: 'weak', cur, best: b.best, cv, bv: b.bv };
    return { state: 'ok', cur, cv, bv: b.bv };
  }
  function enchantSummary(r, spec) {
    const slots = [...enchantSlots(r, spec)];
    const adv = slots.map((s) => [s, enchantAdvice(r, spec, s)]).filter((x) => x[1]);
    return { total: adv.length, done: adv.filter((x) => x[1].state !== 'missing').length, missing: adv.filter((x) => x[1].state === 'missing').map((x) => x[0]), weak: adv.filter((x) => x[1].state === 'weak').map((x) => x[0]) };
  }
  L.enchantAdvice = enchantAdvice;
  // changes whenever the roster's data (or the model) changes: lets other tabs keep their results until then
  L.rosterStamp = () => raiders();

  function classTrees(cls) {
    const d = L.data('talent_trees');
    if (d.status !== 'ok') return null;
    if (!L.sameRows(treeCache, d.data)) {
      const by = {};
      for (const r of d.data) {
        const c = (by[r.class] = by[r.class] || []);
        const t = (c[+r.tree_idx] = c[+r.tree_idx] || { name: r.tree, talents: [] });
        t.talents[+r.pos] = { name: r.talent, row: +r.row, col: +r.col, max: +r.max_rank };
      }
      treeCache = { src: d.data, sig: L.sigOf(d.data), by };
    }
    return treeCache.by[cls] || null;
  }
  const guessMemo = new Map();
  // the roster is parsed once per change of the raiders' data (or of the model), not once per call
  let rosterCache = null;
  const rosterSig = (rows) => rows.map((r) => `${r.id}:${(r.items || '').length}:${(r.bonuses || '').length}:${(r.talents || '').length}:${r.build}:${r.build_manual ? 1 : 0}:${r.edited || ''}:${r.scanned || ''}:${r.sim}:${r.role || ''}`).join('|');
  function raiders() {
    const d = L.data('raiders');
    if (d.status !== 'ok') return { status: d.status, list: [] };
    const mm = L.model();
    if (rosterCache && rosterCache.src === d.data && rosterCache.m === mm) return rosterCache.val;
    const sig = rosterSig(d.data);
    if (rosterCache && rosterCache.sig === sig && rosterCache.m === mm) { rosterCache.src = d.data; return rosterCache.val; }
    const list = d.data.map((r) => ({ ...r, items: parseMaybe(r.items) || {}, imported_items: parseMaybe(r.imported_items) || {}, talents: parseMaybe(r.talents) || null, bonuses: parseMaybe(r.bonuses) || [] }))
      .sort((a, b) => String(a.name).localeCompare(String(b.name)));
    // raiders saved without talents get their build re-guessed from gear, so a better guess reaches old imports too
    const m = L.model();
    if (m.status === 'ok') for (const r of list) {
      if (r.role === 'Tank' || r.role === 'Healer') { r.build = ''; continue; }
      if (r.talents || r.build_manual) continue;
      const key = r.id + '|' + (r.scanned || '') + '|' + m.specs.length;
      if (!guessMemo.has(key)) guessMemo.set(key, guessFromGear(r, m));
      r.build = guessMemo.get(key);
    }
    const val = { status: 'ok', list };
    rosterCache = { src: d.data, sig, m: mm, val };
    return val;
  }

  // ---------- item stats ----------
  const statsMemo = new WeakMap();
  function statsOf(entry) {
    if (!entry) return { stats: {}, unknown: [] };
    const idx = itemsById();
    const hit = typeof entry === 'object' ? statsMemo.get(entry) : null;
    if (hit && hit.idx === idx) return hit.val;
    const val = statsOfRaw(entry, idx);
    if (typeof entry === 'object') statsMemo.set(entry, { idx, val });
    return val;
  }
  function statsOfRaw(entry, idx) {
    const row = idx && entry.id != null ? idx.map.get(String(entry.id)) : null;
    const out = {}, unknown = [];
    if (row) {
      for (const k of STAT_KEYS) if (+row[k] > 0 && !L.STAT[k].weapon) out[k] = +row[k];
      const w = +row.mh_dps || +row.oh_dps || +row.rng_dps;
      if (w > 0) out.wdps = w;
      return { stats: out, unknown, row, from: 'db' };
    }
    const raw = parseMaybe(entry.stats) || {};
    for (const [k, v] of Object.entries(raw)) {
      const m = API_KEYS[k];
      if (m) out[m] = (out[m] || 0) + +v; else if (!IGNORED_KEYS.has(k)) unknown.push(k);
    }
    return { stats: out, unknown, from: 'game' };
  }
  // a raider's hit and expertise rating from gear (and hit from set bonuses they entered)
  const ratingMemo = new WeakMap();
  function gearRating(r, k) {
    const idx = itemsById();
    let mm = ratingMemo.get(r);
    if (!mm || mm.idx !== idx) { mm = { idx }; ratingMemo.set(r, mm); }
    if (!(k in mm)) mm[k] = gearRatingRaw(r, k);
    return mm[k];
  }
  function gearRatingRaw(r, k) {
    let h = 0;
    for (const it of Object.values(r.items)) h += statsOf(it).stats[k] || 0;
    if (k === 'hit') for (const b of r.bonuses || []) { const st = bonusStat(b); if (st.k === 'hit') h += b.amount * st.per; }
    return h;
  }
  const offsets = (r, spec) => ({ hit: gearRating(r, 'hit') - (spec.hit_rating_at_gear || 0), exp: gearRating(r, 'exp') - (spec.exp_rating_at_gear || 0) });
  L.raiderOffsets = (r, spec) => offsets(r, spec);
  function valueAs(spec, stats, raiderSlot, start) {
    const s = { ...stats };
    const w = s.wdps || s.mh_dps || s.oh_dps || s.rng_dps || 0;
    delete s.wdps; delete s.mh_dps; delete s.oh_dps; delete s.rng_dps;
    if (w > 0) {
      if (raiderSlot === 'MainHand') s.mh_dps = w;
      else if (raiderSlot === 'OffHand') s.oh_dps = w;
      else if (raiderSlot === 'Ranged') s.rng_dps = w;
    }
    return L.itemValue(spec, s, start);
  }
  function replaceOptions(dropSlot, spec) {
    switch (dropSlot) {
      case 'Finger': return [['Finger1'], ['Finger2']];
      case 'Trinket': return [['Trinket1'], ['Trinket2']];
      case 'Two-hand': return [['MainHand', 'OffHand']];
      case 'One-hand': return spec && spec.oh_kind === 'Weapon' ? [['MainHand'], ['OffHand']] : [['MainHand']];
      case 'Main hand': return [['MainHand']];
      case 'Off hand': case 'Held in off hand': return [['OffHand']];
      case 'Ranged': return [['Ranged']];
      default: return [[dropSlot]];
    }
  }

  // ---------- talents: match a raider to the nearest simmed build ----------
  function decode(str, trees) { // a sim talent string ("0503-05..-") as rank arrays per tree
    const parts = String(str || '').split('-');
    return trees.map((t, i) => t.talents.map((_, j) => +((parts[i] || '')[j] || 0)));
  }
  function raiderRanks(r, trees) {
    if (!Array.isArray(r.talents) || !trees) return null;
    const out = trees.map((t) => t.talents.map(() => 0));
    r.talents.forEach((rt, i) => {
      let ti = trees.findIndex((t) => t.name.toLowerCase() === String(rt.name || '').toLowerCase());
      if (ti < 0) ti = i;
      if (!out[ti]) return;
      const digits = String(rt.ranks || '');
      for (let j = 0; j < out[ti].length; j++) out[ti][j] = +(digits[j] || 0);
    });
    return out;
  }
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const mainTree = (ranks) => { const p = ranks.map(sum); return p.indexOf(Math.max(...p)); };
  function matchBuild(r, m) {
    const trees = classTrees(r.class);
    const ranks = raiderRanks(r, trees);
    const builds = m.specs.filter((s) => s.class === r.class);
    if (!ranks || !builds.length) return null;
    const split = ranks.map(sum);
    if (!sum(split)) return null;
    const mt = mainTree(ranks);
    const twoHand = (() => { const mh = r.items && r.items.MainHand ? statsOf(r.items.MainHand).row : null; return mh ? mh.slot === 'Two-hand' : null; })();
    const scored = builds.map((b) => {
      const br = decode(b.talents, trees);
      let diff = 0;
      br.forEach((t, i) => t.forEach((v, j) => { diff += Math.abs(v - ranks[i][j]); }));
      const weaponMiss = twoHand == null ? 0 : (twoHand ? b.weapon_setup !== 'Two-hand' : b.weapon_setup === 'Two-hand') ? 1 : 0;
      return { b, br, diff, same: mainTree(br) === mt, weaponMiss };
    }).sort((a, b) => (b.same - a.same) || (a.diff + a.weaponMiss * 3) - (b.diff + b.weaponMiss * 3));
    const best = scored[0];
    const res = { trees, ranks, split, mainTree: mt, mainName: trees[mt] ? trees[mt].name : '', best, scored };
    res.build = best.same ? best.b.spec : '';
    return res;
  }
  // No talents: tell tanks and healers by their gear, melee from casters by the main hand, then take the
  // build whose stat priorities the worn gear fits best. Returns '' for a tank or healer.
  function guessFromGear(r, m) {
    const builds = m.specs.filter((s) => s.class === r.class);
    if (!builds.length) return '';
    const hint = String(r.spec_hint || '').toLowerCase();
    if (/holy|protection|restoration|discipline|guardian/.test(hint)) return '';
    const raw = {};
    for (const it of Object.values(r.items || {})) for (const [k, v] of Object.entries((it && parseMaybe(it.stats)) || {})) raw[k] = (raw[k] || 0) + (+v || 0);
    const heal = raw.ITEM_MOD_SPELL_HEALING_DONE_SHORT || 0, dmg = (raw.ITEM_MOD_SPELL_POWER_SHORT || 0) + (raw.ITEM_MOD_SPELL_DAMAGE_DONE_SHORT || 0);
    if (heal > 60 && heal > dmg) return ''; // healing gear
    if ((raw.ITEM_MOD_DEFENSE_SKILL_RATING_SHORT || 0) >= 40) return ''; // tank gear
    const ohRaw = (r.items.OffHand && parseMaybe(r.items.OffHand.stats)) || {};
    if ((r.class === 'Warrior' || r.class === 'Paladin') && (+ohRaw.RESISTANCE0_NAME || 0) > 1000) return ''; // a shield on a warrior or paladin
    // a spec name from the game decides, but not when it is only the class name
    if (hint && hint !== String(r.class).toLowerCase()) {
      const hits = builds.filter((b) => b.spec.toLowerCase().includes(hint.split(' ')[0]));
      if (hits.length === 1) return hits[0].spec;
    }
    // a real melee weapon without spell power in the main hand means a melee spec
    const mh = (r.items.MainHand && parseMaybe(r.items.MainHand.stats)) || {}, oh = (r.items.OffHand && parseMaybe(r.items.OffHand.stats)) || {};
    const melee = (+mh.ITEM_MOD_DAMAGE_PER_SECOND_SHORT || 0) > 0 && !(+mh.ITEM_MOD_SPELL_POWER_SHORT || +mh.ITEM_MOD_SPELL_DAMAGE_DONE_SHORT);
    let pool = builds.filter((b) => (b.role === 'Caster') === !melee);
    if (!pool.length) pool = builds;
    if (melee) { const setup = (+oh.ITEM_MOD_DAMAGE_PER_SECOND_SHORT || 0) > 0 ? 'Dual wield' : 'Two-hand'; const same = pool.filter((b) => b.weapon_setup === setup); if (same.length) pool = same; }
    // the build the worn stats suit best
    const worn = {};
    for (const it of Object.values(r.items || {})) { const st = statsOf(it).stats; for (const k in st) if (L.STAT[k]) worn[k] = (worn[k] || 0) + st[k]; }
    return pool.map((b) => ({ b, f: L.fit(b, worn, m.costs) })).sort((a, b) => b.f - a.f)[0].b.spec;
  }

  L.guessFromGear = guessFromGear;

  // ---------- saving ----------
  async function saveRow(id, row) {
    try { const db = await claude.use('db'); await db.doc(`${PATH}/${id}`).set(row); S.saveMsg = ''; }
    catch (e) { S.saveMsg = 'That wasn’t saved: only editors of this page can change raiders.'; }
    dash.draw('import-status');
  }
  async function deleteRow(id) {
    try { const db = await claude.use('db'); await db.doc(`${PATH}/${id}`).delete(); S.saveMsg = ''; }
    catch (e) { S.saveMsg = 'That wasn’t deleted: only editors of this page can change raiders.'; }
    dash.draw('import-status');
  }
  function plainRow(r) {
    const { id, ...rest } = r;
    return { ...rest, items: JSON.stringify(r.items || {}), imported_items: JSON.stringify(r.imported_items || {}), talents: r.talents ? JSON.stringify(r.talents) : '', bonuses: JSON.stringify(r.bonuses || []) };
  }

  // ---------- import ----------
  async function runImport() {
    const box = document.getElementById('r-import');
    const text = box ? box.value.trim() : '';
    const m = L.model();
    if (!text) { S.importMsg = 'Paste the text from /lc export first.'; dash.draw('import-status'); return; }
    let data;
    try { data = JSON.parse(text.replace(/^LC1:/, '')); } catch (e) { S.importMsg = 'That text isn’t a LootCouncil export. Copy it again with /lc export.'; dash.draw('import-status'); return; }
    const chars = Array.isArray(data.chars) ? data.chars : [];
    const scannerGuild = data.scanner && data.scanner.guild ? data.scanner.guild : '';
    if (!chars.length) { S.importMsg = 'The export has no characters. Scan with /lc scan first.'; dash.draw('import-status'); return; }
    const existing = new Map(raiders().list.map((r) => [r.id, r]));
    let n = 0, matched = 0, skipped = 0; const unknownKeys = new Set();
    for (const c of chars) {
      if (!c || !c.name) continue;
      const items = {};
      for (const it of c.items || []) {
        if (!it || !it.slot) continue;
        items[it.slot] = { id: it.id, name: it.name || '', ilvl: it.ilvl || null, q: it.q != null ? it.q : null, enchant: it.enchant || 0, stats: Array.isArray(it.stats) ? {} : (it.stats || {}) };
        statsOf(items[it.slot]).unknown.forEach((k) => unknownKeys.add(k));
      }
      const id = slug(`${c.name}-${c.realm || ''}`);
      const old = existing.get(id);
      const row = {
        name: c.name, realm: c.realm || '', class: CLASS_NAME[String(c.class || '').toUpperCase()] || c.class || '', level: c.level || null,
        guild: c.guild || '', rank: c.rank || '', spec_hint: c.spec || '', scanned: c.scanned || null, imported_at: new Date().toISOString(),
        items, imported_items: items, edited: false, talents: Array.isArray(c.talents) ? c.talents : (old && old.talents) || null,
        build_manual: !!(old && old.build_manual), scanner_guild: scannerGuild || (old && old.scanner_guild) || '', bonuses: (old && old.bonuses) || [],
      };
      if (row.build_manual) row.build = old.build;
      else if (m.status === 'ok') {
        const mt = matchBuild(row, m);
        if (mt) { row.build = mt.build; matched++; } else row.build = guessFromGear({ ...row, spec_hint: c.spec }, m);
      } else row.build = old && old.build ? old.build : '';
      // tanks and healers: talents in a tree with no DPS build are left out
      if (m.status === 'ok' && !row.build_manual && !m.by[row.build]) { skipped++; if (row.talents) matched = Math.max(0, matched - 1); if (old) await deleteRow(id); continue; }
      await saveRow(id, plainRow(row));
      n++;
    }
    S.importMsg = `Imported ${n} raider${n === 1 ? '' : 's'}${matched ? `, ${matched} matched by talents` : ''}${skipped ? `; ${skipped} tank${skipped === 1 ? '' : 's'} or healer${skipped === 1 ? '' : 's'} left out` : ''}.` + (unknownKeys.size ? ` Stats the explorer doesn’t know yet were ignored: ${[...unknownKeys].join(', ')}.` : '');
    dash.draw('import-status');
  }
  const btn = document.getElementById('r-import-btn');
  if (btn) btn.addEventListener('click', runImport);
  // clear every raider: a second button confirms
  const clr = document.getElementById('r-clear'), yes = document.getElementById('r-clear-yes');
  if (clr && yes) {
    clr.addEventListener('click', () => { yes.hidden = !yes.hidden; });
    yes.addEventListener('click', async () => {
      yes.hidden = true;
      const R = raiders(); if (R.status !== 'ok') return;
      for (const r of R.list) await deleteRow(r.id);
      S.openRaider = null; S.editSlot = null; dash.draw('raiders'); dash.draw('raider-detail'); S.importMsg = `Cleared ${R.list.length} raider${R.list.length === 1 ? '' : 's'}.`;
      dash.draw('import-status');
    });
  }
  dash.draw('import-status', (e) => {
    e.textContent = [S.importMsg || '', S.saveMsg || ''].filter(Boolean).join(' ');
  });

  // ---------- roster ----------
  // Guild line: a raider from another guild than the scanner's shows that guild in red; a guildmate shows their rank in green.
  function guildLine(r, extra) {
    const line = el('div', 'lc-gline');
    line.appendChild(document.createTextNode(r.class + ' · '));
    const other = r.scanner_guild && r.guild !== r.scanner_guild;
    if (other || !r.scanner_guild) {
      const g = el('span', other ? 'lc-guild-out' : null, r.guild ? `<${r.guild}>` : other ? 'no guild' : '');
      line.appendChild(g);
      if (!other && r.rank) line.appendChild(el('span', null, ' · ' + r.rank));
    } else line.appendChild(el('span', 'lc-rank-in', r.rank || 'guild member'));
    if (extra) line.appendChild(document.createTextNode(extra));
    return line;
  }
  function avgIlvl(r) { const v = Object.values(r.items).map((x) => +x.ilvl).filter((x) => x > 0); return v.length ? Math.round(d3.mean(v)) : null; }
  function splitBar(split, cls) {
    const bar = el('div', 'lc-split'); const total = sum(split) || 1;
    const base = d3.hsl(L.classColor(cls));
    split.forEach((p, i) => { const s = el('i'); const h = d3.hsl(base); h.l = Math.max(0.2, Math.min(0.8, h.l + (i - 1) * 0.16)); s.style.width = (100 * p / total) + '%'; s.style.background = h.formatHex(); bar.appendChild(s); });
    return bar;
  }
  // ---------- roster: a sidebar list; the selected raider's panel is always open on the right ----------
  const ARMOR_OF = { Warrior: 'Plate', Paladin: 'Plate', Hunter: 'Mail', Shaman: 'Mail', Rogue: 'Leather', Druid: 'Leather', Priest: 'Cloth', Mage: 'Cloth', Warlock: 'Cloth' };
  const ARMOR_ORDER = ['Plate', 'Mail', 'Leather', 'Cloth'], ROLE_ORDER = ['Tank', 'Healer', 'Melee', 'Ranged', 'Caster', ''];
  const ROLE_NAME = { Tank: 'Tanks', Healer: 'Healers', Melee: 'Melee', Ranged: 'Ranged', Caster: 'Casters', '': 'No build' };
  const roleOf = (r, m) => (r.role === 'Tank' || r.role === 'Healer' ? r.role : m.by[r.build] ? m.by[r.build].role : '');
  const dpsOf = (r) => { const si = sims(); const e = si && si.by.get(r.id); return e ? e.base : 0; };
  const specText = (r, m) => { const spec = m.by[r.build]; return r.role === 'Tank' || r.role === 'Healer' ? `${r.spec_hint || ''} ${r.role}`.trim() : spec ? L.shortSpec(spec.spec) : 'no build'; };
  // every raider on the roster with a DPS build or a tank/healer role, and the ones the filters keep, in the chosen order
  function rosterLists(m, R) {
    const all = R.list.slice();
    const keep = (r, cls) => (S.rfRole === 'all' || roleOf(r, m) === S.rfRole) && (S.rfArmor === 'all' || ARMOR_OF[r.class] === S.rfArmor)
      && (S.rfSim === 'all' || (S.rfSim === 'yes') === isSim(r)) && (!cls || !S.rfClass || r.class === S.rfClass);
    const pre = all.filter((r) => keep(r, false));
    const list = all.filter((r) => keep(r, true)).sort((a, b) => {
      const byClass = L.CLASSES.indexOf(a.class) - L.CLASSES.indexOf(b.class) || a.name.localeCompare(b.name);
      if (S.rfSort === 'dps') return dpsOf(b) - dpsOf(a) || byClass;
      if (S.rfSort === 'ilvl') return (avgIlvl(b) || 0) - (avgIlvl(a) || 0) || byClass;
      if (S.rfSort === 'armor') return ARMOR_ORDER.indexOf(ARMOR_OF[a.class]) - ARMOR_ORDER.indexOf(ARMOR_OF[b.class]) || byClass;
      if (S.rfSort === 'role') return ROLE_ORDER.indexOf(roleOf(a, m)) - ROLE_ORDER.indexOf(roleOf(b, m)) || byClass;
      return byClass;
    });
    return { all, pre, list };
  }
  // the raider whose panel is shown: the one picked, or the first on the list
  function current(m, R) {
    const { list } = rosterLists(m, R);
    return R.list.find((x) => x.id === S.openRaider && list.some((y) => y.id === x.id)) || list[0] || null;
  }
  function pick(id) { S.openRaider = id; S.editSlot = null; dash.draw('raiders'); dash.draw('raider-detail'); }
  dash.draw('raiders', (box) => {
    const m = L.model(); const R = raiders();
    if (m.status === 'ok' && R.status === 'ok' && L.unchanged(box, [L.idOf(R), L.idOf(m), L.idOf(sims()), S.rfRole, S.rfArmor, S.rfSim, S.rfSort, S.rfClass, S.openRaider, S.rView, [...(S.raiderOff || [])].join(','), L.idOf(L.data('bis').data)].join('|'))) return;
    box.replaceChildren();
    if (m.status !== 'ok' || R.status !== 'ok') { L.placeholder(box, R.status === 'error' ? 'Raiders did not load.' : '—'); return; }
    const { all, pre, list } = rosterLists(m, R);
    if (!all.length) { L.placeholder(box, 'No raiders yet. In game: /lc scan, then /lc export, and paste the text with Import.'); return; }
    const sel = current(m, R);
    // head: how many shown, and a class filter as icons with counts
    const head = el('div', 'lc-rside-h');
    const top1 = el('div', 'lc-rside-top');
    top1.appendChild(el('span', 'lc-rshown', `${list.length} of ${all.length} raiders`));
    const srt = document.createElement('select'); srt.className = 'dash-select lc-rsort'; srt.setAttribute('aria-label', 'Sort the raiders');
    [['class', 'By class'], ['armor', 'By armor'], ['role', 'By role'], ['dps', 'By DPS'], ['ilvl', 'By item level']].forEach(([v, t]) => srt.appendChild(new Option(t, v)));
    srt.value = S.rfSort;
    srt.addEventListener('change', () => { S.rfSort = srt.value; dash.draw('raiders'); });
    top1.appendChild(srt);
    head.appendChild(top1);
    const cls = el('div', 'lc-rclasses');
    for (const c of L.CLASSES) {
      const n = pre.filter((r) => r.class === c).length; if (!n) continue;
      const chip = el('button', 'lc-rcount' + (S.rfClass === c ? ' lc-on' : S.rfClass ? ' lc-dim' : '')); chip.type = 'button';
      chip.style.setProperty('--cc', L.classColor(c));
      chip.append(L.emblem(c, 18), el('b', null, String(n)));
      chip.title = S.rfClass === c ? 'Show every class' : `Only ${c}s`;
      chip.setAttribute('aria-pressed', String(S.rfClass === c));
      chip.addEventListener('click', () => { S.rfClass = S.rfClass === c ? null : c; dash.draw('raiders'); dash.draw('raider-detail'); });
      cls.appendChild(chip);
    }
    head.appendChild(cls);
    box.appendChild(head);
    if (!list.length) { box.appendChild(el('div', 'lc-hint lc-rnone', 'Nobody matches the filters.')); return; }
    // the value on the right: DPS, or the share of BiS while the BiS view is open
    const bisMode = S.rView === 'bis' && L.bisFor;
    const valOf = (r) => { if (bisMode) { const b = L.bisFor(r), d = dpsOf(r); return b && d ? d / b.dps : 0; } return dpsOf(r); };
    const top = Math.max(1e-9, ...list.map(valOf));
    const groupOf = (r) => (S.rfSort === 'class' ? r.class : S.rfSort === 'armor' ? ARMOR_OF[r.class] : S.rfSort === 'role' ? ROLE_NAME[roleOf(r, m)] : null);
    const ul = el('div', 'lc-rlist'); ul.setAttribute('role', 'listbox'); ul.setAttribute('aria-label', 'Raiders');
    let lastGroup = null, rank = 0;
    for (const r of list) {
      const g = groupOf(r);
      if (g != null && g !== lastGroup) { const gh = el('div', 'lc-rgrp', g); if (S.rfSort === 'class') gh.style.setProperty('--cc', L.classColor(r.class)); ul.appendChild(gh); lastGroup = g; }
      const v = valOf(r);
      const row = el('button', 'lc-rrow' + (sel && sel.id === r.id ? ' lc-on' : '') + (isSim(r) ? '' : ' lc-nosim') + (S.raiderOff.has(r.id) ? ' lc-off' : ''));
      row.type = 'button'; row.setAttribute('role', 'option'); row.setAttribute('aria-selected', String(!!(sel && sel.id === r.id)));
      row.style.setProperty('--cc', L.classColor(r.class));
      const body = el('span', 'lc-rrow-t');
      const nm = el('span', 'lc-rrow-n', r.name);
      const sub = el('span', 'lc-rrow-s', specText(r, m));
      const il = avgIlvl(r); if (il) sub.appendChild(el('span', 'lc-rrow-il', ` · ${il}`));
      body.append(nm, sub);
      const val = el('span', 'lc-rrow-v' + (v ? '' : ' lc-na'), v ? (bisMode ? Math.round(100 * v) + '%' : String(Math.round(v))) : '–');
      const bar = el('i', 'lc-rrow-bar'); bar.style.width = (v ? (100 * v) / top : 0) + '%';
      if (S.rfSort === 'dps' && v) { rank += 1; row.appendChild(el('span', 'lc-rrow-pos', String(rank))); }
      row.append(L.emblem(r.class, 22), body, val, bar);
      row.title = v ? (bisMode ? `${r.name}: ${Math.round(100 * v)}% of their spec's BiS DPS` : `${r.name}: ${Math.round(v)} DPS simmed in their own gear`) : `${r.name}: ${isSim(r) ? 'no sim yet' : 'not simmed'}`;
      row.addEventListener('click', () => pick(r.id));
      ul.appendChild(row);
    }
    box.appendChild(ul);
    // arrow keys move through the list
    ul.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const i = list.findIndex((x) => sel && x.id === sel.id), j = Math.max(0, Math.min(list.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)));
      if (list[j]) { pick(list[j].id); requestAnimationFrame(() => { const b = document.querySelector('.lc-rrow.lc-on'); if (b) b.focus(); }); }
    });
  });
  // filters: compact selects in the toolbar
  document.querySelectorAll('[data-rsel]').forEach((s) => s.addEventListener('change', () => { S[s.dataset.rsel] = s.value; dash.draw('raiders'); dash.draw('raider-detail'); }));

  // ---------- stats under the weapons: totals from gear, enchants and set bonuses; hit and expertise against
  // what this build needs from gear to stop missing (and being dodged) against a level 63 boss ----------
  function statStrip(r, spec, ench) {
    const tot = {};
    for (const s of [...LEFT, ...RIGHT, ...BOTTOM]) {
      const it = r.items[s]; if (!it) continue;
      const st = statsOf(it).stats; for (const k in st) if (+st[k]) tot[k] = (tot[k] || 0) + +st[k];
      const en = +it.enchant > 0 ? ench.get(String(it.enchant)) : null;
      if (en) for (const k of TOTAL_KEYS) if (+en[k] > 0) tot[k] = (tot[k] || 0) + +en[k];
    }
    for (const b of r.bonuses || []) { const st = bonusStat(b); if (st && st.k) tot[st.k] = (tot[st.k] || 0) + b.amount * st.per; }
    const wrap = el('div', 'lc-dollstats');
    const role = spec ? spec.role : null;
    const pct = (v) => (Math.round(v * 10) / 10).toFixed(1);
    const capped = (label, have, need, tip, cap2) => {
      const c = el('div', 'lc-ds lc-ds-cap');
      const ok = have >= need - 0.05;
      c.classList.add(ok ? 'lc-ds-ok' : 'lc-ds-low');
      const top = el('div', 'lc-ds-top');
      const v = el('span', 'lc-ds-v'); v.append(el('b', null, pct(have)), el('span', 'lc-ds-of', ` / ${pct(need)}%`));
      top.append(el('span', 'lc-ds-l', label), v);
      const bar = el('div', 'lc-ds-bar'); const fill = el('span'); fill.style.width = Math.min(100, (100 * have) / (need || 1)) + '%'; bar.appendChild(fill);
      const note = el('div', 'lc-ds-n', ok ? (have - need > 0.15 ? `capped · ${pct(have - need)}% over` : 'capped') : `${pct(need - have)}% short`);
      if (cap2) note.textContent += ` · white hits ${pct(cap2)}%`;
      c.append(top, bar, note); c.title = tip;
      return c;
    };
    const plain = (label, v, sub) => { const c = el('div', 'lc-ds'); const top = el('div', 'lc-ds-top'); top.append(el('span', 'lc-ds-l', label), el('b', 'lc-ds-v', v)); c.appendChild(top); if (sub) c.appendChild(el('div', 'lc-ds-n', sub)); return c; };
    if (spec && spec.hit_cap_rating != null) {
      const total = role === 'Caster' ? 17 : 8, talents = Math.max(0, total - spec.hit_cap_rating / 10);
      const dw = spec.weapon_setup === 'Dual wield' && spec.hit_cap2_rating ? spec.hit_cap2_rating / 10 : null;
      wrap.appendChild(capped('Hit', (tot.hit || 0) / 10, spec.hit_cap_rating / 10,
        `${role === 'Caster' ? 'Spells' : 'Special attacks'} miss ${total}% against a level 63 boss.${talents > 0.2 ? ` This build's talents cover ${pct(talents)}%,` : ''} so ${pct(spec.hit_cap_rating / 10)}% has to come from gear.`, dw));
    } else wrap.appendChild(plain('Hit', pct((tot.hit || 0) / 10) + '%'));
    if (spec && spec.exp_cap_rating != null && role !== 'Caster')
      wrap.appendChild(capped('Expertise', (tot.exp || 0) / 10, spec.exp_cap_rating / 10, `Attacks from behind are still dodged by a level 63 boss. This build needs ${pct(spec.exp_cap_rating / 10)}% expertise from gear to stop that.`));
    wrap.appendChild(plain('Crit', pct((tot.crit || 0) / 14) + '%', 'from gear'));
    const add = (k, label) => { if (tot[k] > 0) wrap.appendChild(plain(label, String(Math.round(tot[k])))); };
    if (role === 'Caster') { add('sp', 'Spell power'); add('int', 'Intellect'); add('haste', 'Haste'); add('spen', 'Spell pen'); add('mp5', 'MP5'); }
    else if (role === 'Ranged') { if (tot.ap || tot.rap) wrap.appendChild(plain('Attack power', String(Math.round((tot.ap || 0) + (tot.rap || 0))))); add('agi', 'Agility'); add('haste', 'Haste'); add('arp', 'Armor pen'); }
    else { add('ap', 'Attack power'); add('str', 'Strength'); add('agi', 'Agility'); add('haste', 'Haste'); add('arp', 'Armor pen'); }
    return wrap;
  }
  // the clicked slot, opened below the character: each item the sim tried in this slot for this raider,
  // as a card with icon, name, where it drops and the simmed DPS change. Upgrades first; the rest on request.
  // Hovering a card shows its tooltip in the middle of the character pane.
  function slotPanel(r, slot, spec, ench, mid) {
    const it = r.items[slot], info = statsOf(it);
    const wrap = el('div', 'lc-sp');
    const head = el('div', 'lc-sp-h');
    const ttl = el('div', 'lc-sp-t');
    ttl.append(el('b', null, SLOT_LABEL[slot] || slot), el('span', 'lc-hint', it ? 'now: ' + (it.name || 'item ' + it.id) : 'empty'));
    const x = el('button', 'lc-btn lc-btn-sm lc-btn-quiet', 'Close'); x.type = 'button';
    x.addEventListener('click', () => { S.editSlot = null; dash.draw('raider-detail'); });
    head.append(ttl, x); wrap.appendChild(head);
    const S2 = sims(), e = S2 && S2.by.get(r.id);
    const all0 = e && e.slots.get(slot) || [];
    const all = [];
    if (it) { const seen = new Set(); for (const y of all0) { if (String(y.cur_id) !== String(it.id) || seen.has(y.name)) continue; seen.add(y.name); all.push(y); } }
    const loot = L.raidLoot ? L.raidLoot() : null;
    const byId = new Map((loot || []).map((y) => [String(y.id), y]));
    const idx = itemsById();
    const rowOf = (y) => byId.get(String(y.piece_id || y.item_id)) || (idx && idx.map.get(String(y.piece_id || y.item_id))) || null;
    if (!isSim(r)) wrap.appendChild(el('div', 'lc-hint lc-sp-empty', `${r.name} is not simmed, so there are no upgrade numbers for this slot.`));
    else if (!all0.length) wrap.appendChild(el('div', 'lc-hint lc-sp-empty', 'Nothing was simmed in this slot.'));
    else if (!all.length) wrap.appendChild(el('div', 'lc-hint lc-sp-empty', 'The item in this slot changed since the last sim run, so these numbers are out of date.'));
    else {
      const ups = all.filter((y) => y.pct >= 0.3), rest = all.filter((y) => y.pct < 0.3);
      const showAll = S.slotAll === r.id + '|' + slot;
      const sub = el('div', 'lc-sp-sub', ups.length ? `${ups.length} upgrade${ups.length > 1 ? 's' : ''} in ${r.name}'s gear` : `No upgrade found for ${r.name} in this slot`);
      wrap.appendChild(sub);
      const grid = el('div', 'lc-sp-grid');
      const card = (y) => {
        const row = rowOf(y);
        const c = el('div', 'lc-upc' + (y.pct >= 0.3 ? '' : ' lc-upc-dn'));
        c.dataset.id = String(y.piece_id || y.item_id);
        const q = row ? (row.q != null ? row.q : row.quality) : 4;
        c.style.setProperty('--q', L.GAME_Q[+q] || '#a335ee');
        const ico = L.gameIcon(slotGlyphOf(slot, row), q, row && row.ilvl, 32, y.piece_id || y.item_id);
        const tx = el('span', 'lc-upc-tx');
        tx.appendChild(el('span', 'lc-upc-n', y.name));
        const src = row && row.boss ? `${row.boss} · ${row.raid}` : (y.source || '');
        tx.appendChild(el('span', 'lc-upc-s', src));
        const p = el('span', 'lc-pct' + (y.pct >= 1 ? ' lc-big' : '') + (y.pct < 0 ? ' lc-neg' : ''), (y.pct >= 0 ? '+' : '') + y.pct.toFixed(1) + '%');
        p.title = `${Math.round(y.dps)} DPS against ${Math.round(y.base_dps)} now (wowsims, 1,500 iterations)`;
        c.append(ico, tx, p);
        return c;
      };
      for (const y of ups) grid.appendChild(card(y));
      if (showAll) for (const y of rest) grid.appendChild(card(y));
      wrap.appendChild(grid);
      if (rest.length) {
        const more = el('button', 'lc-link lc-sp-more', showAll ? 'Hide the items that are not upgrades' : `Show the ${rest.length} other item${rest.length > 1 ? 's' : ''} simmed here`);
        more.type = 'button';
        more.addEventListener('click', () => { S.slotAll = showAll ? null : r.id + '|' + slot; dash.draw('raider-detail'); });
        wrap.appendChild(more);
      }
      // hovering a card: its tooltip in the middle of the character pane
      const tipOf = (id) => {
        const y = all.find((z) => String(z.piece_id || z.item_id) === id); const row = y && rowOf(y);
        if (!row) return null;
        const base = { ...row, name: row.name || y.name, q: row.q != null ? row.q : row.quality };
        return L.itemTip(base, { short: true, extra: (tt, line) => { line('lc-tt-h lc-tt-gap', `${y.pct >= 0 ? '+' : ''}${y.pct.toFixed(1)}% for ${r.name}`); } });
      };
      let cur = null;
      grid.addEventListener('mouseover', (ev) => {
        const c = ev.target.closest ? ev.target.closest('.lc-upc') : null;
        if (!c || c === cur) return; cur = c;
        const t2 = tipOf(c.dataset.id); if (t2) mid.replaceChildren(t2);
      });
      grid.addEventListener('mouseleave', () => { cur = null; });
    }
    // replacing the item by hand (hidden on the public page)
    const ed = el('div', 'lc-editor');
    const desc = el('span', 'lc-hint', it ? `${it.name}${info.row ? '' : ' (stats from the game)'}${+it.enchant > 0 ? ' · ' + ((ench.get(String(it.enchant)) || {}).name || 'enchant ' + it.enchant) : ''}` : 'Empty slot');
    const inp = document.createElement('input'); inp.type = 'search'; inp.setAttribute('list', 'i-list'); inp.placeholder = 'Replace with an item…'; inp.setAttribute('aria-label', `Replace ${slot} for ${r.name}`);
    inp.addEventListener('change', () => {
      const idx2 = itemsById(); const row = idx2 && idx2.byName.get(inp.value.trim().toLowerCase());
      if (!row) return;
      const items = { ...r.items, [slot]: { id: row.item_id, name: row.name, ilvl: row.ilvl, q: row.quality, enchant: 0, stats: {} } };
      saveRow(r.id, plainRow({ ...r, items, edited: true }));
    });
    const clr = el('button', 'lc-btn lc-btn-sm lc-btn-quiet', 'Empty the slot'); clr.type = 'button';
    clr.addEventListener('click', () => { const items = { ...r.items }; delete items[slot]; saveRow(r.id, plainRow({ ...r, items, edited: true })); });
    ed.append(desc, inp, clr);
    wrap.appendChild(ed);
    return wrap;
  }
  // ---------- one raider: paperdoll, totals, talents, editing ----------
  const SLOT_GLYPH = { Finger1: 'Finger', Finger2: 'Finger', Trinket1: 'Trinket', Trinket2: 'Trinket' };
  function slotGlyphOf(slot, row) {
    if (SLOT_GLYPH[slot]) return SLOT_GLYPH[slot];
    if (slot === 'MainHand') return row && row.slot === 'Two-hand' ? 'Two-hand' : 'Main hand';
    if (slot === 'OffHand') return row && row.slot === 'Shield' ? 'Shield' : row && row.slot === 'Held in off hand' ? 'Held in off hand' : 'Off hand';
    if (slot === 'Ranged') return row && !row.wtype ? 'Relic' : 'Ranged';
    return slot;
  }
  // one slot as a compact row: icon with item level, the name, the enchant (or what is wrong with it) under it,
  // the best simmed upgrade as a pill on the right edge; a thin left edge in the item's rarity colour.
  // The full tooltip shows on hover; a click opens the slot to replace the item.
  function slotTile(r, slot, spec, ench) {
    const it = r.items[slot];
    const info = statsOf(it);
    const b = el('button', 'lc-slot' + (S.editSlot === slot ? ' lc-on' : ''));
    b.type = 'button'; b.dataset.slot = slot; b.setAttribute('aria-label', `${SLOT_LABEL[slot] || slot}: ${it ? it.name : 'empty'}`);
    const q = it ? (it.q != null ? it.q : info.row ? info.row.quality : null) : null;
    if (q != null) b.style.setProperty('--q', L.GAME_Q[+q] || '#666');
    const ico = L.gameIcon(slotGlyphOf(slot, info.row), it ? q : 0, it && it.ilvl, 34, it && it.id);
    if (!it) b.classList.add('lc-empty');
    const adv = it ? enchantAdvice(r, spec, slot) : null;
    const curName = it && +it.enchant > 0 ? (adv && adv.cur ? adv.cur.name : (ench.get(String(it.enchant)) || {}).name || 'Enchanted') : '';
    const sf = it ? simFor(r, slot) : null;
    const top = sf && sf.list.length ? sf.list[0] : null;
    const mid = el('span', 'lc-slot-txt');
    mid.appendChild(el('span', 'lc-slot-n', it ? (it.name || `item ${it.id}`) : SLOT_LABEL[slot] || slot));
    if (adv && adv.state === 'missing') mid.appendChild(el('span', 'lc-slot-e lc-enote-miss', 'No enchant'));
    else if (adv && adv.state === 'weak') { const e = el('span', 'lc-slot-e', enchShort(adv.cur) || curName); e.appendChild(el('span', 'lc-enote-weak', ' · better exists')); mid.appendChild(e); }
    else if (curName) mid.appendChild(el('span', 'lc-slot-e', enchShort(adv && adv.cur ? adv.cur : { name: curName })));
    else mid.appendChild(el('span', 'lc-slot-e lc-slot-lbl', SLOT_LABEL[slot] || slot));
    b.append(ico, mid);
    if (top) { const p = el('span', 'lc-pct' + (top.pct >= 1 ? ' lc-big' : ''), '+' + top.pct.toFixed(1) + '%'); p.title = `Best simmed upgrade: ${top.name}`; b.appendChild(p); }
    b.addEventListener('click', () => { S.editSlot = S.editSlot === slot ? null : slot; S.slotScroll = !!S.editSlot; dash.draw('raider-detail'); });
    return b;
  }
  // the hover tooltip for a slot: the item, its enchant, and the simmed upgrades for the slot
  function slotTip(r, slot, spec, ench) {
    const it = r.items[slot];
    if (!it) return null;
    const info = statsOf(it), row = info.row;
    const base = row ? { ...row, q: row.quality, effect: row.has_effect } : { name: it.name, q: it.q, slot: SLOT_LABEL[slot] || slot, ...info.stats };
    if (!row && info.stats.wdps) base.mh_dps = info.stats.wdps;
    base.name = it.name || base.name; base.ilvl = it.ilvl || base.ilvl;
    if (base.source_kind && base.source_kind !== 'Raid') base.raid = base.raid && base.raid !== base.source_kind ? base.source_kind + ' · ' + base.raid : base.source_kind;
    const adv = enchantAdvice(r, spec, slot);
    const curName = +it.enchant > 0 ? (adv && adv.cur ? adv.cur.name : (ench.get(String(it.enchant)) || {}).name || 'Enchanted') : '';
    const sf = simFor(r, slot);
    return L.itemTip(base, {
      short: true,
      enchant: curName ? 'Enchanted: ' + curName : '',
      extra: (tt, line) => {
        if (adv && adv.state === 'missing') line('lc-tt-red lc-tt-gap', 'No enchant');
        else if (adv && adv.state === 'weak') line('lc-tt-y lc-tt-gap', `Better enchant: ${adv.best.name}` + (adv.bv != null && adv.cv != null ? ` (${L.fmtPct(adv.cv)} → ${L.fmtPct(adv.bv)})` : ''));
        if (!row) line('lc-tt-dim lc-tt-w', 'Not in the sim’s item database');
        if (sf && sf.list.length) {
          line('lc-tt-h', 'Simmed upgrades');
          for (const x of sf.list.slice(0, 4)) { const d = document.createElement('div'); d.className = 'lc-tt-up'; const b = document.createElement('b'); b.textContent = '+' + x.pct.toFixed(1) + '%'; d.append(b, document.createTextNode(' ' + x.name), Object.assign(document.createElement('span'), { textContent: x.source ? ' · ' + x.source : '' })); tt.appendChild(d); }
        }
        line('lc-tt-dim lc-tt-w lc-tt-gap', 'Click to see every item simmed in this slot');
      },
    });
  }
  // one floating tooltip per pane, moved to the hovered slot (written only inside the pane)
  function hoverTips(doll, mid, r, spec, ench) {
    const hint = () => { const h = el('div', 'lc-dollhint'); h.append(L.glyph('Trinket', 22), el('span', null, 'Hover an item to see it here')); return h; };
    mid.replaceChildren(hint());
    let cur = null;
    const show = (s) => {
      if (s === cur) return;
      cur = s;
      const t = s ? slotTip(r, s.dataset.slot, spec, ench) : null;
      mid.replaceChildren(t || hint());
    };
    doll.addEventListener('mouseover', (e) => show(e.target.closest ? e.target.closest('.lc-slot') : null));
    doll.addEventListener('focusin', (e) => show(e.target.closest ? e.target.closest('.lc-slot') : null));
    doll.addEventListener('mouseleave', () => show(null));
  }
  function talentTrees(mt, cls, buildRanks) {
    const wrap = el('div', 'lc-trees');
    mt.trees.forEach((t, ti) => {
      const tr = el('div', 'lc-tree');
      const h = el('div', 'lc-tree-h'); h.append(el('b', null, t.name), el('span', null, String(mt.split[ti])));
      const grid = el('div', 'lc-tgrid');
      const rows = Math.max(...t.talents.map((x) => x.row)) + 1;
      grid.style.gridTemplateRows = `repeat(${rows}, auto)`;
      const base = L.classColor(cls);
      t.talents.forEach((x, j) => {
        const rk = mt.ranks[ti][j], br = buildRanks ? buildRanks[ti][j] : rk;
        const c = el('div', 'lc-tcell' + (rk > 0 ? ' lc-has' : '') + (rk !== br ? ' lc-diff' : ''), rk > 0 ? `${rk}/${x.max}` : '');
        c.style.gridRow = String(x.row + 1); c.style.gridColumn = String(x.col + 1);
        if (rk > 0) c.style.background = `color-mix(in srgb, ${base} ${Math.round(25 + 55 * rk / x.max)}%, transparent)`;
        c.title = `${x.name}: ${rk}/${x.max}` + (rk !== br ? ` (build: ${br})` : '');
        grid.appendChild(c);
      });
      tr.append(h, grid); wrap.appendChild(tr);
    });
    return wrap;
  }
  // Bonuses tied to gear: stats a raider loses when a drop replaces one of these slots (a set bonus, a missing enchant, a hit buffer).
  const BONUS_STATS = [['hit', 'Hit %', 10], ['crit', 'Crit %', 10], ['hit_r', 'Hit rating', 1], ['crit_r', 'Crit rating', 1], ['str', 'Strength', 1], ['agi', 'Agility', 1], ['ap', 'Attack power', 1], ['sp', 'Spell power', 1], ['int', 'Intellect', 1]];
  const bonusStat = (b) => { const d = BONUS_STATS.find((x) => x[0] === b.stat) || BONUS_STATS[0]; return { k: d[0].replace('_r', ''), per: d[2], label: d[1] }; };
  function bonusEditor(r, spec) {
    const wrap = el('div', 'lc-bonuses');
    const head = el('div', 'lc-panel-head'); head.style.marginTop = '16px';
    head.append(el('h3', null, 'Bonuses tied to gear'));
    wrap.appendChild(head);
    const list = el('div', 'lc-bonus-list');
    (r.bonuses || []).forEach((b, i) => {
      const st = bonusStat(b);
      const row = el('div', 'lc-bonus');
      const worth = spec ? L.fmtPct(L.changeValue(spec, st.k, -b.amount * st.per, st.k === 'hit' || st.k === 'exp' ? offsets(r, spec)[st.k] : null)) : '';
      row.append(el('b', null, b.label || 'Bonus'), el('span', null, `${b.amount} ${st.label} · from ${b.slots.map((x) => SLOT_LABEL[x] || x).join(' + ')}`), el('span', 'lc-hint', spec ? `losing it: ${worth}` : ''));
      const del = el('button', 'lc-btn lc-btn-sm lc-btn-quiet', 'Remove'); del.type = 'button';
      del.addEventListener('click', () => { const bonuses = r.bonuses.filter((_, j) => j !== i); saveRow(r.id, plainRow({ ...r, bonuses })); });
      row.appendChild(del); list.appendChild(row);
    });
    wrap.appendChild(list);
    // suggest sets the raider wears two or more pieces of
    const idx = itemsById(); const sets = {};
    if (idx) for (const [slot, it] of Object.entries(r.items)) { const row = idx.map.get(String(it.id)); if (row && row.set) (sets[row.set] = sets[row.set] || []).push(slot); }
    const form = el('div', 'lc-bonus-form');
    const name = document.createElement('input'); name.type = 'text'; name.placeholder = 'Name, e.g. Devilsaur 2-piece'; name.className = 'lc-input'; name.setAttribute('aria-label', 'Bonus name');
    const amt = document.createElement('input'); amt.type = 'number'; amt.step = '1'; amt.min = '0'; amt.placeholder = '2'; amt.className = 'lc-input lc-input-num'; amt.setAttribute('aria-label', 'Amount');
    const stat = document.createElement('select'); stat.className = 'dash-select'; stat.setAttribute('aria-label', 'Stat');
    BONUS_STATS.forEach((x) => stat.appendChild(new Option(x[1], x[0])));
    const slots = el('div', 'lc-bonus-slots');
    const boxes = [...LEFT, ...RIGHT, ...BOTTOM].filter((x) => r.items[x]).map((x) => {
      const lab = el('label', 'lc-check-l'); const cb = document.createElement('input'); cb.type = 'checkbox'; cb.value = x;
      lab.append(cb, document.createTextNode(' ' + (SLOT_LABEL[x] || x))); slots.appendChild(lab); return cb;
    });
    for (const [set, ss] of Object.entries(sets)) {
      if (ss.length < 2 || (r.bonuses || []).some((b) => b.label === set)) continue;
      const sug = el('button', 'lc-chip', `${set}: ${ss.length} pieces worn`); sug.type = 'button';
      sug.addEventListener('click', () => { name.value = set; boxes.forEach((cb) => { cb.checked = ss.includes(cb.value); }); amt.focus(); });
      form.appendChild(sug);
    }
    const add = el('button', 'lc-btn', 'Add bonus'); add.type = 'button';
    add.addEventListener('click', () => {
      const chosen = boxes.filter((cb) => cb.checked).map((cb) => cb.value);
      const n = parseFloat(amt.value);
      if (!chosen.length || !(n > 0)) { S.saveMsg = 'Pick at least one slot and an amount above 0 for the bonus.'; dash.draw('import-status'); add.textContent = 'Pick slots and an amount'; return; }
      const bonuses = [...(r.bonuses || []), { label: name.value.trim() || 'Bonus', stat: stat.value, amount: n, slots: chosen }];
      saveRow(r.id, plainRow({ ...r, bonuses }));
    });
    const line = el('div', 'lc-row'); line.append(name, amt, stat, add);
    form.append(line, slots);
    wrap.appendChild(form);
    return wrap;
  }
  dash.draw('raider-detail', (box) => {
    const m = L.model(); const R = raiders();
    box.replaceChildren();
    if (m.status !== 'ok' || R.status !== 'ok') { L.placeholder(box, '—'); return; }
    const r = current(m, R);
    if (!r) { L.placeholder(box, 'Pick a raider on the left.'); return; }
    const spec = m.by[r.build];
    const ench = enchantsById();
    const mt = matchBuild(r, m);
    const cc = L.classColor(r.class);
    const view = ['gear', 'bis', 'talents', 'setup'].includes(S.rView) ? S.rView : 'gear';

    // ---- header: who, their build, the numbers that matter, the sim switch
    const hero = el('div', 'lc-rhero'); hero.style.setProperty('--cc', cc);
    const id = el('div', 'lc-rhero-id');
    const nmw = el('div', 'lc-rhero-t');
    const nm = el('div', 'lc-rhero-n lc-name', r.name); nm.style.color = cc;
    const meta = guildLine(r, r.level ? ' · level ' + r.level : '');
    meta.classList.add('lc-rhero-m');
    nmw.append(nm, meta);
    id.append(L.emblem(r.class, 42), nmw);
    hero.appendChild(id);
    const sel = document.createElement('select'); sel.className = 'dash-select lc-rhero-build'; sel.setAttribute('aria-label', `Build for ${r.name}`);
    for (const b of m.specs.filter((s) => s.class === r.class)) sel.appendChild(new Option(L.shortSpec(b.spec), b.spec));
    sel.appendChild(new Option('Tank (not simmed)', '@Tank'));
    sel.appendChild(new Option('Healer (not simmed)', '@Healer'));
    sel.appendChild(new Option('No build (left out of rankings)', ''));
    sel.value = r.role === 'Tank' ? '@Tank' : r.role === 'Healer' ? '@Healer' : r.build || '';
    sel.addEventListener('change', () => {
      const v = sel.value;
      if (v === '@Tank' || v === '@Healer') saveRow(r.id, plainRow({ ...r, role: v.slice(1), build: '', build_manual: true, sim: false }));
      else saveRow(r.id, plainRow({ ...r, role: null, build: v, build_manual: true }));
    });
    const bw = el('label', 'lc-rhero-bw'); bw.append(el('span', 'lc-tile-l', 'Build'), sel);
    hero.appendChild(bw);
    const kpis = el('div', 'lc-rkpis');
    const kpi = (v, l, cls, title) => { const k = el('div', 'lc-rkpi' + (cls ? ' ' + cls : '')); k.append(el('b', null, v), el('span', null, l)); if (title) k.title = title; kpis.appendChild(k); };
    const d = dpsOf(r);
    const se = sims() && sims().by.get(r.id);
    kpi(d ? String(Math.round(d)) : '–', 'DPS', '', se ? `Simmed ${String(se.at || '').slice(0, 10)} in their own gear, 1,500 iterations` : 'No sim yet');
    const bl = L.bisFor ? L.bisFor(r) : null;
    kpi(bl && d ? Math.round((100 * d) / bl.dps) + '%' : '–', 'of BiS', bl && d ? 'lc-gold' : '', bl ? `BiS sims at ${Math.round(bl.dps)} DPS` : 'No BiS list for this spec yet');
    const il = avgIlvl(r); kpi(il ? String(il) : '–', 'item level');
    if (spec) { const es = enchantSummary(r, spec); kpi(`${es.done}/${es.total}`, 'enchants', es.missing.length ? 'lc-bad' : '', es.missing.length ? 'Missing: ' + es.missing.map((s) => SLOT_LABEL[s] || s).join(', ') : es.weak.length ? 'A better enchant exists for: ' + es.weak.map((s) => SLOT_LABEL[s] || s).join(', ') : 'Every slot enchanted'); }
    hero.appendChild(kpis);
    const simBox = el('label', 'lc-switch'); simBox.title = isSim(r) ? 'Simmed: their sims count in Raid loot, Loot decision and Raid comp.' : 'Not simmed. Switch on to include them in the sims.';
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = isSim(r); cb.setAttribute('aria-label', `Sim ${r.name}`);
    cb.addEventListener('change', () => saveRow(r.id, plainRow({ ...r, sim: cb.checked })));
    simBox.append(cb, el('i'), el('span', null, 'Sim'));
    hero.appendChild(simBox);
    box.appendChild(hero);

    // ---- views
    const tabs = el('div', 'lc-rtabs'); tabs.setAttribute('role', 'tablist');
    for (const [k, t] of [['gear', 'Gear'], ['bis', 'Best in slot'], ['talents', 'Talents'], ['setup', 'Setup']]) {
      const b = el('button', 'lc-rtab', t); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(view === k));
      if (k === 'bis' && bl && d) b.appendChild(el('span', 'lc-rtab-n', Math.round((100 * d) / bl.dps) + '%'));
      if (k === 'stats') b.classList.add('lc-rtab-end');
      b.addEventListener('click', () => { S.rView = k; dash.draw('raider-detail'); dash.draw('raiders'); });
      tabs.appendChild(b);
    }
    box.appendChild(tabs);

    if (view === 'bis') { if (L.bisView) L.bisView(box, r, R.list, pick, { side: false }); return; }
    if (view === 'talents') {
      const wrap = el('div', 'lc-rsec');
      const note = el('p', 'lc-match');
      if (mt) {
        const b = mt.best;
        note.textContent = b.same ? `Talents (${mt.split.join('/')}) are closest to ${L.shortSpec(b.b.spec)}: ${b.diff} point${b.diff === 1 ? '' : 's'} differ.` : `Most points in ${mt.mainName}: no DPS build was simmed for that tree.`;
        if (r.build_manual) note.textContent += ' Build set by hand.';
      } else note.textContent = r.talents ? 'Talents could not be read.' : 'No talents in this export (scan again with the latest addon).';
      wrap.appendChild(note);
      if (r.build_manual && mt && mt.build !== r.build) {
        const back = el('button', 'lc-link', mt.build ? `Use the talent match (${L.shortSpec(mt.build)})` : 'Use the talent match');
        back.type = 'button'; back.addEventListener('click', () => saveRow(r.id, plainRow({ ...r, build: mt.build, build_manual: false })));
        wrap.appendChild(back);
      }
      if (mt) {
        const cmp = m.by[r.build] || (mt.best.same ? mt.best.b : null);
        wrap.appendChild(talentTrees(mt, r.class, cmp ? decode(cmp.talents, mt.trees) : null));
        wrap.appendChild(el('p', 'lc-note', 'A dashed cell differs from the simmed build.'));
      }
      box.appendChild(wrap);
      return;
    }
    if (view === 'stats') {
      const wrap = el('div', 'lc-rsec lc-rstats');
      const tot = {};
      for (const s of [...LEFT, ...RIGHT, ...BOTTOM]) {
        const it = r.items[s]; if (!it) continue;
        const st = statsOf(it).stats; for (const k of TOTAL_KEYS) if (st[k]) tot[k] = (tot[k] || 0) + st[k];
        const en = +it.enchant > 0 ? ench.get(String(it.enchant)) : null;
        if (en) for (const k of TOTAL_KEYS) if (+en[k] > 0) tot[k] = (tot[k] || 0) + +en[k];
      }
      wrap.appendChild(el('div', 'lc-tile-l', 'From gear and enchants'));
      const sl = el('div', 'lc-statlist');
      const keys = TOTAL_KEYS.filter((k) => tot[k] > 0);
      if (keys.length) keys.forEach((k) => sl.append(el('span', null, L.STAT[k].label), el('b', null, String(Math.round(tot[k])))));
      else sl.append(el('span', null, 'No stats read'), el('b', null, ''));
      wrap.appendChild(sl);
      box.appendChild(wrap);
      return;
    }
    if (view === 'setup') {
      const wrap = el('div', 'lc-rsec');
      wrap.appendChild(bonusEditor(r, spec));
      const actions = el('div', 'lc-row lc-ractions');
      if (r.edited) { const reset = el('button', 'lc-btn', 'Back to the scanned gear'); reset.type = 'button'; reset.addEventListener('click', () => saveRow(r.id, plainRow({ ...r, items: r.imported_items, edited: false }))); actions.appendChild(reset); }
      const tg = el('button', 'lc-btn', S.raiderOff.has(r.id) ? 'Left out of rankings: put back' : 'Leave out of rankings'); tg.type = 'button';
      tg.addEventListener('click', () => { if (S.raiderOff.has(r.id)) S.raiderOff.delete(r.id); else S.raiderOff.add(r.id); dash.draw('raiders'); dash.draw('raider-detail'); dash.draw('raider-rank'); dash.draw('verdict'); dash.draw('examples'); });
      actions.appendChild(tg);
      const del = el('button', 'lc-btn lc-btn-quiet lc-btn-del', `Remove ${r.name}`); del.type = 'button'; del.addEventListener('click', () => { S.openRaider = null; deleteRow(r.id); });
      actions.appendChild(del);
      wrap.appendChild(actions);
      box.appendChild(wrap);
      return;
    }

    // ---- gear: like the game's character pane. Left and right columns, weapons in a row at the bottom,
    // the middle left free: the hovered item's tooltip shows there
    const doll = el('div', 'lc-doll');
    const left = el('div', 'lc-dollcol'); LEFT.forEach((s) => left.appendChild(slotTile(r, s, spec, ench)));
    const right = el('div', 'lc-dollcol lc-dollcol-r'); RIGHT.forEach((s) => right.appendChild(slotTile(r, s, spec, ench)));
    const mid = el('div', 'lc-dollmid');
    const bottom = el('div', 'lc-dollbottom'); BOTTOM.forEach((s) => bottom.appendChild(slotTile(r, s, spec, ench)));
    doll.append(left, mid, right, bottom, statStrip(r, spec, ench));
    hoverTips(doll, mid, r, spec, ench);
    box.appendChild(doll);
    // the open slot: every item simmed in it for this raider, best first, then replace or empty it
    if (S.editSlot) {
      const sp = slotPanel(r, S.editSlot, spec, ench, mid);
      box.appendChild(sp);
      if (S.slotScroll) { S.slotScroll = false; requestAnimationFrame(() => sp.scrollIntoView({ block: 'nearest', behavior: 'smooth' })); }
    }
  });

  // ---------- ranking raiders for a drop ----------
  L.rankRaiders = (drop) => {
    const m = L.model(); const R = raiders();
    if (m.status !== 'ok' || R.status !== 'ok') return null;
    const pool = R.list.filter((r) => !S.raiderOff.has(r.id) && m.by[r.build]);
    const dropId = drop.id != null ? drop.id : drop.item ? drop.item.id != null ? drop.item.id : drop.item.item_id : null;
    const dropStats = { ...drop.stats };
    const w = dropStats.mh_dps || dropStats.oh_dps || dropStats.rng_dps;
    delete dropStats.mh_dps; delete dropStats.oh_dps; delete dropStats.rng_dps;
    if (w) dropStats.wdps = w;
    const rows = pool.map((r) => {
      const spec = m.by[r.build];
      if (!spec) return { r, why: 'no DPS build' };
      let why = '';
      if (!S.classes.has(spec.class)) why = 'class switched off';
      else if (!L.armorOk(spec, drop.armor)) why = S.armor === 'own' ? `not ${spec.armor.toLowerCase()}` : `can't wear ${drop.armor.toLowerCase()}`;
      else if (!L.canWield(spec.class, drop.slot, drop.wtype)) why = `can't use ${String(drop.wtype).toLowerCase()}s`;
      else if (!L.slotOk(spec, drop.slot)) why = `uses ${String(spec.weapon_setup || 'another setup').toLowerCase()}`;
      let best = null;
      const cur = offsets(r, spec);
      const strip = (st) => { const o = { ...st }; delete o.hit; delete o.exp; return o; };
      for (const opt of replaceOptions(drop.slot, spec)) {
        const olds = opt.map((s) => statsOf(r.items[s]).stats);
        const lost = (r.bonuses || []).filter((b) => b.slots.some((s) => opt.includes(s)));
        const lostOf = (k) => lost.reduce((a, b) => { const st = bonusStat(b); return a + (st.k === k ? b.amount * st.per : 0); }, 0);
        const delta = (k) => (dropStats[k] || 0) - olds.reduce((a, o) => a + (o[k] || 0), 0) - lostOf(k);
        // hit and expertise: valued along the raider's own curve, from where they are now
        const curved = ['hit', 'exp'].reduce((a, k) => a + L.changeValue(spec, k, delta(k), cur[k]), 0);
        const flatNew = valueAs(spec, strip(dropStats), opt[0]);
        const flatOld = opt.reduce((a, s, i) => a + valueAs(spec, strip(olds[i]), s), 0);
        const flatLost = lost.reduce((a, b) => { const st = bonusStat(b); return st.k === 'hit' ? a : a + L.changeValue(spec, st.k, -b.amount * st.per); }, 0);
        // the drop on its own, from the raider's level without the replaced items
        const without = { hit: cur.hit + delta('hit') - (dropStats.hit || 0), exp: cur.exp + delta('exp') - (dropStats.exp || 0) };
        const newVal = flatNew + L.changeValue(spec, 'hit', dropStats.hit || 0, without.hit) + L.changeValue(spec, 'exp', dropStats.exp || 0, without.exp);
        const cand = { opt, newVal, lost, net: flatNew - flatOld + flatLost + curved, hitNow: cur.hit };
        if (!best || cand.net > best.net) best = cand;
      }
      // where this raider was simmed with this very item, the sim decides (it sees set bonuses and the whole gear set)
      const sim = best ? simOfItem(r, dropId) : null;
      if (sim != null) { best.est = best.net; best.net = sim; best.simmed = true; }
      return { r, spec, why, ...best };
    });
    // claims follow the item's stat mix: the best fit of any spec that can use it sets the line
    const fitStats = { ...drop.stats };
    const fitBy = new Map(L.fitList(m.specs.filter((s) => L.eligible(s, drop.armor) && L.slotOk(s, drop.slot, drop.wtype)), fitStats, m.costs).map((x) => [x.s, x.v]));
    const topFit = Math.max(0, ...fitBy.values());
    rows.forEach((x) => { if (x.why || !x.spec) return; x.fit = fitBy.has(x.spec) ? fitBy.get(x.spec) : L.fit(x.spec, fitStats, m.costs); if (x.fit < 0.5 * topFit && !x.simmed) x.why = 'wrong stats for the spec'; });
    const ok = rows.filter((x) => !x.why).sort((a, b) => b.net - a.net);
    const out = rows.filter((x) => x.why);
    ok.forEach((x) => { x.claim = topFit > 0 && x.fit >= S.claim * topFit; });
    return { rows, ok, out };
  };
  dash.draw('raider-rank', (box) => {
    const m = L.model(); const R = raiders();
    dash.data('raid_items');
    box.replaceChildren();
    if (m.status !== 'ok' || R.status !== 'ok') { L.placeholder(box, R.status === 'error' ? 'Raiders did not load.' : '—'); return; }
    if (!R.list.length) {
      const d = el('div', 'lc-empty'); d.textContent = 'No raiders imported yet. ';
      const go = el('button', 'lc-link', 'Import them on the Raiders tab'); go.type = 'button'; go.addEventListener('click', () => L.openTab('raiders'));
      d.appendChild(go); box.appendChild(d); return;
    }
    const drop = L.drop ? L.drop() : { stats: {} };
    if (!Object.keys(drop.stats).length) { L.placeholder(box, 'Enter the drop to rank your raiders.'); return; }
    const res = L.rankRaiders(drop);
    if (!res.rows.length) { L.placeholder(box, 'All raiders are left out. Switch some on in the Raiders tab.'); return; }
    // filters: armor, role, sort, and whether raiders who can't use it are listed
    const baseDps = (x) => { const S2 = sims(); const e = S2 && S2.by.get(x.r.id); return e ? e.base : null; };
    const keep = (x) => (S.rrArmor === 'all' || (x.spec && x.spec.armor === S.rrArmor)) && (S.rrRole === 'all' || (x.spec && x.spec.role === S.rrRole));
    let okRows = res.ok.filter(keep);
    if (S.rrSort === 'dps') okRows = okRows.slice().sort((a, b) => (baseDps(b) || 0) - (baseDps(a) || 0));
    const outRows = document.getElementById('rr-all') && document.getElementById('rr-all').checked ? res.out.filter(keep) : [];
    const hiddenOut = res.out.length - outRows.length;
    if (!okRows.length && !outRows.length) { L.placeholder(box, 'Nobody here matches the filters.'); return; }
    const wrap = el('div', 'lc-scroll');
    const tbl = el('table', 'lc-table lc-rank');
    const hr = el('tr');
    [['Raider', ''], ['Build', ''], ['DPS', 'num'], ['Replaces', ''], ['Drop worth', 'num'], ['Upgrade', 'num']].forEach(([t, c]) => hr.appendChild(el('th', c || null, t)));
    const thead = el('thead'); thead.appendChild(hr); tbl.appendChild(thead);
    const tb = el('tbody');
    const idx = itemsById();
    for (const x of [...okRows, ...outRows]) {
      const tr = el('tr'); if (x.why) tr.className = 'lc-out'; else if (x.net >= 1) tr.className = 'lc-win';
      const td = (t, cls) => { const c = el('td', cls, t); tr.appendChild(c); return c; };
      const nm = td('', 'lc-rk-who'); const lab = el('span', 'lc-speclabel'); const nmx = el('span', 'lc-rk-n', x.r.name); nmx.style.color = L.classColor(x.r.class); lab.append(L.emblem(x.r.class, 20), nmx); nm.appendChild(lab);
      const other = x.r.scanner_guild && x.r.guild !== x.r.scanner_guild;
      if (other) nm.appendChild(el('span', 'lc-badge lc-guild-out', x.r.guild ? `<${x.r.guild}>` : 'no guild'));
      const bc = td('', 'lc-rk-build'); bc.appendChild(el('span', null, x.spec ? L.shortSpec(x.spec.spec) : '—'));
      if (x.spec && !x.why) {
        const h = gearRating(x.r, 'hit') / 10, sh = (x.spec.hit_rating_at_gear || 0) / 10;
        bc.appendChild(el('span', 'lc-sub2', `hit ${h.toFixed(1)}% · sim set ${sh.toFixed(1)}%`));
      }
      const bd = baseDps(x); td(bd ? String(Math.round(bd)) : '—', 'num lc-rk-dps');
      if (x.why) { const w = td(x.why, 'lc-rk-why'); w.colSpan = 3; tb.appendChild(tr); continue; }
      const rep = td('', 'lc-rk-rep');
      const repWrap = el('span', 'lc-rk-item');
      x.opt.forEach((s, i) => {
        const it = x.r.items[s];
        if (i) repWrap.appendChild(el('span', 'lc-rk-plus', '+'));
        if (it) { const row = idx && idx.map.get(String(it.id)); repWrap.append(L.gameIcon(slotGlyphOf(s, row), it.q != null ? it.q : row ? row.quality : 1, null, 20, it.id), el('span', 'lc-rk-in', it.name || s)); }
        else repWrap.appendChild(el('span', 'lc-rk-in lc-dimtxt', `empty ${SLOT_LABEL[s] || s}`));
      });
      rep.appendChild(repWrap);
      if (x.lost && x.lost.length) rep.appendChild(el('div', 'lc-lost', 'loses ' + x.lost.map((b) => b.label).join(', ')));
      td(L.fmtPct(x.newVal), 'num lc-rk-worth');
      const up = td('', 'num lc-rk-up');
      const pill = el('span', 'lc-pct' + (x.net >= 1 ? ' lc-big' : x.net <= 0 ? ' lc-neg' : ''), L.fmtPct(x.net));
      if (x.simmed) { pill.appendChild(el('span', 'lc-simtag', 'sim')); pill.title = `Simmed in ${x.r.name}'s own gear (stat-weight estimate: ${L.fmtPct(x.est)})`; }
      else pill.title = 'Stat-weight estimate (not simmed for this raider)';
      up.appendChild(pill);
      tb.appendChild(tr);
    }
    tbl.appendChild(tb); wrap.appendChild(tbl); box.appendChild(wrap);
    if (hiddenOut) box.appendChild(el('p', 'lc-note', `${hiddenOut} raider${hiddenOut === 1 ? '' : 's'} who can't use it ${hiddenOut === 1 ? 'is' : 'are'} not listed.`));
  });
  if (L.bindSeg) for (const [a, k] of [['rfrole', 'rfRole'], ['rfarmor', 'rfArmor'], ['rfsim', 'rfSim'], ['rfsort', 'rfSort']]) L.bindSeg(a, k, () => dash.draw('raiders'));
  S.rrArmor = S.rrArmor || 'all'; S.rrRole = S.rrRole || 'all'; S.rrSort = S.rrSort || 'up';
  if (L.bindSeg) { L.bindSeg('rrarmor', 'rrArmor', () => dash.draw('raider-rank')); L.bindSeg('rrrole', 'rrRole', () => dash.draw('raider-rank')); L.bindSeg('rrsort', 'rrSort', () => dash.draw('raider-rank')); }
  { const ra = document.getElementById('rr-all'); if (ra) ra.addEventListener('change', () => dash.draw('raider-rank')); }
  document.querySelectorAll('[data-rrsel]').forEach((x) => x.addEventListener('change', () => { S[x.dataset.rrsel] = x.value; dash.draw('raider-rank'); }));
})();
