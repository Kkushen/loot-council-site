// BiS: best-in-slot lists from wowsims exports, simmed. Shown inside the Raiders tab's panel
// (Gear / BiS): a meter of every raider against their spec's list, and the open raider's list item by item.
(function () {
  const L = window.LCM, S = L.S;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const LEFT = ['Head', 'Neck', 'Shoulder', 'Back', 'Chest', 'Wrist', 'MainHand', 'OffHand', 'Ranged'];
  const RIGHT = ['Hands', 'Waist', 'Legs', 'Feet', 'Finger1', 'Finger2', 'Trinket1', 'Trinket2'];
  const LABEL = { Finger1: 'Ring', Finger2: 'Ring', Trinket1: 'Trinket', Trinket2: 'Trinket', MainHand: 'Main hand', OffHand: 'Off hand' };
  const PAIRS = { Finger1: ['Finger1', 'Finger2'], Finger2: ['Finger1', 'Finger2'], Trinket1: ['Trinket1', 'Trinket2'], Trinket2: ['Trinket1', 'Trinket2'] };

  function specParts(s) {
    const m = /^(\w+)\s+([^(]+?)\s*(?:\(([^)]*)\))?$/.exec(s) || [];
    return { cls: m[1] || s, spec: (m[2] || '').trim(), sub: m[3] || '' };
  }
  let memo = null;
  function lists() {
    const d = L.data('bis');
    if (d.status !== 'ok') return null;
    if (memo && memo.src === d.data) return memo.map;
    const by = new Map();
    for (const x of d.data) {
      if (!by.has(x.spec)) by.set(x.spec, { spec: x.spec, dps: +x.bis_dps || 0, note: x.note || '', slots: {} });
      by.get(x.spec).slots[x.slot] = x;
    }
    memo = { src: d.data, map: by };
    return by;
  }
  const have = (r, slot, id) => (PAIRS[slot] || [slot]).some((s) => r.items[s] && String(r.items[s].id) === String(id));
  const countHave = (r, b) => {
    const s = [...LEFT, ...RIGHT].filter((k) => b.slots[k] && b.slots[k].item_id);
    return [s.filter((k) => have(r, k, b.slots[k].item_id)).length, s.length];
  };
  L.bisFor = (r) => { const m = lists(); return m && r && r.build ? m.get(r.build) || null : null; };
  L.bisReady = () => lists() != null;

  function itemCard(slot, x, r) {
    const card = el('div', 'lc-bis-card');
    if (x && x.item_id) card.style.setProperty('--q', L.GAME_Q[x.q != null ? +x.q : 4] || '#a335ee');
    if (!x || !x.item_id) {
      card.classList.add('lc-bis-empty');
      card.append(el('span', 'lc-bis-slot', LABEL[slot] || slot), el('span', 'lc-bis-src', x ? x.name : 'empty'));
      return card;
    }
    const q = x.q != null ? x.q : 4;
    const ic = L.gameIcon(L.slotGlyphOf ? L.slotGlyphOf(slot, null) : slot, q, x.ilvl, 36, x.item_id);
    const t = el('div', 'lc-bis-t');
    const nm = el('div', 'lc-bis-name', x.name);
    const src = el('div', 'lc-bis-src', `${LABEL[slot] || slot} · ${x.source || ''}`);
    if (/not known|No data/.test(x.source || '')) src.classList.add('lc-bis-unk');
    t.append(nm, src);
    card.append(ic, t);
    const cur = r.items[slot];
    let tag;
    if (have(r, slot, x.item_id)) { tag = el('span', 'lc-pct lc-ok', '✓'); tag.title = 'Already has it'; card.classList.add('lc-bis-done'); }
    else {
      const g = L.simOfItem ? L.simOfItem(r, x.item_id) : null;
      tag = el('span', 'lc-pct' + (g == null ? ' lc-na' : g >= 1 ? ' lc-big' : g < 0 ? ' lc-neg' : ''), g == null ? '–' : `${g >= 0 ? '+' : ''}${g.toFixed(1)}%`);
      tag.title = `Wears ${cur ? cur.name || 'item ' + cur.id : 'nothing'} here` + (g != null ? `. Simmed with ${x.name}: ${g >= 0 ? '+' : ''}${g.toFixed(2)}% DPS` : '. Not simmed with this item');
    }
    card.appendChild(tag);
    return card;
  }


  // the panel's BiS view: one line of what it is, then the list in the two columns of the character pane
  function bisList(r, all) {
    const wrap = el('div', 'lc-bisl');
    const b = all.get(r.build);
    if (!b) {
      const p = specParts(r.build || r.class);
      wrap.appendChild(el('div', 'lc-empty', r.build ? `No BiS list for ${p.spec} ${p.cls} yet. Send its wowsims export and it shows here.` : 'This raider has no DPS build.'));
      return wrap;
    }
    const p = specParts(b.spec), [n, tot] = countHave(r, b);
    const head = el('div', 'lc-bisl-h');
    head.append(el('span', 'lc-bisl-t', `${p.spec} ${p.cls}${p.sub && p.sub !== 'DW' ? ' · ' + p.sub : ''}`), el('span', 'lc-bisl-m', `BiS sims at ${Math.round(b.dps)} DPS · ${n} of ${tot} pieces worn`));
    wrap.appendChild(head);
    const pane = el('div', 'lc-bis-pane');
    for (const col of [LEFT, RIGHT]) {
      const c = el('div', 'lc-bis-col');
      for (const s of col) if (b.slots[s]) c.appendChild(itemCard(s, b.slots[s], r));
      pane.appendChild(c);
    }
    wrap.appendChild(pane);
    wrap.appendChild(el('p', 'lc-note', 'The % is the sim of that one piece in this raider’s gear; ✓ means they have it.' + (b.note ? ' ' + b.note : '')));
    return wrap;
  }
  // box: an empty element in the raider panel; r: the open raider; list: every raider on the roster
  L.bisView = (box, r, list, pick, opt = {}) => {
    const all = lists();
    if (!all) { L.placeholder(box, L.statusText(L.data('bis'))); return; }
    if (opt.side === false) { box.appendChild(bisList(r, all)); return; }
    const wrap = el('div', 'lc-bisv');
    // left: every raider who has a list, as a meter of their DPS against it
    const side = el('div', 'lc-bisv-side');
    side.appendChild(el('div', 'lc-tile-l', 'Distance to BiS'));
    const meter = el('div', 'lc-meter lc-bis-meter');
    const rows = list.map((x) => { const b = all.get(x.build); const d = b && L.simBase(x); return b && d ? { x, b, d, p: d / b.dps } : null; }).filter(Boolean).sort((a, c) => c.p - a.p);
    for (const o of rows) {
      const row = el('button', 'lc-mrow' + (o.x.id === r.id ? ' lc-on' : '')); row.type = 'button';
      row.style.setProperty('--cc', L.classColor(o.x.class));
      const bar = el('span', 'lc-mbar'); bar.style.width = Math.min(100, 100 * o.p) + '%';
      row.append(bar, L.emblem(o.x.class, 20), el('span', 'lc-mname', o.x.name), el('span', 'lc-mval', Math.round(100 * o.p) + '%'));
      row.title = `${o.x.name}: ${Math.round(o.d)} of ${Math.round(o.b.dps)} DPS at BiS (${o.b.spec})`;
      row.addEventListener('click', () => pick(o.x.id));
      meter.appendChild(row);
    }
    side.appendChild(meter);
    const specs = [...all.keys()].map((s) => { const p = specParts(s); return `${p.spec} ${p.cls}`; });
    side.appendChild(el('p', 'lc-note', `Lists for ${specs.join(', ')}. Send another wowsims export to add a spec.`));
    wrap.appendChild(side);

    // centre: this raider's list
    const main = el('div', 'lc-bisv-main');
    const b = all.get(r.build);
    if (!b) {
      const p = specParts(r.build || r.class);
      main.appendChild(el('div', 'lc-hint lc-bis-none', r.build ? `No BiS list for ${p.spec} ${p.cls} yet. Send its wowsims export and it shows here.` : 'This raider has no DPS build.'));
      wrap.appendChild(main); box.appendChild(wrap); return;
    }
    const p = specParts(b.spec), d = L.simBase(r), [n, tot] = countHave(r, b);
    const head = el('div', 'lc-bis-head'); head.style.setProperty('--cc', L.classColor(p.cls));
    const tt = el('div', 'lc-bis-tt');
    tt.append(el('div', 'lc-bis-h', `${p.spec} ${p.cls}${p.sub && p.sub !== 'DW' ? ' · ' + p.sub : ''}`), el('div', 'lc-bis-sub', `${n}/${tot} BiS pieces worn`));
    const stat = (big, small) => { const s = el('div', 'lc-bis-big'); s.append(el('b', null, big), el('span', null, small)); return s; };
    head.append(L.emblem(p.cls, 36), tt, stat(d ? Math.round(d) + '' : '–', `DPS now`), stat(Math.round(b.dps) + '', 'DPS at BiS'), stat(d ? Math.round((100 * d) / b.dps) + '%' : '–', 'of BiS'));
    main.appendChild(head);
    const pane = el('div', 'lc-bis-pane');
    for (const col of [LEFT, RIGHT]) {
      const c = el('div', 'lc-bis-col');
      for (const s of col) if (b.slots[s]) c.appendChild(itemCard(s, b.slots[s], r));
      pane.appendChild(c);
    }
    main.appendChild(pane);
    main.appendChild(el('p', 'lc-note', 'The % is the sim of that one piece in this raider’s gear (wowsims Forever, 1,500 iterations); ✓ means they have it.' + (b.note ? ' ' + b.note : '')));
    wrap.appendChild(main);
    box.appendChild(wrap);
  };
})();
