// CRATE operator console: claim on Meteora -> snapshot $CRATE holders -> plan one stock -> sign in the wallet -> send -> confirm.
// Uses the same payout.js the tests run (test/payout.test.cjs, LiteSVM, xStock-like Token-2022 mints).
(function () {
  const C = window.CRATE, L = window.LIVE, web3 = window.solanaWeb3, P = window.CratePayout(web3);
  const $ = (s) => document.querySelector(s);
  const S = C.stocks, bySym = L.bySym, DEC = C.stockDecimals;
  const short = (s) => (s ? s.slice(0, 4) + '…' + s.slice(-4) : '—');
  const fmt = (raw, dec, d = 6) => (Number(raw) / 10 ** dec).toLocaleString('en-US', { maximumFractionDigits: d });
  const log = (h) => { $('#cLog').insertAdjacentHTML('beforeend', '<div>' + h + '</div>'); $('#cLog').scrollTop = 1e9; };
  const toast = (t) => { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2400); };
  let sess = null, holders = null, planned = null, crateDec = 6, prices = {};

  try { const r = localStorage.getItem('crate:rpc'); if (r) { $('#cRpc').value = r; C.rpc.unshift(r); } } catch (e) {}
  $('#cRpc').addEventListener('change', () => { const v = $('#cRpc').value.trim(); try { localStorage.setItem('crate:rpc', v); } catch (e) {} if (v) C.rpc.unshift(v); toast('RPC saved in this browser'); });

  S.forEach((s) => $('#cAsset').insertAdjacentHTML('beforeend', `<option value="${s.sym}">${s.co} · ${s.sym}</option>`));
  $('#cCa').textContent = C.ca || 'not set in config.js';
  $('#cOp').textContent = C.operator || 'not set in config.js';

  // 1 · pools and claim links
  async function showPools() {
    if (!C.ca) { $('#cPools').innerHTML = S.map((s) => `<div><span>${s.sym}</span><b>—</b><em>set ca in config.js</em></div>`).join(''); return; }
    $('#cPools').innerHTML = '<div><span>Reading pools…</span></div>';
    try {
      const p = await L.pools();
      $('#cPools').innerHTML = S.map((s) => {
        const x = p[s.sym];
        if (!x) return `<div><span>${s.sym}</span><b>no pool found</b><em>—</em></div>`;
        const lock = x.locked == null ? '—' : Math.round(x.locked * 100) + '% locked';
        return `<div><span>${s.sym}</span><b>${lock} · fees 24h ${x.fees24 == null ? '—' : '$' + x.fees24.toFixed(2)}</b><em><a href="${C.links.meteora(x.pool)}" target="_blank" rel="noopener">Claim on Meteora</a> · <a href="${C.links.solscan(x.pool)}" target="_blank" rel="noopener">${short(x.pool)}</a></em></div>`;
      }).join('');
    } catch (e) { $('#cPools').innerHTML = `<div><span class="err">Could not read pools: ${e.message}</span></div>`; }
  }

  async function balances() {
    if (!sess) return;
    try {
      const w = await L.walletBalances(sess.address);
      const s = bySym[$('#cAsset').value], t = w.tokens[s.mint];
      $('#cBal').textContent = `Operator holds ${t ? fmt(t.raw, t.dec) : '0'} ${s.sym} · ${w.sol.toFixed(4)} SOL for fees and new token accounts (about 0.0021 SOL each).`;
      if (t && !$('#cAmt').value) $('#cAmt').value = String(Number(t.raw) / 10 ** t.dec);
      $('#cHold').innerHTML = S.map((x) => { const b = w.tokens[x.mint]; return `<span>${x.sym} <b>${b ? fmt(b.raw, b.dec, 4) : '0'}</b></span>`; }).join('');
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

  // 2 · snapshot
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

  // 3 · plan
  const countWhy = (l) => { const m = {}; l.forEach((x) => (m[x.why] = (m[x.why] || 0) + 1)); return Object.entries(m).map(([k, v]) => v + ' ' + k).join(', ') || 'none'; };
  $('#cPlan').addEventListener('click', async () => {
    const s = bySym[$('#cAsset').value];
    if (!holders) return toast('Take a snapshot first');
    const amt = Number($('#cAmt').value); if (!(amt > 0)) return toast('Enter an amount');
    try { prices = await L.prices(); } catch (e) {}
    const total = BigInt(Math.floor(amt * 10 ** DEC));
    const priceUsd = prices[s.sym] ? prices[s.sym].usd : 0;
    const minRaw = BigInt(Math.floor(C.minHold)) * 10n ** BigInt(crateDec);
    planned = { s, ...P.plan({ holders, total, minHold: minRaw, exclude: [C.operator, sess && sess.address].concat(C.exclude || []), isOnCurve: (o) => web3.PublicKey.isOnCurve(new web3.PublicKey(o).toBytes()), decimals: DEC, priceUsd, dustUsd: C.dustUsd }) };
    const n = Math.ceil(planned.rows.length / C.perTx);
    $('#cPlanOut').innerHTML = `<p class="muted">${planned.rows.length} wallets paid · ${n} transactions · sending ${fmt(planned.sent, DEC)} ${s.sym} · ${fmt(planned.rolled, DEC)} rolls over · ${planned.left.length} left out (${countWhy(planned.left)})</p>
      <div class="tbl"><div><span>Wallet</span><span>Bag</span><span>Paid</span></div>${planned.rows.slice(0, 200).map((r) => `<div><span>${short(r.owner)}</span><span>${fmt(r.bag, crateDec, 0)}</span><span>${fmt(r.amount, DEC)} ${s.sym}</span></div>`).join('')}</div>`;
    $('#cPay').disabled = !sess || !planned.rows.length;
    if (!sess) toast('Connect the operator wallet to send');
  });

  const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s); };
  async function confirm(sig, ms = 75000) {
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

  // 4 · sign and send (resumable: nobody is paid twice)
  $('#cPay').addEventListener('click', async () => {
    if (!sess || !planned) return;
    const s = planned.s, round = Number($('#cRound').value) || 1;
    const txs = P.buildRound({ operator: sess.address, mint: s.mint, decimals: DEC, program: 't22', rows: planned.rows, round, asset: s.sym, tag: C.tag, perTx: C.perTx });
    const from = planned.done || 0;
    $('#cPay').disabled = true; log(`Round ${round} · ${s.sym}: ${txs.length - from} of ${txs.length} transactions to sign.`);
    try {
      for (let i = from; i < txs.length; i += 8) {
        const part = txs.slice(i, i + 8);
        const bh = await L.rpc('getLatestBlockhash', [{ commitment: 'confirmed' }]);
        part.forEach((tx) => { tx.recentBlockhash = bh.value.blockhash; tx.feePayer = new web3.PublicKey(sess.address); });
        const signed = await window.WALLET.signAll(sess, part);
        for (let k = 0; k < signed.length; k++) {
          const sig = await L.rpc('sendTransaction', [b64(signed[k]), { encoding: 'base64', preflightCommitment: 'confirmed', maxRetries: 5 }]);
          log(`${i + k + 1}/${txs.length} sent · <a href="${C.links.tx(sig)}" target="_blank" rel="noopener">${short(sig)}</a>`);
          await confirm(sig); planned.done = i + k + 1; log(`${i + k + 1}/${txs.length} confirmed ✓`);
        }
      }
      log(`<b>Round ${round} · ${s.sym} done.</b> It shows in the public ledger within a minute.`); toast('Round sent'); $('#cPay').textContent = 'Sign and send';
      planned = null; balances();
    } catch (e) { log(`<span class="err">Stopped: ${e.message}</span> ${planned.done || 0} transactions are confirmed and stay paid. Press again to continue from transaction ${(planned.done || 0) + 1}.`); $('#cPay').textContent = 'Resume'; $('#cPay').disabled = false; }
  });

  showPools();
})();
