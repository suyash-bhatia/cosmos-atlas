export default async function handler(req, res) {
  try {
    const queryIdx = req.url.indexOf('?');
    const qs = queryIdx >= 0 ? req.url.slice(queryIdx) : '';
    const targetUrl = `https://export.arxiv.org/api/query${qs}`;
    const upstream = await fetch(targetUrl, {
      headers: { 'User-Agent': 'CosmosAtlas/1.0' },
    });
    const xml = await upstream.text();
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 's-maxage=900, stale-while-revalidate=1800');
    res.status(upstream.status).send(xml);
  } catch (err) {
    res.status(502).json({ error: 'Failed to reach arXiv API' });
  }
}
