# CRATE

Every AI giant in one crate. One coin paired with twelve AI giants on Raydium, one locked pool each. Hold $CRATE, get paid in AI stocks.

The site is a static app: no build step and no server code. Every live number is read in the visitor's browser from Jupiter, Solana RPC, Raydium's API and Dexscreener. When a source does not answer, the app shows "—", never a made-up number.

## Pages

| Route | What it is |
|---|---|
| `/` | Home: hero carousel with the live 3D crate (each stock's logo on its block), ticker, the crate live (a treemap of the twelve sized by company value or value on Solana, colored by 24h, with Share: a PNG drawn in the browser plus a prefilled post), the twelve pools, live on Solana today (most traded, most holders, biggest moves), already on Raydium (every Raydium pool holding the twelve, biggest pool, busiest stock), the twelve together (equal-weight index 1D/7D/30D/90D with Wall Street hours shaded, and the race, replayed candle by candle), how the twelve move together (correlation matrix and typical daily swings, 7D/30D/90D), how the crate works, follow the fees (slider), coins that ran on one piece next to CRATE's every piece (press figures with sources), the launch tracker (every step checked on chain), latest payouts, why the crate ($725B AI capex), inside the crate, and a right rail with top/movers, today's race and the issuer status of all twelve stocks |
| `/explore` | The crate: all twelve stocks in four views (Market, Holders, Map, Pools), sortable and filterable: price, 1h, 24h, company value, value on Solana, liquidity, organic score, holders and their 24h change, traders, buy/sell flow, net buyers, Raydium approval, issuer status, the stock on Raydium today, the CRATE pool, LP locked, LP fees |
| `/trade` | Terminal: pair list, live chart per pair (Dexscreener, once the pool exists), pairs table, buy/sell panel with split buys |
| `/stock/<SYM>` | One page per stock: the chart with the twelve together drawn on it and Wall Street hours shaded, 5m/1h/6h/24h moves, live stats, its CRATE pool, today's trading on Solana (traders, buys and sells, net buyers, buy/sell pressure, organic score), the token's Token-2022 extensions read from the chain (pause, UI multiplier, permanent delegate, transfer hook), payouts in that stock, proof, buy/sell panel |
| `/payouts` | Every payout round from the public ledger, filter by stock, Everyone / My wallet, anatomy of a round |
| `/payouts/mine` | Connect or paste any wallet: $CRATE bag, eligibility, share of supply, the twelve stocks it holds |
| `/proof` | Every live source with the time it last answered, a self-check of every data path (13 checks with timings, a real swap transaction built and not sent, a copyable report; `/proof?run=1` starts it), coin authorities and supply, every pool account, LP locked share, fees and fee tier, all twelve Raydium CPMM approvals, burns, the issuer controls of all twelve stocks (live), the payout engine tests, the ledger |
| `/updates` | What changed, newest first |
| `/docs` | 23 numbered sections: what it is, why Raydium, the runners, pairing, the twelve, approvals, the lock, one trade step by step (pool simulator), split buys (route drawn live), selling, fees, payouts, one round step by step, checking the ledger, every address, every data source, the launch plan, proof, under the hood, what can go wrong, risks, a glossary and questions |
| `/console.html` | Operator console: harvest links per pool, burn the $CRATE half, snapshot holders, plan a round per stock, sign and send it in batches (resumable) |

Search with `/` or Ctrl/Cmd+K: stocks, tickers, mints, any wallet address, every page, every docs section, and three actions (run the self-check, share today's crate, replay the race).

## Files

| Path | What it is |
|---|---|
| `index.html` | The app shell: sidebar, top bar, status bar |
| `vercel.json` | Serves the token logos through `/icons` (Jupiter's logo files, proxied so they load same-origin) and sends every route to `index.html` |
| `assets/js/config.js` | **The only file you edit**: contract address, X link, operator wallet. The twelve stocks, mints and Raydium approval addresses are in it too |
| `assets/js/app.js` | Router, live data store and every page |
| `assets/js/live.js` | Live reads: Jupiter prices, token stats and charts, Raydium approvals, each stock on Raydium, mint authorities, the CRATE pools (Raydium API, Dexscreener fallback), wallet balances, the payout and burn ledger |
| `assets/js/split.js` | Split buys and sells: quotes each pair with Jupiter, builds one transaction per pair, simulates every one before the wallet is asked to sign, sends, confirms |
| `assets/js/wallet.js` | Wallet connect (Wallet Standard: Phantom, Solflare, Backpack and others) |
| `assets/js/payout.js` | The payout engine: plan by bag size, then transactions (create the token account if missing, transferChecked, memo, tag), and the burn of the $CRATE half. The tests run the same file |
| `assets/js/crate3d.js` | The 3D crate in the hero (three.js r170) |
| `assets/js/console.js` | The operator console |
| `test/payout.test.cjs` | Runs real payout rounds inside LiteSVM on mints built like xStocks (Token-2022: pausable, permanent delegate, scaled UI amount, default state). `cd test && npm i && npm test`: 22 passed (burn included) |

Vendored: three.js r170 (MIT), @solana/web3.js 1.98.4 (loaded only when a wallet signs, and by the console). Fonts: Archivo Black and Inter Display (OFL), self-hosted.

## How the money moves (Raydium CPMM)

1. **One coin.** $CRATE is a Token-2022 coin, 1,000,000,000 supply. Remove mint and freeze authority at creation.
2. **One pool per stock.** Twelve Raydium CPMM pools (program `CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C`, Jupiter calls it "Raydium CP"): CRATE / NVDAx, MSFTx, GOOGLx, METAx, AMZNx, AVGOx, AMDx, TSMx, ORCLx, PLTRx, AAPLx, TSLAx.
   - Fee tier 1%: AmmConfig index 1, `G95xxie3XbkCqtE39GgQ9Ggc7xBC8Uceve7HFDEFApkc` (trade fee 10000, protocol 120000, fund 40000, all in millionths). Fixed for the pool's life.
   - A CPMM pool needs both tokens to open: an equal slice of $CRATE plus a small amount of the stock. Their ratio is the starting price.
   - Raydium charges 0.15 SOL per pool to create it (`createPoolFee` in the config, read 17 Dec 2026).
3. **Locked forever.** Open each pool with a start time a few minutes ahead and lock all of its LP with Raydium's Burn & Earn (program `LockrWmn6K5twhz3y9w1dQERbmgSaRkfnTeTKbpofwE`, "Raydium Lock LP") before trading starts. Locked liquidity cannot be retrieved; the Fee Key NFT it mints claims the fees.
4. **Fees.** 1% per trade, taken from the input token. Raydium keeps 16% (12% RAY buybacks, 4% treasury); 84% stays in the pool for the locked LP. A harvest burns the fee part of the locked LP and pays out **both tokens** in proportion (about half stock, half $CRATE by value).
5. **Split buys.** A buy on the site is cut into one slice per open pool. Each slice: SOL to the stock through Jupiter, then the stock to $CRATE through that stock's pool (Jupiter, venue "Raydium CP" only, direct route). Leg 2 spends exactly leg 1's guaranteed minimum (0.5% slippage limit on leg 1), so up to 0.5% of a slice can stay in the buyer's wallet as the stock. Pairs that cannot be quoted are left out and named; pairs whose legs do not fit one transaction send leg 2 only after leg 1 landed and a fresh simulation passes. Address lookup tables named by Jupiter are read from Solana. Checked on 17 Dec 2026: Jupiter routes an NVDAx-to-coin swap 100% through a Raydium CPMM pool this way.
6. **Stock half to holders, $CRATE half burned.** From `/console.html`: burn the harvested $CRATE (burnChecked, memo `crate:burn:<round>`), then pay each stock out by bag size. Each payout transaction pays 7 wallets, carries the memo `crate:pay:<round>:<stock>:<part>`; payouts and burns both send 0 SOL to the tag address in `config.js`. The public ledger finds every one that way and counts only what `operator` signed.

Checked on 17 Dec 2026:
- The twelve mints are the verified xStocks on Jupiter (8 decimals, Token-2022).
- Every one has a Raydium CPMM **approval account** (PDA `["support_mint", mint]` under the CPMM program, 105 bytes, owned by the CPMM program). Raydium's CPMM accepts Token-2022 mints with pausable / permanent-delegate extensions through these. The app re-checks all twelve live.
- 10 of the 12 already sit in Raydium CPMM pools (AMDx and ORCLx only in CLMM pools so far; their approvals exist).
- Raydium's API (`https://api-v3.raydium.io/pools/info/mint?mint1=<mint>&poolType=standard&...`) answers browsers directly: TVL, `burnPercent` (LP burned or locked), day/week/month volume and fees, config.

## Deploy (about 2 minutes)

1. Make a new GitHub repo and upload everything in this folder: `index.html`, `console.html`, `vercel.json`, `favicon.svg`, `favicon.png`, `favicon-192.png`, `apple-touch-icon.png`, `og.jpg`, `assets/` (the `test/` folder is optional).
2. Import it on vercel.com/new and press Deploy. Framework preset "Other", no build command, no environment variables. `vercel.json` makes `/explore`, `/trade`, `/stock/NVDAx` and the other routes open the app.
3. The X card image is set to `https://crate-giants.vercel.app/og.jpg` in `index.html` (two places, plus `og:url`). On another domain, change those to the new URL.

Live: https://crate-giants.vercel.app (Vercel project `crate-giants`, repo `madii506/crate`; every push to `main` redeploys).

## Launch, in order

1. **Create $CRATE**: Token-2022, 1B supply, mint and freeze authority removed.
2. **Open the twelve pools** from the operator wallet, one per stock. Either:
   - **Raydium app** (raydium.io → Liquidity → Create → Standard AMM / CPMM): base $CRATE, quote the stock, fee tier 1%, an equal slice of $CRATE plus a small amount of the stock, start time a few minutes ahead.
   - **SDK** (`@raydium-io/raydium-sdk-v2`, `raydium.cpmm.createPool`): CPMM program and pool-fee account from the SDK constants, `mintA`/`mintB` with the Token-2022 program for both, `mintAAmount`/`mintBAmount`, `startTime` = now + 5 min, `feeConfig` = the 1% config above (`raydium.api.getCpmmConfigs()`).
3. **Lock every pool's LP** before its start time: Raydium Portfolio → the position → Burn & Earn, or `raydium.cpmm.lockLp({ poolInfo, lpAmount, withMetadata: true })`. Keep all twelve Fee Key NFTs in the operator wallet.
4. **Fill in `config.js`**: `ca`, `x`, `operator`. Push to GitHub; Vercel redeploys. The app finds the pools by itself (Raydium's API lists every CPMM pool with $CRATE), opens trading in the terminal and on every stock page, and starts reading the ledger.

## Paying a round

1. **Harvest** each locked position from the operator wallet: Raydium Portfolio → claim, or `raydium.cpmm.harvestLockLp({ poolInfo, nftMint, lpFeeAmount })`. It pays out the stock and $CRATE.
2. Open `/console.html`, connect the operator wallet.
3. **Burn** the harvested $CRATE (step 2 in the console). The operator holds no $CRATE of its own.
4. **Take snapshot**. Public RPCs sometimes refuse this call; paste your own RPC URL (Helius free tier works).
5. Pick a stock and the amount (defaults to the wallet's balance), then **Show the split**: every wallet paid, the amounts, what rolls over, who is left out and why.
6. **Sign and send**. Batches of 8, confirmed one by one. If anything stops, press again: it resumes where it stopped and nobody is paid twice.
7. Repeat per stock. A stock whose issuer has paused it cannot be paid until the pause lifts; the round fails whole, nobody is half-paid (tested).

## Sources used in the app

- AI capex: Tom's Hardware, 30 Apr 2026, citing the Financial Times ($725B, Microsoft $190B, Alphabet up to $190B, Meta up to $145B).
- xStocks: Solana Foundation case study (Backed, 1:1 backing, extensions, launch 30 Jun 2025, $3B+ on-chain volume and 57K holders by 19 Jan 2026).
- Raydium docs: protocol fees (84% LP, 12% RAY buybacks, 4% treasury), Burn & Earn (locked LP, Fee Key), CPMM locking and harvesting. Raydium API v3: CPMM configs (1% tier, 0.15 SOL create fee).
- Raydium on X, 17 Dec 2026: "Pairing memes with tokenized stocks?" (x.com/Raydium/status/2133674873214177371), and TheStreet, 17 Dec 2026, interview with Raydium CMO Ben Ungvari (400K to 1.9M stock-token wallets, $4B+ tokenized-stock volume by 21 Aug, first stock-priced coin on LaunchLab 1 Sep, 850K to 2.2M Solana tokenized-equity holders, 30+ companies objecting).
- OpenAI / Anthropic pre-IPO tokens: The Block, 13 May 2026.
