// Raid loot: the current Forever raids' drops (Barrow Deeps, Hyjal Summit, Onyxia's Lair) and which
// spec each one goes to. Item list from Forever Dungeon Scout's loot tables, stats from the wowsims
// Forever item database (December 13). Procs and on-use effects are not counted.
(function () {
  const L = window.LCM, S = L.S;
  L.follow('examples');
  // the loot list is a file of the page (raid_loot.json), loaded once when the tab first draws
  let LOOT = window.LC_RAID_LOOT || null, lootErr = '';
  function loadLoot() {
    if (LOOT || loadLoot.busy) return;
    loadLoot.busy = true;
    fetch('/_blob/dccfa6238201f34b2b7fa45329496e2f').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then((d) => { LOOT = d; dash.draw('examples'); dash.draw('loot-search'); })
      .catch(() => { lootErr = 'The raid loot list did not load. Reload the page.'; dash.draw('examples'); });
  }
  // the current raids' drops, for other tabs (the Loot decision search)
  L.raidLoot = () => { if (!LOOT) loadLoot(); return LOOT; };
  L.slotGlyph = (it) => slotGlyph(it);
  const STAT_KEYS = L.STATS.map((s) => s.k);
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const ARMOR_SLOTS = ['Head', 'Shoulder', 'Chest', 'Wrist', 'Hands', 'Waist', 'Legs', 'Feet'];
  const slotOf = (s) => (s === 'Shield' ? 'Held in off hand' : s);
  const TANK_KEYS = ['def', 'blk', 'blkv', 'dodge', 'parry'];
  if (!S.xMode || S.xMode === 'raiders') S.xMode = 'sims';
  S.xGroup = S.xGroup || 'boss';
  // tank and healer gear: tank stats on it, or more healing than spell damage
  function role(it) {
    if (TANK_KEYS.some((k) => +it[k] > 0)) return 'Tank';
    if (+it.heal > 1.5 * (+it.sp || 0)) return 'Healer';
    return '';
  }
  const rankCache = new Map();
  function ranking(m, it) {
    const key = it.id + '|' + S.claim + '|' + S.hit + '|' + S.gear + '|' + S.armor + '|' + [...S.classes].join(',');
    if (rankCache.has(key)) return rankCache.get(key);
    const stats = {}; for (const k of STAT_KEYS) if (+it[k] > 0) stats[k] = +it[k];
    const slot = slotOf(it.slot), armor = ARMOR_SLOTS.includes(slot) ? it.armor || 'None' : 'None';
    const usable = m.specs.filter((s) => L.eligible(s, armor) && L.slotOk(s, slot, it.wtype) && (!it.cls || it.cls.includes(s.class)));
    const list = L.fitList(usable, stats, m.costs).filter((x) => x.g > 0).sort((a, b) => b.v - a.v);
    const best = list.length ? list[0].v : 0;
    const R = { list, best, claims: list.filter((x) => best > 0 && x.v >= S.claim * best), stats, slot, armor };
    rankCache.set(key, R);
    return R;
  }
  // your raiders for one drop: claim and at least 1% gain, best first (worked out once per draw)
  let mineStamp = null, mineKey = '', mineMemo = new Map();
  function raidersFor(it, R) {
    if (!L.rankRaiders) return null;
    const stamp = L.rosterStamp ? L.rosterStamp() : null;
    const key = [S.claim, S.hit, S.gear, S.armor, [...S.classes].join(','), [...(S.raiderOff || [])].join(',')].join('|');
    if (stamp !== mineStamp || key !== mineKey) { mineStamp = stamp; mineKey = key; mineMemo = new Map(); }
    if (mineMemo.has(it.id)) return mineMemo.get(it.id);
    const rr = L.rankRaiders({ id: it.id, stats: R.stats, slot: R.slot, armor: R.armor, wtype: it.wtype });
    const out = rr ? { any: rr.rows.length > 0, list: rr.ok.filter((x) => x.claim && x.net >= 1) } : null;
    mineMemo.set(it.id, out);
    return out;
  }
  // the sims of one drop across your raiders (memo per roster and sim data)
  let simStampKey = null, simMemo = new Map();
  function simsFor(it) {
    if (!L.simsForItem) return [];
    const k = [L.idOf(L.rosterStamp && L.rosterStamp()), L.idOf(L.simStamp && L.simStamp()), [...(S.raiderOff || [])].join(','), [...S.classes].join(',')].join('|');
    if (k !== simStampKey) { simStampKey = k; simMemo = new Map(); }
    if (!simMemo.has(it.id)) simMemo.set(it.id, L.simsForItem(it.id).filter((x) => S.classes.has(x.r.class)));
    return simMemo.get(it.id);
  }
  // A class whose every damage build has a claim shows as one row: the class, at the builds' average.
  function collapse(m, claims) {
    const per = {};
    for (const s of m.specs) per[s.class] = (per[s.class] || 0) + 1;
    const got = {};
    for (const x of claims) (got[x.s.class] = got[x.s.class] || []).push(x);
    const out = [];
    for (const [cls, xs] of Object.entries(got)) {
      if (xs.length > 1 && xs.length === per[cls]) {
        const avg = (k) => xs.reduce((a, x) => a + x[k], 0) / xs.length;
        out.push({ cls, name: cls, whole: true, v: avg('v'), g: avg('g') });
      } else for (const x of xs) out.push({ ...x, cls, name: L.shortSpec(x.s.spec) });
    }
    return out.sort((a, b) => b.v - a.v);
  }

  // ---------- groups ----------
  const WEAPON_SLOTS = ['One-hand', 'Main hand', 'Off hand', 'Two-hand'];
  function armorGroup(it) {
    if (it.token) return 'Tier tokens';
    if (ARMOR_SLOTS.includes(it.slot)) return it.armor && it.armor !== 'None' ? it.armor : 'Other armor';
    if (WEAPON_SLOTS.includes(it.slot)) return 'Weapons';
    if (it.slot === 'Ranged') return it.wtype && ['Idol', 'Libram', 'Totem'].includes(it.wtype) ? 'Relics' : 'Ranged weapons';
    if (it.slot === 'Shield' || it.slot === 'Held in off hand') return 'Shields & off-hands';
    if (it.slot === 'Back') return 'Cloaks';
    return 'Rings, necks & trinkets';
  }
  const ARMOR_ORDER = ['Tier tokens', 'Plate', 'Mail', 'Leather', 'Cloth', 'Cloaks', 'Rings, necks & trinkets', 'Weapons', 'Ranged weapons', 'Shields & off-hands', 'Relics', 'Other armor'];
  function roleGroup(it, R) {
    const r = role(it); if (r) return r === 'Tank' ? 'Tank' : 'Healer';
    const top = R.claims[0]; if (!top) return 'Nobody';
    return top.s.role === 'Caster' ? 'Caster' : top.s.role === 'Ranged' ? 'Ranged' : 'Melee';
  }
  const ROLE_ORDER = ['Melee', 'Ranged', 'Caster', 'Tank', 'Healer', 'Nobody'];
  const SHORT = { str: 'Str', agi: 'Agi', sta: 'Sta', int: 'Int', spi: 'Spi', ap: 'AP', rap: 'RAP', sp: 'SP', heal: 'Heal', spen: 'Pen', mp5: 'MP5', haste: 'Haste', exp: 'Exp', arp: 'ArP', def: 'Def', dodge: 'Dodge', parry: 'Parry', blk: 'Block', blkv: 'BV', sp_shadow: 'Shadow', sp_fire: 'Fire', sp_frost: 'Frost', sp_arcane: 'Arcane', sp_nature: 'Nature', sp_holy: 'Holy' };
  function statLine(it) {
    const out = [];
    const w = +it.mh_dps || +it.oh_dps || +it.rng_dps; if (w) out.push(`${w.toFixed(1)} DPS`);
    for (const k of ['str', 'agi', 'int', 'ap', 'rap', 'sp', 'sp_shadow', 'sp_fire', 'sp_frost', 'sp_arcane', 'sp_nature', 'sp_holy', 'heal', 'hit', 'crit', 'haste', 'exp', 'spen', 'mp5', 'def', 'dodge', 'parry', 'blkv']) {
      const v = +it[k]; if (!(v > 0)) continue;
      if (k === 'heal' && v <= (+it.sp || 0)) continue;
      if (k === 'hit') out.push(`${Math.round(v) / 10}% hit`);
      else if (k === 'crit') out.push(`${Math.round(v / 1.4) / 10}% crit`);
      else out.push(`${v} ${SHORT[k]}`);
    }
    return out.join(' · ');
  }
  const SLOT_NAME = { 'One-hand': 'One-hand', 'Main hand': 'Main hand', 'Off hand': 'Off hand', 'Two-hand': 'Two-hand', 'Held in off hand': 'Off-hand', Shield: 'Shield' };
  function slotGlyph(it) {
    if (it.slot === 'Ranged' && ['Idol', 'Libram', 'Totem'].includes(it.wtype)) return 'Relic';
    if (it.slot === 'Shield' || it.wtype === 'Shield') return 'Shield';
    return it.slot;
  }

  function whoRow(x, top) {
    const row = el('span', 'lc-who' + (top ? ' lc-who-top' : ''));
    row.append(L.emblem(x.cls, 18), el('span', 'lc-who-n', x.name), el('span', 'lc-who-v', x.val));
    if (x.color) row.querySelector('.lc-who-n').style.color = x.color;
    if (x.title) row.title = x.title;
    return row;
  }
  // the others who also qualify: small class icons on one line
  function alsoRow(xs) {
    const row = el('span', 'lc-also');
    xs.slice(0, 6).forEach((x) => { const s = el('span'); s.title = x.title; s.appendChild(L.emblem(x.cls, 14)); row.appendChild(s); });
    if (xs.length > 6) row.appendChild(el('span', 'lc-also-n', '+' + (xs.length - 6)));
    return row;
  }
  // one drop as the game shows it: icon beside a tooltip, and who it goes to at the bottom of the tooltip
  const simMark = (x, row) => { if (x.simmed) row.querySelector('.lc-who-v').prepend(el('span', 'lc-simtag', 'sim ')); return row; };
  function whoLines(m, it, R, mine) {
    const who = document.createElement('div'); who.className = 'lc-tt-who';
    const r = role(it);
    const none = (t) => who.appendChild(el('div', 'lc-tt-none', t));
    if (S.xMode === 'sims') {
      const l = simsFor(it);
      if (!l.length) none('Not simmed for your raiders');
      else if (l[0].pct < 0.3) none(`No DPS gain in the sims (best ${l[0].pct >= 0 ? '+' : ''}${l[0].pct.toFixed(1)}%)`);
      else {
        const up = l.filter((x) => x.pct >= 0.3);
        for (const x of up.slice(0, 4)) who.appendChild(whoRow({ cls: x.r.class, name: x.r.name, val: '+' + x.pct.toFixed(1) + '%', color: L.classColor(x.r.class), title: `${x.r.name}: +${x.pct.toFixed(2)}% DPS, simmed in their own gear` }, true));
        if (up.length > 4) who.appendChild(alsoRow(up.slice(4).map((y) => ({ cls: y.r.class, title: `${y.r.name} +${y.pct.toFixed(1)}%` }))));
      }
    } else if (S.xMode === 'raiders' && mine) {
      if (!mine.any) none('Import raiders to see who gains');
      else if (!mine.list.length) none(r ? r + ' item' : 'No 1% upgrade for your raiders');
      else {
        for (const x of mine.list.slice(0, 3)) who.appendChild(simMark(x, whoRow({ cls: x.r.class, name: x.r.name, val: '+' + x.net.toFixed(1) + '%', color: L.classColor(x.r.class), title: `${x.r.name} (${L.shortSpec(x.spec.spec)}): +${x.net.toFixed(2)}% DPS over ${x.opt.map((s) => (x.r.items[s] || {}).name || s).join(' + ')}` + (x.simmed ? ` · simmed in their gear (estimate was +${x.est.toFixed(1)}%)` : ' · stat-weight estimate, not simmed') }, true)));
        if (mine.list.length > 3) who.appendChild(alsoRow(mine.list.slice(3).map((y) => ({ cls: y.r.class, title: `${y.r.name} +${y.net.toFixed(1)}%` }))));
      }
    } else {
      const all = collapse(m, R.claims);
      if (!all.length) none(it.token ? 'Tier token for ' + it.cls.join(', ') + ': see Sims' : it.only_effect ? 'Effect only' : r ? r + ' item' : 'Nobody');
      for (const x of all.slice(0, 2)) who.appendChild(whoRow({ cls: x.cls, name: x.name, val: Math.round(x.v * 100) + '%', title: x.whole ? `Every ${x.cls} build has a claim` : x.s.spec }, true));
      if (all.length > 2) who.appendChild(alsoRow(all.slice(2).map((y) => ({ cls: y.cls, title: `${y.name} ${Math.round(y.v * 100)}%` }))));
    }
    return who;
  }
  // one drop as a compact card: icon, name, item level and slot, the drop chance, two lines of stats, and who gains at the bottom.
  // The game's full tooltip shows on hover; a click opens the details.
  const TYPE_OF = (it) => [SLOT_NAME[it.slot] || it.slot, it.wtype && it.wtype !== 'None' && !['Idol', 'Libram', 'Totem'].includes(it.wtype) ? it.wtype : it.wtype || '', ARMOR_SLOTS.includes(it.slot) && it.armor && it.armor !== 'None' ? it.armor : ''].filter(Boolean).join(' · ');
  function whoPills(m, it, R, mine) {
    const who = el('div', 'lc-card-who');
    const r = role(it);
    const none = (t) => who.appendChild(el('div', 'lc-card-none', t));
    const pill = (cls, name, v, pct, title, color) => {
      const row = el('div', 'lc-card-w');
      const n = el('span', 'lc-card-wn', name); if (color) n.style.color = color;
      row.append(L.emblem(cls, 18), n, el('span', 'lc-pct' + (pct >= 1 ? ' lc-big' : ''), v));
      if (title) row.title = title;
      who.appendChild(row);
    };
    if (S.xMode === 'sims') {
      const l = simsFor(it);
      if (!l.length) none(it.token ? 'Tier token: ' + (it.cls || []).join(', ') : 'Not simmed for your raiders');
      else if (l[0].pct < 0.3) none(`No DPS gain in the sims (best ${l[0].pct >= 0 ? '+' : ''}${l[0].pct.toFixed(1)}%)`);
      else {
        const up = l.filter((x) => x.pct >= 0.3);
        for (const x of up.slice(0, 3)) pill(x.r.class, x.r.name, '+' + x.pct.toFixed(1) + '%', x.pct, `${x.r.name}: +${x.pct.toFixed(2)}% DPS, simmed in their own gear`, L.classColor(x.r.class));
        if (up.length > 3) who.appendChild(alsoRow(up.slice(3).map((y) => ({ cls: y.r.class, title: `${y.r.name} +${y.pct.toFixed(1)}%` }))));
      }
    } else {
      const all = collapse(m, R.claims);
      if (!all.length) none(it.token ? 'Tier token for ' + it.cls.join(', ') : it.only_effect ? 'Effect only' : r ? r + ' item' : 'Nobody');
      for (const x of all.slice(0, 3)) pill(x.cls, x.name, Math.round(x.v * 100) + '%', 0, x.whole ? `Every ${x.cls} build has a claim` : x.s.spec, L.classColor(x.cls));
      if (all.length > 3) who.appendChild(alsoRow(all.slice(3).map((y) => ({ cls: y.cls, title: `${y.name} ${Math.round(y.v * 100)}%` }))));
    }
    return who;
  }
  function itemRow(m, it, R, mine) {
    const open = S.xSel === it.id;
    const li = el('div', 'lc-li' + (open ? ' lc-open' : ''));
    li.dataset.id = it.id;
    li.style.setProperty('--q', L.GAME_Q[it.q != null ? +it.q : 4]);
    const main = el('button', 'lc-li-main'); main.type = 'button'; main.setAttribute('aria-expanded', String(open));
    main.setAttribute('aria-label', `${it.name}, ${TYPE_OF(it)}`);
    // opening a card builds its panel in place: the rest of the list is left as it is
    main.addEventListener('click', () => {
      const was = li.classList.contains('lc-open');
      const list = li.closest('.lc-xlist');
      if (list) list.querySelectorAll('.lc-li.lc-open').forEach((o) => { o.classList.remove('lc-open'); const mo = o.querySelector('.lc-li-more'); if (mo) mo.remove(); const b = o.querySelector('.lc-li-main'); if (b) b.setAttribute('aria-expanded', 'false'); });
      S.xSel = was ? null : it.id;
      if (!was) { const lr = li.getBoundingClientRect(), wr = (list || document.body).getBoundingClientRect(); li.classList.toggle('lc-flip', lr.right + 280 > wr.right); li.classList.add('lc-open'); main.setAttribute('aria-expanded', 'true'); li.querySelectorAll('.lc-li-more').forEach((x) => x.remove()); li.appendChild(moreOf(m, it, R, mine)); }
    });
    const top = el('div', 'lc-card-top');
    const t = el('div', 'lc-card-t');
    const nm = el('div', 'lc-card-n', it.name); nm.style.color = L.GAME_Q[it.q != null ? +it.q : 4];
    const meta = el('div', 'lc-card-m');
    meta.append(el('span', 'lc-card-il', `ilvl ${it.ilvl || '?'}`), el('span', null, TYPE_OF(it)));
    if (S.xGroup !== 'boss' && it.boss) meta.appendChild(el('span', 'lc-card-boss', it.boss));
    t.append(nm, meta);
    top.append(L.gameIcon(slotGlyph(it), it.q, null, 40, it.id), t);
    if (it.drop) { const d = el('span', 'lc-card-drop', it.drop + '%'); d.title = 'Drop chance'; top.appendChild(d); }
    const st = statLine(it);
    const stats = el('div', 'lc-card-s', st || (it.token ? 'Tier token' : 'No damage stats'));
    main.append(top, stats);
    if (String(it.has_effect) === 'true' || it.effect) main.appendChild(el('div', 'lc-card-fx', 'Has an equip or use effect (not in the stat line)'));
    main.appendChild(whoPills(m, it, R, mine));
    li.appendChild(main);
    if (open) li.appendChild(moreOf(m, it, R, mine));
    return li;
  }
  // the game's tooltip, floating beside the hovered card (one per list, written only here)
  function hoverTip(list, byId) {
    const tip = el('div', 'lc-ftt'); list.appendChild(tip);
    let cur = null;
    list.addEventListener('mouseover', (e) => {
      const c = e.target.closest && e.target.closest('.lc-li');
      if (!c || c.classList.contains('lc-open')) { if (cur) { cur = null; tip.classList.remove('lc-show'); } return; }
      if (c === cur) return;
      cur = c;
      const it = byId.get(c.dataset.id); if (!it) return;
      tip.replaceChildren(L.itemTip(it)); tip.classList.add('lc-show');
      const r = c.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, vw = document.documentElement.clientWidth, vh = window.innerHeight;
      let x = r.right + 8; if (x + w > vw - 4) x = r.left - w - 8; if (x < 4) x = 4;
      let y = r.top; if (y + h > vh - 4) y = vh - h - 4; if (y < 60) y = 60;
      tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    });
    list.addEventListener('mouseleave', () => { cur = null; tip.classList.remove('lc-show'); });
    list.addEventListener('click', () => { cur = null; tip.classList.remove('lc-show'); });
    hideCardTip = () => { if (cur) { cur = null; tip.classList.remove('lc-show'); } };
  }
  let hideCardTip = null;
  window.addEventListener('scroll', () => { if (hideCardTip) hideCardTip(); }, { passive: true, capture: true });
  function moreOf(m, it, R, mine) {
      const more = el('div', 'lc-li-more');
      const side = el('div', 'lc-li-side');
      const h = (t) => side.appendChild(el('div', 'lc-li-h', t));
      const sl = simsFor(it);
      if (sl.length) {
        h('Sims in their own gear');
        sl.forEach((x) => side.appendChild(whoRow({ cls: x.r.class, name: x.r.name, val: (x.pct >= 0 ? '+' : '') + x.pct.toFixed(2) + '%', color: L.classColor(x.r.class) })));
      }
      if (mine && mine.any) {
        h('Your raiders (claim and 1%)');
        if (!mine.list.length) side.appendChild(el('div', 'lc-hint', 'Nobody with a claim gains 1% or more.'));
        mine.list.forEach((x) => side.appendChild(whoRow({ cls: x.r.class, name: x.r.name, val: '+' + x.net.toFixed(2) + '%', color: L.classColor(x.r.class), title: L.shortSpec(x.spec.spec) })));
      }
      h('Specs');
      const all = collapse(m, R.claims);
      if (!all.length) side.appendChild(el('div', 'lc-hint', 'No spec gains from its plain stats.'));
      all.forEach((x) => side.appendChild(whoRow({ cls: x.cls, name: x.name, val: Math.round(x.v * 100) + '%' })));
      const acts = el('div', 'lc-li-acts');
      const go = el('button', 'lc-btn lc-btn-sm'); go.type = 'button'; go.append(L.glyph('open', 14), document.createTextNode(' Loot decision'));
      go.addEventListener('click', () => { if (L.loadDrop) L.loadDrop(it); L.openTab('loot'); });
      acts.appendChild(go); side.appendChild(acts);
      more.appendChild(side);
      return more;
  }

  function wire(attr, key) {
    document.querySelectorAll(`[data-${attr}]`).forEach((b) => b.addEventListener('click', () => {
      S[key] = b.dataset[attr];
      document.querySelectorAll(`[data-${attr}]`).forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      dash.draw('examples');
    }));
  }
  wire('xmode', 'xMode'); wire('xgroup', 'xGroup');
  // a click outside an open tile closes it (only its class changes here; its card is rebuilt when opened again)
  document.addEventListener('click', (e) => {
    if (e.target.closest && e.target.closest('.lc-xlist .lc-li')) return;
    document.querySelectorAll('.lc-xlist .lc-li.lc-open').forEach((o) => { o.classList.remove('lc-open'); const b = o.querySelector('.lc-li-main'); if (b) b.setAttribute('aria-expanded', 'false'); });
    S.xSel = null;
  });
  for (const id of ['x-raid', 'x-class', 'x-roles', 'x-all']) if ($(id)) $(id).addEventListener('change', () => dash.draw('examples'));

  dash.draw('examples', (box) => {
    const m = L.model();
    if (m.status !== 'ok') { L.placeholder(box, L.statusText(m)); return; }
    if (!LOOT) { loadLoot(); L.placeholder(box, lootErr || 'Loading the raid loot…'); return; }
    dash.data('raid_items');
    const raid = $('x-raid') ? $('x-raid').value : '', cls = $('x-class') ? $('x-class').value : '';
    const hideRoles = $('x-roles') ? $('x-roles').checked : false;
    const showAll = $('x-all') ? $('x-all').checked : false;
    const stamp = L.rosterStamp ? L.rosterStamp() : null;
    if (L.unchanged(box, [S.xMode, S.xGroup, raid, cls, hideRoles, showAll, S.claim, S.hit, S.gear, S.armor, [...S.classes].join(','), [...(S.raiderOff || [])].join(','), L.idOf(stamp), L.idOf(m), L.idOf(LOOT), L.idOf(L.simStamp && L.simStamp())].join('|'))) return;
    const groups = new Map();
    let hidden = 0;
    for (const it of LOOT) {
      if (raid && it.raid !== raid) continue;
      if (hideRoles && role(it)) continue;
      const R = ranking(m, it);
      const mine = S.xMode === 'raiders' ? raidersFor(it, R) : null;
      // the same drops in the same order in both views: a drop is listed when a raider gains 1% in the sims or a spec has a claim
      const sl = simsFor(it);
      if (!showAll && !(sl.length && sl[0].pct >= 1) && !R.claims.length) { hidden++; continue; }
      if (cls) {
        if (!sl.some((x) => x.r.class === cls && x.pct >= 0.3) && !R.claims.some((x) => x.s.class === cls)) continue;
      }
      const g = S.xGroup === 'boss' ? it.boss : S.xGroup === 'role' ? roleGroup(it, R) : armorGroup(it);
      if (!groups.has(g)) groups.set(g, { raid: it.raid, items: [] });
      groups.get(g).items.push({ it, R, mine, best: sl && sl.length ? sl[0].pct : -99 });
    }
    if (!groups.size) { L.placeholder(box, cls ? 'Nothing here for that class.' : hidden ? 'Nobody gains from these drops. Tick “Show all drops” to list them.' : 'Nothing to show.'); return; }
    const order = S.xGroup === 'armor' ? ARMOR_ORDER : S.xGroup === 'role' ? ROLE_ORDER : null;
    const keys = [...groups.keys()].sort((a, b) => (order ? order.indexOf(a) - order.indexOf(b) : 0));
    const frag = document.createDocumentFragment();
    for (const k of keys) {
      const g = groups.get(k);
      const sec = el('section', 'lc-xsec');
      const hd = el('h3', 'lc-xsec-h'); hd.append(el('span', 'lc-xsec-t', k), el('span', 'lc-xsec-n', S.xGroup === 'boss' ? `${g.raid} · ${g.items.length} drop${g.items.length === 1 ? '' : 's'}` : `${g.items.length} drop${g.items.length === 1 ? '' : 's'}`));
      sec.appendChild(hd);
      const listEl = el('div', 'lc-xsec-list');
      for (const x of g.items) listEl.appendChild(itemRow(m, x.it, x.R, x.mine));
      sec.appendChild(listEl);
      frag.appendChild(sec);
    }
    const byId = new Map(); for (const g of groups.values()) for (const x of g.items) byId.set(String(x.it.id), x.it);
    if (hidden) frag.appendChild(el('p', 'lc-note lc-xhidden', `${hidden} drop${hidden === 1 ? '' : 's'} nobody gains from ${hidden === 1 ? 'is' : 'are'} not listed. Tick “Show all drops” to see ${hidden === 1 ? 'it' : 'them'}.`));
    box.replaceChildren(frag);
    hoverTip(box, byId);
  });
})();
