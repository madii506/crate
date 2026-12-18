// Price history of the twelve stocks in one answer, from Jupiter's chart data (token price on Solana, USD).
// The app reads Jupiter straight from the browser; this endpoint is a cached copy (Vercel edge, 15 min) for anything else.
const MINTS = {
  NVDAx: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh',
  MSFTx: 'XspzcW1PRtgf6Wj92HCiZdjzKCyFekVD8P5Ueh3dRMX',
  GOOGLx: 'XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN',
  METAx: 'Xsa62P5mvPszXL1krVUnU5ar38bBSVcWAB6fmPCo5Zu',
  AMZNx: 'Xs3eBt7uRfJX8QUs4suhyU8p2M6DoUDrJyWBa8LLZsg',
  AVGOx: 'XsgSaSvNSqLTtFuyWPBhK9196Xb9Bbdyjj4fH3cPJGo',
  AMDx: 'XsXcJ6GZ9kVnjqGsjBnktRcuwMBmvKWh8S93RefZ1rF',
  TSMx: 'XsafvsGtzFqqHgTnA3aPC83EAMkacU5mcGtcSayhpVV',
  ORCLx: 'XsjFwUPiLofddX5cWFHW35GCbXcSu1BCUGfxoQAQjeL',
  PLTRx: 'XsoBhf2ufR8fTyNSjqfU71DYGaE6Z3SUGAidpzriAA4',
  AAPLx: 'XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp',
  TSLAx: 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB'
};
const TF = { '1d': ['15_MINUTE', 96, 300], '7d': ['1_HOUR', 168, 900], '30d': ['4_HOUR', 180, 1800], '90d': ['1_DAY', 90, 3600] };
module.exports = async (req, res) => {
  const tf = TF[req.query && req.query.tf] ? req.query.tf : '7d';
  const [iv, n, ttl] = TF[tf];
  res.setHeader('Access-Control-Allow-Origin', '*');
  const series = {};
  await Promise.all(Object.entries(MINTS).map(async ([sym, mint]) => {
    try {
      const r = await fetch(`https://datapi.jup.ag/v2/charts/${mint}?interval=${iv}&to=${Date.now()}&candles=${n}&type=price&quote=usd`, { headers: { accept: 'application/json' } });
      if (!r.ok) return;
      const j = await r.json();
      series[sym] = ((j && j.candles) || []).map((x) => [x.time, Number(Number(x.close).toPrecision(8))]).filter((x) => x[1] > 0).sort((a, b) => a[0] - b[0]);
    } catch (e) {}
  }));
  const complete = Object.keys(series).length === Object.keys(MINTS).length;
  res.setHeader('Cache-Control', complete ? `public, s-maxage=${ttl}, stale-while-revalidate=86400` : 'public, s-maxage=60');
  res.status(complete || Object.keys(series).length ? 200 : 502).json({ tf, at: Math.floor(Date.now() / 1000), source: 'Jupiter', series });
};
