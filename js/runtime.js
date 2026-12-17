// The page's runtime for the static copy: data comes from data.js; nothing is saved anywhere.
// Filters, tabs, hover and dragging in Raid comp work; a reload resets them.
window.dash = (function () {
  const data = window.__DATA, calcs = {}, draws = {}, made = new Map();
  const api = {
    colors: ['#d4a84f', '#7f9bc7', '#4cb87a'],
    data(id) {
      if (calcs[id]) { const c = calcs[id]; const ins = c.inputs.map((i) => api.data(i).data); return { status: 'ok', data: c.fn(...ins) }; }
      if (data[id]) return { status: 'ok', data: data[id], columns: Object.keys(data[id][0] || {}) };
      return { status: 'ok', data: [] };
    },
    calc(id, spec) { calcs[id] = spec; },
    loader() {}, onData(fn) { fn(); }, params() { return {}; }, setParams() {}, refresh() {},
    setLink(id) { try { history.replaceState(null, '', '#' + id); } catch (e) {} },
    draw(name, fn) {
      if (fn) { draws[name] = fn; return; }
      document.querySelectorAll(`[data-draw="${name}"]`).forEach((el) => { if (!el.closest('[hidden]')) run(name, el); });
    },
  };
  const widths = new WeakMap();
  const ro = new ResizeObserver((es) => { for (const e of es) { const el = e.target; const w = Math.round(e.contentRect.width); const old = widths.get(el); widths.set(el, w); if (old != null && old !== w && !el.closest('[hidden]')) run(el.getAttribute('data-draw'), el); } });
  function run(name, el) {
    const fn = draws[name]; if (!fn) return;
    if (!el.__ro) { el.__ro = 1; ro.observe(el); }
    try {
      if (typeof fn === 'function') fn(el);
      else { let m = made.get(el); if (!m) { el.replaceChildren(); m = fn.mount ? fn.mount(el) : {}; made.set(el, m); } fn.update && fn.update(el, m); }
    } catch (e) { console.error('draw ' + name + ': ' + (e.stack || e)); }
  }
  // the raid split can be dragged around in the browser; raider edits are not possible here
  window.claude = { use: async () => ({ doc: (p) => ({
    set: async (row) => {
      if (p.indexOf('/comp/') >= 0) { data.comp = [{ ...row, id: p.split('/').pop() }]; api.__runAll(); return; }
      throw new Error('read-only');
    },
    delete: async () => { throw new Error('read-only'); },
  }) }) };
  api.__runAll = () => document.querySelectorAll('[data-draw]').forEach((el) => { if (!el.closest('[hidden]')) run(el.getAttribute('data-draw'), el); });
  new MutationObserver((ms) => { if (ms.some((m) => m.attributeName === 'hidden' && !m.target.hidden)) setTimeout(api.__runAll, 0); }).observe(document.documentElement, { attributes: true, subtree: true, attributeFilter: ['hidden'] });
  return api;
})();
