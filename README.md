# CRATE

Every AI giant in one crate. One coin paired with twelve AI giants on Meteora, one locked pool each. Hold $CRATE, get paid in AI stocks.

The site is a static app: no build step and no server code. Every live number is read in the visitor's browser from Jupiter, Solana RPC, Dexscreener and Meteora. When a source does not answer, the app shows "—", never a made-up number.

## Pages

| Route | What it is |
|---|---|
| `/` | Home: hero carousel with the live 3D crate, ticker, the twelve pools, how the crate works, latest payouts, why the crate ($725B AI capex), inside the crate (chips, cloud, apps), and a right rail with the official coin, top/movers and today's race |
| `/explore` | The crate: all twelve stocks, sortable and filterable (price, 24h, company value, holders, on-chain volume, Meteora badge, pool, locked, fees) |
| `/trade` | Terminal: pair list, live chart per pair (Dexscreener, once the pool exists), pairs table, buy/sell panel with split buys |
| `/stock/<SYM>` | One page per stock: live stats, its CRATE pool, payouts in that stock, why it's in the crate, proof, buy/sell panel |
| `/payouts` | Every payout round from the public ledger, filter by stock, Everyone / My wallet, anatomy of a round |
| `/payouts/mine` | Connect or paste any wallet: $CRATE bag, eligibility, share of supply, the twelve stocks it holds |
| `/proof` | Coin authorities and supply, every pool account, locked share, fees and fee settings, all twelve Meteora badges, the payout engine tests, the ledger |
| `/updates` | What changed, newest first |
| `/docs` | Everything, numbered, with three calculators (split buy, fees, payout simulator), under the hood, risks, questions |
| `/console.html` | Operator console: claim links per pool, snapshot holders, plan a round per stock, sign and send it in batches (resumable) |

Search with `/`: stocks, tickers, mints, or any wallet address.

## Files

| Path | What it is |
|---|---|
| `index.html` | The app shell: sidebar, top bar, status bar |
| `vercel.json` | Sends every route to `index.html` (files and `/console.html` are served as they are) |
| `assets/js/config.js` | **The only file you edit**: contract address, X link, operator wallet. The twelve stocks, mints and Meteora badge addresses are in it too |
| `assets/js/app.js` | Router, live data store and every page |
| `assets/js/live.js` | Live reads: Jupiter prices and token stats, Meteora badges, mint authorities, pools (Dexscreener + Meteora), wallet balances, payout ledger |
| `assets/js/split.js` | Split buys and sells: quotes each pair with Jupiter, builds one transaction per pair, simulates every one before the wallet is asked to sign, sends, confirms |
| `assets/js/wallet.js` | Wallet connect (Wallet Standard: Phantom, Solflare, Backpack and others) |
| `assets/js/payout.js` | The payout engine: plan by bag size, then transactions (create the token account if missing, transferChecked, memo, tag). The tests run the same file |
| `assets/js/crate3d.js` | The 3D crate in the hero (three.js r170) |
| `assets/js/console.js` | The operator console |
| `test/payout.test.cjs` | Runs real payout rounds inside LiteSVM on mints built like xStocks (Token-2022: pausable, permanent delegate, scaled UI amount, default state). `cd test && npm i && npm test`: 20 passed |

Vendored: three.js r170 (MIT), @solana/web3.js 1.98.4 (loaded only when a wallet signs, and by the console). Fonts: Archivo Black and Inter Display (OFL), self-hosted.

## How the money moves (Meteora DAMM v2)

1. **One coin.** $CRATE is a Token-2022 coin, 1,000,000,000 supply. Remove mint and freeze authority at creation.
2. **One pool per stock.** Twelve Meteora DAMM v2 pools (program `cpamdpZCGKUy5JxQXB4dcpGPiikHawvSWAd6mEn1sGG`): CRATE / NVDAx, MSFTx, GOOGLx, METAx, AMZNx, AVGOx, AMDx, TSMx, ORCLx, PLTRx, AAPLx, TSLAx.
   - Token A = $CRATE, token B = the stock.
   - Each pool opens with $CRATE only (single-sided): the starting price is the pool's minimum price.
