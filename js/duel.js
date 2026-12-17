// Head to head: slide an item's budget from one stat to another and see where it changes hands.
(function () {
  const L = window.LCM, S = L.S;
  L.follow('duel', 'duel-specs', 'duel-breaks');
  const valOf = (id, dflt) => { const e = document.getElementById(id); return e ? e.value : dflt; };
  const redraw = () => { dash.draw('duel'); dash.draw('duel-breaks'); };
  L.bindSeg('dview', 'dview', () => dash.draw('duel'));
  ['d-x', 'd-y'].forEach((id) => { const e = document.getElementById(id); if (e) e.addEventListener('change', redraw); });
  const bud = document.getElementById('d-budget');
  if (bud) bud.addEventListener('input', () => { redraw(); dash.draw('dbudget-out'); });
  dash.draw('dbudget-out', (e) => { e.textContent = valOf('d-budget', '60'); });
  const DEFAULT_DUEL = ['Warrior Fury (2H)', 'Warrior Fury (DW)', 'Warrior Arms', 'Paladin Retribution (Unsealed Wrath)', 'Shaman Enhancement', 'Hunter Survival (Melee)'];

  function compute(m) {
    const xk = valOf('d-x', 'str'), yk = valOf('d-y', 'sp'), budget = +valOf('d-budget', '60');
    if (xk === yk) return { err: 'Pick two different stats.' };
    if (!(m.costs[xk] > 0) || !(m.costs[yk] > 0)) return { err: 'One of these stats has no item cost in the database yet.' };
    if (!S.duelSpecs) S.duelSpecs = new Set(DEFAULT_DUEL.filter((n) => m.by[n]));
    const sel = [...S.duelSpecs].map((n) => m.by[n]).filter((s) => s && S.classes.has(s.class));
    if (!sel.length) return { err: 'Pick at least one spec above.' };
    const steps = d3.range(0, 101).map((t) => t / 100);
    const series = sel.map((s) => ({ s, pts: steps.map((t) => ({ t, v: L.itemValue(s, L.splitItem([xk, yk], [1 - t, t], budget, m.costs)) })) }));
    const lead = steps.map((t, i) => series.reduce((a, b) => (b.pts[i].v > a.pts[i].v ? b : a)));
    // segments where the leader stays the same
    const segs = [];
    steps.forEach((t, i) => {
      const l = lead[i];
      const claims = series.filter((d) => l.pts[i].v > 0 && d.pts[i].v >= S.claim * l.pts[i].v).map((d) => d.s.spec);
      const key = l.s.spec;
      const last = segs[segs.length - 1];
      if (last && last.key === key) { last.to = t; claims.forEach((c) => last.claims.add(c)); last.v = Math.max(last.v, l.pts[i].v); } else segs.push({ key, from: t, to: t, leader: l.s, claims: new Set(claims), v: l.pts[i].v });
    });
    return { xk, yk, budget, steps, series, lead, segs };
  }

  dash.draw('duel-specs', (e) => {
    const m = L.model();
    if (m.status !== 'ok') { e.replaceChildren(); return; }
    if (!S.duelSpecs) S.duelSpecs = new Set(DEFAULT_DUEL.filter((n) => m.by[n]));
    e.replaceChildren();
    for (const s of m.specs) {
      if (!S.classes.has(s.class)) continue;
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'lc-chip'; b.textContent = s.spec;
      b.style.setProperty('--chip', L.specColor(s));
      b.setAttribute('aria-pressed', String(S.duelSpecs.has(s.spec)));
      b.addEventListener('click', () => { if (S.duelSpecs.has(s.spec)) S.duelSpecs.delete(s.spec); else S.duelSpecs.add(s.spec); dash.draw('duel-specs'); redraw(); });
      e.appendChild(b);
    }
  });

  dash.draw('duel-breaks', (box) => {
    const m = L.model();
    box.replaceChildren();
    if (m.status !== 'ok') { L.placeholder(box, L.statusText(m)); return; }
    const C = compute(m);
    if (C.err) { L.placeholder(box, C.err); return; }
    const list = document.createElement('div'); list.className = 'lc-breaks';
    const X = L.STAT[C.xk].short, Y = L.STAT[C.yk].short;
    for (const sg of C.segs) {
      if (sg.v <= 0) continue;
      const card = document.createElement('div'); card.className = 'lc-break';
      card.style.borderLeft = `4px solid ${L.specColor(sg.leader)}`;
      const at = document.createElement('div'); at.className = 'lc-break-at'; at.textContent = `${Math.round(sg.from * 100)}%`;
      const txt = document.createElement('div'); txt.className = 'lc-break-txt';
      const range = sg.from === sg.to ? `At ${Math.round(sg.from * 100)}% ${Y}` : `${Math.round(sg.from * 100)}–${Math.round(sg.to * 100)}% ${Y}`;
      const lead = document.createElement('b'); lead.textContent = L.shortSpec(sg.leader.spec);
      const others = [...sg.claims].filter((n) => n !== sg.leader.spec).map((n) => L.shortSpec(n));
      const sub = document.createElement('div'); sub.className = 'lc-hint'; sub.textContent = others.length ? 'Also a claim in this stretch: ' + others.join(', ') : 'Nobody else has a claim';
      txt.append(lead, document.createTextNode(' gains most from ' + range.replace('At ', '')), sub);
      card.append(at, txt); list.appendChild(card);
    }
    if (!list.children.length) { L.placeholder(box, 'None of these specs gains from this item.'); return; }
    const hint = document.createElement('p'); hint.className = 'lc-hint'; hint.style.margin = '0 0 8px';
    hint.textContent = `0% = all ${X}, 100% = all ${Y}. Each card is a stretch where one spec gains most.`;
    box.append(list);
  });

  dash.draw('duel', (el) => {
    const m = L.model();
    if (m.status !== 'ok') { L.placeholder(el, L.statusText(m)); return; }
    const C = compute(m);
    if (C.err) { L.placeholder(el, C.err); return; }
    const share = S.dview === 'share';
    const val = (d, i) => (share ? (C.lead[i].pts[i].v > 0 ? (100 * d.pts[i].v) / C.lead[i].pts[i].v : 0) : d.pts[i].v);
    el.replaceChildren();
    const W = el.clientWidth, H = 420;
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img')
      .attr('aria-label', `Line chart of ${share ? 'each spec as a share of the leader' : '% DPS gained'} as an item shifts its budget from ${L.STAT[C.xk].label} to ${L.STAT[C.yk].label}`);
    const right = W > 700 ? 180 : 16;
    const M = { l: 50, r: right, t: 26, b: 46 };
    const x = d3.scaleLinear().domain([0, 1]).range([M.l, W - M.r]);
    const all = C.series.flatMap((d) => C.steps.map((_, i) => val(d, i)));
    const ymax = share ? 100 : d3.max(all) * 1.08 || 1, ymin = share ? Math.max(0, Math.min(40, d3.min(all))) : Math.min(0, d3.min(all));
    const y = d3.scaleLinear().domain([ymin, ymax]).nice().range([H - M.b, M.t]);
    svg.append('g').attr('class', 'grid').selectAll('line').data(y.ticks(6)).join('line').attr('x1', M.l).attr('x2', W - M.r).attr('y1', (d) => y(d)).attr('y2', (d) => y(d));
    svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - M.b})`).call(d3.axisBottom(x).ticks(W > 600 ? 10 : 5).tickFormat((t) => Math.round(t * 100) + '%'));
    svg.append('g').attr('class', 'axis').attr('transform', `translate(${M.l},0)`).call(d3.axisLeft(y).ticks(6).tickFormat((v) => (share ? v + '%' : v.toFixed(1) + '%')));
    svg.append('text').attr('x', M.l).attr('y', H - 8).attr('class', 'muted').style('font-size', '11.5px').text(`← all ${L.STAT[C.xk].label} (${Math.round(C.budget / m.costs[C.xk])})`);
    svg.append('text').attr('x', W - M.r).attr('y', H - 8).attr('text-anchor', 'end').attr('class', 'muted').style('font-size', '11.5px').text(`all ${L.STAT[C.yk].label} (${Math.round(C.budget / m.costs[C.yk])}) →`);
    svg.append('text').attr('x', M.l).attr('y', 14).attr('class', 'muted').style('font-size', '11.5px').text(share ? 'Worth to each spec, as % of the spec that gains most' : '% DPS the item adds');
    if (share) {
      const cy = y(S.claim * 100);
      svg.append('rect').attr('x', M.l).attr('y', y(100)).attr('width', W - M.l - M.r).attr('height', Math.max(0, cy - y(100))).style('fill', 'var(--color-ok)').style('fill-opacity', 0.07);
      svg.append('line').attr('x1', M.l).attr('x2', W - M.r).attr('y1', cy).attr('y2', cy).style('stroke', 'var(--color-fg)').style('stroke-dasharray', '4 3');
      svg.append('text').attr('x', W - M.r - 4).attr('y', cy - 5).attr('text-anchor', 'end').style('font-size', '11px').attr('class', 'muted').text(`claim line ${Math.round(S.claim * 100)}%`);
    } else {
      const env = C.steps.map((t, i) => ({ t, v: C.lead[i].pts[i].v }));
      svg.append('path').datum(env).attr('d', d3.area().x((p) => x(p.t)).y0((p) => y(Math.max(ymin, p.v * S.claim))).y1((p) => y(p.v))).style('fill', 'var(--cds-chart-reference)').style('fill-opacity', 0.14);
    }
    // leader changes
    C.segs.forEach((sg, i) => { if (i > 0 && sg.leader !== C.segs[i - 1].leader) svg.append('line').attr('x1', x(sg.from)).attr('x2', x(sg.from)).attr('y1', M.t).attr('y2', H - M.b).style('stroke', 'var(--cds-chart-axis)').style('stroke-dasharray', '3 4'); });
    const line = d3.line().x((p) => x(p.t)).y((p) => y(p.v));
    const paths = C.series.map((d) => {
      const pts = C.steps.map((t, i) => ({ t, v: val(d, i) }));
      return { d, path: svg.append('path').datum(pts).attr('d', line).style('fill', 'none').style('stroke', L.specColor(d.s)).style('stroke-width', 2.4) };
    });
    const focus = (spec) => paths.forEach((p) => p.path.style('stroke-opacity', !spec || p.d.s === spec ? 1 : 0.18).style('stroke-width', p.d.s === spec ? 3.4 : 2.4));
    if (right > 100) {
      const ends = C.series.map((d) => ({ d, y: y(val(d, 100)) })).sort((a, b) => a.y - b.y);
      ends.forEach((e) => { e.y0 = e.y; });
      for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 14) ends[i].y = ends[i - 1].y + 14;
      // labels that run past the plot's floor are pushed back up, so they never sit on the axis
      const floor = H - M.b - 16;
      if (ends.length && ends[ends.length - 1].y > floor) {
        ends[ends.length - 1].y = floor;
        for (let i = ends.length - 2; i >= 0; i--) if (ends[i + 1].y - ends[i].y < 14) ends[i].y = ends[i + 1].y - 14;
      }
      for (const e of ends) {
        // a short leader from the line's end to its label
        svg.append('path').attr('d', `M${W - M.r + 3},${e.y0} L${W - M.r + 10},${e.y0} L${W - M.r + 14},${e.y}`).style('fill', 'none').style('stroke', L.specColor(e.d.s)).style('stroke-opacity', 0.5).style('stroke-width', 1);
        svg.append('text').attr('x', W - M.r + 18).attr('y', e.y + 4).style('font-size', '11.5px').style('fill', L.specColor(e.d.s)).style('cursor', 'default')
          .text(e.d.s.spec.length > 26 ? L.shortSpec(e.d.s.spec) : e.d.s.spec).on('mouseenter', () => focus(e.d.s)).on('mouseleave', () => focus(null));
      }
    }
    const tip = d3.select(el).append('div').attr('class', 'lc-tip').style('display', 'none');
    const rule = svg.append('line').attr('y1', M.t).attr('y2', H - M.b).style('stroke', 'var(--color-fg-muted)').style('display', 'none');
    svg.append('rect').attr('x', M.l).attr('y', M.t).attr('width', Math.max(0, W - M.l - M.r)).attr('height', H - M.t - M.b).style('fill', 'transparent')
      .on('mousemove', (ev) => {
        const [px, py] = d3.pointer(ev, el);
        const i = Math.max(0, Math.min(100, Math.round(x.invert(d3.pointer(ev, svg.node())[0]) * 100)));
        rule.style('display', null).attr('x1', x(C.steps[i])).attr('x2', x(C.steps[i]));
        const best = C.lead[i].pts[i].v;
        tip.style('display', null).style('left', Math.min(px + 14, W - 300) + 'px').style('top', Math.max(0, py - 40) + 'px').html('');
        tip.append('div').attr('class', 't-h').text(`${100 - i}% ${L.STAT[C.xk].short} · ${i}% ${L.STAT[C.yk].short}`);
        const amt = L.splitItem([C.xk, C.yk], [1 - C.steps[i], C.steps[i]], C.budget, m.costs);
        tip.append('div').attr('class', 't-sub').text(Object.entries(amt).map(([k, v]) => `${Math.round(v)} ${L.STAT[k].short}`).join(', '));
        [...C.series].sort((a, b) => b.pts[i].v - a.pts[i].v).forEach((d) => {
          const inC = best > 0 && d.pts[i].v >= S.claim * best;
          const r = tip.append('div').attr('class', 't-r' + (inC ? '' : ' out'));
          r.append('i').style('background', L.specColor(d.s)); r.append('span').text(d.s.spec);
          r.append('span').text(share ? Math.round((100 * d.pts[i].v) / (best || 1)) + '%' : L.fmtPct(d.pts[i].v));
        });
      })
      .on('mouseleave', () => { tip.style('display', 'none'); rule.style('display', 'none'); });
  });
})();
