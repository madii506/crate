// CRATE operator console: harvest on Raydium (Burn & Earn) -> burn the $CRATE half -> snapshot $CRATE holders -> plan one stock -> sign -> send -> confirm.
// Uses the same payout.js the tests run (test/payout.test.cjs, LiteSVM, xStock-like Token-2022 mints).
(function () {
  const C = window.CRATE, L = window.LIVE, web3 = window.solanaWeb3, P = window.CratePayout(web3);
  const $ = (s) => document.querySelector(s);
  const S = C.stocks, bySym = L.bySym, DEC = C.stockDecimals;
  const short = (s) => (s ? s.slice(0, 4) + '…' + s.slice(-4) : '—');
  const fmt = (raw, dec, d = 6) => (Number(raw) / 10 ** dec).toLocaleString('en-US', { maximumFractionDigits: d });
  const log = (h) => { $('#cLog').insertAdjacentHTML('beforeend', '<div>' + h + '</div>'); $('#cLog').scrollTop = 1e9; };
  const toast = (t) => { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2400); };
  let sess = null, holders = null, planned = null, crateDec = 6, prices = {}, held = {}; // held: the operator's raw balance per mint, from the last read

  try { const r = localStorage.getItem('crate:rpc'); if (r) { $('#cRpc').value = r; C.rpc.unshift(r); } } catch (e) {}
  $('#cRpc').addEventListener('change', () => { const v = $('#cRpc').value.trim(); try { localStorage.setItem('crate:rpc', v); } catch (e) {} if (v) C.rpc.unshift(v); toast('RPC saved in this browser'); });

  S.forEach((s) => $('#cAsset').insertAdjacentHTML('beforeend', `<option value="${s.sym}">${s.co} · ${s.sym}</option>`));
  $('#cCa').textContent = C.ca || 'not set in config.js';
  $('#cOp').textContent = C.operator || 'not set in config.js';

  // 1 · pools and harvest links
  async function showPools() {
    if (!C.ca) { $('#cPools').innerHTML = S.map((s) => `<div><span>${s.sym}</span><b>—</b><em>set ca in config.js</em></div>`).join(''); return; }
    $('#cPools').innerHTML = '<div><span>Reading pools…</span></div>';
    try {
      const p = await L.pools();
      $('#cPools').innerHTML = S.map((s) => {
        const x = p[s.sym];
        if (!x) return `<div><span>${s.sym}</span><b>no pool found</b><em>—</em></div>`;
        const lock = x.locked == null ? '—' : Math.round(x.locked * 100) + '% LP locked';
        return `<div><span>${s.sym}</span><b>${lock} · LP fees 24h ${x.fees24 == null ? '—' : '$' + x.fees24.toFixed(2)}</b><em><a href="${C.links.portfolio}" target="_blank" rel="noopener">Harvest on Raydium</a> · <a href="${C.links.solscan(x.pool)}" target="_blank" rel="noopener">${short(x.pool)}</a></em></div>`;
      }).join('');
    } catch (e) { $('#cPools').innerHTML = `<div><span class="err">Could not read pools: ${e.message}</span></div>`; }
  }

  async function balances() {
    if (!sess) return;
    try {
      const w = await L.walletBalances(sess.address);
      held = Object.fromEntries(Object.entries(w.tokens).map(([m, t]) => [m, t.raw]));
      const s = bySym[$('#cAsset').value], t = w.tokens[s.mint];
      $('#cBal').textContent = `Operator holds ${t ? fmt(t.raw, t.dec) : '0'} ${s.sym} · ${w.sol.toFixed(4)} SOL for fees and new token accounts (about 0.0021 SOL each).`;
      if (t && !$('#cAmt').value) $('#cAmt').value = String(Number(t.raw) / 10 ** t.dec);
      $('#cHold').innerHTML = S.map((x) => { const b = w.tokens[x.mint]; return `<span>${x.sym} <b>${b ? fmt(b.raw, b.dec, 4) : '0'}</b></span>`; }).join('');
      const cb = C.ca ? w.tokens[C.ca] : null;
      $('#cBurnInfo').textContent = !C.ca ? 'Set the $CRATE mint (ca) in config.js first.' : `Operator holds ${cb ? fmt(cb.raw, cb.dec, 0) : '0'} $CRATE.`;
      if (cb && cb.raw > 0n && !$('#cBurnAmt').value) $('#cBurnAmt').value = String(Number(cb.raw) / 10 ** cb.dec);
      $('#cBurn').disabled = !C.ca || !cb || cb.raw === 0n;
      if (!$('#cBurnRound').value) nextRound().then((n) => { if (!$('#cBurnRound').value) $('#cBurnRound').value = String(n); });
    } catch (e) { $('#cBal').textContent = 'Could not read balances: ' + e.message; }
  }

  $('#cConnect').addEventListener('click', async () => {
    const s = await window.WALLET.picker(); if (!s) return; if (s.error) return toast(s.error);
    sess = s; $('#cConnect').textContent = short(s.address);
    const okOp = !C.operator || C.operator === s.address;
    $('#cWho').innerHTML = `Connected <b class="mono">${short(s.address)}</b> (${s.name}). ` + (okOp ? (C.operator ? 'This is the published operator.' : '<span class="warn">No operator is published in config.js yet.</span>') : '<span class="warn">Not the operator in config.js: rounds it signs will not show in the public ledger.</span>');
    balances();
  });
  $('#cAsset').addEventListener('change', () => { $('#cAmt').value = ''; planned = null; $('#cPay').disabled = true; balances(); });

  async function nextRound() {
    try { const rows = await L.ledger(100); const rs = rows.map((r) => r.round).filter(isFinite); return rs.length ? Math.max(...rs) + 1 : 1; } catch (e) { return 1; }
  }

  // 2 · burn the $CRATE half of the harvests
  let lastBurn = null; // a burn sent but not confirmed: settled before another one is allowed
  $('#cBurn').addEventListener('click', async () => {
    if (!sess || !C.ca) return;
    const amt = Number($('#cBurnAmt').value); if (!(amt > 0)) return toast('Enter how much $CRATE to burn');
    const round = Number($('#cBurnRound').value) || 1;
    $('#cBurn').disabled = true;
    try {
      if (lastBurn) { log(`Checking the earlier burn ${short(lastBurn.sig)}…`); const st = await settle(lastBurn); lastBurn = null; if (st === 'landed') { log('<b>The earlier burn had landed ✓</b> Not burning again.'); $('#cBurnAmt').value = ''; balances(); return; } log(`Earlier burn ${st}, burning now.`); }
      const mi = await L.rpc('getAccountInfo', [C.ca, { encoding: 'jsonParsed' }]);
      const dec = mi.value.data.parsed.info.decimals, prog = mi.value.owner;
      const raw = BigInt(Math.floor(amt * 10 ** Math.min(dec, 9))) * 10n ** BigInt(Math.max(0, dec - 9));
      const tx = P.buildBurn({ operator: sess.address, mint: C.ca, decimals: dec, program: prog, amount: raw, round, tag: C.tag });
      const bh = await L.rpc('getLatestBlockhash', [{ commitment: 'confirmed' }]);
      tx.recentBlockhash = bh.value.blockhash; tx.feePayer = new web3.PublicKey(sess.address);
      const [signed] = await window.WALLET.signAll(sess, [tx]);
      const sig = await L.rpc('sendTransaction', [b64(signed), { encoding: 'base64', preflightCommitment: 'confirmed', maxRetries: 5 }]);
      lastBurn = { sig, lastValid: bh.value.lastValidBlockHeight };
      log(`Burn · round ${round}: sent · <a href="${C.links.tx(sig)}" target="_blank" rel="noopener">${short(sig)}</a>`);
      await confirm(sig); lastBurn = null; log(`<b>Burned ${amt.toLocaleString('en-US')} $CRATE ✓</b> It shows in the public ledger within a minute.`); toast('Burned');
      $('#cBurnAmt').value = ''; balances();
    } catch (e) { log(`<span class="err">Burn stopped: ${e.message}</span>`); $('#cBurn').disabled = false; }
  });

  // 3 · snapshot
  $('#cSnap').addEventListener('click', async () => {
    if (!C.ca) return toast('Set the $CRATE mint (ca) in config.js first');
    $('#cSnapInfo').textContent = 'Reading every $CRATE account…';
    try {
      const mi = await L.rpc('getAccountInfo', [C.ca, { encoding: 'jsonParsed' }]);
      const prog = mi.value.owner; crateDec = mi.value.data.parsed.info.decimals;
      const filters = [{ memcmp: { offset: 0, bytes: C.ca } }]; if (prog === C.programs.token) filters.unshift({ dataSize: 165 });
      const rows = await L.rpc('getProgramAccounts', [prog, { encoding: 'jsonParsed', filters }]);
      holders = P.holdersFromAccounts(rows);
      $('#cSnapInfo').textContent = `${rows.length} token accounts · ${holders.length} holders · taken ${new Date().toLocaleTimeString()}`;
      if (!$('#cRound').value) $('#cRound').value = String(await nextRound());
    } catch (e) { $('#cSnapInfo').textContent = 'Snapshot failed: ' + e.message + '. Public RPCs can refuse this call; paste your own RPC above.'; }
  });

  // 4 · plan
  const countWhy = (l) => { const m = {}; l.forEach((x) => (m[x.why] = (m[x.why] || 0) + 1)); return Object.entries(m).map(([k, v]) => v + ' ' + k).join(', ') || 'none'; };
  $('#cPlan').addEventListener('click', async () => {
    const s = bySym[$('#cAsset').value];
    if (!holders) return toast('Take a snapshot first');
    const amt = Number($('#cAmt').value); if (!(amt > 0)) return toast('Enter an amount');
    try { prices = await L.prices(); } catch (e) {}
    const total = BigInt(Math.floor(amt * 10 ** DEC));
    if (sess && total > (held[s.mint] || 0n)) return toast(`The operator holds ${fmt(held[s.mint] || 0n, DEC)} ${s.sym}. Plan at most that.`);
    const priceUsd = prices[s.sym] ? prices[s.sym].usd : 0;
    const minRaw = BigInt(Math.floor(C.minHold)) * 10n ** BigInt(crateDec);
    if (planned && planned.tries && Object.keys(planned.tries).length && (planned.done || 0) < Math.ceil(planned.rows.length / C.perTx)) return toast('Finish or resume the round in progress first');
    planned = { s, ...P.plan({ holders, total, minHold: minRaw, exclude: [C.operator, sess && sess.address].concat(C.exclude || []), isOnCurve: (o) => web3.PublicKey.isOnCurve(new web3.PublicKey(o).toBytes()), decimals: DEC, priceUsd, dustUsd: C.dustUsd }) };
    const n = Math.ceil(planned.rows.length / C.perTx);
    $('#cPlanOut').innerHTML = `<p class="muted">${planned.rows.length} wallets paid · ${n} transactions · sending ${fmt(planned.sent, DEC)} ${s.sym} · ${fmt(planned.rolled, DEC)} rolls over · ${planned.left.length} left out (${countWhy(planned.left)})</p>
      <div class="tbl"><div><span>Wallet</span><span>Bag</span><span>Paid</span></div>${planned.rows.slice(0, 200).map((r) => `<div><span>${short(r.owner)}</span><span>${fmt(r.bag, crateDec, 0)}</span><span>${fmt(r.amount, DEC)} ${s.sym}</span></div>`).join('')}</div>`;
    $('#cPay').disabled = !sess || !planned.rows.length;
    if (!sess) toast('Connect the operator wallet to send');
  });

  const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s); };
  async function confirm(sig, ms = C.confirmMs || 75000) {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const r = await L.rpc('getSignatureStatuses', [[sig], { searchTransactionHistory: false }]);
      const st = r && r.value && r.value[0];
      if (st && st.err) throw new Error(JSON.stringify(st.err));
      if (st && (st.confirmationStatus === 'confirmed' || st.confirmationStatus === 'finalized')) return true;
      await new Promise((res) => setTimeout(res, 1500));
    }
    throw new Error('not confirmed in time');
  }

  // a transaction that was sent but not confirmed in time may still land. Before anything is built again, wait until it
  // either landed (it counts as done) or can no longer land (failed, or its blockhash expired). Up to three minutes.
  const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
  async function settle(prev) {
    const t0 = Date.now();
    while (Date.now() - t0 < 180000) {
      try {
        const r = await L.rpc('getSignatureStatuses', [[prev.sig], { searchTransactionHistory: true }]);
        const st = r && r.value && r.value[0];
        if (st && st.err) return 'failed';
        if (st && (st.confirmationStatus === 'confirmed' || st.confirmationStatus === 'finalized')) return 'landed';
        const h = await L.rpc('getBlockHeight', [{ commitment: 'confirmed' }]);
        if (prev.lastValid && h > prev.lastValid) return 'expired';
      } catch (e) {}
      await sleep(2000);
    }
    throw new Error(`could not tell whether ${short(prev.sig)} landed. Check it on Solscan before pressing again`);
  }

  // 5 · sign and send (resumable: nobody is paid twice)
  $('#cPay').addEventListener('click', async () => {
    if (!sess || !planned) return;
    const s = planned.s, round = planned.round || (planned.round = Number($('#cRound').value) || 1);
    const txs = P.buildRound({ operator: sess.address, mint: s.mint, decimals: DEC, program: 't22', rows: planned.rows, round, asset: s.sym, tag: C.tag, perTx: C.perTx });
    planned.tries = planned.tries || {}; const from = planned.done || 0;
    $('#cPay').disabled = true; log(`Round ${round} · ${s.sym}: ${txs.length - from} of ${txs.length} transactions to go.`);
    try {
      for (let i = from; i < txs.length; i += 8) {
        // a batch is settled first: anything sent earlier that landed counts as paid and is not built again
        const todo = [];
        for (let k = i; k < Math.min(i + 8, txs.length); k++) {
          const prev = planned.tries[k];
          if (prev) { log(`${k + 1}/${txs.length}: checking the earlier attempt ${short(prev.sig)}…`); const st = await settle(prev); if (st === 'landed') { log(`${k + 1}/${txs.length} had landed ✓ (not sent again)`); continue; } log(`${k + 1}/${txs.length}: earlier attempt ${st}, sending again`); }
          todo.push(k);
        }
        if (!todo.length) { planned.done = Math.min(i + 8, txs.length); continue; }
        const bh = await L.rpc('getLatestBlockhash', [{ commitment: 'confirmed' }]);
        const part = todo.map((k) => { const tx = txs[k]; tx.recentBlockhash = bh.value.blockhash; tx.feePayer = new web3.PublicKey(sess.address); return tx; });
        const signed = await window.WALLET.signAll(sess, part);
        for (let j = 0; j < signed.length; j++) {
          const k = todo[j];
          const sig = await L.rpc('sendTransaction', [b64(signed[j]), { encoding: 'base64', preflightCommitment: 'confirmed', maxRetries: 5 }]);
          planned.tries[k] = { sig, lastValid: bh.value.lastValidBlockHeight }; // the plan's own .sent is the amount sent
          log(`${k + 1}/${txs.length} sent · <a href="${C.links.tx(sig)}" target="_blank" rel="noopener">${short(sig)}</a>`);
          await confirm(sig); log(`${k + 1}/${txs.length} confirmed ✓`);
        }
        planned.done = Math.min(i + 8, txs.length);
      }
      log(`<b>Round ${round} · ${s.sym} done.</b> It shows in the public ledger within a minute.`); toast('Round sent'); $('#cPay').textContent = 'Sign and send';
      planned = null; balances();
    } catch (e) { log(`<span class="err">Stopped: ${e.message}</span> Confirmed transactions stay paid. Press Resume: anything already sent is checked on chain first, so nobody is paid twice.`); $('#cPay').textContent = 'Resume'; $('#cPay').disabled = false; }
  });

  showPools();
})();
