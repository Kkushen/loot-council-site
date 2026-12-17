// Loot decision tab: the drop, the verdict tiles and every spec's claim.
(function () {
  const L = window.LCM, S = L.S;
  L.follow('itemcheck', 'verdict', 'raider-rank');
  const ARMOR_SLOTS = ['Head', 'Shoulder', 'Chest', 'Wrist', 'Hands', 'Waist', 'Legs', 'Feet'];
  const SLOT_OF = (s) => (s === 'Shield' ? 'Held in off hand' : s);
  const valOf = (id, dflt) => { const el = document.getElementById(id); return el ? el.value : dflt; };
  function readStats(attr) {
    const out = {};
    document.querySelectorAll(`[data-${attr}]`).forEach((inp) => { const v = parseFloat(inp.value); if (v > 0) out[inp.getAttribute(`data-${attr}`)] = v; });
    return out;
  }
  function fillInputs(attr, item) {
    document.querySelectorAll(`[data-${attr}]`).forEach((inp) => {
      const v = item ? item[inp.getAttribute(`data-${attr}`)] : null;
      inp.value = v == null || v === '' || +v === 0 ? '' : String(+v);
    });
    if (attr === 'istat' && item) {
      // open "More stats" when the item has any of them
      const box = document.getElementById('i-stats-more'); const more = box ? box.closest('details') : null;
      const has = [...document.querySelectorAll('#i-stats-more [data-istat]')].some((i) => i.value !== '');
      if (more && has) more.open = true;
    }
  }
  let nameIdx = null;
  function findItem(name) {
    const d = L.data('raid_items');
    if (d.status !== 'ok' || !name) return null;
    if (!L.sameRows(nameIdx, d.data)) nameIdx = { src: d.data, sig: L.sigOf(d.data), map: new Map(d.data.map((r) => [r.name.toLowerCase(), r])) };
    return nameIdx.map.get(name.trim().toLowerCase()) || null;
  }
  // The drop as the page's other parts read it.
  L.drop = () => {
    const stats = readStats('istat');
    const slot = valOf('i-slot', 'Neck');
    const armor = ARMOR_SLOTS.includes(slot) ? valOf('i-armor', 'None') : 'None';
    const wtype = valOf('i-wtype', 'Any');
    return { stats, slot, armor, wtype, item: S.pickedItem || null };
  };
  L.findItem = findItem;
  // weapon type of an item into the drop's Weapon field
  const setKind = (it) => { const w = document.getElementById('i-wtype'); if (w) w.value = (it && it.wtype) || 'Any'; };
  // load an item as the drop (used by the Examples tab)
  L.loadDrop = (it) => {
    S.pasteMsg = '';
    S.pickedItem = it;
    fillInputs('istat', it);
    const a = document.getElementById('i-armor'); if (a) a.value = it.armor && L.ARMOR_RANK[it.armor] != null ? it.armor : 'None';
    const sl = document.getElementById('i-slot'); if (sl && it.slot) sl.value = SLOT_OF(it.slot); setKind(it);
    const f = document.getElementById('i-find'); if (f) f.value = it.name || '';
    dash.draw('item-note'); dash.draw('itemcheck'); dash.draw('verdict'); dash.draw('raider-rank'); dash.draw('drop-tip');
  };
  const redrawDrop = () => { const b = document.getElementById('i-calc'); if (b) b.classList.remove('lc-dirty'); dash.draw('drop-tip'); dash.draw('itemcheck'); dash.draw('verdict'); dash.draw('raider-rank'); };

  // ---------- paste an item: the addon's /lc item text, or a tooltip copied as text ----------
  const EQUIP = { INVTYPE_HEAD: 'Head', INVTYPE_NECK: 'Neck', INVTYPE_SHOULDER: 'Shoulder', INVTYPE_CLOAK: 'Back', INVTYPE_CHEST: 'Chest', INVTYPE_ROBE: 'Chest', INVTYPE_WRIST: 'Wrist',
    INVTYPE_HAND: 'Hands', INVTYPE_WAIST: 'Waist', INVTYPE_LEGS: 'Legs', INVTYPE_FEET: 'Feet', INVTYPE_FINGER: 'Finger', INVTYPE_TRINKET: 'Trinket', INVTYPE_2HWEAPON: 'Two-hand',
    INVTYPE_WEAPON: 'One-hand', INVTYPE_WEAPONMAINHAND: 'Main hand', INVTYPE_WEAPONOFFHAND: 'Off hand', INVTYPE_HOLDABLE: 'Held in off hand', INVTYPE_SHIELD: 'Held in off hand',
    INVTYPE_RANGED: 'Ranged', INVTYPE_RANGEDRIGHT: 'Ranged', INVTYPE_THROWN: 'Ranged', INVTYPE_RELIC: 'Ranged' };
  const TIP_SLOTS = [['two-hand', 'Two-hand'], ['one-hand', 'One-hand'], ['main hand', 'Main hand'], ['off hand', 'Off hand'], ['held in off-hand', 'Held in off hand'], ['shield', 'Held in off hand'],
    ['ranged', 'Ranged'], ['wand', 'Ranged'], ['thrown', 'Ranged'], ['relic', 'Ranged'], ['head', 'Head'], ['neck', 'Neck'], ['shoulder', 'Shoulder'], ['back', 'Back'], ['chest', 'Chest'],
    ['wrist', 'Wrist'], ['hands', 'Hands'], ['waist', 'Waist'], ['legs', 'Legs'], ['feet', 'Feet'], ['finger', 'Finger'], ['trinket', 'Trinket']];
  const SCHOOL = { shadow: 'sp_shadow', fire: 'sp_fire', frost: 'sp_frost', arcane: 'sp_arcane', nature: 'sp_nature', holy: 'sp_holy' };
  const SUBTYPE = { 'One-Handed Axes': 'Axe', 'Two-Handed Axes': 'Axe', Daggers: 'Dagger', 'Fist Weapons': 'Fist', 'One-Handed Maces': 'Mace', 'Two-Handed Maces': 'Mace', Polearms: 'Polearm', Staves: 'Staff',
    'One-Handed Swords': 'Sword', 'Two-Handed Swords': 'Sword', Bows: 'Bow', Crossbows: 'Crossbow', Guns: 'Gun', Thrown: 'Thrown', Wands: 'Wand', Idols: 'Idol', Librams: 'Libram', Totems: 'Totem', Shields: 'Shield' };
  function parsePasted(text) {
    const t = text.trim();
    if (/^LCI:/.test(t)) {
      const d = JSON.parse(t.slice(4));
      const stats = {}; let wdps = 0;
      for (const [k, v] of Object.entries(d.stats || {})) { const m = L.API_KEYS[k]; if (m === 'wdps') wdps = +v; else if (m) stats[m] = (stats[m] || 0) + +v; }
      const slot = EQUIP[d.equipLoc] || null;
      if (wdps) stats[slot === 'Ranged' ? 'rng_dps' : slot === 'Off hand' ? 'oh_dps' : 'mh_dps'] = wdps;
      const db = d.id ? (dash.data('raid_items').data || []).find((r) => String(r.item_id) === String(d.id)) : null;
      return { name: d.name, slot, armor: ['Cloth', 'Leather', 'Mail', 'Plate'].includes(d.subType) ? d.subType : 'None', wtype: SUBTYPE[d.subType], stats, ilvl: d.ilvl, db };
    }
    const lines = t.split(String.fromCharCode(10)).map((x) => x.trim()).filter(Boolean);
    const known = findItem(lines[0] || '');
    if (known) return { name: known.name, db: known };
    const stats = {}; let slot = null, armor = 'None';
    const add = (k, v) => { stats[k] = (stats[k] || 0) + v; };
    for (const raw of lines) {
      const l = raw.toLowerCase();
      let m;
      if ((m = l.match(/^[+]?([0-9]+) (strength|agility|intellect|spirit)/))) add({ strength: 'str', agility: 'agi', intellect: 'int', spirit: 'spi' }[m[2]], +m[1]);
      if ((m = l.match(/[+]([0-9]+) ranged attack power/)) || (m = l.match(/ranged attack power by ([0-9]+)/))) add('rap', +m[1]);
      else if ((m = l.match(/[+]([0-9]+) attack power/)) || (m = l.match(/attack power by ([0-9]+)/))) add('ap', +m[1]);
      if ((m = l.match(/damage (?:and healing )?done by (shadow|fire|frost|arcane|nature|holy) spells and effects by up to ([0-9]+)/))) add(SCHOOL[m[1]], +m[2]);
      else if ((m = l.match(/damage (?:and healing )?done by magical spells and effects by up to ([0-9]+)/)) || (m = l.match(/[+]([0-9]+) spell (?:power|damage)/))) add('sp', +m[1]);
      if ((m = l.match(/chance to hit (?:with spells )?by ([0-9]+)%/))) add('hit', 10 * +m[1]);
      if ((m = l.match(/critical strike (?:with spells )?by ([0-9]+)%/))) add('crit', 10 * +m[1]);
      if ((m = l.match(/[+]?([0-9]+) (hit|critical strike|crit|haste|expertise|armor penetration) rating/)) || (m = l.match(/(hit|critical strike|haste|expertise) rating by ([0-9]+)/))) {
        const n = /^[0-9]/.test(m[1]) ? +m[1] : +m[2], w = /^[0-9]/.test(m[1]) ? m[2] : m[1];
        add({ hit: 'hit', 'critical strike': 'crit', crit: 'crit', haste: 'haste', expertise: 'exp', 'armor penetration': 'arp' }[w], n);
      }
      if ((m = l.match(/([0-9]+) mana (?:per|every) 5 sec/))) add('mp5', +m[1]);
      if ((m = l.match(/[(]([0-9.]+) damage per second[)]/))) add('wdps', +m[1]);
      if (!slot) { const hit = TIP_SLOTS.find(([w]) => l === w || l.startsWith(w + ' ') || l.startsWith(w + String.fromCharCode(9))); if (hit) slot = hit[1]; }
      const am = l.match(/(?:^|[^a-z])(cloth|leather|mail|plate)(?:[^a-z]|$)/); if (am && !/^(equip|use|chance)/.test(l)) armor = am[1][0].toUpperCase() + am[1].slice(1);
    }
    if (stats.wdps) { stats[slot === 'Ranged' ? 'rng_dps' : slot === 'Off hand' ? 'oh_dps' : 'mh_dps'] = stats.wdps; delete stats.wdps; }
    return { name: lines[0] || 'Pasted item', slot, armor, stats };
  }
  const pasteBtn = document.getElementById('i-paste-btn');
  if (pasteBtn) pasteBtn.addEventListener('click', () => {
    const box = document.getElementById('i-paste');
    let p;
    try { p = parsePasted(box ? box.value : ''); } catch (e) { S.pasteMsg = 'That text could not be read. Copy it again with /lc item.'; dash.draw('item-note'); return; }
    const it = p.db || { name: p.name, raid: 'Pasted', slot: p.slot || valOf('i-slot', 'Neck'), armor: p.armor || 'None', wtype: p.wtype, ilvl: p.ilvl || '?', ...p.stats };
    if (!p.db && !Object.keys(p.stats || {}).length) { S.pasteMsg = 'No stats found in that text.'; dash.draw('item-note'); return; }
    S.pasteMsg = '';
    S.pickedItem = it;
    fillInputs('istat', it);
    const a = document.getElementById('i-armor'); if (a) a.value = it.armor && L.ARMOR_RANK[it.armor] != null ? it.armor : 'None';
    const sl = document.getElementById('i-slot'); if (sl && it.slot) sl.value = SLOT_OF(it.slot); setKind(it);
    if (find) find.value = it.name || '';
    dash.draw('item-note'); redrawDrop();
  });

  // ---------- listeners ----------
  // typing stats only marks the drop as changed; Calculate (or Enter) works it out
  const calcBtn = document.getElementById('i-calc');
  const markDirty = () => { if (calcBtn) calcBtn.classList.add('lc-dirty'); };
  const calcNow = () => { dash.draw('item-note'); redrawDrop(); };
  if (calcBtn) calcBtn.addEventListener('click', calcNow);
  document.querySelectorAll('[data-istat]').forEach((el) => el.addEventListener('input', () => { S.pickedItem = null; markDirty(); }));
  document.querySelectorAll('[data-cstat]').forEach((el) => el.addEventListener('input', markDirty));
  document.querySelectorAll('[data-istat], [data-cstat]').forEach((el) => el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); calcNow(); } }));
  ['i-slot', 'i-armor', 'i-wtype'].forEach((id) => { const el = document.getElementById(id); if (el) el.addEventListener('change', markDirty); });
  const find = document.getElementById('i-find');
  if (find) find.addEventListener('change', (e) => {
    const it = findItem(e.target.value);
    if (!it) return;
    S.pickedItem = it;
    fillInputs('istat', it);
    const a = document.getElementById('i-armor'); if (a) a.value = it.armor && L.ARMOR_RANK[it.armor] != null ? it.armor : 'None';
    const sl = document.getElementById('i-slot'); if (sl) sl.value = SLOT_OF(it.slot); setKind(it);
    dash.draw('item-note'); redrawDrop();
  });
  const cfind = document.getElementById('c-find');
  if (cfind) cfind.addEventListener('change', (e) => { const it = findItem(e.target.value); if (!it) return; fillInputs('cstat', it); dash.draw('itemcheck'); });
  const cclear = document.getElementById('c-clear');
  if (cclear) cclear.addEventListener('click', () => { fillInputs('cstat', null); if (cfind) cfind.value = ''; dash.draw('itemcheck'); });
  const iclear = document.getElementById('i-clear');
  if (iclear) iclear.addEventListener('click', () => { fillInputs('istat', null); if (find) find.value = ''; S.pickedItem = null; setKind(null); dash.draw('item-note'); redrawDrop(); });

  // ---------- search the current raids' drops; the picked one shows as the game's tooltip with its sims ----------
  const lsq = document.getElementById('ls-q');
  function lootMatches(q) {
    const all = L.raidLoot ? L.raidLoot() : null;
    if (!all || !q) return [];
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return all.filter((it) => { const t = (it.name + ' ' + it.boss + ' ' + it.raid + ' ' + it.slot + ' ' + (it.armor || '') + ' ' + (it.wtype || '')).toLowerCase(); return words.every((w) => t.includes(w)); })
      .sort((a, b) => (a.name.toLowerCase().startsWith(words[0]) ? 0 : 1) - (b.name.toLowerCase().startsWith(words[0]) ? 0 : 1) || a.name.localeCompare(b.name));
  }
  function pickLoot(it) {
    if (lsq) lsq.value = '';
    L.loadDrop(it); S.pickedItem = it;
    dash.draw('loot-search'); dash.draw('drop-tip');
  }
  if (lsq) {
    lsq.addEventListener('input', () => dash.draw('loot-search'));
    lsq.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const m = lootMatches(lsq.value.trim()); if (m.length) { e.preventDefault(); pickLoot(m[0]); } } else if (e.key === 'Escape') { lsq.value = ''; dash.draw('loot-search'); } });
  }
  const bestSim = (it) => { const l = L.simsForItem ? L.simsForItem(it.id).filter((x) => S.classes.has(x.r.class)) : []; return l.length ? l[0] : null; };
  dash.draw('loot-search', (box) => {
    const q = lsq ? lsq.value.trim() : '';
    box.replaceChildren();
    if (!q) return;
    const all = L.raidLoot ? L.raidLoot() : null;
    if (!all) { box.appendChild(Object.assign(document.createElement('div'), { className: 'lc-hint', textContent: 'Loading the raid loot…' })); return; }
    const m = lootMatches(q);
    if (!m.length) { box.appendChild(Object.assign(document.createElement('div'), { className: 'lc-hint', textContent: 'No raid drop matches.' })); return; }
    for (const it of m.slice(0, 12)) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'lc-ls-row';
      b.appendChild(L.gameIcon(L.slotGlyph ? L.slotGlyph(it) : it.slot, it.q, it.ilvl, 30, it.id));
      const t = document.createElement('span'); t.className = 'lc-ls-t';
      const n = document.createElement('span'); n.className = 'lc-ls-n'; n.textContent = it.name; n.style.color = L.qualityColor(it.q);
      const s = document.createElement('span'); s.className = 'lc-ls-s'; s.textContent = `${it.boss} · ${it.raid}`;
      t.append(n, s); b.appendChild(t);
      const bs = bestSim(it);
      if (bs && bs.pct >= 0.3) { const g = document.createElement('span'); g.className = 'lc-ls-g'; g.append(L.emblem(bs.r.class, 14), document.createTextNode(`+${bs.pct.toFixed(1)}%`)); g.title = `Best in the sims: ${bs.r.name}`; b.appendChild(g); }
      b.addEventListener('click', () => pickLoot(it));
      box.appendChild(b);
    }
    if (m.length > 12) box.appendChild(Object.assign(document.createElement('div'), { className: 'lc-hint', textContent: `${m.length - 12} more: type more of the name.` }));
  });
  let lastPickedBoss = null;
  // ---------- boss loot: pick a boss, its drops listed; one click loads a drop ----------
  dash.draw('quick-drops', (box) => {
    const all = L.raidLoot ? L.raidLoot() : null;
    if (L.unchanged(box, [all ? all.length : 0, S.qdBoss, S.pickedItem && (S.pickedItem.id || S.pickedItem.item_id), L.idOf(L.simStamp && L.simStamp()), [...S.classes].join(',')].join('|'))) return;
    box.replaceChildren();
    if (!all || !all.length) return;
    const bosses = [];
    for (const it of all) { const k = it.raid + '|' + it.boss; if (!bosses.some((b) => b.k === k)) bosses.push({ k, raid: it.raid, boss: it.boss }); }
    const picked = S.pickedItem && all.find((x) => String(x.id) === String(S.pickedItem.id != null ? S.pickedItem.id : S.pickedItem.item_id));
    // a newly picked drop brings its boss's loot up
    const pk = picked ? picked.raid + '|' + picked.boss : null;
    if (pk && pk !== lastPickedBoss) { S.qdBoss = pk; }
    lastPickedBoss = pk;
    if (!S.qdBoss || !bosses.some((b) => b.k === S.qdBoss)) S.qdBoss = pk || bosses[0].k;
    const head = document.createElement('div'); head.className = 'lc-qd-h';
    const h = document.createElement('h3'); h.className = 'lc-h'; h.textContent = 'Boss loot';
    const sel = document.createElement('select'); sel.className = 'dash-select'; sel.setAttribute('aria-label', 'Boss');
    let og = null, lastRaid = null;
    for (const b of bosses) {
      if (b.raid !== lastRaid) { og = document.createElement('optgroup'); og.label = b.raid; sel.appendChild(og); lastRaid = b.raid; }
      og.appendChild(new Option(b.boss, b.k));
    }
    sel.value = S.qdBoss;
    sel.addEventListener('change', () => { S.qdBoss = sel.value; dash.draw('quick-drops'); });
    head.append(h, sel);
    box.appendChild(head);
    const list = document.createElement('div'); list.className = 'lc-qd-list';
    const items = all.filter((it) => it.raid + '|' + it.boss === S.qdBoss && !it.token);
    for (const it of items) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'lc-qd-row' + (picked && picked === it ? ' lc-on' : '');
      b.style.setProperty('--q', L.GAME_Q[it.q != null ? +it.q : 4]);
      b.appendChild(L.gameIcon(L.slotGlyph ? L.slotGlyph(it) : it.slot, it.q, null, 26, it.id));
      const t = document.createElement('span'); t.className = 'lc-qd-t';
      const n = document.createElement('span'); n.className = 'lc-qd-n'; n.textContent = it.name;
      const sub = document.createElement('span'); sub.className = 'lc-qd-s'; sub.textContent = [it.slot, it.armor && it.armor !== 'None' ? it.armor : '', it.drop ? it.drop + '%' : ''].filter(Boolean).join(' · ');
      t.append(n, sub); b.appendChild(t);
      const bs = bestSim(it);
      if (bs && bs.pct >= 0.3) { const g = document.createElement('span'); g.className = 'lc-qd-g'; const p = document.createElement('span'); p.className = 'lc-pct' + (bs.pct >= 1 ? ' lc-big' : ''); p.textContent = `+${bs.pct.toFixed(1)}%`; g.append(L.emblem(bs.r.class, 16), p); g.title = `Best in the sims: ${bs.r.name}`; b.appendChild(g); }
      b.addEventListener('click', () => { pickLoot(it); dash.draw('quick-drops'); });
      list.appendChild(b);
    }
    if (!items.length) { const d = document.createElement('div'); d.className = 'lc-hint'; d.textContent = 'Only tier tokens drop here.'; list.appendChild(d); }
    box.appendChild(list);
  });
  dash.draw('drop-tip', (box) => {
    box.replaceChildren();
    const it = S.pickedItem;
    if (!it) return;
    const base = it.q != null ? it : { ...it, q: it.quality, effect: it.has_effect, id: it.id != null ? it.id : it.item_id };
    const tt = L.itemTip(base);
    const who = document.createElement('div'); who.className = 'lc-tt-who';
    const l = L.simsForItem ? L.simsForItem(base.id).filter((x) => S.classes.has(x.r.class)) : [];
    const row = (x) => { const d = document.createElement('div'); d.className = 'lc-who lc-who-top'; const n = document.createElement('span'); n.className = 'lc-who-n'; n.textContent = x.r.name; n.style.color = L.classColor(x.r.class); const v = document.createElement('span'); v.className = 'lc-who-v'; v.textContent = (x.pct >= 0 ? '+' : '') + x.pct.toFixed(1) + '%'; d.append(L.emblem(x.r.class, 18), n, v); return d; };
    if (!l.length) { const d = document.createElement('div'); d.className = 'lc-tt-none'; d.textContent = 'Not simmed for your raiders: see the estimates below.'; who.appendChild(d); }
    else {
      const h = document.createElement('div'); h.className = 'lc-tt-h'; h.textContent = 'Sims in their own gear'; who.appendChild(h);
      for (const x of l.slice(0, 8)) who.appendChild(row(x));
    }
    tt.appendChild(who);
    box.appendChild(tt);
  });

  // Start with a real drop so nothing is empty.
  dash.onData(() => {
    if (S.didDefault) return;
    const it = findItem('Drake Fang Talisman');
    if (!it) return;
    S.didDefault = true;
    S.pickedItem = it;
    fillInputs('istat', it);
    if (find) find.value = it.name;
    const sl = document.getElementById('i-slot'); if (sl) sl.value = SLOT_OF(it.slot); setKind(it);
  });

  // ---------- drawings ----------
  const listSig = new WeakMap();
  dash.draw('item-list', (el) => {
    const d = dash.data('raid_items');
    // thousands of options: built again only when the item list itself changes
    const sig = d.status === 'ok' ? L.sigOf(d.data) : d.status;
    if (listSig.get(el) === sig && el.childElementCount) return;
    listSig.set(el, sig);
    el.replaceChildren();
    if (d.status !== 'ok') return;
    for (const r of d.data) { const o = document.createElement('option'); o.value = r.name; o.label = `${r.raid} · ${r.slot}${r.armor && r.armor !== 'None' ? ' · ' + r.armor : ''} · ilvl ${r.ilvl}`; el.appendChild(o); }
  });
  dash.draw('item-note', (el) => {
    const it = S.pickedItem;
    if (S.pasteMsg) { el.textContent = S.pasteMsg; return; }
    if (!it) { el.textContent = 'Type the stats of a hidden drop, or find an item to fill them in.'; return; }
    const bits = [it.classic ? `${it.name}: ${it.raid}, ${it.slot}${it.armor && it.armor !== 'None' ? ', ' + it.armor : ''}. Classic stats; the Forever version may differ.` : it.raid === 'Pasted' ? `${it.name}: read from pasted text${it.slot ? ', ' + it.slot : ''}${it.armor && it.armor !== 'None' ? ', ' + it.armor : ''}. Check the stats below.` : `${it.name}: ${it.raid === 'Other source' ? 'no drop source in the database' : it.raid}, ${it.slot}${it.armor !== 'None' ? ', ' + it.armor : ''}, item level ${it.ilvl}.`];
    if (String(it.has_effect) === 'true') bits.push('Has a proc or use effect that is not counted.');
    if (it.set) bits.push(`Part of ${it.set}; set bonuses not counted.`);
    el.textContent = bits.join(' ');
  });

  dash.draw('verdict', (el) => {
    const m = L.model();
    el.replaceChildren();
    const div = (cls, t) => { const d = document.createElement('div'); if (cls) d.className = cls; if (t != null) d.textContent = t; return d; };
    if (m.status !== 'ok') { el.appendChild(div('lc-v-empty', L.statusText(m))); return; }
    const drop = L.drop();
    if (!Object.keys(drop.stats).length) { el.appendChild(div('lc-v-empty', 'Enter the drop to see who should get it.')); return; }
    const specs = L.fitList(m.specs.filter((s) => L.eligible(s, drop.armor) && L.slotOk(s, drop.slot, drop.wtype)), drop.stats, m.costs).sort((a, b) => b.v - a.v);
    const best = specs.length ? specs[0].v : 0;
    const claims = specs.filter((x) => best > 0 && x.v >= S.claim * best);
    const R = L.rankRaiders ? L.rankRaiders(drop) : null;
    const winners = R ? R.ok.filter((x) => x.net >= 1) : [];
    const top = winners[0] || (R && R.ok[0]) || null;
    const main = div('lc-v-main'), side = div('lc-v-side');
    const row = (k, v, cls) => { const r = div('lc-v-row'); const a = document.createElement('span'); a.textContent = k; const b = document.createElement('span'); b.textContent = v; if (cls) b.className = cls; r.append(a, b); side.appendChild(r); };
    if (top) {
      main.appendChild(L.emblem(top.spec.class, 40));
      const t = div(); t.style.minWidth = '0';
      t.append(div('lc-v-k', winners.length ? 'Biggest upgrade among your raiders' : 'Biggest upgrade, but under 1%'), div('lc-v-name', top.r.name));
      const up = div('lc-v-up'); const b = document.createElement('b'); b.textContent = L.fmtPct(top.net); if (top.net >= 1) b.className = 'lc-good';
      up.append(b, document.createTextNode(` upgrade · ${L.shortSpec(top.spec.spec)}`)); t.appendChild(up); main.appendChild(t);
    } else if (specs.length && best > 0) {
      main.appendChild(L.emblem(specs[0].s.class, 40));
      const t = div(); t.style.minWidth = '0';
      t.append(div('lc-v-k', R && R.rows.length ? 'None of your raiders can use it. Best spec:' : 'Best spec (no raiders imported yet)'), div('lc-v-name', L.shortSpec(specs[0].s.spec)), div('lc-v-up', `${Math.round(best * 100)}% fit · ${L.fmtPct(specs[0].g)} DPS`));
      main.appendChild(t);
    } else main.appendChild(div('lc-v-k', 'No eligible spec gains from this drop.'));
    if (R && R.rows.length) row('Raiders gaining 1% or more', `${winners.length} of ${R.rows.length}`, winners.length ? 'lc-good' : '');
    if (winners.length > 1) row('Also gaining', winners.slice(1, 4).map((x) => x.r.name).join(', ') + (winners.length > 4 ? '…' : ''));
    if (specs.length && best > 0) row('Fits best', `${L.shortSpec(specs[0].s.spec)} ${Math.round(best * 100)}%`);
    el.append(main, side);
  });

  dash.draw('itemcheck', (el) => {
    const m = L.model();
    if (m.status !== 'ok') { L.placeholder(el, L.statusText(m)); return; }
    dash.data('raid_items'); // redraw once the item list (and the default item) arrives
    const drop = L.drop();
    const item = drop.stats;
    const cur = readStats('cstat');
    const hasCur = Object.keys(cur).length > 0;
    if (!Object.keys(item).length) { L.placeholder(el, 'Enter the stats of a drop, or find an item, to see who has a claim.'); return; }
    const fits = new Map(L.fitList(m.specs, item, m.costs).map((x) => [x.s, x.v]));
    const rows = m.specs.map((s) => {
      const g = L.itemValue(s, item), c = hasCur ? L.itemValue(s, cur) : 0, v = 100 * fits.get(s);
      let why = '';
      if (!S.classes.has(s.class)) why = 'not in your raid';
      else if (!L.armorOk(s, drop.armor)) why = S.armor === 'own' ? `not ${s.armor.toLowerCase()}` : `can't wear ${drop.armor.toLowerCase()}`;
      else if (!L.canWield(s.class, drop.slot, drop.wtype)) why = `can't use ${String(drop.wtype).toLowerCase()}s`;
      else if (!L.slotOk(s, drop.slot)) why = `uses ${s.weapon_setup ? s.weapon_setup.toLowerCase() : 'another weapon setup'}`;
      return { s, v, g, net: g - c, why };
    });
    // specs whose stat mix the item misses by far are not interested, whatever they could gain
    const topFit = d3.max(rows.filter((r) => !r.why), (r) => r.v) || 0;
    rows.forEach((r) => { if (!r.why && r.v < 0.5 * topFit) r.why = 'wrong stats'; });
    const ok = rows.filter((r) => !r.why).sort((a, b) => b.v - a.v);
    const out = rows.filter((r) => r.why).sort((a, b) => b.v - a.v);
    const best = ok.length ? ok[0].v : 0;
    ok.forEach((r) => { r.claim = best > 0 && r.v >= S.claim * best; });
    const shownOk = S.allSpecs ? ok : ok.slice(0, 8);
    const shownOut = S.allSpecs ? out : [];
    const list = [...shownOk, ...shownOut];
    el.replaceChildren();
    const W = el.clientWidth, rowH = 22, labW = Math.min(240, W * 0.4), rightW = hasCur ? 170 : 64;
    const H = list.length * rowH + 44;
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', 'Bar chart of how well the drop fits each spec');
    const vmax = Math.max(d3.max(list, (r) => r.v) || 0, 0.0001);
    const x = d3.scaleLinear().domain([Math.min(0, d3.min(list, (r) => r.v)), vmax]).range([labW, W - rightW]);
    const yOf = (i) => 26 + i * rowH + (i >= shownOk.length ? 16 : 0);
    if (best > 0) {
      const cx = x(best * S.claim);
      svg.append('rect').attr('x', cx).attr('y', 14).attr('width', Math.max(0, x(best) - cx)).attr('height', yOf(shownOk.length) - 18).style('fill', 'var(--cds-chart-reference)').style('fill-opacity', 0.12);
      svg.append('line').attr('x1', cx).attr('x2', cx).attr('y1', 10).attr('y2', yOf(shownOk.length) - 4).style('stroke', 'var(--color-fg)').style('stroke-dasharray', '4 3');
      svg.append('text').attr('x', cx + 4).attr('y', 10).style('font-size', '11px').attr('class', 'muted').text(`claim line ${Math.round(S.claim * 100)}%`);
      // legend: gold has a claim, grey falls under the line
      const lg = svg.append('g').attr('transform', `translate(${labW}, 1)`);
      [['#d4a84f', 'at or above the line'], ['#4a4944', 'below']].forEach(([c, t], i) => {
        const gx = i ? 150 : 0;
        lg.append('rect').attr('x', gx).attr('y', 2).attr('width', 9).attr('height', 9).attr('rx', 2).style('fill', c);
        lg.append('text').attr('x', gx + 14).attr('y', 10).style('font-size', '11px').attr('class', 'muted').text(t);
      });
    }
    if (shownOut.length) svg.append('text').attr('x', 0).attr('y', yOf(shownOk.length) + 2).style('font-size', '11px').attr('class', 'muted').text('Not for this item');
    list.forEach((r, i) => {
      const yy = yOf(i) + (i >= shownOk.length ? 6 : 0);
      const g = svg.append('g').style('opacity', r.why ? 0.42 : 1);
      const em = L.emblem(r.s.class, 14, true); em.setAttribute('x', 0); em.setAttribute('y', yy + rowH / 2 - 9); g.node().appendChild(em);
      g.append('text').attr('x', 20).attr('y', yy + rowH / 2 + 2).style('font-size', '12px').style('font-weight', r.claim ? 600 : 400).style('fill', r.claim ? 'var(--fg)' : 'var(--muted)').text(r.why ? `${r.s.spec} — ${r.why}` : r.s.spec);
      const x0 = x(0), x1 = x(r.v);
      g.append('rect').attr('x', Math.min(x0, x1)).attr('y', yy + 4).attr('width', Math.max(1, Math.abs(x1 - x0))).attr('height', rowH - 9).attr('rx', 3)
        .style('fill', r.why ? 'var(--surface-3)' : r.claim ? '#d4a84f' : '#4a4944');
      g.append('title').text(`${r.s.spec}: ${Math.round(r.v)}% of the item's budget is in stats this spec wants (weighted by how much), and it adds ${L.fmtPct(r.g)} DPS to the sim set`);
      g.append('text').attr('x', W - rightW + 8).attr('y', yy + rowH / 2 + 2).style('font-size', '12px').style('font-variant-numeric', 'tabular-nums').text(`${Math.round(r.v)}%`);
      if (hasCur && !r.why) {
        const good = r.net >= 1;
        g.append('text').attr('x', W - rightW + 64).attr('y', yy + rowH / 2 + 2).style('font-size', '12px').style('font-variant-numeric', 'tabular-nums')
          .style('fill', good ? 'var(--color-ok)' : r.net > 0 ? 'var(--color-fg-muted)' : 'var(--color-bad)')
          .text(`net ${L.fmtPct(r.net)} ${good ? '✓' : '✗'}`);
      }
    });
    if (ok.length > 8 || out.length) {
      const more = document.createElement('button'); more.type = 'button'; more.className = 'lc-link lc-showall';
      more.textContent = S.allSpecs ? 'Show the top 8' : `Show all ${ok.length + out.length} specs`;
      more.addEventListener('click', () => { S.allSpecs = !S.allSpecs; dash.draw('itemcheck'); });
      el.appendChild(more);
    }
  });
})();
