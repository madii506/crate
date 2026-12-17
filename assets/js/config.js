// CRATE: everything the site reads lives here. Set the launch values, redeploy, done.
window.CRATE = {
  name: 'CRATE',
  ticker: 'CRATE',

  // ---- set at launch -------------------------------------------------------
  ca: null,          // $CRATE mint address (Token-2022)
  x: null,           // https://x.com/<handle>
  operator: null,    // the wallet that owns the locked Meteora positions, claims the fees and signs payout rounds
  exclude: [],       // extra wallets left out of payouts (team, CEX), besides pools and program accounts

  // ---- rules ---------------------------------------------------------------
  supply: 1000000000,  // 1B, fixed: mint and freeze authority removed at launch
  feePct: 1,           // base fee of every CRATE / stock pool, % per swap (Meteora DAMM v2, set at pool creation)
  meteoraPct: 20,      // Meteora's protocol share of every fee, % (the other 80% belongs to the locked position)
  collectMode: 1,      // DAMM v2 collect_fee_mode 1 = "OnlyB": every fee is collected in the stock (token B)
  minHold: 500000,     // $CRATE needed at the snapshot to be paid (0.05% of supply)
  dustUsd: 0.25,       // a share worth less than this rolls into the next round
  perTx: 7,            // wallets paid per transaction

  // every payout transaction sends 0 SOL to this address, so the ledger can find all of them; nobody holds its key
  tag: 'Hb5r1hKshhRsK7pCEa2M32MLHqcudBXTP5YBcBz8jMZo',

  // ---- the crate: twelve AI giants, each one a tokenized share (xStocks by Backed, 1:1, Token-2022) --------------
  // mints read from Jupiter (verified) on 17 Dec 2026; every one has a Meteora DAMM v2 token badge, checked on chain the same day
  stocks: [
    { sym: 'NVDAx',  co: 'NVIDIA',    tk: 'NVDA',  mint: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh', badge: 'HoeLtVnW6oWdhJCQrWDTwLSitWmUaR3bszz79ExYQPEM', role: 'Makes the GPUs most AI is trained on' },
    { sym: 'MSFTx',  co: 'Microsoft', tk: 'MSFT',  mint: 'XspzcW1PRtgf6Wj92HCiZdjzKCyFekVD8P5Ueh3dRMX', badge: 'BxkUcERBcDPsYWphtUPySg2D48rv2nGCKeNDC63EzoFo', role: 'Azure, Copilot and the biggest backer of OpenAI' },
    { sym: 'GOOGLx', co: 'Alphabet',  tk: 'GOOGL', mint: 'XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN', badge: '93JXsNJZfShV6Q9R4ckDxmQq6qpUx5ToGndDgwBbYb1z', role: 'Gemini models, TPU chips and Google Cloud' },
    { sym: 'METAx',  co: 'Meta',      tk: 'META',  mint: 'Xsa62P5mvPszXL1krVUnU5ar38bBSVcWAB6fmPCo5Zu', badge: '87TD94e4JeQKvRhU9Ydw3KEfM6btqQScpxfrXW3bZxYq', role: 'Llama models and AI across its apps' },
    { sym: 'AMZNx',  co: 'Amazon',    tk: 'AMZN',  mint: 'Xs3eBt7uRfJX8QUs4suhyU8p2M6DoUDrJyWBa8LLZsg', badge: 'HGeb374TXgt2m78HQTK9orhgT17D7jnmoUxCrGDvBMLM', role: 'AWS cloud and its own Trainium chips' },
    { sym: 'AVGOx',  co: 'Broadcom',  tk: 'AVGO',  mint: 'XsgSaSvNSqLTtFuyWPBhK9196Xb9Bbdyjj4fH3cPJGo', badge: '3AiHxZXp1hDAG8xsvrXTc6daVjQVwm7iKtXF5Mj73udo', role: 'Custom AI chips and data-center networking' },
    { sym: 'AMDx',   co: 'AMD',       tk: 'AMD',   mint: 'XsXcJ6GZ9kVnjqGsjBnktRcuwMBmvKWh8S93RefZ1rF', badge: '9HxTUTwbBi9APKQSmF5rXb7jyBjCZmCHEJLGmNANjkfb', role: 'Instinct GPUs for AI data centers' },
    { sym: 'TSMx',   co: 'TSMC',      tk: 'TSM',   mint: 'XsafvsGtzFqqHgTnA3aPC83EAMkacU5mcGtcSayhpVV', badge: '8vbgrPfmYWAbnPUaa6DPncJ2fW22kvnYtsdeYKpDmJz5', role: 'Manufactures the most advanced AI chips' },
    { sym: 'ORCLx',  co: 'Oracle',    tk: 'ORCL',  mint: 'XsjFwUPiLofddX5cWFHW35GCbXcSu1BCUGfxoQAQjeL', badge: 'FPe4QXWmwzXV23go1EqYyS2R672VekESwXmbq8HUxfqZ', role: 'Cloud capacity for the big AI labs' },
    { sym: 'PLTRx',  co: 'Palantir',  tk: 'PLTR',  mint: 'XsoBhf2ufR8fTyNSjqfU71DYGaE6Z3SUGAidpzriAA4', badge: 'H9MGMMLL5vCg3FGNuqN9GkgReSWjpHjiCjMhVvPXYEdi', role: 'AI platforms for governments and companies' },
    { sym: 'AAPLx',  co: 'Apple',     tk: 'AAPL',  mint: 'XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp', badge: 'EaUAddhc1bxEDMATBqrQbvFzaqFa9sZoUdCu4JRUachg', role: 'Apple Intelligence on its devices' },
    { sym: 'TSLAx',  co: 'Tesla',     tk: 'TSLA',  mint: 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB', badge: '7ASqdXfFrSgVDwQGn7dLi3zGvNyiRJohmdJjTJmpvL5Y', role: 'Self-driving and Optimus robots' }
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
    dammV2: 'cpamdpZCGKUy5JxQXB4dcpGPiikHawvSWAd6mEn1sGG',
    token22: 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb',
    token: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
  },
  rpc: ['https://solana-rpc.publicnode.com', 'https://api.mainnet-beta.solana.com'],
  api: {
    price: 'https://lite-api.jup.ag/price/v3?ids=',
    tokens: 'https://lite-api.jup.ag/tokens/v2/search?query=',
    quote: 'https://lite-api.jup.ag/swap/v1/quote',
    pairs: 'https://api.dexscreener.com/token-pairs/v1/solana/',
    meteora: 'https://damm-v2.datapi.meteora.ag/pools/'
  },
  links: {
    buy: (ca) => 'https://jup.ag/swap/SOL-' + ca,
    chart: (ca) => 'https://dexscreener.com/solana/' + ca,
    solscan: (a) => 'https://solscan.io/account/' + a,
    tx: (s) => 'https://solscan.io/tx/' + s,
    token: (a) => 'https://solscan.io/token/' + a,
    meteora: (pool) => 'https://app.meteora.ag/dammv2/' + pool
  },
  sol: 'So11111111111111111111111111111111111111112',
  usdc: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
};
