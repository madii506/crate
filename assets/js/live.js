// CRATE live reads. Everything comes from public endpoints in the visitor's browser:
// Jupiter (prices, token stats, quotes, charts), Solana RPC (Raydium approvals, mint, balances, ledger), Raydium's API (pools).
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

  // ---- Raydium CPMM approvals: the account the CPMM program keeps for each Token-2022 mint it accepts ("support_mint" + mint) ----
  async function badges() {
    const v = await multiple(C.stocks.map((s) => s.badge));
    const out = {};
    C.stocks.forEach((s, i) => { out[s.sym] = !!(v[i] && v[i].owner === C.programs.cpmm); });
    return out;
  }

  // ---- each stock on Raydium today: its pools there (all types), the value in them and their 24h volume ------------
  const RAY = C.api.raydium;
  const rayPools = (mint, type = 'all', size = 100) => getJSON(`${RAY}/pools/info/mint?mint1=${mint}&poolType=${type}&poolSortField=liquidity&sortType=desc&pageSize=${size}&page=1`, {}, 2).then((j) => (j && j.data) || { data: [] });
  async function rayMarkets() {
    const c = cget('ray2', 600e3); if (c) return c;
    const out = {};
    await Promise.all(C.stocks.map(async (s, i) => {
      await sleep(i * 60);
      try {
        const d = await rayPools(s.mint); const list = d.data || [];
        out[s.sym] = { pools: list.length, more: !!d.hasNextPage, cpmm: list.filter((p) => p.programId === C.programs.cpmm).length, tvl: list.reduce((a, p) => a + (p.tvl || 0), 0), vol24: list.reduce((a, p) => a + ((p.day && p.day.volume) || 0), 0), top: list[0] ? { id: list[0].id, pair: (list[0].mintA.symbol || '?') + ' / ' + (list[0].mintB.symbol || '?'), tvl: list[0].tvl, type: list[0].type, prog: list[0].programId } : null };
      } catch (e) {}
    }));
    if (Object.keys(out).length) cset('ray2', out);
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
  // first choice: Jupiter's own chart data for the token (USD), all twelve at once, no key needed
  const JTF = { '1d': ['15_MINUTE', 96], '7d': ['1_HOUR', 168], '30d': ['4_HOUR', 180], '90d': ['1_DAY', 90] };
  async function jupHistory(sym, tf) {
    const [iv, n] = JTF[tf];
    const j = await getJSON(`https://datapi.jup.ag/v2/charts/${bySym[sym].mint}?interval=${iv}&to=${Date.now()}&candles=${n}&type=price&quote=usd`, {}, 2);
    return ((j && j.candles) || []).map((x) => [x.time, Number(x.close)]).filter((x) => x[1] > 0).sort((a, b) => a[0] - b[0]);
  }
  async function history(sym, tf = '7d', prio = false) {
    const key = 'h:' + sym + ':' + tf, spec = TF[tf]; const c = cget(key, spec[3]); if (c) return c;
    try { const pts = await jupHistory(sym, tf); if (pts.length > 1) { cset(key, pts); return pts; } } catch (e) {}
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

  // ---- the pools: every CRATE / stock pool on Raydium CPMM, read from Raydium's API (Dexscreener if that is down) --------
  // fees24/7/30 = what the locked LP earned (the trade fee minus Raydium's 12% + 4%); locked = LP burned or locked, as Raydium reports it
  async function pools() {
    if (!C.ca) return null;
    const found = {};
    try {
      const d = await rayPools(C.ca, 'standard');
      for (const p of d.data || []) {
        if (p.programId !== C.programs.cpmm) continue;
        const other = p.mintA.address === C.ca ? p.mintB.address : p.mintA.address;
        const s = byMint[other]; if (!s) continue;
        if (found[s.sym] && found[s.sym].tvl >= (p.tvl || 0)) continue;
        const cfg = p.config || {}; const cut = ((cfg.protocolFeeRate || 0) + (cfg.fundFeeRate || 0)) / 1e6; const lp = 1 - cut;
        const fee = (k) => (p[k] && p[k].volumeFee != null ? p[k].volumeFee * lp : null);
        found[s.sym] = {
          pool: p.id, tvl: p.tvl, locked: p.burnPercent != null ? Math.min(1, p.burnPercent / 100) : null,
          vol24: p.day && p.day.volume, fees24: fee('day'), fees7: fee('week'), fees30: fee('month'),
          feePct: cfg.tradeFeeRate != null ? cfg.tradeFeeRate / 1e4 : p.feeRate * 100, rayPct: Math.round(cut * 100), cfg: cfg.id,
          lpMint: p.lpMint && p.lpMint.address, stockSide: p.mintA.address === C.ca ? p.mintAmountB : p.mintAmountA, open: p.openTime
        };
      }
    } catch (e) {
      const list = await getJSON(C.api.pairs + C.ca);
      for (const p of list || []) {
        if (p.dexId !== 'raydium' || !(p.labels || []).includes('CPMM')) continue;
        const other = p.baseToken.address === C.ca ? p.quoteToken.address : p.baseToken.address;
        const s = byMint[other]; if (!s) continue;
        const tvl = (p.liquidity && p.liquidity.usd) || 0;
        if (!found[s.sym] || tvl > found[s.sym].tvl) found[s.sym] = { pool: p.pairAddress, tvl, vol24: (p.volume && p.volume.h24) || 0, locked: null, fees24: null, feePct: null, rayPct: null, src: 'dexscreener' };
      }
    }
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

  // ---- the ledger: every payout round and every burn signed by the operator that touches the tag address --------------
  // payouts come back as rows; burns of the $CRATE half are listed on rows.burns (memo crate:burn:<round>)
  async function ledger(limit = 60) {
    const sigs = await rpc('getSignaturesForAddress', [C.tag, { limit }]);
    const rows = [], burnRows = [];
    for (const s of sigs || []) {
      if (s.err) continue;
      const memo = s.memo || '';
      const m = /crate:pay:(\d+):([A-Za-z]+):(\d+\/\d+)/.exec(memo);
      if (m) { rows.push({ sig: s.signature, time: s.blockTime, round: +m[1], asset: m[2], part: m[3] }); continue; }
      const b = /crate:burn:(\d+)/.exec(memo);
      if (b) burnRows.push({ sig: s.signature, time: s.blockTime, round: +b[1] });
    }
    // only what the operator signed counts; before the operator is published nothing can be checked, so nothing is listed
    const checked = []; checked.burns = [];
    if (!C.operator) return checked;
    const read = (sig) => rpc('getTransaction', [sig, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 }]);
    const byOperator = (tx) => { const signer = tx && tx.transaction.message.accountKeys.find((k) => k.signer); return !!(signer && signer.pubkey === C.operator); };
    for (const r of rows.slice(0, 30)) {
      try {
        const tx = await read(r.sig);
        if (byOperator(tx)) {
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
    for (const r of burnRows.slice(0, 20)) {
      try {
        const tx = await read(r.sig);
        if (!byOperator(tx)) continue;
        const pre = new Map((tx.meta.preTokenBalances || []).map((b) => [b.accountIndex, b]));
        let burned = 0;
        for (const b of tx.meta.postTokenBalances || []) {
          if (b.owner !== C.operator || b.mint !== C.ca) continue;
          const a0 = pre.get(b.accountIndex) ? Number(pre.get(b.accountIndex).uiTokenAmount.uiAmount || 0) : 0;
          burned += Math.max(0, a0 - Number(b.uiTokenAmount.uiAmount || 0));
        }
        checked.burns.push({ ...r, burned });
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

  window.LIVE = { rpc, multiple, prices, stats, badges, rayMarkets, mintExt, mintInfo, pools, walletBalances, ledger, quote, cratePrice, gtPools, history, gtQueued, bySym, byMint, getJSON };
})();
