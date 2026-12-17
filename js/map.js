// Item map: every split of an item's budget between three stats (a triangle), or four (a pyramid), coloured by the spec that gains most.
(function () {
  const L = window.LCM, S = L.S;
  L.follow('territory', 'map-legend', 'map-title');
  const valOf = (id, dflt) => { const e = document.getElementById(id); return e ? e.value : dflt; };
  const N = 60;  // triangle steps per edge
  const NP = 14; // pyramid steps per edge
  const redraw = () => { const sf = document.getElementById('t-spec-field'); if (sf) sf.hidden = S.tcolor !== 'one'; dash.draw('territory'); dash.draw('map-legend'); dash.draw('map-title'); };
  L.bindSeg('tview', 'tview', redraw);
  L.bindSeg('tcolor', 'tcolor', redraw);
  L.bindSeg('trank', 'trank', redraw, (v) => +v);
  ['t-a', 't-b', 't-c', 't-d', 't-armor', 't-spec'].forEach((id) => { const e = document.getElementById(id); if (e) e.addEventListener('change', redraw); });
  ['t-budget', 't-dshare'].forEach((id) => { const e = document.getElementById(id); if (e) e.addEventListener('input', () => { redraw(); dash.draw('tbudget-out'); dash.draw('dshare-out'); }); });
  const reset = document.getElementById('map-reset');
  if (reset) reset.addEventListener('click', () => { S.mapOff.clear(); redraw(); });
  dash.draw('tbudget-out', (e) => { e.textContent = valOf('t-budget', '60'); });
  dash.draw('dshare-out', (e) => { e.textContent = valOf('t-dshare', '0') + '%'; });

  function settings(m) {
    const keys = [valOf('t-a', 'str'), valOf('t-b', 'agi'), valOf('t-c', 'sp')];
    const d = valOf('t-d', 'none');
    const dk = d && d !== 'none' && !keys.includes(d) ? d : null;
    return { keys, dk, ds: dk ? +valOf('t-dshare', '0') / 100 : 0, budget: +valOf('t-budget', '60'), armor: valOf('t-armor', 'None'), rank: S.trank || 1 };
  }
  const oneSpecOf = (m) => m.by[valOf('t-spec', 'Rogue Combat (Swords)')] || null;
  function activeSpecs(m, armor) { return m.specs.filter((s) => L.eligible(s, armor) && !S.mapOff.has(s.spec)); }
  function evalPoint(m, specs, keys4, f4, budget) {
    const item = L.splitItem(keys4, f4, budget, m.costs);
    const vals = specs.map((s) => ({ s, v: 100 * L.fit(s, item, m.costs) })).sort((a, b) => b.v - a.v);
    const best = vals.length ? vals[0].v : 0;
    const claims = best > 0 ? vals.filter((x) => x.v >= S.claim * best).length : 0;
    const pick = vals[(S.trank || 1) - 1];
    const os = S.tcolor === 'one' ? oneSpecOf(m) : null;
    return { item, vals, best, claims, win: pick && pick.v > 0 ? pick.s : null, one: os ? L.itemValue(os, item) : 0 };
  }
  let triCache = null, pyrCache = null;
  function triangle(m) {
    const st = settings(m);
    const key = JSON.stringify([st, S.claim, S.trank, [...S.mapOff], [...S.classes], S.armor, S.hit, S.gear, S.tcolor, valOf('t-spec', '')]);
    if (triCache && triCache.key === key && triCache.m === m) return triCache;
    const specs = activeSpecs(m, st.armor);
    const pts = [];
    const keys4 = st.dk ? [...st.keys, st.dk] : st.keys;
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N - i; j++) {
      const k = N - i - j, f = [i / N, j / N, k / N];
      const f4 = st.dk ? [...f.map((x) => x * (1 - st.ds)), st.ds] : f;
      pts.push({ i, j, k, f, f4, ...evalPoint(m, specs, keys4, f4, st.budget) });
    }
    triCache = { key, m, st, specs, pts, keys4 };
    return triCache;
  }
  function pyramid(m) {
    const st = settings(m);
    if (!st.dk) return null;
    const key = JSON.stringify([st.keys, st.dk, st.budget, st.armor, S.claim, S.trank, [...S.mapOff], [...S.classes], S.armor, S.hit, S.gear, S.tcolor, valOf('t-spec', '')]);
    if (pyrCache && pyrCache.key === key && pyrCache.m === m) return pyrCache;
    const specs = activeSpecs(m, st.armor);
    const keys4 = [...st.keys, st.dk];
    const pts = [];
    for (let i = 0; i <= NP; i++) for (let j = 0; j <= NP - i; j++) for (let k = 0; k <= NP - i - j; k++) {
      const l = NP - i - j - k, f4 = [i / NP, j / NP, k / NP, l / NP];
      pts.push({ i, j, k, l, f4, ...evalPoint(m, specs, keys4, f4, st.budget) });
    }
    pyrCache = { key, m, st, specs, pts, keys4 };
    return pyrCache;
  }
  const idx = (i, j) => (i * (2 * N + 3 - i)) / 2 + j;
  function problems(m, st) {
    const all = st.dk ? [...st.keys, st.dk] : st.keys;
    if (new Set(st.keys).size < 3) return 'Pick three different stats for the corners.';
    const missing = all.filter((k) => !(m.costs[k] > 0));
    if (missing.length) return `No Forever item in the database carries ${missing.map((k) => L.STAT[k].label).join(', ')}, so its item cost is unknown.`;
    return '';
  }

  dash.draw('map-title', (e) => {
    const m = L.model();
    if (m.status !== 'ok') { e.textContent = '—'; return; }
    const st = settings(m);
    const place = ['', 'gains most', 'is second', 'is third'][S.trank || 1];
    const names = st.keys.map((k) => L.STAT[k].short).join(' · ');
    if (S.tcolor === 'one') {
      const os = oneSpecOf(m), G = S.tview === 'pyr' && st.dk ? pyramid(m) : triangle(m);
      if (!os || problems(m, st) || !G) { e.textContent = '—'; return; }
      const b = G.pts.reduce((a, p) => (p.one > a.one ? p : a), G.pts[0]);
      e.textContent = `${L.shortSpec(os.spec)} · best split: ${G.keys4.map((k, q) => [k, b.f4[q]]).filter((x) => x[1] >= 0.005).sort((x, y) => y[1] - x[1]).map(([k, f]) => Math.round(f * 100) + '% ' + L.STAT[k].short).join(' · ')} (${L.fmtPct(b.one)})`;
      return;
    }
    e.textContent = S.tcolor === 'claims' ? `How many specs have a claim · ${names}` : S.tview === 'pyr' && st.dk ? `Who ${place} · ${names} · ${L.STAT[st.dk].short}` : `Who ${place} · ${names}${st.dk && st.ds > 0 ? ` + ${Math.round(st.ds * 100)}% ${L.STAT[st.dk].short}` : ''}`;
  });

  dash.draw('map-legend', (box) => {
    const m = L.model();
    box.replaceChildren();
    if (m.status !== 'ok') { L.placeholder(box, L.statusText(m)); return; }
    const st = settings(m);
    if (problems(m, st)) { L.placeholder(box, '—'); return; }
    const G = S.tview === 'pyr' && st.dk ? pyramid(m) : triangle(m);
    const counts = d3.rollup(G.pts.filter((p) => p.win), (v) => v.length, (p) => p.win.spec);
    const all = m.specs.filter((s) => L.eligible(s, st.armor));
    all.sort((a, b) => (S.mapOff.has(b.spec) - S.mapOff.has(a.spec)) || (counts.get(b.spec) || 0) - (counts.get(a.spec) || 0) || a.idx - b.idx);
    for (const s of all) {
      const on = !S.mapOff.has(s.spec);
      const b = document.createElement('button'); b.type = 'button'; b.className = 'lc-leg'; b.setAttribute('aria-pressed', String(on));
      b.appendChild(L.emblem(s.class, 16));
      const n = document.createElement('span'); n.textContent = s.spec; b.appendChild(n);
      const share = document.createElement('span'); share.className = 'lc-share';
      const c = counts.get(s.spec) || 0;
      share.textContent = on ? (c ? Math.round((100 * c) / G.pts.length) + '%' : '–') : 'off';
      b.appendChild(share);
      if (on && c) { const bar = document.createElement('i'); bar.className = 'lc-swatchbar'; bar.style.background = L.specColor(s); bar.style.width = Math.max(4, (100 * c) / G.pts.length) + '%'; b.appendChild(bar); }
      b.addEventListener('click', () => { if (S.mapOff.has(s.spec)) S.mapOff.delete(s.spec); else S.mapOff.add(s.spec); redraw(); });
      box.appendChild(b);
    }
  });

  // tooltip rows for one point
  function fillTip(tip, head, sub, p) {
    tip.replaceChildren();
    const h = document.createElement('div'); h.className = 't-h'; h.textContent = head;
    const s = document.createElement('div'); s.className = 't-sub'; s.textContent = sub;
    tip.append(h, s);
    const cl = document.createElement('div'); cl.className = 't-claim'; cl.textContent = `Claim: ≥ ${Math.round(S.claim * 100)}% of best`; tip.append(cl);
    let shownOut = false;
    p.vals.slice(0, 9).forEach((x, i) => {
      const inClaim = p.best > 0 && x.v >= S.claim * p.best;
      if (!inClaim && !shownOut) { shownOut = true; const o = document.createElement('div'); o.className = 't-claim'; o.textContent = 'No claim'; tip.append(o); }
      const r2 = document.createElement('div'); r2.className = 't-r' + (inClaim ? '' : ' out');
      const sw = document.createElement('i'); sw.style.background = L.specColor(x.s);
      const nm = document.createElement('span'); nm.textContent = `${i + 1}. ${x.s.spec}`;
      const v = document.createElement('span'); v.textContent = Math.round(x.v) + '% fit';
      r2.append(sw, nm, v); tip.append(r2);
    });
  }

  dash.draw('territory', {
    mount: () => ({ drag: null }),
    update: (el, made) => {
      const m = L.model();
      if (m.status !== 'ok') { L.placeholder(el, L.statusText(m)); return; }
      const st = settings(m);
      const prob = problems(m, st);
      if (prob) { L.placeholder(el, prob); return; }
      const pyr = S.tview === 'pyr';
      if (pyr && !st.dk) { L.placeholder(el, 'Pick a fourth corner stat to see the pyramid.'); return; }
      const G = pyr ? pyramid(m) : triangle(m);
      if (!G.specs.length) { L.placeholder(el, 'No spec left: switch some back on, or change the armor type or classes.'); return; }
      el.replaceChildren();
      const W = el.clientWidth;
      const H = Math.max(340, Math.min(600, W * 0.82));
      const dpr = window.devicePixelRatio || 1;
      const canvas = document.createElement('canvas');
      canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', `Map of which spec gains most from items that split their budget between ${G.keys4.map((k) => L.STAT[k].label).join(', ')}`);
      canvas.style.cursor = S.tview === '2d' ? 'crosshair' : 'grab';
      el.appendChild(canvas);
      const tip = document.createElement('div'); tip.className = 'lc-tip'; tip.style.display = 'none'; el.appendChild(tip);
      if (S.tview !== '2d') { const h = document.createElement('div'); h.className = 'lc-3dhint'; h.textContent = S.tcolor === 'one' ? 'Drag to turn · bigger and greener = more DPS for this spec · ring = best split' : pyr ? 'Drag to turn · bigger ball = the item suits the spec shown there better · outlined = the share you set for the 4th stat' : 'Drag to turn · height = % DPS for the spec shown'; el.appendChild(h); }
      const ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr);
      const fg = L.cssVar('--color-fg', el) || '#222', muted = L.cssVar('--color-fg-muted', el) || '#777', bg = L.cssVar('--color-panel', el) || '#fff';
      const P = G.pts;
      const maxClaims = d3.max(P, (p) => p.claims) || 1;
      // one spec: colour and blob size by that spec's gain, best split ringed
      const maxOne = d3.max(P, (p) => p.one) || 1e-9, minOne = Math.max(0, d3.min(P, (p) => p.one) || 0);
      const oneT = (p) => Math.max(0, p.one - minOne) / Math.max(1e-9, maxOne - minOne);
      const ramp = (t) => (t < 0.5 ? d3.interpolateLab('#c4612f', '#e0c255')(t * 2) : d3.interpolateLab('#e0c255', '#2f9e62')((t - 0.5) * 2));
      const winV = (p) => (p.win ? Math.max(0, p.vals[(S.trank || 1) - 1].v) : 0);
      const maxWin = d3.max(P, winV) || 1e-9, minWin = d3.min(P.filter((p) => p.win), winV) || 0;
      const winT = (p) => (p.win ? Math.max(0, winV(p) - minWin) / Math.max(1e-9, maxWin - minWin) : 0);
      const bestOne = S.tcolor === 'one' ? P.reduce((a, p) => (p.one > a.one ? p : a), P[0]) : null;
      const claimColor = (n) => d3.interpolateRgb(bg, fg)(0.1 + 0.8 * ((n - 1) / Math.max(1, maxClaims - 1)));
      const colorOf = (p) => (S.tcolor === 'one' ? (p.one > 0 ? ramp(oneT(p)) : bg) : !p.win ? bg : S.tcolor === 'claims' ? claimColor(p.claims) : L.specColor(p.win));
      const vKey = (p) => (S.tcolor === 'one' ? Math.round(oneT(p) * 10) : S.tcolor === 'claims' ? p.claims : p.win ? p.win.spec : '');
      const sans = L.cssVar('--font-anthropic-sans', el) || 'sans-serif';
      let draw, pick;

      if (pyr) {
        // tetrahedron corners in 3D
        const V4 = [[0, 0, 1.15], [-1, -0.577, -0.38], [1, -0.577, -0.38], [0, 1.155, -0.38]];
        const sc = Math.min(W, H) * 0.4;
        const proj = (x, y, z) => {
          const cy = Math.cos(S.pyaw), sy = Math.sin(S.pyaw), cp = Math.cos(S.ppitch), sp = Math.sin(S.ppitch);
          const x1 = x * cy - y * sy, y1 = x * sy + y * cy;
          const y2 = y1 * cp - z * sp, z2 = y1 * sp + z * cp;
          return [W / 2 + x1 * sc, H / 2 + 20 - z2 * sc, y2];
        };
        const at = (f) => { let x = 0, y = 0, z = 0; f.forEach((w, q) => { x += w * V4[q][0]; y += w * V4[q][1]; z += w * V4[q][2]; }); return [x, y, z]; };
        const slice = Math.round(st.ds * NP);
        draw = () => {
          ctx.clearRect(0, 0, W, H);
          const corners = V4.map((v) => proj(...v));
          ctx.strokeStyle = muted; ctx.lineWidth = 1; ctx.setLineDash([3, 4]);
          for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) { ctx.beginPath(); ctx.moveTo(corners[a][0], corners[a][1]); ctx.lineTo(corners[b][0], corners[b][1]); ctx.stroke(); }
          ctx.setLineDash([]);
          const items = P.map((p) => ({ p, s: proj(...at(p.f4)) })).sort((a, b) => b.s[2] - a.s[2]);
          for (const { p, s } of items) {
            // size = how much DPS the item gives the spec shown there (the one picked, or the winner); slice ringed
            const onSlice = st.ds > 0 && p.l === slice;
            const t = S.tcolor === 'one' ? oneT(p) : winT(p);
            const r = (1.2 + 8 * t * t) * (1 - 0.22 * s[2]);
            ctx.globalAlpha = 0.3 + 0.7 * t;
            ctx.fillStyle = colorOf(p);
            ctx.beginPath(); ctx.arc(s[0], s[1], Math.max(1.2, r), 0, Math.PI * 2); ctx.fill();
            if (onSlice) { ctx.globalAlpha = 0.9; ctx.strokeStyle = fg; ctx.lineWidth = 1; ctx.stroke(); }
          }
          ctx.globalAlpha = 1;
          if (bestOne) { const b = items.find((it) => it.p === bestOne); if (b) { ctx.strokeStyle = fg; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(b.s[0], b.s[1], 14, 0, Math.PI * 2); ctx.stroke(); } }
          ctx.fillStyle = fg; ctx.font = '600 13px ' + sans; ctx.textAlign = 'center';
          G.keys4.forEach((k, q) => { const c = corners[q]; ctx.fillText(L.STAT[k].label, c[0], c[1] + (c[1] > H / 2 ? 20 : -10)); });
          made.proj = items;
        };
        pick = (mx, my) => {
          if (!made.proj) return null;
          let best = null, bd = 100;
          for (const it of made.proj) { const d = Math.hypot(it.s[0] - mx, it.s[1] - my); if (d < bd && d < 10) { bd = d; best = it.p; } }
          return best;
        };
      } else {
        const padX = 64, padTop = 50, padBot = 50;
        const side = Math.min(W - 2 * padX, (H - padTop - padBot) / 0.866);
        const cx0 = W / 2, cy0 = padTop + side * 0.577;
        const A2 = [cx0, cy0 - side * 0.577], B2 = [cx0 - side / 2, cy0 + side * 0.289], C2 = [cx0 + side / 2, cy0 + side * 0.289];
        const to2 = (f) => [f[0] * A2[0] + f[1] * B2[0] + f[2] * C2[0], f[0] * A2[1] + f[1] * B2[1] + f[2] * C2[1]];
        const faces = [];
        for (let i = 0; i < N; i++) for (let j = 0; j < N - i; j++) {
          faces.push([idx(i, j), idx(i + 1, j), idx(i, j + 1)]);
          if (j < N - i - 1) faces.push([idx(i + 1, j), idx(i + 1, j + 1), idx(i, j + 1)]);
        }
        const kites = (pts) => {
          const md = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
          const c = [(pts[0][0] + pts[1][0] + pts[2][0]) / 3, (pts[0][1] + pts[1][1] + pts[2][1]) / 3];
          return [0, 1, 2].map((q) => [pts[q], md(pts[q], pts[(q + 1) % 3]), c, md(pts[q], pts[(q + 2) % 3])]);
        };
        const maxBest = d3.max(P, (p) => (p.win ? p.vals[(S.trank || 1) - 1].v : 0)) || 1;
        draw = () => {
          ctx.clearRect(0, 0, W, H);
          if (S.tview !== '3d') {
            for (const fc of faces) {
              const pts = fc.map((q) => to2(P[q].f));
              kites(pts).forEach((poly, q) => {
                const col = colorOf(P[fc[q]]);
                ctx.beginPath(); ctx.moveTo(poly[0][0], poly[0][1]); for (let r = 1; r < poly.length; r++) ctx.lineTo(poly[r][0], poly[r][1]); ctx.closePath();
                ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineWidth = 0.6; ctx.fill(); ctx.stroke();
              });
            }
            ctx.strokeStyle = bg; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.beginPath();
            for (const fc of faces) {
              const pts = fc.map((q) => to2(P[q].f));
              const cen = [(pts[0][0] + pts[1][0] + pts[2][0]) / 3, (pts[0][1] + pts[1][1] + pts[2][1]) / 3];
              for (const [u, v] of [[0, 1], [1, 2], [2, 0]]) {
                if (vKey(P[fc[u]]) === vKey(P[fc[v]])) continue;
                ctx.moveTo((pts[u][0] + pts[v][0]) / 2, (pts[u][1] + pts[v][1]) / 2); ctx.lineTo(cen[0], cen[1]);
              }
            }
            ctx.stroke();
            ctx.strokeStyle = muted; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(...A2); ctx.lineTo(...B2); ctx.lineTo(...C2); ctx.closePath(); ctx.stroke();
            const amt = (k, share) => `${Math.round(st.budget * Math.pow(share, 2 / 3) / m.costs[k])} pts`;
            const sh = 1 - st.ds;
            const lab = (k, x, y, align) => { ctx.textAlign = align; ctx.fillStyle = fg; ctx.font = '600 13px ' + sans; ctx.fillText(L.STAT[k].label, x, y); ctx.fillStyle = muted; ctx.font = '11.5px ' + sans; ctx.fillText(amt(k, sh), x, y + 15); };
            if (bestOne) { const b = to2(bestOne.f); ctx.strokeStyle = fg; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(b[0], b[1], 10, 0, Math.PI * 2); ctx.stroke(); }
            lab(st.keys[0], A2[0], A2[1] - 24, 'center'); lab(st.keys[1], B2[0] + 12, B2[1] + 22, 'right'); lab(st.keys[2], C2[0] - 12, C2[1] + 22, 'left');
            if (S.tcolor === 'winner') {
              const groups = [...d3.group(P.filter((p) => p.win), (p) => p.win.spec)].sort((a, b) => b[1].length - a[1].length);
              const placed = [];
              for (const [name, ps] of groups) {
                if (ps.length < 30) continue;
                const xy = ps.map((p) => to2(p.f));
                const x = d3.mean(xy, (d) => d[0]), y = d3.mean(xy, (d) => d[1]);
                const label = L.shortSpec(name), cls = ps[0].win.class;
                ctx.font = '600 12px ' + sans; ctx.textAlign = 'center';
                const tw = ctx.measureText(label).width;
                const box = [x - tw / 2 - 7, y - 15, tw + 14, 34];
                if (placed.some((b) => box[0] < b[0] + b[2] && b[0] < box[0] + box[2] && box[1] < b[1] + b[3] && b[1] < box[1] + box[3])) continue;
                placed.push(box);
                ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.beginPath(); ctx.roundRect(...box, 6); ctx.fill();
                ctx.fillStyle = '#fff'; ctx.fillText(label, x, y); ctx.font = '10.5px ' + sans; ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillText(cls, x, y + 13);
              }
            }
          } else {
            const cy = Math.cos(S.yaw), sy = Math.sin(S.yaw), cp = Math.cos(S.pitch), sp = Math.sin(S.pitch);
            const sc = Math.min(W, H) * 0.42;
            const base = (f) => [-f[1] + f[2], f[0] * 1.155 - f[1] * 0.577 - f[2] * 0.577];
            const proj = (x, y, z) => { const x1 = x * cy - y * sy, y1 = x * sy + y * cy; const y2 = y1 * cp - z * sp, z2 = y1 * sp + z * cp; return [W / 2 + x1 * sc, H / 2 + 40 - z2 * sc, y2]; };
            const zOf = (p) => S.tcolor === 'one' ? oneT(p) * 0.9 : (p.win ? Math.max(0, p.vals[(S.trank || 1) - 1].v) / maxBest : 0) * 0.9;
            const V = P.map((p) => { const [x, y] = base(p.f); return proj(x, y, zOf(p)); });
            const items = faces.map((fc) => ({ fc, d: (V[fc[0]][2] + V[fc[1]][2] + V[fc[2]][2]) / 3 })).sort((a, b) => a.d - b.d);
            const baseCorners = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((f) => { const [x, y] = base(f); return proj(x, y, 0); });
            ctx.strokeStyle = muted; ctx.lineWidth = 1; ctx.setLineDash([4, 4]);
            ctx.beginPath(); ctx.moveTo(baseCorners[0][0], baseCorners[0][1]); ctx.lineTo(baseCorners[1][0], baseCorners[1][1]); ctx.lineTo(baseCorners[2][0], baseCorners[2][1]); ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);
            const light = [0.3, -0.5, 0.8];
            for (const { fc } of items) {
              const [a, b, c] = fc.map((q) => V[q]);
              const wv = fc.map((q) => { const [x, y] = base(P[q].f); return [x, y, zOf(P[q])]; });
              const u = [wv[1][0] - wv[0][0], wv[1][1] - wv[0][1], wv[1][2] - wv[0][2]], v = [wv[2][0] - wv[0][0], wv[2][1] - wv[0][1], wv[2][2] - wv[0][2]];
              let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
              const nl = Math.hypot(...n) || 1; n = n.map((x) => x / nl); if (n[2] < 0) n = n.map((x) => -x);
              const shadeK = 0.62 + 0.5 * Math.max(0, n[0] * light[0] + n[1] * light[1] + n[2] * light[2]);
              kites([a, b, c]).forEach((poly, q) => {
                const cc = d3.hsl(colorOf(P[fc[q]])); cc.l = Math.max(0.05, Math.min(0.95, cc.l * shadeK));
                ctx.beginPath(); ctx.moveTo(poly[0][0], poly[0][1]); for (let r = 1; r < poly.length; r++) ctx.lineTo(poly[r][0], poly[r][1]); ctx.closePath();
                ctx.fillStyle = cc.formatHex(); ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 0.5; ctx.fill(); ctx.stroke();
              });
            }
            ctx.fillStyle = fg; ctx.font = '600 13px ' + sans; ctx.textAlign = 'center';
            st.keys.forEach((k, q) => { const p = baseCorners[q]; ctx.fillText(L.STAT[k].label, p[0], p[1] + (p[1] > H / 2 ? 22 : -10)); });
          }
        };
        pick = (mx, my) => {
          if (S.tview === '3d') return null;
          const det = (B2[1] - C2[1]) * (A2[0] - C2[0]) + (C2[0] - B2[0]) * (A2[1] - C2[1]);
          const l1 = ((B2[1] - C2[1]) * (mx - C2[0]) + (C2[0] - B2[0]) * (my - C2[1])) / det;
          const l2 = ((C2[1] - A2[1]) * (mx - C2[0]) + (A2[0] - C2[0]) * (my - C2[1])) / det;
          if (l1 < -0.01 || l2 < -0.01 || 1 - l1 - l2 < -0.01) return null;
          const i = Math.max(0, Math.min(N, Math.round(l1 * N))), j = Math.max(0, Math.min(N - i, Math.round(l2 * N)));
          return P[idx(i, j)];
        };
      }
      draw();
      canvas.addEventListener('mousemove', (ev) => {
        if (made.drag) return;
        const r = canvas.getBoundingClientRect();
        const p = pick(ev.clientX - r.left, ev.clientY - r.top);
        if (!p || !p.vals.length) { tip.style.display = 'none'; return; }
        const head = G.keys4.map((k, q) => `${Math.round(p.f4[q] * 100)}% ${L.STAT[k].short}`).filter((t) => !t.startsWith('0%')).join(' · ');
        fillTip(tip, head, Object.entries(p.item).map(([k, v]) => `${Math.round(v)} ${L.STAT[k].short}`).join(', '), p);
        tip.style.display = 'block';
        const tx = ev.clientX - el.getBoundingClientRect().left, ty = ev.clientY - el.getBoundingClientRect().top;
        tip.style.left = Math.max(0, Math.min(tx + 16, el.clientWidth - 290)) + 'px'; tip.style.top = Math.max(0, Math.min(ty + 10, el.clientHeight - 250)) + 'px';
      });
      canvas.addEventListener('mouseleave', () => { tip.style.display = 'none'; });
      const yk = pyr ? 'pyaw' : 'yaw', pk = pyr ? 'ppitch' : 'pitch';
      canvas.addEventListener('pointerdown', (ev) => { if (S.tview === '2d') return; made.drag = [ev.clientX, ev.clientY, S[yk], S[pk]]; canvas.setPointerCapture(ev.pointerId); tip.style.display = 'none'; });
      canvas.addEventListener('pointermove', (ev) => {
        if (!made.drag) return;
        S[yk] = made.drag[2] + (ev.clientX - made.drag[0]) * 0.01;
        S[pk] = Math.max(pyr ? -1.45 : 0.15, Math.min(1.45, made.drag[3] + (ev.clientY - made.drag[1]) * 0.008));
        draw();
      });
      canvas.addEventListener('pointerup', () => { made.drag = null; });
    },
  });
})();
