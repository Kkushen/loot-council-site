// Stat weights tab: a sortable, filterable heat table with a spec profile and a stat ranking beside it.
(function () {
  const L = window.LCM, S = L.S;
  L.follow('wtable', 'wspec', 'wstat');
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const PODIUM = ['#d4a72c', '#9aa3ad', '#b87333'];
  const redraw = () => { dash.draw('wtable'); dash.draw('wspec'); dash.draw('wstat'); };
  L.bindSeg('wrole', 'wrole', redraw);
  L.bindSeg('wcolor', 'wcolor', () => dash.draw('wtable'));
  L.bindSeg('wcols', 'wcols', () => dash.draw('wtable'));
  L.bindSeg('unit', 'unit', redraw);
  const search = document.getElementById('w-search');
  if (search) search.addEventListener('input', () => dash.draw('wtable'));

  function columns(m) {
    return L.STATS.filter((s) => {
      if (S.unit === 'budget' && (s.weapon || !(m.costs[s.k] > 0))) return false;
      if (S.wcols === 'core') return s.core || s.weapon;
      return true;
    }).flatMap((s) => (s.k === 'hit' ? HIT_COLS : s.k === 'exp' ? EXP_COLS : [s]));
  }
  // hit as two columns: before and after the spec's cap
  const EXP_COLS = [{ k: 'exp_pre', label: 'Expertise before cap', short: 'Exp<cap', virt: 'exp_pre' }, { k: 'exp_post', label: 'Expertise after cap', short: 'Exp>cap', virt: 'exp_post' }];
  const baseK = (c) => (c.virt ? c.virt.split('_')[0] : c.k);
  const HIT_COLS = [{ k: 'hit_pre', label: 'Hit before cap', short: 'Hit<cap', virt: 'hit_pre' }, { k: 'hit_post', label: 'Hit after cap', short: 'Hit>cap', virt: 'hit_post' }];
  // the value a cell shows: % DPS per 10 points (weapon DPS per 1), or per 10 points of item budget
  function cellValue(m, spec, s) {
    let v = s.virt ? 10 * (spec[s.virt] || 0) : L.statValue(spec, s.k) * (s.weapon ? 1 : 10);
    if (S.unit === 'budget') v = v / m.costs[baseK(s)];
    return v;
  }
  function visibleSpecs(m) {
    const q = (search && search.value || '').trim().toLowerCase();
    return m.specs.filter((s) => S.classes.has(s.class) && (S.wrole === 'all' || s.role === S.wrole) && (!q || s.spec.toLowerCase().includes(q)));
  }
  L.weightsHelpers = { cellValue };

  dash.draw('wtable', (box) => {
    const m = L.model();
    if (m.status !== 'ok') { L.placeholder(box, L.statusText(m)); return; }
    const cols = columns(m);
    let specs = visibleSpecs(m);
    if (!specs.length) { L.placeholder(box, 'No spec matches these filters.'); return; }
    const vals = new Map(specs.map((s) => [s.spec, Object.fromEntries(cols.map((c) => [c.k, cellValue(m, s, c)]))]));
    const colMax = Object.fromEntries(cols.map((c) => [c.k, d3.max(specs, (s) => vals.get(s.spec)[c.k]) || 0]));
    const ranks = Object.fromEntries(cols.map((c) => { const sorted = specs.map((s) => vals.get(s.spec)[c.k]).sort((a, b) => b - a); return [c.k, (v) => sorted.indexOf(v) + 1]; }));
    const k = S.wsort.k, dir = S.wsort.dir;
    specs = [...specs].sort((a, b) => {
      if (k === 'spec') return dir * (a.idx - b.idx);
      if (k === 'dps') return dir * (b.base_dps - a.base_dps);
      return dir * ((vals.get(b.spec)[k] ?? -1e9) - (vals.get(a.spec)[k] ?? -1e9));
    });
    box.replaceChildren();
    const tbl = el('table', 'lc-wt'); tbl.setAttribute('aria-label', 'Stat weights per spec');
    const thead = el('thead'); const hr = el('tr');
    const th0 = el('th', 'lc-first'); th0.append(el('div', 'lc-hint', S.unit === 'budget' ? '% DPS per 10 budget points' : S.unit === 'rank' ? 'Rank among the specs shown' : '% DPS per 10 points (weapon DPS: per 1)'), el('div', null, 'Spec ' + (k === 'spec' ? (dir > 0 ? '↓' : '↑') : '')));
    th0.addEventListener('click', () => { S.wsort = { k: 'spec', dir: k === 'spec' ? -dir : 1 }; dash.draw('wtable'); });
    hr.appendChild(th0);
    const thd = el('th'); thd.appendChild(el('span', 'lc-colh', 'Sim DPS' + (k === 'dps' ? (dir > 0 ? ' ↓' : ' ↑') : '')));
    thd.addEventListener('click', () => { S.wsort = { k: 'dps', dir: k === 'dps' ? -dir : 1 }; dash.draw('wtable'); });
    hr.appendChild(thd);
    for (const c of cols) {
      const th = el('th', (k === c.k ? 'lc-sorted ' : '') + (S.wstat === c.k ? 'lc-selcol' : ''));
      th.appendChild(el('span', 'lc-colh', c.label + (k === c.k ? (dir > 0 ? ' ↓' : ' ↑') : '')));
      th.setAttribute('aria-sort', k === c.k ? (dir > 0 ? 'descending' : 'ascending') : 'none');
      th.addEventListener('click', () => { S.wsort = { k: c.k, dir: k === c.k ? -dir : 1 }; S.wstat = baseK(c); dash.draw('wtable'); dash.draw('wstat'); });
      hr.appendChild(th);
    }
    thead.appendChild(hr); tbl.appendChild(thead);
    // heat: low values warm, high values green, through a pale middle
    const dark = L.isDarkTheme();
    const heat = dark ? d3.interpolateLab('#b4532a', '#d6b84a') : d3.interpolateLab('#f6c39a', '#f3e39a');
    const heat2 = dark ? d3.interpolateLab('#d6b84a', '#2f9e62') : d3.interpolateLab('#f3e39a', '#7cc98f');
    const heatAt = (t) => (t < 0.5 ? heat(t * 2) : heat2((t - 0.5) * 2));
    const tip = el('div', 'lc-tip'); tip.style.display = 'none';
    const tb = el('tbody');
    for (const s of specs) {
      const tr = el('tr', S.wspec === s.spec || S.wspec2 === s.spec ? 'lc-sel' : '');
      const th = el('th'); th.appendChild(L.specLabel(s, { short: true })); th.title = s.spec + ' · ' + s.role;
      th.addEventListener('click', (ev) => {
        if (ev.shiftKey && S.wspec && S.wspec !== s.spec) S.wspec2 = S.wspec2 === s.spec ? null : s.spec;
        else { S.wspec = s.spec; if (S.wspec2 === s.spec) S.wspec2 = null; }
        dash.draw('wtable'); dash.draw('wspec');
      });
      tr.appendChild(th);
      tr.appendChild(el('td', 'lc-dps', d3.format(',.0f')(S.gear === 'geared' && s.base_dps_geared ? s.base_dps_geared : s.base_dps)));
      for (const c of cols) {
        const v = vals.get(s.spec)[c.k], mx = colMax[c.k], rk = ranks[c.k](v);
        const td = el('td', S.wstat === c.k ? 'lc-selcol' : '');
        const share = mx > 0 ? Math.max(0, v) / mx : 0;
        let bg = 'transparent', fg = 'var(--color-fg)';
        if (v < -0.0005) { bg = 'color-mix(in srgb, var(--color-bad) 22%, #1a1a1f)'; }
        else if (S.wcolor === 'heat') { if (v > 0.0005) { bg = `color-mix(in srgb, #d4a84f ${Math.round(6 + 58 * Math.pow(share, 1.15))}%, #1a1a1f)`; fg = share > 0.72 ? '#17130a' : 'var(--fg)'; } }
        else if (S.wcolor === 'class') { bg = `color-mix(in srgb, ${L.specColor(s)} ${Math.round(8 + 80 * Math.pow(share, 1.2))}%, transparent)`; }
        else if (S.wcolor === 'podium') { if (v > 0 && rk <= 3) { bg = `color-mix(in srgb, ${PODIUM[rk - 1]} 70%, transparent)`; } else if (v > 0) bg = `color-mix(in srgb, var(--color-fg) ${Math.round(4 + 10 * share)}%, transparent)`; }
        td.style.background = bg; td.style.color = fg;
        td.textContent = S.unit === 'rank' ? (v > 0.0005 ? String(rk) : '·') : Math.abs(v) >= 0.0005 ? v.toFixed(Math.abs(v) >= 10 ? 1 : 2) : '·';
        td.addEventListener('mousemove', (ev) => {
          const ci = (c.virt ? 0 : L.statCI(s, c.k)) * (c.weapon ? 1 : 10) / (S.unit === 'budget' ? m.costs[baseK(c)] : 1);
          tip.replaceChildren(el('div', 't-h', s.spec), el('div', 't-sub', `${c.label} · ${S.unit === 'budget' ? 'per 10 budget points' : c.weapon ? 'per 1 weapon DPS' : 'per 10 points'}`),
            el('div', null, `${L.fmtPct(v, 3)} DPS (90% range ±${ci.toFixed(3)})`), el('div', 't-sub', `Rank ${rk} of ${specs.length} shown`));
          const r = box.getBoundingClientRect();
          tip.style.display = 'block';
          tip.style.left = Math.min(ev.clientX - r.left + box.scrollLeft + 14, box.scrollLeft + box.clientWidth - 240) + 'px';
          tip.style.top = (ev.clientY - r.top + box.scrollTop + 14) + 'px';
        });
        td.addEventListener('mouseleave', () => { tip.style.display = 'none'; });
        td.addEventListener('click', () => { S.wspec = s.spec; S.wstat = baseK(c); dash.draw('wtable'); dash.draw('wspec'); dash.draw('wstat'); });
        tr.appendChild(td);
      }
      tb.appendChild(tr);
    }
    tbl.appendChild(tb); box.append(tbl, tip);
  });

  // ---------- spec profile ----------
  dash.draw('wspec', (box) => {
    const m = L.model();
    if (m.status !== 'ok') { L.placeholder(box, L.statusText(m)); return; }
    const spec = m.by[S.wspec] || visibleSpecs(m)[0] || m.specs[0];
    const other = S.wspec2 ? m.by[S.wspec2] : null;
    box.replaceChildren();
    const h = el('h4'); h.append(L.emblem(spec.class, 24), el('span', null, spec.spec)); box.appendChild(h);
    box.appendChild(el('div', 'lc-hint', `${spec.role} · ${spec.armor} · ${spec.weapon_setup || '—'} · ${d3.format(',.0f')(S.gear === 'geared' && spec.base_dps_geared ? spec.base_dps_geared : spec.base_dps)} sim DPS`));
    // priority by item budget: what an item should spend its budget on for this spec
    const pr = L.STATS.filter((s) => !s.weapon && !s.school && m.costs[s.k] > 0).map((s) => ({ s, v: L.statValue(spec, s.k) / m.costs[s.k] })).filter((x) => x.v > 0.0003).sort((a, b) => b.v - a.v);
    const p = el('p', 'lc-prio'); p.appendChild(el('b', null, 'Item stat priority: '));
    p.appendChild(document.createTextNode(pr.slice(0, 7).map((x) => x.s.short).join(' › ') || '—'));
    box.appendChild(p);
    // compare picker (choices come from data)
    const sel = document.createElement('select'); sel.className = 'dash-select'; sel.setAttribute('aria-label', 'Compare with another spec');
    sel.appendChild(new Option('Compare with…', ''));
    m.specs.filter((s) => s.spec !== spec.spec).forEach((s) => sel.appendChild(new Option(s.spec, s.spec)));
    sel.value = other ? other.spec : '';
    sel.addEventListener('change', () => { S.wspec2 = sel.value || null; dash.draw('wspec'); dash.draw('wtable'); });
    box.appendChild(sel);
    // bars: per 10 points
    const stats = L.STATS.filter((s) => !s.weapon && (s.core || Math.abs(L.statValue(spec, s.k)) > 0.0003 || (other && Math.abs(L.statValue(other, s.k)) > 0.0003)));
    const rows = stats.map((s) => ({ s, v: L.statValue(spec, s.k) * 10, ci: L.statCI(spec, s.k) * 10, o: other ? L.statValue(other, s.k) * 10 : null })).sort((a, b) => b.v - a.v);
    const W = box.clientWidth, rowH = other ? 22 : 18, labW = 104, H = rows.length * rowH + 28;
    const svg = d3.select(box).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', `Bar chart: % DPS per 10 points of each stat for ${spec.spec}`);
    const max = d3.max(rows, (r) => Math.max(r.v + r.ci, r.o || 0)) || 0.1;
    const min = Math.min(0, d3.min(rows, (r) => Math.min(r.v, r.o == null ? 0 : r.o)));
    const x = d3.scaleLinear().domain([min, max]).range([labW, W - 46]);
    svg.append('text').attr('x', labW).attr('y', 12).attr('class', 'muted').style('font-size', '11px').text('% DPS per 10 points' + (other ? ` · faint: ${L.shortSpec(other.spec)}` : ''));
    rows.forEach((r, i) => {
      const y = 22 + i * rowH;
      svg.append('text').attr('x', labW - 6).attr('y', y + rowH / 2 + 3).attr('text-anchor', 'end').style('font-size', '11.5px').text(r.s.label.replace(' rating', '').replace('penetration', 'pen.'));
      const x0 = x(0);
      svg.append('rect').attr('x', Math.min(x0, x(r.v))).attr('y', y + 2).attr('width', Math.max(1, Math.abs(x(r.v) - x0))).attr('height', other ? rowH / 2 - 2 : rowH - 5).attr('rx', 2).style('fill', '#d4a84f').style('fill-opacity', 0.85);
      if (r.ci > 0) svg.append('line').attr('x1', x(r.v - r.ci)).attr('x2', x(r.v + r.ci)).attr('y1', y + (other ? rowH / 4 + 1 : rowH / 2)).attr('y2', y + (other ? rowH / 4 + 1 : rowH / 2)).style('stroke', 'var(--color-fg)').style('stroke-opacity', 0.45);
      if (other) svg.append('rect').attr('x', Math.min(x0, x(r.o))).attr('y', y + rowH / 2).attr('width', Math.max(1, Math.abs(x(r.o) - x0))).attr('height', rowH / 2 - 3).attr('rx', 2).style('fill', '#7f9bc7').style('fill-opacity', 0.75);
      svg.append('text').attr('x', Math.max(x(r.v), x0) + 4).attr('y', y + (other ? rowH / 2 - 1 : rowH / 2 + 3)).style('font-size', '10.5px').attr('class', 'muted').text(r.v.toFixed(2));
    });
  });

  // ---------- stat ranking ----------
  dash.draw('wstat', (box) => {
    const m = L.model();
    if (m.status !== 'ok') { L.placeholder(box, L.statusText(m)); return; }
    const st = L.STAT[S.wstat] || L.STAT.str;
    const specs = m.specs.filter((s) => S.classes.has(s.class) && (S.wrole === 'all' || s.role === S.wrole));
    const all = specs.map((s) => ({ s, v: L.statValue(s, st.k) * (st.weapon ? 1 : 10) })).sort((a, b) => b.v - a.v);
    const rows = S.wstatAll ? all : all.slice(0, 10);
    box.replaceChildren();
    const h = el('h4', null, st.label); box.appendChild(h);
    const best = rows.length ? rows[0].v : 0;
    const claim = all.filter((r) => best > 0 && r.v >= S.claim * best);
    box.appendChild(el('div', 'lc-hint', `${st.weapon ? 'per 1 weapon DPS' : 'per 10 points'}${m.costs[st.k] ? ` · costs ${m.costs[st.k].toFixed(2)} budget per point` : ''} · ${claim.length} spec${claim.length === 1 ? '' : 's'} within your ${Math.round(S.claim * 100)}% line`));
    const W = box.clientWidth, rowH = 17, labW = Math.min(170, W * 0.5), H = rows.length * rowH + 16;
    const svg = d3.select(box).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', `Ranking of specs by ${st.label}`);
    const x = d3.scaleLinear().domain([Math.min(0, d3.min(rows, (r) => r.v) || 0), Math.max(0.0001, best)]).range([labW, W - 44]);
    if (best > 0) svg.append('line').attr('x1', x(best * S.claim)).attr('x2', x(best * S.claim)).attr('y1', 4).attr('y2', H).style('stroke', 'var(--color-fg)').style('stroke-dasharray', '3 3');
    rows.forEach((r, i) => {
      const y = 6 + i * rowH, inC = best > 0 && r.v >= S.claim * best;
      svg.append('text').attr('x', labW - 6).attr('y', y + rowH / 2 + 3).attr('text-anchor', 'end').style('font-size', '11px').style('font-weight', inC ? 600 : 400).text(L.shortSpec(r.s.spec).length > 24 ? L.shortSpec(r.s.spec).slice(0, 23) + '…' : r.s.spec.length < 26 ? r.s.spec : L.shortSpec(r.s.spec));
      svg.append('rect').attr('x', Math.min(x(0), x(r.v))).attr('y', y + 2).attr('width', Math.max(1, Math.abs(x(r.v) - x(0)))).attr('height', rowH - 5).attr('rx', 2).style('fill', inC ? L.specColor(r.s) : 'var(--cds-chart-muted)');
      svg.append('text').attr('x', Math.max(x(r.v), x(0)) + 4).attr('y', y + rowH / 2 + 3).style('font-size', '10.5px').attr('class', 'muted').text(r.v.toFixed(2));
    });
    if (all.length > 10) {
      const more = el('button', 'lc-link lc-showall', S.wstatAll ? 'Show the top 10' : `Show all ${all.length}`); more.type = 'button';
      more.addEventListener('click', () => { S.wstatAll = !S.wstatAll; dash.draw('wstat'); });
      box.appendChild(more);
    }
  });
})();
