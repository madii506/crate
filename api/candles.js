// Price history of the twelve stocks for the CRATE app, from each stock's top Solana pool on GeckoTerminal.
// One call here serves every visitor: the answer is cached at Vercel's edge (15 min), so GeckoTerminal's rate limit is never hit by visitors.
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
const TF = { '1d': ['minute', 15, 96, 300], '7d': ['hour', 1, 168, 900], '30d': ['hour', 4, 180, 1800], '90d': ['day', 1, 90, 3600] };
const GT = 'https://api.geckoterminal.com/api/v2/networks/solana';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url, tries = 4) {
  for (let i = 0; i < tries; i++) {
    const r = await fetch(url, { headers: { accept: 'application/json' } });
    if (r.status === 429) { await sleep(2000 * (i + 1)); continue; }
    if (!r.ok) throw new Error('GeckoTerminal answered ' + r.status);
    return r.json();
  }
  throw new Error('GeckoTerminal rate limit');
}
module.exports = async (req, res) => {
  const tf = TF[req.query && req.query.tf] ? req.query.tf : '7d';
  const [unit, agg, limit, ttl] = TF[tf];
  res.setHeader('Access-Control-Allow-Origin', '*');
  try {
    const multi = await get(`${GT}/tokens/multi/${Object.values(MINTS).join(',')}?include=top_pools`);
    const pools = {};
    for (const t of multi.data || []) {
      const sym = Object.keys(MINTS).find((k) => MINTS[k] === (t.attributes && t.attributes.address));
      const p = t.relationships && t.relationships.top_pools && t.relationships.top_pools.data && t.relationships.top_pools.data[0];
      if (sym && p) pools[sym] = String(p.id).replace(/^solana_/, '');
    }
    const series = {};
    for (const sym of Object.keys(MINTS)) {
      if (!pools[sym]) continue;
      try {
        const j = await get(`${GT}/pools/${pools[sym]}/ohlcv/${unit}?aggregate=${agg}&limit=${limit}&currency=usd&token=${MINTS[sym]}`);
        const list = (j && j.data && j.data.attributes && j.data.attributes.ohlcv_list) || [];
        series[sym] = list.map((x) => [x[0], Number(Number(x[4]).toPrecision(8))]).filter((x) => x[1] > 0).reverse();
      } catch (e) {}
      await sleep(350);
    }
    const complete = Object.keys(series).length === Object.keys(MINTS).length;
    res.setHeader('Cache-Control', complete ? `public, s-maxage=${ttl}, stale-while-revalidate=86400` : 'public, s-maxage=60, stale-while-revalidate=600');
    res.status(200).json({ tf, at: Math.floor(Date.now() / 1000), source: 'GeckoTerminal', pools, series });
  } catch (e) {
    res.setHeader('Cache-Control', 'public, s-maxage=30');
    res.status(502).json({ tf, error: e.message });
  }
};
