// Runs CRATE payout rounds for real inside LiteSVM (the Solana runtime with the SPL Token, Token-2022, ATA and Memo programs),
// using the exact builder the site's console uses (site/assets/js/payout.js), on mints built like xStocks:
// Token-2022, 8 decimals, metadata pointer, permanent delegate, pausable, scaled UI amount, accounts start "initialized".
const web3 = require('@solana/web3.js');
const spl = require('@solana/spl-token');
const { LiteSVM, FailedTransactionMetadata } = require('litesvm');
const { getTransactionDecoder } = require('@solana/kit');
const P = require('../assets/js/payout.js')(web3);
const { Keypair, PublicKey, SystemProgram, Transaction } = web3;

const svm = new LiteSVM();
const dec = getTransactionDecoder();
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok  ', m); } else { fail++; console.log('  FAIL', m); } };
function send(tx, signers) {
  tx.recentBlockhash = svm.latestBlockhash(); tx.feePayer = tx.feePayer || signers[0].publicKey; tx.sign(...signers);
  const r = svm.sendTransaction(dec.decode(tx.serialize()));
  if (r instanceof FailedTransactionMetadata) { throw new Error('tx failed: ' + r.toString() + '\n' + r.meta().prettyLogs()); }
  return r;
}
const acct = (a) => svm.getAccount(a.toBase58());
function balance(owner, mint, prog) {
  const a = acct(P.ataOf(owner, mint, prog)); if (!a.exists) return 0n;
  return spl.unpackAccount(P.ataOf(owner, mint, prog), { data: Buffer.from(a.data), owner: prog, lamports: Number(a.lamports), executable: false }, prog).amount;
}
const op = Keypair.generate(); svm.airdrop(op.publicKey.toBase58(), 50_000_000_000n);
const issuer = Keypair.generate(); svm.airdrop(issuer.publicKey.toBase58(), 5_000_000_000n);

// an xStock-like mint. Extensions as listed by the Solana Foundation for xStocks.
function makeXStock(decimals, withPause, withScaled) {
  const mint = Keypair.generate(); const prog = spl.TOKEN_2022_PROGRAM_ID;
  const exts = [spl.ExtensionType.MetadataPointer, spl.ExtensionType.PermanentDelegate, spl.ExtensionType.DefaultAccountState];
  if (withPause) exts.push(spl.ExtensionType.PausableConfig);
  if (withScaled) exts.push(spl.ExtensionType.ScaledUiAmountConfig);
  const len = spl.getMintLen(exts);
  const tx = new Transaction().add(SystemProgram.createAccount({ fromPubkey: op.publicKey, newAccountPubkey: mint.publicKey, space: len, lamports: Number(svm.minimumBalanceForRentExemption(BigInt(len))), programId: prog }));
  tx.add(spl.createInitializeMetadataPointerInstruction(mint.publicKey, issuer.publicKey, mint.publicKey, prog));
  tx.add(spl.createInitializePermanentDelegateInstruction(mint.publicKey, issuer.publicKey, prog));
  tx.add(spl.createInitializeDefaultAccountStateInstruction(mint.publicKey, spl.AccountState.Initialized, prog));
  if (withPause) tx.add(spl.createInitializePausableConfigInstruction(mint.publicKey, issuer.publicKey, prog));
  if (withScaled) tx.add(spl.createInitializeScaledUiAmountConfigInstruction(mint.publicKey, issuer.publicKey, 1.0, prog));
  tx.add(spl.createInitializeMintInstruction(mint.publicKey, decimals, issuer.publicKey, issuer.publicKey, prog));
  const src = P.ataOf(op.publicKey, mint.publicKey, prog);
  tx.add(P.createAtaIdempotent(op.publicKey, src, op.publicKey, mint.publicKey, prog));
  tx.add(spl.createMintToInstruction(mint.publicKey, src, issuer.publicKey, 1_000n * 10n ** BigInt(decimals), [], prog));
  send(tx, [op, mint, issuer]);
  return { mint: mint.publicKey, prog };
}