3. **Locked forever.** Lock each position permanently in the same transaction that opens the pool. Meteora: permanently locked liquidity cannot be withdrawn; it still earns fees.
4. **Fees in the stock.** Base fee 1%, collect fee mode **1 = OnlyB** (quote only), so every fee lands as the stock. Meteora keeps 20%; 80% belongs to the locked position.
5. **Split buys.** A buy on the site is cut into one slice per open pool. Each slice: SOL to the stock through Jupiter, then the stock to $CRATE through that stock's pool (Jupiter, venue "Meteora DAMM v2" only, direct route). 0.25% is kept back on the conversion, so up to that can stay in the buyer's wallet as the stock. Checked on 17 Dec 2026: Jupiter routes a stock-to-coin swap 100% through a DAMM v2 pool this way.
6. **Paid to holders.** Claim each position's fees, then pay them out from `/console.html` by bag size. Each payout transaction pays 7 wallets, carries the memo `crate:pay:<round>:<stock>:<part>` and sends 0 SOL to the tag address in `config.js`. The public ledger finds every round that way and counts only rounds signed by `operator`.

Checked on 17 Dec 2026:
- The twelve mints are the verified xStocks on Jupiter (8 decimals, Token-2022).
- Every one has a DAMM v2 **token badge** (PDA `["token_badge", mint]`, owned by the DAMM v2 program). Without one, Meteora refuses Token-2022 mints with pausable / permanent-delegate extensions. The app re-checks all twelve live.
- Meteora's pool API (`https://damm-v2.datapi.meteora.ag/pools/<address>`) answers browsers directly: TVL, permanently locked liquidity (USD), 24h and all-time fees, fee config.

## Deploy (about 2 minutes)

1. Make a new GitHub repo and upload everything in this folder: `index.html`, `console.html`, `vercel.json`, `favicon.svg`, `favicon.png`, `favicon-192.png`, `apple-touch-icon.png`, `og.jpg`, `assets/` (the `test/` folder is optional).
2. Import it on vercel.com/new and press Deploy. Framework preset "Other", no build command, no environment variables. `vercel.json` makes `/explore`, `/trade`, `/stock/NVDAx` and the other routes open the app.
3. The X card image is set to `https://crate-giants.vercel.app/og.jpg` in `index.html` (two places, plus `og:url`). On another domain, change those to the new URL.

Live: https://crate-giants.vercel.app (Vercel project `crate-giants`, repo `madii506/crate`; every push to `main` redeploys).

## Launch, in order

1. **Create $CRATE**: Token-2022, 1B supply, mint and freeze authority removed.
2. **Open the twelve pools** from the operator wallet, one per stock. Either:
   - **Meteora app** (app.meteora.ag → create pool → DAMM v2, custom): token A $CRATE, token B the stock, base fee 1%, fees collected in the quote token only, price range starting at the initial price, deposit $CRATE only, then lock the position permanently.
   - **SDK** (`@meteora-ag/cp-amm-sdk` 1.5.1, `createCustomPool`): `tokenAMint` = CRATE, `tokenBMint` = the stock, `tokenAProgram`/`tokenBProgram` = Token-2022, `tokenBAmount` = 0, `initSqrtPrice` = `sqrtMinPrice`, `collectFeeMode: 1`, base fee 1% in `poolFees`, `isLockLiquidity: true` (or `permanentLockPosition` right after).
   - Split the supply across the twelve pools evenly (for example ~79M $CRATE each). Keep every position NFT in the operator wallet.
3. **Fill in `config.js`**: `ca`, `x`, `operator`. Push to GitHub; Vercel redeploys. The app finds the pools by itself (Dexscreener lists every CRATE pair on Meteora DAMM v2), opens trading in the terminal and on every stock page, and starts reading the ledger.

## Paying a round

1. Claim fees on each pool from the operator wallet (`/console.html` links every pool to its Meteora page). The fees arrive as the stock.
2. Open `/console.html`, connect the operator wallet.
3. **Take snapshot**. Public RPCs sometimes refuse this call; paste your own RPC URL (Helius free tier works).
4. Pick a stock and the amount (defaults to the wallet's balance), then **Show the split**: every wallet paid, the amounts, what rolls over, who is left out and why.
5. **Sign and send**. Batches of 8, confirmed one by one. If anything stops, press again: it resumes where it stopped and nobody is paid twice.
6. Repeat per stock. A stock whose issuer has paused it cannot be paid until the pause lifts; the round fails whole, nobody is half-paid (tested).

## Sources used in the app

- AI capex: Tom's Hardware, 30 Apr 2026, citing the Financial Times ($725B, Microsoft $190B, Alphabet up to $190B, Meta up to $145B).
- xStocks: Solana Foundation case study (Backed, 1:1 backing, extensions, launch 30 Jun 2025, $3B+ on-chain volume and 57K holders by 19 Jan 2026).
- Meteora DAMM v2 docs: liquidity locking, fee configuration (20% protocol fee), collect fee modes, Token-2022 badges.
- OpenAI / Anthropic pre-IPO tokens: The Block, 13 May 2026.
