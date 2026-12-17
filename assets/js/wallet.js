// Wallet connect: Wallet Standard wallets (Phantom, Solflare, Backpack, ...) with a fallback to injected providers.
// Public site: only reads the address. Console: also signs payout transactions.
(function () {
  const found = [];
  const register = (...ws) => { for (const w of ws) { try { if (w && w.features && w.features['standard:connect'] && (w.chains || []).some((c) => String(c).startsWith('solana:')) && !found.includes(w)) found.push(w); } catch (e) {} } return () => {}; };
  window.addEventListener('wallet-standard:register-wallet', (e) => { try { e.detail({ register }); } catch (err) {} });
  try { window.dispatchEvent(new CustomEvent('wallet-standard:app-ready', { detail: { register } })); } catch (e) {}

  function legacy() {
    const out = [];
    const add = (name, p, icon) => { if (p && p.connect && !found.some((w) => w.name === name)) out.push({ name, legacy: p, icon }); };
    add('Phantom', window.phantom && window.phantom.solana); add('Solflare', window.solflare); add('Backpack', window.backpack);
    if (!out.length && window.solana && window.solana.connect) add('Wallet', window.solana);
    return out;
  }
  function list() { return found.map((w) => ({ name: w.name, icon: w.icon, std: w })).concat(legacy()); }

  async function connect(entry) {
    if (entry.std) {
      const r = await entry.std.features['standard:connect'].connect();
      const acc = (r && r.accounts && r.accounts[0]) || entry.std.accounts[0];
      return { name: entry.name, address: acc.address, account: acc, std: entry.std };
    }
    const r = await entry.legacy.connect();
    const pk = (r && r.publicKey) || entry.legacy.publicKey;
    return { name: entry.name, address: pk.toString(), legacy: entry.legacy };
  }
  // sign web3.js Transactions; returns serialized signed bytes (Uint8Array[])
  async function signAll(sess, txs) {
    if (sess.std) {
      const f = sess.std.features['solana:signTransaction'];
      if (!f) throw new Error(sess.name + ' cannot sign transactions here');
      const outs = await f.signTransaction(...txs.map((tx) => ({ transaction: tx.serialize({ requireAllSignatures: false, verifySignatures: false }), account: sess.account, chain: 'solana:mainnet' })));
      return outs.map((o) => o.signedTransaction);
    }
    const signed = sess.legacy.signAllTransactions ? await sess.legacy.signAllTransactions(txs) : await Promise.all(txs.map((t) => sess.legacy.signTransaction(t)));
    return signed.map((t) => t.serialize());
  }

  function picker() {
    return new Promise((resolve) => {
      const ws = list();
      const box = document.createElement('div'); box.className = 'picker';
      const links = [['Phantom', 'https://phantom.app/download'], ['Solflare', 'https://solflare.com/download'], ['Backpack', 'https://backpack.app/download']];
      box.innerHTML = '<div class="picker-in" role="dialog" aria-label="Connect a wallet"><h3>Connect a wallet</h3>' +
        (ws.length ? ws.map((w, i) => `<button class="w" data-i="${i}">${w.icon ? `<img src="${w.icon}" alt="">` : ''}<span>${w.name}</span></button>`).join('')
          : '<p class="none">No Solana wallet found in this browser. Install one, or paste your address instead.</p>' + links.map(([n, u]) => `<a class="w btn g" style="margin-top:8px;width:100%" href="${u}" target="_blank" rel="noopener">Get ${n}</a>`).join('')) +
        '<button class="x">Close</button></div>';
      const done = (v) => { box.remove(); resolve(v); };
      box.addEventListener('click', async (e) => {
        if (e.target === box || e.target.closest('.x')) return done(null);
        const b = e.target.closest('button.w'); if (!b) return;
        try { done(await connect(ws[Number(b.dataset.i)])); } catch (err) { done({ error: err && err.message ? err.message : 'Connection was declined' }); }
      });
      document.body.appendChild(box);
    });
  }
  window.WALLET = { list, connect, signAll, picker };
})();
