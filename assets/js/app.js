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
  const DOCSEC = [['what', 'What this is'], ['raydium', 'Why Raydium'], ['runners', 'One piece vs every piece'], ['pairing', 'How pairing works'], ['twelve', 'The twelve'], ['accepted', 'Accepted by Raydium'], ['locked', 'Locked forever'], ['trade', 'One trade, step by step'], ['split-buys', 'Buying: split buys'], ['selling', 'Selling'], ['fees', 'Fees'], ['payouts', 'Holder payouts'], ['round', 'One round, step by step'], ['ledger', 'Check any payout yourself'], ['addresses', 'Addresses'], ['data', 'Where the numbers come from'], ['launch', 'Launch plan'], ['proof', 'Proof'], ['hood', 'Under the hood'], ['wrong', 'What can go wrong'], ['risks', 'Risks'], ['glossary', 'Glossary'], ['questions', 'Questions']];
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
  // cards light up under the pointer
  document.addEventListener('pointermove', (e) => { const c = e.target.closest && e.target.closest('.pc,.st,.colc,.steps-v>div'); if (!c) return; const r = c.getBoundingClientRect(); c.style.setProperty('--mx', (e.clientX - r.left) + 'px'); c.style.setProperty('--my', (e.clientY - r.top) + 'px'); }, { passive: true });
  // Wall Street, regular hours: xStocks trade on Solana around the clock, but they move most while the real market is open.
  // NYSE holidays and 1 pm early closes for 2026 and 2027, as published by NYSE.
  const NYSE_OFF = new Set(['2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25', '2026-06-19', '2026-07-03', '2026-09-07', '2026-11-26', '2026-12-25', '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24']);
  const NYSE_HALF = new Set(['2026-11-27', '2026-12-24', '2027-11-26']);
  function nyNow(d = new Date()) { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hour12: false }).formatToParts(d).map((x) => [x.type, x.value])); return { day: `${p.year}-${p.month}-${p.day}`, wd: p.weekday, min: (+p.hour % 24) * 60 + +p.minute }; }
  function market() {
    const n = nyNow(), open = 570, close = NYSE_HALF.has(n.day) ? 780 : 960, tradingDay = !['Sat', 'Sun'].includes(n.wd) && !NYSE_OFF.has(n.day);
    if (tradingDay && n.min >= open && n.min < close) { const m = close - n.min; return { on: true, t: `open · closes in ${m >= 60 ? Math.floor(m / 60) + 'h ' : ''}${m % 60}m` }; }
    // next open: walk forward day by day (at most two weeks)
    for (let k = 0; k < 15; k++) { const d = new Date(Date.now() + k * 86400e3); const x = nyNow(d); const td = !['Sat', 'Sun'].includes(x.wd) && !NYSE_OFF.has(x.day); if (!td) continue; if (k === 0 && n.min >= open) continue; const mins = k === 0 ? open - n.min : null; return { on: false, t: mins != null ? `closed · opens in ${mins >= 60 ? Math.floor(mins / 60) + 'h ' : ''}${mins % 60}m` : `closed · opens ${k === 1 ? 'tomorrow' : x.wd} 9:30 ET` }; }
    return { on: false, t: 'closed' };
  }
  // regular NYSE sessions between two unix times, [[open, close], ...] in unix seconds (holidays and 1 pm closes included)
  function sessions(t0, t1) {
    const out = [];
    for (let t = t0 - 86400; t <= t1 + 86400; t += 86400) {
      const noon = new Date(Math.floor(t / 86400) * 86400e3 + 17 * 3600e3); // 17:00 UTC is midday in New York in any season
      const n = nyNow(noon); if (['Sat', 'Sun'].includes(n.wd) || NYSE_OFF.has(n.day)) continue;
      const off = noon.getUTCHours() * 60 + noon.getUTCMinutes() - n.min; // minutes New York runs behind UTC (240 or 300)
      const base = Date.UTC(+n.day.slice(0, 4), +n.day.slice(5, 7) - 1, +n.day.slice(8, 10)) / 1000;
      const open = base + (570 + off) * 60, close = base + ((NYSE_HALF.has(n.day) ? 780 : 960) + off) * 60;
      if (close > t0 && open < t1 && !out.some((x) => x[0] === Math.max(open, t0))) out.push([Math.max(open, t0), Math.min(close, t1)]);
    }
    return out;
  }
  const mktEl = document.getElementById('mkt');
  const mktUpd = () => { if (!mktEl) return; const m = market(); mktEl.classList.toggle('on', m.on); $('em', mktEl).textContent = m.t; const sh = $('s', mktEl); if (sh) sh.textContent = m.on ? 'NYSE open' : 'NYSE closed'; };
  mktUpd(); setInterval(mktUpd, 30000);
  // a thin line at the top shows how far down the page you are
  const sprog = document.createElement('div'); sprog.className = 'sprog'; document.body.appendChild(sprog);
  let spRaf = 0; const spUpd = () => { spRaf = 0; const h = document.documentElement.scrollHeight - innerHeight; sprog.style.transform = `scaleX(${h > 0 ? Math.min(1, scrollY / h) : 0})`; };
  addEventListener('scroll', () => { if (!spRaf) spRaf = requestAnimationFrame(spUpd); }, { passive: true }); addEventListener('popstate', () => setTimeout(spUpd, 50));

  // ================= live store =================
  const D = { prices: {}, stats: {}, badges: null, ray: null, ext: null, mint: null, pools: null, ledger: null, crate: null, t: {}, moved: {} };
  window.CRATE_DATA = D;
  const listeners = new Set();
  const emit = () => listeners.forEach((f) => { try { f(); } catch (e) { console.warn(e); } });
  async function load(key, fn) { try { D[key] = await fn(); D.t[key] = Date.now(); D.t[key + 'Err'] = null; emit(); } catch (e) { D.t[key + 'Err'] = e.message; D.t[key + 'ErrAt'] = Date.now(); emit(); } }
  // prices: remember which way each one moved, so the number can flash when it changes
  const loadPrices = () => load('prices', async () => { const next = await L.prices(); const now = Date.now(); let n = 0; for (const k in next) { const a = D.prices[k], b = next[k]; if (a && b && a.usd !== b.usd) { D.moved[k] = { dir: b.usd > a.usd ? 'fu' : 'fd', at: now }; const up = b.usd > a.usd; setTimeout(() => window.CRATE3D && window.CRATE3D.tick && window.CRATE3D.tick(k, up), 140 * n++); } } return next; });
  const flash = (sym) => { const m = D.moved[sym]; return m && Date.now() - m.at < 1500 ? m.dir : ''; };
  const loadStats = () => load('stats', L.stats);
  const loadBadges = () => load('badges', L.badges);
  const loadExt = () => load('ext', L.mintExt);
  const loadRay = () => load('ray', L.rayMarkets);
  const loadLaunch = async () => { if (!C.ca) return; await load('mint', L.mintInfo); await load('pools', L.pools); await load('crate', L.cratePrice); };
  const loadLedger = () => load('ledger', () => L.ledger(80));
  loadPrices(); loadStats(); loadBadges(); loadExt(); loadRay(); loadLaunch(); loadLedger();
  setInterval(() => { if (!document.hidden) loadPrices(); }, 30000);
  setInterval(() => { if (!document.hidden) { loadStats(); loadExt(); } }, 120000);
  setInterval(() => { if (!document.hidden) loadRay(); }, 600000);
  setInterval(() => { if (!document.hidden) { loadLaunch(); loadLedger(); } }, 90000);
  const worth = () => S.reduce((a, s) => a + ((D.prices[s.sym] && D.prices[s.sym].coMcap) || 0), 0);
  const pool = (sym) => (D.pools && D.pools[sym]) || null;
  // fee math, from config: 1% per trade; Raydium keeps 16%; the locked LP earns 84%, harvested half stock (holders), half $CRATE (burned)
  const LPF = (C.feePct / 100) * (C.lpPct / 100), HOLD = LPF / 2;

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
    // o.cmp: a second series [[t, v]] drawn dashed on the same scale, rebased so both start at the same point
    let cv = null;
    if (o.cmp && o.cmp.length > 1) { let j = 0, last = null; const c0 = o.cmp[0][1]; cv = pts.map((p) => { while (j < o.cmp.length && o.cmp[j][0] <= p[0]) { last = o.cmp[j][1]; j++; } return last == null ? null : (last / c0) * pts[0][1]; }); }
    const W = 1000, Hh = 300, ys = pts.map((p) => p[1]), all = cv ? ys.concat(cv.filter((v) => v != null)) : ys, mn = Math.min(...all), mx = Math.max(...all), pad = (mx - mn) * 0.12 || mx * 0.01, lo = mn - pad, hi = mx + pad;
    const X = (i) => (i / (pts.length - 1)) * W, Y = (v) => Hh - ((v - lo) / (hi - lo)) * Hh;
    const d = pts.map((p, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('');
    const up = ys[ys.length - 1] >= ys[0], fmt = o.fmt || usd;
    const id = o.id || ''; const first = id && !drawn.has(id); if (id) drawn.add(id);
    const yMx = Math.max(...ys), yMn = Math.min(...ys), iMax = ys.indexOf(yMx), iMin = ys.indexOf(yMn);
    const cd2 = cv ? cv.map((v, i) => (v == null ? '' : (cv[i - 1] == null ? 'M' : 'L') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1))).join('') : '';
    const t0 = pts[0][0], t1 = pts[pts.length - 1][0], span = t1 - t0 || 1, fx = (t) => ((t - t0) / span) * W;
    const bands = o.sess && span / (pts.length - 1) <= 3600 ? sessions(t0, t1) : [];
    const sess = bands.map(([a, b]) => `<rect class="sess" x="${fx(a).toFixed(1)}" y="0" width="${Math.max(1, fx(b) - fx(a)).toFixed(1)}" height="${Hh}"/>`).join('');
    el.innerHTML = `<div class="bc ${up ? 'u' : 'd'}${first ? ' anim' : ''}"><svg viewBox="0 0 ${W} ${Hh}" preserveAspectRatio="none" aria-hidden="true">${sess}${[0.25, 0.5, 0.75].map((g) => `<line class="gl" x1="0" x2="${W}" y1="${Hh * g}" y2="${Hh * g}"/>`).join('')}${o.base != null ? `<line class="bl" x1="0" x2="${W}" y1="${Y(o.base).toFixed(1)}" y2="${Y(o.base).toFixed(1)}"/>` : ''}<path class="ar" d="${d}L${W} ${Hh}L0 ${Hh}Z"/>${cd2 ? `<path class="cmp" d="${cd2}"/>` : ''}<path class="ln" d="${d}" pathLength="1"/></svg>
      <span class="hl" style="left:${(iMax / (pts.length - 1)) * 100}%;top:${(Y(yMx) / Hh) * 100}%">${fmt(yMx)}</span><span class="hl lo" style="left:${(iMin / (pts.length - 1)) * 100}%;top:${(Y(yMn) / Hh) * 100}%">${fmt(yMn)}</span>${cv && o.cmpName ? `<span class="cmp-l">${o.cmpName}</span>` : ''}${bands.length ? '<span class="sess-l">Wall Street open</span>' : ''}
      <i class="cx"></i><i class="cd"></i><div class="tip"></div></div>`;
    const box = el.firstElementChild, cx = $('.cx', box), cd = $('.cd', box), tip = $('.tip', box);
    const at = (e) => { const r = box.getBoundingClientRect(); const f = Math.max(0, Math.min(1, ((e.touches ? e.touches[0].clientX : e.clientX) - r.left) / r.width)); const i = Math.round(f * (pts.length - 1)); const p = pts[i]; const x = (i / (pts.length - 1)) * 100, y = (Y(p[1]) / Hh) * 100; box.classList.add('hv'); cx.style.left = cd.style.left = x + '%'; cd.style.top = y + '%'; const ch = (p[1] / pts[0][1] - 1) * 100; const cc = cv && cv[i] != null ? (cv[i] / pts[0][1] - 1) * 100 : null; tip.innerHTML = `<b>${fmt(p[1])}</b><span class="${cls(ch)}">${pct(ch)}</span>${cc == null ? '' : `<span class="cmpt">${o.cmpShort || 'cmp'} <i class="${cls(cc)}">${pct(cc)}</i></span>`}<small>${new Date(p[0] * 1000).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small>`; const tw = tip.offsetWidth; tip.style.left = Math.min(r.width - tw / 2 - 2, Math.max(tw / 2 + 2, (x / 100) * r.width)) + 'px'; };
    box.addEventListener('pointermove', at); box.addEventListener('pointerleave', () => box.classList.remove('hv'));
  }
  // the twelve, equal weight: each stock's own price set to 100 at the start, then averaged hour by hour
  function raceCols(tf = '7d') {
    const series = S.map((s) => H(s.sym, tf)); if (series.some((p) => !p || p.length < 2)) return null;
    const t0 = Math.max(...series.map((p) => p[0][0]));
    const grid = [...new Set(series.flatMap((p) => p.map((x) => x[0])))].filter((t) => t >= t0).sort((a, b) => a - b);
    const cols = series.map((p) => { let j = 0, last = null; const vals = grid.map((t) => { while (j < p.length && p[j][0] <= t) { last = p[j][1]; j++; } return last; }); const b = vals[0]; return vals.map((v) => (v / b) * 100); });
    return { grid, cols };
  }
  function indexSeries(tf = '7d') {
    const rc = raceCols(tf); if (!rc) return null;
    return rc.grid.map((t, i) => [t, rc.cols.reduce((a, c) => a + c[i], 0) / rc.cols.length]);
  }
  // squarified treemap: items [{v}] sorted big to small -> rectangles in a w x h box
  function squarify(items, w, h) {
    const out = []; const total = items.reduce((a, b) => a + b.v, 0); if (!total || !w || !h) return out;
    let rest = items.map((it) => ({ ...it, a: (it.v * w * h) / total })); let rx = 0, ry = 0, rw = w, rh = h;
    while (rest.length) {
      const sd = Math.min(rw, rh); let row = [], worst = Infinity;
      for (const it of rest) { const cand = row.concat(it), sum = cand.reduce((a, b) => a + b.a, 0), mx = Math.max(...cand.map((c) => c.a)), mn = Math.min(...cand.map((c) => c.a)); const wst = Math.max((sd * sd * mx) / (sum * sum), (sum * sum) / (sd * sd * mn)); if (wst <= worst) { row = cand; worst = wst; } else break; }
      const sum = row.reduce((a, b) => a + b.a, 0);
      if (rw >= rh) { const cw = sum / rh; let cy = ry; row.forEach((c) => { const ch = c.a / cw; out.push({ ...c, x: rx, y: cy, w: cw, h: ch }); cy += ch; }); rx += cw; rw -= cw; }
      else { const ch = sum / rw; let cx = rx; row.forEach((c) => { const cw = c.a / ch; out.push({ ...c, x: cx, y: ry, w: cw, h: ch }); cx += cw; }); ry += ch; rh -= ch; }
      rest = rest.slice(row.length);
    }
    return out;
  }
  // a 24h move as a tile color: green up, orange-red down, stronger the bigger the move
  const fmtM = (x) => '$' + Math.round(x / 1e6) + 'M';
  const fmtK = (v) => (v >= 1e6 ? '$' + +(v / 1e6).toFixed(1) + 'M' : v >= 1e3 ? '$' + +(v / 1e3).toFixed(1) + 'K' : '$' + Math.round(v));
  const usd0 = (v) => (v == null || !isFinite(v) ? '—' : Math.abs(v) < 1e4 ? '$' + Math.round(v).toLocaleString('en-US') : usd(v));
  // which Raydium program a pool runs on, from its program id (the API's 'Standard' covers both CPMM and AMM v4)
  const rayKind = (t) => (t.prog === C.programs.cpmm ? 'CPMM' : t.type === 'Concentrated' ? 'CLMM' : t.prog === '675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8' ? 'AMM v4' : 'Standard');
  const plural = (n, more, w) => `${int(n)}${more ? '+' : ''} ${w}${n === 1 && !more ? '' : 's'}`;
  const heatBg = (c) => { if (c == null) return 'rgba(255,240,230,.05)'; const k = Math.min(1, Math.abs(c) / 7); return c >= 0 ? `rgba(61,220,151,${(0.1 + k * 0.5).toFixed(3)})` : `rgba(255,122,89,${(0.1 + k * 0.5).toFixed(3)})`; };
  // coins that ran on one piece: press figures with their dates and sources (checked 18 Dec 2026)
  const RUNS = [
    { t: '$MEME', s: 'Paired with AMC · Robinhood Chain', from: 3e6, v: 150e6, pre: '~', when: 'Within hours of launch, 3 Sep 2026. About $40M two days later.', what: 'A meme on one stock.', src: ['CryptoBriefing', 'https://cryptobriefing.com/amc-memecoin-drops-55-percent-24-hours/'] },
    { t: 'CASHCAT', s: 'Robinhood Chain', v: 156e6, when: '+2,158% in seven days, reported 23 Jul 2026.', what: 'A cat meme.', src: ['CryptoBriefing', 'https://cryptobriefing.com/memecoins-tokenized-stocks-price-impact/'] },
    { t: '$AI', s: 'Paired with NVDA · Robinhood Chain', v: 203e6, when: 'Market cap on 4 Sep 2026.', what: 'One coin, one stock.', src: ['Decrypt', 'https://decrypt.co/377463/crypto-meme-coin-stock-pairs-robinhood'] },
    { t: 'STONK', s: 'Paired with SPYx · Solana', v: 140e6, pre: '~', when: '6 Sep 2026, as StonkFun routed new coins through Raydium and Jupiter.', what: 'One stock, one launchpad.', src: ['The Block', 'https://www.theblock.co/news/defi/2026-09-06-stonk-surges-250-to-140-million-market-cap-as-stonkfun-pulls-volume-to-raydium-and-jupiter-413621'] }
  ];
  const poolsOpen = () => (D.pools ? Object.keys(D.pools).length : 0);
  const lockedCount = () => (D.pools ? Object.values(D.pools).filter((p) => p.locked != null && p.locked > 0.99).length : 0);

  // ================= today's crate as a picture: drawn in the browser from the prices on the page =================
  async function crateCard(mode) {
    const val = (s) => (mode === 'sol' ? (D.stats[s.sym] || {}).tokenMcap : (D.prices[s.sym] || {}).coMcap) || 0;
    const items = S.map((s) => ({ s, v: val(s) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
    if (items.length < S.length) return null;
    const W = 1200, Hc = 675, k = 2, cv = document.createElement('canvas'); cv.width = W * k; cv.height = Hc * k;
    const g = cv.getContext('2d'); g.scale(k, k);
    try { await Promise.all(['400 30px "Archivo Black"', '400 15px "Inter Display"', '500 15px "Inter Display"', '600 15px "Inter Display"'].map((f) => document.fonts.load(f))); } catch (e) {}
    // logos come through this site (/icons), so the canvas stays exportable; a logo that does not load becomes its letter tile
    const imgs = {};
    await Promise.all(items.map(({ s }) => new Promise((res) => { const ic = iconOf(s.sym); if (!ic) return res(); const im = new Image(); im.onload = () => { imgs[s.sym] = im; res(); }; im.onerror = () => res(); setTimeout(res, 4000); im.src = ic.local; })));
    const mark = await new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); setTimeout(() => res(null), 3000); im.src = '/assets/img/mark-white.svg'; });
    const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
    const fit = (txt, font, size, max) => { let z = size; do { g.font = font.replace('#', z); } while (g.measureText(txt).width > max && --z > 9); return z; };
    const TX = '#F7F1EC', MU = 'rgba(247,241,236,.56)', UP = '#5CF0AE', DN = '#FF8C70';
    g.fillStyle = '#0B0806'; g.fillRect(0, 0, W, Hc);
    g.fillStyle = '#FF5B1A'; g.fillRect(0, 0, W, 4);
    // header: the mark and the name on the left, what and when on the right
    g.fillStyle = '#FF5B1A'; rr(48, 38, 46, 46, 13); g.fill();
    if (mark) g.drawImage(mark, 60, 50, 22, 22);
    g.textBaseline = 'middle'; g.fillStyle = TX; g.font = '400 31px "Archivo Black"'; g.fillText('CRATE', 108, 62);
    const at = new Date(D.t.prices || Date.now());
    const when = at.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) + ' · ' + at.toISOString().slice(11, 16) + ' UTC';
    g.textAlign = 'right'; g.font = '600 18px "Inter Display"'; g.fillText(mode === 'sol' ? 'The twelve on Solana, last 24 hours' : 'Twelve AI giants, last 24 hours', W - 48, 52);
    g.font = '500 14px "Inter Display"'; g.fillStyle = MU; g.fillText(when + (mode === 'sol' ? ' · sized by value held on Solana' : ' · sized by company value'), W - 48, 76);
    g.textAlign = 'left';
    // the map
    const X0 = 48, Y0 = 108, MW = W - 96, MH = 480, gap = 3;
    squarify(items, MW, MH).forEach((r) => {
      const p = D.prices[r.s.sym] || {}, x = X0 + r.x + gap, y = Y0 + r.y + gap, w = r.w - gap * 2, h = r.h - gap * 2;
      g.save(); rr(x, y, w, h, 12); g.clip();
      g.fillStyle = '#18120E'; g.fillRect(x, y, w, h); g.fillStyle = heatBg(p.ch); g.fillRect(x, y, w, h);
      const sh = g.createLinearGradient(0, y, 0, y + h); sh.addColorStop(0, 'rgba(255,255,255,.06)'); sh.addColorStop(1, 'rgba(0,0,0,.18)'); g.fillStyle = sh; g.fillRect(x, y, w, h);
      const big = w > 200 && h > 170, mid = !big && w > 104 && h > 84, pad = big ? 18 : mid ? 12 : 8;
      const lg = big ? 44 : mid ? 28 : 0;
      if (lg) { const cx = x + pad + lg / 2, cy = y + pad + lg / 2; g.save(); g.beginPath(); g.arc(cx, cy, lg / 2, 0, Math.PI * 2); g.clip(); if (imgs[r.s.sym]) g.drawImage(imgs[r.s.sym], cx - lg / 2, cy - lg / 2, lg, lg); else { g.fillStyle = '#FF5B1A'; g.fillRect(cx - lg / 2, cy - lg / 2, lg, lg); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = `400 ${Math.round(lg / 3.4)}px "Archivo Black"`; g.fillText(r.s.sym.replace(/x$/, '').slice(0, 4), cx, cy + 1); g.textAlign = 'left'; } g.restore(); }
      const chs = pct(p.ch);
      g.textBaseline = 'alphabetic';
      if (big) {
        // bottom up: the move, the value (beside the move when both fit, else above it), the name, the ticker
        const vt = mode === 'sol' ? usd(r.v) + ' on Solana' : usd(p.coMcap);
        g.font = '600 22px "Inter Display"'; const pw = g.measureText(chs).width; g.font = '500 15px "Inter Display"'; const vw = g.measureText(vt).width;
        const side = pw + vw + 24 <= w - pad * 2, lift = side ? 0 : 24;
        g.font = '600 22px "Inter Display"'; g.fillStyle = p.ch >= 0 ? UP : DN; g.fillText(chs, x + pad, y + h - pad - 8);
        g.font = '500 15px "Inter Display"'; g.fillStyle = 'rgba(247,241,236,.7)';
        if (side) { g.textAlign = 'right'; g.fillText(vt, x + w - pad, y + h - pad - 10); g.textAlign = 'left'; } else g.fillText(vt, x + pad, y + h - pad - 38);
        g.fillText(r.s.co, x + pad, y + h - pad - 42 - lift);
        fit(r.s.sym, '400 #px "Archivo Black"', 34, w - pad * 2); g.fillStyle = TX; g.fillText(r.s.sym, x + pad, y + h - pad - 64 - lift);
      } else if (mid) {
        fit(r.s.sym, '400 #px "Archivo Black"', 19, w - pad * 2); g.fillStyle = TX; g.fillText(r.s.sym, x + pad, y + h - pad - 20);
        g.font = '600 14px "Inter Display"'; g.fillStyle = p.ch >= 0 ? UP : DN; g.fillText(chs, x + pad, y + h - pad);
      } else {
        g.textAlign = 'center'; fit(r.s.sym, '400 #px "Archivo Black"', 13, w - 10); g.fillStyle = TX; g.fillText(r.s.sym, x + w / 2, y + h / 2 - 1);
        g.font = '600 12px "Inter Display"'; g.fillStyle = p.ch >= 0 ? UP : DN; if (h > 40) g.fillText(chs, x + w / 2, y + h / 2 + 15); g.textAlign = 'left';
      }
      g.restore();
    });
    // footer: the count and the total, the line
    const up = S.filter((s) => (D.prices[s.sym] || {}).ch > 0).length, tot = mode === 'sol' ? items.reduce((a, b) => a + b.v, 0) : worth();
    g.textBaseline = 'middle'; g.font = '600 19px "Inter Display"'; g.fillStyle = TX;
    const t1 = `${up} of 12 up in 24h`; g.fillText(t1, 48, 625); const w1 = g.measureText(t1).width;
    g.fillStyle = MU; g.fillText(`  ·  ${mode === 'sol' ? usd(tot) + ' held on Solana' : 'together ' + usd(tot)}`, 48 + w1, 625);
    g.textAlign = 'right'; g.font = '400 19px "Archivo Black"'; g.fillStyle = TX; g.fillText("Don't pick the AI winner. Hold the crate.", W - 48, 625); g.textAlign = 'left';
    return { cv, up, tot };
  }
  async function shareCrate(mode) {
    const box = document.createElement('div'); box.className = 'picker';
    box.innerHTML = `<div class="picker-in share-in" role="dialog" aria-modal="true" aria-label="Share today's crate"><h3>Today's crate</h3><div class="sh-img"><span class="mu">Drawing the twelve…</span></div><div class="sh-b"><button class="btn w" data-dl disabled>Download PNG</button><button class="btn g" data-cp disabled>Copy image</button><a class="btn g" data-x target="_blank" rel="noopener">Post on X ↗</a></div><p class="note">Drawn in this browser from the live prices on the page. X attaches no picture by itself: download it, then add it to the post.</p><button class="x">Close</button></div>`;
    const back = document.activeElement, close = () => { box.remove(); document.removeEventListener('keydown', onKey); if (back && back.focus) back.focus(); }, onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey); box.addEventListener('click', (e) => { if (e.target === box || e.target.closest('.x')) close(); });
    document.body.appendChild(box); $('.x', box).focus();
    const out = await crateCard(mode).catch(() => null);
    if (!box.isConnected) return;
    if (!out) { $('.sh-img', box).innerHTML = '<span class="mu">Prices are still loading. Try again in a few seconds.</span>'; return; }
    const url = out.cv.toDataURL('image/png'), img = new Image(); img.src = url; img.alt = "Today's crate: the twelve AI giants, sized by value, colored by the last 24 hours"; $('.sh-img', box).replaceChildren(img);
    const name = 'crate-' + new Date(D.t.prices || Date.now()).toISOString().slice(0, 16).replace(/[T:]/g, '-') + '.png';
    const dl = $('[data-dl]', box); dl.disabled = false; dl.focus(); dl.onclick = () => { const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); toast('Saved ' + name); };
    const cp = $('[data-cp]', box);
    if (navigator.clipboard && window.ClipboardItem) { cp.disabled = false; cp.onclick = async () => { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': new Promise((res) => out.cv.toBlob(res, 'image/png')) })]); toast('Image copied'); } catch (e) { toast('This browser blocks copying images. Use Download.'); } }; } else cp.hidden = true;
    const text = `${out.up} of 12 AI giants up in the last 24 hours, ${mode === 'sol' ? usd(out.tot) + ' of them held on Solana' : 'together ' + usd(out.tot)}.\n\nOne coin holds all twelve: $CRATE\n${location.origin}`;
    $('[data-x]', box).href = 'https://x.com/intent/post?text=' + encodeURIComponent(text);
  }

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
  // ================= search: stocks, wallets, pages, docs sections and actions (/ or Ctrl/Cmd+K) =================
  const qi = $('#q'), sres = $('#sres');
  const ic = (t, c = 'k') => `<span class="tile s ${c}">${t}</span>`;
  const PAGES = [['/', 'Home', 'the crate live, the race, Raydium, fees'], ['/explore', 'The crate', 'all twelve, table and map'], ['/trade', 'Terminal', 'split buys and sells'], ['/payouts', 'Payouts', 'every round sent'], ['/payouts/mine', 'My payouts', 'any wallet'], ['/proof', 'Proof', 'live sources and the self-check'], ['/updates', 'Updates', 'what changed'], ['/docs', 'Docs', 'everything, numbered']];
  const ACTIONS = [['/proof?run=1', 'Run the self-check', 'tests every data path, nothing is sent', '✓'], ['/?share=1', "Share today's crate", 'a picture of the twelve to post', '↑'], ['/?race=1', 'Replay the race', 'the twelve re-ranked candle by candle', '▶']];
  const word = (h, low) => h.toLowerCase().includes(low);
  function palette(v) {
    const low = v.toLowerCase(), out = [];
    if (!v) {
      out.push('<div class="sgrp">Actions</div>'); ACTIONS.forEach(([h, t, d, g]) => out.push(`<a href="${h}">${ic(g, 'o')}<b>${t}</b><small>${d}</small></a>`));
      out.push('<div class="sgrp">Pages</div>'); PAGES.forEach(([h, t, d]) => out.push(`<a href="${h}">${ic(t[0])}<b>${t}</b><small>${d}</small></a>`));
      return out;
    }
    const acts = ACTIONS.filter(([, t, d]) => word(t + ' ' + d, low)), pages = PAGES.filter(([, t, d]) => word(t + ' ' + d, low)), docs = DOCSEC.filter(([id, t]) => word(t + ' ' + id, low)).slice(0, 5);
    if (acts.length) { out.push('<div class="sgrp">Actions</div>'); acts.forEach(([h, t, d, g]) => out.push(`<a href="${h}">${ic(g, 'o')}<b>${t}</b><small>${d}</small></a>`)); }
    if (pages.length) { out.push('<div class="sgrp">Pages</div>'); pages.forEach(([h, t, d]) => out.push(`<a href="${h}">${ic(t[0])}<b>${t}</b><small>${d}</small></a>`)); }
    if (docs.length) { out.push('<div class="sgrp">Docs</div>'); docs.forEach(([id, t]) => out.push(`<a href="/docs#${id}">${ic('§')}<b>${t}</b><small>docs</small></a>`)); }
    return out;
  }
  const hl = (d) => { const items = $$('a', sres); if (!items.length) return; let i = items.findIndex((a) => a.classList.contains('hl')); items.forEach((a) => a.classList.remove('hl')); i = (i + d + items.length) % items.length; items[i].classList.add('hl'); items[i].scrollIntoView({ block: 'nearest' }); };
  document.addEventListener('keydown', (e) => {
    if ((e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) && document.activeElement !== qi && !/input|textarea|select/i.test(document.activeElement.tagName)) { e.preventDefault(); qi.focus(); qi.dispatchEvent(new Event('input')); }
    if (e.key === 'Escape') { sres.hidden = true; qi.blur(); }
  });
  qi.addEventListener('focus', () => { if (!qi.value.trim()) qi.dispatchEvent(new Event('input')); });
  qi.addEventListener('input', () => {
    const v = qi.value.trim(); if (!v) { sres.innerHTML = palette('').join(''); sres.hidden = false; hl(1); return; }
    const low = v.toLowerCase(); const out = [];
    const isAddr = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(v);
    S.filter((s) => s.sym.toLowerCase().includes(low) || s.co.toLowerCase().includes(low) || s.tk.toLowerCase().includes(low) || s.mint === v).slice(0, 8)
      .forEach((s) => out.push(`<a href="/stock/${s.sym}">${tile(s.sym, 's')}<b>${s.sym}</b> ${s.co}<small>${D.prices[s.sym] ? usd(D.prices[s.sym].usd) : ''}</small></a>`));
    if ('crate'.includes(low) || v === C.ca) out.unshift(`<a href="/trade"><span class="tile s w">C</span><b>$CRATE</b> the coin<small>${C.ca ? 'Terminal' : 'CA at launch'}</small></a>`);
    if (isAddr && !S.some((s) => s.mint === v) && v !== C.ca) { out.push(`<a href="/payouts/mine?w=${v}"><span class="tile s k">W</span>Check this wallet<small>${short(v)}</small></a>`); out.push(`<a href="${C.links.solscan(v)}" target="_blank" rel="noopener"><span class="tile s k">↗</span>Open on Solscan<small>${short(v)}</small></a>`); }
    if (out.length) out.unshift('<div class="sgrp">The crate</div>');
    out.push(...palette(v));
    sres.innerHTML = out.join('') || '<div class="mu">Nothing in the crate matches.</div>'; sres.hidden = false; hl(1);
  });
  qi.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); hl(e.key === 'ArrowDown' ? 1 : -1); }
    if (e.key === 'Enter') { const a = $('a.hl', sres) || $('a', sres); if (a) { a.click(); sres.hidden = true; qi.value = ''; qi.blur(); } }
  });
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
      <div class="info"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 8h.01M11 12h1v5h1"/></svg><span>Your SOL is first converted to each stock. Up to 0.5% of a slice can stay in your wallet as that stock, and a first buy opens a token account per stock (about 0.0022 SOL rent each). The panel shows both before you sign.</span></div>
    </div>`;
  }
  function wireBuyPanel(root) {
    let side = 'buy', busy = false; // busy: an order is running; data refreshes must not re-enable the button
    const amt = $('[data-amt]', root), go = $('[data-go]', root), res = $('[data-res]', root);
    const drawSplit = () => {
      const ws = window.SPLIT.weights(D.pools, side);
      $('[data-split]', root).innerHTML = ws.map((w) => `<div class="row"><span>${w.sym}</span><span class="bar"><i style="width:${(w.w * 100).toFixed(1)}%"></i></span><span class="mu">${Math.round(w.w * 100)}%</span></div>`).join('');
      $('[data-unit]', root).textContent = side === 'buy' ? 'SOL' : 'CRATE';
      $('[data-pre]', root).hidden = side !== 'buy';
      go.textContent = !C.ca ? 'Trading opens at launch' : !sess ? 'Connect wallet' : side === 'buy' ? 'Buy $CRATE' : 'Sell $CRATE';
      go.disabled = !C.ca || busy;
    };
    $$('.tabs button', root).forEach((b) => b.addEventListener('click', () => { if (busy) return; side = b.dataset.side; $$('.tabs button', root).forEach((x) => x.classList.toggle('on', x === b)); amt.value = side === 'buy' ? '0.1' : '100000'; res.innerHTML = ''; drawSplit(); }));
    $$('[data-pre] button', root).forEach((b) => b.addEventListener('click', () => { amt.value = b.textContent; }));
    go.addEventListener('click', async () => {
      if (!C.ca) return;
      if (!sess) { await connect(); drawSplit(); return; }
      const v = Number(amt.value); if (!(v > 0)) return toast('Enter an amount');
      const SP = window.SPLIT, dec = (D.mint && D.mint.decimals) || 6, buy = side === 'buy';
      const row = (a, b = '', c = '') => `<div class="${c}"><span>${a}</span><span>${b}</span></div>`;
      const status = (t, c = 'st') => { const el = $('.st', res); if (el) el.outerHTML = row(t, '…', c); else res.insertAdjacentHTML('beforeend', row(t, '…', c)); };
      busy = true; go.disabled = true; res.innerHTML = row('Checking this wallet…', '…', 'st');
      try {
        // 1 · the wallet first: enough SOL, enough $CRATE, and the token accounts this order would open
        const pre = await SP.newAccounts(sess.address, SP.weights(D.pools, side), side);
        if (pre && !buy) { const have = pre.crate ? Number(pre.crate.raw) / 10 ** pre.crate.dec : 0; if (have < v) throw new Error(`This wallet holds ${have.toLocaleString('en-US', { maximumFractionDigits: 0 })} $CRATE.`); }
        const needSol = (buy ? v : 0) + (pre ? pre.rent : 0) + 0.01;
        if (pre && pre.sol < needSol) throw new Error(`This wallet has ${pre.sol.toFixed(4)} SOL. This order needs about ${needSol.toFixed(4)} SOL${buy ? `: ${v} for the order` : ''}${pre.n ? `, ${pre.rent.toFixed(4)} as rent for ${pre.n} new token accounts` : ''} and a little for network fees.`);
        // 2 · quotes: a pair Jupiter cannot quote is left out and named; the rest goes ahead
        status('Quoting every pair with Jupiter…');
        const plan = buy ? await SP.quoteBuy(v, D.pools) : await SP.quoteSell(Math.floor(v * 10 ** dec), D.pools);
        const left = (plan.skipped || []).slice();
        if (!plan.length) throw new Error('No pair can take this order right now' + (left.length ? ': ' + left.map((x) => `${x.sym} (${x.why})`).join(', ') : '') + '.');
        const total = buy ? plan.reduce((a, p) => a + p.outCrate, 0) / 10 ** dec : plan.reduce((a, p) => a + p.outSol, 0);
        res.innerHTML = plan.map((p) => row(p.sym, buy ? (p.outCrate / 10 ** dec).toLocaleString('en-US', { maximumFractionDigits: 0 }) + ' CRATE' : p.outSol.toFixed(4) + ' SOL')).join('') +
          left.map((x) => row(x.sym, 'left out: ' + esc(x.why), 'skip')).join('') +
          `<div class="tot"><b>You get about</b><b>${buy ? total.toLocaleString('en-US', { maximumFractionDigits: 0 }) + ' $CRATE' : total.toFixed(4) + ' SOL'}</b></div>` +
          (pre && pre.n ? row(`Opens ${pre.n} token account${pre.n === 1 ? '' : 's'} in your wallet`, `${pre.rent.toFixed(4)} SOL rent`, 'note') : '') + row('Building and simulating every transaction…', '…', 'st');
        // 3 · build and simulate: nothing is signed until every first leg passes
        const { txs, skipped } = await SP.build(plan, sess.address);
        skipped.forEach((x) => { const el = $$('div', res).find((d) => d.firstElementChild && d.firstElementChild.textContent === x.sym); if (el) el.outerHTML = row(x.sym, 'left out: ' + esc(x.why), 'skip'); });
        if (!txs.length) throw new Error('No transaction could be built. Nothing was sent.');
        const sim = await SP.simulate(txs); const bad = sim.filter((x) => x.err);
        if (bad.length) throw new Error(`${bad.length} of ${sim.length} transactions would fail: ${bad.map((x) => `${x.sym} (${x.why})`).join(', ')}. Nothing was sent.`);
        const later = txs.filter((t) => t.stage === 2).length;
        status(`${txs.length} transaction${txs.length === 1 ? '' : 's'} ready${later ? `, ${later} sent after their first leg lands` : ''}. Approve once in your wallet.`);
        // 4 · one approval, then send and confirm, pair by pair
        const out = []; const lineOf = (r) => { let i = out.indexOf(r); if (i < 0) { out.push(r); i = out.length - 1; res.insertAdjacentHTML('beforeend', `<div data-tx="${i}"><span></span><span></span></div>`); } return $(`[data-tx="${i}"]`, res); };
        const rows = await SP.send(sess, txs, (kind, r) => {
          const el = lineOf(r), leg = r.legs === 1 ? (r.stage === 1 ? ' · leg 1' : ' · leg 2') : '';
          el.className = kind === 'confirmed' ? 'ok' : kind === 'sent' ? '' : 'bad';
          el.firstElementChild.textContent = r.sym + leg + (kind === 'sent' ? ' · sent' : kind === 'confirmed' ? ' · confirmed ✓' : ' · ' + r.err);
          el.lastElementChild.innerHTML = r.sig ? `<a href="${C.links.tx(r.sig)}" target="_blank" rel="noopener">${short(r.sig)} ↗</a>` : '';
        });
        $('.st', res) && $('.st', res).remove();
        const pairs = [...new Set(rows.map((r) => r.sym))], through = pairs.filter((sym) => rows.filter((r) => r.sym === sym).every((r) => r.ok));
        res.insertAdjacentHTML('beforeend', `<div class="tot"><b>${through.length} of ${pairs.length} pairs went through</b><b>${through.length === pairs.length ? '✓' : 'see the lines above'}</b></div>`);
        toast(through.length === pairs.length ? 'Done' : `${pairs.length - through.length} pair${pairs.length - through.length === 1 ? '' : 's'} did not go through`);
        emit();
      } catch (e) { $('.st', res) && $('.st', res).remove(); res.insertAdjacentHTML('beforeend', `<div class="bad"><span>${esc(e.message)}</span><span></span></div>`); }
      busy = false; go.disabled = false;
    });
    drawSplit();
    return drawSplit;
  }
  const lockPill = (sym) => { const p = pool(sym); return !C.ca ? '<span class="pill">At launch</span>' : !p ? '<span class="pill">No pool yet</span>' : p.locked > 0.99 ? '<span class="pill ok">Locked</span>' : `<span class="pill or">${p.locked == null ? '—' : Math.round(p.locked * 100) + '% locked'}</span>`; };

  // ================= HOME =================
  const SLIDES = [
    { h: 'Every AI giant.<br>One crate.', p: 'One coin paired with twelve AI giants: Nvidia, Microsoft, Alphabet, Meta and eight more. Every pair is its own Raydium pool, locked forever.', a: [['/trade#buy', 'Buy $CRATE', 'w'], ['/explore', 'Explore the crate', 'g']] },
    { h: 'One buy.<br>Twelve pools.', p: 'Buy here and your SOL is cut into twelve slices. Each slice buys a real xStock, then swaps it into $CRATE through that stock\'s locked Raydium pool.', a: [['/trade', 'Open the terminal', 'w'], ['/docs#split-buys', 'How split buys work', 'g']] },
    { h: 'Paid in<br>AI stocks.', p: 'Every trade pays 1%. What the pools earn comes out half stock, half $CRATE: the stock goes to wallets holding 500,000+ $CRATE, the $CRATE is burned. Nothing to claim.', a: [['/payouts', 'See payouts', 'w'], ['/payouts/mine', 'Check my wallet', 'g']] },
    { h: 'Memes, priced<br>in stocks.', p: 'Raydium asked it on 17 Dec: pairing memes with tokenized stocks? Its CMO says those pairs took stock-token wallets from 400,000 to 1.9 million. CRATE pairs one coin with twelve.', a: [['/docs#raydium', 'Why Raydium', 'w'], ['/updates', 'Read the update', 'g']] }
  ];
  function home() {
    const my = viewSeq;
    mainEl.classList.add('rail'); rail.hidden = false;
    view.innerHTML = `<div class="page">
      <section class="hero">
        <div class="copy-l">
          <div class="dots" role="tablist" aria-label="Slides">${SLIDES.map((_, i) => `<button class="${i ? '' : 'on'}" data-sl="${i}" aria-label="Slide ${i + 1}"><i></i></button>`).join('')}</div>
          <div class="slides">${SLIDES.map((x, i) => `<div class="sl ${i ? '' : 'on'}"><h1>${x.h}</h1><p>${x.p}</p><div class="cta">${x.a.map(([h, t, c]) => `<a class="btn ${c} lg" href="${h}">${t}</a>`).join('')}</div></div>`).join('')}</div>
          ${C.ca ? `<div class="hca"><span class="k">CA</span><span class="mono full" title="${C.ca}">${C.ca}</span><span class="mono sh" title="${C.ca}">${short(C.ca, 6, 6)}</span><button class="cp" data-copy="${C.ca}" aria-label="Copy the contract address">Copy</button></div>` : ''}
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
        <div class="sec-h"><div><h2 class="h2">The crate, live</h2><p>Every tile is one of the twelve on Solana. Sized by value, colored by the last 24 hours.</p></div><div class="sh-act"><div class="tabs" data-hm><button class="on" data-m="co">Company value</button><button data-m="sol">On Solana</button></div><button class="btn g sq-t" data-share title="Save or post today's crate as a picture"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg><span>Share</span></button></div></div>
        <div class="heat card" data-k="heat"><div class="hm-empty mu">Reading prices from Jupiter…</div></div>
        <div class="hm-leg"><span>−7%</span><i></i><span>0</span><i class="u"></i><span>+7%</span><em data-k="hmsum"></em></div>
      </section>

      <section class="sec rv">
        <div class="sec-h"><div><h2 class="h2">The twelve pools</h2><p>One Raydium pool per AI giant, each one locked. Ranked by company value.</p></div><a href="/explore">View all →</a></div>
        <div class="grid4" data-k="cards"></div>
      </section>

      <section class="sec rv">
        <div class="sec-h"><div><h2 class="h2">Live on Solana today</h2><p><b class="big" data-k="onsol">—</b> of these twelve companies is held on Solana as xStocks right now. Read from Jupiter.</p></div><a href="/explore?view=holders">All holders →</a></div>
        <div class="cols3" data-k="today"></div>
      </section>

      <section class="sec rv">
        <div class="sec-h"><div><h2 class="h2">Already on Raydium</h2><p>Every Raydium pool that holds one of the twelve, read live from Raydium's API.</p></div><a href="/docs#raydium">Why Raydium →</a></div>
        <div class="raybox card">
          <div class="ray-l"><div class="lbl">In Raydium pools now</div><b class="big" data-k="rtvl">—</b>
            <div class="ray-k"><div><span>Pools</span><b data-k="rpools">—</b></div><div><span>Traded 24h</span><b data-k="rvol">—</b></div><div><span>CPMM pools</span><b data-k="rcp">—</b></div></div>
            <p class="note">Counted per stock, top 100 pools by liquidity each. A pool holding two of the twelve counts twice.</p><div class="ray-f" data-k="rfacts"></div></div>
          <div class="ray-r" data-k="rbars"><p class="mu">Reading Raydium…</p></div>
        </div>
      </section>

      <section class="sec rv">
        <div class="sec-h"><div><h2 class="h2">The twelve, together</h2><p>All twelve stocks at equal weight, each from its own token price on Solana. This is not the price of $CRATE.</p></div><a href="/explore">The crate →</a></div>
        <div class="idx card">
          <div class="ix-l"><div class="ixt"><div class="lbl" data-k="ixl">7 days, equal weight</div><div class="tabs sm" data-ixt>${['1d', '7d', '30d', '90d'].map((t) => `<button class="${t === '7d' ? 'on' : ''}" data-t="${t}">${t.toUpperCase()}</button>`).join('')}</div></div><b class="ixv" data-k="ixv">—</b><small class="mu" data-k="ixs">Reading candles from Jupiter…</small><div class="ixc" data-k="ixc"></div></div>
          <div class="ix-r"><div class="race-h"><span class="lbl">The race</span><small data-k="rdate"></small><button class="btn g race-b" data-replay disabled><svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M7 5v14l12-7z"/></svg><span>Replay</span></button></div><div class="ixrace" data-k="ixr"></div></div>
        </div>
      </section>

      <section class="sec rv">
        <div class="sec-h"><div><h2 class="h2">How the twelve move together</h2><p>Every pair of stocks, correlated candle by candle, and how much the twelve together swing next to each one. Computed in your browser from the same candles.</p></div><div class="tabs sm" data-lbt>${['7d', '30d', '90d'].map((t) => `<button class="${t === '30d' ? 'on' : ''}" data-t="${t}">${t.toUpperCase()}</button>`).join('')}</div></div>
        <div class="lab card">
          <div class="lab-l"><div class="lbl">Correlation of returns</div><div class="cm" data-k="cm"><div class="bc-empty">Reading candles…</div></div><div class="cm-leg"><span>−1</span><i></i><span>0</span><i class="p"></i><span>+1</span><em data-k="cmtip">Point at a square</em></div></div>
          <div class="lab-r"><div class="lbl">Typical daily swing</div><b class="big" data-k="lbv">—</b><p class="mu" data-k="lbs">The twelve together, next to the average stock on its own.</p><div class="vb" data-k="vb"></div><p class="note" data-k="lbn"></p></div>
        </div>
      </section>

      <section class="sec rv">
        <div class="sec-h"><div><h2 class="h2">How the crate works</h2><p>Four steps, all on chain. Every one is checked live in <a href="/proof">Proof</a>.</p></div><a href="/docs">Read the docs →</a></div>
        <div class="steps4">
          <a href="/docs#what" class="st tilt"><span class="n">01</span><div class="ico i1"><i class="coin"></i><i class="sh"></i></div><b>One coin</b><p>$CRATE: 1,000,000,000 supply, fixed. Mint and freeze authority removed at launch.</p></a>
          <a href="/docs#pairing" class="st tilt"><span class="n">02</span><div class="ico i2">${Array.from({ length: 12 }, (_, i) => `<i style="--a:${i * 30}deg"></i>`).join('')}<em></em></div><b>Twelve locked pools</b><p>One Raydium CPMM pool per stock. Its LP is locked forever with Raydium's Burn &amp; Earn.</p></a>
          <a href="/docs#fees" class="st tilt"><span class="n">03</span><div class="ico i3"><i></i><i></i><i></i><i></i></div><b>Half stock, half burn</b><p>Every trade pays 1%. Raydium keeps 16%. What the locked LP earns comes out half stock, half $CRATE.</p></a>
          <a href="/docs#payouts" class="st tilt"><span class="n">04</span><div class="ico i4"><i></i><i></i><i></i><i></i><i></i></div><b>Paid to holders</b><p>The stock half goes to wallets with 500,000+ $CRATE, by bag size. The $CRATE half is burned. Nothing to claim.</p></a>
        </div>
        <div class="fall card" data-k="fall">
          <div class="fl-h"><div><div class="lbl">Follow the fees</div><b>If <span data-k="flv">$100,000</span> trades through the twelve pools</b></div><input type="range" min="0" max="9" step="1" value="3" data-k="flr" aria-label="Volume through the twelve pools"></div>
          <div class="fl-row"><span class="fl-cap">Every trade pays 1%</span><div class="fl-bars"><div class="fb w" style="--f:1"><b data-f="fee">—</b><small>in fees</small></div></div></div>
          <div class="fl-drip"><i></i><i></i><i></i></div>
          <div class="fl-row"><span class="fl-cap">Raydium keeps 16%</span><div class="fl-bars"><div class="fb g" style="--f:.16"><b data-f="ray">—</b><small>Raydium</small></div><div class="fb d" style="--f:.84"><b data-f="lp">—</b><small>to the locked LP</small></div></div></div>
          <div class="fl-drip r"><i></i><i></i><i></i></div>
          <div class="fl-row"><span class="fl-cap">A claim comes out half and half</span><div class="fl-bars"><div class="fb e" style="--f:.16"></div><div class="fb w" style="--f:.42"><b data-f="stk">—</b><small>in the stocks, to holders</small></div><div class="fb o" style="--f:.42"><b data-f="brn">—</b><small>in $CRATE, burned</small><span class="embers"><i></i><i></i><i></i><i></i><i></i><i></i></span></div></div></div>
          <p class="note">A worked example, not a forecast: fees only exist when people trade.</p>
        </div>
      </section>

      <section class="sec rv">
        <div class="capex card ray">
          <div class="cx-l"><div class="lbl">Why Raydium</div><h2>Memes priced in stocks took stock-token wallets from <span class="or">400K to 1.9M</span>.</h2><p>Raydium's CMO Ben Ungvari to <a href="${C.refs.thestreet}" target="_blank" rel="noopener">TheStreet</a>, 17 Dec 2026: coins paired with tokenized stocks, sharing their fees in the stock, brought traders who never had a brokerage account. Raydium asked the same day: <a href="${C.refs.raydiumPost}" target="_blank" rel="noopener">pairing memes with tokenized stocks?</a> CRATE pairs one coin with twelve.</p></div>
          <div class="cx-r">${[['Stock-token wallets, before', 400, '400K'], ['Stock-token wallets, now', 1900, '1.9M']].map(([n, v, t]) => `<div class="cxb"><span>${n}</span><span class="bar"><i style="--w:${(v / 1900) * 100}%"></i></span><b>${t}</b></div>`).join('')}<p class="note" style="margin-top:12px">As Raydium's CMO told TheStreet. Wallets, not people.</p></div>
        </div>
        <div class="facts3">
          <div><b>$4B+ before the memes</b><span>Raydium's tokenized-stock volume passed $4 billion on 21 Aug. The first coin priced in a stock token launched on its LaunchLab on 1 Sep (<a href="${C.refs.thestreet}" target="_blank" rel="noopener">TheStreet</a>).</span></div>
          <div><b>Fees in the stock</b><span>When a coin is paired with a tokenized stock, part of its fees is paid out in that stock. CRATE does it in twelve pools at once.</span></div>
          <div><b>2.2M holders on Solana</b><span>Tokenized-equity holders on Solana: 850,000 on 20 Sep, 2.2 million on 25 Nov. Counted as wallets (<a href="${C.refs.thestreet}" target="_blank" rel="noopener">TheStreet</a>).</span></div>
        </div>
      </section>

      <section class="sec rv">
        <div class="sec-h"><div><h2 class="h2">They ran on one piece</h2><p>Memecoins riding tokenized stocks, as the press reported them. CRATE has every piece.</p></div></div>
        <div class="runs">${RUNS.map((r, i) => `<div class="run" style="--i:${i}"><div class="rn-t"><b>${r.t}</b><small>${r.s}</small></div><div class="rn-v">${r.from ? `<span class="rn-from">from ${fmtM(r.from)} at launch</span>` : ''}<b data-run="${i}">${r.pre || ''}${fmtM(r.v)}</b></div><p>${r.when}</p><div class="rn-f"><span>${r.what}</span><a href="${r.src[1]}" target="_blank" rel="noopener">${r.src[0]} ↗</a></div></div>`).join('')}</div>
        <div class="every card">
          <div class="ev-l"><div class="lbl">CRATE</div><h3>Every piece.</h3><p>One coin, twelve AI giants, twelve Raydium pools locked forever. Holders paid in the stocks, the rest burned.</p><a class="btn o" href="/proof">Check it on chain</a></div>
          <ul class="ev-r">${['Twelve AI stocks, not one', 'Twelve Raydium pools, LP locked forever', 'One buy splits into all twelve', 'Holders paid in the stocks', 'The $CRATE half burned', 'Every step readable on chain'].map((t, i) => `<li style="--i:${i}"><i></i>${t}</li>`).join('')}</ul>
        </div>
        <p class="note">Market caps as reported on those dates. CRATE is not affiliated with any of these coins, and their runs say nothing about $CRATE.</p>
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
        <div class="sec-h"><div><h2 class="h2">Inside the crate</h2><p>Chips, clouds and the apps on top. Each stock's Raydium approval is read on chain.</p></div><a href="/docs#accepted">What the approval means →</a></div>
        <div class="cols3" data-k="cols"></div>
        <div class="facts3">
          <div><b>Backed 1:1</b><span>Each one is an xStock by Backed: one token per real share, according to its issuer.</span></div>
          <div><b>On Solana since 2025</b><span>Launched 30 June 2025. $3B+ traded on chain and 57,000+ holders by 19 Jan 2026 (<a href="https://solana.com/news/case-study-xstocks" target="_blank" rel="noopener">Solana Foundation</a>).</span></div>
          <div><b>No pre-IPO tokens</b><span>OpenAI and Anthropic stay out: both warned in May 2026 that tokenized pre-IPO shares may be void (<a href="https://www.theblock.co/news/markets/2026-05-13-anthropic-openai-tokenized-prestocks-plunge-401088" target="_blank" rel="noopener">The Block</a>).</span></div>
        </div>
      </section>

      <div class="bigmq" aria-hidden="true"><div class="bm-track">${Array.from({ length: 2 }, () => ['Every AI giant', 'One crate', 'Twelve Raydium pools', 'Paid in the stocks', 'The rest burned'].map((t) => `<span>${t}</span><i></i>`).join('')).join('')}</div></div>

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
    $$('.hca [data-copy]', view).forEach((b) => b.addEventListener('click', () => copy(b.dataset.copy, 'Contract address copied')));
    const mountHero = () => window.CRATE3D && document.getElementById('hero3d') && window.CRATE3D.mount($('#hero3d'), { auto: true });
    if (window.CRATE3D) mountHero(); else addEventListener('crate3d-ready', mountHero, { once: true });
    // the carousel: real slides, real buttons, pauses on hover and when the tab is hidden
    let si = 0, hold = false;
    const show = (i) => { si = (i + SLIDES.length) % SLIDES.length; $$('.hero .sl').forEach((el, k) => el.classList.toggle('on', k === si)); $$('.hero .dots button').forEach((el, k) => { el.classList.toggle('on', k === si); el.classList.remove('run'); void el.offsetWidth; if (k === si) el.classList.add('run'); }); };
    $$('.hero .dots button').forEach((b) => b.addEventListener('click', () => { show(+b.dataset.sl); }));
    const hero = $('.hero'); hero.addEventListener('mouseenter', () => { hold = true; hero.classList.add('hold'); }); hero.addEventListener('mouseleave', () => { hold = false; hero.classList.remove('hold'); });
    show(0);
    const tick = setInterval(() => { if (viewSeq !== my) return clearInterval(tick); if (!hold && !document.hidden) show(si + 1); }, 7000);
    // heatmap: size by company value or by value on Solana; redraw when the box changes size
    let hm = 'co', ixT = '7d';
    $('[data-share]').addEventListener('click', () => shareCrate(hm));
    $$('[data-hm] button').forEach((b) => b.addEventListener('click', () => { hm = b.dataset.m; $$('[data-hm] button').forEach((x) => x.classList.toggle('on', x === b)); $('[data-k="heat"]').__k = ''; upd(); }));
    $$('[data-ixt] button').forEach((b) => b.addEventListener('click', () => { if (ixT === b.dataset.t) return; raceStop(); ixT = b.dataset.t; racer.want = !calm; $$('[data-ixt] button').forEach((x) => x.classList.toggle('on', x === b)); upd(); }));
    // how the twelve move together: correlation matrix and swings, for its own window
    let labT = '30d', labKey = '';
    $$('[data-lbt] button').forEach((b) => b.addEventListener('click', () => { labT = b.dataset.t; $$('[data-lbt] button').forEach((x) => x.classList.toggle('on', x === b)); labKey = ''; upd(); }));
    // the race: the twelve ranked by their move since the start of the window, replayed step by step from real candles
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const racer = { rows: null, key: '', rc: null, ix: null, mx: 1, i: 0, t: 0, playing: false, want: !calm, seen: false };
    const RH = 36, raceBtn = $('[data-replay]');
    const raceWhen = (t) => new Date(t * 1000).toLocaleString('en-GB', ixT === '30d' || ixT === '90d' ? { weekday: 'short', day: 'numeric', month: 'short' } : { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    function raceSet(i) {
      const ranked = S.map((x, k) => [x, racer.rc.cols[k][i] - 100]).sort((a, b) => b[1] - a[1]);
      ranked.forEach(([x, v], r) => { const a = racer.rows[x.sym]; a.style.setProperty('--y', r * RH + 'px'); a.classList.toggle('lead', r === 0); const bar = a.children[2].firstChild; bar.className = v >= 0 ? 'u' : 'd'; bar.style.setProperty('--w', Math.min(100, (Math.abs(v) / racer.mx) * 100) + '%'); const em = a.children[3]; em.textContent = pct(v); em.className = cls(v); });
    }
    function raceStop() {
      if (!racer.playing) return; clearTimeout(racer.t); racer.playing = false; const n = racer.rc.grid.length;
      raceSet(n - 1); $('[data-k="rdate"]').textContent = ''; $('.idx').classList.remove('racing'); raceBtn.lastChild.textContent = 'Replay'; raceBtn.querySelector('path').setAttribute('d', 'M7 5v14l12-7z');
      const box = $('[data-k="ixc"] .bc'); if (box) box.dispatchEvent(new PointerEvent('pointerleave'));
      const ixv = $('[data-k="ixv"]'), v = racer.ix[racer.ix.length - 1][1] - 100; ixv.textContent = (v >= 0 ? '+' : '') + v.toFixed(2) + '%'; ixv.className = 'ixv ' + cls(v);
    }
    function racePlay() {
      if (!racer.rc || racer.playing) return; const n = racer.rc.grid.length; if (n < 3) return;
      racer.playing = true; racer.i = 0; $('.idx').classList.add('racing'); raceBtn.lastChild.textContent = 'Stop'; raceBtn.querySelector('path').setAttribute('d', 'M7 7h10v10H7z');
      // about six seconds whatever the window: long windows skip candles, short ones slow down
      const stride = Math.max(1, Math.ceil(n / 80)), frames = Math.ceil((n - 1) / stride) + 1, step = Math.max(70, Math.min(240, 6000 / frames));
      const tick = () => {
        if (!racer.playing || !raceBtn.isConnected) return;
        const i = racer.i; raceSet(i); $('[data-k="rdate"]').textContent = raceWhen(racer.rc.grid[i]);
        const box = $('[data-k="ixc"] .bc'); if (box) { const r = box.getBoundingClientRect(); box.dispatchEvent(new PointerEvent('pointermove', { clientX: r.left + (i / (n - 1)) * r.width, clientY: r.top + 6 })); }
        const ixv = $('[data-k="ixv"]'), v = racer.ix[i][1] - 100; ixv.textContent = (v >= 0 ? '+' : '') + v.toFixed(2) + '%'; ixv.className = 'ixv ' + cls(v);
        if (i >= n - 1) { racer.t = setTimeout(raceStop, 1200); return; } racer.i = Math.min(n - 1, i + stride); racer.t = setTimeout(tick, step);
      };
      tick();
    }
    raceBtn.addEventListener('click', () => (racer.playing ? raceStop() : racePlay()));
    // palette actions land here as ?share=1 or ?race=1
    { const q = new URLSearchParams(location.search), mySeq = viewSeq;
      if (q.has('share') || q.has('race')) history.replaceState({}, '', '/');
      if (q.has('race')) setTimeout(() => { if (viewSeq !== mySeq) return; racer.want = true; $('.idx').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' }); }, 300);
      if (q.has('share')) { const t0 = Date.now(); const wait = () => { if (viewSeq !== mySeq) return; if (S.every((x) => D.prices[x.sym] && D.prices[x.sym].coMcap)) shareCrate(hm); else if (Date.now() - t0 < 10000) setTimeout(wait, 400); else shareCrate(hm); }; setTimeout(wait, 300); } }
    const raceIO = new IntersectionObserver((es) => es.forEach((e) => { if (!raceBtn.isConnected) return raceIO.disconnect(); racer.seen = e.isIntersecting; if (e.isIntersecting && racer.want) upd(); }), { threshold: 0.35 });
    raceIO.observe($('[data-k="ixr"]'));
    const heatEl = $('[data-k="heat"]'); let hmW = 0;
    const ro = new ResizeObserver(() => { if (viewSeq !== my) return ro.disconnect(); if (heatEl.clientWidth !== hmW) { hmW = heatEl.clientWidth; heatEl.__k = ''; upd(); } }); ro.observe(heatEl);
    // follow the fees: a volume slider (log scale, $10K to $10M) and the split it makes
    const fall = $('[data-k="fall"]'), flr = $('[data-k="flr"]');
    const FLV = [1e4, 2.5e4, 5e4, 1e5, 2.5e5, 5e5, 1e6, 2.5e6, 5e6, 1e7];
    const flUpd = () => { const r = FLV[+flr.value] || 1e5, fee = r * C.feePct / 100, lp = fee * C.lpPct / 100; $('[data-k="flv"]').textContent = fmtK(r); const set = (k, x) => { $(`[data-f="${k}"]`, fall).textContent = usd(x); }; set('fee', fee); set('ray', fee - lp); set('lp', lp); set('stk', lp / 2); set('brn', lp / 2); };
    flr.addEventListener('input', flUpd); flUpd();
    // runners: the numbers roll up the first time the cards come into view
    const runIO = new IntersectionObserver((es) => es.forEach((e) => { if (!e.isIntersecting) return; runIO.disconnect(); $$('[data-run]', view).forEach((el) => { const r = RUNS[+el.dataset.run]; el.dataset.v = r.from || 0; count(el, r.v, (x) => (r.pre || '') + fmtM(x)); }); }), { rootMargin: '0px 0px -10% 0px' });
    const runsEl = $('.runs', view); if (runsEl) runIO.observe(runsEl);

    function upd() {
      const w = worth(); count($('[data-k="worth"]'), w || null, usd);
      // the crate, live: treemap of the twelve
      { const el = heatEl, W = el.clientWidth, Hh = el.clientHeight; const val = (s) => (hm === 'co' ? (D.prices[s.sym] || {}).coMcap : (D.stats[s.sym] || {}).tokenMcap) || 0;
        const items = S.map((s) => ({ s, v: val(s) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
        if (items.length === S.length && W > 0) {
          const key = hm + ':' + W + ':' + items.map((x) => x.s.sym + Math.round(x.v / 1e6)).join(',') + ':' + items.map((x) => ((D.prices[x.s.sym] || {}).ch || 0).toFixed(2)).join(',');
          if (el.__k !== key) {
            const first = !el.__k; el.__k = key;
            el.innerHTML = squarify(items, W, Hh).map((r, i) => { const p = D.prices[r.s.sym] || {}; const big = r.w > 150 && r.h > 158, mid = !big && r.w > 92 && r.h > 62, logo = big || (mid && r.h > 96); return `<a href="/stock/${r.s.sym}" class="hm${big ? ' big' : mid ? ' mid' : ''}${first ? ' in' : ''}" style="left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px;--hb:${heatBg(p.ch)};--i:${i}"><span class="hm-in">${logo ? tile(r.s.sym, big ? '' : 's') : ''}<b>${r.s.sym}</b>${big ? `<small>${r.s.co}</small>` : ''}<em class="${cls(p.ch)} ${flash(r.s.sym)}">${pct(p.ch)}</em>${big ? `<span class="hm-v">${hm === 'co' ? usd(p.coMcap) : usd(r.v) + ' on Solana'}</span>` : ''}</span></a>`; }).join('');
          }
          const up = S.filter((s) => (D.prices[s.sym] || {}).ch > 0).length; $('[data-k="hmsum"]').textContent = `${up} of 12 up in 24h · ${hm === 'co' ? 'together ' + usd(worth()) : usd(items.reduce((a, b) => a + b.v, 0)) + ' on Solana'}`;
        } }
      // already on Raydium: every pool holding one of the twelve
      { const r = D.ray; if (r && Object.keys(r).length) {
          const tvl = S.reduce((a, s) => a + ((r[s.sym] || {}).tvl || 0), 0), pools = S.reduce((a, s) => a + ((r[s.sym] || {}).pools || 0), 0), more = S.some((s) => (r[s.sym] || {}).more), vol = S.reduce((a, s) => a + ((r[s.sym] || {}).vol24 || 0), 0), cp = S.reduce((a, s) => a + ((r[s.sym] || {}).cpmm || 0), 0);
          count($('[data-k="rtvl"]'), tvl, usd); $('[data-k="rpools"]').textContent = int(pools) + (more ? '+' : ''); count($('[data-k="rvol"]'), vol, usd); $('[data-k="rcp"]').textContent = int(cp) + (more ? '+' : '');
          const rows = [...S].filter((s) => r[s.sym]).sort((a, b) => r[b.sym].tvl - r[a.sym].tvl); const mx = Math.max(1, ...rows.map((s) => r[s.sym].tvl));
          const el = $('[data-k="rbars"]'), key = rows.map((s) => s.sym + Math.round(r[s.sym].tvl)).join(',');
          { const tops = rows.map((s) => r[s.sym].top).filter(Boolean).sort((a, b) => b.tvl - a.tvl), big = tops[0], busy = [...rows].sort((a, b) => (r[b.sym].vol24 || 0) - (r[a.sym].vol24 || 0))[0];
            $('[data-k="rfacts"]').innerHTML = (big ? `<div><span>Biggest pool</span><a href="${C.links.solscan(big.id)}" target="_blank" rel="noopener">${esc(big.pair)} ↗</a><small>${rayKind(big)} · ${usd0(big.tvl)} in it</small></div>` : '') +
              (busy && r[busy.sym].vol24 ? `<div><span>Busiest today</span><a href="/stock/${busy.sym}">${busy.sym}</a><small>${usd0(r[busy.sym].vol24)} traded in 24h</small></div>` : '') +
              `<div><span>${C.ca ? 'CRATE pools' : 'At launch'}</span><b>${C.ca ? poolsOpen() + ' / 12 open' : '+12 CPMM pools'}</b><small>CRATE against each stock, LP locked</small></div>`; }
          if (el.__k !== key) { el.__k = key; el.innerHTML = rows.map((s, i) => { const x = r[s.sym]; return `<a href="/stock/${s.sym}" class="rb" style="--i:${i}">${tile(s.sym, 's')}<b>${s.sym}</b><span class="bar"><i style="--w:${Math.max(1.5, (x.tvl / mx) * 100)}%"></i></span><em>${usd0(x.tvl)}</em><small>${plural(x.pools, x.more, 'pool')} · ${x.vol24 ? usd0(x.vol24) + ' traded 24h' : 'no trades in 24h'}</small></a>`; }).join(''); }
        } else if (D.t.rayErr) $('[data-k="rbars"]').innerHTML = '<p class="mu">Raydium did not answer. Trying again in a few minutes.</p>'; }
      $('[data-k="pools"]').textContent = C.ca ? poolsOpen() + ' / 12' : '12';
      $('[data-k="locked"]').textContent = C.ca ? lockedCount() + ' / 12' : 'At launch';
      const tk = S.map((s) => { const p = D.prices[s.sym]; return `<a href="/stock/${s.sym}">${tile(s.sym, 's')}${s.sym} <b class="${flash(s.sym)}">${p ? usd(p.usd) : '—'}</b> <span class="${cls(p && p.ch)}">${p ? pct(p.ch) : '—'}</span></a>`; }).join('');
      $('[data-k="ticker"]').innerHTML = tk + tk;
      const by = [...S].sort((a, b) => ((D.prices[b.sym] || {}).coMcap || 0) - ((D.prices[a.sym] || {}).coMcap || 0));
      const cards = $('[data-k="cards"]');
      cards.innerHTML = by.slice(0, 8).map((s, i) => {
        const p = D.prices[s.sym] || {}; const pl = pool(s.sym);
        return `<a class="pc tilt" style="--i:${i}" href="/stock/${s.sym}"><div class="t">${tile(s.sym)}<div><b>${s.sym}</b><small>${s.co} · ${catOf(s.sym)}</small></div><div class="px"><b class="${flash(s.sym)}">${usd(p.usd)}</b><small class="${cls(p.ch)}">${pct(p.ch)}</small></div></div>
          <div class="kv"><div><span>Company</span><b>${usd(p.coMcap)}</b></div><div><span>Pool</span><b>${pl ? usd(pl.tvl) : '—'}</b></div><div><span>Fees 30d</span><b>${pl ? usd(pl.fees30) : '—'}</b></div><div><span>Holders</span><b>${D.stats[s.sym] ? int(D.stats[s.sym].holders) : '—'}</b></div></div>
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
      [...S].sort((a, b) => ((D.prices[b.sym] || {}).coMcap || 0) - ((D.prices[a.sym] || {}).coMcap || 0)).forEach((x) => needHist(x.sym, ixT));
      const got = S.filter((x) => H(x.sym, ixT)).length;
      const ixWord = { '1d': ['1 day', 'a day'], '7d': ['7 days', 'a week'], '30d': ['30 days', 'a month'], '90d': ['90 days', '3 months'] }[ixT];
      $('[data-k="ixl"]').textContent = ixWord[0] + ', equal weight';
      if (got < 12) { $('[data-k="ixs"]').textContent = `Reading candles from Jupiter · ${got} of 12`; if (!indexSeries(ixT)) { $('[data-k="ixv"]').textContent = '—'; const ixc = $('[data-k="ixc"]'); if (ixc.__k && !ixc.__k.startsWith(ixT)) { ixc.__k = ''; ixc.innerHTML = '<div class="bc-empty">Reading candles…</div>'; } } }
      const ix = indexSeries(ixT);
      if (ix) {
        const v = ix[ix.length - 1][1] - 100; const ixv = $('[data-k="ixv"]'); if (!racer.playing) { count(ixv, v, (n) => (n >= 0 ? '+' : '') + n.toFixed(2) + '%'); ixv.className = 'ixv ' + cls(v); }
        $('[data-k="ixs"]').textContent = `If $1,200 had been split $100 per stock ${ixWord[1]} ago, it would be worth ${usd(1200 * (1 + v / 100))} now.`;
        const ixc = $('[data-k="ixc"]'), key = ixT + ':' + ix.length + ':' + ix[ix.length - 1][0]; if (ixc.__k !== key) { ixc.__k = key; bigChart(ixc, ix, { id: 'ix' + ixT, base: 100, fmt: (n) => n.toFixed(2), sess: true }); }
        const rkey = ixT + ':' + ix.length + ':' + ix[ix.length - 1][0];
        if (racer.key !== rkey && !racer.playing) {
          racer.key = rkey; racer.rc = raceCols(ixT); racer.ix = ix; racer.mx = Math.max(0.5, ...racer.rc.cols.flat().map((x) => Math.abs(x - 100)));
          const el = $('[data-k="ixr"]');
          if (!racer.rows) { el.innerHTML = S.map((x) => `<a href="/stock/${x.sym}" data-s="${x.sym}">${tile(x.sym, 's')}<b>${x.sym}</b><span class="lane"><i></i></span><em></em></a>`).join(''); racer.rows = Object.fromEntries($$('a', el).map((a) => [a.dataset.s, a])); }
          raceSet(racer.rc.grid.length - 1); raceBtn.disabled = racer.rc.grid.length < 3;
        }
        if (racer.want && racer.seen && racer.rc && !racer.playing && racer.key.startsWith(ixT + ':')) { racer.want = false; racePlay(); }
      }
      // how the twelve move together
      S.forEach((x) => needHist(x.sym, labT));
      { const rc = raceCols(labT), cmEl = $('[data-k="cm"]');
        if (!rc) { if (labKey) { labKey = ''; cmEl.innerHTML = '<div class="bc-empty">Reading candles…</div>'; } }
        else if (labKey !== labT + ':' + rc.grid.length + ':' + rc.grid[rc.grid.length - 1]) {
          labKey = labT + ':' + rc.grid.length + ':' + rc.grid[rc.grid.length - 1];
          const ret = rc.cols.map((c) => c.slice(1).map((v, k) => v / c[k] - 1));
          const ixr = ret[0].map((_, k) => ret.reduce((a, r) => a + r[k], 0) / ret.length); // the equal-weight crate's own return each candle
          const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((v) => (v - m) ** 2))); };
          const corr = (a, b) => { const ma = mean(a), mb = mean(b); let n = 0, da = 0, db = 0; for (let k = 0; k < a.length; k++) { n += (a[k] - ma) * (b[k] - mb); da += (a[k] - ma) ** 2; db += (b[k] - mb) ** 2; } return da && db ? n / Math.sqrt(da * db) : 0; };
          const M = ret.map((a) => ret.map((b) => corr(a, b)));
          const step = (rc.grid[rc.grid.length - 1] - rc.grid[0]) / (rc.grid.length - 1) || 3600, perDay = Math.sqrt(86400 / step);
          const vol = ret.map((a) => sd(a) * perDay * 100), volIx = sd(ixr) * perDay * 100, avgVol = mean(vol);
          const off = []; M.forEach((r, a) => r.forEach((v, b) => { if (b > a) off.push(v); }));
          // the matrix: rows and columns in the order of the three groups
          const order = [...CAT.Chips, ...CAT.Cloud, ...CAT.Apps].map((sym) => S.findIndex((x) => x.sym === sym));
          const cc = (v) => v >= 0 ? `rgba(255,91,26,${(0.08 + v * 0.82).toFixed(3)})` : `rgba(122,167,255,${(0.08 + -v * 0.7).toFixed(3)})`;
          cmEl.innerHTML = `<div class="cm-g">${order.map((a, ri) => `<span class="cm-r">${S[a].sym.replace(/x$/, '')}</span>` + order.map((b, ci) => `<i data-a="${a}" data-b="${b}" style="--c:${cc(M[a][b])};--d:${(ri + ci) * 22}ms"${a === b ? ' class="dg"' : ''}></i>`).join('')).join('')}<span></span>${order.map((b) => `<span class="cm-c">${S[b].sym.replace(/x$/, '')}</span>`).join('')}</div>`;
          const tip = $('[data-k="cmtip"]');
          cmEl.onpointerover = (e) => { const c = e.target.closest('i[data-a]'); if (!c) return; const a = +c.dataset.a, b = +c.dataset.b; $$('i.hl', cmEl).forEach((x) => x.classList.remove('hl')); $$(`i[data-a="${a}"],i[data-b="${b}"]`, cmEl).forEach((x) => x.classList.add('hl')); tip.innerHTML = a === b ? `${S[a].sym} with itself: 1.00` : `${S[a].sym} · ${S[b].sym}: <b>${M[a][b].toFixed(2)}</b>`; };
          cmEl.onpointerleave = () => { $$('i.hl', cmEl).forEach((x) => x.classList.remove('hl')); tip.textContent = `Average of every pair: ${mean(off).toFixed(2)}`; };
          tip.textContent = `Average of every pair: ${mean(off).toFixed(2)}`;
          // the swings
          const less = avgVol > 0 ? (1 - volIx / avgVol) * 100 : 0;
          count($('[data-k="lbv"]'), volIx, (n) => '±' + n.toFixed(2) + '%');
          $('[data-k="lbs"]').innerHTML = `The twelve together, against <b>±${avgVol.toFixed(2)}%</b> for the average stock on its own: <b class="up">${less.toFixed(0)}% calmer</b> over ${{ '7d': '7 days', '30d': '30 days', '90d': '90 days' }[labT]}.`;
          const mx = Math.max(volIx, ...vol) || 1, rows = [{ sym: 'CRATE', v: volIx, me: true }].concat(S.map((x, k) => ({ sym: x.sym, v: vol[k] })).sort((p, q) => q.v - p.v));
          $('[data-k="vb"]').innerHTML = rows.map((r, k) => `<div class="${r.me ? 'me' : ''}" style="--i:${k}">${r.me ? '<span class="tile s cr">C</span>' : tile(r.sym, 's')}<b>${r.me ? 'The twelve' : r.sym}</b><span class="lane"><i style="--w:${(r.v / mx) * 100}%"></i></span><em>±${r.v.toFixed(2)}%</em></div>`).join('') + `<span class="vb-avg" style="left:calc(var(--vbx) + (100% - var(--vbx) - var(--vbr)) * ${(avgVol / mx).toFixed(4)})" title="The average stock"></span>`;
          $('[data-k="lbn"]').textContent = `Standard deviation of each ${step >= 86400 ? 'daily' : step >= 14400 ? '4-hour' : 'hourly'} return, scaled to one day; ${rc.grid.length} candles each. The past says nothing certain about the next ${{ '7d': 'week', '30d': 'month', '90d': 'quarter' }[labT]}.`;
        } }
      // live on solana today
      const st = D.stats; const has = Object.keys(st).length > 0;
      count($('[data-k="onsol"]'), has ? S.reduce((a, s) => a + ((st[s.sym] && st[s.sym].tokenMcap) || 0), 0) : null, usd);
      const col = (title, unit, key, fmt, sub) => { const list = [...S].filter((s) => st[s.sym] && st[s.sym][key] != null).sort((a, b) => Math.abs(st[b.sym][key]) - Math.abs(st[a.sym][key])).slice(0, 4); const mx = Math.max(1e-9, ...list.map((s) => Math.abs(st[s.sym][key]))); return `<div class="colc live"><h4><span>${title}</span><span>${unit}</span></h4>${list.length ? list.map((s) => { const v = st[s.sym][key]; return `<a href="/stock/${s.sym}">${tile(s.sym)}<div style="flex:1;min-width:0"><b>${s.sym}</b><small>${sub(s)}</small><span class="mbar"><i style="--w:${(Math.abs(v) / mx) * 100}%" class="${v < 0 ? 'd' : ''}"></i></span></div><em class="${key === 'ch1h' ? cls(v) : ''}">${fmt(v)}</em></a>`; }).join('') : '<p class="mu" style="padding:8px 6px">—</p>'}</div>`; };
      $('[data-k="today"]').innerHTML = col('Most traded', '24h', 'vol', (v) => usd(v), (s) => int(st[s.sym].traders) + ' traders') + col('Most holders', 'wallets', 'holders', (v) => int(v), (s) => { const c = st[s.sym].holderChange; return c == null ? 'holders' : (c >= 0 ? '+' : '') + int(c) + ' today'; }) + col('Biggest moves', '1h', 'ch1h', (v) => pct(v), (s) => s.co);
      // launch tracker: each step reads its own state
      const ext = D.ext, nb = D.badges ? Object.values(D.badges).filter(Boolean).length : null, np = ext && Object.keys(ext).length ? S.filter((s) => ext[s.sym] && ext[s.sym].paused === false).length : null;
      const mi = D.mint, pools = D.pools ? Object.values(D.pools) : [];
      const steps = [
        ['Stocks accepted by Raydium CPMM', nb == null ? '…' : nb + ' / 12', nb === 12],
        ['Issuers trading, not paused', np == null ? '…' : np + ' / 12', np === 12],
        ['$CRATE created, supply fixed', !C.ca ? 'At launch' : !mi ? '…' : !mi.mintAuthority && !mi.freezeAuthority ? 'Fixed' : 'Authority set', !!(C.ca && mi && !mi.mintAuthority && !mi.freezeAuthority)],
        ['Twelve Raydium pools opened', C.ca ? poolsOpen() + ' / 12' : 'At launch', C.ca && poolsOpen() === 12],
        ['LP locked with Burn & Earn', C.ca ? lockedCount() + ' / 12' : 'At launch', C.ca && lockedCount() === 12],
        ['1% fee on every pool', C.ca ? pools.filter((p) => p.feePct === 1).length + ' / 12' : 'At launch', C.ca && pools.filter((p) => p.feePct === 1).length === 12],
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
      map: { label: 'Map', cols: [] },
      pools: { label: 'Pools', cols: [['badge', 'Raydium CPMM', (s) => { const bd = D.badges ? D.badges[s.sym] : null; return bd == null ? '<span class="pill">…</span>' : bd ? '<span class="pill ok">✓ accepted</span>' : '<span class="pill or">not yet</span>'; }], ['paused', 'Issuer', (s) => { const e = D.ext && D.ext[s.sym]; return !e ? '<span class="pill">…</span>' : e.paused ? '<span class="pill or">paused</span>' : '<span class="pill ok">trading</span>'; }], ['ray', 'On Raydium today', (s) => { const r = D.ray && D.ray[s.sym]; return r ? `${usd(r.tvl)}<small class="mu" style="display:block">${r.pools}${r.more ? '+' : ''} pools</small>` : '—'; }], ['tvl', 'CRATE pool', (s) => (pool(s.sym) ? usd(pool(s.sym).tvl) : C.ca ? '—' : 'At launch')], ['lk', 'LP locked', (s) => (C.ca ? (pool(s.sym) && pool(s.sym).locked != null ? Math.round(pool(s.sym).locked * 100) + '%' : '—') : 'At launch')], ['fees', 'LP fees 24h', (s) => (pool(s.sym) ? usd(pool(s.sym).fees24) : '—')]] }
    };
    view.innerHTML = `<div class="page">
      <div class="sec-h" style="margin-top:6px"><div><h1 class="h1">The crate</h1><p class="lead" style="margin-top:6px">Twelve AI giants, each a tokenized share (xStock by Backed, backed 1:1) and each paired with $CRATE in its own locked Raydium pool. Click a row for its page.</p></div></div>
      <div class="stats s5" style="margin-top:14px"><div><span class="lbl">Companies worth</span><b data-k="worth">—</b></div><div><span class="lbl">On Solana</span><b data-k="onsol">—</b></div><div><span class="lbl">Holders · all 12</span><b data-k="holders">—</b></div><div><span class="lbl">Volume 24h</span><b data-k="vol">—</b></div><div><span class="lbl">Raydium approvals</span><b data-k="badges">—</b></div></div>
      <div class="exbar"><div class="tabs" data-cat>${['All', ...Object.keys(CAT)].map((k) => `<button class="${k === cat ? 'on' : ''}" data-c="${k}">${k}</button>`).join('')}</div><div class="tabs" data-vw>${Object.entries(VIEWS).map(([k, v]) => `<button class="${k === vw ? 'on' : ''}" data-v="${k}">${v.label}</button>`).join('')}</div><input placeholder="Filter by name or ticker" data-f></div>
      <div class="xm-bar" data-xmb hidden><div class="tabs sm" data-xm>${[['co', 'Company value'], ['onsol', 'On Solana'], ['holders', 'Holders'], ['vol', 'Volume 24h']].map(([k, t], i) => `<button class="${i ? '' : 'on'}" data-m="${k}">${t}</button>`).join('')}</div><span class="mu" data-k="xms"></span></div>
      <div class="heat card xmap" data-k="xmap" hidden></div>
      <div class="card scrollx" data-k="xtbl"><table class="tbl"><thead data-k="head"></thead><tbody data-k="rows"></tbody></table></div>
      <p class="note">Prices, moves and company values: Jupiter. Holders, traders, volume, liquidity and organic score: Jupiter token stats (holders are summed per stock; one wallet can hold several). Raydium approvals and issuer status: read from Solana. Raydium pools: Raydium's API (the CRATE pools once $CRATE is live).</p>
    </div>`;
    $$('[data-cat] button').forEach((b) => b.addEventListener('click', () => { cat = b.dataset.c; $$('[data-cat] button').forEach((x) => x.classList.toggle('on', x === b)); upd(); }));
    let xm = 'co';
    $$('[data-xm] button').forEach((b) => b.addEventListener('click', () => { xm = b.dataset.m; $$('[data-xm] button').forEach((x) => x.classList.toggle('on', x === b)); $('[data-k="xmap"]').__k = ''; upd(); }));
    $$('[data-vw] button').forEach((b) => b.addEventListener('click', () => { vw = b.dataset.v; sortK = !VIEWS[vw].cols.length ? 'co' : VIEWS[vw].cols[0][0] === 'usd' ? 'co' : VIEWS[vw].cols[0][0]; dir = -1; $$('[data-vw] button').forEach((x) => x.classList.toggle('on', x === b)); history.replaceState({}, '', '/explore?view=' + vw + (cat !== 'All' ? '&cat=' + cat : '')); head(); upd(); }));
    $('[data-f]').addEventListener('input', (e) => { filt = e.target.value.toLowerCase(); upd(); });
    const val = (s, k) => { const p = D.prices[s.sym] || {}, st = D.stats[s.sym] || {}, pl = pool(s.sym) || {}; const v = { usd: p.usd, ch: p.ch, d7: chg(H(s.sym)), co: p.coMcap, ch1h: st.ch1h, onsol: st.tokenMcap, liq: st.liq, organic: st.organic, holders: st.holders, hchg: st.holderChange, traders: st.traders, vol: st.vol, flow: st.buyVol != null ? st.buyVol / Math.max(1e-9, st.buyVol + st.sellVol) : null, net: st.netBuyers, ray: D.ray && D.ray[s.sym] ? D.ray[s.sym].tvl : null, tvl: pl.tvl, lk: pl.locked, fees: pl.fees24, badge: D.badges && D.badges[s.sym] ? 1 : 0, paused: D.ext && D.ext[s.sym] && D.ext[s.sym].paused ? 1 : 0 }[k]; return v == null || !isFinite(v) ? -1e30 : v; };
    function head() {
      $('[data-k="head"]').innerHTML = `<tr><th>#</th><th>Stock</th>${VIEWS[vw].cols.map(([k, t]) => `<th class="r" data-s="${k}">${t}</th>`).join('')}</tr>`;
      $$('th[data-s]').forEach((th) => th.addEventListener('click', () => { if (sortK === th.dataset.s) dir *= -1; else { sortK = th.dataset.s; dir = -1; } upd(); }));
    }
    head();
    const xmap = $('[data-k="xmap"]'); let xmW = 0; const xro = new ResizeObserver(() => { if (!xmap.isConnected) return xro.disconnect(); if (xmap.clientWidth !== xmW) { xmW = xmap.clientWidth; xmap.__k = ''; upd(); } }); xro.observe(xmap);
    function upd() {
      if (VIEWS[vw].cols.length && !VIEWS[vw].cols.some((c) => c[0] === sortK) && sortK !== 'co') sortK = VIEWS[vw].cols[0][0];
      const isMap = vw === 'map'; xmap.hidden = !isMap; $('[data-xmb]').hidden = !isMap; $('[data-k="xtbl"]').hidden = isMap;
      if (isMap) {
        const mv = (s) => ({ co: (D.prices[s.sym] || {}).coMcap, onsol: (D.stats[s.sym] || {}).tokenMcap, holders: (D.stats[s.sym] || {}).holders, vol: (D.stats[s.sym] || {}).vol }[xm]) || 0;
        const fmtV = (v) => (xm === 'holders' ? int(v) + ' holders' : usd(v));
        const items = S.filter((s) => (cat === 'All' || CAT[cat].includes(s.sym)) && (!filt || (s.sym + s.co + s.tk).toLowerCase().includes(filt))).map((s) => ({ s, v: mv(s) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
        const W = xmap.clientWidth, Hh = xmap.clientHeight, key = xm + cat + filt + W + ':' + items.map((x) => x.s.sym + Math.round(x.v) + ((D.prices[x.s.sym] || {}).ch || 0).toFixed(2)).join(',');
        if (xmap.__k !== key && W > 0) { const first = !xmap.__k; xmap.__k = key;
          xmap.innerHTML = items.length ? squarify(items, W, Hh).map((r, i) => { const p = D.prices[r.s.sym] || {}; const big = r.w > 150 && r.h > 158, mid = !big && r.w > 92 && r.h > 62, logo = big || (mid && r.h > 96); return `<a href="/stock/${r.s.sym}" class="hm${big ? ' big' : mid ? ' mid' : ''}${first ? ' in' : ''}" style="left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px;--hb:${heatBg(p.ch)};--i:${i}"><span class="hm-in">${logo ? tile(r.s.sym, big ? '' : 's') : ''}<b>${r.s.sym}</b>${big ? `<small>${r.s.co}</small>` : ''}<em class="${cls(p.ch)}">${pct(p.ch)}</em>${big ? `<span class="hm-v">${fmtV(r.v)}</span>` : ''}</span></a>`; }).join('') : '<div class="hm-empty mu">Reading…</div>'; }
        $('[data-k="xms"]').textContent = items.length ? `${items.length} stocks · together ${fmtV(items.reduce((a, b) => a + b.v, 0))} · colored by 24h` : '';
      }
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
          <section class="card pad"><div class="sec-h"><div><h2 class="h2">${s.sym} price</h2><p data-k="chsub">Its token price on Solana, in USD, from Jupiter.</p></div><div class="tabs" data-tf>${['1d', '7d', '30d', '90d'].map((t) => `<button class="${t === '7d' ? 'on' : ''}" data-t="${t}">${t.toUpperCase()}</button>`).join('')}</div></div><div class="chartbox" data-k="chart"></div></section>
          <section class="card pad" style="margin-top:14px"><div class="sec-h"><div><h2 class="h2">CRATE / ${s.sym} pool</h2><p>One locked Raydium CPMM pool for this stock. Every trade in it pays 1%.</p></div>${lockPill(s.sym)}</div><div data-k="pool"></div></section>
          <section class="card pad rv" style="margin-top:14px"><div class="sec-h"><div><h2 class="h2">${s.sym} on Solana, today</h2><p>Every trade of ${s.sym} on Solana in the last 24 hours, from Jupiter.</p></div><span class="pill live">Live</span></div><div data-k="today"></div></section>
          <section class="card pad rv" style="margin-top:14px"><div class="sec-h"><div><h2 class="h2">The token, read from Solana</h2><p>${s.sym} is a Token-2022 mint. These are its extensions, as the chain reports them right now.</p></div><a href="${C.links.token(s.mint)}" target="_blank" rel="noopener">Solscan ↗</a></div><div class="exts" data-k="exts"></div></section>
          <section class="card pad" style="margin-top:14px"><div class="sec-h"><div><h2 class="h2">Payouts in ${s.sym}</h2><p>Rounds of ${s.sym} sent to $CRATE holders, from this pool's fees.</p></div><a href="/payouts?stock=${s.sym}">All →</a></div><div data-k="pays"></div></section>
          <section class="card pad" style="margin-top:14px"><h2 class="h2">Why it's in the crate</h2><p class="lead" style="margin-top:8px">${s.role}. ${catOf(s.sym) === 'Chips' ? 'Chips are what every AI model is trained and served on.' : catOf(s.sym) === 'Cloud' ? 'The clouds are where AI runs, and where most of the 2026 spending goes.' : 'The apps are where AI meets users, and where it has to earn its money back.'}</p></section>
          <section class="card pad" style="margin-top:14px"><h2 class="h2">Proof</h2><div class="facts" style="margin-top:12px" data-k="facts"></div>
            <dl class="kvt" style="margin-top:16px"><dt>Mint</dt><dd class="mono">${s.mint}</dd><dt>Raydium approval</dt><dd class="mono"><a href="${C.links.solscan(s.badge)}" target="_blank" rel="noopener">${s.badge}</a></dd><dt>Issuer controls</dt><dd>Pausable and permanent delegate, held by the issuer (Backed). A pause stops payouts in ${s.sym} until it lifts.</dd></dl></section>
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
      needHist(s.sym, tf, true); S.forEach((x) => needHist(x.sym, tf));
      const hp = H(s.sym, tf), cel = $('[data-k="chart"]'), ixs = indexSeries(tf), ck = tf + ':' + (hp ? hp.length + ':' + (hp[hp.length - 1] || [0])[0] : 'none') + ':' + (ixs ? ixs.length : 0);
      if (cel.__k !== ck) { cel.__k = ck; bigChart(cel, hp, { id: 'st' + s.sym + tf, cmp: ixs, cmpName: 'The twelve together, from the same start', cmpShort: 'twelve', sess: true }); }
      if (hp && hp.length > 1) { const ys = hp.map((x) => x[1]), ix = indexSeries(tf), ic = ix ? ix[ix.length - 1][1] - 100 : null, me = chg(hp), gap = ic == null ? null : me - ic;
        $('[data-k="chsub"]').innerHTML = `${tf.toUpperCase()}: <b class="${cls(me)}">${pct(me)}</b> · high ${usd(Math.max(...ys))} · low ${usd(Math.min(...ys))}${ic == null ? '' : ` · the twelve together <b class="${cls(ic)}">${pct(ic)}</b> <span class="chip ${cls(gap)}">${gap >= 0 ? 'ahead by' : 'behind by'} ${Math.abs(gap).toFixed(2)} pts</span>`}`; }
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
      const rm = D.ray && D.ray[s.sym];
      const onRay = rm ? `<div class="onray"><div><span class="lbl">${s.sym} on Raydium today</span><b>${usd(rm.tvl)}</b><small>in ${rm.pools}${rm.more ? '+' : ''} pools · ${usd(rm.vol24)} traded 24h${rm.cpmm ? ' · ' + rm.cpmm + (rm.more ? '+' : '') + ' CPMM' : ''}</small></div>${rm.top ? `<div><span class="lbl">Biggest pool</span><b>${esc(rm.top.pair)}</b><small>${rayKind(rm.top)} · ${usd(rm.top.tvl)}</small></div>` : ''}<a class="btn g" href="${C.links.raydium(s.mint)}" target="_blank" rel="noopener">See them on Raydium ↗</a></div>` : '';
      $('[data-k="pool"]').innerHTML = pl ? `<div class="stats s5"><div><span class="lbl">In pool</span><b>${usd(pl.tvl)}</b></div><div><span class="lbl">LP locked</span><b>${pl.locked == null ? '—' : Math.round(pl.locked * 100) + '%'}</b></div><div><span class="lbl">LP fees 24h</span><b>${usd(pl.fees24)}</b></div><div><span class="lbl">LP fees 30d</span><b>${usd(pl.fees30)}</b></div><div><span class="lbl">Fee</span><b>${pl.feePct == null ? '—' : pl.feePct + '%'}</b></div></div><p class="note">Pool <a class="mono" href="${C.links.solscan(pl.pool)}" target="_blank" rel="noopener">${pl.pool}</a> · <a href="${C.links.raydium(C.ca)}" target="_blank" rel="noopener">Raydium</a> · Raydium CPMM, LP locked with Burn &amp; Earn · Raydium keeps ${pl.rayPct ?? C.rayPct}% of each fee</p>${onRay}`
        : `<div class="empty"><b>${C.ca ? 'No CRATE / ' + s.sym + ' pool found yet' : 'Opens at launch'}</b>It opens on Raydium with a slice of $CRATE and a little ${s.sym}, which sets its first price, and its LP is locked forever with Burn &amp; Earn. Fee: 1% per trade. Raydium keeps 16%; the locked LP's 84% comes out half ${s.sym}, paid to holders, and half $CRATE, burned.</div>${onRay}`;
      const rows = (D.ledger || []).filter((r) => r.asset === s.sym);
      $('[data-k="pays"]').innerHTML = rows.length ? `<table class="tbl"><tbody>${rows.slice(0, 8).map((r) => `<tr><td>Round ${r.round}</td><td>${r.wallets ?? '—'} wallets</td><td class="r">${r.paid != null ? r.paid.toFixed(6) + ' ' + s.sym : '—'}</td><td class="r">${ago(r.time)}</td><td class="r"><a class="mono" href="${C.links.tx(r.sig)}" target="_blank" rel="noopener">${short(r.sig)} ↗</a></td></tr>`).join('')}</tbody></table>` : `<div class="empty"><b>No ${s.sym} round yet</b>When this pool's fees are worth sending, they go out to every wallet with 500,000+ $CRATE.</div>`;
      const bd = D.badges ? D.badges[s.sym] : null;
      $('[data-k="facts"]').innerHTML = `<div class="${bd ? '' : 'wait'}">Raydium CPMM approval ${bd == null ? 'being read…' : bd ? 'found on chain: Raydium\'s CPMM accepts this stock' : 'not found'}</div><div class="${D.stats[s.sym] && D.stats[s.sym].verified ? '' : 'wait'}">${D.stats[s.sym] ? (D.stats[s.sym].verified ? 'Verified on Jupiter' : 'Not marked verified on Jupiter') : 'Jupiter verification being read…'}: ${s.co}, ticker ${s.tk}</div><div>Backed 1:1 by a real ${s.tk} share, according to its issuer Backed</div><div class="${C.ca && pool(s.sym) ? '' : 'wait'}">${C.ca && pool(s.sym) ? 'CRATE / ' + s.sym + ' pool found and read from Raydium' : 'CRATE / ' + s.sym + ' pool: read live from Raydium once $CRATE launches'}</div>`;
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
        <div class="card" style="margin-top:12px"><div class="sec-h pad" style="margin:0;padding-bottom:0"><h2 class="h2">Pairs</h2><p>One locked Raydium pool per stock</p></div><div class="scrollx"><table class="tbl"><thead><tr><th>Pair</th><th class="r">Stock price</th><th class="r">In pool</th><th class="r">Volume 24h</th><th class="r">LP fees 24h</th><th class="r">LP locked</th></tr></thead><tbody data-k="pairs"></tbody></table></div></div>
      </div>
      <div class="panel" id="buy">${buyPanel('bp')}</div>
    </div>`;
    const drawSplit = wireBuyPanel($('#bp'));
    let filt = '';
    $('[data-f]').addEventListener('input', (e) => { filt = e.target.value.toLowerCase(); upd(); });
    function frame() {
      const pl = pool(sel); const el = $('[data-k="frame"]');
      if (pl) el.innerHTML = `<iframe title="CRATE / ${sel} chart" src="https://dexscreener.com/solana/${pl.pool}?embed=1&loadChartSettings=0&trades=0&tabs=0&info=0&chartLeftToolbar=0&chartTheme=dark&theme=dark&chartStyle=1&chartType=usd&interval=${tf}" loading="lazy"></iframe>`;
      else { const s = L.bySym[sel], p = D.prices[sel] || {}; el.innerHTML = `<div class="prechart"><div class="pp"><span class="tile l">C</span><span class="x">/</span>${tile(sel, 'l')}</div><h3>CRATE / ${sel}</h3><p>${C.ca ? 'No CRATE / ' + sel + ' pool found yet.' : 'This Raydium pool opens at launch, its LP locked forever with Burn &amp; Earn.'} Its live chart, priced in ${sel}, shows here.</p><div class="bgchart" data-k="bgc"></div><div class="kv3"><div><span>${sel} price</span><b data-pc="usd">${usd(p.usd)}</b></div><div><span>24h</span><b data-pc="ch" class="${cls(p.ch)}">${pct(p.ch)}</b></div><div><span>${s.co}</span><b data-pc="co">${usd(p.coMcap)}</b></div></div><div class="grid-bg"></div></div>`; }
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
      $('[data-k="pairs"]').innerHTML = S.map((s) => { const p = D.prices[s.sym] || {}, pl = pool(s.sym); return `<tr class="lnk" data-go="/stock/${s.sym}"><td><div class="who">${tile(s.sym, 's')}<b>CRATE / ${s.sym}</b></div></td><td class="r">${usd(p.usd)}</td><td class="r">${pl ? usd(pl.tvl) : '—'}</td><td class="r">${pl ? usd(pl.vol24) : '—'}</td><td class="r">${pl ? usd(pl.fees24) : '—'}</td><td class="r">${C.ca ? (pl && pl.locked != null ? Math.round(pl.locked * 100) + '%' : '—') : 'At launch'}</td></tr>`; }).join('');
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
      <div class="stats s5" style="margin-top:12px"><div><span class="lbl">Rounds listed</span><b data-k="n">—</b></div><div><span class="lbl">Stocks paid</span><b data-k="st">—</b></div><div><span class="lbl">Wallets paid</span><b data-k="w">—</b></div><div><span class="lbl">$CRATE burned</span><b data-k="bn">—</b></div><div><span class="lbl">Last payout</span><b data-k="last">—</b></div></div>
      <div style="display:flex;justify-content:space-between;gap:10px;margin:16px 0 10px;flex-wrap:wrap"><select data-sf style="height:36px;border-radius:10px;border:1px solid var(--line2);background:var(--p1);padding:0 10px"><option>All</option>${S.map((s) => `<option ${s.sym === stockF ? 'selected' : ''}>${s.sym}</option>`).join('')}</select><div class="tabs" data-who><button class="on" data-w="all">Everyone</button><button data-w="me">My wallet</button></div></div>
      <div class="card scrollx"><table class="tbl"><thead><tr><th>Age</th><th>Round</th><th>Stock</th><th>Part</th><th class="r">Wallets</th><th class="r">Amount</th><th class="r">Transaction</th></tr></thead><tbody data-k="rows"></tbody></table></div>
      <p class="note">Holders do not claim: the operator sends each round from the <a href="/console.html">console</a>, by bag size, to every wallet with 500,000+ $CRATE. Every transaction carries the memo crate:pay (burns: crate:burn) and a 0 SOL transfer to the <a href="${C.links.solscan(C.tag)}" target="_blank" rel="noopener">ledger address</a>${C.operator ? `, signed by <a class="mono" href="${C.links.solscan(C.operator)}" target="_blank" rel="noopener">${short(C.operator)}</a>` : ''}. <a href="/docs#payouts">How payouts work</a></p>
      <section class="sec rv"><div class="sec-h"><div><h2 class="h2">Anatomy of a round</h2><p>What every line above is made of.</p></div></div>
        <div class="anat">
          <div><span class="n">1</span><b>Harvest</b><p>The operator harvests a pool's locked LP on Raydium. It comes out half stock, half $CRATE. The $CRATE is burned.</p></div>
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
            <p class="note">Fees: 1% per trade. Raydium keeps 16%; the locked LP's 84% comes out half stock (paid to holders, 0.42% of volume) and half $CRATE (burned). Split evenly across the twelve stocks here; in real rounds each stock pays what its own pool earned.</p>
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
      const ok = bag >= C.minHold, part = ok ? vol * HOLD * Math.min(1, bag / (C.supply * sh)) : 0;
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
      const bu = (D.ledger && D.ledger.burns) || []; $('[data-k="bn"]').textContent = known ? int(bu.reduce((a, b) => a + (b.burned || 0), 0)) : '—';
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
        <div><b>Arrives as xStocks</b><span>NVDAx, MSFTx, GOOGLx and the rest: the stock half of every Raydium harvest. Phantom, Solflare and Backpack show them.</span></div>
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
      <h1 class="h1">Proof</h1><p class="lead" style="margin-top:6px">Every line is read live from Solana and Raydium, and links to the account or transaction behind it.</p>
      <p style="margin-top:8px"><span class="pill live" data-k="when">Reading…</span></p>
      <div class="stats s5" style="margin-top:14px"><div><span class="lbl">Pools opened</span><b data-k="po">${C.ca ? '—' : 'At launch'}</b></div><div><span class="lbl">Locked forever</span><b data-k="lk">${C.ca ? '—' : 'At launch'}</b></div><div><span class="lbl">Supply fixed</span><b data-k="sf">${C.ca ? '—' : 'At launch'}</b></div><div><span class="lbl">Raydium approvals</span><b data-k="bd">—</b></div><div><span class="lbl">Issuers trading</span><b data-k="tr">—</b></div></div>
      <section class="sec card pad"><div class="sec-h" style="margin:0 0 10px"><div><h2 class="h2">Sources, live</h2><p>When each source last answered, in this browser. Nothing here is cached on a server.</p></div><span class="pill live">Ticking</span></div><div class="srcs" data-k="srcs"></div></section>
      <section class="sec card pad chk" data-k="chk"><div class="sec-h" style="margin:0 0 12px"><div><h2 class="h2">Self-check</h2><p>Runs every data path the site uses and builds a real swap transaction, in this browser. Nothing is signed or sent.</p></div><button class="btn o" data-run><svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M7 5v14l12-7z"/></svg><span>Run the self-check</span></button></div>
        <div class="chk-bar"><i data-k="chkbar"></i></div><div class="chk-l" data-k="chkl"></div><div class="chk-s" data-k="chks"><span class="mu">Thirteen checks, about ten seconds. Run it any time; it reads the same public sources as everything else on this page.</span></div></section>
      <section class="sec"><h2 class="h2">What CRATE proves</h2><div class="cols3" style="margin-top:12px">
        <div class="colc"><b>1 · One real pool per stock</b><p class="mu" style="margin-top:6px">Each stock is its own Raydium CPMM pool with its own address. Open it on Solscan or Raydium to see what sits in it.</p></div>
        <div class="colc"><b>2 · Liquidity locked forever</b><p class="mu" style="margin-top:6px">Each pool's LP is locked with Raydium's Burn &amp; Earn. Nobody can withdraw it, the operator included; its Fee Key only claims fees.</p></div>
        <div class="colc"><b>3 · A supply that cannot grow</b><p class="mu" style="margin-top:6px">Mint and freeze authority are removed at launch. No new $CRATE can ever be made, and no bag can be frozen.</p></div></div></section>
      <section class="sec card pad"><h2 class="h2">$CRATE</h2><dl class="kvt" style="margin-top:12px" data-k="coin"></dl></section>
      <section class="sec"><div class="sec-h"><h2 class="h2">The twelve pools</h2><p>Read from Raydium's API</p></div><div class="card scrollx"><table class="tbl"><thead><tr><th>Paired stock</th><th>Pool account</th><th class="r">In pool</th><th class="r">LP locked</th><th class="r">LP fees 30d</th><th class="r">Fee</th></tr></thead><tbody data-k="pools"></tbody></table></div></section>
      <section class="sec"><div class="sec-h"><h2 class="h2">Raydium CPMM approvals</h2><p>The account Raydium's CPMM program keeps for each Token-2022 mint it accepts</p></div><div class="card scrollx"><table class="tbl"><thead><tr><th>Stock</th><th>Approval account</th><th>Owner</th><th class="r">Status</th></tr></thead><tbody data-k="badges"></tbody></table></div></section>
      <section class="sec"><div class="sec-h"><h2 class="h2">Issuer controls, read live</h2><p>Each stock's Token-2022 mint, read from Solana</p></div><div class="card scrollx"><table class="tbl"><thead><tr><th>Stock</th><th>Status</th><th class="r">UI multiplier</th><th>Permanent delegate</th><th>Transfer hook</th><th class="r">Supply on Solana</th></tr></thead><tbody data-k="ctl"></tbody></table></div></section>
      <section class="sec card pad"><h2 class="h2">Payout engine, tested</h2><p class="lead" style="margin-top:6px">The console's payout and burn builders run for real inside LiteSVM (the Solana runtime) on mints built like xStocks: Token-2022, 8 decimals, metadata pointer, permanent delegate, pausable, scaled UI amount, accounts start initialized. 22 of 22 checks pass.</p>
        <div class="facts" style="margin-top:12px"><div>21 wallets paid in 3 transactions of 7; largest 1,089 bytes of 1,232</div><div>Every wallet received exactly its planned amount; pool vaults and bags under the minimum get nothing</div><div>A second round to existing accounts works (account creation is idempotent)</div><div>While the issuer pauses a stock, a round is refused whole: nobody is half-paid</div><div>A burn takes exactly its amount off the operator and off the total supply, with its crate:burn memo</div><div>Shares under $0.25 roll over; sent + rolled = total</div></div>
        <p class="note">The test ships with the site: <span class="mono">test/payout.test.cjs</span>.</p></section>
      <section class="sec card pad"><h2 class="h2">The ledger</h2><p class="lead" style="margin-top:6px">Every payout and every burn sends 0 SOL to <a class="mono" href="${C.links.solscan(C.tag)}" target="_blank" rel="noopener">${C.tag}</a>. Nobody holds its key. Reading its history lists every round; only what the operator signed counts.</p><p class="note" data-k="burned"></p><div data-k="ledger" style="margin-top:10px"></div></section>
    </div>`;
    // sources, live: last answer per source, re-drawn every second while this page is open
    const SRC = [['prices', 'Stock prices', 'Jupiter Price API', 30], ['stats', 'Holders and volume', 'Jupiter Tokens API', 120], ['ray', 'The twelve on Raydium', 'Raydium API', 600], ['badges', 'Raydium approvals', 'Solana RPC', 0], ['ext', 'Issuer controls', 'Solana RPC', 120], ['ledger', 'Payouts and burns', 'Solana RPC', 90]].concat(C.ca ? [['pools', 'The CRATE pools', 'Raydium API', 90], ['mint', '$CRATE mint', 'Solana RPC', 90]] : []);
    const srcTick = () => { const el = $('[data-k="srcs"]'); if (!el) return; const now = Date.now();
      el.innerHTML = SRC.map(([k, t, from, every]) => { const at = D.t[k], err = D.t[k + 'Err'], s = at ? Math.max(0, Math.round((now - at) / 1000)) : null, st = err ? 'bad' : at ? 'ok' : 'wait';
        return `<div class="src ${st}"><i></i><div><b>${t}</b><small>${from}${every ? ' · every ' + (every >= 60 ? every / 60 + ' min' : every + ' s') : ' · once per visit'}</small></div><em>${err ? 'did not answer, retrying' : s == null ? 'reading…' : s < 2 ? 'just now' : s < 90 ? s + ' s ago' : Math.round(s / 60) + ' min ago'}</em></div>`; }).join(''); };
    // the self-check: every data path and one real transaction build, with timings; read-only
    const nv = L.bySym.NVDAx, host = (u) => { try { return new URL(u).host; } catch (e) { return u; } };
    const CHECKS = [
      ['Stock prices', 'Jupiter Price API', async () => { const p = await L.prices(); const n = S.filter((x) => p[x.sym] && p[x.sym].usd > 0).length; return { ok: n === 12, d: `${n} of 12 priced · NVDAx ${usd(p.NVDAx && p.NVDAx.usd)}` }; }],
      ['Holders and volume', 'Jupiter Tokens API', async () => { const t = await L.stats(); const n = S.filter((x) => t[x.sym] && t[x.sym].holders > 0).length; return { ok: n === 12, d: `${n} of 12 read · ${int(S.reduce((a, x) => a + ((t[x.sym] || {}).holders || 0), 0))} holders in all` }; }],
      ['Price candles', 'Jupiter charts', async () => { const j = await L.getJSON(`https://datapi.jup.ag/v2/charts/${nv.mint}?interval=1_HOUR&to=${Date.now()}&candles=24&type=price&quote=usd`, {}, 2); const n = ((j && j.candles) || []).length; return { ok: n >= 12, d: `${n} hourly candles for NVDAx` }; }],
      ['Candles on this site', '/api/candles', async () => { const j = await L.getJSON('/api/candles?tf=1d', {}, 2); const n = Object.keys((j && j.series) || {}).length; return { ok: n >= 10, d: `${n} of 12 series, cached at the edge` }; }],
      ['Raydium pools', 'Raydium API v3', async () => { const j = await L.getJSON(`${C.api.raydium}/pools/info/mint?mint1=${nv.mint}&poolType=all&poolSortField=liquidity&sortType=desc&pageSize=10&page=1`, {}, 2); const list = (j && j.data && j.data.data) || []; return { ok: !!(j && j.success) && list.length > 0, d: `${list.length}${j && j.data && j.data.hasNextPage ? '+' : ''} pools hold NVDAx · biggest ${usd(list[0] && list[0].tvl)}` }; }],
      ['Raydium CPMM approvals', 'Solana RPC', async () => { const b = await L.badges(); const n = Object.values(b).filter(Boolean).length; return { ok: n === 12, d: `${n} of 12 approval accounts on chain, owned by CPMM` }; }],
      ['Issuer controls', 'Solana RPC', async () => { const e = await L.mintExt(); const n = Object.keys(e).length, pz = Object.values(e).filter((x) => x.paused).length; return { ok: n === 12, d: `${n} of 12 mints read · ${pz ? pz + ' paused by the issuer' : 'none paused'}` }; }],
      ['Route SOL to a stock', 'Jupiter Swap API', async () => { const qt = await L.getJSON(`${window.SPLIT.JUP}/quote?inputMint=${C.sol}&outputMint=${nv.mint}&amount=50000000&slippageBps=${window.SPLIT.SLIP.buy1}&maxAccounts=${window.SPLIT.MAX_ACC}`, {}, 3); CHECKS.q = qt; const labels = [...new Set((qt.routePlan || []).map((r) => r.swapInfo && r.swapInfo.label).filter(Boolean))]; return { ok: Number(qt.outAmount) > 0, d: `0.05 SOL to NVDAx via ${labels.join(', ') || '—'} · impact ${(Number(qt.priceImpactPct || 0) * 100).toFixed(2)}%` }; }],
      ['Transaction build', 'Jupiter + Solana', async () => { if (!CHECKS.q) return { ok: false, d: 'needs the route above' }; const r = await window.SPLIT.dryBuild(CHECKS.q, C.tag); return { ok: r.size <= 1232, d: `${r.size === Infinity ? 'too large' : int(r.size) + ' of 1,232 bytes'} · ${r.accounts} accounts · ${r.tables} address table${r.tables === 1 ? '' : 's'} read from Solana` }; }],
      ['Leg 2 through Raydium CP', 'Jupiter Swap API', async () => { if (!C.ca) return { info: true, d: 'Opens at launch: the CRATE pools do not exist yet' }; const qt = await L.getJSON(`${window.SPLIT.JUP}/quote?inputMint=${nv.mint}&outputMint=${C.ca}&amount=100000&slippageBps=300&dexes=${encodeURIComponent(window.SPLIT.VENUE)}&onlyDirectRoutes=true`, {}, 3); const labels = (qt.routePlan || []).map((r) => r.swapInfo && r.swapInfo.label); return { ok: Number(qt.outAmount) > 0 && labels.length > 0 && labels.every((l) => l === window.SPLIT.VENUE), d: `NVDAx to $CRATE ${labels.length ? '100% via ' + labels[0] : 'no route'}` }; }],
      ['Solana RPC', host(C.rpc[0]), async () => { const r = await L.rpc('getLatestBlockhash', [{ commitment: 'confirmed' }]); return { ok: !!(r && r.value && r.value.blockhash), d: `slot ${int(r.context && r.context.slot)} · fresh blockhash` }; }],
      ['Public ledger', 'Solana RPC', async () => { if (!C.operator) return { info: true, d: 'Starts with the first round, read from the tag address' }; const rows = await L.ledger(40); return { ok: Array.isArray(rows), d: `${rows.length} payout transaction${rows.length === 1 ? '' : 's'} · ${(rows.burns || []).length} burn${(rows.burns || []).length === 1 ? '' : 's'}` }; }],
      ['Wallets in this browser', 'Wallet Standard', async () => { const w = window.WALLET.list(); return { info: true, d: w.length ? w.map((x) => x.name).join(', ') : 'none found; paste an address on My payouts instead' }; }]
    ];
    const chkRow = (i, st, d = '—', t = '') => `<div class="ck ${st}" style="--i:${i}"><i></i><div><b>${CHECKS[i][0]}</b><small>${esc(CHECKS[i][1])}</small></div><span class="d">${esc(d)}</span><em>${t}</em></div>`;
    $('[data-k="chkl"]').innerHTML = CHECKS.map((c, i) => chkRow(i, 'idle')).join('');
    $('[data-run]').addEventListener('click', async (e) => {
      const btn = e.currentTarget, list = $('[data-k="chkl"]'), bar = $('[data-k="chkbar"]'), sum = $('[data-k="chks"]'); if (btn.disabled) return;
      btn.disabled = true; btn.lastChild.textContent = 'Checking…'; sum.innerHTML = '<span class="mu">Running…</span>'; CHECKS.q = null;
      list.innerHTML = CHECKS.map((c, i) => chkRow(i, 'idle')).join(''); bar.style.width = '0%';
      const t0 = performance.now(), res = [];
      for (let i = 0; i < CHECKS.length; i++) {
        if (!list.isConnected) return;
        list.children[i].outerHTML = chkRow(i, 'run', 'checking…');
        const a = performance.now(); let r;
        try { r = await Promise.race([CHECKS[i][2](), new Promise((_, rej) => setTimeout(() => rej(new Error('no answer in 20 s')), 20000))]); } catch (err) { r = { ok: false, d: String((err && err.message) || err).replace(/https?:\/\/\S+/g, (u) => host(u)) }; }
        const ms = Math.round(performance.now() - a); res.push({ name: CHECKS[i][0], ...r, ms });
        if (!list.isConnected) return;
        list.children[i].outerHTML = chkRow(i, r.info ? 'info' : r.ok ? 'ok' : 'bad', r.d, ms + ' ms');
        bar.style.width = ((i + 1) / CHECKS.length) * 100 + '%';
      }
      const tested = res.filter((r) => !r.info), pass = tested.filter((r) => r.ok).length, secs = ((performance.now() - t0) / 1000).toFixed(1), at = new Date().toISOString().slice(11, 19) + ' UTC';
      const report = `CRATE self-check, ${new Date().toISOString().slice(0, 10)} ${at}\n${pass} of ${tested.length} passed in ${secs} s\n` + res.map((r) => `${r.info ? 'i' : r.ok ? '✓' : '✗'} ${r.name}: ${r.d} (${r.ms} ms)`).join('\n') + `\n${location.origin}/proof`;
      sum.innerHTML = `<b class="${pass === tested.length ? 'up' : 'dn'}">${pass} of ${tested.length} passed</b><span class="mu"> · ${secs} s · ${at}${res.length > tested.length ? ` · ${res.length - tested.length} for information` : ''}</span><button class="btn g sm" data-cr>Copy report</button>`;
      $('[data-cr]', sum).addEventListener('click', () => copy(report, 'Report copied'));
      btn.disabled = false; btn.lastChild.textContent = 'Run it again';
    });
    if (new URLSearchParams(location.search).has('run')) { history.replaceState({}, '', '/proof'); setTimeout(() => { const sec = $('[data-k="chk"]'); if (!sec) return; sec.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); $('[data-run]').click(); }, 350); }
    const my = viewSeq; srcTick(); const srcT = setInterval(() => { if (viewSeq !== my) return clearInterval(srcT); srcTick(); }, 1000);
    function upd() {
      srcTick();
      $('[data-k="when"]').textContent = 'Read from Solana at ' + new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
      const b = D.badges; $('[data-k="bd"]').textContent = b ? Object.values(b).filter(Boolean).length + ' / 12' : '—';
      const ex = D.ext && Object.keys(D.ext).length ? D.ext : null; $('[data-k="tr"]').textContent = ex ? S.filter((s) => ex[s.sym] && ex[s.sym].paused === false).length + ' / 12' : '—';
      $('[data-k="ctl"]').innerHTML = S.map((s) => { const e = ex && ex[s.sym]; return `<tr><td><div class="who">${tile(s.sym, 's')}<b>${s.sym}</b></div></td><td>${!e ? '<span class="pill">…</span>' : e.paused ? '<span class="pill or">paused</span>' : '<span class="pill ok">trading</span>'}</td><td class="r mono">${e && e.eff != null ? e.eff.toFixed(6) : '—'}</td><td>${e ? (e.delegate ? 'set (issuer)' : 'none') : '—'}</td><td>${e ? (e.hook ? short(e.hook) : 'none') : '—'}</td><td class="r">${e && e.supply != null ? int(e.supply * (e.eff || 1)) : '—'}</td></tr>`; }).join('');
      if (C.ca) { $('[data-k="po"]').textContent = poolsOpen() + ' / 12'; $('[data-k="lk"]').textContent = lockedCount() + ' / 12'; $('[data-k="sf"]').textContent = D.mint ? (!D.mint.mintAuthority ? 'Yes' : 'No') : '—'; }
      const mi = D.mint;
      $('[data-k="coin"]').innerHTML = C.ca ? `<dt>Mint</dt><dd class="mono"><a href="${C.links.token(C.ca)}" target="_blank" rel="noopener">${C.ca}</a></dd><dt>Mint authority</dt><dd>${mi ? (mi.mintAuthority ? '<span class="dn">Still set: ' + mi.mintAuthority + '</span>' : 'None · supply fixed') : '—'}</dd><dt>Freeze authority</dt><dd>${mi ? (mi.freezeAuthority ? '<span class="dn">Still set: ' + mi.freezeAuthority + '</span>' : 'None · cannot freeze wallets') : '—'}</dd><dt>Total supply</dt><dd>${mi && mi.supply != null ? int(mi.supply) : '—'}</dd><dt>Program</dt><dd>${mi ? (mi.t22 ? 'Token-2022' : 'SPL Token') : '—'}</dd>`
        : `<dt>Mint</dt><dd>Set at launch</dd><dt>Mint authority</dt><dd>Removed at creation (checked here once live)</dd><dt>Freeze authority</dt><dd>Removed at creation (checked here once live)</dd><dt>Total supply</dt><dd>1,000,000,000</dd><dt>Program</dt><dd>Token-2022</dd>`;
      $('[data-k="pools"]').innerHTML = S.map((s) => { const pl = pool(s.sym); return `<tr><td><div class="who">${tile(s.sym, 's')}<div><b>${s.sym}</b><small>${s.co} · 1/12 of the pools</small></div></div></td><td>${pl ? `<a class="mono" href="${C.links.solscan(pl.pool)}" target="_blank" rel="noopener">${short(pl.pool, 5, 5)} ↗</a>` : '<span class="mu">' + (C.ca ? 'not found yet' : 'at launch') + '</span>'}</td><td class="r">${pl ? usd(pl.tvl) : '—'}</td><td class="r">${pl && pl.locked != null ? Math.round(pl.locked * 100) + '%' : '—'}</td><td class="r">${pl ? usd(pl.fees30) : '—'}</td><td class="r">${pl && pl.feePct != null ? pl.feePct + '% · CPMM' : '—'}</td></tr>`; }).join('');
      $('[data-k="badges"]').innerHTML = S.map((s) => { const v = b ? b[s.sym] : null; return `<tr><td><div class="who">${tile(s.sym, 's')}<b>${s.sym}</b></div></td><td><a class="mono" href="${C.links.solscan(s.badge)}" target="_blank" rel="noopener">${short(s.badge, 6, 6)} ↗</a></td><td class="mono mu">${short(C.programs.cpmm, 6, 4)}</td><td class="r">${v == null ? '<span class="pill">…</span>' : v ? '<span class="pill ok">✓ on chain</span>' : '<span class="pill or">missing</span>'}</td></tr>`; }).join('');
      const rows = D.ledger || []; const bu = (D.ledger && D.ledger.burns) || [];
      $('[data-k="burned"]').textContent = C.operator && D.ledger ? (bu.length ? `$CRATE burned so far: ${int(bu.reduce((a, b) => a + (b.burned || 0), 0))} in ${bu.length} burn${bu.length > 1 ? 's' : ''}.` : 'No $CRATE burned yet.') : '';
      $('[data-k="ledger"]').innerHTML = rows.length ? rows.slice(0, 10).map((r) => `<div class="facts"><div>Round ${r.round} · ${r.asset} · part ${r.part} · <a class="mono" href="${C.links.tx(r.sig)}" target="_blank" rel="noopener">${short(r.sig)}</a></div></div>`).join('') : '<p class="mu">No round yet.</p>';
    }
    return { update: upd };
  }

  // ================= UPDATES =================
  function updates() {
    const ext = (h, t) => `<a href="${h}" target="_blank" rel="noopener">${t}</a>`;
    const U = [
      ['18 Dec 2026', 'The tech, checked end to end', 'Split buys were rebuilt to hold up in every way an order can go wrong, the operator console can no longer pay or burn twice, and the Proof page has a self-check anyone can run.', ['Split buys: the $CRATE leg spends exactly what the stock leg is guaranteed to deliver, so it never runs short. A pair Jupiter cannot quote is left out and named; the rest goes ahead. Jupiter\'s address tables are read from Solana, so routes fit one transaction.', 'If a pair\'s two legs still do not fit one transaction, its second leg is sent only after the first has landed and a fresh simulation passes. Every open signature is confirmed in one status call.', 'Before anything is quoted, the panel checks the wallet: enough SOL, enough $CRATE, and how many token accounts the order opens, with their rent.', 'Console: a payout or a burn whose confirmation timed out is looked up on chain before anything is sent again, so nobody is paid twice. A plan can no longer exceed what the operator holds.', `Proof: a self-check of thirteen checks, with timings and a report to copy. <a href="/proof?run=1">Run it</a>.`, 'Home: how the twelve move together, as a correlation matrix, and the crate\'s typical daily swing next to each stock\'s.', 'Stock pages: the twelve together drawn on every chart, and Wall Street\'s hours shaded on 1D and 7D.', 'Search: / or Ctrl/Cmd+K opens a palette with the stocks, every page, every docs section and three actions.']],
      ['18 Dec 2026', 'More on the site, all of it live', 'The home page now shows the crate as a live map of the twelve, a replay of the race between them, every Raydium pool that already holds them, coins that ran on one piece next to CRATE\'s every piece, and a fee flow you can slide. The docs grew to 23 sections.', ['The crate, live: a map sized by company value or by value on Solana, colored by the last 24 hours. Also on the crate page, as the Map view. Share turns it into a picture to post, drawn in your browser.', 'The race: the twelve ranked by their move over 1 day, 7, 30 or 90, replayed candle by candle with the index chart.', 'Already on Raydium: the pools, value and 24h volume of the twelve on Raydium, read from Raydium\'s API, with the biggest pool and the busiest stock.', 'Each stock page now shows how it did against the twelve together, and its Raydium pools.', 'Docs: one trade step by step with a pool simulator, the split-buy route drawn live, one round step by step, how to check any payout yourself, every address, every data source, the launch plan, what can go wrong and a glossary.', 'Proof: every source with the time it last answered.']],
      ['17 Dec 2026', 'CRATE moves to Raydium', 'Every pool is now a Raydium CPMM pool: $CRATE against each stock, 1% fee tier, its LP locked forever with Raydium\'s Burn &amp; Earn. The app reads the pools from Raydium\'s API.', ['Fees: Raydium keeps 16% (12% RAY buybacks, 4% treasury). The locked LP\'s 84% is claimed with its Fee Key and comes out half stock, half $CRATE.', 'The stock half is paid to holders with 500,000+ $CRATE. The $CRATE half is burned, memo crate:burn, in the public ledger.', 'Split buys: leg 2 now goes through "Raydium CP", Jupiter\'s name for Raydium CPMM, on a direct route. Checked today on a live NVDAx pool: 100% of the swap went through Raydium CP.', 'Console: harvest on Raydium, burn the $CRATE half, pay the stock. 22 of 22 engine checks pass in LiteSVM, burn included.']],
      ['17 Dec 2026', 'All twelve stocks accepted by Raydium CPMM', 'Raydium\'s CPMM program keeps an approval account for each Token-2022 mint it accepts (seed support_mint + mint). All twelve are on chain, owned by the CPMM program. AMDx and ORCLx have no CPMM pool yet; their approvals are already there. The site re-reads all twelve on every visit.', []],
      ['17 Dec 2026', 'Raydium: pairing memes with tokenized stocks', `Raydium ${ext(C.refs.raydiumPost, 'asked it on X')} today. Its CMO, Ben Ungvari, told ${ext(C.refs.thestreet, 'TheStreet')} what happened when coins were priced in stock tokens and shared fees in the stock: stock-token wallets went from 400,000 to 1.9 million. Raydium\'s tokenized-stock volume had passed $4 billion by 21 Aug. CRATE is the same idea, twelve times.`, []],
      ['17 Dec 2026', 'The CRATE app', 'Rebuilt as an app: home, the crate, a terminal with split buys, one page per stock, payouts, my payouts, proof, docs and this page. Everything reads live from Solana, Jupiter, Raydium and Dexscreener.', ['Split buys: one slice per stock pool, SOL to the stock through Jupiter, then the stock to $CRATE through its Raydium pool. Every slice is simulated before your wallet is asked to sign.', 'Search with /: stocks, tickers, mints, any wallet.']],
      ['17 Dec 2026', 'OpenAI and Anthropic left out', 'Neither is public, and in May 2026 both warned that tokenized pre-IPO shares may be void (The Block, 13 May 2026). The crate only holds real, listed shares.', []]
    ];
    view.innerHTML = `<div class="page narrow"><h1 class="h1">Updates</h1><p class="lead" style="margin-top:6px">What changed, newest first.</p><div style="margin-top:18px">${U.map(([d, h, p, li], i) => `<article class="upd" id="${i === 0 ? 'app' : 'u' + i}"><time>${d}</time><div><h3>${h}</h3><p>${p}</p>${li.length ? `<ul>${li.map((x) => `<li>${x}</li>`).join('')}</ul>` : ''}</div></article>`).join('')}</div></div>`;
    return null;
  }

  // ================= DOCS =================
  function docs() {
    const sec = DOCSEC;
    const n = (i) => String(i + 1).padStart(2, '0');
    const H2 = (id) => { const i = sec.findIndex((x) => x[0] === id); return `<h2 id="${id}"><small>${n(i)}</small>${sec[i][1]}</h2>`; };
    const ext = (h, t) => `<a href="${h}" target="_blank" rel="noopener">${t}</a>`;
    const addr = (label, a, note = '') => `<tr><td><b>${label}</b>${note ? `<small class="mu" style="display:block">${note}</small>` : ''}</td><td>${a ? `<span class="mono">${short(a, 6, 6)}</span>` : '<span class="mu">Set at launch</span>'}</td><td class="r">${a ? `<button class="copy" data-copy="${a}">Copy</button> ${ext(C.links.solscan(a), 'Solscan ↗')}` : ''}</td></tr>`;
    view.innerHTML = `<div class="docs"><nav class="toc"><div class="lbl">On this page</div>${sec.map(([id, t]) => `<a href="/docs#${id}" data-toc="${id}">${t}</a>`).join('')}</nav>
    <article class="doc">
      <div class="lbl">Documentation</div><h1>Every AI giant. One crate.</h1>
      <p>Everything about how CRATE works, what it costs, and how to check every part of it yourself. Figures marked <span class="pill live">live</span> are read when this page loads.</p>
      <div class="box quick"><b>In one minute</b><ul><li>$CRATE is one coin paired with twelve AI stocks (xStocks) in twelve Raydium pools.</li><li>Every pool's liquidity is locked forever with Raydium's Burn &amp; Earn.</li><li>Every trade pays 1%. Raydium keeps 16%; the rest is claimed half in the stock, half in $CRATE.</li><li>The stock half is sent to wallets with 500,000+ $CRATE. The $CRATE half is burned.</li><li>Nothing to claim, and every payout and burn is public on Solana.</li></ul></div>

      ${H2('what')}
      <p>$CRATE is one coin paired with twelve AI giants at once. Each pairing is a real onchain pool on Raydium, opened and locked at launch: CRATE / NVDAx, CRATE / MSFTx, CRATE / GOOGLx and nine more. Every trade in any of them pays a fee. What the pools earn comes out half stock and half $CRATE: the stock is sent to $CRATE holders, the $CRATE is burned.</p>
      <div class="flowd"><div class="fl">${['NVDAx', 'MSFTx', 'GOOGLx'].map((x) => `<div class="b">${tile(x, 's')}<b>${x}</b></div>`).join('')}<div class="b more">+ 9 more</div></div><div class="mid">${['CRATE / NVDAx · locked', 'CRATE / MSFTx · locked', 'CRATE / GOOGLx · locked', '9 more pools · locked'].map((x) => `<div><i></i><span>${x}</span><i></i></div>`).join('')}</div><div class="b big"><b>$CRATE</b>one coin, one fixed supply</div></div>
      <ul><li><b>Pairing is real.</b> Each stock gets its own pool with its own address. It is not a label on a website.</li><li><b>A buy here touches every stock.</b> An order placed on this site is split across all twelve pools. See <a href="/docs#split-buys">split buys</a>.</li><li><b>Holders are paid in those stocks.</b> The stock half of every harvest is sent to holders by bag size; the $CRATE half is burned. Nothing to claim. See <a href="/docs#payouts">holder payouts</a>.</li></ul>

      ${H2('raydium')}
      <p>Raydium is where memes and tokenized stocks already meet. On 17 Dec 2026 Raydium asked on X: ${ext(C.refs.raydiumPost, 'pairing memes with tokenized stocks?')} The same day its CMO, Ben Ungvari, told ${ext(C.refs.thestreet, 'TheStreet')} how that has gone:</p>
      <ul><li><b>Custom pairs.</b> Raydium was among the first AMMs to let a pool price any asset in any other asset.</li><li><b>$4B+ first.</b> Its tokenized-stock volume passed $4 billion on 21 Aug, before the first coin priced in a stock token launched on its LaunchLab on 1 Sep.</li><li><b>Fees in the stock.</b> When a coin is paired with a tokenized stock, part of its fees is paid out in that stock.</li><li><b>400K to 1.9M.</b> Fee-sharing meme pairs helped take stock-token wallets from 400,000 to 1.9 million, Ungvari said. TheStreet counts Solana's tokenized-equity holders at 850,000 on 20 Sep and 2.2 million on 25 Nov: wallets, not people.</li></ul>
      <p>CRATE takes that idea twelve times over: one coin, priced against twelve AI stocks, in twelve Raydium pools. CRATE is not affiliated with Raydium; it uses Raydium's public pools like anyone can.</p>
      <div class="box or"><b>The twelve on Raydium right now</b> <span class="pill live">live</span><p data-dray>Reading Raydium…</p></div>

      ${H2('runners')}
      <p>Memecoins riding tokenized stocks have already run, each on one piece. These are the press figures, with their dates:</p>
      <table class="runs-t"><thead><tr><th>Coin</th><th>What it was</th><th class="r">Reported</th><th>When</th><th>Source</th></tr></thead><tbody>${RUNS.map((r) => `<tr><td><b>${r.t}</b><small class="mu" style="display:block">${r.s}</small></td><td>${r.what}</td><td class="r"><b>${r.pre || ''}${fmtM(r.v)}</b></td><td>${r.when}</td><td>${ext(r.src[1], r.src[0] + ' ↗')}</td></tr>`).join('')}</tbody></table>
      <p>Each one had one piece. CRATE puts every piece in one coin:</p>
      <ul class="ticks"><li>Twelve AI stocks instead of one, so no single company decides the story.</li><li>Twelve Raydium pools, each with its liquidity locked forever.</li><li>One buy on this site splits into all twelve.</li><li>Holders are paid in the stocks themselves, by bag size, with nothing to claim.</li><li>The $CRATE half of every claim is burned, so the supply only goes down.</li><li>Every step can be checked on chain, on the <a href="/proof">Proof</a> page.</li></ul>
      <p class="mu">CRATE is not affiliated with any of these coins. Their runs say nothing about what $CRATE will do.</p>

      ${H2('pairing')}
      <p>For every stock, launch opens a Raydium CPMM pool, Raydium's standard constant-product pool, between $CRATE and that stock. A pool holds two tokens and sets the price between them: every buy moves the price up, every sell moves it down.</p>
      <h3>How a pool starts</h3><ul><li>Each pool opens with a slice of $CRATE and a small amount of its stock. Their ratio is the starting price: a CPMM pool needs some of both tokens to open.</li><li>The supply is split evenly: each of the twelve pools gets the same share of the $CRATE that goes into pools.</li><li>Fee tier 1%, fixed for the pool's life. Raydium charges 0.15 SOL to create each pool (its CPMM config, read on 17 Dec 2026).</li></ul>
      <h3>One coin, twelve doors</h3><p>It is one coin with one supply. The pools are twelve doors to buy and sell the same coin. The more pools, the smaller each one, so each trade moves its price more. Every pool's contents show on its stock page and in <a href="/proof">Proof</a>.</p>

      ${H2('twelve')}
      <table class="tw-t"><thead><tr><th>Stock</th><th>Company</th><th>Group</th><th>Why it's in</th><th>Price <span class="pill live">live</span></th></tr></thead><tbody>${S.map((s) => `<tr><td><a class="who" href="/stock/${s.sym}">${tile(s.sym, 's')}${s.sym}</a></td><td>${s.co}</td><td>${catOf(s.sym)}</td><td>${s.role}</td><td data-dpx="${s.sym}">—</td></tr>`).join('')}</tbody></table>
      <p>Each one is an xStock by Backed: a Token-2022 token backed 1:1 by a real share held with a regulated custodian, on Solana since 30 June 2025 (${ext('https://solana.com/news/case-study-xstocks', 'Solana Foundation')}). OpenAI and Anthropic are not in the crate: neither is public, and in May 2026 both warned that tokenized pre-IPO shares may be void (${ext('https://www.theblock.co/news/markets/2026-05-13-anthropic-openai-tokenized-prestocks-plunge-401088', 'The Block')}).</p>
      <p>Why these: Big Tech plans to spend $725 billion on AI in 2026 (Financial Times, via ${ext('https://www.tomshardware.com/tech-industry/big-tech/big-techs-ai-spending-plans-reach-725-billion', "Tom's Hardware")}). The crate holds the chips (NVIDIA, Broadcom, AMD, TSMC), the clouds (Microsoft, Alphabet, Amazon, Oracle) and the apps on top (Meta, Palantir, Apple, Tesla).</p>

      ${H2('accepted')}
      <p>Ordinary tokens go into Raydium pools as they are. Tokenized stocks are different: their issuer keeps controls over them (pause, permanent delegate). Raydium's CPMM program accepts a Token-2022 mint like that through an approval account on the chain, at the address derived from <span class="mono">["support_mint", mint]</span> under the CPMM program <span class="mono">${short(C.programs.cpmm, 6, 6)}</span>. All twelve stocks have one. AMDx and ORCLx sit in no CPMM pool yet; their approvals are already there.</p>
      <div class="box or"><b>Approvals right now</b> <span class="pill live">live</span><p data-dbadge>Reading…</p></div>

      ${H2('locked')}
      <p>Launch opens each pool with a start time a few minutes ahead and locks its LP tokens with Raydium's ${ext(C.refs.burnEarn, 'Burn &amp; Earn')} before trading starts. Raydium's docs: once locked, liquidity cannot be retrieved; it stays in the pool permanently. The lock gives the operator a Fee Key NFT, which can claim the fees the locked LP earns and nothing else. The coin's supply is fixed too: mint and freeze authority are removed when it is created.</p>
      <div class="lockd"><div class="lk-a"><b>LP tokens</b><small>proof of the pool's liquidity</small></div><div class="lk-arrow"><i></i></div><div class="lk-b"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg><b>Burn &amp; Earn</b><small>locked for good</small></div><div class="lk-arrow"><i></i></div><div class="lk-c"><b>Fee Key NFT</b><small>claims fees, nothing else</small></div></div>

      ${H2('trade')}
      <p>What happens inside one pool when someone buys $CRATE with a stock (or sells $CRATE for it):</p>
      <ol><li><b>The fee comes off the top.</b> 1% of what goes in. A buy pays it in the stock, a sell pays it in $CRATE.</li><li><b>Raydium takes its part of the fee.</b> 16% of it: 12% buys back RAY, 4% goes to Raydium's treasury.</li><li><b>The rest of the fee stays in the pool.</b> 84% of the fee is added to the pool's reserves. That is what the locked LP earns.</li><li><b>The swap follows the curve.</b> The pool keeps x × y constant (after fees), so a bigger trade moves the price more.</li><li><b>The other eleven pools follow.</b> If this pool's price drifts away from the others, arbitrage pulls them back together once the gap pays for the fees.</li></ol>
      <div class="try"><div class="lbl">Try it: one buy in one pool</div><div class="row"><span>Pool size, stock side ($)</span><input type="text" inputmode="numeric" value="20,000" data-cp></div><div class="row"><span>Buy size ($)</span><input type="text" inputmode="numeric" value="500" data-cb></div><div class="out" data-cpo></div></div>

      ${H2('split-buys')}
      <p>When you buy $CRATE on this site, your order is divided between all twelve pools. Buying the coin buys every stock it is tied to: that is the point of the crate.</p>
      <div class="sbd" data-k="sbd"><div class="sbd-sol">SOL</div><div class="sbd-mid">${S.map((s) => `<span class="sbd-t" data-s="${s.sym}">${tile(s.sym, 's')}<b>${s.sym}</b></span>`).join('')}</div><div class="sbd-cr"><span class="tile l">C</span><b>$CRATE</b></div><svg class="sbd-svg" aria-hidden="true"></svg></div>
      <p class="mu" style="margin-top:6px">Left: SOL into each stock through Jupiter. Right: each stock into $CRATE through its own Raydium pool.</p>
      <div class="try"><div class="lbl">Try it: where does a buy go?</div><div class="row"><span>You buy for (SOL)</span><input type="number" min="0.01" step="0.01" value="1" data-tb></div><div class="out c2" data-tbo></div></div>
      <h3>What happens to your SOL</h3><ol><li>Your order is cut into twelve equal slices, one per pool.</li><li>Each slice is converted to its stock at the best route Jupiter finds (0.5% slippage limit), on a route kept small enough to share one transaction with the next leg.</li><li>That stock is swapped for $CRATE in the matching pool: Jupiter is asked for the "Raydium CP" venue only (Raydium CPMM), on a direct route (3% slippage limit). This leg spends exactly what the first leg is guaranteed to deliver, so it never runs short.</li><li>A pair Jupiter cannot quote right now is left out and named; the rest of the order goes ahead.</li><li>Every transaction is simulated first; if one would fail, nothing is sent and you see why.</li><li>You approve once in your wallet. Each pair is one transaction, so it goes through entirely or not at all. If a pair's two legs do not fit in one transaction, its first leg is sent first and its second follows only after the first has landed and passed a fresh simulation; if it would not pass, the stock stays in your wallet.</li></ol>
      <p>What the first leg delivers above its guaranteed minimum, at most 0.5% of the slice, stays in your wallet as the stock. A first buy also opens a token account for each stock and one for $CRATE: about 0.0022 SOL each, Solana's rent deposit, held for as long as the account exists. The order panel counts both before you sign, and checks that the wallet has the SOL for them.</p>
      <h3>Buying elsewhere</h3><p>Raydium's own swap page and terminals such as Axiom list the coin's pairs; each order goes through the pair or route they pick. The other pools follow through arbitrage: when prices drift apart, traders buy in the cheaper pool and sell in the dearer one. With a 1% fee on each side that only starts once the gap passes about 2%.</p>

      ${H2('selling')}
      <p>A pool can only pay out the stock sitting in it: the little it opened with, plus what buyers brought in. So a sale is split between the pools in proportion to the value each one holds, swapped for that stock through its pool, then converted back to SOL through Jupiter. Each pair is again its own transaction, simulated first; the $CRATE leg has a 1% slippage limit and the SOL leg spends exactly what the $CRATE leg is guaranteed to deliver. The panel checks that the wallet holds the $CRATE before it asks Jupiter for anything.</p>

      ${H2('fees')}
      <p>Every trade in a pool pays a 1% swap fee, taken from the token going in: a buy pays it in the stock, a sell in $CRATE. Raydium keeps 16% of every fee: 12% buys back RAY and 4% goes to its treasury (${ext(C.refs.rayFees, 'protocol fees')}). The other 84% stays in the pool and belongs to its LP, which is locked; the Fee Key claims it.</p>
      <p>A claim comes out as both tokens of the pool. The two sides of a CPMM pool are always worth the same, so it is about half stock, half $CRATE: <b>the stock half is paid to holders, the $CRATE half is burned.</b></p>
      <div class="try"><div class="lbl">Try it: fees from volume</div><div class="row"><span>Trading volume over the period ($)</span><input type="text" inputmode="numeric" value="100,000" data-fv></div><div class="out" data-fvo></div></div>
      <table><thead><tr><th>Of every $100 traded</th><th class="r">Amount</th></tr></thead><tbody><tr><td>Swap fee (1%)</td><td class="r">$1.00</td></tr><tr><td>Raydium: RAY buybacks (12% of the fee)</td><td class="r">$0.12</td></tr><tr><td>Raydium: treasury (4% of the fee)</td><td class="r">$0.04</td></tr><tr><td>Locked LP (84% of the fee)</td><td class="r">$0.84</td></tr><tr><td>→ paid to holders, in the stock</td><td class="r">≈ $0.42</td></tr><tr><td>→ burned, as $CRATE</td><td class="r">≈ $0.42</td></tr></tbody></table>

      ${H2('payouts')}
      <p>Rewards are not printed: they come only from the fees. No volume means no fees and no payouts.</p>
      <ol><li><b>Harvest.</b> The operator claims each pool's locked-LP fees on Raydium with its Fee Key. They arrive half stock, half $CRATE.</li><li><b>Burn.</b> The $CRATE half is burned from the operator wallet, memo crate:burn, in the public ledger.</li><li><b>Snapshot.</b> Every $CRATE wallet is read when the round is taken.</li><li><b>Minimum.</b> Wallets with 500,000+ $CRATE (0.05% of supply) are paid. Pools, program accounts and the operator are left out.</li><li><b>Pro rata.</b> Your share is your bag divided by every eligible bag.</li><li><b>Sent.</b> The stock is sent straight to your wallet: 7 wallets per transaction, memo crate:pay:round:stock, plus a 0 SOL transfer to the ledger address. Nothing to claim, no fee to pay.</li><li><b>Dust.</b> A share worth under $0.25 rolls into the next round, never lost.</li></ol>
      <div class="try"><div class="lbl">Try it: payout simulator</div><div class="row"><span>Volume over the period ($)</span><input type="text" inputmode="numeric" value="250,000" data-pv></div><div class="row"><span>Your $CRATE</span><input type="text" inputmode="numeric" value="5,000,000" data-pb></div><div class="row"><span>Share of supply in eligible wallets</span><input type="range" min="30" max="100" value="75" data-ps></div><div class="out" data-pvo></div></div>
      <p>The first time a wallet receives a given stock, a token account is opened for it on Solana. The round pays for it (about 0.0021 SOL), not you.</p>

      ${H2('round')}
      <p>A round is one stock, paid to every eligible wallet. The operator runs it from the <a href="/console.html">console</a>, signing in their own wallet; the site never holds a key.</p>
      <div class="steps-v">${[['Harvest', 'Claim the locked LP\'s fees on Raydium with the Fee Key. Both tokens arrive in the operator wallet.'], ['Burn', 'The console burns the $CRATE that arrived: one burnChecked instruction, memo crate:burn:&lt;round&gt;, 0 SOL to the ledger tag.'], ['Snapshot', 'Every $CRATE token account is read. Pools, program-owned accounts, the operator and bags under 500,000 are left out.'], ['Plan', 'Each wallet\'s part = its bag ÷ all eligible bags × the stock on hand. Parts under $0.25 roll over. The console shows every line before anything is signed.'], ['Send', 'Seven wallets per transaction: create the token account if missing, transferChecked, memo crate:pay:&lt;round&gt;:&lt;stock&gt;:&lt;part&gt;. Signed in batches, confirmed one by one.'], ['Resume', 'If anything stops, pressing again continues from the next unconfirmed transaction. Nobody is paid twice.']].map(([t, d], i) => `<div><span class="n">${i + 1}</span><b>${t}</b><p>${d}</p></div>`).join('')}</div>
      <p>Tested: the same builder runs real rounds in LiteSVM (the Solana runtime) on mints built like xStocks, 22 of 22 checks passing, including a paused stock (the round is refused whole) and the burn.</p>

      ${H2('ledger')}
      <p>Every payout and every burn sends 0 SOL to one address that nobody holds a key for: <span class="mono">${short(C.tag, 6, 6)}</span>. That makes the whole history public:</p>
      <ol><li>Open the ledger address on ${ext(C.links.solscan(C.tag), 'Solscan')} and list its transactions.</li><li>Each one carries a memo: crate:pay:round:stock:part for a payout, crate:burn:round for a burn.</li><li>Check the signer. Only transactions signed by the operator ${C.operator ? `(<span class="mono">${short(C.operator)}</span>)` : '(published at launch)'} count; anyone can send 0 SOL to the address, but nobody else can sign as the operator.</li><li>Open the token balance changes: every wallet paid, and how much, is right there.</li></ol>
      <p>The <a href="/payouts">Payouts</a> page does exactly this in your browser, and <a href="/payouts/mine">My payouts</a> filters it to one wallet.</p>

      ${H2('addresses')}
      <p>Every account CRATE uses. Copy any of them and check it on Solscan.</p>
      <table><thead><tr><th>What</th><th>Address</th><th class="r"></th></tr></thead><tbody>
        ${addr('$CRATE mint', C.ca, 'Token-2022, 1B supply, fixed')}${addr('Operator', C.operator, 'holds the Fee Keys, signs rounds')}${addr('Ledger tag', C.tag, 'every payout and burn sends 0 SOL here')}
        ${addr('Raydium CPMM', C.programs.cpmm, 'the pool program ("Raydium CP")')}${addr('CPMM fee tier 1%', C.programs.cpmmConfig, 'AmmConfig index 1')}${addr('Raydium Lock LP', C.programs.lock, 'Burn & Earn')}${addr('Token-2022', C.programs.token22, 'the token program of every xStock')}
      </tbody></table>
      <table><thead><tr><th>Stock</th><th>Mint</th><th>Raydium approval</th></tr></thead><tbody>${S.map((s) => `<tr><td><span class="who">${tile(s.sym, 's')}<b>${s.sym}</b></span></td><td><span class="mono">${short(s.mint, 5, 5)}</span> <button class="copy" data-copy="${s.mint}">Copy</button></td><td>${ext(C.links.solscan(s.badge), `<span class="mono">${short(s.badge, 5, 5)}</span> ↗`)}</td></tr>`).join('')}</tbody></table>

      ${H2('data')}
      <p>Every number on the site is read in your browser from public sources. If a source does not answer, you see "—", never a made-up number.</p>
      <table><thead><tr><th>What</th><th>From</th><th>How often</th></tr></thead><tbody>
        <tr><td>Stock prices, 24h moves, company values</td><td>Jupiter Price API</td><td>every 30 s</td></tr>
        <tr><td>Holders, volume, liquidity, traders, organic score</td><td>Jupiter Tokens API</td><td>every 2 min</td></tr>
        <tr><td>Charts and the twelve-stock index</td><td>Jupiter chart candles (GeckoTerminal if needed)</td><td>kept in your browser 15 min to 1 h</td></tr>
        <tr><td>Each stock's Raydium pools</td><td>Raydium API</td><td>every 10 min</td></tr>
        <tr><td>The CRATE pools, after launch</td><td>Raydium API (Dexscreener if needed)</td><td>every 90 s</td></tr>
        <tr><td>Approvals, issuer controls, mint authorities</td><td>Solana RPC</td><td>every 2 min</td></tr>
        <tr><td>Payouts and burns</td><td>Solana RPC: the ledger tag's history</td><td>every 90 s (30 s on Payouts)</td></tr>
        <tr><td>Quotes and routes for split buys</td><td>Jupiter Swap API, its address tables read from Solana RPC</td><td>when you ask</td></tr>
        <tr><td>How the twelve move together</td><td>Computed in your browser from the chart candles: correlation of returns, and their standard deviation scaled to one day</td><td>with the candles</td></tr>
        <tr><td>Wall Street hours on charts</td><td>NYSE's published 2026 and 2027 calendar, holidays and 1 pm closes, New York time</td><td>fixed</td></tr>
        <tr><td>Today's crate picture</td><td>Drawn in your browser from the prices on the page; logos through this site</td><td>when you ask</td></tr>
      </tbody></table>

      ${H2('launch')}
      <p>Launch happens in this order. Each step is checked live in the launch tracker on the home page.</p>
      <ol><li><b>Create $CRATE.</b> Token-2022, 1,000,000,000 supply, mint and freeze authority removed. Check: the mint on Solscan shows no authorities.</li><li><b>Open twelve Raydium pools.</b> One per stock, fee tier 1%, each with a slice of $CRATE and a little of its stock, start time a few minutes ahead.</li><li><b>Lock every LP.</b> Burn &amp; Earn on all twelve before their start time. Check: Raydium reports the LP as locked.</li><li><b>Publish.</b> The contract address and the operator wallet go into the site. The tracker, the pools and the ledger start reading them.</li><li><b>Trading opens.</b> Split buys on this site go live; every terminal can trade any single pair.</li><li><b>First round.</b> Once the pools have earned fees worth sending, the first harvest, burn and payout go out and appear in the ledger.</li></ol>

      ${H2('proof')}
      <p>The <a href="/proof">Proof</a> page reads everything live: the coin's authorities and supply, every pool's account, how much of its LP is locked, its fees and fee tier, every Raydium approval, the issuer controls of all twelve stocks, the burns and the payout ledger.</p>
      <p>Its <b>self-check</b> runs every data path the site uses, in your browser, and shows how long each took: prices, token stats, chart candles, the site's own candles endpoint, Raydium's API, the twelve approvals, the issuer controls, a SOL-to-stock route, a real swap transaction built with its address tables (not signed, not sent), the $CRATE leg through Raydium CP after launch, the RPC and the ledger. A copy of the report is one click away. <a href="/proof?run=1">Run it now</a>.</p>

      ${H2('hood')}
      <table><tbody>
        <tr><td><b>Coin</b></td><td>Token-2022, 1,000,000,000 supply. Mint and freeze authority removed at creation.</td></tr>
        <tr><td><b>Pools</b></td><td>Raydium CPMM, program <span class="mono">${C.programs.cpmm}</span>, fee tier 1% (AmmConfig <span class="mono">${C.programs.cpmmConfig}</span>). One per stock, opened with a slice of $CRATE and a little of the stock.</td></tr>
        <tr><td><b>Lock</b></td><td>Raydium Burn &amp; Earn, program <span class="mono">${C.programs.lock}</span> (Raydium Lock LP). LP locked for good; the Fee Key NFT claims its fees.</td></tr>
        <tr><td><b>Swap fee</b></td><td>1% per trade, from the token going in. Raydium keeps 16% (12% RAY buybacks, 4% treasury); 84% to the locked LP.</td></tr>
        <tr><td><b>Payouts</b></td><td>Harvested by the operator. The $CRATE half is burned (burnChecked, memo crate:burn); the stock half is sent by bag size from the <a href="/console.html">console</a>: create-idempotent token account + transferChecked, 7 wallets per transaction, memo and ledger tag.</td></tr>
        <tr><td><b>Ledger</b></td><td>Every payout and burn sends 0 SOL to <span class="mono">${C.tag}</span>. Reading that address lists every round; there is no private database.</td></tr>
        <tr><td><b>Split buys</b></td><td>Jupiter quote + swap-instructions per leg, composed into one v0 transaction per pair with address lookup tables, simulated before signing.</td></tr>
        <tr><td><b>Charts</b></td><td>Jupiter's chart data for each stock's token on Solana, in USD (GeckoTerminal as a fallback). The twelve-stock index is their equal-weight average.</td></tr>
        <tr><td><b>Signing</b></td><td>Transactions are prepared in your browser and signed in your wallet. The site never holds keys and cannot move funds.</td></tr>
      </tbody></table>

      ${H2('wrong')}
      <table><thead><tr><th>If this happens</th><th>Then</th></tr></thead><tbody>
        <tr><td>An issuer pauses a stock</td><td>That pool cannot trade and that stock cannot be paid until the pause lifts. A round in it is refused whole, so nobody is half-paid. The other eleven carry on.</td></tr>
        <tr><td>One slice of a split buy would fail</td><td>It fails in simulation, before your wallet is asked. Nothing is sent and you see which pair and why.</td></tr>
        <tr><td>The price moves after the quote</td><td>Slippage limits stop the leg (1% for SOL to the stock, 3% for the stock to $CRATE). That pair is not filled; you keep your SOL.</td></tr>
        <tr><td>Jupiter, Raydium or an RPC does not answer</td><td>The site shows "—" and tries again; a second RPC takes over. Buying waits until quotes come back.</td></tr>
        <tr><td>One pool drifts from the others</td><td>Arbitrage pulls it back once the gap pays for the fees on both sides, about 2%.</td></tr>
        <tr><td>A round is late</td><td>Fees keep building up in the locked LP and can be claimed later. Every round that was sent, and every one that was not, is visible in the ledger.</td></tr>
        <tr><td>A stock's UI multiplier changes</td><td>That is how the issuer reflects corporate actions. Wallets show raw amount × multiplier; each stock page shows the multiplier live.</td></tr>
      </tbody></table>

      ${H2('risks')}
      <ul><li><b>$CRATE can go to zero.</b> Nothing on this site is investment advice. Holding $CRATE is not owning the shares; only what is paid to you is yours.</li><li><b>Stock tokens are controlled by their issuer.</b> Every xStock has pausable and permanent-delegate extensions held by Backed. A pause stops trading and payouts in that stock until it lifts.</li><li><b>Not for US persons.</b> xStocks are offered to non-U.S. persons only.</li><li><b>Thin markets outside trading hours.</b> Converting SOL to a stock can cost more at night and on weekends.</li><li><b>Thin pools.</b> Twelve pools split the liquidity, so each trade moves its pool's price more.</li><li><b>Prices can differ between pairs</b> until arbitrage closes the gap.</li><li><b>Companies push back.</b> By late October more than 30 companies, Microsoft and Alphabet among them, had objected to tokenized trading of their shares (${ext(C.refs.thestreet, 'TheStreet')}).</li><li><b>Raydium takes its cut.</b> 16% of every fee goes to Raydium. Fees only exist when people trade.</li><li><b>A person presses send.</b> Rounds are harvested, burned and sent by the operator; a missed round is visible to everyone in the ledger.</li></ul>

      ${H2('glossary')}
      <dl class="gloss">${[['xStock', 'A share of a listed company as a token on Solana, issued by Backed and backed 1:1, according to its issuer.'], ['Token-2022', 'Solana\'s newer token program. It lets an issuer add controls such as a pause or a permanent delegate.'], ['Pause', 'An issuer control: while a mint is paused, its tokens cannot move.'], ['Permanent delegate', 'An issuer control: a set address can move or burn the token in any account.'], ['Scaled UI amount', 'A multiplier the issuer sets for corporate actions; wallets show raw amount × multiplier.'], ['CPMM', 'Raydium\'s constant-product pool: two tokens, x × y = k. Jupiter calls it "Raydium CP".'], ['Fee tier', 'The swap fee a pool is created with, fixed for its life. CRATE\'s pools use 1%.'], ['LP tokens', 'The receipt for a pool\'s liquidity. Whoever holds them can withdraw it, unless they are locked.'], ['Burn & Earn', 'Raydium\'s permanent LP lock. The liquidity stays in the pool forever; its fees can still be claimed.'], ['Fee Key', 'The NFT Burn & Earn gives back. It claims the locked LP\'s fees and can do nothing else.'], ['Approval account', 'The account Raydium\'s CPMM keeps for each Token-2022 mint it accepts.'], ['Split buy', 'One order cut into twelve slices, one per pool, each its own transaction.'], ['Harvest', 'Claiming the locked LP\'s fees with the Fee Key.'], ['Round', 'One stock, paid to every wallet with 500,000+ $CRATE, by bag size.'], ['Ledger tag', 'The address every payout and burn sends 0 SOL to, so the full history can be read on chain.'], ['Dust', 'A share worth under $0.25. It rolls into the next round instead of being sent.'], ['Arbitrage', 'Trades that buy where a price is low and sell where it is high, pulling the twelve pools back in line.']].map(([t, d]) => `<dt>${t}</dt><dd>${d}</dd>`).join('')}</dl>

      ${H2('questions')}
      <h3>What do I get?</h3><p>Shares of the twelve AI giants, as xStocks, sent to your wallet by bag size: the stock half of what the pools earn.</p>
      <h3>Do I have to claim?</h3><p>No. Hold 500,000+ $CRATE when a round is taken.</p>
      <h3>How much do I need to hold?</h3><p>500,000 $CRATE, 0.05% of the supply. The minimum keeps rounds from turning into dust.</p>
      <h3>How often are rounds sent?</h3><p>When a pool's fees are worth sending. There is no fixed schedule; every round sent shows in the ledger.</p>
      <h3>Why half stock, half $CRATE?</h3><p>A Raydium CPMM pool earns in both of its tokens, and a claim comes out in the pool's own ratio. The stock goes to holders; the $CRATE is burned so it cannot be sold back into the pools.</p>
      <h3>Can more $CRATE ever be made?</h3><p>No. Mint authority is removed at creation. Burns only take supply away.</p>
      <h3>Can the liquidity be pulled?</h3><p>No. Every pool's LP is locked with Raydium's Burn &amp; Earn: it cannot be withdrawn, only its fees claimed.</p>
      <h3>Can I buy just one pair?</h3><p>Yes. Any pair trades on its own on Raydium and on every terminal. A buy on this site covers all twelve at once.</p>
      <h3>What if a stock gets paused?</h3><p>That pool and that stock's payouts wait until the issuer lifts the pause. The other eleven carry on.</p>
      <h3>Is CRATE part of Raydium?</h3><p>No. CRATE uses Raydium's public pools like anyone can. It is not affiliated with or endorsed by Raydium, Backed or any of the twelve companies.</p>
      <h3>Which wallets work?</h3><p>Any Solana wallet. Phantom, Solflare and Backpack show Token-2022 stocks.</p>
      <h3>Where do I see payouts?</h3><p>On <a href="/payouts">Payouts</a>, and for one wallet on <a href="/payouts/mine">My payouts</a>.</p>
      <h3>Is this investment advice?</h3><p>No. $CRATE can go to zero, and nothing on this site says otherwise.</p>
    </article></div>`;
    $$('[data-copy]', view).forEach((b) => b.addEventListener('click', () => copy(b.dataset.copy, 'Address copied')));
    // toc: the section whose heading last passed the top third of the screen is the one being read
    const my = viewSeq; let raf = 0;
    const spy = () => { raf = 0; if (viewSeq !== my) return removeEventListener('scroll', onScroll); let cur = sec[0][0]; for (const [id] of sec) { const el = document.getElementById(id); if (el && el.getBoundingClientRect().top < innerHeight * 0.33) cur = id; } $$('[data-toc]').forEach((a) => { const on = a.dataset.toc === cur; a.classList.toggle('on', on); if (on && a.parentNode.scrollHeight > a.parentNode.clientHeight) { const p = a.parentNode; if (a.offsetTop < p.scrollTop + 40 || a.offsetTop > p.scrollTop + p.clientHeight - 60) p.scrollTop = a.offsetTop - p.clientHeight / 2; } }); };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(spy); };
    addEventListener('scroll', onScroll, { passive: true }); setTimeout(spy, 60);
    // the split-buy diagram: lines drawn from the real positions, dots running along them
    const sbd = $('[data-k="sbd"]');
    const drawSbd = () => {
      if (!sbd || !sbd.isConnected) return; const R0 = sbd.getBoundingClientRect(); const svg = $('.sbd-svg', sbd); svg.setAttribute('viewBox', `0 0 ${R0.width} ${R0.height}`); svg.setAttribute('width', R0.width); svg.setAttribute('height', R0.height);
      const at = (el, side) => { const r = el.getBoundingClientRect(); return [side === 'l' ? r.left - R0.left : side === 'r' ? r.right - R0.left : r.left - R0.left + r.width / 2, r.top - R0.top + r.height / 2]; };
      const [sx, sy] = at($('.sbd-sol', sbd), 'r'), [cx, cy] = at($('.sbd-cr .tile', sbd), 'l'); const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
      let h = '';
      $$('.sbd-t', sbd).forEach((t, i) => { const [ax, ay] = at(t, 'l'), [bx, by] = at(t, 'r'); const d1 = `M${sx},${sy} C${(sx + ax) / 2},${sy} ${(sx + ax) / 2},${ay} ${ax - 4},${ay}`, d2 = `M${bx + 4},${by} C${(bx + cx) / 2},${by} ${(bx + cx) / 2},${cy} ${cx},${cy}`;
        h += `<path d="${d1}" class="l1"/><path d="${d2}" class="l2"/>`;
        if (motion) h += `<circle r="3" class="d1"><animateMotion dur="2.4s" begin="${(i * 0.17).toFixed(2)}s" repeatCount="indefinite" path="${d1}"/></circle><circle r="3.2" class="d2"><animateMotion dur="2.4s" begin="${(1.2 + i * 0.17).toFixed(2)}s" repeatCount="indefinite" path="${d2}"/></circle>`; });
      svg.innerHTML = h;
    };
    if (sbd) { const ro = new ResizeObserver(() => { if (viewSeq !== my) return ro.disconnect(); drawSbd(); }); ro.observe(sbd); setTimeout(drawSbd, 120); }
    const num = (v) => Number(String(v).replace(/[^0-9.]/g, '')) || 0;
    function tries() {
      const sol = Number($('[data-tb]').value) || 0;
      $('[data-tbo]').innerHTML = S.map((s) => `<div><span>${s.sym} pool</span><span>${(sol / 12).toFixed(4)} SOL → ${s.sym} → $CRATE</span></div>`).join('') + `<div class="tot"><span>Your $CRATE</span><span>from all twelve pools at once</span></div>`;
      const v = num($('[data-fv]').value);
      $('[data-fvo]').innerHTML = `<div><span>Swap fees paid by traders (1%)</span><span>${usd(v * 0.01)}</span></div><div><span>Kept by Raydium (16%)</span><span>${usd(v * (0.01 - LPF))}</span></div><div><span>Earned by the locked LP (84%)</span><span>${usd(v * LPF)}</span></div><div><span>$CRATE half, burned</span><span>${usd(v * HOLD)}</span></div><div class="tot"><span>Stock half, paid to holders</span><span>${usd(v * HOLD)}</span></div>`;
      const pv = num($('[data-pv]').value), pb = num($('[data-pb]').value), ps = Number($('[data-ps]').value) / 100;
      const ok = pb >= C.minHold, part = ok ? (pv * HOLD) * Math.min(1, pb / (C.supply * ps)) : 0;
      $('[data-pvo]').innerHTML = `<div><span>Paid to all holders (the stock half)</span><span>${usd(pv * HOLD)}</span></div><div><span>Eligible supply (${Math.round(ps * 100)}%)</span><span>${int(C.supply * ps)}</span></div><div class="tot"><span>Your part</span><span>${ok ? usd(part) + ', in the twelve stocks' : 'under the 500,000 minimum'}</span></div>`;
      // constant product: both sides of the pool worth the same; a buy brings the stock in and takes $CRATE out
      const P = num($('[data-cp]').value), b = num($('[data-cb]').value);
      if (P > 0 && b > 0) { const fee = b * C.feePct / 100, inn = b - fee, Q = P, out = (Q * inn) / (P + inn), keep = fee * C.lpPct / 100, p1 = (P + inn + keep) / (Q - out), impact = (p1 - 1) * 100;
        $('[data-cpo]').innerHTML = `<div><span>Fee (1%)</span><span>${usd(fee)}: ${usd(fee - keep)} to Raydium, ${usd(keep)} stays in the pool</span></div><div><span>You get</span><span>${((out / Q) * 100).toFixed(2)}% of the pool's $CRATE</span></div><div><span>Average price vs. before</span><span>+${((b / out - 1) * 100).toFixed(2)}%</span></div><div class="tot"><span>Pool price after the buy</span><span>+${impact.toFixed(2)}%</span></div>`; }
      else $('[data-cpo]').innerHTML = '<div><span>Enter a pool size and a buy size</span><span>—</span></div>';
    }
    $$('[data-tb],[data-fv],[data-pv],[data-pb],[data-ps],[data-cp],[data-cb]').forEach((i) => i.addEventListener('input', tries)); tries();
    function upd() {
      $$('[data-dpx]').forEach((td) => { const p = D.prices[td.dataset.dpx]; td.innerHTML = p ? `${usd(p.usd)} <span class="${cls(p.ch)}">${pct(p.ch)}</span>` : '—'; });
      const b = D.badges; const el = $('[data-dbadge]'); if (el) el.textContent = b ? `${Object.values(b).filter(Boolean).length} of 12 stocks have their CPMM approval on chain: ${S.filter((s) => b[s.sym]).map((s) => s.sym).join(', ')}.` : 'Reading…';
      const r = D.ray, er = $('[data-dray]'); if (er) er.textContent = r && Object.keys(r).length ? `${S.filter((s) => r[s.sym]).map((s) => s.sym + ' ' + r[s.sym].pools + (r[s.sym].more ? '+' : '')).join(' · ')} pools. ${usd(S.reduce((a, s) => a + ((r[s.sym] || {}).tvl || 0), 0))} in them, ${usd(S.reduce((a, s) => a + ((r[s.sym] || {}).vol24 || 0), 0))} traded in 24h. Counted per stock, top 100 pools by liquidity, from Raydium's API.` : 'Reading Raydium…';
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