console.log('CRATE payout test (LiteSVM)');
// 23 holders of $CRATE: 20 wallets, a whale, one under the minimum, and a program account (a pool vault, off curve)
const holders = [];
for (let i = 0; i < 20; i++) holders.push({ owner: Keypair.generate().publicKey.toBase58(), amount: BigInt(600_000 + i * 137_000) * 1_000_000n });
holders.push({ owner: Keypair.generate().publicKey.toBase58(), amount: 90_000_000n * 1_000_000n });
const small = Keypair.generate().publicKey.toBase58(); holders.push({ owner: small, amount: 10_000n * 1_000_000n });
const pda = PublicKey.findProgramAddressSync([Buffer.from('pool_vault')], new PublicKey('CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C'))[0].toBase58(); holders.push({ owner: pda, amount: 200_000_000n * 1_000_000n }); // a Raydium CPMM vault: off curve
const minHold = 500_000n * 1_000_000n; // 500,000 $CRATE at 6 decimals
const TAG = 'Hb5r1hKshhRsK7pCEa2M32MLHqcudBXTP5YBcBz8jMZo';

const cases = [
  { key: 'NVDAx', label: 'xStock-like: Token-2022, 8 dp, pointer + permanent delegate + default state', pause: false, scaled: false },
  { key: 'MSFTx', label: 'xStock-like plus pausable and scaled UI amount (the full xStocks set)', pause: true, scaled: true }
];
for (const a of cases) {
  console.log('\n' + a.key + ' — ' + a.label);
  let mint, prog;
  try { ({ mint, prog } = makeXStock(8, a.pause, a.scaled)); } catch (e) { ok(false, 'mint with these extensions: ' + e.message.split('\n')[0]); continue; }
  ok(true, 'mint created with ' + (a.pause ? 'pausable + scaled UI amount' : 'the base extensions'));
  const total = 12n * 10n ** 8n + 34_567n; // 12.00034567 shares to pay out
  const pl = P.plan({ holders, total, minHold, exclude: [op.publicKey.toBase58()], isOnCurve: (o) => PublicKey.isOnCurve(new PublicKey(o).toBytes()), decimals: 8, priceUsd: 0 });
  ok(pl.eligible === 21, 'eligible wallets = 21 (pool vault and the small bag left out)');
  const txs = P.buildRound({ operator: op.publicKey, mint, decimals: 8, program: 't22', rows: pl.rows, round: 1, asset: a.key, tag: TAG, perTx: 7 });
  ok(txs.length === 3, '21 wallets -> 3 transactions of 7');
  let maxSize = 0, maxCu = 0n, memoSeen = 0;
  for (const tx of txs) {
    tx.recentBlockhash = svm.latestBlockhash(); tx.sign(op);
    maxSize = Math.max(maxSize, tx.serialize().length);
    const r = send(tx, [op]);
    maxCu = r.computeUnitsConsumed() > maxCu ? r.computeUnitsConsumed() : maxCu;
    if (r.logs().some((l) => l.includes('crate:pay:1:' + a.key))) memoSeen++;
  }
  ok(maxSize <= 1232, 'largest transaction ' + maxSize + ' bytes (limit 1232)');
  ok(memoSeen === txs.length, 'every transaction carries its crate:pay memo');
  console.log('        most compute used in one transaction: ' + maxCu + ' (limit set: 400000)');
  let right = 0; for (const r of pl.rows) if (balance(new PublicKey(r.owner), mint, prog) === r.amount) right++;
  ok(right === pl.rows.length, 'every wallet received exactly its planned amount (' + right + '/' + pl.rows.length + ')');
  ok(balance(new PublicKey(pda), mint, prog) === 0n && balance(new PublicKey(small), mint, prog) === 0n, 'nothing sent to the left-out wallets');
  ok(balance(op.publicKey, mint, prog) === 1_000n * 10n ** 8n - pl.sent, 'operator balance down by exactly what was sent; ' + pl.rolled + ' raw units roll over');
  const txs2 = P.buildRound({ operator: op.publicKey, mint, decimals: 8, program: 't22', rows: pl.rows.slice(0, 5), round: 2, asset: a.key, tag: null, perTx: 7 });
  let ok2 = true; try { for (const tx of txs2) send(tx, [op]); } catch (e) { ok2 = false; }
  ok(ok2, 'second round to existing accounts works');
  if (a.pause) {
    // the issuer pauses the token: a round must fail as a whole, nobody half-paid
    const ix = spl.createPauseInstruction ? spl.createPauseInstruction(mint, issuer.publicKey, [], prog) : null;
    if (ix) {
      send(new Transaction().add(ix), [issuer]);
      const before = pl.rows.slice(0, 7).map((r) => balance(new PublicKey(r.owner), mint, prog));
      let refused = false; try { for (const tx of P.buildRound({ operator: op.publicKey, mint, decimals: 8, program: 't22', rows: pl.rows.slice(0, 7), round: 3, asset: a.key, tag: TAG, perTx: 7 })) send(tx, [op]); } catch (e) { refused = true; }
      const after = pl.rows.slice(0, 7).map((r) => balance(new PublicKey(r.owner), mint, prog));
      ok(refused && before.every((b, i) => b === after[i]), 'while the issuer has the token paused, a round is refused whole: nobody half-paid');
    }
  }
}
// the $CRATE half of a harvest is burned: a plain Token-2022 coin, 6 decimals, mint authority removed like $CRATE
{
  const cm = Keypair.generate(); const prog = spl.TOKEN_2022_PROGRAM_ID; const len = spl.getMintLen([]);
  const tx = new Transaction().add(SystemProgram.createAccount({ fromPubkey: op.publicKey, newAccountPubkey: cm.publicKey, space: len, lamports: Number(svm.minimumBalanceForRentExemption(BigInt(len))), programId: prog }));
  tx.add(spl.createInitializeMintInstruction(cm.publicKey, 6, issuer.publicKey, null, prog));
  const src = P.ataOf(op.publicKey, cm.publicKey, prog);
  tx.add(P.createAtaIdempotent(op.publicKey, src, op.publicKey, cm.publicKey, prog));
  tx.add(spl.createMintToInstruction(cm.publicKey, src, issuer.publicKey, 1_000_000_000n * 1_000_000n, [], prog));
  tx.add(spl.createSetAuthorityInstruction(cm.publicKey, issuer.publicKey, spl.AuthorityType.MintTokens, null, [], prog));
  send(tx, [op, cm, issuer]);
  const supply = () => spl.unpackMint(cm.publicKey, { data: Buffer.from(acct(cm.publicKey).data), owner: prog, lamports: 0, executable: false }, prog).supply;
  const s0 = supply(), b0 = balance(op.publicKey, cm.publicKey, prog), amt = 1_234_567n * 1_000_000n;
  const r = send(P.buildBurn({ operator: op.publicKey, mint: cm.publicKey, decimals: 6, program: 't22', amount: amt, round: 4, tag: TAG }), [op]);
  ok(balance(op.publicKey, cm.publicKey, prog) === b0 - amt && supply() === s0 - amt, 'burn: operator balance and total supply both down by exactly the burned amount');
  ok(r.logs().some((l) => l.includes('crate:burn:4')), 'burn transaction carries its crate:burn memo');
}
const pd = P.plan({ holders: holders.slice(0, 21), total: 1_000_000n, minHold, decimals: 8, priceUsd: 130, dustUsd: 0.25 });
ok(pd.rows.every((r) => r.usd >= 0.25) && pd.sent + pd.rolled === 1_000_000n, 'shares under $0.25 roll over; sent + rolled = total');
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
