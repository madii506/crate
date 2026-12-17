// CRATE split buys and sells. A buy is cut into one slice per stock pool; each slice is
//   leg 1: SOL -> the stock (best route Jupiter finds), then
//   leg 2: the stock -> $CRATE through that stock's Meteora DAMM v2 pool (Jupiter, dexes = "Meteora DAMM v2", direct route only).
// Both legs go in one transaction per pair when they fit (1232 bytes), else two. One approval in the wallet for all of them.
// Checked on 17 Dec 2026 on a live coin / NVDAx DAMM v2 pool: Jupiter routes leg 2 100% through Meteora DAMM v2.
(function () {
  const C = window.CRATE, L = window.LIVE;
  const JUP = 'https://lite-api.jup.ag/swap/v1';
  const DAMM = 'Meteora DAMM v2';
  const MARGIN = 0.9975; // 0.25% kept back on the conversion; a remainder of up to that may stay in the wallet as the stock
  let W3 = null;

  async function web3() {
    if (window.solanaWeb3) return (W3 = window.solanaWeb3);
    await new Promise((res, rej) => { const s = document.createElement('script'); s.src = '/assets/vendor/web3.min.js'; s.onload = res; s.onerror = () => rej(new Error('could not load web3')); document.head.appendChild(s); });
    return (W3 = window.solanaWeb3);
  }
  const getJ = (u) => L.getJSON(u, {}, 2);
  const postJ = (u, body) => L.getJSON(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }, 2);
  const q = (o) => Object.entries(o).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');

  // weights: equal across the pools that exist (the supply is split evenly at launch); before launch, across all twelve
  function weights(pools, side = 'buy') {
    const syms = C.stocks.map((s) => s.sym).filter((s) => !pools || pools[s]);
    if (side === 'sell' && pools) {
      // a pool can only pay out the stock buyers brought in: weight by the stock value sitting in each pool
      const v = syms.map((s) => Math.max(0, (pools[s].tvl || 0) - 0)); const tot = v.reduce((a, b) => a + b, 0);
      if (tot > 0) return syms.map((s, i) => ({ sym: s, w: v[i] / tot })).filter((x) => x.w > 0.001);
    }
    return syms.map((s) => ({ sym: s, w: 1 / syms.length }));
  }

  async function quoteBuy(sol, pools) {
    const lamports = Math.floor(sol * 1e9); const ws = weights(pools, 'buy');
    const out = [];
    for (const { sym, w } of ws) {
      const s = L.bySym[sym]; const part = Math.floor(lamports * w); if (part < 10000) continue;
      const q1 = await getJ(`${JUP}/quote?${q({ inputMint: C.sol, outputMint: s.mint, amount: part, slippageBps: 100 })}`);
      const a2 = Math.floor(Number(q1.outAmount) * MARGIN);
      const q2 = await getJ(`${JUP}/quote?${q({ inputMint: s.mint, outputMint: C.ca, amount: a2, slippageBps: 300, dexes: DAMM, onlyDirectRoutes: true })}`);
      out.push({ sym, w, sol: part / 1e9, q1, q2, outCrate: Number(q2.outAmount || 0) });
    }
    return out;
  }
  async function quoteSell(crateRaw, pools) {
    const ws = weights(pools, 'sell'); const out = [];
    for (const { sym, w } of ws) {
      const s = L.bySym[sym]; const part = Math.floor(crateRaw * w); if (part <= 0) continue;
      const q1 = await getJ(`${JUP}/quote?${q({ inputMint: C.ca, outputMint: s.mint, amount: part, slippageBps: 300, dexes: DAMM, onlyDirectRoutes: true })}`);
      const a2 = Math.floor(Number(q1.outAmount) * MARGIN);
      const q2 = await getJ(`${JUP}/quote?${q({ inputMint: s.mint, outputMint: C.sol, amount: a2, slippageBps: 100 })}`);
      out.push({ sym, w, crate: part, q1, q2, outSol: Number(q2.outAmount || 0) / 1e9 });
    }
    return out;
  }

  function ix(w3, j) {
    return new w3.TransactionInstruction({ programId: new w3.PublicKey(j.programId), keys: j.accounts.map((a) => ({ pubkey: new w3.PublicKey(a.pubkey), isSigner: a.isSigner, isWritable: a.isWritable })), data: Uint8Array.from(atob(j.data), (c) => c.charCodeAt(0)) });
  }
  function alts(w3, map) {
    return Object.entries(map || {}).map(([k, addrs]) => new w3.AddressLookupTableAccount({ key: new w3.PublicKey(k), state: { deactivationSlot: BigInt('18446744073709551615'), lastExtendedSlot: 0, lastExtendedSlotStartIndex: 0, authority: undefined, addresses: addrs.map((a) => new w3.PublicKey(a)) } }));
  }
  async function legIx(quote, owner) {
    const r = await postJ(`${JUP}/swap-instructions`, { quoteResponse: quote, userPublicKey: owner, wrapAndUnwrapSol: true, dynamicComputeUnitLimit: true });
    if (r.error) throw new Error(r.error);
    return r;
  }
  function compose(w3, owner, blockhash, parts, cuLimit) {
    const list = [w3.ComputeBudgetProgram.setComputeUnitLimit({ units: Math.min(1400000, cuLimit) }), w3.ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 40000 })];
    let lut = {};
    for (const p of parts) {
      for (const j of p.setupInstructions || []) list.push(ix(w3, j));
      for (const j of p.otherInstructions || []) list.push(ix(w3, j));
      list.push(ix(w3, p.swapInstruction));
      if (p.cleanupInstruction) list.push(ix(w3, p.cleanupInstruction));
      lut = { ...lut, ...(p.addressesByLookupTableAddress || {}) };
    }
    const msg = new w3.TransactionMessage({ payerKey: new w3.PublicKey(owner), recentBlockhash: blockhash, instructions: list }).compileToV0Message(alts(w3, lut));
    return new w3.VersionedTransaction(msg);
  }
  const fits = (tx) => { try { return tx.serialize().length <= 1232; } catch (e) { return false; } };

  // build every transaction of a split order: one per pair when both legs fit, else two
  async function build(plan, owner) {
    const w3 = await web3();
    const bh = (await L.rpc('getLatestBlockhash', [{ commitment: 'confirmed' }])).value.blockhash;
    const txs = [];
    for (const p of plan) {
      const a = await legIx(p.q1, owner), b = await legIx(p.q2, owner);
      const cu = (a.computeUnitLimit || 400000) + (b.computeUnitLimit || 400000);
      const one = compose(w3, owner, bh, [a, b], cu);
      if (fits(one)) txs.push({ sym: p.sym, tx: one, legs: 2 });
      else { txs.push({ sym: p.sym, tx: compose(w3, owner, bh, [a], a.computeUnitLimit || 400000), legs: 1 }); txs.push({ sym: p.sym, tx: compose(w3, owner, bh, [b], b.computeUnitLimit || 400000), legs: 1 }); }
    }
    return txs;
  }
  // simulate before asking for a signature: a failing slice is shown, not sent
  async function simulate(txs) {
    const out = [];
    for (const t of txs) {
      const b64 = btoa(String.fromCharCode(...t.tx.serialize()));
      const r = await L.rpc('simulateTransaction', [b64, { encoding: 'base64', sigVerify: false, replaceRecentBlockhash: true, commitment: 'confirmed' }]);
      out.push({ sym: t.sym, err: r.value.err, units: r.value.unitsConsumed, logs: (r.value.logs || []).slice(-3) });
    }
    return out;
  }
  async function send(session, txs, onStep) {
    const signed = await window.WALLET.signAll(session, txs.map((t) => t.tx));
    const sigs = [];
    for (let i = 0; i < signed.length; i++) {
      const b64 = btoa(String.fromCharCode(...signed[i]));
      const sig = await L.rpc('sendTransaction', [b64, { encoding: 'base64', skipPreflight: true, maxRetries: 5 }]);
      sigs.push({ sym: txs[i].sym, sig }); onStep && onStep(i, sig);
    }
    return sigs;
  }
  async function confirm(sig, ms = 60000) {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const r = await L.rpc('getSignatureStatuses', [[sig], { searchTransactionHistory: false }]);
      const st = r && r.value && r.value[0];
      if (st && st.err) return { ok: false, err: JSON.stringify(st.err) };
      if (st && (st.confirmationStatus === 'confirmed' || st.confirmationStatus === 'finalized')) return { ok: true };
      await new Promise((res) => setTimeout(res, 1500));
    }
    return { ok: false, err: 'not confirmed in time' };
  }

  window.SPLIT = { weights, quoteBuy, quoteSell, build, simulate, send, confirm, web3, MARGIN };
})();
