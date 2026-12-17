// Stats: one Spec and one Item budget for the four views. The views keep their own controls (hidden);
// the shared ones set them and fire the same events, so each view redraws as before.
(function () {
  const L = window.LCM, S = L.S;
  const $ = (id) => document.getElementById(id);
  const gs = $('g-spec'), gb = $('g-budget'), go = $('g-budget-out');
  if (!gs || !gb) return;
  const setSel = (id, v, ev) => { const e = $(id); if (e && e.value !== v) { e.value = v; e.dispatchEvent(new Event(ev)); } };
  function applySpec(v) {
    setSel('m-spec', v, 'change');
    setSel('t-spec', v, 'change');
    if (S.wspec !== v) { S.wspec = v; S.wspec2 = null; dash.draw('wtable'); dash.draw('wspec'); }
  }
  function applyBudget(v) {
    if (go) go.textContent = v;
    setSel('d-budget', v, 'input');
    setSel('t-budget', v, 'input');
  }
  gs.addEventListener('change', () => applySpec(gs.value));
  gb.addEventListener('input', () => applyBudget(gb.value));
  // start from the mix view's spec, and keep the shared picker in step when a spec is clicked in the matrix
  const m0 = $('m-spec'); if (m0) gs.value = m0.value;
  applySpec(gs.value); applyBudget(gb.value);
  const wt = $('wtable');
  if (wt) wt.addEventListener('click', () => requestAnimationFrame(() => { if (S.wspec && gs.value !== S.wspec && [...gs.options].some((o) => o.value === S.wspec)) { gs.value = S.wspec; setSel('m-spec', S.wspec, 'change'); setSel('t-spec', S.wspec, 'change'); } }));
})();
