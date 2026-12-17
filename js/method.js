// Method tab: agreement with the sim developers' weights, and the builds behind every number.
(function () {
  const L = window.LCM;
  dash.draw('validation', (el) => {
    const d = dash.data('preset_check');
    const b = dash.data('spec_builds');
    if (d.status !== 'ok' || b.status !== 'ok') { L.placeholder(el, d.status === 'error' ? 'The comparison did not load.' : '—'); return; }
    const m = L.model();
    const rows = d.data.filter((r) => +r.preset_ep > 0 && +r.sim_ep > -1);
    el.replaceChildren();
    const W = el.clientWidth, H = Math.min(420, Math.max(320, W * 0.7));
    const M = { l: 46, r: 14, t: 14, b: 40 };
    const mx = d3.max(rows, (r) => Math.max(+r.preset_ep, +r.sim_ep + +r.sim_ci)) * 1.05;
    const x = d3.scaleSqrt().domain([0, mx]).range([M.l, W - M.r]);
    const y = d3.scaleSqrt().domain([0, mx]).range([H - M.b, M.t]);
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('viewBox', `0 0 ${W} ${H}`).attr('role', 'img').attr('aria-label', 'Scatter of these stat weights against the sim developers’ published weights');
    svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${H - M.b})`).call(d3.axisBottom(x).ticks(6));
    svg.append('g').attr('class', 'axis').attr('transform', `translate(${M.l},0)`).call(d3.axisLeft(y).ticks(6));
    svg.append('line').attr('x1', x(0)).attr('y1', y(0)).attr('x2', x(mx)).attr('y2', y(mx)).style('stroke', 'var(--cds-chart-reference)').style('stroke-dasharray', '4 4');
    svg.append('text').attr('x', W - M.r).attr('y', H - 6).attr('text-anchor', 'end').attr('class', 'muted').style('font-size', '11px').text('Weight the sim’s site ships (EP) →');
    svg.append('text').attr('x', M.l + 6).attr('y', M.t + 4).attr('class', 'muted').style('font-size', '11px').text('↑ Measured here (EP, 90% range)');
    const tip = d3.select(el).append('div').attr('class', 'lc-tip').style('display', 'none');
    const col = (r) => (m.status === 'ok' && m.by[r.spec] ? L.specColor(m.by[r.spec]) : 'var(--color-fg)');
    for (const r of rows) {
      const px = x(+r.preset_ep), lo = Math.max(0, +r.sim_ep - +r.sim_ci), hi = +r.sim_ep + +r.sim_ci;
      if (+r.sim_ci > 0) svg.append('line').attr('x1', px).attr('x2', px).attr('y1', y(lo)).attr('y2', y(hi)).style('stroke', col(r)).style('stroke-opacity', 0.5);
      svg.append('circle').attr('cx', px).attr('cy', y(Math.max(0, +r.sim_ep))).attr('r', 4).style('fill', col(r)).style('stroke', 'var(--color-panel)')
        .on('mousemove', (ev) => {
          const [a, bb] = d3.pointer(ev, el);
          tip.style('display', null).style('left', Math.min(a + 14, W - 260) + 'px').style('top', bb + 10 + 'px').html('');
          tip.append('div').attr('class', 't-h').text(`${r.spec} · ${r.stat_label}`);
          tip.append('div').text(`Here: ${(+r.sim_ep).toFixed(2)} ± ${(+r.sim_ci).toFixed(2)} · site: ${(+r.preset_ep).toFixed(2)}`);
          tip.append('div').attr('class', 't-sub').text(`Both in units of ${r.ref_label}. ${r.note || ''}`);
        }).on('mouseleave', () => tip.style('display', 'none'));
    }
  });
  dash.draw('validation-text', (el) => {
    const a = dash.data('agreement');
    if (a.status !== 'ok' || !a.data || !a.data.length) { el.textContent = '—'; return; }
    const r = a.data[0];
    el.replaceChildren();
    const t = (x) => el.appendChild(document.createTextNode(x));
    const b = (x, f) => { const e = document.createElement('b'); e.textContent = x; e.setAttribute('data-source', 'agreement'); e.setAttribute('data-field', f); e.setAttribute('data-row', '0'); el.appendChild(e); };
    b(r.share_within + '%', 'share_within'); t(' of ');
    b(String(r.compared), 'compared'); t(' weights across ');
    b(String(r.specs), 'specs'); t(' builds land within 15% of the developers’ own numbers (median gap ');
    b(r.median_gap_pct + '%', 'median_gap_pct');
    t('). Disagreements are mostly on stats that depend on caps and settings: haste, hit, expertise, spell penetration and weapon DPS.');
  });
  dash.draw('builds', (el) => {
    const b = dash.data('spec_builds');
    el.replaceChildren();
    if (b.status !== 'ok') return;
    const m = L.model();
    for (const r of b.data) {
      if (m.status === 'ok' && !m.by[r.spec]) continue; // left out of the explorer
      const tr = document.createElement('tr');
      const td = (txt, cls, code) => { const c = document.createElement('td'); if (cls) c.className = cls; if (code) { const k = document.createElement('code'); k.textContent = txt; c.appendChild(k); } else c.textContent = txt; tr.appendChild(c); return c; };
      const first = td('');
      if (m.status === 'ok' && m.by[r.spec]) first.appendChild(L.specLabel(m.by[r.spec])); else first.textContent = r.spec;
      td(r.talents, '', true); td(r.gear_set); td(r.rotation); td(r.weapon_setup || '—');
      td(d3.format(',.0f')(+r.base_dps), 'num'); td(r.base_dps_geared ? d3.format(',.0f')(+r.base_dps_geared) : '—', 'num'); td((+r.hit_pct_at_gear).toFixed(1) + '%', 'num');
      el.appendChild(tr);
    }
  });
})();
