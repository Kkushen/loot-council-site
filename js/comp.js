// Raid comp: two 10-man Barrow Deeps groups and a bench. Drag raiders between them; the buffs each group has and the
// loot its raiders compete for update on the spot. The split is saved for everyone who opens the page.
(function () {
  const L = window.LCM, S = L.S;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const DOC = 'data/team/comp/main';
  const RAID = 'Barrow Deeps';
  const GROUPS = ['A1', 'A2', 'B1', 'B2'];
  // tanks and healers are not in the gear data: they are kept here (and in the saved split)
  const EXTRA = [
    { id: 'Slynx-Pala', name: 'Slynx', class: 'Paladin', spec: 'Protection', role: 'Tank' },
    { id: 'Warvid-Hellhammer', name: 'Warvid', class: 'Warrior', spec: 'Protection', role: 'Tank' },
    { id: 'Bunna-Bunnushka', name: 'Bunna', class: 'Druid', spec: 'Restoration', role: 'Healer' },
    { id: 'Garnix-Gemakt', name: 'Garnix', class: 'Priest', spec: 'Holy', role: 'Healer' },
    { id: 'Highlord-Fordring', name: 'Highlord', class: 'Paladin', spec: 'Holy', role: 'Healer' },
    { id: 'Mazel-Tof', name: 'Mazel', class: 'Shaman', spec: 'Restoration', role: 'Healer' },
  ];
  const OFFTANKS = ['Wajo', 'Bald', 'Floowi'];
  const ALTS = [['Kushen', 'Drushen']]; // one player: never in the same raid
  const LOOT_URL = '/_blob/dccfa6238201f34b2b7fa45329496e2f';
  let LOOT = window.LC_RAID_LOOT ? window.LC_RAID_LOOT.filter((x) => x.raid === RAID) : null, lootBusy = false;
  function loadLoot() {
    if (LOOT || lootBusy) return; lootBusy = true;
    fetch(LOOT_URL).then((r) => r.json()).then((d) => { LOOT = d.filter((x) => x.raid === RAID); dash.draw('comp'); }).catch(() => { lootBusy = false; });
  }

  // ---------- buffs: what a group has, from who is in it ----------
  const has = (ms, f) => ms.filter(f);
  const cls = (c) => (m) => m.class === c;
  const BUFFS = [
    { k: 'Battle Shout', g: 'Buffs', f: cls('Warrior') },
    { k: 'Trueshot Aura', g: 'Buffs', f: (m) => m.class === 'Hunter' && /Marks/.test(m.spec) },
    { k: '3% crit (Moonkin / LotP)', g: 'Buffs', f: (m) => m.class === 'Druid' && /Feral|Balance/.test(m.spec) },
    { k: 'Gift of the Wild', g: 'Buffs', f: cls('Druid') },
    { k: 'Fortitude', g: 'Buffs', f: cls('Priest') },
    { k: 'Arcane Brilliance', g: 'Buffs', f: cls('Mage') },
    { k: 'Windfury Totem', g: 'Buffs', f: cls('Shaman') },
    { k: 'Grace of Air (2nd shaman)', g: 'Buffs', n: 2, f: cls('Shaman') },
    { k: 'Strength of Earth', g: 'Buffs', f: cls('Shaman') },
    { k: 'Blessing of Kings', g: 'Buffs', f: cls('Paladin') },
    { k: 'Blessing of Might (2nd paladin)', g: 'Buffs', n: 2, f: cls('Paladin') },
    { k: 'Mana Spring', g: 'Group only', f: cls('Shaman') },
    { k: 'Devotion / Retribution Aura', g: 'Group only', f: cls('Paladin') },
    { k: 'Blood Pact', g: 'Group only', f: cls('Warlock') },
    { k: 'Mana Tide', g: 'Group only', f: (m) => m.class === 'Shaman' && /Resto/.test(m.spec) },
    { k: 'Sunder Armor', g: 'Debuffs', f: cls('Warrior') },
    { k: 'Expose Armor', g: 'Debuffs', f: cls('Rogue') },
    { k: 'Faerie Fire', g: 'Debuffs', f: cls('Druid') },
    { k: 'Curse of Elements / Reck.', g: 'Debuffs', f: cls('Warlock') },
    { k: "Hunter's Mark", g: 'Debuffs', f: cls('Hunter') },
    { k: 'Judgement of Wisdom / Light', g: 'Debuffs', f: cls('Paladin') },
    { k: 'Demoralizing Shout / Roar', g: 'Debuffs', f: (m) => m.class === 'Warrior' || (m.class === 'Druid' && /Feral/.test(m.spec)) },
    { k: 'Battle res', g: 'Utility', f: cls('Druid') },
    { k: 'Soulstone, summon', g: 'Utility', f: cls('Warlock') },
    { k: 'Innervate', g: 'Utility', f: cls('Druid') },
    { k: 'Decurse', g: 'Utility', f: (m) => m.class === 'Mage' || m.class === 'Druid' },
  ];

  // ---------- members: the DPS from the roster, plus tanks and healers ----------
  function members() {
    const R = L.rosterStamp ? L.rosterStamp() : null;
    const m = L.model();
    const list = [];
    if (R && R.status === 'ok') for (const r of R.list) {
      if (r.role === 'Tank' || r.role === 'Healer') { list.push({ id: r.id, name: r.name, class: r.class, spec: r.spec_hint || '', role: r.role, raider: r }); continue; }
      if (!m.by || !m.by[r.build]) continue;
      const sp = m.status === 'ok' && m.by[r.build] ? L.shortSpec(m.by[r.build].spec) : (r.build || '').replace(r.class, '').trim();
      list.push({ id: r.id, name: r.name, class: r.class, spec: sp, role: OFFTANKS.includes(r.name) ? 'DPS · off-tank' : 'DPS', raider: r });
    }
    for (const x of EXTRA) if (!list.some((y) => y.id === x.id || y.name === x.name)) list.push({ ...x });
    return list;
  }

  // ---------- who wants each drop: claim and 1% or more (a sim result wins over the estimate) ----------
  const STAT_KEYS = L.STATS.map((s) => s.k);
  let wantKey = '', wants = new Map();
  function wanted(ms) {
    const stamp = L.rosterStamp ? L.rosterStamp() : null, m = L.model();
    const key = [L.idOf(stamp), L.idOf(L.simStamp && L.simStamp()), L.idOf(LOOT), [...(S.raiderOff || [])].join(',')].join('|');
    if (key === wantKey) return wants;
    wantKey = key; wants = new Map();
    if (!LOOT || !L.simsForItem) return wants;
    // a raider wants a drop when the sim of it in their own gear gains them 1% or more
    for (const it of LOOT) {
      const who = new Map();
      for (const x of L.simsForItem(it.id)) if (x.pct >= 1) who.set(x.r.id, x.pct);
      if (who.size) wants.set(it.id, { it, who });
    }
    return wants;
  }

  // ---------- scoring a split (used to suggest one) ----------
  function zoneOf(asg, id) { const v = asg[id]; return v && v[0] === 'A' ? 'A' : v && v[0] === 'B' ? 'B' : 'bench'; }
  // a raid's two groups of 5: melee and tanks first, then hunters, healers, casters
  const MELEE = /Arms|Fury|Protection|Combat|Assassination|Subtlety|Rogue|Enhancement|Retribution|Feral/;
  const kind = (m) => m.role === 'Tank' ? 0 : m.role === 'Healer' ? 3 : MELEE.test(m.spec) || m.class === 'Rogue' ? 1 : m.class === 'Hunter' ? 2 : 4;
  function intoGroups(ms, asg) {
    const out = {}, fill = { A1: 0, A2: 0, B1: 0, B2: 0 };
    for (const [id, v] of Object.entries(asg)) if (GROUPS.includes(v)) { out[id] = v; fill[v]++; }
    const rest = ms.filter((m) => (asg[m.id] === 'A' || asg[m.id] === 'B')).sort((a, b) => kind(a) - kind(b));
    for (const m of rest) { const r = asg[m.id], g = fill[r + '1'] < 5 ? r + '1' : r + '2'; out[m.id] = g; fill[g]++; }
    return out;
  }
  function score(ms, asg, W) {
    let s = 0;
    for (const z of ['A', 'B']) {
      const g = ms.filter((m) => zoneOf(asg, m.id) === z);
      if (g.length !== 10) s += 100 * Math.abs(10 - g.length);
      const tanks = g.filter((m) => m.role === 'Tank').length, heals = g.filter((m) => m.role === 'Healer').length;
      const ots = g.filter((m) => OFFTANKS.includes(m.name)).length;
      s += 60 * Math.abs(1 - tanks) + 60 * Math.abs(2 - heals) + (ots ? 0 : 40);
      for (const [a, b] of ALTS) if (g.some((m) => m.name === a) && g.some((m) => m.name === b)) s += 200;
      for (const bf of BUFFS) if (bf.g !== 'Utility' && has(g, bf.f).length < (bf.n || 1)) s += bf.g === 'Group only' ? 1 : 4;
      for (const { it, who } of W.values()) {
        const n = g.filter((m) => who.has(m.id)).length;
        if (n > 1) s += (n - 1) * (it.drop ? Math.min(1, +it.drop / 20) : 0.5) * 3;
      }
    }
    return s;
  }
  // the best split: with up to 20 raiders every split is tried (raiders as bits, counts by popcount), so the answer
  // is always the same one; above 20 a fixed-seed search is used
  const pc = (x) => { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };
  function suggest(ms, W) {
    const n = ms.length;
    if (n > 20 || n < 2) return suggestSearch(ms, W);
    const bit = (f) => ms.reduce((a, m, i) => (f(m) ? a | (1 << i) : a), 0);
    const tankM = bit((m) => m.role === 'Tank'), healM = bit((m) => m.role === 'Healer'), otM = bit((m) => OFFTANKS.includes(m.name));
    const alts = ALTS.map(([a, b]) => [bit((m) => m.name === a), bit((m) => m.name === b)]);
    const buffs = BUFFS.filter((bf) => bf.g !== 'Utility').map((bf) => [bit(bf.f), bf.n || 1, bf.g === 'Group only' ? 1 : 4]);
    const items = [...W.values()].map(({ it, who }) => [bit((m) => who.has(m.id)), (it.drop ? Math.min(1, +it.drop / 20) : 0.5) * 3]);
    const size = Math.ceil(n / 2);
    // tie-break: the two raids' simmed DPS as even as possible (worth far less than any rule above)
    const si = L.simStamp && L.simStamp();
    const dps = ms.map((m) => { const e = si && si.by.get(m.id); return e ? e.base : 0; });
    const dpsOf = (g) => { let s = 0; for (let i = 0; i < n; i++) if (g & (1 << i)) s += dps[i]; return s; };
    const totalDps = dps.reduce((a, b) => a + b, 0);
    const cost = (g) => {
      const k = pc(g);
      let s = 100 * Math.abs(10 - k) + 60 * Math.abs(1 - pc(g & tankM)) + 60 * Math.abs(2 - pc(g & healM)) + (g & otM ? 0 : 40);
      for (const [a, b] of alts) if (g & a && g & b) s += 200;
      for (const [m, need, w] of buffs) if (pc(g & m) < need) s += w;
      for (const [m, w] of items) { const c = pc(g & m); if (c > 1) s += (c - 1) * w; }
      return s;
    };
    const full = n === 32 ? -1 >>> 0 : (1 << n) - 1;
    let best = -1, bestS = Infinity, ties = 0;
    // raider 0 always in raid 1 (the mirror split is the same split); Gosper's hack over the other n-1 bits
    const r = size - 1, lim = 1 << (n - 1);
    let x = r ? (1 << r) - 1 : 0;
    while (x < lim) {
      const g = (x << 1) | 1, s0 = cost(g) + cost(full & ~g), s = s0 + Math.abs(2 * dpsOf(g) - totalDps) * 1e-5;
      if (s < bestS - 1e-12) { bestS = s; best = g; ties = 1; } else if (Math.abs(s - bestS) <= 1e-12) ties++;
      if (!r) break;
      const c = x & -x, rr = x + c; x = (((rr ^ x) >>> 2) / c) | rr;
    }
    const asg = {}; ms.forEach((m, i) => { asg[m.id] = best & (1 << i) ? 'A' : 'B'; });
    S.compTies = ties; S.compScore = bestS;
    return asg;
  }
  function suggestSearch(ms, W) {
    // start from fixed deals, then keep any swap that lowers the score
    const ids = ms.map((m) => m.id);
    let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    let best = null, bestS = Infinity;
    for (let run = 0; run < 12; run++) {
      const sh = ids.slice().sort(() => rnd() - 0.5);
      const asg = {}; sh.forEach((id, i) => { asg[id] = i < 10 ? 'A' : i < 20 ? 'B' : 'bench'; });
      let cur = score(ms, asg, W), improved = true;
      while (improved) {
        improved = false;
        for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
          const a = ids[i], b = ids[j];
          if (asg[a] === asg[b]) continue;
          [asg[a], asg[b]] = [asg[b], asg[a]];
          const s2 = score(ms, asg, W);
          if (s2 < cur - 1e-9) { cur = s2; improved = true; } else [asg[a], asg[b]] = [asg[b], asg[a]];
        }
      }
      if (cur < bestS) { bestS = cur; best = { ...asg }; }
    }
    S.compTies = 0;
    return best;
  }


  // ---------- saved split ----------
  function saved() {
    const d = L.data('comp');
    if (d.status !== 'ok') return null;
    const row = d.data.find((x) => x.id === 'main') || d.data[0];
    if (!row) return {};
    try { return JSON.parse(row.groups || '{}'); } catch (e) { return {}; }
  }
  let saveTimer = null;
  function save(asg) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      try { const db = await claude.use('db'); await db.doc(DOC).set({ groups: JSON.stringify(asg), updated: new Date().toISOString() }); S.compMsg = ''; }
      catch (e) { S.compMsg = 'Not saved: only editors of this page can change the split.'; }
    }, 500);
  }

  // ---------- drawing ----------
  function card(m) {
    const c = el('div', 'lc-cm');
    c.draggable = true; c.dataset.id = m.id;
    c.style.setProperty('--cc', L.classColor(m.class));
    c.title = `${m.name} · ${m.spec} ${m.class}${m.role === 'DPS' ? '' : ' · ' + m.role}`;
    c.append(L.emblem(m.class, 20), el('span', 'lc-cm-n', m.name));
    if (m.role === 'Tank') c.appendChild(el('span', 'lc-cm-r', 'T'));
    else if (m.role === 'Healer') c.appendChild(el('span', 'lc-cm-r lc-cm-h', 'H'));
    else if (OFFTANKS.includes(m.name)) c.appendChild(el('span', 'lc-cm-r lc-cm-o', 'OT'));
    return c;
  }

  dash.draw('comp', (box) => {
    const m = L.model();
    if (m.status !== 'ok') { L.placeholder(box, L.statusText(m)); return; }
    if (!LOOT) { loadLoot(); L.placeholder(box, 'Loading the Barrow Deeps loot…'); return; }
    const ms = members();
    const W = wanted(ms);
    let asg = S.compAsg || saved();
    if (!asg) { L.placeholder(box, '—'); return; }
    if (!Object.keys(asg).length) { asg = intoGroups(ms, suggest(ms, W)); save(asg); }
    if (Object.values(asg).some((v) => v === 'A' || v === 'B')) asg = intoGroups(ms, asg);
    if (L.unchanged(box, [JSON.stringify(asg), ms.length, L.idOf(W)].join('|'))) return;
    S.compAsg = asg;
    const ctx = { asg, dragId: null };
    const byId = new Map(ms.map((x) => [x.id, x]));
    const where = (id) => GROUPS.includes(ctx.asg[id]) ? ctx.asg[id] : 'bench';
    box.replaceChildren();

    const bar = el('div', 'lc-toolbar lc-cbar');
    const sug = el('button', 'lc-btn lc-btn-outline', ''); sug.type = 'button';
    sug.append(L.glyph('spark', 14), document.createTextNode('Suggest split'));
    sug.title = 'Tries every split and picks the best: a main tank, an off-tank and 2 healers in each raid, Kushen and Drushen apart, as many buffs as possible, and the least loot competition';
    const sum = el('span', 'lc-csum');
    bar.append(sug, el('span', 'lc-hint', 'Drag to try a split · drop on a raider to swap · not saved on this page'), el('span', 'lc-tb-push'), sum);
    box.appendChild(bar);

    // two raids of two groups side by side, the bench as a strip under them
    const cols = el('div', 'lc-cboard');
    const raids = el('div', 'lc-craids');
    const lists = {}, heads = {};
    for (const r of ['A', 'B']) {
      const col = el('div', 'lc-ccol');
      const h = el('div', 'lc-ccol-h'); h.append(el('span', 'lc-ccol-t', r === 'A' ? 'Raid 1' : 'Raid 2'), el('span', 'lc-ccol-n', ''));
      col.appendChild(h); heads[r] = { col, n: h.lastChild };
      for (const g of [1, 2]) {
        const row = el('div', 'lc-cgrp');
        const list = el('div', 'lc-clist'); list.dataset.zone = r + g;
        row.append(el('span', 'lc-cgrp-l', 'Group ' + g), list);
        col.appendChild(row); lists[r + g] = list;
      }
      raids.appendChild(col);
    }
    cols.appendChild(raids);
    const bench = el('div', 'lc-ccol lc-cbench');
    const bh = el('div', 'lc-ccol-h'); bh.append(el('span', 'lc-ccol-t', 'Bench'), el('span', 'lc-ccol-n', ''));
    const blist = el('div', 'lc-clist'); blist.dataset.zone = 'bench';
    bench.append(bh, blist); cols.appendChild(bench);
    lists.bench = blist; heads.bench = { col: bench, n: bh.lastChild };
    box.appendChild(cols);

    const ORDER = (a, b) => kind(a) - kind(b) || L.CLASSES.indexOf(a.class) - L.CLASSES.indexOf(b.class) || a.name.localeCompare(b.name);
    const sorted = ms.slice().sort(ORDER);
    const nodes = new Map();
    for (const x of sorted) { const c = card(x); nodes.set(x.id, c); lists[where(x.id)].appendChild(c); }

    // drag and drop, delegated: one set of listeners for the whole board
    let over = null;
    const zoneEl = (t) => t && t.closest && t.closest('.lc-clist');
    cols.addEventListener('dragstart', (e) => {
      const c = e.target.closest && e.target.closest('.lc-cm'); if (!c) return;
      ctx.dragId = c.dataset.id; e.dataTransfer.setData('text/plain', c.dataset.id); e.dataTransfer.effectAllowed = 'move';
      requestAnimationFrame(() => c.classList.add('lc-dragging'));
    });
    cols.addEventListener('dragend', () => {
      const c = nodes.get(ctx.dragId); if (c) c.classList.remove('lc-dragging');
      ctx.dragId = null; if (over) over.classList.remove('lc-over'); over = null;
    });
    cols.addEventListener('dragover', (e) => {
      const z = zoneEl(e.target); if (!z) return;
      e.preventDefault(); e.dataTransfer.dropEffect = 'move';
      const tgt = e.target.closest('.lc-cm');
      const hl = tgt && tgt.dataset.id !== ctx.dragId ? tgt : z;
      if (hl !== over) { if (over) over.classList.remove('lc-over'); hl.classList.add('lc-over'); over = hl; }
    });
    cols.addEventListener('drop', (e) => {
      const z = zoneEl(e.target); if (!z) return;
      e.preventDefault(); if (over) over.classList.remove('lc-over'); over = null;
      const id = e.dataTransfer.getData('text/plain') || ctx.dragId; if (!id || !nodes.has(id)) return;
      const from = where(id), to = z.dataset.zone;
      const tgt = e.target.closest('.lc-cm');
      const next = { ...ctx.asg };
      if (tgt && tgt.dataset.id !== id) {
        // dropped on a raider: swap the two
        const oid = tgt.dataset.id;
        next[id] = to; next[oid] = from;
        const a = nodes.get(id), b = nodes.get(oid), mark = document.createComment('');
        a.replaceWith(mark); b.replaceWith(a); mark.replaceWith(b);
      } else {
        if (from === to) return;
        next[id] = to;
        // a full group takes the raider and sends its last one to where the dragged one came from
        if (to !== 'bench' && lists[to].children.length >= 5) {
          const last = lists[to].lastElementChild; next[last.dataset.id] = from; lists[from].appendChild(last);
        }
        lists[to].appendChild(nodes.get(id));
      }
      ctx.asg = next; S.compAsg = next;
      refresh(); save(next);
    });

    // analysis: buffs left, loot competition right
    const warnBox = el('div', 'lc-cwarn'); warnBox.hidden = true;
    const ana = el('div', 'lc-cana');
    const buffsBox = el('div', 'lc-csec'), lootBox = el('div', 'lc-csec');
    ana.append(buffsBox, lootBox);
    box.append(warnBox, ana);
    const groupOf = (g) => ms.filter((x) => ctx.asg[x.id] === g);
    function tick(ok, who, label) {
      const c = el('span', 'lc-cbuff-v' + (ok ? ' lc-yes' : ' lc-no'));
      if (ok) { c.title = (label ? label + ': ' : '') + who.map((x) => x.name).join(', '); for (const x of who.slice(0, 2)) c.appendChild(L.emblem(x.class, 14)); }
      else { c.title = (label ? label + ': ' : '') + 'missing'; c.textContent = '✕'; }
      return c;
    }
    function refresh() {
      const G = {}; for (const g of GROUPS) G[g] = groupOf(g);
      const R = { A: G.A1.concat(G.A2), B: G.B1.concat(G.B2) };
      for (const r of ['A', 'B']) {
        const g = R[r], t = g.filter((x) => x.role === 'Tank').length, h = g.filter((x) => x.role === 'Healer').length;
        heads[r].n.textContent = `${g.length}/10 · ${t} tank · ${h} heal`;
        heads[r].n.classList.toggle('lc-cbad', g.length > 10 || !t);
        heads[r].col.classList.toggle('lc-cfull', g.length > 10);
      }
      heads.bench.n.textContent = lists.bench.children.length ? String(lists.bench.children.length) : 'empty';
      sum.textContent = `${R.A.length + R.B.length} in raids · ${lists.bench.children.length} on the bench`;
      const warn = [];
      for (const r of ['A', 'B']) {
        const g = R[r], label = r === 'A' ? 'Raid 1' : 'Raid 2';
        for (const [a, b] of ALTS) if (g.some((x) => x.name === a) && g.some((x) => x.name === b)) warn.push(`${label}: ${a} and ${b} are the same player`);
        if (!g.some((x) => x.role === 'Tank')) warn.push(`${label}: no main tank`);
        if (!g.some((x) => OFFTANKS.includes(x.name))) warn.push(`${label}: no off-tank`);
      }
      warnBox.hidden = !warn.length; warnBox.textContent = warn.join(' · ');

      // buffs: a block per category, two blocks a row, R1 and R2 side by side in each
      const GN = { Buffs: 'Raid buffs', 'Group only': 'Group & aura', Debuffs: 'Debuffs', Utility: 'Utility' };
      const bt = el('div', 'lc-cbuffs');
      const bcols = [el('div', 'lc-cbcol'), el('div', 'lc-cbcol')], bh = [0, 0];
      bt.append(...bcols);
      const cats = [];
      for (const bf of BUFFS) { let c = cats.find((x) => x.g === bf.g); if (!c) { c = { g: bf.g, list: [] }; cats.push(c); } c.list.push(bf); }
      for (const c of cats) {
        const blk = el('div', 'lc-cbblk');
        const head = el('div', 'lc-cbuff lc-cbuff-h'); head.append(el('span', 'lc-cbuff-g', GN[c.g] || c.g), el('b', null, 'R1'), el('b', null, 'R2'));
        blk.appendChild(head);
        let miss = 0;
        for (const bf of c.list) {
          const row = el('div', 'lc-cbuff');
          const k = el('span', 'lc-cbuff-k', bf.k); k.title = bf.k; row.appendChild(k);
          for (const r of ['A', 'B']) {
            if (bf.g === 'Group only') {
              const cell = el('span', 'lc-cbuff-gg');
              for (const g of [1, 2]) { const who = has(G[r + g], bf.f); if (!who.length) miss++; cell.appendChild(tick(who.length > 0, who, 'Group ' + g)); }
              row.appendChild(cell);
            } else { const who = has(R[r], bf.f); const ok = who.length >= (bf.n || 1); if (!ok) miss++; row.appendChild(tick(ok, who)); }
          }
          blk.appendChild(row);
        }
        // two columns, each block to the shorter one
        const i = bh[0] <= bh[1] ? 0 : 1; bcols[i].appendChild(blk); bh[i] += c.list.length + 2;
      }
      buffsBox.replaceChildren(el('h3', 'lc-h lc-csec-h', 'Buffs'), bt);

      // loot competition
      const lc = el('div', 'lc-cloot');
      for (const r of ['A', 'B']) {
        const ids = new Set(R[r].map((x) => x.id)), items = [];
        for (const { it, who } of W.values()) {
          const inG = [...who.entries()].filter(([id]) => ids.has(id)).sort((a, b) => b[1] - a[1]);
          if (inG.length) items.push({ it, inG });
        }
        items.sort((a, b) => b.inG.length - a.inG.length || b.inG[0][1] - a.inG[0][1]);
        const contested = items.filter((x) => x.inG.length > 1).length;
        const col = el('div', 'lc-cloot-col');
        const h = el('div', 'lc-ccol-h'); h.append(el('span', 'lc-ccol-t', r === 'A' ? 'Raid 1' : 'Raid 2'), el('span', 'lc-ccol-n', `${contested} contested · ${items.length} wanted`));
        col.appendChild(h);
        if (!items.length) col.appendChild(el('div', 'lc-hint', 'Nobody here gains 1% from a known drop.'));
        for (const { it, inG } of items) {
          const row = el('div', 'lc-cl' + (inG.length > 1 ? ' lc-cl-hot' : ''));
          row.style.setProperty('--q', L.GAME_Q[it.q != null ? +it.q : 4]);
          const nm = el('span', 'lc-cl-n'); nm.append(L.gameIcon(L.slotGlyph ? L.slotGlyph(it) : it.slot, it.q, null, 22, it.id), el('span', null, it.name));
          row.title = `${it.name} · ${it.boss} · ${it.slot}${it.drop ? ` · ${it.drop}% drop` : ''}`;
          const who = el('span', 'lc-cl-w');
          for (const [id, v] of inG) { const mm = byId.get(id); if (!mm) continue; const ch = el('span', 'lc-cl-c' + (v >= 2 ? ' lc-big' : '')); ch.style.setProperty('--cc', L.classColor(mm.class)); ch.append(L.emblem(mm.class, 14), el('span', 'lc-cl-cn', mm.name), el('b', null, '+' + v.toFixed(1) + '%')); who.appendChild(ch); }
          row.append(nm, who);
          col.appendChild(row);
        }
        lc.appendChild(col);
      }
      lootBox.replaceChildren(el('h3', 'lc-h lc-csec-h', 'Loot competition'), lc,
        el('p', 'lc-note', 'DPS raiders who gain 1% or more in the sims, in their own gear. Highlighted items are wanted by two or more in the same raid. Tanks and healers have no gear data.'));
    }
    refresh();
    sug.addEventListener('click', () => {
      ctx.asg = intoGroups(ms, suggest(ms, W)); S.compAsg = ctx.asg;
      for (const x of sorted) lists[where(x.id)].appendChild(nodes.get(x.id));
      refresh(); save(ctx.asg);
      if (S.compTies > 1) sug.title = `Best of every possible split (${S.compTies} splits tie for best; this is always the same one)`;
    });
  });
})();
