// CRATE live reads. Everything comes from public endpoints in the visitor's browser:
// Jupiter (prices, token stats, quotes), Solana RPC (badges, mint, balances, ledger), Dexscreener (pool discovery), Meteora (pool state).
(function () {
  const C = window.CRATE;
  const bySym = Object.fromEntries(C.stocks.map((s) => [s.sym, s]));
  const byMint = Object.fromEntries(C.stocks.map((s) => [s.mint, s]));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function getJSON(url, opt = {}, tries = 2) {
    let last;
    for (let i = 0; i < tries; i++) {
      try {
        const r = await fetch(url, { ...opt, signal: AbortSignal.timeout(opt.timeout || 12000) });
        if (r.status === 429) { await sleep(900 * (i + 1)); continue; }
        if (!r.ok) throw new Error(url.split('?')[0] + ' answered ' + r.status);
        return await r.json();
      } catch (e) { last = e; await sleep(400); }
    }
    throw last || new Error('no answer');
  }

  // ---- Solana RPC with fallback ------------------------------------------------
  let rpcIdx = 0;
  async function rpc(method, params) {
    let last;
    for (let k = 0; k < C.rpc.length; k++) {
      const url = C.rpc[(rpcIdx + k) % C.rpc.length];
      try {
        const j = await getJSON(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), timeout: 15000 }, 1);
        if (j.error) throw new Error(j.error.message || 'rpc error');
        rpcIdx = (rpcIdx + k) % C.rpc.length; return j.result;
      } catch (e) { last = e; }
    }
    throw last;
  }
  async function multiple(keys, opts = { encoding: 'base64', dataSlice: { offset: 0, length: 0 } }) {
    const out = [];
    for (let i = 0; i < keys.length; i += 10) { const r = await rpc('getMultipleAccounts', [keys.slice(i, i + 10), opts]); out.push(...r.value); }
    return out;
  }

  // ---- prices: Jupiter price v3 (token price, 24h change, the company's own market cap) ---------------------
  async function prices() {
    const ids = C.stocks.map((s) => s.mint).concat(C.ca ? [C.ca] : []);
    const j = await getJSON(C.api.price + ids.join(','));
    const out = {};
    for (const s of C.stocks) {
      const p = j[s.mint]; if (!p) continue;
      out[s.sym] = { usd: p.usdPrice, ch: p.priceChange24h, coMcap: p.stockData && p.stockData.mcap, liq: p.liquidity, mult: p.scaledUiConfig && p.scaledUiConfig.multiplier };
    }
    if (C.ca && j[C.ca]) out.CRATE = { usd: j[C.ca].usdPrice, ch: j[C.ca].priceChange24h, liq: j[C.ca].liquidity };
    return out;
  }

  // ---- token stats: holders and 24h on-chain volume of each xStock (Jupiter tokens v2) -----------------------
  async function stats() {
    const j = await getJSON(C.api.tokens + C.stocks.map((s) => s.mint).join(','));
    const out = {};
    for (const t of j || []) {
      const s = byMint[t.id]; if (!s) continue;
      const d = t.stats24h || {};
      const h1 = t.stats1h || {}, h6 = t.stats6h || {}, m5 = t.stats5m || {};
      out[s.sym] = {
        holders: t.holderCount, vol: (d.buyVolume || 0) + (d.sellVolume || 0), trades: (d.numBuys || 0) + (d.numSells || 0), tokenMcap: t.mcap, verified: t.isVerified,
        icon: t.icon, organic: t.organicScore, liq: t.liquidity, circ: t.circSupply, first: t.firstPool && t.firstPool.createdAt,
        ch5m: m5.priceChange, ch1h: h1.priceChange, ch6h: h6.priceChange, ch24h: d.priceChange,
        traders: d.numTraders, netBuyers: d.numNetBuyers, holderChange: d.holderChange, buyVol: d.buyVolume, sellVol: d.sellVolume, buys: d.numBuys, sells: d.numSells, organicBuyers: d.numOrganicBuyers
      };
    }
    return out;
  }

  // ---- Meteora token badges: the account DAMM v2 requires before a Token-2022 stock can be paired -------------------
  async function badges() {
    const v = await multiple(C.stocks.map((s) => s.badge));
    const out = {};
    C.stocks.forEach((s, i) => { out[s.sym] = !!(v[i] && v[i].owner === C.programs.dammV2); });
    return out;
  }

  // ---- the twelve stock mints, read from Solana: the issuer's Token-2022 controls (pause, delegate, UI multiplier, hook) ----
  async function mintExt() {
    const v = await multiple(C.stocks.map((s) => s.mint), { encoding: 'jsonParsed' });
    const out = {}; const now = Date.now() / 1000;
    C.stocks.forEach((s, i) => {
      const info = v[i] && v[i].data && v[i].data.parsed && v[i].data.parsed.info; if (!info) return;
      const ex = Object.fromEntries((info.extensions || []).map((e) => [e.extension, e.state || {}]));
      const sc = ex.scaledUiAmountConfig || null;
      const mult = sc && sc.multiplier != null ? Number(sc.multiplier) : null, next = sc && sc.newMultiplier != null ? Number(sc.newMultiplier) : null, nextAt = sc && sc.newMultiplierEffectiveTimestamp != null ? Number(sc.newMultiplierEffectiveTimestamp) : null;
      out[s.sym] = {
        pausable: !!ex.pausableConfig, paused: ex.pausableConfig ? !!ex.pausableConfig.paused : null,
        delegate: !!(ex.permanentDelegate && ex.permanentDelegate.delegate), mult, next, nextAt, eff: next != null && nextAt != null && now >= nextAt ? next : mult,
        hasHook: !!ex.transferHook, hook: ex.transferHook ? ex.transferHook.programId || null : null, ct: !!ex.confidentialTransferMint,
        name: ex.tokenMetadata ? ex.tokenMetadata.name : null, state: ex.defaultAccountState ? ex.defaultAccountState.accountState : null,
        mintAuth: !!info.mintAuthority, freezeAuth: !!info.freezeAuthority, decimals: info.decimals,
        supply: info.supply != null ? Number(info.supply) / 10 ** info.decimals : null, exts: (info.extensions || []).map((e) => e.extension)
      };
    });
    return out;
  }

  // ---- price history of each stock: its top Solana pool on GeckoTerminal, candles in USD ------------------------------
  // GeckoTerminal's free API allows about 30 calls a minute per visitor, so calls go out one at a time, ~2 s apart,
  // back off when refused, and every answer is kept in this browser (localStorage) so a second visit is instant.
  const GT = 'https://api.geckoterminal.com/api/v2/networks/solana';
  const store = (() => { try { const k = '__crate_t'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return localStorage; } catch (e) { try { return sessionStorage; } catch (e2) { return null; } } })();
  const cget = (k, ttl) => { try { const v = store && JSON.parse(store.getItem('crate:' + k) || 'null'); if (v && Date.now() - v.t < ttl) return v.d; } catch (e) {} return null; };
  const cset = (k, d) => { try { store && store.setItem('crate:' + k, JSON.stringify({ t: Date.now(), d })); } catch (e) {} };
  const gq = []; let gBusy = false, gGap = 0, gDone = 0;
  function gtFetch(url, prio) { return new Promise((res, rej) => { const job = { url, res, rej, tries: 0 }; if (prio) gq.unshift(job); else gq.push(job); pump(); }); }
  async function pump() {
    if (gBusy || !gq.length) return; gBusy = true; const job = gq.shift();
    try { const r = await fetch(job.url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error('GeckoTerminal answered ' + r.status); job.res(await r.json()); gDone++; gGap = gDone < 4 ? 350 : 2100; }
    catch (e) { job.tries++; if (job.tries < 4) { gq.unshift(job); gGap = 5000 * job.tries; } else { job.rej(e); gGap = 2100; } }
    setTimeout(() => { gBusy = false; pump(); }, gGap);
  }
  const gtQueued = () => gq.length + (gBusy ? 1 : 0);
  let gtp = null;
  async function gtPools() {
    const c = cget('gtpools', 24 * 3600e3); if (c) return c;
    if (!gtp) gtp = gtFetch(`${GT}/tokens/multi/${C.stocks.map((s) => s.mint).join(',')}?include=top_pools`, true).then((j) => {
      const out = {};
      for (const t of (j && j.data) || []) { const s = byMint[t.attributes && t.attributes.address]; const p = t.relationships && t.relationships.top_pools && t.relationships.top_pools.data && t.relationships.top_pools.data[0]; if (s && p) out[s.sym] = String(p.id).replace(/^solana_/, ''); }
      cset('gtpools', out); return out;
    }).finally(() => { gtp = null; });
    return gtp;
  }
  const TF = { '1d': ['minute', 15, 96, 180e3], '7d': ['hour', 1, 168, 900e3], '30d': ['hour', 4, 180, 1800e3], '90d': ['day', 1, 90, 3600e3] };
  // first choice: this site's own /api/candles, one cached answer with all twelve series (see api/candles.js)
  const apiMemo = {};
  function apiSeries(tf) {
    const c = cget('api:' + tf, TF[tf][3]); if (c) return Promise.resolve(c);
    if (!apiMemo[tf]) apiMemo[tf] = getJSON('/api/candles?tf=' + tf, { timeout: 65000 }, 1).then((j) => { if (!j || !j.series) throw new Error('no series'); cset('api:' + tf, j.series); return j.series; }).catch((e) => { setTimeout(() => { delete apiMemo[tf]; }, 30000); throw e; });
    return apiMemo[tf];
  }
  async function history(sym, tf = '7d', prio = false) {
    const key = 'h:' + sym + ':' + tf, spec = TF[tf]; const c = cget(key, spec[3]); if (c) return c;
    try { const all = await apiSeries(tf); if (all[sym] && all[sym].length > 1) { cset(key, all[sym]); return all[sym]; } } catch (e) {}
    // fallback: straight to GeckoTerminal from this browser, paced
    const pools = await gtPools(); const pool = pools[sym]; if (!pool) throw new Error('no Solana pool listed for ' + sym);
    const j = await gtFetch(`${GT}/pools/${pool}/ohlcv/${spec[0]}?aggregate=${spec[1]}&limit=${spec[2]}&currency=usd&token=${bySym[sym].mint}`, prio);
    const list = (j && j.data && j.data.attributes && j.data.attributes.ohlcv_list) || [];
    const pts = list.map((x) => [x[0], x[4]]).filter((x) => x[1] > 0).reverse();
    cset(key, pts); return pts;
  }

  // ---- the $CRATE mint: authorities, supply, program ------------------------------------------------------
  async function mintInfo() {
    if (!C.ca) return null;
    const r = await rpc('getAccountInfo', [C.ca, { encoding: 'jsonParsed' }]);
    if (!r || !r.value) return { missing: true };
    const info = r.value.data && r.value.data.parsed && r.value.data.parsed.info;
    return {
      program: r.value.owner, t22: r.value.owner === C.programs.token22,
      mintAuthority: info && info.mintAuthority, freezeAuthority: info && info.freezeAuthority,
      supply: info ? Number(info.supply) / 10 ** info.decimals : null, decimals: info && info.decimals,
      extensions: ((info && info.extensions) || []).map((e) => e.extension)
    };
  }

  // ---- the pools: every CRATE / stock pool on Meteora DAMM v2, found through Dexscreener, state from Meteora --------
  async function pools() {
    if (!C.ca) return null;
    const list = await getJSON(C.api.pairs + C.ca);
    const found = {};
    for (const p of list || []) {
      if (p.dexId !== 'meteora' || !(p.labels || []).includes('DYN2')) continue;
      const other = p.baseToken.address === C.ca ? p.quoteToken.address : p.baseToken.address;
      const s = byMint[other]; if (!s) continue;
      const cur = found[s.sym];
      if (!cur || (p.liquidity && p.liquidity.usd || 0) > cur.liqUsd) found[s.sym] = { pool: p.pairAddress, liqUsd: (p.liquidity && p.liquidity.usd) || 0, vol24: (p.volume && p.volume.h24) || 0, tx24: p.txns && p.txns.h24 ? p.txns.h24.buys + p.txns.h24.sells : 0 };
    }
    const syms = Object.keys(found);
    await Promise.all(syms.map(async (sym, i) => {
      await sleep(i * 120);
      try {
        const m = await getJSON(C.api.meteora + found[sym].pool);
        const cfg = m.pool_config || {};
        Object.assign(found[sym], {
          tvl: m.tvl, locked: m.tvl > 0 ? Math.min(1, (m.permanent_lock_liquidity || 0) / m.tvl) : null,
          fees24: m.fees && m.fees['24h'], vol24m: m.volume && m.volume['24h'], feesAll: m.cumulative_metrics && m.cumulative_metrics.fees,
          baseFee: cfg.base_fee_pct, protocolFee: cfg.protocol_fee_pct, collect: cfg.collect_fee_mode
        });
      } catch (e) { found[sym].err = e.message; }
    }));
    return found;
  }

  // ---- a wallet: $CRATE and the twelve stocks it holds ------------------------------------------------------
  async function walletBalances(owner) {
    const out = {};
    for (const prog of [C.programs.token22, C.programs.token]) {
      const r = await rpc('getTokenAccountsByOwner', [owner, { programId: prog }, { encoding: 'jsonParsed' }]);
      for (const a of (r && r.value) || []) {
        const i = a.account.data.parsed.info; const t = i.tokenAmount;
        const cur = out[i.mint] || { raw: 0n, dec: t.decimals, ui: 0 };
        cur.raw += BigInt(t.amount); cur.ui += Number(t.uiAmount || 0); out[i.mint] = cur;
      }
    }
    const sol = await rpc('getBalance', [owner]);
    return { tokens: out, sol: (sol && sol.value || 0) / 1e9 };
  }

  // ---- the payout ledger: every round signed by the operator that touches the tag address -------------------------
  async function ledger(limit = 60) {
    const sigs = await rpc('getSignaturesForAddress', [C.tag, { limit }]);
    const rows = [];
    for (const s of sigs || []) {
      if (s.err) continue;
      const memo = s.memo || '';
      const m = /crate:pay:(\d+):([A-Za-z]+):(\d+\/\d+)/.exec(memo);
      if (!m) continue;
      rows.push({ sig: s.signature, time: s.blockTime, round: +m[1], asset: m[2], part: m[3] });
    }
    // only rounds the operator signed count; before the operator is published nothing can be checked, so nothing is listed
    if (!C.operator) return [];
    const checked = [];
    for (const r of rows.slice(0, 30)) {
      try {
        const tx = await rpc('getTransaction', [r.sig, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 }]);
        const signer = tx && tx.transaction.message.accountKeys.find((k) => k.signer);
        if (signer && (signer.pubkey === C.operator)) {
          let paid = 0, wallets = 0; const to = [];
          const pre = new Map((tx.meta.preTokenBalances || []).map((b) => [b.accountIndex, b]));
          for (const b of tx.meta.postTokenBalances || []) {
            if (b.owner === C.operator) continue;
            const a0 = pre.get(b.accountIndex) ? Number(pre.get(b.accountIndex).uiTokenAmount.uiAmount || 0) : 0;
            const a1 = Number(b.uiTokenAmount.uiAmount || 0);
            if (a1 > a0) { paid += a1 - a0; wallets++; to.push(b.owner); }
          }
          checked.push({ ...r, paid, wallets, to });
        }
      } catch (e) {}
    }
    return checked;
  }

  // ---- a buy, quoted by Jupiter: how SOL is routed into $CRATE across the stock pools --------------------------
  async function quote(sol) {
    if (!C.ca) return null;
    const amt = Math.round(sol * 1e9);
    const j = await getJSON(`${C.api.quote}?inputMint=${C.sol}&outputMint=${C.ca}&amount=${amt}&slippageBps=300&restrictIntermediateTokens=false`);
    const legs = (j.routePlan || []).map((r) => ({ label: r.swapInfo.label, inMint: r.swapInfo.inputMint, outMint: r.swapInfo.outputMint, pct: r.percent, amm: r.swapInfo.ammKey }));
    return { out: Number(j.outAmount), impact: Number(j.priceImpactPct || 0) * 100, legs };
  }

  async function cratePrice() {
    if (!C.ca) return null;
    try { const j = await getJSON(C.api.tokens + C.ca); const t = (j || [])[0]; return t ? { usd: t.usdPrice, mcap: t.mcap, holders: t.holderCount, liq: t.liquidity, ch: t.stats24h && t.stats24h.priceChange } : null; } catch (e) { return null; }
  }

  window.LIVE = { rpc, multiple, prices, stats, badges, mintExt, mintInfo, pools, walletBalances, ledger, quote, cratePrice, gtPools, history, gtQueued, bySym, byMint, getJSON };
})();
