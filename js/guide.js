// Spec guide: every DPS spec's item stats graded against its best one, with its hit cap.
(function () {
  const L = window.LCM, S = L.S;
  S.grole = S.grole || 'all';
  // specs the user hid from the guide (kept in this browser)
  if (!S.ghide) { S.ghide = new Set(); try { JSON.parse(localStorage.getItem('lc-ghide') || '[]').forEach((x) => S.ghide.add(x)); } catch (e) { /* no storage */ } }
  const saveHide = () => { try { localStorage.setItem('lc-ghide', JSON.stringify([...S.ghide])); } catch (e) { /* no storage */ } };
  // dark text on light fills, white on dark ones
  function inkOn(c) {
    const r = d3.rgb(c), f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(r.r) + 0.7152 * f(r.g) + 0.0722 * f(r.b) > 0.3 ? '#141414' : '#ffffff';
  }
  L.follow('guide');
  L.bindSeg('grole', 'grole', () => dash.draw('guide'));
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const NS = 'http://www.w3.org/2000/svg';
  const HIT_CAP = { Melee: 8, Ranged: 8, Caster: 17 };

  // what an item's budget buys for a spec: % DPS per 10 budget points of each stat
  function priorities(m, spec) {
    return L.STATS.filter((s) => !s.weapon && m.costs[s.k] > 0 && !s.school)
      .flatMap((s) => (s.k === 'hit'
        ? [{ s: { k: 'hit_pre', label: 'Hit before cap', short: 'Hit<cap' }, v: (10 * spec.hit_pre) / m.costs.hit }, { s: { k: 'hit_post', label: 'Hit after cap', short: 'Hit>cap' }, v: (10 * spec.hit_post) / m.costs.hit }]
        : s.k === 'exp' && spec.ecurve
          ? [{ s: { k: 'exp_pre', label: 'Expertise before cap', short: 'Exp<cap' }, v: (10 * spec.exp_pre) / m.costs.exp }, { s: { k: 'exp_post', label: 'Expertise after cap', short: 'Exp>cap' }, v: (10 * spec.exp_post) / m.costs.exp }]
          : [{ s, v: (10 * L.statValue(spec, s.k)) / m.costs[s.k] }]))
      .sort((a, b) => b.v - a.v);
  }
  // grades: how close each stat comes to the spec's best one, per point of item budget
  const GRADES = [{ g: 'S', min: 0.85, txt: 'top' }, { g: 'A', min: 0.6, txt: 'strong' }, { g: 'B', min: 0.35, txt: 'fair' }, { g: 'C', min: 0.1, txt: 'weak' }];
  const gradeOf = (r) => GRADES.find((x) => r >= x.min) || null;
  const pctTxt = (r) => Math.round(r * 100) + '%';
  // label for hit rows: where the cap sits
  function rowLabel(spec, s) {
    const cap = spec.hit_cap_rating != null ? (spec.hit_cap_rating / 10).toFixed(1) + '%' : null;
    if (s.k === 'hit_pre') return cap ? `Hit up to ${cap}` : 'Hit';
    if (s.k === 'hit_post') return cap ? `Hit past ${cap}` : 'Hit past cap';
    return s.label.replace(' rating', '');
  }
  // one row per stat: grade, name, bar sized by its share of the best stat, share
  function bars(spec, rows) {
    const top = rows.length ? rows[0].v : 0;
    const box = el('div', 'lc-gbars');
    const color = L.specColor(spec);
    for (const x of rows) {
      const r = top > 0 ? x.v / top : 0, gr = gradeOf(r);
      if (!gr) continue;
      const row = el('div', 'lc-gbar lc-g-' + gr.g);
      row.title = `${rowLabel(spec, x.s)}: ${x.v.toFixed(2)}% DPS per 10 points of item budget (${pctTxt(r)} of the best stat)`;
      const track = el('span', 'lc-gtrack'); const fill = el('span', 'lc-gfill');
      fill.style.width = (100 * r).toFixed(1) + '%';
      track.appendChild(fill);
      row.append(el('span', 'lc-grade', gr.g), el('span', 'lc-glab', rowLabel(spec, x.s)), track, el('span', 'lc-gpct', pctTxt(r)));
      box.appendChild(row);
    }
    return box;
  }
  // a verdict a raid leader can read out (hit apart: it only counts up to the cap)
  function verdict(spec, rows) {
    const ok = rows.filter((x) => x.v > 0);
    if (!ok.length) return '—';
    const top = ok[0].v, names = (xs) => xs.map((x) => rowLabel(spec, x.s)).join(', ');
    const S_ = ok.filter((x) => x.v >= 0.85 * top), A_ = ok.filter((x) => x.v < 0.85 * top && x.v >= 0.6 * top);
    return `Best: ${names(S_)}${A_.length ? `, then ${names(A_)}` : ''}.`;
  }
  // hit, apart from the other stats: how far the sim set is from the cap, and what hit is worth in the spec's best stat
  function hitBlock(spec, hitRows, top) {
    const box = el('div', 'lc-ghitbox');
    capRows(box, spec, hitRows, top, 'hit');
    capRows(box, spec, hitRows, top, 'exp');
    return box.children.length ? box : null;
  }
  // rows for one capped stat: up to the cap (with a gauge of the sim set against it), and past it where it still counts
  function capRows(box, spec, hitRows, top, k) {
    const isHit = k === 'hit', name = isHit ? 'Hit' : 'Exp', chip = isHit ? 'H' : 'E';
    const pre = hitRows.find((x) => x.s.k === k + '_pre'), post = hitRows.find((x) => x.s.k === k + '_post');
    const cap = isHit ? spec.hit_cap_rating : spec.exp_cap_rating, set = +(isHit ? spec.hit_rating_at_gear : spec.exp_rating_at_gear) || 0;
    if (!pre || cap == null || !(top > 0) || !(pre.v > 0.0005)) return;
    const dw = isHit && spec.weapon_setup === 'Dual wield', c2 = dw ? spec.hit_cap2_rating : null;
    const x = (v) => (v / top >= 0.95 ? `${(v / top).toFixed(1)}×` : `${Math.round((100 * v) / top)}%`);
    // row 1: hit up to the cap, with a gauge of the sim set against the cap
    const r1 = el('div', 'lc-gbar lc-ghitrow');
    const max = Math.max(cap, set, c2 || 0) * 1.12 + 10, at = (v) => (100 * v) / max + '%';
    const g = el('span', 'lc-ggbar');
    const fill = el('span', 'lc-ggfill'); fill.style.width = at(Math.min(set, cap)); g.appendChild(fill);
    if (set > cap) { const over = el('span', 'lc-ggover'); over.style.left = at(cap); over.style.width = at(set - cap); g.appendChild(over); }
    const mk = (v, cls) => { const s = el('span', 'lc-ggmark ' + cls); s.style.left = at(v); g.appendChild(s); };
    mk(cap, 'lc-ggcap'); if (c2) mk(c2, 'lc-ggcap2');
    const total = spec.role === 'Caster' ? 17 : 8, talents = total - cap / 10;
    r1.title = isHit
      ? `${spec.role === 'Caster' ? 'Spells' : 'Special attacks'} miss ${total}% against a raid boss. ${talents > 0.2 ? `This build's talents cover ${talents.toFixed(1)}%, so it needs ${(cap / 10).toFixed(1)}% hit from gear` : `It needs ${(cap / 10).toFixed(1)}% hit from gear`}; the sim's set has ${(set / 10).toFixed(1)}%${dw ? (c2 ? `; white hits stop missing at ${(c2 / 10).toFixed(0)}%` : '; white hits still miss past 25%') : ''}. Up to the cap, a point of hit is worth ${x(pre.v)} the best stat.`
      : `Expertise cap ${Math.round(cap)} rating from gear (${(cap / 10).toFixed(1)}%); the sim's set has ${Math.round(set)}. Up to the cap, a point of expertise is worth ${x(pre.v)} the best stat; past it, nothing.`;
    r1.append(el('span', 'lc-grade lc-gh', chip), el('span', 'lc-glab', `${name} to ${(cap / 10).toFixed(1)}% gear`), g, el('span', 'lc-gpct', x(pre.v)));
    box.appendChild(r1);
    // row 2: hit past the cap (dual wield white hits), only where it still counts
    if (post && post.v / top >= 0.1) {
      const r2 = el('div', 'lc-gbar lc-ghitrow');
      const tr = el('span', 'lc-gtrack'), f2 = el('span', 'lc-gfill'); f2.style.width = Math.min(100, (100 * post.v) / top) + '%'; tr.appendChild(f2);
      r2.append(el('span', 'lc-grade lc-gh', chip), el('span', 'lc-glab', `${name} past cap`), tr, el('span', 'lc-gpct', x(post.v)));
      box.appendChild(r2);
    }
  }
  dash.draw('guide', (box) => {
    const m = L.model();
    if (m.status !== 'ok') { L.placeholder(box, L.statusText(m)); return; }
    box.replaceChildren();
    const grid = el('div', 'lc-gcards');
    const shown = m.specs.filter((s) => S.classes.has(s.class) && (S.grole === 'all' || s.role === S.grole));
    const hidden = shown.filter((s) => S.ghide.has(s.spec));
    if (hidden.length) {
      const bar = el('div', 'lc-ghidden');
      bar.appendChild(el('span', 'lc-hint', `Hidden (${hidden.length}):`));
      for (const s of hidden) {
        const b = el('button', 'lc-hchip'); b.type = 'button'; b.title = 'Show ' + s.spec;
        b.append(L.emblem(s.class, 14), el('span', null, L.shortSpec(s.spec)));
        b.addEventListener('click', () => { S.ghide.delete(s.spec); saveHide(); dash.draw('guide'); });
        bar.appendChild(b);
      }
      const all = el('button', 'lc-link', 'Show all'); all.type = 'button';
      all.addEventListener('click', () => { hidden.forEach((s) => S.ghide.delete(s.spec)); saveHide(); dash.draw('guide'); });
      bar.appendChild(all);
      box.appendChild(bar);
    }
    {
      const specs = shown.filter((s) => !S.ghide.has(s.spec));
      for (const spec of specs) {
        const rows = priorities(m, spec);
        const card = el('div', 'lc-gcard'); card.style.setProperty('--rc', L.specColor(spec));
        card.setAttribute('role', 'button'); card.tabIndex = 0; card.setAttribute('aria-label', `${spec.spec}: open in stat weights`);
        const nm = el('div', 'lc-gname'); const nt = el('span', 'lc-gname-t'); nt.append(el('span', 'lc-gname-s', L.shortSpec(spec.spec)), el('span', 'lc-gname-c', spec.class)); nm.append(L.emblem(spec.class, 30), nt);
        const hb = el('button', 'lc-ghide', '×'); hb.type = 'button'; hb.title = 'Hide this spec'; hb.setAttribute('aria-label', 'Hide ' + spec.spec);
        hb.addEventListener('click', (ev) => { ev.stopPropagation(); S.ghide.add(spec.spec); saveHide(); dash.draw('guide'); });
        nm.appendChild(hb);
        const tags = el('div', 'lc-gtags');
        [spec.role, spec.armor, spec.weapon_setup].filter(Boolean).forEach((x) => tags.appendChild(el('span', 'lc-gtag', x)));
        card.append(nm, tags);
        const CAPPED = ['hit_pre', 'hit_post', 'exp_pre', 'exp_post'];
        const hitRows = rows.filter((x) => CAPPED.includes(x.s.k));
        const statRows = rows.filter((x) => !CAPPED.includes(x.s.k));
        const top = statRows.length ? statRows[0].v : 0;
        const none = statRows.filter((x) => !(top > 0 && x.v / top >= 0.1) && L.STAT[x.s.k] && L.STAT[x.s.k].core).map((x) => x.s.short);
        if (none.length) card.title = 'No real value: ' + none.join(', ');
        let hbx = hitBlock(spec, hitRows, top);
        // weapon damage: not part of the stat budget, so shown as what one point of it is worth in the best stat
        const top1 = rows.find((x) => L.STAT[x.s.k]);
        const wpn = ['mh_dps', 'rng_dps'].map((k) => ({ k, v: L.statValue(spec, k) })).sort((a, b) => b.v - a.v)[0];
        if (wpn && wpn.v > 0.05 && top1) {
          if (!hbx) hbx = el('div', 'lc-ghitbox');
          const wr = el('div', 'lc-gbar lc-ghitrow lc-gwpn');
          wr.title = `One point of ${wpn.k === 'rng_dps' ? 'ranged' : 'main-hand'} weapon DPS is worth as much as ${(wpn.v / Math.max(0.0001, L.statValue(spec, top1.s.k))).toFixed(1)} ${top1.s.label.replace(' rating', '')}.`;
          wr.append(el('span', 'lc-grade lc-gh', 'W'), el('span', 'lc-glab', wpn.k === 'rng_dps' ? 'Ranged DPS' : 'Weapon DPS'), el('span', 'lc-gwtxt', `1 = ${(wpn.v / Math.max(0.0001, L.statValue(spec, top1.s.k))).toFixed(1)} ${top1.s.short}`));
          hbx.appendChild(wr);
        }
        if (hbx) card.append(el('div', 'lc-gsec', 'Stat caps'), hbx);
        card.append(el('div', 'lc-gsec', 'Stat priorities'), bars(spec, statRows));
        // ideal item: the budget split that maximises this spec's gain (each stat's share grows with the cube of its value per budget point)
        const cube = rows.filter((x) => x.v > 0 && !CAPPED.includes(x.s.k)).map((x) => ({ s: x.s, w: Math.pow(x.v, 3) })), tot = d3.sum(cube, (x) => x.w) || 1;
        const split = cube.map((x) => ({ s: x.s, f: x.w / tot })).filter((x) => x.f >= 0.05);
        const ideal = el('div', 'lc-gideal'); ideal.appendChild(el('span', 'lc-gsec', 'Ideal item'));
        const chips = el('div', 'lc-gichips');
        for (const x of split) { const c = el('span', 'lc-gichip'); c.append(el('b', null, Math.round(100 * x.f) + '%'), el('span', null, x.s.short)); chips.appendChild(c); }
        if (!split.length) chips.appendChild(el('span', 'lc-hint', '—'));
        ideal.appendChild(chips);
        ideal.title = `How an item's stat budget should be split for this spec (hit aside), with each stat costed as on Forever items.`;
        card.appendChild(ideal);
        const open = () => { S.wspec = spec.spec; if (L.openTab) L.openTab('weights'); };
        card.addEventListener('click', open);
        card.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); open(); } });
        grid.appendChild(card);
      }
    }
    if (!grid.children.length) { if (!hidden.length) L.placeholder(box, 'No spec matches these filters.'); return; }
    box.appendChild(grid);
  });
})();
