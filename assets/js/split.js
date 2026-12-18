// CRATE split buys and sells. A buy is cut into one slice per stock pool; each slice is
//   leg 1: SOL -> the stock (best route Jupiter finds, 0.5% slippage limit, kept small enough to share a transaction), then
//   leg 2: the stock -> $CRATE through that stock's Raydium CPMM pool (Jupiter, dexes = "Raydium CP", direct route only).
// Leg 2 spends exactly what leg 1 is guaranteed to deliver (Jupiter's minimum out for leg 1), so whenever leg 1 lands, leg 2 has the
// stock it needs. What leg 1 delivers above that minimum (at most 0.5% of the slice) stays in the wallet as the stock.
// Both legs go in one transaction per pair when they fit (1232 bytes): that pair goes through entirely or not at all.
// When they do not fit, leg 1 is sent first and leg 2 is simulated and sent only after leg 1 has landed.
// One approval in the wallet for everything. Checked on 17 Dec 2026 on a live coin / NVDAx Raydium CPMM pool:
// Jupiter routes leg 2 100% through "Raydium CP".
(function () {
  const C = window.CRATE, L = window.LIVE;
  const JUP = 'https://lite-api.jup.ag/swap/v1';
  const VENUE = 'Raydium CP'; // Jupiter's label for Raydium CPMM (program CPMMoo8L…qKP1C)
  const SLIP = { buy1: 50, buy2: 300, sell1: 100, sell2: 100 }; // slippage limits per leg, in basis points
  const MAX_ACC = 30; // Jupiter's maxAccounts for the open-route leg, so both legs fit one transaction
  const RENT = 0.00216; // SOL held as rent by one new Token-2022 token account (xStock accounts carry a few extensions)
  const FEE = 0.00004; // network + priority fee per transaction, a ceiling
  let W3 = null;

  async function web3() {
    if (window.solanaWeb3) return (W3 = window.solanaWeb3);
    await new Promise((res, rej) => { const s = document.createElement('script'); s.src = '/assets/vendor/web3.min.js'; s.onload = res; s.onerror = () => rej(new Error('could not load web3')); document.head.appendChild(s); });
    return (W3 = window.solanaWeb3);
  }
  // Jupiter's free API limits bursts: up to four patient tries per call
  const getJ = (u) => L.getJSON(u, {}, 4);
  const postJ = (u, body) => L.getJSON(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }, 4);
  const q = (o) => Object.entries(o).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');
  const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s); };
  // a failed call, in words a buyer can act on
  const shortErr = (e) => { const m = String((e && e.message) || e); return /answered 400/.test(m) ? 'no route right now' : /answered 429|no answer/.test(m) ? 'Jupiter is busy, try again in a minute' : /timeout|aborted/i.test(m) ? 'Jupiter did not answer in time' : m.replace(/https?:\/\/\S+/g, 'Jupiter'); };
  // why a simulated transaction would fail, read from its error and logs
  function why(err, logs) {
    const t = (logs || []).join(' ') + ' ' + JSON.stringify(err || '');
    if (/insufficient lamports|found no record of a prior credit|InsufficientFundsForFee|InsufficientFundsForRent/i.test(t)) return 'not enough SOL in this wallet';
    if (/Error: insufficient funds/i.test(t)) return 'not enough of the token in this wallet';
    if (/SlippageToleranceExceeded|ExceededSlippage|0x1771/i.test(t)) return 'the price moved past the slippage limit';
    if (/paused/i.test(t)) return 'the stock is paused by its issuer right now';
    if (/frozen/i.test(t)) return 'a token account is frozen';
    if (/Blockhash not found|BlockhashNotFound/i.test(t)) return 'the network moved on, try again';
    return 'it would fail on chain';
  }

  // weights: equal across the pools that exist (the supply is split evenly at launch); before launch, across all twelve
  function weights(pools, side = 'buy') {
    const syms = C.stocks.map((s) => s.sym).filter((s) => !pools || pools[s]);
    if (side === 'sell' && pools) {
      // a pool can only pay out the stock sitting in it: weight by its value (a CPMM pool's two sides are always worth the same)
      const v = syms.map((s) => Math.max(0, pools[s].tvl || 0)); const tot = v.reduce((a, b) => a + b, 0);
      if (tot > 0) return syms.map((s, i) => ({ sym: s, w: v[i] / tot })).filter((x) => x.w > 0.001);
    }
    return syms.map((s) => ({ sym: s, w: 1 / syms.length }));
  }

  // what a leg is guaranteed to deliver: Jupiter's otherAmountThreshold (out amount less the slippage limit)
  const minOut = (qt, bps) => Math.floor(Number(qt.otherAmountThreshold) || Number(qt.outAmount || 0) * (1 - bps / 10000));
  // a pair that cannot be quoted is left out of the order and named; the rest goes ahead
  async function quoteBuy(sol, pools) {
    const lamports = Math.floor(sol * 1e9); const out = [], skipped = [];
    for (const { sym, w } of weights(pools, 'buy')) {
      const s = L.bySym[sym]; const part = Math.floor(lamports * w);
      if (part < 1e6) { skipped.push({ sym, why: 'slice under 0.001 SOL' }); continue; }
      try {
        const q1 = await getJ(`${JUP}/quote?${q({ inputMint: C.sol, outputMint: s.mint, amount: part, slippageBps: SLIP.buy1, maxAccounts: MAX_ACC })}`);
        const a2 = minOut(q1, SLIP.buy1);
        if (!(a2 > 0)) throw new Error('no route from SOL right now');
        const q2 = await getJ(`${JUP}/quote?${q({ inputMint: s.mint, outputMint: C.ca, amount: a2, slippageBps: SLIP.buy2, dexes: VENUE, onlyDirectRoutes: true })}`);
        if (!(Number(q2.outAmount) > 0)) throw new Error('its Raydium pool gave no quote');
        out.push({ sym, w, sol: part / 1e9, q1, q2, outCrate: Number(q2.outAmount), keep: Number(q1.outAmount) - a2 });
      } catch (e) { skipped.push({ sym, why: shortErr(e) }); }
    }
    out.skipped = skipped;
    return out;
  }
  async function quoteSell(crateRaw, pools) {
    const out = [], skipped = [];
    for (const { sym, w } of weights(pools, 'sell')) {
      const s = L.bySym[sym]; const part = Math.floor(crateRaw * w); if (part <= 0) continue;
      try {
        const q1 = await getJ(`${JUP}/quote?${q({ inputMint: C.ca, outputMint: s.mint, amount: part, slippageBps: SLIP.sell1, dexes: VENUE, onlyDirectRoutes: true })}`);
        const a2 = minOut(q1, SLIP.sell1);
        if (!(a2 > 0)) throw new Error('its Raydium pool gave no quote');
        const q2 = await getJ(`${JUP}/quote?${q({ inputMint: s.mint, outputMint: C.sol, amount: a2, slippageBps: SLIP.sell2, maxAccounts: MAX_ACC })}`);
        if (!(Number(q2.outAmount) > 0)) throw new Error('no route to SOL right now');
        out.push({ sym, w, crate: part, q1, q2, outSol: Number(q2.outAmount) / 1e9, keep: Number(q1.outAmount) - a2 });
      } catch (e) { skipped.push({ sym, why: shortErr(e) }); }
    }
    out.skipped = skipped;
    return out;
  }

  // token accounts this order would open in the wallet; each keeps a rent deposit while it exists
  async function newAccounts(owner, plan, side) {
    try {
      const w = await L.walletBalances(owner);
      const mints = plan.map((p) => L.bySym[p.sym].mint).concat(side === 'buy' ? [C.ca] : []);
      const n = [...new Set(mints)].filter((m) => !w.tokens[m]).length;
      return { n, rent: n * RENT, sol: w.sol, crate: C.ca && w.tokens[C.ca] ? w.tokens[C.ca] : null };
    } catch (e) { return null; }
  }

  function ix(w3, j) {
    return new w3.TransactionInstruction({ programId: new w3.PublicKey(j.programId), keys: j.accounts.map((a) => ({ pubkey: new w3.PublicKey(a.pubkey), isSigner: a.isSigner, isWritable: a.isWritable })), data: Uint8Array.from(atob(j.data), (c) => c.charCodeAt(0)) });
  }
  // address lookup tables: Jupiter names them (addressLookupTableAddresses) and their contents are read from the chain;
  // a response that already carries the contents (addressesByLookupTableAddress) is used as it is
  const lutCache = new Map();
  async function tables(w3, parts) {
    const out = new Map();
    for (const p of parts) for (const [k, addrs] of Object.entries(p.addressesByLookupTableAddress || {})) {
      if (addrs && addrs.length) out.set(k, new w3.AddressLookupTableAccount({ key: new w3.PublicKey(k), state: { deactivationSlot: BigInt('18446744073709551615'), lastExtendedSlot: 0, lastExtendedSlotStartIndex: 0, authority: undefined, addresses: addrs.map((a) => new w3.PublicKey(a)) } }));
    }
    const keys = [...new Set(parts.flatMap((p) => p.addressLookupTableAddresses || []))].filter((k) => !out.has(k));
    const need = keys.filter((k) => !lutCache.has(k));
    if (need.length) {
      const v = await L.multiple(need, { encoding: 'base64' });
      need.forEach((k, i) => { const a = v[i]; if (a && a.data && a.data[0]) lutCache.set(k, new w3.AddressLookupTableAccount({ key: new w3.PublicKey(k), state: w3.AddressLookupTableAccount.deserialize(Uint8Array.from(atob(a.data[0]), (c) => c.charCodeAt(0))) })); });
    }
    for (const k of keys) { const t = lutCache.get(k); if (!t) throw new Error('an address table Jupiter named could not be read from Solana'); out.set(k, t); }
    return [...out.values()];
  }
  async function legIx(quote, owner) {
    const r = await postJ(`${JUP}/swap-instructions`, { quoteResponse: quote, userPublicKey: owner, wrapAndUnwrapSol: true, dynamicComputeUnitLimit: true });
    if (r.error) throw new Error(r.error);
    return r;
  }
  function compose(w3, owner, blockhash, parts, cuLimit, luts) {
    const list = [w3.ComputeBudgetProgram.setComputeUnitLimit({ units: Math.min(1400000, cuLimit) }), w3.ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 40000 })];
    const tail = [];
    for (const p of parts) {
      for (const j of p.setupInstructions || []) list.push(ix(w3, j));
      for (const j of p.otherInstructions || []) list.push(ix(w3, j));
      list.push(ix(w3, p.swapInstruction));
      if (p.cleanupInstruction) tail.push(p.cleanupInstruction);
    }
    // cleanups (closing the wrapped-SOL account) go last and once: a later leg may still route through wrapped SOL.
    // Found live on 18 Dec: SOL -> AVGOx then AVGOx -> SOL -> USDC failed (Jupiter 6025) when leg 1 closed wrapped SOL first.
    const seen = new Set();
    for (const j of tail) { const k = j.programId + '|' + j.accounts.map((a) => a.pubkey).join(',') + '|' + j.data; if (!seen.has(k)) { seen.add(k); list.push(ix(w3, j)); } }
    const msg = new w3.TransactionMessage({ payerKey: new w3.PublicKey(owner), recentBlockhash: blockhash, instructions: list }).compileToV0Message(luts);
    return new w3.VersionedTransaction(msg);
  }
  const fits = (tx) => { try { return tx.serialize().length <= 1232; } catch (e) { return false; } };

  // every transaction of a split order: one per pair when both legs fit, else leg 1 (stage 1) and leg 2 (stage 2)
  async function build(plan, owner) {
    const w3 = await web3();
    const bh = (await L.rpc('getLatestBlockhash', [{ commitment: 'confirmed' }])).value.blockhash;
    const txs = [], skipped = [];
    for (const p of plan) {
      try {
        const a = await legIx(p.q1, owner), b = await legIx(p.q2, owner);
        const lt = await tables(w3, [a, b]);
        const cuA = a.computeUnitLimit || 400000, cuB = b.computeUnitLimit || 400000;
        const one = compose(w3, owner, bh, [a, b], cuA + cuB, lt);
        if (fits(one)) { txs.push({ sym: p.sym, tx: one, legs: 2, stage: 1 }); continue; }
        const t1 = compose(w3, owner, bh, [a], cuA, lt), t2 = compose(w3, owner, bh, [b], cuB, lt);
        if (!fits(t1) || !fits(t2)) throw new Error('its route is too large for one Solana transaction');
        txs.push({ sym: p.sym, tx: t1, legs: 1, stage: 1 }, { sym: p.sym, tx: t2, legs: 1, stage: 2 });
      } catch (e) { skipped.push({ sym: p.sym, why: shortErr(e) }); }
    }
    return { txs, skipped };
  }
  // simulate before asking for a signature: a failing slice is shown, not sent. A second leg cannot be simulated before its
  // first leg has landed (the stock is not in the wallet yet); it is simulated again right before it is sent.
  async function simulate(txs) {
    const out = [];
    for (const t of txs) {
      if (t.stage === 2) { out.push({ sym: t.sym, stage: 2, err: null, later: true }); continue; }
      const r = await L.rpc('simulateTransaction', [b64(t.tx.serialize()), { encoding: 'base64', sigVerify: false, replaceRecentBlockhash: true, commitment: 'confirmed' }]);
      out.push({ sym: t.sym, stage: 1, err: r.value.err, why: r.value.err ? why(r.value.err, r.value.logs) : null, units: r.value.unitsConsumed, logs: (r.value.logs || []).slice(-3) });
    }
    return out;
  }
  async function confirm(sig, ms = 60000) {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const r = await L.rpc('getSignatureStatuses', [[sig], { searchTransactionHistory: false }]);
      const st = r && r.value && r.value[0];
      if (st && st.err) return { ok: false, err: why(st.err, []) };
      if (st && (st.confirmationStatus === 'confirmed' || st.confirmationStatus === 'finalized')) return { ok: true };
      await new Promise((res) => setTimeout(res, 1500));
    }
    return { ok: false, err: 'not confirmed within a minute, check it on Solscan' };
  }
  // every open signature in one status call, every 1.5 s, for up to a minute
  async function confirmAll(rows, onStep, ms = 60000) {
    const t0 = Date.now(), open = () => rows.filter((r) => r.sig && r.ok == null);
    while (open().length && Date.now() - t0 < ms) {
      const list = open();
      const r = await L.rpc('getSignatureStatuses', [list.map((x) => x.sig), { searchTransactionHistory: false }]).catch(() => null);
      ((r && r.value) || []).forEach((st, i) => { const x = list[i]; if (!x || !st) return; if (st.err) { x.ok = false; x.err = why(st.err, []); onStep('failed', x); } else if (st.confirmationStatus === 'confirmed' || st.confirmationStatus === 'finalized') { x.ok = true; onStep('confirmed', x); } });
      if (open().length) await new Promise((res) => setTimeout(res, 1500));
    }
    open().forEach((x) => { x.ok = false; x.err = 'not confirmed within a minute, check it on Solscan'; onStep('failed', x); });
  }
  // one approval, then two waves: wave 1 = pairs in one transaction + first legs; wave 2 = second legs, each only after its
  // first leg landed and a fresh simulation passes. onStep(kind, row) reports every step.
  async function send(session, txs, onStep = () => {}) {
    const bh = (await L.rpc('getLatestBlockhash', [{ commitment: 'confirmed' }])).value.blockhash;
    txs.forEach((t) => { t.tx.message.recentBlockhash = bh; }); // a fresh blockhash right before the wallet signs
    let signed; try { signed = await window.WALLET.signAll(session, txs.map((t) => t.tx)); } catch (e) { throw new Error(String((e && e.message) || 'The wallet did not sign').replace(/\.$/, '') + '. Nothing was sent.'); }
    const rows = txs.map((t, i) => ({ sym: t.sym, stage: t.stage, legs: t.legs, raw: signed[i], sig: null, ok: null, err: null }));
    const go = async (r) => { r.sig = await L.rpc('sendTransaction', [b64(r.raw), { encoding: 'base64', skipPreflight: true, maxRetries: 5 }]); onStep('sent', r); };
    const w1 = rows.filter((r) => r.stage === 1), w2 = rows.filter((r) => r.stage === 2);
    for (const r of w1) { try { await go(r); } catch (e) { r.ok = false; r.err = 'not sent: ' + shortErr(e); onStep('failed', r); } }
    await confirmAll(w1, onStep);
    for (const r of w2) {
      const first = w1.find((x) => x.sym === r.sym);
      if (!first || !first.ok) { r.ok = false; r.err = 'not sent, its first leg did not land'; onStep('skipped', r); continue; }
      try {
        const sim = await L.rpc('simulateTransaction', [b64(r.raw), { encoding: 'base64', sigVerify: true, commitment: 'confirmed' }]);
        if (sim.value.err) { r.ok = false; r.err = 'not sent: ' + why(sim.value.err, sim.value.logs) + '. The ' + r.sym + ' stays in your wallet'; onStep('skipped', r); continue; }
        await go(r); await confirmAll([r], onStep);
      } catch (e) { r.ok = false; r.err = 'not sent: ' + shortErr(e); onStep('failed', r); }
    }
    return rows;
  }

  // the self-check on Proof: build one leg for an address without signing or sending it, to prove the route, the address
  // tables and the size limit work in this browser
  async function dryBuild(quote, owner) {
    const w3 = await web3();
    const bh = (await L.rpc('getLatestBlockhash', [{ commitment: 'confirmed' }])).value.blockhash;
    const a = await legIx(quote, owner); const lt = await tables(w3, [a]);
    const tx = compose(w3, owner, bh, [a], a.computeUnitLimit || 400000, lt);
    let size = Infinity; try { size = tx.serialize().length; } catch (e) {}
    const looked = tx.message.addressTableLookups.reduce((n, l) => n + l.writableIndexes.length + l.readonlyIndexes.length, 0);
    return { size, tables: tx.message.addressTableLookups.length, accounts: tx.message.staticAccountKeys.length + looked };
  }

  window.SPLIT = { weights, quoteBuy, quoteSell, newAccounts, build, simulate, send, confirm, dryBuild, web3, why, SLIP, RENT, FEE, MAX_ACC, VENUE, JUP };
})();
