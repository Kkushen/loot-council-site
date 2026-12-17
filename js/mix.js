// Stat mix: for one spec, every way an item can split its budget between four (or five) stats,
// drawn as a radar like a secondary-distribution chart, with the best splits listed beside it.
(function () {
  const L = window.LCM, S = L.S;
  L.follow('mix', 'mix-list');
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const NS = 'http://www.w3.org/2000/svg';
  const STEP = 10; // shares in steps of 10%
  S.mixPin = null;

  // axes a spec starts with: melee str/agi/AP/crit, hunters agi/AP/crit/haste, casters int/SP/crit/spell pen
  function defaultAxes(spec) {
    if (spec.role === 'Caster') return ['int', 'sp', 'crit', 'spen', 'none'];
    if (spec.class === 'Hunter' && spec.role === 'Ranged') return ['agi', 'ap', 'crit', 'haste', 'none'];
    return ['str', 'agi', 'ap', 'crit', 'none'];
  }
  function axes() {
    const ks = ['m-a', 'm-b', 'm-c', 'm-d', 'm-e'].map((id) => ($(id) ? $(id).value : 'none')).filter((k) => k && k !== 'none');
    return [...new Set(ks)];
  }
  function currentSpec(m) { return m.by[$('m-spec') ? $('m-spec').value : ''] || m.specs[0]; }
  const redraw = () => { S.mixPin = null; dash.draw('mix'); dash.draw('mix-list'); };
  if ($('m-spec')) $('m-spec').addEventListener('change', () => {
    const m = L.model();
    if (m.status === 'ok') { const d = defaultAxes(currentSpec(m)); ['m-a', 'm-b', 'm-c', 'm-d', 'm-e'].forEach((id, i) => { if ($(id)) $(id).value = d[i]; }); }
    redraw();
  });
  ['m-a', 'm-b', 'm-c', 'm-d', 'm-e'].forEach((id) => { if ($(id)) $(id).addEventListener('change', redraw); });

  // every split in 10% steps, valued as % DPS from an item of 100 budget
  let cache = null;
  function splits(m) {
    const spec = currentSpec(m), keys = axes().filter((k) => m.costs[k] > 0);
    const key = JSON.stringify([spec.spec, keys, S.hit, S.gear]);
    if (cache && cache.key === key && cache.m === m) return cache;
    const out = [];
    const n = 100 / STEP;
    const rec = (i, left, f) => {
      if (i === keys.length - 1) { f.push(left); out.push(f.slice()); f.pop(); return; }
      for (let x = 0; x <= left; x++) { f.push(x); rec(i + 1, left - x, f); f.pop(); }
    };
    if (keys.length >= 2) rec(0, n, []);
    const rows = out.map((f) => {
      const share = f.map((x) => x / n);
      return { share, v: L.itemValue(spec, L.splitItem(keys, share, 100, m.costs)) };
    }).sort((a, b) => b.v - a.v);
    const best = rows.length ? rows[0].v : 0;
    rows.forEach((r) => { r.rel = best > 0 ? r.v / best : 0; });
    cache = { key, m, spec, keys, rows, best };
    return cache;
  }

  // a radar: one axis per stat, radius = the stat's share of the budget
  function radar(size, keys, polys, opts = {}) {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${size} ${size}`); svg.setAttribute('width', opts.width || size); svg.setAttribute('height', opts.width || size);
    const c = size / 2, R = size / 2 - (opts.pad || 0);
    const ang = (i) => -Math.PI / 2 + (2 * Math.PI * i) / keys.length;
    const pt = (i, r) => [c + Math.cos(ang(i)) * r * R, c + Math.sin(ang(i)) * r * R];
    const add = (tag, attrs, style) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (style) Object.assign(e.style, style); svg.appendChild(e); return e; };
    const line = 'var(--color-border-line)';
    (opts.rings || [1]).forEach((r) => add('circle', { cx: c, cy: c, r: r * R }, { fill: 'none', stroke: opts.mini ? 'var(--color-fg-muted)' : line, strokeOpacity: opts.mini ? 0.35 : 1 }));
    keys.forEach((k, i) => { const [x, y] = pt(i, 1.06); add('line', { x1: c, y1: c, x2: x, y2: y }, { stroke: opts.mini ? 'var(--color-fg-muted)' : line, strokeOpacity: opts.mini ? 0.35 : 1 }); });
    for (const p of polys) {
      const pts = p.share.map((s, i) => pt(i, Math.min(1, s / (opts.max || 1))).join(',')).join(' ');
      add('polygon', { points: pts }, { fill: p.color, fillOpacity: p.fill != null ? p.fill : 0.22, stroke: p.color, strokeWidth: p.width || 2, strokeDasharray: p.dash || '', strokeLinejoin: 'round' });
    }
    return { svg, pt, add, c, R };
  }

  dash.draw('mix', (box) => {
    const m = L.model();
    if (m.status !== 'ok') { L.placeholder(box, L.statusText(m)); return; }
    const G = splits(m);
    if (G.keys.length < 3) { L.placeholder(box, 'Pick at least three different stats.'); return; }
    box.replaceChildren();
    const color = L.specColor(G.spec), best = G.rows[0];
    const pin = S.mixPin != null ? G.rows[S.mixPin] : null;
    const W = 540, pad = 120;
    const maxShare = Math.max(0.5, Math.ceil(d3.max(G.rows.slice(0, 12), (r) => d3.max(r.share)) * 5) / 5);
    const rings = [0.25, 0.5, 0.75, 1];
    const polys = [{ share: best.share, color }];
    if (pin && pin !== best) polys.push({ share: pin.share, color: 'var(--color-fg)', fill: 0.06, dash: '5 4', width: 1.6 });
    const r = radar(W, G.keys, polys, { pad, rings, max: maxShare, width: '100%' });
    r.svg.style.maxWidth = W + 'px'; r.svg.style.overflow = 'visible'; r.svg.removeAttribute('height');
    r.svg.setAttribute('role', 'img');
    r.svg.setAttribute('aria-label', `Best budget split for ${G.spec.spec}: ${G.keys.map((k, i) => `${Math.round(best.share[i] * 100)}% ${L.STAT[k].label}`).join(', ')}`);
    // ring labels (share of the budget)
    rings.forEach((q) => { const t = r.add('text', { x: r.c + 4, y: r.c - q * r.R - 3 }); t.textContent = Math.round(q * maxShare * 100) + '%'; t.style.fontSize = '10.5px'; t.style.fill = 'var(--color-fg-muted)'; });
    // axis names
    G.keys.forEach((k, i) => {
      const [x, y] = r.pt(i, 1.2);
      const t = r.add('text', { x, y: y + 6, 'text-anchor': Math.abs(x - r.c) < 4 ? 'middle' : x < r.c ? 'end' : 'start' });
      t.textContent = L.STAT[k].label.replace(' rating', '').replace('Spell penetration', 'Spell pen');
      t.style.fontSize = '16px'; t.style.fill = 'var(--color-fg)';
    });
    // the best split's corner dots
    best.share.forEach((s, i) => { const [x, y] = r.pt(i, Math.min(1, s / maxShare)); r.add('circle', { cx: x, cy: y, r: 4 }, { fill: color }); });

    const wrap = el('div', 'lc-mixwrap');
    const side = el('div', 'lc-mixside');
    const shown = pin || best;
    side.appendChild(el('div', 'lc-mixbig', L.fmtPct(shown.v)));
    side.appendChild(el('div', 'lc-hint', pin && pin !== best ? `this split · ${Math.round(pin.rel * 1000) / 10}% of best` : 'best split · per 100 item budget'));
    const order = G.keys.map((k, i) => ({ k, s: shown.share[i], pts: shown.share[i] > 0 ? (100 * Math.pow(shown.share[i], 2 / 3)) / m.costs[k] : 0 }));
    for (const o of order) {
      const row = el('div', 'lc-mixrow' + (o.s === 0 ? ' lc-mixzero' : ''));
      row.append(el('span', 'lc-mixpct', Math.round(o.s * 100) + '%'), el('span', null, L.STAT[o.k].label.replace(' rating', '')), el('span', 'lc-hint', o.s ? `${Math.round(o.pts)} pts` : ''));
      side.appendChild(row);
    }
    // weapons: their damage comes on top of the stat budget, so it is shown beside the split, not in it
    const wk = G.spec.class === 'Hunter' && G.spec.role === 'Ranged' ? 'rng_dps' : 'mh_dps', wv = L.statValue(G.spec, wk), apv = L.statValue(G.spec, 'ap');
    if (G.spec.role !== 'Caster' && wv > 0.001) side.appendChild(el('div', 'lc-mixwpn', `Weapon: +10 ${wk === 'rng_dps' ? 'ranged' : 'main-hand'} DPS = ${L.fmtPct(10 * wv)}${apv > 0 ? `, as much as ${Math.round((10 * wv) / apv)} AP` : ''}. A weapon's damage comes on top of its stat budget, so it is not part of the split.`));
    side.appendChild(el('div', 'lc-hint lc-mixnote', `Points shown are for a 100-budget item; a ring or neck is about 60, a chest about 120. Hit and expertise are left out: give them only up to the cap.`));
    wrap.append(side, r.svg);
    box.appendChild(wrap);
  });

  dash.draw('mix-list', (box) => {
    const m = L.model();
    if (m.status !== 'ok') { L.placeholder(box, L.statusText(m)); return; }
    const G = splits(m);
    if (G.keys.length < 3) { L.placeholder(box, '—'); return; }
    box.replaceChildren();
    const color = L.specColor(G.spec);
    const head = el('div', 'lc-mixlh');
    head.append(el('span', null, ''), ...G.keys.map((k) => el('span', null, L.STAT[k].short)), el('span', null, 'of best'));
    head.style.gridTemplateColumns = `32px repeat(${G.keys.length}, 1fr) 64px`;
    box.appendChild(head);
    // the top splits, then a few far down for contrast
    const picks = G.rows.slice(0, 14).map((r, i) => i);
    const worstStart = Math.max(14, G.rows.length - 3);
    for (let i = worstStart; i < G.rows.length; i++) picks.push(i);
    picks.forEach((i, n) => {
      if (n === 14) box.appendChild(el('div', 'lc-hint lc-mixgap', 'worst splits'));
      const rr = G.rows[i];
      const row = el('button', 'lc-mixli' + (S.mixPin === i ? ' lc-on' : '')); row.type = 'button';
      row.style.gridTemplateColumns = `32px repeat(${G.keys.length}, 1fr) 64px`;
      const mini = radar(28, G.keys, [{ share: rr.share, color, fill: 0.35, width: 1.4 }], { pad: 1, rings: [1], max: Math.max(...rr.share, 0.5), mini: true });
      row.appendChild(mini.svg);
      rr.share.forEach((s) => row.appendChild(el('span', s ? null : 'lc-muted', Math.round(s * 100) + '%')));
      row.appendChild(el('span', 'lc-mixrel', (Math.round(rr.rel * 1000) / 10).toFixed(1) + '%'));
      row.addEventListener('click', () => { S.mixPin = S.mixPin === i ? null : i; dash.draw('mix'); dash.draw('mix-list'); });
      box.appendChild(row);
    });
  });
})();
