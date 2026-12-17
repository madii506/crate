// CRATE app: router, live data store and every page. Every number is read live in this browser; when a source does not answer, the page shows "—".
(function () {
  const C = window.CRATE, L = window.LIVE, S = C.stocks;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const view = $('#view'), rail = $('#rail'), mainEl = $('#main');
  const short = (s, a = 4, b = 4) => (s ? s.slice(0, a) + '…' + s.slice(-b) : '—');
  const usd = (n, d) => {
    if (n == null || !isFinite(n)) return '—';
    const a = Math.abs(n);
    if (a >= 1e12) return '$' + (n / 1e12).toFixed(2) + 'T';
    if (a >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return '$' + (n / 1e6).toFixed(2) + 'M';
    if (a >= 1e4) return '$' + (n / 1e3).toFixed(1) + 'K';
    if (a > 0 && a < 0.01) return '$' + n.toPrecision(2);
    return '$' + n.toLocaleString('en-US', { minimumFractionDigits: d ?? 2, maximumFractionDigits: d ?? 2 });
  };
  const pct = (n) => (n == null || !isFinite(n) ? '—' : (n >= 0 ? '+' : '') + n.toFixed(2) + '%');
  const cls = (n) => (n == null ? '' : n >= 0 ? 'up' : 'dn');
  const int = (n) => (n == null || !isFinite(n) ? '—' : Math.round(n).toLocaleString('en-US'));
  const kint = (n) => (n == null || !isFinite(n) ? '—' : Math.abs(n) >= 1e4 ? (n / 1e3).toFixed(1) + 'K' : int(n));
  const ago = (t) => { if (!t) return '—'; const s = Date.now() / 1000 - t; if (s < 60) return Math.round(s) + 's'; if (s < 3600) return Math.round(s / 60) + 'm'; if (s < 86400) return Math.round(s / 3600) + 'h'; return Math.round(s / 86400) + 'd'; };
  // every stock shows its real token logo: served through this site, then the remote file, then a letter tile underneath
  window.crateImgErr = (img) => { const r = img.dataset.r; if (r && img.getAttribute('src') !== r) { img.dataset.r = ''; img.src = r; } else img.remove(); };
  const iconOf = (sym) => { const p = C.icons && C.icons[sym]; const st = (typeof D !== 'undefined' && D.stats && D.stats[sym]) || null; if (!p && !(st && st.icon)) return null; return { local: p ? C.iconLocal(p) : st.icon, remote: (st && st.icon) || (p ? C.iconRemote(p) : '') }; };
  const tile = (sym, c = '') => { const t = sym.replace(/x$/, '').slice(0, 4); const ic = iconOf(sym); return `<span class="tile ${c}${t.length > 3 ? ' t4' : ''}">${t}${ic ? `<img src="${ic.local}" data-r="${ic.remote}" alt="" onerror="crateImgErr(this)">` : ''}</span>`; };
  const toast = (t) => { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2400); };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const CAT = { Chips: ['NVDAx', 'AMDx', 'AVGOx', 'TSMx'], Cloud: ['MSFTx', 'AMZNx', 'GOOGLx', 'ORCLx'], Apps: ['METAx', 'AAPLx', 'PLTRx', 'TSLAx'] };
  const catOf = (sym) => Object.keys(CAT).find((k) => CAT[k].includes(sym));
  const copy = async (txt, what = 'Copied') => { try { await navigator.clipboard.writeText(txt); toast(what); } catch (e) { toast(txt); } };
  window.CRATE_COPY = copy;
  let viewSeq = 0;
  // count-up: a number rolls to its new value; "—" when there is none
  function count(el, v, fmt) {
    if (!el) return;
    if (v == null || !isFinite(v)) { el.textContent = '—'; el.dataset.v = ''; return; }
    const from = Number(el.dataset.v || 0); el.dataset.v = v;
    if (from === v || matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = fmt(v); return; }
    const t0 = performance.now(), dur = from ? 700 : 1200;
    const f = (t) => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(from + (v - from) * e); if (k < 1 && el.isConnected && el.dataset.v == v) requestAnimationFrame(f); };
    requestAnimationFrame(f);
    setTimeout(() => { if (el.dataset.v == v) el.textContent = fmt(v); }, dur + 80);
  }
  // cards pop in one after another the first time a list fills
  const staggered = new WeakSet();
  function stagger(el) { if (!el || staggered.has(el) || !el.children.length) return; staggered.add(el); el.classList.add('stag'); setTimeout(() => el.classList.remove('stag'), 1600); }
  // sections fade up as they scroll into view
  const rvIO = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('vis'); rvIO.unobserve(e.target); } }), { rootMargin: '0px 0px -6% 0px' });

  // ================= live store =================
  const D = { prices: {}, stats: {}, badges: null, ext: null, mint: null, pools: null, ledger: null, crate: null, t: {}, moved: {} };
  window.CRATE_DATA = D;
  const listeners = new Set();
  const emit = () => listeners.forEach((f) => { try { f(); } catch (e) { console.warn(e); } });
  async function load(key, fn) { try { D[key] = await fn(); D.t[key] = Date.now(); emit(); } catch (e) { D.t[key + 'Err'] = e.message; } }
  // prices: remember which way each one moved, so the number can flash when it changes
  const loadPrices = () => load('prices', async () => { const next = await L.prices(); const now = Date.now(); for (const k in next) { const a = D.prices[k], b = next[k]; if (a && b && a.usd !== b.usd) D.moved[k] = { dir: b.usd > a.usd ? 'fu' : 'fd', at: now }; } return next; });
  const flash = (sym) => { const m = D.moved[sym]; return m && Date.now() - m.at < 1500 ? m.dir : ''; };
  const loadStats = () => load('stats', L.stats);
  const loadBadges = () => load('badges', L.badges);
  const loadExt = () => load('ext', L.mintExt);
  const loadLaunch = async () => { if (!C.ca) return; await load('mint', L.mintInfo); await load('pools', L.pools); await load('crate', L.cratePrice); };
  const loadLedger = () => load('ledger', () => L.ledger(80));
  loadPrices(); loadStats(); loadBadges(); loadExt(); loadLaunch(); loadLedger();
  setInterval(() => { if (!document.hidden) loadPrices(); }, 30000);
  setInterval(() => { if (!document.hidden) { loadStats(); loadExt(); } }, 120000);
  setInterval(() => { if (!document.hidden) { loadLaunch(); loadLedger(); } }, 90000);
  const worth = () => S.reduce((a, s) => a + ((D.prices[s.sym] && D.prices[s.sym].coMcap) || 0), 0);
  const pool = (sym) => (D.pools && D.pools[sym]) || null;

  // ================= charts: real candles of each stock's top Solana pool (GeckoTerminal), drawn as SVG =================
  D.hist = {}; const histFail = {}, pendingH = new Set(), drawn = new Set();
  let emitT = 0; const emitSoon = () => { clearTimeout(emitT); emitT = setTimeout(emit, 180); };
  function needHist(sym, tf = '7d', prio = false) {
    const k = sym + ':' + tf; if (D.hist[k] || pendingH.has(k) || (histFail[k] && Date.now() - histFail[k] < 60000)) return;
    pendingH.add(k);
    L.history(sym, tf, prio).then((p) => { D.hist[k] = p; emitSoon(); }).catch(() => { histFail[k] = Date.now(); }).finally(() => pendingH.delete(k));
  }
  const H = (sym, tf = '7d') => D.hist[sym + ':' + tf] || null;
  const chg = (p) => (p && p.length > 1 ? (p[p.length - 1][1] / p[0][1] - 1) * 100 : null);
  function spark(pts, id, w = 120, h = 34) {
    if (!pts || pts.length < 2) return `<span class="spk none"></span>`;
    const ys = pts.map((p) => p[1]); const mn = Math.min(...ys), mx = Math.max(...ys), r = mx - mn || 1;
    const d = pts.map((p, i) => (i ? 'L' : 'M') + ((i / (pts.length - 1)) * w).toFixed(1) + ' ' + (h - 2 - ((p[1] - mn) / r) * (h - 4)).toFixed(1)).join('');
    const first = id && !drawn.has(id); if (id) drawn.add(id);
    return `<svg class="spk ${ys[ys.length - 1] >= ys[0] ? 'u' : 'd'}${first ? ' anim' : ''}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><path class="ar" d="${d}L${w} ${h}L0 ${h}Z"/><path class="ln" d="${d}" pathLength="1"/></svg>`;
  }
  // a full chart with a crosshair: pts = [[unixSeconds, value], ...]
  function bigChart(el, pts, o = {}) {
    if (!el) return;
    if (!pts || pts.length < 2) { el.innerHTML = `<div class="bc-empty">${pts ? 'No trades in this window' : 'Reading candles…'}</div>`; return; }
    const W = 1000, Hh = 300, ys = pts.map((p) => p[1]), mn = Math.min(...ys), mx = Math.max(...ys), pad = (mx - mn) * 0.12 || mx * 0.01, lo = mn - pad, hi = mx + pad;
    const X = (i) => (i / (pts.length - 1)) * W, Y = (v) => Hh - ((v - lo) / (hi - lo)) * Hh;
    const d = pts.map((p, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('');
    const up = ys[ys.length - 1] >= ys[0], fmt = o.fmt || usd;
    const id = o.id || ''; const first = id && !drawn.has(id); if (id) drawn.add(id);
    const iMax = ys.indexOf(mx), iMin = ys.indexOf(mn);
    el.innerHTML = `<div class="bc ${up ? 'u' : 'd'}${first ? ' anim' : ''}"><svg viewBox="0 0 ${W} ${Hh}" preserveAspectRatio="none" aria-hidden="true">${[0.25, 0.5, 0.75].map((g) => `<line class="gl" x1="0" x2="${W}" y1="${Hh * g}" y2="${Hh * g}"/>`).join('')}${o.base != null ? `<line class="bl" x1="0" x2="${W}" y1="${Y(o.base).toFixed(1)}" y2="${Y(o.base).toFixed(1)}"/>` : ''}<path class="ar" d="${d}L${W} ${Hh}L0 ${Hh}Z"/><path class="ln" d="${d}" pathLength="1"/></svg>
      <span class="hl" style="left:${(iMax / (pts.length - 1)) * 100}%;top:${(Y(mx) / Hh) * 100}%">${fmt(mx)}</span><span class="hl lo" style="left:${(iMin / (pts.length - 1)) * 100}%;top:${(Y(mn) / Hh) * 100}%">${fmt(mn)}</span>
      <i class="cx"></i><i class="cd"></i><div class="tip"></div></div>`;
    const box = el.firstElementChild, cx = $('.cx', box), cd = $('.cd', box), tip = $('.tip', box);
    const at = (e) => { const r = box.getBoundingClientRect(); const f = Math.max(0, Math.min(1, ((e.touches ? e.touches[0].clientX : e.clientX) - r.left) / r.width)); const i = Math.round(f * (pts.length - 1)); const p = pts[i]; const x = (i / (pts.length - 1)) * 100, y = (Y(p[1]) / Hh) * 100; box.classList.add('hv'); cx.style.left = cd.style.left = x + '%'; cd.style.top = y + '%'; tip.style.left = Math.min(82, Math.max(18, x)) + '%'; const ch = (p[1] / pts[0][1] - 1) * 100; tip.innerHTML = `<b>${fmt(p[1])}</b><span class="${cls(ch)}">${pct(ch)}</span><small>${new Date(p[0] * 1000).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small>`; };
    box.addEventListener('pointermove', at); box.addEventListener('pointerleave', () => box.classList.remove('hv'));
  }
  // the twelve, equal weight: each stock's own price set to 100 at the start, then averaged hour by hour
  function indexSeries(tf = '7d') {
    const series = S.map((s) => H(s.sym, tf)); if (series.some((p) => !p || p.length < 2)) return null;
    const t0 = Math.max(...series.map((p) => p[0][0]));
    const grid = [...new Set(series.flatMap((p) => p.map((x) => x[0])))].filter((t) => t >= t0).sort((a, b) => a - b);
    const cols = series.map((p) => { let j = 0, last = null; const vals = grid.map((t) => { while (j < p.length && p[j][0] <= t) { last = p[j][1]; j++; } return last; }); const b = vals[0]; return vals.map((v) => (v / b) * 100); });
    return grid.map((t, i) => [t, cols.reduce((a, c) => a + c[i], 0) / cols.length]);
  }
  const poolsOpen = () => (D.pools ? Object.keys(D.pools).length : 0);
  const lockedCount = () => (D.pools ? Object.values(D.pools).filter((p) => p.locked != null && p.locked > 0.99).length : 0);

  // ================= wallet =================
  let sess = null;
  async function connect() {
    const s = await window.WALLET.picker(); if (!s) return null; if (s.error) { toast(s.error); return null; }
    sess = s; $('#topConnectT').textContent = short(s.address); emit(); return s;
  }
  $('#topConnect').addEventListener('click', () => (sess ? go('/payouts/mine') : connect()));

  // ================= router =================
  const routes = [
    [/^\/$/, home], [/^\/explore\/?$/, explore], [/^\/trade\/?$/, trade], [/^\/stock\/([A-Za-z]+)\/?$/, stock],
    [/^\/payouts\/?$/, payouts], [/^\/payouts\/mine\/?$/, mine], [/^\/proof\/?$/, proof], [/^\/updates\/?$/, updates], [/^\/docs\/?$/, docs]
  ];
  let current = null;
  function go(path, push = true) { if (push) history.pushState({}, '', path); render(); }
  window.CRATE_GO = go;
  function render() {
    const url = new URL(location.href); const path = url.pathname.replace(/\/index\.html$/, '/') || '/';
    listeners.clear();
    let m = null, fn = notFound;
    for (const [re, f] of routes) { m = path.match(re); if (m) { fn = f; break; } }
    rail.hidden = true; mainEl.classList.remove('rail');
    view.innerHTML = ''; viewSeq++;
    current = fn(m || [], url) || null;
    view.classList.remove('in'); void view.offsetWidth; view.classList.add('in');
    $$('.rv', view).forEach((el) => rvIO.observe(el));
    const key = (path.split('/')[1] || 'home').replace('stock', 'explore');
    $$('.side a.ic').forEach((a) => a.classList.toggle('on', a.dataset.r === (path === '/payouts/mine' ? 'mine' : key)));
    if (url.hash) { const t = document.getElementById(url.hash.slice(1)); if (t) setTimeout(() => t.scrollIntoView({ behavior: 'instant', block: 'start' }), 30); else scrollTo(0, 0); } else scrollTo(0, 0);
    if (current && current.update) { listeners.add(current.update); current.update(); }
  }
  addEventListener('popstate', () => render());
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]'); if (!a || a.target === '_blank' || e.metaKey || e.ctrlKey) return;
    const href = a.getAttribute('href'); if (!href.startsWith('/') || href.startsWith('/console') || href.startsWith('/assets')) return;
    e.preventDefault();
    const u = new URL(href, location.origin);
    if (u.pathname === location.pathname && u.hash) { history.pushState({}, '', href); const t = document.getElementById(u.hash.slice(1)); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    go(href);
  });

  // ================= search =================
  const qi = $('#q'), sres = $('#sres');
  document.addEventListener('keydown', (e) => { if (e.key === '/' && document.activeElement !== qi && !/input|textarea|select/i.test(document.activeElement.tagName)) { e.preventDefault(); qi.focus(); } if (e.key === 'Escape') { sres.hidden = true; qi.blur(); } });
  qi.addEventListener('input', () => {
    const v = qi.value.trim(); if (!v) { sres.hidden = true; return; }
    const low = v.toLowerCase(); const out = [];
    const isAddr = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(v);
    S.filter((s) => s.sym.toLowerCase().includes(low) || s.co.toLowerCase().includes(low) || s.tk.toLowerCase().includes(low) || s.mint === v).slice(0, 8)
      .forEach((s) => out.push(`<a href="/stock/${s.sym}">${tile(s.sym, 's')}<b>${s.sym}</b> ${s.co}<small>${D.prices[s.sym] ? usd(D.prices[s.sym].usd) : ''}</small></a>`));
    if ('crate'.includes(low) || v === C.ca) out.unshift(`<a href="/trade"><span class="tile s w">C</span><b>$CRATE</b> the coin<small>${C.ca ? 'Terminal' : 'CA at launch'}</small></a>`);
    if (isAddr && !S.some((s) => s.mint === v) && v !== C.ca) { out.push(`<a href="/payouts/mine?w=${v}"><span class="tile s k">W</span>Check this wallet<small>${short(v)}</small></a>`); out.push(`<a href="${C.links.solscan(v)}" target="_blank" rel="noopener"><span class="tile s k">↗</span>Open on Solscan<small>${short(v)}</small></a>`); }
    sres.innerHTML = out.join('') || '<div class="mu">Nothing in the crate matches.</div>'; sres.hidden = false;
  });
  qi.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const a = $('a', sres); if (a) { a.click(); sres.hidden = true; qi.value = ''; } } });
  document.addEventListener('click', (e) => { if (!e.target.closest('#search')) sres.hidden = true; else if (e.target.closest('#sres a')) { sres.hidden = true; qi.value = ''; } });

  // ================= shared pieces =================
  function buyPanel(id) {
    return `<div class="card pad bs" id="${id}">
      <div class="tabs"><button class="on" data-side="buy">Buy</button><button data-side="sell">Sell</button></div>
      <label data-lab>Amount</label>
      <div class="amt"><input type="number" min="0" step="any" value="0.1" data-amt><span data-unit>SOL</span></div>
      <div class="pre" data-pre><button>0.05</button><button>0.1</button><button>0.5</button><button>1</button></div>
      <div class="split"><div class="lbl" style="margin-bottom:6px">Split across pairs</div><div data-split></div></div>
      <button class="btn w lg go" data-go>Connect wallet</button>
      <div class="res" data-res></div>
      <div class="info"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 8h.01M11 12h1v5h1"/></svg><span>Your buy is split across every open pair: one approval, one transaction per pair. <a href="/docs#split-buys">How it works</a></span></div>
      <div class="info"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 8h.01M11 12h1v5h1"/></svg><span>Your SOL is first converted to each stock. A remainder of up to 0.25% of your order may stay in your wallet as that stock.</span></div>
    </div>`;
  }
  function wireBuyPanel(root) {
    let side = 'buy';
    const amt = $('[data-amt]', root), go = $('[data-go]', root), res = $('[data-res]', root);
    const drawSplit = () => {
      const ws = window.SPLIT.weights(D.pools, side);
      $('[data-split]', root).innerHTML = ws.map((w) => `<div class="row"><span>${w.sym}</span><span class="bar"><i style="width:${(w.w * 100).toFixed(1)}%"></i></span><span class="mu">${Math.round(w.w * 100)}%</span></div>`).join('');
      $('[data-unit]', root).textContent = side === 'buy' ? 'SOL' : 'CRATE';
      $('[data-pre]', root).hidden = side !== 'buy';
      go.textContent = !C.ca ? 'Trading opens at launch' : !sess ? 'Connect wallet' : side === 'buy' ? 'Buy $CRATE' : 'Sell $CRATE';
      go.disabled = !C.ca;
    };
    $$('.tabs button', root).forEach((b) => b.addEventListener('click', () => { side = b.dataset.side; $$('.tabs button', root).forEach((x) => x.classList.toggle('on', x === b)); amt.value = side === 'buy' ? '0.1' : '100000'; res.innerHTML = ''; drawSplit(); }));
    $$('[data-pre] button', root).forEach((b) => b.addEventListener('click', () => { amt.value = b.textContent; }));
    go.addEventListener('click', async () => {
      if (!C.ca) return;
      if (!sess) { await connect(); drawSplit(); return; }
      const v = Number(amt.value); if (!(v > 0)) return toast('Enter an amount');
      go.disabled = true; res.innerHTML = '<div><span>Quoting every pair with Jupiter…</span><span>…</span></div>';
      try {
        const dec = (D.mint && D.mint.decimals) || 6;
        const plan = side === 'buy' ? await window.SPLIT.quoteBuy(v, D.pools) : await window.SPLIT.quoteSell(Math.floor(v * 10 ** dec), D.pools);
        if (!plan.length) throw new Error('no pair can take this order yet');
        const total = side === 'buy' ? plan.reduce((a, p) => a + p.outCrate, 0) / 10 ** dec : plan.reduce((a, p) => a + p.outSol, 0);
        res.innerHTML = plan.map((p) => `<div><span>${p.sym}</span><span>${side === 'buy' ? (p.outCrate / 10 ** dec).toLocaleString('en-US', { maximumFractionDigits: 0 }) + ' CRATE' : p.outSol.toFixed(4) + ' SOL'}</span></div>`).join('') + `<div><b>You get about</b><b>${side === 'buy' ? total.toLocaleString('en-US', { maximumFractionDigits: 0 }) + ' $CRATE' : total.toFixed(4) + ' SOL'}</b></div><div><span>Building and simulating…</span><span>…</span></div>`;
        const txs = await window.SPLIT.build(plan, sess.address);
        const sim = await window.SPLIT.simulate(txs);
        const bad = sim.filter((s) => s.err);
        if (bad.length) throw new Error(`${bad.length} of ${sim.length} transactions would fail (${bad.map((b) => b.sym).join(', ')}). Nothing was sent.`);
        res.lastElementChild.innerHTML = `<span>${txs.length} transactions ready. Approve in your wallet.</span><span>✓</span>`;
        const sigs = await window.SPLIT.send(sess, txs, (i, sig) => { res.insertAdjacentHTML('beforeend', `<div><span>${txs[i].sym} sent</span><a href="${C.links.tx(sig)}" target="_blank" rel="noopener">${short(sig)} ↗</a></div>`); });
        let ok = 0; for (const s of sigs) { const c = await window.SPLIT.confirm(s.sig); if (c.ok) ok++; }
        res.insertAdjacentHTML('beforeend', `<div><b>${ok} of ${sigs.length} confirmed</b><span>${ok === sigs.length ? '✓' : 'check Solscan'}</span></div>`);
        toast(ok === sigs.length ? 'Done' : 'Some pairs did not confirm');
      } catch (e) { res.insertAdjacentHTML('beforeend', `<div><span class="dn">${esc(e.message)}</span><span></span></div>`); }
      go.disabled = false;
    });
    drawSplit();
    return drawSplit;
  }
  const lockPill = (sym) => { const p = pool(sym); return !C.ca ? '<span class="pill">At launch</span>' : !p ? '<span class="pill">No pool yet</span>' : p.locked > 0.99 ? '<span class="pill ok">Locked</span>' : `<span class="pill or">${p.locked == null ? '—' : Math.round(p.locked * 100) + '% locked'}</span>`; };

  // ================= HOME =================
  const SLIDES = [
    { h: 'Every AI giant.<br>One crate.', p: 'One coin paired with twelve AI giants: Nvidia, Microsoft, Alphabet, Meta and eight more. Every pair is its own Meteora pool, locked forever.', a: [['/trade#buy', 'Buy $CRATE', 'w'], ['/explore', 'Explore the crate', 'g']] },
    { h: 'One buy.<br>Twelve pools.', p: 'Buy here and your SOL is cut into twelve slices. Each slice buys a real xStock, then swaps it into $CRATE through that stock\'s locked pool.', a: [['/trade', 'Open the terminal', 'w'], ['/docs#split-buys', 'How split buys work', 'g']] },
    { h: 'Paid in<br>AI stocks.', p: 'Every trade pays 1%, collected in the stock. 80% goes to wallets holding 500,000+ $CRATE, sent straight to them. Nothing to claim.', a: [['/payouts', 'See payouts', 'w'], ['/payouts/mine', 'Check my wallet', 'g']] }
  ];
  function home() {
    const my = viewSeq;
    mainEl.classList.add('rail'); rail.hidden = false;
    view.innerHTML = `<div class="page">
      <section class="hero">
        <div class="copy-l">
          <div class="dots" role="tablist" aria-label="Slides">${SLIDES.map((_, i) => `<button class="${i ? '' : 'on'}" data-sl="${i}" aria-label="Slide ${i + 1}"><i></i></button>`).join('')}</div>
          <div class="slides">${SLIDES.map((x, i) => `<div class="sl ${i ? '' : 'on'}"><h1>${x.h}</h1><p>${x.p}</p><div class="cta">${x.a.map(([h, t, c]) => `<a class="btn ${c} lg" href="${h}">${t}</a>`).join('')}</div></div>`).join('')}</div>
          <div class="stats">
            <div><span class="lbl">Pools</span><b data-k="pools">12</b></div>
            <div><span class="lbl">Locked</span><b data-k="locked">—</b></div>
            <div><span class="lbl">Stocks</span><b>12</b></div>
            <div><span class="lbl">Companies worth</span><b data-k="worth">—</b></div>
          </div>
        </div>
        <div class="stage3d" id="hero3d">
          <div class="halftone"></div>
          <div class="cats">${Object.keys(CAT).map((k) => `<a href="/explore?cat=${k}"><span class="stack">${CAT[k].map((sym) => tile(sym, 's2')).join('')}</span><b>${k}</b><small>${CAT[k].length} stocks</small></a>`).join('')}</div>
        </div>
      </section>
      <div class="tickr"><div class="tk" data-k="ticker"></div></div>

      <section class="sec rv">
        <div class="sec-h"><div><h2 class="h2">The twelve pools</h2><p>One pool per AI giant, each one locked. Ranked by company value.</p></div><a href="/explore">View all →</a></div>
        <div class="grid4" data-k="cards"></div>
      </section>

      <section class="sec rv">
        <div class="sec-h"><div><h2 class="h2">Live on Solana today</h2><p><b class="big" data-k="onsol">—</b> of these twelve companies is held on Solana as xStocks right now. Read from Jupiter.</p></div><a href="/explore?view=holders">All holders →</a></div>
        <div class="cols3" data-k="today"></div>
      </section>

      <section class="sec rv">
        <div class="sec-h"><div><h2 class="h2">The twelve, together</h2><p>All twelve stocks at equal weight over the last 7 days, each from its own price on Solana. This is not the price of $CRATE.</p></div><a href="/explore">The crate →</a></div>
        <div class="idx card">
          <div class="ix-l"><div class="lbl">7 days, equal weight</div><b class="ixv" data-k="ixv">—</b><small class="mu" data-k="ixs">Reading candles from GeckoTerminal…</small><div class="ixc" data-k="ixc"></div></div>
          <div class="ix-r" data-k="ixr"></div>
        </div>
      </section>

      <section class="sec rv">
        <div class="sec-h"><div><h2 class="h2">How the crate works</h2><p>Four steps, all on chain. Every one is checked live in <a href="/proof">Proof</a>.</p></div><a href="/docs">Read the docs →</a></div>
        <div class="steps4">
          <a href="/docs#what" class="st tilt"><span class="n">01</span><div class="ico i1"><i class="coin"></i><i class="sh"></i></div><b>One coin</b><p>$CRATE: 1,000,000,000 supply, fixed. Mint and freeze authority removed at launch.</p></a>
          <a href="/docs#pairing" class="st tilt"><span class="n">02</span><div class="ico i2">${Array.from({ length: 12 }, (_, i) => `<i style="--a:${i * 30}deg"></i>`).join('')}<em></em></div><b>Twelve locked pools</b><p>One Meteora DAMM v2 pool per stock, locked forever in the transaction that opens it.</p></a>
          <a href="/docs#fees" class="st tilt"><span class="n">03</span><div class="ico i3"><i></i><i></i><i></i><i></i></div><b>Fees in the stock</b><p>Every trade pays 1%, collected only in the stock. Meteora keeps 20%, holders get 80%.</p></a>
          <a href="/docs#payouts" class="st tilt"><span class="n">04</span><div class="ico i4"><i></i><i></i><i></i><i></i><i></i></div><b>Paid to holders</b><p>500,000+ $CRATE and the stocks are sent to your wallet by bag size. Nothing to claim.</p></a>
        </div>
      </section>

      <section class="sec rv">
        <div class="sec-h"><div><h2 class="h2">Launch tracker</h2><p>Every step checks itself on chain. Nothing here is ticked by hand.</p></div><a href="/proof">The proof →</a></div>
        <div class="track card" data-k="track"></div>
      </section>

      <section class="sec rv">
        <div class="sec-h"><div><h2 class="h2">Latest payouts</h2><p>Every round sent to holders, newest first. Each line links to its transaction.</p></div><a href="/payouts">All payouts →</a></div>
        <div class="card scrollx"><table class="tbl"><thead><tr><th>Round</th><th>Paid in</th><th class="r">Wallets</th><th class="r">Amount</th><th class="r">Age</th><th class="r">Transaction</th></tr></thead><tbody data-k="payouts"></tbody></table></div>
      </section>

      <section class="sec rv">
        <div class="capex card">
          <div class="cx-l"><div class="lbl">Why the crate</div><h2>Big Tech plans to spend <span class="or">$725 billion</span> on AI this year.</h2><p>Alphabet, Amazon, Meta and Microsoft, 2026 capex plans, up 77% from $410 billion in 2025. Financial Times, via <a href="https://www.tomshardware.com/tech-industry/big-tech/big-techs-ai-spending-plans-reach-725-billion" target="_blank" rel="noopener">Tom's Hardware</a>, 30 Apr 2026. Nobody knows who wins the race. The crate holds all of them.</p></div>
          <div class="cx-r">${[['Microsoft', 190, '$190B'], ['Alphabet', 190, 'up to $190B'], ['Meta', 145, 'up to $145B'], ['All four', 725, '$725B']].map(([n, v, t]) => `<div class="cxb"><span>${n}</span><span class="bar"><i style="--w:${(v / 725) * 100}%"></i></span><b>${t}</b></div>`).join('')}<p class="note" style="margin-top:12px">Amazon's own figure is inside the $725B total.</p></div>
        </div>
      </section>

      <section class="sec rv">
        <div class="sec-h"><div><h2 class="h2">Inside the crate</h2><p>Chips, clouds and the apps on top. Each stock's Meteora badge is read on chain.</p></div><a href="/docs#accepted">What the badge means →</a></div>
        <div class="cols3" data-k="cols"></div>
        <div class="facts3">
          <div><b>Backed 1:1</b><span>Each one is an xStock by Backed: one token per real share, according to its issuer.</span></div>
          <div><b>On Solana since 2025</b><span>Launched 30 June 2025. $3B+ traded on chain and 57,000+ holders by 19 Jan 2026 (<a href="https://solana.com/news/case-study-xstocks" target="_blank" rel="noopener">Solana Foundation</a>).</span></div>
          <div><b>No pre-IPO tokens</b><span>OpenAI and Anthropic stay out: both warned in May 2026 that tokenized pre-IPO shares may be void (<a href="https://www.theblock.co/news/markets/2026-05-13-anthropic-openai-tokenized-prestocks-plunge-401088" target="_blank" rel="noopener">The Block</a>).</span></div>
        </div>
      </section>

      <section class="endband rv">
        <img src="/assets/img/pair-visor-dark.webp" alt="" loading="lazy">
        <div class="logos" aria-hidden="true"><div class="lg-track">${[...S, ...S].map((s) => tile(s.sym)).join('')}</div></div>
        <div class="eb-in"><div class="word cut">CRATE</div><p>Don't pick the AI winner. Hold the crate.</p><div class="cta"><a class="btn o lg" href="/trade#buy">Buy $CRATE</a><a class="btn g lg" href="/docs">Read the docs</a>${C.x ? `<a class="btn g lg" href="${C.x}" target="_blank" rel="noopener">Follow on X</a>` : ''}</div></div>
      </section>
    </div>`;
    rail.innerHTML = `
      <div class="rail-tabs"><div class="tabs" data-rt><button class="on" data-t="top">Top</button><button data-t="movers">Movers</button></div><a class="btn g sq" href="/explore" aria-label="All stocks">›</a></div>
      <div class="rlist"><div class="hd"><span>Stock</span><span data-r="hd">Company value</span></div><div data-r="list"></div></div>
      <div class="rlist"><div class="hd"><span>Today's race</span><span>24h</span></div><div data-r="race"></div></div>
      <div class="rlist"><div class="hd"><span>Issuer status</span><span data-r="pz">—</span></div><div class="pzg" data-r="pzg"></div><p class="note" style="margin-top:6px">Read from each stock's mint on Solana. A paused stock stops trading and payouts until its issuer lifts the pause.</p></div>
      <p class="note">Prices and 24h moves are on-chain xStock prices from Jupiter. Company values come with them.</p>`;
    let rt = 'top';
    $$('[data-rt] button', rail).forEach((b) => b.addEventListener('click', () => { rt = b.dataset.t; $$('[data-rt] button', rail).forEach((x) => x.classList.toggle('on', x === b)); upd(); }));
    $$('[data-copy]', rail).forEach((b) => b.addEventListener('click', () => copy(b.dataset.copy, 'Contract address copied')));
    const mountHero = () => window.CRATE3D && document.getElementById('hero3d') && window.CRATE3D.mount($('#hero3d'), { auto: true });
    if (window.CRATE3D) mountHero(); else addEventListener('crate3d-ready', mountHero, { once: true });
    // the carousel: real slides, real buttons, pauses on hover and when the tab is hidden
    let si = 0, hold = false;
    const show = (i) => { si = (i + SLIDES.length) % SLIDES.length; $$('.hero .sl').forEach((el, k) => el.classList.toggle('on', k === si)); $$('.hero .dots button').forEach((el, k) => { el.classList.toggle('on', k === si); el.classList.remove('run'); void el.offsetWidth; if (k === si) el.classList.add('run'); }); };
    $$('.hero .dots button').forEach((b) => b.addEventListener('click', () => { show(+b.dataset.sl); }));
    const hero = $('.hero'); hero.addEventListener('mouseenter', () => { hold = true; hero.classList.add('hold'); }); hero.addEventListener('mouseleave', () => { hold = false; hero.classList.remove('hold'); });
    show(0);
    const tick = setInterval(() => { if (viewSeq !== my) return clearInterval(tick); if (!hold && !document.hidden) show(si + 1); }, 7000);

    function upd() {
      const w = worth(); count($('[data-k="worth"]'), w || null, usd);
      $('[data-k="pools"]').textContent = C.ca ? poolsOpen() + ' / 12' : '12';
      $('[data-k="locked"]').textContent = C.ca ? lockedCount() + ' / 12' : 'At launch';
      const tk = S.map((s) => { const p = D.prices[s.sym]; return `<a href="/stock/${s.sym}">${tile(s.sym, 's')}${s.sym} <b class="${flash(s.sym)}">${p ? usd(p.usd) : '—'}</b> <span class="${cls(p && p.ch)}">${p ? pct(p.ch) : '—'}</span></a>`; }).join('');
      $('[data-k="ticker"]').innerHTML = tk + tk;
      const by = [...S].sort((a, b) => ((D.prices[b.sym] || {}).coMcap || 0) - ((D.prices[a.sym] || {}).coMcap || 0));
      const cards = $('[data-k="cards"]');
      cards.innerHTML = by.slice(0, 8).map((s, i) => {
        const p = D.prices[s.sym] || {}; const pl = pool(s.sym);
        return `<a class="pc tilt" style="--i:${i}" href="/stock/${s.sym}"><div class="t">${tile(s.sym)}<div><b>${s.sym}</b><small>${s.co} · ${catOf(s.sym)}</small></div><div class="px"><b class="${flash(s.sym)}">${usd(p.usd)}</b><small class="${cls(p.ch)}">${pct(p.ch)}</small></div></div>
          <div class="kv"><div><span>Company</span><b>${usd(p.coMcap)}</b></div><div><span>Pool</span><b>${pl ? usd(pl.tvl) : '—'}</b></div><div><span>Fees</span><b>${pl ? usd(pl.feesAll) : '—'}</b></div><div><span>Holders</span><b>${D.stats[s.sym] ? int(D.stats[s.sym].holders) : '—'}</b></div></div>
          <div class="sp7">${spark(H(s.sym), 'c7' + s.sym)}<span class="${cls(chg(H(s.sym)))}">7d ${pct(chg(H(s.sym)))}</span></div>
          <div class="foot"><span>CRATE / ${s.sym}</span>${lockPill(s.sym)}</div></a>`;
      }).join('');
      stagger(cards);
      const rows = (D.ledger || []).slice(0, 6);
      $('[data-k="payouts"]').innerHTML = rows.length ? rows.map((r) => `<tr><td>Round ${r.round}</td><td><div class="who">${tile(r.asset, 's')}${r.asset}</div></td><td class="r">${r.wallets ?? '—'}</td><td class="r">${r.paid != null ? r.paid.toFixed(6) + ' ' + r.asset : '—'}</td><td class="r">${ago(r.time)}</td><td class="r"><a class="mono" href="${C.links.tx(r.sig)}" target="_blank" rel="noopener">${short(r.sig, 6, 6)} ↗</a></td></tr>`).join('')
        : `<tr><td colspan="6"><div class="empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="8" width="18" height="13" rx="1.5"/><path d="M3 12h18M12 8v13"/></svg><b>No round paid yet</b>Rounds start once the pools have earned fees. Each one appears here with its transaction.</div></td></tr>`;
      const cols = $('[data-k="cols"]');
      cols.innerHTML = Object.keys(CAT).map((k) => `<div class="colc"><h4><span>${k} · ${CAT[k].length}</span><span>24h</span></h4>${CAT[k].map((sym) => { const s = L.bySym[sym], p = D.prices[sym] || {}; return `<a href="/stock/${sym}">${tile(sym)}<div><b>${sym}</b><small>${s.co} · ${s.role}</small></div><em class="${cls(p.ch)}">${pct(p.ch)}</em></a>`; }).join('')}</div>`).join('');
      // the twelve, together: equal-weight index from real candles (cards first, in the order they are shown)
      [...S].sort((a, b) => ((D.prices[b.sym] || {}).coMcap || 0) - ((D.prices[a.sym] || {}).coMcap || 0)).forEach((x) => needHist(x.sym, '7d'));
      const got = S.filter((x) => H(x.sym, '7d')).length;
      if (got < 12) $('[data-k="ixs"]').textContent = `Reading candles from GeckoTerminal · ${got} of 12`;
      const ix = indexSeries('7d');
      if (ix) {
        const v = ix[ix.length - 1][1] - 100; const ixv = $('[data-k="ixv"]'); count(ixv, v, (n) => (n >= 0 ? '+' : '') + n.toFixed(2) + '%'); ixv.className = 'ixv ' + cls(v);
        $('[data-k="ixs"]').textContent = `If $1,200 had been split $100 per stock a week ago, it would be worth ${usd(1200 * (1 + v / 100))} now.`;
        const ixc = $('[data-k="ixc"]'), key = ix.length + ':' + ix[ix.length - 1][0]; if (ixc.__k !== key) { ixc.__k = key; bigChart(ixc, ix, { id: 'ix7', base: 100, fmt: (n) => n.toFixed(2) }); }
        const rank = S.map((x) => [x, chg(H(x.sym))]).sort((a, b) => b[1] - a[1]); const mx7 = Math.max(0.5, ...rank.map((r) => Math.abs(r[1])));
        $('[data-k="ixr"]').innerHTML = rank.map(([x, c]) => `<a href="/stock/${x.sym}">${tile(x.sym, 's')}<b>${x.sym}</b><span class="lane"><i class="${c >= 0 ? 'u' : 'd'}" style="--w:${(Math.abs(c) / mx7) * 100}%"></i></span><em class="${cls(c)}">${pct(c)}</em></a>`).join('');
      }
      // live on solana today
      const st = D.stats; const has = Object.keys(st).length > 0;
      count($('[data-k="onsol"]'), has ? S.reduce((a, s) => a + ((st[s.sym] && st[s.sym].tokenMcap) || 0), 0) : null, usd);
      const col = (title, unit, key, fmt, sub) => { const list = [...S].filter((s) => st[s.sym] && st[s.sym][key] != null).sort((a, b) => Math.abs(st[b.sym][key]) - Math.abs(st[a.sym][key])).slice(0, 4); const mx = Math.max(1e-9, ...list.map((s) => Math.abs(st[s.sym][key]))); return `<div class="colc live"><h4><span>${title}</span><span>${unit}</span></h4>${list.length ? list.map((s) => { const v = st[s.sym][key]; return `<a href="/stock/${s.sym}">${tile(s.sym)}<div style="flex:1;min-width:0"><b>${s.sym}</b><small>${sub(s)}</small><span class="mbar"><i style="--w:${(Math.abs(v) / mx) * 100}%" class="${v < 0 ? 'd' : ''}"></i></span></div><em class="${key === 'ch1h' ? cls(v) : ''}">${fmt(v)}</em></a>`; }).join('') : '<p class="mu" style="padding:8px 6px">—</p>'}</div>`; };
      $('[data-k="today"]').innerHTML = col('Most traded', '24h', 'vol', (v) => usd(v), (s) => int(st[s.sym].traders) + ' traders') + col('Most holders', 'wallets', 'holders', (v) => int(v), (s) => { const c = st[s.sym].holderChange; return c == null ? 'holders' : (c >= 0 ? '+' : '') + int(c) + ' today'; }) + col('Biggest moves', '1h', 'ch1h', (v) => pct(v), (s) => s.co);
      // launch tracker: each step reads its own state
      const ext = D.ext, nb = D.badges ? Object.values(D.badges).filter(Boolean).length : null, np = ext && Object.keys(ext).length ? S.filter((s) => ext[s.sym] && ext[s.sym].paused === false).length : null;
      const mi = D.mint, pools = D.pools ? Object.values(D.pools) : [];
      const steps = [
        ['Stocks accepted by Meteora', nb == null ? '…' : nb + ' / 12', nb === 12],
        ['Issuers trading, not paused', np == null ? '…' : np + ' / 12', np === 12],
        ['$CRATE created, supply fixed', !C.ca ? 'At launch' : !mi ? '…' : !mi.mintAuthority && !mi.freezeAuthority ? 'Fixed' : 'Authority set', !!(C.ca && mi && !mi.mintAuthority && !mi.freezeAuthority)],
        ['Twelve pools opened', C.ca ? poolsOpen() + ' / 12' : 'At launch', C.ca && poolsOpen() === 12],
        ['Locked forever', C.ca ? lockedCount() + ' / 12' : 'At launch', C.ca && lockedCount() === 12],
        ['Fees collected in the stock', C.ca ? pools.filter((p) => p.collect === 1).length + ' / 12' : 'At launch', C.ca && pools.filter((p) => p.collect === 1).length === 12],
        ['First payout round', C.ca && C.operator ? ((D.ledger || []).length ? 'Round ' + Math.min(...D.ledger.map((r) => r.round)) + ' ✓' : 'Waiting for fees') : 'After launch', !!(C.operator && (D.ledger || []).length)]
      ];
      const done = steps.filter((x) => x[2]).length, cur = steps.findIndex((x) => !x[2]);
      $('[data-k="track"]').innerHTML = `<div class="line"><i style="--w:${(Math.max(0, (cur < 0 ? steps.length : cur) - 0.5) / (steps.length - 1)) * 100}%"></i></div>` + steps.map(([t, v, ok], i) => `<div class="node ${ok ? 'ok' : i === cur ? 'cur' : ''}"><span class="dot">${ok ? '✓' : i + 1}</span><b>${t}</b><small>${v}</small></div>`).join('') + `<p class="note tsum">${done} of ${steps.length} steps done.</p>`;
      // rail
      const list = rt === 'top' ? by : [...S].sort((a, b) => ((D.prices[b.sym] || {}).ch ?? -99) - ((D.prices[a.sym] || {}).ch ?? -99));
      $('[data-r="hd"]', rail).textContent = rt === 'top' ? 'Company value' : '24h';
      $('[data-r="list"]', rail).innerHTML = list.map((s, i) => { const p = D.prices[s.sym] || {}; return `<a href="/stock/${s.sym}"><span class="i">${i + 1}</span>${tile(s.sym, 's')}<div><b>${s.co}</b><small>${s.sym}</small></div><div class="v">${rt === 'top' ? usd(p.coMcap) : `<small class="${cls(p.ch)}">${pct(p.ch)}</small>`}</div></a>`; }).join('');
      const race = [...S].filter((s) => D.prices[s.sym] && D.prices[s.sym].ch != null).sort((a, b) => D.prices[b.sym].ch - D.prices[a.sym].ch).slice(0, 6);
      const mx = Math.max(0.5, ...race.map((s) => Math.abs(D.prices[s.sym].ch)));
      $('[data-r="pz"]', rail).textContent = np == null ? '—' : np + ' / 12 trading';
      $('[data-r="pzg"]', rail).innerHTML = S.map((s) => { const e = ext && ext[s.sym]; const k = !e ? 'u' : e.paused ? 'p' : 'a'; return `<a href="/stock/${s.sym}" title="${s.sym}: ${k === 'a' ? 'trading' : k === 'p' ? 'paused by its issuer' : 'reading…'}" class="${k}">${tile(s.sym, 's')}<i></i></a>`; }).join('');
      $('[data-r="race"]', rail).innerHTML = race.length ? race.map((s) => { const c = D.prices[s.sym].ch; return `<a href="/stock/${s.sym}" class="race"><b>${s.sym}</b><span class="lane"><i class="${c >= 0 ? 'u' : 'd'}" style="--w:${(Math.abs(c) / mx) * 100}%"></i></span><div class="v"><small class="${cls(c)}">${pct(c)}</small></div></a>`; }).join('') : '<p class="mu" style="padding:6px 4px">—</p>';
    }
    return { update: upd };
  }

  // ================= EXPLORE =================
  function explore(m, url) {
    let cat = url.searchParams.get('cat') || 'All', vw = url.searchParams.get('view') || 'market', sortK = 'co', dir = -1, filt = '';
    const VIEWS = {
      market: { label: 'Market', cols: [['usd', 'Price', (s, p) => `<span class="${flash(s.sym)}">${usd(p.usd)}</span>`], ['ch1h', '1h', (s, p, st) => `<span class="${cls(st.ch1h)}">${pct(st.ch1h)}</span>`], ['ch', '24h', (s, p) => `<span class="${cls(p.ch)}">${pct(p.ch)}</span>`], ['d7', '7d', (s) => `<span class="spkc">${spark(H(s.sym), 'e7' + s.sym, 80, 24)}</span><span class="${cls(chg(H(s.sym)))}">${pct(chg(H(s.sym)))}</span>`], ['co', 'Company value', (s, p) => usd(p.coMcap)], ['onsol', 'On Solana', (s, p, st) => usd(st.tokenMcap)], ['liq', 'Liquidity', (s, p, st) => usd(st.liq)], ['organic', 'Organic score', (s, p, st) => st.organic == null ? '—' : `<span class="osc"><i style="--w:${Math.max(2, Math.min(100, st.organic))}%"></i></span>${Math.round(st.organic)}`]] },
      holders: { label: 'Holders', cols: [['holders', 'Holders', (s, p, st) => int(st.holders)], ['hchg', 'Holders 24h', (s, p, st) => st.holderChange == null ? '—' : `<span class="${cls(st.holderChange)}">${st.holderChange >= 0 ? '+' : ''}${int(st.holderChange)}</span>`], ['traders', 'Traders 24h', (s, p, st) => int(st.traders)], ['vol', 'Volume 24h', (s, p, st) => usd(st.vol)], ['flow', 'Buys / sells', (s, p, st) => st.buyVol == null ? '—' : `<span class="flow"><i style="--b:${(st.buyVol / Math.max(1e-9, st.buyVol + st.sellVol)) * 100}%"></i></span>`], ['net', 'Net buyers', (s, p, st) => st.netBuyers == null ? '—' : `<span class="${cls(st.netBuyers)}">${st.netBuyers >= 0 ? '+' : ''}${int(st.netBuyers)}</span>`]] },
      pools: { label: 'Pools', cols: [['badge', 'Meteora badge', (s) => { const bd = D.badges ? D.badges[s.sym] : null; return bd == null ? '<span class="pill">…</span>' : bd ? '<span class="pill ok">✓ on chain</span>' : '<span class="pill or">none</span>'; }], ['paused', 'Issuer', (s) => { const e = D.ext && D.ext[s.sym]; return !e ? '<span class="pill">…</span>' : e.paused ? '<span class="pill or">paused</span>' : '<span class="pill ok">trading</span>'; }], ['tvl', 'In pool', (s) => (pool(s.sym) ? usd(pool(s.sym).tvl) : '—')], ['lk', 'Locked', (s) => (C.ca ? (pool(s.sym) && pool(s.sym).locked != null ? Math.round(pool(s.sym).locked * 100) + '%' : '—') : 'At launch')], ['fees', 'Fees 24h', (s) => (pool(s.sym) ? usd(pool(s.sym).fees24) : '—')]] }
    };
    view.innerHTML = `<div class="page">
      <div class="sec-h" style="margin-top:6px"><div><h1 class="h1">The crate</h1><p class="lead" style="margin-top:6px">Twelve AI giants, each a tokenized share (xStock by Backed, backed 1:1) and each paired with $CRATE in its own locked Meteora pool. Click a row for its page.</p></div></div>
      <div class="stats s5" style="margin-top:14px"><div><span class="lbl">Companies worth</span><b data-k="worth">—</b></div><div><span class="lbl">On Solana</span><b data-k="onsol">—</b></div><div><span class="lbl">Holders · all 12</span><b data-k="holders">—</b></div><div><span class="lbl">Volume 24h</span><b data-k="vol">—</b></div><div><span class="lbl">Badges on chain</span><b data-k="badges">—</b></div></div>
      <div class="exbar"><div class="tabs" data-cat>${['All', ...Object.keys(CAT)].map((k) => `<button class="${k === cat ? 'on' : ''}" data-c="${k}">${k}</button>`).join('')}</div><div class="tabs" data-vw>${Object.entries(VIEWS).map(([k, v]) => `<button class="${k === vw ? 'on' : ''}" data-v="${k}">${v.label}</button>`).join('')}</div><input placeholder="Filter by name or ticker" data-f></div>
      <div class="card scrollx"><table class="tbl"><thead data-k="head"></thead><tbody data-k="rows"></tbody></table></div>
      <p class="note">Prices, moves and company values: Jupiter. Holders, traders, volume, liquidity and organic score: Jupiter token stats (holders are summed per stock; one wallet can hold several). Badges and issuer status: read from Solana. Pools: Dexscreener and Meteora, once $CRATE is live.</p>
    </div>`;
    $$('[data-cat] button').forEach((b) => b.addEventListener('click', () => { cat = b.dataset.c; $$('[data-cat] button').forEach((x) => x.classList.toggle('on', x === b)); upd(); }));
    $$('[data-vw] button').forEach((b) => b.addEventListener('click', () => { vw = b.dataset.v; sortK = VIEWS[vw].cols[0][0] === 'usd' ? 'co' : VIEWS[vw].cols[0][0]; dir = -1; $$('[data-vw] button').forEach((x) => x.classList.toggle('on', x === b)); history.replaceState({}, '', '/explore?view=' + vw + (cat !== 'All' ? '&cat=' + cat : '')); head(); upd(); }));
    $('[data-f]').addEventListener('input', (e) => { filt = e.target.value.toLowerCase(); upd(); });
    const val = (s, k) => { const p = D.prices[s.sym] || {}, st = D.stats[s.sym] || {}, pl = pool(s.sym) || {}; const v = { usd: p.usd, ch: p.ch, d7: chg(H(s.sym)), co: p.coMcap, ch1h: st.ch1h, onsol: st.tokenMcap, liq: st.liq, organic: st.organic, holders: st.holders, hchg: st.holderChange, traders: st.traders, vol: st.vol, flow: st.buyVol != null ? st.buyVol / Math.max(1e-9, st.buyVol + st.sellVol) : null, net: st.netBuyers, tvl: pl.tvl, lk: pl.locked, fees: pl.fees24, badge: D.badges && D.badges[s.sym] ? 1 : 0, paused: D.ext && D.ext[s.sym] && D.ext[s.sym].paused ? 1 : 0 }[k]; return v == null || !isFinite(v) ? -1e30 : v; };
    function head() {
      $('[data-k="head"]').innerHTML = `<tr><th>#</th><th>Stock</th>${VIEWS[vw].cols.map(([k, t]) => `<th class="r" data-s="${k}">${t}</th>`).join('')}</tr>`;
      $$('th[data-s]').forEach((th) => th.addEventListener('click', () => { if (sortK === th.dataset.s) dir *= -1; else { sortK = th.dataset.s; dir = -1; } upd(); }));
    }
    head();
    function upd() {
      if (!VIEWS[vw].cols.some((c) => c[0] === sortK) && sortK !== 'co') sortK = VIEWS[vw].cols[0][0];
      if (vw === 'market') S.forEach((x) => needHist(x.sym, '7d'));
      count($('[data-k="worth"]'), worth() || null, usd);
      const st = D.stats, has = Object.keys(st).length > 0;
      count($('[data-k="onsol"]'), has ? S.reduce((a, s) => a + ((st[s.sym] || {}).tokenMcap || 0), 0) : null, usd);
      count($('[data-k="holders"]'), has ? S.reduce((a, s) => a + ((st[s.sym] || {}).holders || 0), 0) : null, int);
      count($('[data-k="vol"]'), has ? S.reduce((a, s) => a + ((st[s.sym] || {}).vol || 0), 0) : null, usd);
      const b = D.badges ? Object.values(D.badges).filter(Boolean).length : null; $('[data-k="badges"]').textContent = b == null ? '—' : b + ' / 12';
      const list = S.filter((s) => (cat === 'All' || CAT[cat].includes(s.sym)) && (!filt || (s.sym + s.co + s.tk).toLowerCase().includes(filt))).sort((a, b) => (val(b, sortK) - val(a, sortK)) * -dir);
      $$('th[data-s]').forEach((th) => { th.classList.toggle('on', th.dataset.s === sortK); th.dataset.dir = dir < 0 ? 'd' : 'u'; });
      $('[data-k="rows"]').innerHTML = list.map((s, i) => { const p = D.prices[s.sym] || {}, stt = D.stats[s.sym] || {};
        return `<tr class="lnk" data-go="/stock/${s.sym}"><td class="mu">${i + 1}</td><td><div class="who">${tile(s.sym)}<div><b>${s.sym}</b><small>${s.co} · ${catOf(s.sym)}</small></div></div></td>${VIEWS[vw].cols.map(([k, t, f]) => `<td class="r">${f(s, p, stt)}</td>`).join('')}</tr>`; }).join('');
      $$('tr[data-go]').forEach((tr) => tr.addEventListener('click', () => go(tr.dataset.go)));
    }
    return { update: upd };
  }

  // ================= STOCK =================
  function stock(m) {
    const s = L.bySym[m[1]] || S.find((x) => x.sym.toLowerCase() === String(m[1]).toLowerCase());
    if (!s) return notFound();
    view.innerHTML = `<div class="page">
      <div class="shead">${tile(s.sym, 'l')}<div><div class="nm">${s.co}<span>${s.sym}</span></div>
        <div class="meta"><span class="mono">${short(s.mint, 5, 5)}</span><button class="copy" data-copy="${s.mint}">Copy mint</button><a href="${C.links.token(s.mint)}" target="_blank" rel="noopener">Solscan ↗</a><span>xStock by Backed · Token-2022 · 8 decimals</span><span class="pill">${catOf(s.sym)}</span></div></div>
        <div class="act"><div class="chips" data-k="chips"></div><a class="btn g" href="/trade?pair=${s.sym}">Open in the terminal</a></div></div>
      <div class="stats s5" style="margin-top:14px"><div><span class="lbl">Price</span><b data-k="px">—</b></div><div><span class="lbl">Company value</span><b data-k="co">—</b></div><div><span class="lbl">On Solana</span><b data-k="onsol">—</b></div><div><span class="lbl">xStock holders</span><b data-k="ho">—</b></div><div><span class="lbl">24h on chain</span><b data-k="vol">—</b></div></div>
      <div class="two">
        <div>
          <section class="card pad"><div class="sec-h"><div><h2 class="h2">${s.sym} price</h2><p data-k="chsub">From its top Solana pool, in USD. Read from GeckoTerminal.</p></div><div class="tabs" data-tf>${['1d', '7d', '30d', '90d'].map((t) => `<button class="${t === '7d' ? 'on' : ''}" data-t="${t}">${t.toUpperCase()}</button>`).join('')}</div></div><div class="chartbox" data-k="chart"></div></section>
          <section class="card pad" style="margin-top:14px"><div class="sec-h"><div><h2 class="h2">CRATE / ${s.sym} pool</h2><p>One locked pool for this stock. Every trade in it pays 1%, collected in ${s.sym}.</p></div>${lockPill(s.sym)}</div><div data-k="pool"></div></section>
          <section class="card pad rv" style="margin-top:14px"><div class="sec-h"><div><h2 class="h2">${s.sym} on Solana, today</h2><p>Every trade of ${s.sym} on Solana in the last 24 hours, from Jupiter.</p></div><span class="pill live">Live</span></div><div data-k="today"></div></section>
          <section class="card pad rv" style="margin-top:14px"><div class="sec-h"><div><h2 class="h2">The token, read from Solana</h2><p>${s.sym} is a Token-2022 mint. These are its extensions, as the chain reports them right now.</p></div><a href="${C.links.token(s.mint)}" target="_blank" rel="noopener">Solscan ↗</a></div><div class="exts" data-k="exts"></div></section>
          <section class="card pad" style="margin-top:14px"><div class="sec-h"><div><h2 class="h2">Payouts in ${s.sym}</h2><p>Rounds of ${s.sym} sent to $CRATE holders, from this pool's fees.</p></div><a href="/payouts?stock=${s.sym}">All →</a></div><div data-k="pays"></div></section>
          <section class="card pad" style="margin-top:14px"><h2 class="h2">Why it's in the crate</h2><p class="lead" style="margin-top:8px">${s.role}. ${catOf(s.sym) === 'Chips' ? 'Chips are what every AI model is trained and served on.' : catOf(s.sym) === 'Cloud' ? 'The clouds are where AI runs, and where most of the 2026 spending goes.' : 'The apps are where AI meets users, and where it has to earn its money back.'}</p></section>
          <section class="card pad" style="margin-top:14px"><h2 class="h2">Proof</h2><div class="facts" style="margin-top:12px" data-k="facts"></div>
            <dl class="kvt" style="margin-top:16px"><dt>Mint</dt><dd class="mono">${s.mint}</dd><dt>Meteora badge</dt><dd class="mono">${s.badge}</dd><dt>Issuer controls</dt><dd>Pausable and permanent delegate, held by the issuer (Backed). A pause stops payouts in ${s.sym} until it lifts.</dd></dl></section>
        </div>
        <div class="panel" id="buy">${buyPanel('bp')}</div>
      </div>
    </div>`;
    $$('[data-copy]').forEach((b) => b.addEventListener('click', () => copy(b.dataset.copy, 'Mint copied')));
    const drawSplit = wireBuyPanel($('#bp'));
    let tf = '7d';
    $$('[data-tf] button').forEach((b) => b.addEventListener('click', () => { tf = b.dataset.t; $$('[data-tf] button').forEach((x) => x.classList.toggle('on', x === b)); upd(); }));
    function upd() {
      const p = D.prices[s.sym] || {}, st = D.stats[s.sym] || {};
      needHist(s.sym, tf, true); const hp = H(s.sym, tf), cel = $('[data-k="chart"]'), ck = tf + ':' + (hp ? hp.length + ':' + (hp[hp.length - 1] || [0])[0] : 'none');
      if (cel.__k !== ck) { cel.__k = ck; bigChart(cel, hp, { id: 'st' + s.sym + tf }); if (hp && hp.length > 1) { const ys = hp.map((x) => x[1]); $('[data-k="chsub"]').innerHTML = `${tf.toUpperCase()}: <b class="${cls(chg(hp))}">${pct(chg(hp))}</b> · high ${usd(Math.max(...ys))} · low ${usd(Math.min(...ys))} · from its top Solana pool, GeckoTerminal`; } }
      const pxEl = $('[data-k="px"]'); pxEl.textContent = usd(p.usd); pxEl.className = flash(s.sym);
      count($('[data-k="co"]'), p.coMcap, usd); count($('[data-k="onsol"]'), st.tokenMcap, usd); count($('[data-k="ho"]'), st.holders, int); count($('[data-k="vol"]'), st.vol, usd);
      $('[data-k="chips"]').innerHTML = [['5m', st.ch5m], ['1h', st.ch1h], ['6h', st.ch6h], ['24h', p.ch != null ? p.ch : st.ch24h]].map(([k, v]) => `<span class="chip ${cls(v)}"><small>${k}</small>${pct(v)}</span>`).join('');
      // today on solana
      const bv = st.buyVol, sv = st.sellVol, tot = (bv || 0) + (sv || 0);
      $('[data-k="today"]').innerHTML = st.holders == null ? '<p class="mu">Reading from Jupiter…</p>' : `<div class="stats s5 flat"><div><span class="lbl">Traders</span><b>${int(st.traders)}</b></div><div><span class="lbl">Buys · sells</span><b>${kint(st.buys)} · ${kint(st.sells)}</b></div><div><span class="lbl">Net buyers</span><b class="${cls(st.netBuyers)}">${st.netBuyers == null ? '—' : (st.netBuyers >= 0 ? '+' : '') + int(st.netBuyers)}</b></div><div><span class="lbl">Liquidity</span><b>${usd(st.liq)}</b></div><div><span class="lbl">Shares on Solana</span><b>${st.circ == null ? '—' : int(st.circ)}</b></div></div>
        <div class="press"><div class="pl"><span>Bought <b>${usd(bv)}</b></span><span>Sold <b>${usd(sv)}</b></span></div><div class="pb"><i style="--b:${tot ? (bv / tot) * 100 : 50}%"></i></div></div>
        <div class="orgs"><span class="lbl">Organic score</span><span class="osc big"><i style="--w:${st.organic == null ? 0 : Math.max(2, Math.min(100, st.organic))}%"></i></span><b>${st.organic == null ? '—' : Math.round(st.organic) + ' / 100'}</b><small class="mu">Jupiter's measure of real, non-bot trading.${st.first ? ' First pool on Solana: ' + new Date(st.first).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) + '.' : ''}</small></div>`;
      // token-2022 extensions, live
      const e = D.ext && D.ext[s.sym];
      const row = (ok, t, v) => `<div class="${ok == null ? 'wait' : ok ? 'ok' : 'warn'}"><b>${t}</b><span>${v}</span></div>`;
      $('[data-k="exts"]').innerHTML = !e ? '<p class="mu">Reading the mint from Solana…</p>' : [
        row(!e.paused, 'Pausable', e.pausable ? (e.paused ? 'Paused by the issuer right now. Trading and payouts in ' + s.sym + ' wait until it lifts.' : 'Not paused. The issuer can pause it.') : 'No pause control'),
        row(true, 'Scaled UI amount', e.mult == null ? 'None' : 'Multiplier ' + e.eff.toFixed(6) + (e.next != null && e.nextAt && Date.now() / 1000 < e.nextAt ? ', moving to ' + e.next.toFixed(6) + ' on ' + new Date(e.nextAt * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '') + '. The issuer sets it for corporate actions; wallets show raw amount × multiplier.'),
        row(true, 'Permanent delegate', e.delegate ? 'Set: the issuer can move or burn tokens in any account.' : 'None'),
        row(!e.hook, 'Transfer hook', e.hasHook ? (e.hook ? 'Program ' + short(e.hook) : 'Present, no program attached') : 'None'),
        row(true, 'Default account state', e.state ? e.state.charAt(0).toUpperCase() + e.state.slice(1) + ': new accounts can receive right away' : '—'),
        row(true, 'Metadata', e.name ? e.name + ' · on-mint metadata' : '—'),
        row(true, 'Supply on Solana', e.supply == null ? '—' : int(e.supply * (e.eff || 1)) + ' ' + s.sym)
      ].join('');
      const pl = pool(s.sym);
      $('[data-k="pool"]').innerHTML = pl ? `<div class="stats s5"><div><span class="lbl">In pool</span><b>${usd(pl.tvl)}</b></div><div><span class="lbl">Locked</span><b>${pl.locked == null ? '—' : Math.round(pl.locked * 100) + '%'}</b></div><div><span class="lbl">Fees 24h</span><b>${usd(pl.fees24)}</b></div><div><span class="lbl">Fees all time</span><b>${usd(pl.feesAll)}</b></div><div><span class="lbl">Fee</span><b>${pl.baseFee == null ? '—' : pl.baseFee + '%'}</b></div></div><p class="note">Pool <a class="mono" href="${C.links.solscan(pl.pool)}" target="_blank" rel="noopener">${pl.pool}</a> · <a href="${C.links.meteora(pl.pool)}" target="_blank" rel="noopener">Meteora</a> · collect mode ${pl.collect === 1 ? 'quote only (fees in ' + s.sym + ')' : pl.collect ?? '—'} · Meteora keeps ${pl.protocolFee ?? 20}%</p>`
        : `<div class="empty"><b>${C.ca ? 'No CRATE / ' + s.sym + ' pool found yet' : 'Opens at launch'}</b>It opens with $CRATE only, at its lowest price, and is locked forever in the same transaction. Fee: 1% per trade, collected in ${s.sym}; Meteora keeps 20%, the other 80% is paid to holders.</div>`;
      const rows = (D.ledger || []).filter((r) => r.asset === s.sym);
      $('[data-k="pays"]').innerHTML = rows.length ? `<table class="tbl"><tbody>${rows.slice(0, 8).map((r) => `<tr><td>Round ${r.round}</td><td>${r.wallets ?? '—'} wallets</td><td class="r">${r.paid != null ? r.paid.toFixed(6) + ' ' + s.sym : '—'}</td><td class="r">${ago(r.time)}</td><td class="r"><a class="mono" href="${C.links.tx(r.sig)}" target="_blank" rel="noopener">${short(r.sig)} ↗</a></td></tr>`).join('')}</tbody></table>` : `<div class="empty"><b>No ${s.sym} round yet</b>When this pool's fees are worth sending, they go out to every wallet with 500,000+ $CRATE.</div>`;
      const bd = D.badges ? D.badges[s.sym] : null;
      $('[data-k="facts"]').innerHTML = `<div class="${bd ? '' : 'wait'}">Meteora token badge ${bd == null ? 'being read…' : bd ? 'found on chain: this stock can be paired' : 'not found'}</div><div class="${D.stats[s.sym] && D.stats[s.sym].verified ? '' : 'wait'}">${D.stats[s.sym] ? (D.stats[s.sym].verified ? 'Verified on Jupiter' : 'Not marked verified on Jupiter') : 'Jupiter verification being read…'}: ${s.co}, ticker ${s.tk}</div><div>Backed 1:1 by a real ${s.tk} share, according to its issuer Backed</div><div class="${C.ca && pool(s.sym) ? '' : 'wait'}">${C.ca && pool(s.sym) ? 'CRATE / ' + s.sym + ' pool found and read from Meteora' : 'CRATE / ' + s.sym + ' pool: read live once $CRATE launches'}</div>`;
      drawSplit();
    }
    return { update: upd };
  }

  // ================= TERMINAL =================
  function trade(m, url) {
    let sel = url.searchParams.get('pair') || 'NVDAx', tf = '15';
    view.innerHTML = `<div class="term">
      <div class="card tlist"><div class="srch"><input placeholder="Search a pair" data-f></div><div data-k="list"></div><p class="note" style="padding:10px">12 pairs, one coin.</p></div>
      <div>
        <div class="card thead"><span class="tile l">C</span><div><div style="font-size:18px;font-weight:600">CRATE <span class="mu" style="font-size:13px">every AI giant</span></div><div class="mu" style="font-size:12.5px">${C.ca ? `<span class="mono">${short(C.ca)}</span> · <a href="${C.links.token(C.ca)}" target="_blank" rel="noopener">Solscan</a> · <a href="${C.links.chart(C.ca)}" target="_blank" rel="noopener">Dexscreener</a>${C.x ? ` · <a href="${C.x}" target="_blank" rel="noopener">X</a>` : ''}` : 'Contract address at launch'}</div></div>
          <div class="k"><div><span>Price</span><b data-k="px">—</b></div><div><span>24h</span><b data-k="ch">—</b></div><div><span>Market cap</span><b data-k="mc">—</b></div><div><span>Holders</span><b data-k="ho">—</b></div><div><span>Pairs</span><b>12</b></div><div><span>Locked</span><b data-k="lk">${C.ca ? '—' : 'At launch'}</b></div></div></div>
        <div class="card chart"><div class="bar"><div class="pairs" data-k="tabs"></div><div class="tfs" data-k="tfs"></div></div><div class="frame" data-k="frame"></div></div>
        <div class="card" style="margin-top:12px"><div class="sec-h pad" style="margin:0;padding-bottom:0"><h2 class="h2">Pairs</h2><p>One locked pool per stock</p></div><div class="scrollx"><table class="tbl"><thead><tr><th>Pair</th><th class="r">Stock price</th><th class="r">In pool</th><th class="r">Volume 24h</th><th class="r">Fees 24h</th><th class="r">Locked</th></tr></thead><tbody data-k="pairs"></tbody></table></div></div>
      </div>
      <div class="panel" id="buy">${buyPanel('bp')}</div>
    </div>`;
    const drawSplit = wireBuyPanel($('#bp'));
    let filt = '';
    $('[data-f]').addEventListener('input', (e) => { filt = e.target.value.toLowerCase(); upd(); });
    function frame() {
      const pl = pool(sel); const el = $('[data-k="frame"]');
      if (pl) el.innerHTML = `<iframe title="CRATE / ${sel} chart" src="https://dexscreener.com/solana/${pl.pool}?embed=1&loadChartSettings=0&trades=0&tabs=0&info=0&chartLeftToolbar=0&chartTheme=dark&theme=dark&chartStyle=1&chartType=usd&interval=${tf}" loading="lazy"></iframe>`;
      else { const s = L.bySym[sel], p = D.prices[sel] || {}; el.innerHTML = `<div class="prechart"><div class="pp"><span class="tile l">C</span><span class="x">/</span>${tile(sel, 'l')}</div><h3>CRATE / ${sel}</h3><p>${C.ca ? 'No CRATE / ' + sel + ' pool found yet.' : 'This pool opens at launch, filled with $CRATE only and locked in the same transaction.'} Its live chart, priced in ${sel}, shows here.</p><div class="bgchart" data-k="bgc"></div><div class="kv3"><div><span>${sel} price</span><b data-pc="usd">${usd(p.usd)}</b></div><div><span>24h</span><b data-pc="ch" class="${cls(p.ch)}">${pct(p.ch)}</b></div><div><span>${s.co}</span><b data-pc="co">${usd(p.coMcap)}</b></div></div><div class="grid-bg"></div></div>`; }
    }
    function upd() {
      $('[data-k="list"]').innerHTML = S.filter((s) => !filt || (s.sym + s.co).toLowerCase().includes(filt)).map((s) => { const p = D.prices[s.sym] || {}; return `<a href="/trade?pair=${s.sym}" class="${s.sym === sel ? 'on' : ''}" data-pair="${s.sym}">${tile(s.sym, 's')}<div><b>CRATE / ${s.sym}</b><small>${s.co}</small></div><div class="v">${pool(s.sym) ? usd(pool(s.sym).tvl) : '<span class="mu">—</span>'}<small class="${cls(p.ch)}" style="display:block">${pct(p.ch)}</small></div></a>`; }).join('');
      $$('[data-pair]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); sel = a.dataset.pair; history.replaceState({}, '', '/trade?pair=' + sel); upd(); frame(); }));
      const tabs = $('[data-k="tabs"]'), sl = tabs.scrollLeft;
      tabs.innerHTML = S.map((s) => `<button class="${s.sym === sel ? 'on' : ''}" data-t="${s.sym}">CRATE / ${s.sym}</button>`).join(''); tabs.scrollLeft = sl;
      $('[data-k="tfs"]').innerHTML = ['1', '5', '15', '60', '1D'].map((t) => `<button class="${t === tf ? 'on' : ''}" data-tf="${t}">${t === '60' ? '1h' : t === '1D' ? '1d' : t + 'm'}</button>`).join('');
      const on = $('[data-t].on', tabs); if (on && (on.offsetLeft < tabs.scrollLeft || on.offsetLeft + on.offsetWidth > tabs.scrollLeft + tabs.clientWidth)) tabs.scrollLeft = on.offsetLeft - 10;
      const bg = $('[data-k="bgc"]'); if (bg) { needHist(sel, '7d', true); const bp = H(sel, '7d'), bk = sel + ':' + (bp ? bp.length : 'x'); if (bg.__k !== bk) { bg.__k = bk; bg.innerHTML = bp && bp.length > 1 ? spark(bp, 'tb' + sel, 600, 200) + `<small>${sel}, the stock side · 7 days · ${pct(chg(bp))}</small>` : ''; } }
      const pc = D.prices[sel] || {}; $$('[data-pc]').forEach((el) => { const k = el.dataset.pc; el.textContent = k === 'usd' ? usd(pc.usd) : k === 'ch' ? pct(pc.ch) : usd(pc.coMcap); if (k === 'ch') el.className = cls(pc.ch); });
      $$('[data-t]').forEach((b) => b.addEventListener('click', () => { sel = b.dataset.t; history.replaceState({}, '', '/trade?pair=' + sel); upd(); frame(); }));
      $$('[data-tf]').forEach((b) => b.addEventListener('click', () => { tf = b.dataset.tf; upd(); frame(); }));
      const c = D.crate; $('[data-k="px"]').textContent = c ? usd(c.usd) : '—'; const ch = $('[data-k="ch"]'); ch.textContent = c ? pct(c.ch) : '—'; ch.className = c ? cls(c.ch) : '';
      $('[data-k="mc"]').textContent = c ? usd(c.mcap) : '—'; $('[data-k="ho"]').textContent = c ? int(c.holders) : '—'; if (C.ca) $('[data-k="lk"]').textContent = lockedCount() + ' / 12';
      $('[data-k="pairs"]').innerHTML = S.map((s) => { const p = D.prices[s.sym] || {}, pl = pool(s.sym); return `<tr class="lnk" data-go="/stock/${s.sym}"><td><div class="who">${tile(s.sym, 's')}<b>CRATE / ${s.sym}</b></div></td><td class="r">${usd(p.usd)}</td><td class="r">${pl ? usd(pl.tvl) : '—'}</td><td class="r">${pl ? usd(pl.vol24m ?? pl.vol24) : '—'}</td><td class="r">${pl ? usd(pl.fees24) : '—'}</td><td class="r">${C.ca ? (pl && pl.locked != null ? Math.round(pl.locked * 100) + '%' : '—') : 'At launch'}</td></tr>`; }).join('');
      $$('tr[data-go]').forEach((tr) => tr.addEventListener('click', () => go(tr.dataset.go)));
      drawSplit();
    }
    frame();
    return { update: upd };
  }

  // ================= PAYOUTS =================
  function payouts(m, url) {
    let who = 'all', stockF = url.searchParams.get('stock') || 'All';
    view.innerHTML = `<div class="page narrow">
      <div class="sec-h"><div><h1 class="h1">Payouts</h1><p class="lead" style="margin-top:6px">Every round sent to $CRATE holders, in every stock, as it happens. Each line links to its transaction.</p></div><span class="pill live">Refreshes every 30 seconds</span></div>
      <div class="stats" style="margin-top:12px"><div><span class="lbl">Rounds listed</span><b data-k="n">—</b></div><div><span class="lbl">Stocks paid</span><b data-k="st">—</b></div><div><span class="lbl">Wallets paid</span><b data-k="w">—</b></div><div><span class="lbl">Last payout</span><b data-k="last">—</b></div></div>
      <div style="display:flex;justify-content:space-between;gap:10px;margin:16px 0 10px;flex-wrap:wrap"><select data-sf style="height:36px;border-radius:10px;border:1px solid var(--line2);background:var(--p1);padding:0 10px"><option>All</option>${S.map((s) => `<option ${s.sym === stockF ? 'selected' : ''}>${s.sym}</option>`).join('')}</select><div class="tabs" data-who><button class="on" data-w="all">Everyone</button><button data-w="me">My wallet</button></div></div>
      <div class="card scrollx"><table class="tbl"><thead><tr><th>Age</th><th>Round</th><th>Stock</th><th>Part</th><th class="r">Wallets</th><th class="r">Amount</th><th class="r">Transaction</th></tr></thead><tbody data-k="rows"></tbody></table></div>
      <p class="note">Holders do not claim: the operator sends each round from the <a href="/console.html">console</a>, by bag size, to every wallet with 500,000+ $CRATE. Every transaction carries the memo crate:pay and a 0 SOL transfer to the <a href="${C.links.solscan(C.tag)}" target="_blank" rel="noopener">ledger address</a>${C.operator ? `, signed by <a class="mono" href="${C.links.solscan(C.operator)}" target="_blank" rel="noopener">${short(C.operator)}</a>` : ''}. <a href="/docs#payouts">How payouts work</a></p>
      <section class="sec rv"><div class="sec-h"><div><h2 class="h2">Anatomy of a round</h2><p>What every line above is made of.</p></div></div>
        <div class="anat">
          <div><span class="n">1</span><b>Claim</b><p>The operator claims a pool's fees on Meteora. They arrive as the stock, never as $CRATE.</p></div>
          <div><span class="n">2</span><b>Snapshot</b><p>Every $CRATE wallet is read. Pools, program accounts and bags under 500,000 are left out.</p></div>
          <div><span class="n">3</span><b>Split</b><p>Each wallet's part = its bag ÷ every eligible bag. A part under $0.25 rolls into the next round.</p></div>
          <div><span class="n">4</span><b>Send</b><p>7 wallets per transaction, straight to their token accounts. Nothing to claim.</p></div>
        </div>
        <div class="memo card" style="margin-bottom:6px"><div><span class="lbl">Memo on every transaction</span><code>crate:pay:<em>round</em>:<em>stock</em>:<em>part</em>/<em>parts</em></code></div><div><span class="lbl">Example</span><code>crate:pay:12:NVDAx:2/5</code></div><div><span class="lbl">Ledger address</span><a class="mono" href="${C.links.solscan(C.tag)}" target="_blank" rel="noopener">${short(C.tag, 6, 6)} ↗</a></div></div>
      </section>
      <section class="sec rv"><div class="sec-h"><div><h2 class="h2">What a bag earns</h2><p>A calculator, not a promise. Holders are paid from trading fees: no volume, no payouts.</p></div></div>
        <div class="est card pad">
          <div class="est-in">
            <label><span>Your $CRATE</span><input data-eb type="text" inputmode="numeric" value="5,000,000"></label>
            <label><span>Volume across the twelve pools, per day ($)</span><input data-ev type="text" inputmode="numeric" value="250,000"></label>
            <label><span>Share of supply in eligible wallets <b data-esv>75%</b></span><input data-es type="range" min="30" max="100" value="75"></label>
            <p class="note">Fees: 1% per trade, 80% to holders. Split evenly across the twelve stocks here; in real rounds each stock pays what its own pool earned.</p>
          </div>
          <div class="est-out"><div class="eo-top"><span class="lbl">Your part, per day</span><b data-eo>—</b><small data-eo2></small></div><div class="eo-grid" data-eg></div></div>
        </div>
      </section>
    </div>`;
    $('[data-sf]').addEventListener('change', (e) => { stockF = e.target.value; upd(); });
    const num = (v) => Number(String(v).replace(/[^0-9.]/g, '')) || 0;
    function est() {
      const bag = num($('[data-eb]').value), vol = num($('[data-ev]').value), sh = Number($('[data-es]').value) / 100;
      $('[data-esv]').textContent = Math.round(sh * 100) + '%';
      const ok = bag >= C.minHold, part = ok ? vol * 0.008 * Math.min(1, bag / (C.supply * sh)) : 0;
      const eo = $('[data-eo]'); if (ok) count(eo, part, (n) => usd(n)); else { eo.textContent = 'Under the minimum'; eo.dataset.v = ''; }
      $('[data-eo2]').textContent = ok ? `${usd(part * 30)} per 30 days, paid as the twelve stocks` : `Bags under ${int(C.minHold)} $CRATE are not paid`;
      $('[data-eg]').innerHTML = S.map((x) => { const pr = D.prices[x.sym] && D.prices[x.sym].usd; const v = part / 12; return `<div>${tile(x.sym, 's')}<b>${x.sym}</b><span>${pr && ok ? (v / pr).toFixed(6) : '—'}</span><small>${ok ? usd(v) : '—'}</small></div>`; }).join('');
    }
    $$('[data-eb],[data-ev],[data-es]').forEach((i) => i.addEventListener('input', est));
    $$('[data-who] button').forEach((b) => b.addEventListener('click', async () => { if (b.dataset.w === 'me' && !sess) { if (!(await connect())) return; } who = b.dataset.w; $$('[data-who] button').forEach((x) => x.classList.toggle('on', x === b)); upd(); }));
    const my = viewSeq; const t = setInterval(() => { if (viewSeq !== my) return clearInterval(t); if (!document.hidden) loadLedger(); }, 30000);
    function upd() {
      let rows = D.ledger || [];
      const known = !!C.operator && !!D.ledger; // before the operator is published nothing has been measured: a dash, not a zero
      $('[data-k="n"]').textContent = known ? new Set(rows.map((r) => r.round + r.asset)).size : '—';
      $('[data-k="st"]').textContent = known ? new Set(rows.map((r) => r.asset)).size : '—';
      $('[data-k="w"]').textContent = known ? int(rows.reduce((a, r) => a + (r.wallets || 0), 0)) : '—';
      $('[data-k="last"]').textContent = rows[0] ? ago(rows[0].time) + ' ago' : '—';
      if (stockF !== 'All') rows = rows.filter((r) => r.asset === stockF);
      if (who === 'me') rows = rows.filter((r) => r.to && sess && r.to.includes(sess.address));
      est();
      $('[data-k="rows"]').innerHTML = rows.length ? rows.map((r) => `<tr><td>${ago(r.time)}</td><td>${r.round}</td><td><div class="who">${tile(r.asset, 's')}${r.asset}</div></td><td>${r.part}</td><td class="r">${r.wallets ?? '—'}</td><td class="r">${r.paid != null ? r.paid.toFixed(6) : '—'}</td><td class="r"><a class="mono" href="${C.links.tx(r.sig)}" target="_blank" rel="noopener">${short(r.sig, 6, 6)} ↗</a></td></tr>`).join('')
        : `<tr><td colspan="7"><div class="empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="8" width="18" height="13" rx="1.5"/><path d="M3 12h18M12 8v13"/></svg><b>${who === 'me' ? 'Nothing paid to this wallet yet' : 'No round paid yet'}</b>Each round appears here the moment it is sent, with its transaction.</div></td></tr>`;
    }
    return { update: upd };
  }

  // ================= MY PAYOUTS =================
  function mine(m, url) {
    let addr = url.searchParams.get('w') || (sess && sess.address) || '';
    view.innerHTML = `<div class="page narrow">
      <h1 class="h1">My payouts</h1><p class="lead" style="margin-top:6px">There is nothing to claim. Hold 500,000+ $CRATE when a round is taken and the stocks are sent to your wallet. Check any wallet here.</p>
      <div class="card pad" style="margin-top:16px;display:flex;gap:10px;flex-wrap:wrap"><button class="btn o" data-c>${sess ? short(sess.address) : 'Connect wallet'}</button><input data-a placeholder="or paste a Solana address" value="${esc(addr)}" style="flex:1;min-width:200px;height:36px;border-radius:10px;border:1px solid var(--line2);background:var(--bg);padding:0 12px"><button class="btn g" data-chk>Check</button></div>
      <div data-k="out" style="margin-top:14px"></div>
      <div class="facts3" data-k="info">
        <div><b>500,000 $CRATE</b><span>The minimum to be paid in a round: 0.05% of the fixed supply. It keeps rounds from turning into dust.</span></div>
        <div><b>By bag size</b><span>Your part of each round is your bag divided by every eligible bag. Bigger bag, bigger part.</span></div>
        <div><b>Arrives as xStocks</b><span>NVDAx, MSFTx, GOOGLx and the rest: Token-2022 tokens Phantom, Solflare and Backpack show.</span></div>
      </div>
    </div>`;
    $('[data-c]').addEventListener('click', async () => { const s = await connect(); if (s) { $('[data-a]').value = s.address; read(s.address); } });
    $('[data-chk]').addEventListener('click', () => read($('[data-a]').value.trim()));
    $('[data-a]').addEventListener('keydown', (e) => { if (e.key === 'Enter') read($('[data-a]').value.trim()); });
    async function read(a) {
      if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a)) return toast('That is not a Solana address');
      addr = a; history.replaceState({}, '', '/payouts/mine?w=' + a);
      const out = $('[data-k="out"]'); out.innerHTML = '<div class="card pad mu">Reading from Solana…</div>';
      try {
        const w = await L.walletBalances(a);
        const bag = C.ca && w.tokens[C.ca] ? w.tokens[C.ca].ui : 0;
        let total = 0, n = 0;
        const tiles = S.map((s) => { const t = w.tokens[s.mint]; const ui = t ? t.ui : 0; const p = D.prices[s.sym]; const v = p ? ui * p.usd : 0; if (ui > 0) { n++; total += v; } return `<a class="pc" href="/stock/${s.sym}"><div class="t">${tile(s.sym, ui > 0 ? '' : 'k')}<div><b>${s.sym}</b><small>${s.co}</small></div><div class="px"><b>${ui > 0 ? ui.toLocaleString('en-US', { maximumFractionDigits: 6 }) : '0'}</b><small class="mu">${ui > 0 && p ? usd(v) : ''}</small></div></div></a>`; }).join('');
        out.innerHTML = `<div class="stats"><div><span class="lbl">$CRATE</span><b>${C.ca ? bag.toLocaleString('en-US', { maximumFractionDigits: 0 }) : 'At launch'}</b></div><div><span class="lbl">Paid in rounds</span><b>${C.ca ? (bag >= C.minHold ? 'Yes' : 'Not yet') : '—'}</b></div><div><span class="lbl">Share of supply</span><b>${C.ca ? ((bag / C.supply) * 100).toFixed(4) + '%' : '—'}</b></div><div><span class="lbl">Stocks held</span><b>${n} · ${usd(total)}</b></div></div>
          <p class="note">${C.ca ? (bag >= C.minHold ? '✓ Over the 500,000 minimum: this wallet is paid in every round, by bag size.' : 'Under the 500,000 minimum: a bag this size is not paid. The minimum keeps rounds from turning into dust.') : 'The $CRATE balance shows here once the contract address is live.'} SOL: ${w.sol.toFixed(3)}</p>
          <div class="sec-h" style="margin-top:20px"><h2 class="h2">The twelve, in this wallet</h2><p>What payouts arrive as. xStocks are Token-2022 tokens.</p></div><div class="grid4">${tiles}</div>`;
      } catch (e) { out.innerHTML = `<div class="card pad dn">Could not read that wallet: ${esc(e.message)}</div>`; }
    }
    if (addr) read(addr);
    return null;
  }

  // ================= PROOF =================
  function proof() {
    view.innerHTML = `<div class="page narrow">
      <h1 class="h1">Proof</h1><p class="lead" style="margin-top:6px">Every line is read live from Solana, Meteora and Dexscreener, and links to the account or transaction behind it.</p>
      <p style="margin-top:8px"><span class="pill live" data-k="when">Reading…</span></p>
      <div class="stats s5" style="margin-top:14px"><div><span class="lbl">Pools opened</span><b data-k="po">${C.ca ? '—' : 'At launch'}</b></div><div><span class="lbl">Locked forever</span><b data-k="lk">${C.ca ? '—' : 'At launch'}</b></div><div><span class="lbl">Supply fixed</span><b data-k="sf">${C.ca ? '—' : 'At launch'}</b></div><div><span class="lbl">Meteora badges</span><b data-k="bd">—</b></div><div><span class="lbl">Issuers trading</span><b data-k="tr">—</b></div></div>
      <section class="sec"><h2 class="h2">What CRATE proves</h2><div class="cols3" style="margin-top:12px">
        <div class="colc"><b>1 · One real pool per stock</b><p class="mu" style="margin-top:6px">Each stock is its own Meteora DAMM v2 pool with its own address. Open it on Solscan to see what sits in it.</p></div>
        <div class="colc"><b>2 · Liquidity locked forever</b><p class="mu" style="margin-top:6px">Each pool's position is permanently locked as it opens. Nobody can withdraw it, the operator included.</p></div>
        <div class="colc"><b>3 · A supply that cannot grow</b><p class="mu" style="margin-top:6px">Mint and freeze authority are removed at launch. No new $CRATE can ever be made, and no bag can be frozen.</p></div></div></section>
      <section class="sec card pad"><h2 class="h2">$CRATE</h2><dl class="kvt" style="margin-top:12px" data-k="coin"></dl></section>
      <section class="sec"><div class="sec-h"><h2 class="h2">The twelve pools</h2><p>Read from Dexscreener and Meteora</p></div><div class="card scrollx"><table class="tbl"><thead><tr><th>Paired stock</th><th>Pool account</th><th class="r">In pool</th><th class="r">Locked</th><th class="r">Fees all time</th><th class="r">Fee config</th></tr></thead><tbody data-k="pools"></tbody></table></div></section>
      <section class="sec"><div class="sec-h"><h2 class="h2">Meteora token badges</h2><p>Required before Meteora accepts a stock with issuer controls</p></div><div class="card scrollx"><table class="tbl"><thead><tr><th>Stock</th><th>Badge account</th><th>Owner</th><th class="r">Status</th></tr></thead><tbody data-k="badges"></tbody></table></div></section>
      <section class="sec"><div class="sec-h"><h2 class="h2">Issuer controls, read live</h2><p>Each stock's Token-2022 mint, read from Solana</p></div><div class="card scrollx"><table class="tbl"><thead><tr><th>Stock</th><th>Status</th><th class="r">UI multiplier</th><th>Permanent delegate</th><th>Transfer hook</th><th class="r">Supply on Solana</th></tr></thead><tbody data-k="ctl"></tbody></table></div></section>
      <section class="sec card pad"><h2 class="h2">Payout engine, tested</h2><p class="lead" style="margin-top:6px">The console's payout builder runs real rounds inside LiteSVM (the Solana runtime) on mints built like xStocks: Token-2022, 8 decimals, metadata pointer, permanent delegate, pausable, scaled UI amount, accounts start initialized. 20 of 20 checks pass.</p>
        <div class="facts" style="margin-top:12px"><div>21 wallets paid in 3 transactions of 7; largest 1,089 bytes of 1,232</div><div>Every wallet received exactly its planned amount; pool vaults and bags under the minimum get nothing</div><div>A second round to existing accounts works (account creation is idempotent)</div><div>While the issuer pauses a stock, a round is refused whole: nobody is half-paid</div><div>Shares under $0.25 roll over; sent + rolled = total</div></div>
        <p class="note">The test ships with the site: <span class="mono">test/payout.test.cjs</span>.</p></section>
      <section class="sec card pad"><h2 class="h2">The ledger</h2><p class="lead" style="margin-top:6px">Every payout transaction sends 0 SOL to <a class="mono" href="${C.links.solscan(C.tag)}" target="_blank" rel="noopener">${C.tag}</a>. Nobody holds its key. Reading its history lists every round; only rounds signed by the operator count.</p><div data-k="ledger" style="margin-top:10px"></div></section>
    </div>`;
    function upd() {
      $('[data-k="when"]').textContent = 'Read from Solana at ' + new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
      const b = D.badges; $('[data-k="bd"]').textContent = b ? Object.values(b).filter(Boolean).length + ' / 12' : '—';
      const ex = D.ext && Object.keys(D.ext).length ? D.ext : null; $('[data-k="tr"]').textContent = ex ? S.filter((s) => ex[s.sym] && ex[s.sym].paused === false).length + ' / 12' : '—';
      $('[data-k="ctl"]').innerHTML = S.map((s) => { const e = ex && ex[s.sym]; return `<tr><td><div class="who">${tile(s.sym, 's')}<b>${s.sym}</b></div></td><td>${!e ? '<span class="pill">…</span>' : e.paused ? '<span class="pill or">paused</span>' : '<span class="pill ok">trading</span>'}</td><td class="r mono">${e && e.eff != null ? e.eff.toFixed(6) : '—'}</td><td>${e ? (e.delegate ? 'set (issuer)' : 'none') : '—'}</td><td>${e ? (e.hook ? short(e.hook) : 'none') : '—'}</td><td class="r">${e && e.supply != null ? int(e.supply * (e.eff || 1)) : '—'}</td></tr>`; }).join('');
      if (C.ca) { $('[data-k="po"]').textContent = poolsOpen() + ' / 12'; $('[data-k="lk"]').textContent = lockedCount() + ' / 12'; $('[data-k="sf"]').textContent = D.mint ? (!D.mint.mintAuthority ? 'Yes' : 'No') : '—'; }
      const mi = D.mint;
      $('[data-k="coin"]').innerHTML = C.ca ? `<dt>Mint</dt><dd class="mono"><a href="${C.links.token(C.ca)}" target="_blank" rel="noopener">${C.ca}</a></dd><dt>Mint authority</dt><dd>${mi ? (mi.mintAuthority ? '<span class="dn">Still set: ' + mi.mintAuthority + '</span>' : 'None · supply fixed') : '—'}</dd><dt>Freeze authority</dt><dd>${mi ? (mi.freezeAuthority ? '<span class="dn">Still set: ' + mi.freezeAuthority + '</span>' : 'None · cannot freeze wallets') : '—'}</dd><dt>Total supply</dt><dd>${mi && mi.supply != null ? int(mi.supply) : '—'}</dd><dt>Program</dt><dd>${mi ? (mi.t22 ? 'Token-2022' : 'SPL Token') : '—'}</dd>`
        : `<dt>Mint</dt><dd>Set at launch</dd><dt>Mint authority</dt><dd>Removed at creation (checked here once live)</dd><dt>Freeze authority</dt><dd>Removed at creation (checked here once live)</dd><dt>Total supply</dt><dd>1,000,000,000</dd><dt>Program</dt><dd>Token-2022</dd>`;
      $('[data-k="pools"]').innerHTML = S.map((s) => { const pl = pool(s.sym); return `<tr><td><div class="who">${tile(s.sym, 's')}<div><b>${s.sym}</b><small>${s.co} · 1/12 of the pools</small></div></div></td><td>${pl ? `<a class="mono" href="${C.links.solscan(pl.pool)}" target="_blank" rel="noopener">${short(pl.pool, 5, 5)} ↗</a>` : '<span class="mu">' + (C.ca ? 'not found yet' : 'at launch') + '</span>'}</td><td class="r">${pl ? usd(pl.tvl) : '—'}</td><td class="r">${pl && pl.locked != null ? Math.round(pl.locked * 100) + '%' : '—'}</td><td class="r">${pl ? usd(pl.feesAll) : '—'}</td><td class="r">${pl && pl.baseFee != null ? pl.baseFee + '% · ' + (pl.collect === 1 ? 'in stock' : 'mode ' + pl.collect) : '—'}</td></tr>`; }).join('');
      $('[data-k="badges"]').innerHTML = S.map((s) => { const v = b ? b[s.sym] : null; return `<tr><td><div class="who">${tile(s.sym, 's')}<b>${s.sym}</b></div></td><td><a class="mono" href="${C.links.solscan(s.badge)}" target="_blank" rel="noopener">${short(s.badge, 6, 6)} ↗</a></td><td class="mono mu">${short(C.programs.dammV2, 6, 4)}</td><td class="r">${v == null ? '<span class="pill">…</span>' : v ? '<span class="pill ok">✓ on chain</span>' : '<span class="pill or">missing</span>'}</td></tr>`; }).join('');
      const rows = D.ledger || [];
      $('[data-k="ledger"]').innerHTML = rows.length ? rows.slice(0, 10).map((r) => `<div class="facts"><div>Round ${r.round} · ${r.asset} · part ${r.part} · <a class="mono" href="${C.links.tx(r.sig)}" target="_blank" rel="noopener">${short(r.sig)}</a></div></div>`).join('') : '<p class="mu">No round yet.</p>';
    }
    return { update: upd };
  }

  // ================= UPDATES =================
  function updates() {
    const U = [
      ['17 Dec 2026', 'The CRATE app', 'Rebuilt as an app: home, the crate, a terminal with split buys, one page per stock, payouts, my payouts, proof, docs and this page. Everything reads live from Solana, Jupiter, Dexscreener and Meteora.', ['Split buys: one slice per stock pool, SOL to the stock through Jupiter, then the stock to $CRATE through its Meteora DAMM v2 pool. Every slice is simulated before your wallet is asked to sign.', 'Search with /: stocks, tickers, mints, any wallet.']],
      ['17 Dec 2026', 'Split routing checked on a live pool', 'Jupiter routes a stock-to-coin swap 100% through a Meteora DAMM v2 pool when asked for that venue only: checked on a live coin / NVDAx pool. That is what the second leg of every slice uses.', []],
      ['17 Dec 2026', 'Payout engine tested', 'The console\'s payout builder passes 20 of 20 checks in LiteSVM on mints built like xStocks, including a paused stock: the round is refused whole and nobody is half-paid.', []],
      ['17 Dec 2026', 'All twelve stocks checked on chain', 'Every stock in the crate has a Meteora DAMM v2 token badge, the account Meteora requires before a stock with issuer controls can be paired. The site re-reads all twelve on every visit.', []],
      ['17 Dec 2026', 'OpenAI and Anthropic left out', 'Neither is public, and in May 2026 both warned that tokenized pre-IPO shares may be void (The Block, 13 May 2026). The crate only holds real, listed shares.', []]
    ];
    view.innerHTML = `<div class="page narrow"><h1 class="h1">Updates</h1><p class="lead" style="margin-top:6px">What changed, newest first.</p><div style="margin-top:18px">${U.map(([d, h, p, li], i) => `<article class="upd" id="${i === 0 ? 'app' : 'u' + i}"><time>${d}</time><div><h3>${h}</h3><p>${p}</p>${li.length ? `<ul>${li.map((x) => `<li>${x}</li>`).join('')}</ul>` : ''}</div></article>`).join('')}</div></div>`;
    return null;
  }

  // ================= DOCS =================
  function docs() {
    const sec = [['what', 'What this is'], ['pairing', 'How pairing works'], ['twelve', 'The twelve'], ['accepted', 'Accepted by Meteora'], ['locked', 'Locked forever'], ['split-buys', 'Buying: split buys'], ['selling', 'Selling'], ['fees', 'Fees'], ['payouts', 'Holder payouts'], ['proof', 'Proof'], ['hood', 'Under the hood'], ['risks', 'Risks'], ['questions', 'Questions']];
    const n = (i) => String(i + 1).padStart(2, '0');
    view.innerHTML = `<div class="docs"><nav class="toc"><div class="lbl">On this page</div>${sec.map(([id, t]) => `<a href="/docs#${id}" data-toc="${id}">${t}</a>`).join('')}</nav>
    <article class="doc">
      <div class="lbl">Documentation</div><h1>Every AI giant. One crate.</h1>
      <p>Everything about how CRATE works, what it costs, and the proof that it does. Figures marked <span class="pill live">live</span> are read when this page loads.</p>

      <h2 id="what"><small>${n(0)}</small>What this is</h2>
      <p>$CRATE is one coin paired with twelve AI giants at once. Each pairing is a real onchain pool on Meteora, opened and locked at launch: CRATE / NVDAx, CRATE / MSFTx, CRATE / GOOGLx and nine more. Every trade in any of them pays a fee in that stock, and the fees are sent to $CRATE holders.</p>
      <div class="flowd"><div class="fl">${['NVDAx', 'MSFTx', 'GOOGLx'].map((x) => `<div class="b">${tile(x, 's')}<b>${x}</b></div>`).join('')}<div class="b more">+ 9 more</div></div><div class="mid">${['CRATE / NVDAx · locked', 'CRATE / MSFTx · locked', 'CRATE / GOOGLx · locked', '9 more pools · locked'].map((x) => `<div><i></i><span>${x}</span><i></i></div>`).join('')}</div><div class="b big"><b>$CRATE</b>one coin, one fixed supply</div></div>
      <ul><li><b>Pairing is real.</b> Each stock gets its own pool with its own address. It is not a label on a website.</li><li><b>A buy here touches every stock.</b> An order placed on this site is split across all twelve pools. See <a href="/docs#split-buys">split buys</a>.</li><li><b>Holders are paid in those stocks.</b> Fees are collected in the stock and sent to holders by bag size. Nothing to claim. See <a href="/docs#payouts">holder payouts</a>.</li></ul>

      <h2 id="pairing"><small>${n(1)}</small>How pairing works</h2>
      <p>For every stock, launch opens a pool on Meteora's DAMM v2 program between $CRATE and that stock. A pool holds two tokens and sets the price between them: every buy moves the price up, every sell moves it down.</p>
      <h3>How a pool starts</h3><ul><li>The pool is filled with $CRATE only. Nobody has to bring any NVDAx.</li><li>The starting price is the lowest price the pool can ever have. From there it can only be bought up.</li><li>The supply is split evenly: each of the twelve pools gets the same share of the $CRATE that goes into pools.</li></ul>
      <h3>One coin, twelve doors</h3><p>It is one coin with one supply. The pools are twelve doors to buy and sell the same coin. The more pools, the smaller each one, so each trade moves its price more. Every pool's contents show on its stock page and in <a href="/proof">Proof</a>.</p>

      <h2 id="twelve"><small>${n(2)}</small>The twelve</h2>
      <table><thead><tr><th>Stock</th><th>Company</th><th>Why it's in</th><th>Price <span class="pill live">live</span></th></tr></thead><tbody>${S.map((s) => `<tr><td><a class="who" href="/stock/${s.sym}">${tile(s.sym, 's')}${s.sym}</a></td><td>${s.co}</td><td>${s.role}</td><td data-dpx="${s.sym}">—</td></tr>`).join('')}</tbody></table>
      <p>Each one is an xStock by Backed: a Token-2022 token backed 1:1 by a real share held with a regulated custodian, on Solana since 30 June 2025 (<a href="https://solana.com/news/case-study-xstocks" target="_blank" rel="noopener">Solana Foundation</a>). OpenAI and Anthropic are not in the crate: neither is public, and in May 2026 both warned that tokenized pre-IPO shares may be void (<a href="https://www.theblock.co/news/markets/2026-05-13-anthropic-openai-tokenized-prestocks-plunge-401088" target="_blank" rel="noopener">The Block</a>).</p>

      <h2 id="accepted"><small>${n(3)}</small>Accepted by Meteora</h2>
      <p>Ordinary tokens go into Meteora pools as they are. Tokenized stocks are different: their issuer keeps controls over them (pause, permanent delegate). Meteora only lets those into a pool once it has approved each one, and the approval is an account on the chain: the <b>token badge</b>, at the address derived from <span class="mono">["token_badge", mint]</span> under the DAMM v2 program.</p>
      <div class="box or"><b>Badges right now</b> <span class="pill live">live</span><p data-dbadge>Reading…</p></div>

      <h2 id="locked"><small>${n(4)}</small>Locked forever</h2>
      <p>Each pool's liquidity position is permanently locked in the very transaction that opens it. There is no moment where it could be pulled. Meteora's docs: permanently locked liquidity cannot be withdrawn under any circumstances, and it keeps earning fees at the normal rate (<a href="https://docs.meteora.ag/overview/products/damm-v2/liquidity-locking" target="_blank" rel="noopener">liquidity locking</a>). The coin's supply is fixed too: mint and freeze authority are removed when it is created.</p>

      <h2 id="split-buys"><small>${n(5)}</small>Buying: split buys</h2>
      <p>When you buy $CRATE on this site, your order is divided between all twelve pools. Buying the coin buys every stock it is tied to: that is the point of the crate.</p>
      <div class="try"><div class="lbl">Try it: where does a buy go?</div><div class="row"><span>You buy for (SOL)</span><input type="number" min="0.01" step="0.01" value="1" data-tb></div><div class="out c2" data-tbo></div></div>
      <h3>What happens to your SOL</h3><ol><li>Your order is cut into twelve equal slices, one per pool.</li><li>Each slice is converted to its stock at the best route Jupiter finds.</li><li>That stock is swapped for $CRATE in the matching pool: Jupiter is asked for the "Meteora DAMM v2" venue only, on a direct route.</li><li>Every slice is simulated first; if one would fail, nothing is sent and you see why.</li><li>You approve once in your wallet. It is sent as one transaction per pair (two if a pair's legs do not fit in one), so each pair goes through entirely or not at all.</li></ol>
      <p>Prices move between the quote and the transaction, so the site keeps a 0.25% margin on the conversion. A remainder of up to that can stay in your wallet as the stock.</p>
      <h3>Buying elsewhere</h3><p>Terminals such as Axiom list all of the coin's pairs and let you pick one; each order goes through the pair you picked. The other pools follow through arbitrage: when prices drift apart, traders buy in the cheaper pool and sell in the dearer one. With a 1% fee on each side that only starts once the gap passes about 2%.</p>

      <h2 id="selling"><small>${n(6)}</small>Selling</h2>
      <p>A pool can only pay out the stock that buyers brought into it. So a sale is split between the pools in proportion to the stock each one holds, swapped for that stock through its pool, then converted back to SOL through Jupiter.</p>

      <h2 id="fees"><small>${n(7)}</small>Fees</h2>
      <p>Every trade in a pool pays a 1% swap fee. Each pool collects it <b>in the stock only</b> (Meteora's collect mode "quote only"), so fees never pile up as $CRATE. Meteora keeps 20% of every fee (<a href="https://docs.meteora.ag/overview/products/damm-v2/fee-configuration.md" target="_blank" rel="noopener">fee configuration</a>). The other 80% belongs to the locked position, and all of it is paid to holders.</p>
      <div class="try"><div class="lbl">Try it: fees from volume</div><div class="row"><span>Trading volume over the period ($)</span><input type="text" inputmode="numeric" value="100,000" data-fv></div><div class="out" data-fvo></div></div>

      <h2 id="payouts"><small>${n(8)}</small>Holder payouts</h2>
      <p>Rewards are not printed: they come only from the fees. No volume means no fees and no payouts.</p>
      <ol><li><b>Claim.</b> The operator claims each pool's fees on Meteora. They arrive as the stock.</li><li><b>Snapshot.</b> Every $CRATE wallet is read when the round is taken.</li><li><b>Minimum.</b> Wallets with 500,000+ $CRATE (0.05% of supply) are paid. Pools, program accounts and the operator are left out.</li><li><b>Pro rata.</b> Your share is your bag divided by every eligible bag.</li><li><b>Sent.</b> The stock is sent straight to your wallet: 7 wallets per transaction, memo crate:pay:round:stock, plus a 0 SOL transfer to the ledger address. Nothing to claim, no fee to pay.</li><li><b>Dust.</b> A share worth under $0.25 rolls into the next round, never lost.</li></ol>
      <div class="try"><div class="lbl">Try it: payout simulator</div><div class="row"><span>Volume over the period ($)</span><input type="text" inputmode="numeric" value="250,000" data-pv></div><div class="row"><span>Your $CRATE</span><input type="text" inputmode="numeric" value="5,000,000" data-pb></div><div class="row"><span>Share of supply in eligible wallets</span><input type="range" min="30" max="100" value="75" data-ps></div><div class="out" data-pvo></div></div>
      <p>The first time a wallet receives a given stock, a token account is opened for it on Solana. The round pays for it (about 0.0021 SOL), not you.</p>

      <h2 id="proof"><small>${n(9)}</small>Proof</h2>
      <p>The <a href="/proof">Proof</a> page reads everything live: the coin's authorities and supply, every pool's account, how much of it is permanently locked, its fees and fee settings, every Meteora badge, and the payout ledger.</p>

      <h2 id="hood"><small>${n(10)}</small>Under the hood</h2>
      <table><tbody>
        <tr><td><b>Coin</b></td><td>Token-2022, 1,000,000,000 supply. Mint and freeze authority removed at creation.</td></tr>
        <tr><td><b>Pools</b></td><td>Meteora DAMM v2, program <span class="mono">${C.programs.dammV2}</span>. One per stock, filled with $CRATE only, starting price = lowest price, permanently locked at creation.</td></tr>
        <tr><td><b>Swap fee</b></td><td>1% per trade, collected in the stock (collect_fee_mode 1). Meteora keeps 20%; 80% to the locked position.</td></tr>
        <tr><td><b>Payouts</b></td><td>Claimed by the operator, sent by bag size from the <a href="/console.html">console</a>: create-idempotent token account + transferChecked, 7 wallets per transaction, memo and ledger tag.</td></tr>
        <tr><td><b>Ledger</b></td><td>Every payout sends 0 SOL to <span class="mono">${C.tag}</span>. Reading that address lists every round; there is no private database.</td></tr>
        <tr><td><b>Prices and routes</b></td><td>Jupiter, for stock prices, company values, token stats, and every conversion between SOL and a stock.</td></tr>
        <tr><td><b>Charts</b></td><td>GeckoTerminal candles of each stock's top Solana pool, in USD. The twelve-stock index on the home page is their equal-weight average.</td></tr>
        <tr><td><b>Pools found</b></td><td>Dexscreener lists every CRATE pair; Meteora's pool API gives each one's value, locked liquidity and fees.</td></tr>
        <tr><td><b>Signing</b></td><td>Transactions are prepared in your browser and signed in your wallet. The site never holds keys and cannot move funds.</td></tr>
      </tbody></table>

      <h2 id="risks"><small>${n(11)}</small>Risks</h2>
      <ul><li><b>$CRATE can go to zero.</b> Nothing on this site is investment advice. Holding $CRATE is not owning the shares; only what is paid to you is yours.</li><li><b>Stock tokens are controlled by their issuer.</b> Every xStock has pausable and permanent-delegate extensions held by Backed. A pause stops trading and payouts in that stock until it lifts.</li><li><b>Not for US persons.</b> xStocks are offered to non-U.S. persons only.</li><li><b>Thin markets outside trading hours.</b> Converting SOL to a stock can cost more at night and on weekends.</li><li><b>Thin pools.</b> Twelve pools split the liquidity, so each trade moves its pool's price more.</li><li><b>Prices can differ between pairs</b> until arbitrage closes the gap.</li><li><b>A person presses send.</b> Rounds are claimed and sent by the operator; a missed round is visible to everyone in the ledger.</li></ul>

      <h2 id="questions"><small>${n(12)}</small>Questions</h2>
      <h3>What do I get?</h3><p>Shares of the twelve AI giants, as xStocks, sent to your wallet by bag size.</p>
      <h3>Do I have to claim?</h3><p>No. Hold 500,000+ $CRATE when a round is taken.</p>
      <h3>Can the liquidity be pulled?</h3><p>No. Every position is permanently locked when its pool opens.</p>
      <h3>Which wallets work?</h3><p>Any Solana wallet. Phantom, Solflare and Backpack show Token-2022 stocks.</p>
      <h3>Where do I see payouts?</h3><p>On <a href="/payouts">Payouts</a>, and for one wallet on <a href="/payouts/mine">My payouts</a>.</p>
    </article></div>`;
    // toc: the section whose heading last passed the top third of the screen is the one being read
    const my = viewSeq; let raf = 0;
    const spy = () => { raf = 0; if (viewSeq !== my) return removeEventListener('scroll', onScroll); let cur = sec[0][0]; for (const [id] of sec) { const el = document.getElementById(id); if (el && el.getBoundingClientRect().top < innerHeight * 0.33) cur = id; } $$('[data-toc]').forEach((a) => a.classList.toggle('on', a.dataset.toc === cur)); };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(spy); };
    addEventListener('scroll', onScroll, { passive: true }); setTimeout(spy, 60);
    const num = (v) => Number(String(v).replace(/[^0-9.]/g, '')) || 0;
    function tries() {
      const sol = Number($('[data-tb]').value) || 0;
      $('[data-tbo]').innerHTML = S.map((s) => `<div><span>${s.sym} pool</span><span>${(sol / 12).toFixed(4)} SOL → ${s.sym} → $CRATE</span></div>`).join('') + `<div class="tot"><span>Your $CRATE</span><span>from all twelve pools at once</span></div>`;
      const v = num($('[data-fv]').value);
      $('[data-fvo]').innerHTML = `<div><span>Swap fees paid by traders (1%)</span><span>${usd(v * 0.01)}</span></div><div><span>Kept by Meteora (20%)</span><span>${usd(v * 0.002)}</span></div><div class="tot"><span>Paid to $CRATE holders (80%)</span><span>${usd(v * 0.008)}</span></div>`;
      const pv = num($('[data-pv]').value), pb = num($('[data-pb]').value), ps = Number($('[data-ps]').value) / 100;
      const ok = pb >= C.minHold, part = ok ? (pv * 0.008) * Math.min(1, pb / (C.supply * ps)) : 0;
      $('[data-pvo]').innerHTML = `<div><span>Paid to all holders</span><span>${usd(pv * 0.008)}</span></div><div><span>Eligible supply (${Math.round(ps * 100)}%)</span><span>${int(C.supply * ps)}</span></div><div class="tot"><span>Your part</span><span>${ok ? usd(part) + ', in the twelve stocks' : 'under the 500,000 minimum'}</span></div>`;
    }
    $$('[data-tb],[data-fv],[data-pv],[data-pb],[data-ps]').forEach((i) => i.addEventListener('input', tries)); tries();
    function upd() {
      $$('[data-dpx]').forEach((td) => { const p = D.prices[td.dataset.dpx]; td.innerHTML = p ? `${usd(p.usd)} <span class="${cls(p.ch)}">${pct(p.ch)}</span>` : '—'; });
      const b = D.badges; const el = $('[data-dbadge]'); if (el) el.textContent = b ? `${Object.values(b).filter(Boolean).length} of 12 stocks have a badge on chain: ${S.filter((s) => b[s.sym]).map((s) => s.sym).join(', ')}.` : 'Reading…';
    }
    return { update: upd };
  }

  function notFound() {
    view.innerHTML = `<div class="page narrow"><div class="nf card"><img src="/assets/img/agent-head-dark.webp" alt=""><div><div class="lbl">404</div><b>This page isn't in the crate.</b><p>The twelve stocks, the terminal and the docs are one click away.</p><div class="cta"><a class="btn w" href="/">Back home</a><a class="btn g" href="/explore">See the twelve</a></div></div></div></div>`;
    return null;
  }

  // cards lean toward the pointer
  if (matchMedia('(hover: hover)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.addEventListener('pointermove', (e) => { const el = e.target.closest && e.target.closest('.tilt'); if (!el) return; const r = el.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5; el.style.setProperty('--rx', (-y * 7).toFixed(2) + 'deg'); el.style.setProperty('--ry', (x * 9).toFixed(2) + 'deg'); });
    document.addEventListener('pointerout', (e) => { const el = e.target.closest && e.target.closest('.tilt'); if (el && !el.contains(e.relatedTarget)) { el.style.removeProperty('--rx'); el.style.removeProperty('--ry'); } });
  }

  render();
})();
