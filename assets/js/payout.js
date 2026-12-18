// CRATE payout engine. One file for the browser console and for the tests (Node): pass it @solana/web3.js.
// snapshot -> plan (pro-rata, min bag, dust rolls over) -> transactions (ATA create-idempotent + transferChecked, memo, tag).
// The pools are Raydium CPMM pools whose LP is locked with Burn & Earn. A harvest comes out as both tokens of a pool:
// the stock half is paid to holders here (buildRound); the $CRATE half is burned (buildBurn). Nothing else leaves the operator.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else root.CratePayout = factory;
})(typeof self !== 'undefined' ? self : this, function (web3) {
  const { PublicKey, TransactionInstruction, SystemProgram, ComputeBudgetProgram, Transaction } = web3;
  const TOKEN = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
  const TOKEN22 = new PublicKey('TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb');
  const ATA = new PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL');
  const MEMO = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');
  const enc = new TextEncoder();
  const pk = (x) => (x instanceof PublicKey ? x : new PublicKey(x));
  const u64 = (n) => { const b = new Uint8Array(8); let x = BigInt(n); for (let i = 0; i < 8; i++) { b[i] = Number(x & 0xffn); x >>= 8n; } return b; };

  function ataOf(owner, mint, program) {
    return PublicKey.findProgramAddressSync([pk(owner).toBuffer(), pk(program).toBuffer(), pk(mint).toBuffer()], ATA)[0];
  }
  function createAtaIdempotent(payer, ata, owner, mint, program) {
    return new TransactionInstruction({
      programId: ATA, data: Uint8Array.from([1]),
      keys: [
        { pubkey: pk(payer), isSigner: true, isWritable: true }, { pubkey: pk(ata), isSigner: false, isWritable: true },
        { pubkey: pk(owner), isSigner: false, isWritable: false }, { pubkey: pk(mint), isSigner: false, isWritable: false },
        { pubkey: SystemProgram.programId, isSigner: false, isWritable: false }, { pubkey: pk(program), isSigner: false, isWritable: false }
      ]
    });
  }
  function transferChecked(src, mint, dst, owner, amount, decimals, program) {
    const data = new Uint8Array(10); data[0] = 12; data.set(u64(amount), 1); data[9] = decimals;
    return new TransactionInstruction({
      programId: pk(program), data,
      keys: [
        { pubkey: pk(src), isSigner: false, isWritable: true }, { pubkey: pk(mint), isSigner: false, isWritable: false },
        { pubkey: pk(dst), isSigner: false, isWritable: true }, { pubkey: pk(owner), isSigner: true, isWritable: false }
      ]
    });
  }
  function burnChecked(account, mint, owner, amount, decimals, program) {
    const data = new Uint8Array(10); data[0] = 15; data.set(u64(amount), 1); data[9] = decimals;
    return new TransactionInstruction({
      programId: pk(program), data,
      keys: [
        { pubkey: pk(account), isSigner: false, isWritable: true }, { pubkey: pk(mint), isSigner: false, isWritable: true },
        { pubkey: pk(owner), isSigner: true, isWritable: false }
      ]
    });
  }
  function memo(text, signer) {
    return new TransactionInstruction({ programId: MEMO, data: enc.encode(text), keys: [{ pubkey: pk(signer), isSigner: true, isWritable: false }] });
  }

  // token accounts of a mint (jsonParsed getProgramAccounts rows) -> one row per owner
  function holdersFromAccounts(rows) {
    const by = new Map();
    for (const r of rows) {
      const info = r.account && r.account.data && r.account.data.parsed && r.account.data.parsed.info; if (!info) continue;
      const amt = BigInt(info.tokenAmount.amount); if (amt === 0n) continue;
      by.set(info.owner, (by.get(info.owner) || 0n) + amt);
    }
    return [...by.entries()].map(([owner, amount]) => ({ owner, amount }));
  }

  // pro-rata plan. holders: [{owner, amount(bigint)}]; total: bigint (raw units of the asset)
  function plan({ holders, total, minHold, exclude = [], isOnCurve, decimals, priceUsd = 0, dustUsd = 0 }) {
    const ex = new Set(exclude.filter(Boolean).map(String));
    const left = [];
    const elig = holders.filter((h) => {
      let why = null;
      if (ex.has(h.owner)) why = 'excluded';
      else if (isOnCurve && !isOnCurve(h.owner)) why = 'program account';
      else if (h.amount < BigInt(minHold)) why = 'under the minimum';
      if (why) left.push({ ...h, why });
      return !why;
    });
    const sum = elig.reduce((a, h) => a + h.amount, 0n);
    const rows = []; let sent = 0n; let dust = 0n;
    if (sum > 0n && total > 0n) {
      for (const h of elig) {
        const amt = (BigInt(total) * h.amount) / sum;
        const usd = (Number(amt) / 10 ** decimals) * priceUsd;
        if (amt === 0n || (priceUsd > 0 && usd < dustUsd)) { dust += amt; continue; }
        rows.push({ owner: h.owner, bag: h.amount, amount: amt, usd }); sent += amt;
      }
    }
    rows.sort((a, b) => (b.amount > a.amount ? 1 : b.amount < a.amount ? -1 : 0));
    return { rows, sent, rolled: BigInt(total) - sent, eligible: elig.length, eligibleSupply: sum, left, dust };
  }

  // transactions for one round of one asset. Every tx: compute budget, memo, 0-lamport tag transfer, then per wallet ATA + transfer.
  function buildRound({ operator, mint, decimals, program, rows, round, asset, tag, perTx = 7, cuPrice = 20000 }) {
    const op = pk(operator), m = pk(mint), prog = pk(program === 't22' ? TOKEN22 : program === 'spl' ? TOKEN : program);
    const src = ataOf(op, m, prog);
    const txs = []; const n = Math.ceil(rows.length / perTx);
    for (let i = 0; i < n; i++) {
      const part = rows.slice(i * perTx, (i + 1) * perTx);
      const tx = new Transaction();
      tx.add(ComputeBudgetProgram.setComputeUnitLimit({ units: 400000 })); // measured max ~165k for 7 Token-2022 wallets
      if (cuPrice) tx.add(ComputeBudgetProgram.setComputeUnitPrice({ microLamports: cuPrice }));
      tx.add(memo(`crate:pay:${round}:${asset}:${i + 1}/${n}`, op));
      if (tag) tx.add(SystemProgram.transfer({ fromPubkey: op, toPubkey: pk(tag), lamports: 0 }));
      for (const r of part) {
        const dst = ataOf(r.owner, m, prog);
        tx.add(createAtaIdempotent(op, dst, r.owner, m, prog));
        tx.add(transferChecked(src, m, dst, op, r.amount, decimals, prog));
      }
      tx.feePayer = op; txs.push(tx);
    }
    return txs;
  }


  // the $CRATE half of a harvest, burned from the operator's own token account: memo crate:burn:<round>, 0-lamport tag transfer
  function buildBurn({ operator, mint, decimals, program, amount, round, tag, cuPrice = 20000 }) {
    const op = pk(operator), m = pk(mint), prog = pk(program === 't22' ? TOKEN22 : program === 'spl' ? TOKEN : program);
    const tx = new Transaction();
    tx.add(ComputeBudgetProgram.setComputeUnitLimit({ units: 60000 }));
    if (cuPrice) tx.add(ComputeBudgetProgram.setComputeUnitPrice({ microLamports: cuPrice }));
    tx.add(memo(`crate:burn:${round}`, op));
    if (tag) tx.add(SystemProgram.transfer({ fromPubkey: op, toPubkey: pk(tag), lamports: 0 }));
    tx.add(burnChecked(ataOf(op, m, prog), m, op, amount, decimals, prog));
    tx.feePayer = op;
    return tx;
  }

  // read a payout transaction (jsonParsed getTransaction) back into a ledger row
  function readPayout(tx, operator) {
    if (!tx || !tx.meta) return null;
    const logs = tx.meta.logMessages || [];
    let text = null;
    for (const l of logs) { const mm = /Memo \(len \d+\): "(crate:pay:[^"]+)"/.exec(l); if (mm) { text = mm[1]; break; } }
    if (!text) {
      for (const ix of tx.transaction.message.instructions || []) if ((ix.program === 'spl-memo') && typeof ix.parsed === 'string' && ix.parsed.startsWith('crate:pay:')) text = ix.parsed;
    }
    if (!text) return null;
    const [, , round, asset, batch] = text.split(':');
    const pre = new Map(), post = new Map();
    for (const b of tx.meta.preTokenBalances || []) pre.set(b.accountIndex, b);
    for (const b of tx.meta.postTokenBalances || []) post.set(b.accountIndex, b);
    const paid = []; let mint = null;
    for (const [idx, b] of post) {
      if (operator && b.owner === operator) continue;
      const before = pre.get(idx); const a0 = before ? BigInt(before.uiTokenAmount.amount) : 0n; const a1 = BigInt(b.uiTokenAmount.amount);
      if (a1 > a0) { paid.push({ owner: b.owner, raw: a1 - a0, dec: b.uiTokenAmount.decimals }); mint = b.mint; }
    }
    return { sig: tx.transaction.signatures[0], time: tx.blockTime, round, asset, batch, mint, paid, ok: !tx.meta.err };
  }

  return { TOKEN, TOKEN22, ATA, MEMO, ataOf, createAtaIdempotent, transferChecked, burnChecked, memo, holdersFromAccounts, plan, buildRound, buildBurn, readPayout };
});
