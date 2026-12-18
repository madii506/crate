// CRATE: everything the site reads lives here. Set the launch values, redeploy, done.
window.CRATE = {
  name: 'CRATE',
  ticker: 'CRATE',

  // ---- set at launch -------------------------------------------------------
  ca: 'D3y6ZAkmiFSwWxcRJ5BrAnwcyXTyiB4CtG6RXnTCyqtJ', // $CRATE mint address
  x: null,           // https://x.com/<handle>
  operator: null,    // the wallet that holds the twelve Raydium Fee Key NFTs, harvests the fees, burns the $CRATE half and signs payout rounds
  exclude: [],       // extra wallets left out of payouts (team, CEX), besides pools and program accounts

  // ---- rules ---------------------------------------------------------------
  supply: 1000000000,  // 1B, fixed: mint and freeze authority removed at launch
  feePct: 1,           // swap fee of every CRATE / stock pool, % (Raydium CPMM fee tier 1%, AmmConfig index 1, fixed for the pool's life)
  rayPct: 16,          // Raydium's share of every fee, %: 12% RAY buybacks + 4% treasury (docs.raydium.io, protocol fees)
  lpPct: 84,           // the rest stays in the pool for its LP, which is locked with Burn & Earn: the Fee Key claims it
  minHold: 500000,     // $CRATE needed at the snapshot to be paid (0.05% of supply)
  dustUsd: 0.25,       // a share worth less than this rolls into the next round
  perTx: 7,            // wallets paid per transaction
  confirmMs: 75000,    // how long the console waits for one confirmation before it stops and offers Resume

  // every payout transaction sends 0 SOL to this address, so the ledger can find all of them; nobody holds its key
  tag: 'Hb5r1hKshhRsK7pCEa2M32MLHqcudBXTP5YBcBz8jMZo',

  // ---- the crate: twelve AI giants, each one a tokenized share (xStocks by Backed, 1:1, Token-2022) --------------
  // mints read from Jupiter (verified) on 17 Dec 2026. badge = the account Raydium's CPMM program keeps for each Token-2022
  // mint it accepts (seed "support_mint" + mint); all twelve were found on chain, owned by the CPMM program, the same day
  stocks: [
    { sym: 'NVDAx',  co: 'NVIDIA',    tk: 'NVDA',  mint: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh', badge: '28cNYLNmdvbAKnhh4ktwsGrHRpPv3oTbGP2zKmBJy386', role: 'Makes the GPUs most AI is trained on' },
    { sym: 'MSFTx',  co: 'Microsoft', tk: 'MSFT',  mint: 'XspzcW1PRtgf6Wj92HCiZdjzKCyFekVD8P5Ueh3dRMX', badge: 'AHkKvrCyBs3HHWiYGFhzDZ3sDXsfsdL9myDLrEgG63ft', role: 'Azure, Copilot and the biggest backer of OpenAI' },
    { sym: 'GOOGLx', co: 'Alphabet',  tk: 'GOOGL', mint: 'XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN', badge: '9nktsHqoqSmJZXHkRMj93Hikx7np7Va3X33HYUNbYZBM', role: 'Gemini models, TPU chips and Google Cloud' },
    { sym: 'METAx',  co: 'Meta',      tk: 'META',  mint: 'Xsa62P5mvPszXL1krVUnU5ar38bBSVcWAB6fmPCo5Zu', badge: '552yWw64RKV455CK8uJ9rVby4STHx3xr4USqGVkNzyEN', role: 'Llama models and AI across its apps' },
    { sym: 'AMZNx',  co: 'Amazon',    tk: 'AMZN',  mint: 'Xs3eBt7uRfJX8QUs4suhyU8p2M6DoUDrJyWBa8LLZsg', badge: '2wNRfnFfAnboLd3ho2qhWhVEHeDwBoSN4nF48V4iDsJ5', role: 'AWS cloud and its own Trainium chips' },
    { sym: 'AVGOx',  co: 'Broadcom',  tk: 'AVGO',  mint: 'XsgSaSvNSqLTtFuyWPBhK9196Xb9Bbdyjj4fH3cPJGo', badge: '5ZcELeRgaEv7C9uUS4shHQnjGdV9ReFS2Ydjg4Xvenoc', role: 'Custom AI chips and data-center networking' },
    { sym: 'AMDx',   co: 'AMD',       tk: 'AMD',   mint: 'XsXcJ6GZ9kVnjqGsjBnktRcuwMBmvKWh8S93RefZ1rF', badge: '9RQdeh5bRNdWw6kAJxPeTTsW5zyirgSYjKD6qVygbRdu', role: 'Instinct GPUs for AI data centers' },
    { sym: 'TSMx',   co: 'TSMC',      tk: 'TSM',   mint: 'XsafvsGtzFqqHgTnA3aPC83EAMkacU5mcGtcSayhpVV', badge: 'BXjYgdngoNB8t69UuYjNkgnmCNpPrDy2AuYSdk2mR2Re', role: 'Manufactures the most advanced AI chips' },
    { sym: 'ORCLx',  co: 'Oracle',    tk: 'ORCL',  mint: 'XsjFwUPiLofddX5cWFHW35GCbXcSu1BCUGfxoQAQjeL', badge: '9JQoYjd7sFb4F3pCA32EXGNTVvUkg8NxVGdMfKv8RFKy', role: 'Cloud capacity for the big AI labs' },
    { sym: 'PLTRx',  co: 'Palantir',  tk: 'PLTR',  mint: 'XsoBhf2ufR8fTyNSjqfU71DYGaE6Z3SUGAidpzriAA4', badge: 'DHNpgQu5YLE9XyG1KXnWMdwxYwEWmgFe9JcavLssg3nP', role: 'AI platforms for governments and companies' },
    { sym: 'AAPLx',  co: 'Apple',     tk: 'AAPL',  mint: 'XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp', badge: '5n2VQhaCpZ2E5XJmbnxsXm4gVu2DsoLMuP6huY2nND8M', role: 'Apple Intelligence on its devices' },
    { sym: 'TSLAx',  co: 'Tesla',     tk: 'TSLA',  mint: 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB', badge: 'Hw2NepTbWdZC12qi6o1Nf616X9ec7x6aTznQd8yTCm6u', role: 'Self-driving and Optimus robots' }
  ],
  stockDecimals: 8,

  // token logos, as Jupiter lists them (17 Dec 2026). Served through this site (/icons, see vercel.json) so they load
  // same-origin; if a logo ever fails, the app falls back to the remote file, then to a letter tile.
  icons: {
    NVDAx: 'j/5550a81a36c9cce2af5d8b738bcf665c7b4da250a4652dd025107a5d6f0b9458.webp',
    MSFTx: 'j/01cc89d2a92ce9845c11e410e1b21614cc211f65239934b3c54d95cf06a84910.webp',
    GOOGLx: 'j/12d3b57880ed15dda32a5f89564aa9adf6e30f5dd8a44d1a645b3dc00f7e45be.webp',
    METAx: 'j/a636a567e1cfdaa487635e36e24467d111a7bdd6f072b41eb41bea784088e9ab.webp',
    AMZNx: 'j/87e95b3d4c30c31504766b1d0e29dbcedabeafc27ecfae8c352c5cccad3efdec.webp',
    AVGOx: 'j/a8902bb7af8e0701d1ba733be7b946e1ff31053874790a618d6ee7c312b0f5ef.webp',
    AMDx: 'j/e43fb0cd703654b335a61c8169562465771dc4734a3ebf308d79afb0ab15ab3d.webp',
    TSMx: 'b/TSMx.png',
    ORCLx: 'j/2b7f91545399860a2b35979e9edad02820915e1e01859d612f9ef07ec3e5c6d4.webp',
    PLTRx: 'j/afd314eefeb88fe66d1cb78b2d6d71a7e408c2853ef6729ced1be3987e6fa8cc.webp',
    AAPLx: 'j/90317b8915c9a1527a0b6380150503edec7d75b5040220e8c9e7932239cf2675.webp',
    TSLAx: 'j/e1d90902b191d70826c331e81dee1c19bf7d8884e436626153ff09397c36d278.webp'
  },
  iconLocal: (path) => (path.startsWith('j/') ? '/icons/' + path.slice(2) : path.startsWith('b/') ? '/icons-b/' + path.slice(2) : path),
  iconRemote: (path) => (path.startsWith('j/') ? 'https://static.datapi.jup.ag/token-icons/' + path.slice(2) : path.startsWith('b/') ? 'https://xstocks-metadata.backed.fi/logos/tokens/' + path.slice(2) : path),

  // ---- chain + data ----------------------------------------------------------
  programs: {
    cpmm: 'CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C',      // Raydium CPMM (CP-Swap); Jupiter calls it "Raydium CP"
    lock: 'LockrWmn6K5twhz3y9w1dQERbmgSaRkfnTeTKbpofwE',      // Raydium Lock LP: Burn & Earn, issues the Fee Key NFT
    cpmmConfig: 'G95xxie3XbkCqtE39GgQ9Ggc7xBC8Uceve7HFDEFApkc', // CPMM AmmConfig index 1: 1% trade fee, 12% protocol, 4% fund
    token22: 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',
    token: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
  },
  rpc: ['https://solana-rpc.publicnode.com', 'https://api.mainnet-beta.solana.com'],
  api: {
    price: 'https://lite-api.jup.ag/price/v3?ids=',
    tokens: 'https://lite-api.jup.ag/tokens/v2/search?query=',
    quote: 'https://lite-api.jup.ag/swap/v1/quote',
    pairs: 'https://api.dexscreener.com/token-pairs/v1/solana/',
    raydium: 'https://api-v3.raydium.io'
  },
  links: {
    buy: (ca) => 'https://raydium.io/swap/?inputMint=sol&outputMint=' + ca,
    chart: (ca) => 'https://dexscreener.com/solana/' + ca,
    solscan: (a) => 'https://solscan.io/account/' + a,
    tx: (s) => 'https://solscan.io/tx/' + s,
    token: (a) => 'https://solscan.io/token/' + a,
    raydium: (mint) => 'https://raydium.io/liquidity-pools/?token=' + mint,
    portfolio: 'https://raydium.io/portfolio/'
  },
  refs: {
    raydiumPost: 'https://x.com/Raydium/status/2133674873214177371',
    thestreet: 'https://www.thestreet.com/crypto/markets/raydium-executive-says-pairing-meme-coins-with-tokenized-stocks-brought-wall-street-to-traders-without-brokerage-accounts',
    rayFees: 'https://docs.raydium.io/raydium/protocol/protocol-fees',
    burnEarn: 'https://docs.raydium.io/raydium/burn-and-earn'
  },
  sol: 'So11111111111111111111111111111111111111112',
  usdc: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
};
