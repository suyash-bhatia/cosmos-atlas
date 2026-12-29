import type { CelestialObject, NasaMediaItem, NewsArticle, ResearchPaper } from '../types/cosmos';

function reconstructAbstract(inverted?: Record<string, number[]>): string {
  if (!inverted) return '';
  const words: Array<[number, string]> = [];
  for (const [word, positions] of Object.entries(inverted)) {
    for (const pos of positions) {
      words.push([pos, word]);
    }
  }
  words.sort((a, b) => a[0] - b[0]);
  return words.map((w) => w[1]).join(' ');
}

export async function fetchSpaceNews(query: string): Promise<NewsArticle[]> {
  try {
    const encoded = encodeURIComponent(query);
    const res = await fetch(
      `https://api.spaceflightnewsapi.net/v4/articles/?search=${encoded}&limit=8`
    );
    if (!res.ok) return [];
    const data = await res.json();
    const results: NewsArticle[] = Array.isArray(data?.results) ? data.results : [];
    if (results.length > 0) return results;

    // Fallback to first keyword if combined query returned zero hits
    const firstTerm = query.split(/\s+/)[0];
    if (firstTerm && firstTerm !== query) {
      const retry = await fetch(
        `https://api.spaceflightnewsapi.net/v4/articles/?search=${encodeURIComponent(firstTerm)}&limit=6`
      );
      if (retry.ok) {
        const retryJson = await retry.json();
        return Array.isArray(retryJson?.results) ? retryJson.results : [];
      }
    }
    return [];
  } catch {
    return [];
  }
}

const ASTRO_ARXIV_CATS =
  '(cat:astro-ph.EP+OR+cat:astro-ph.SR+OR+cat:astro-ph.GA+OR+cat:astro-ph.HE+OR+cat:astro-ph.CO+OR+cat:astro-ph.IM+OR+cat:physics.space-ph)';

function extractSubjectTokens(obj: CelestialObject): string[] {
  let cleanedName = obj.name.replace(/\s*\([^)]*\)/g, '').replace(/[*ʻ']/g, '').trim();
  if (obj.category === 'asteroid' || obj.category === 'comet' || obj.category === 'dwarf_planet') {
    cleanedName = cleanedName.replace(/^(?:\d+[A-Z]?\/|\d+\s+)/i, '');
  }
  cleanedName = cleanedName
    .replace(/^The\s+/i, '')
    .replace(
      /\s+(?:Constellation|Galaxy|Spacecraft|Rover|Probe|Space Station|Navigation Network)$/i,
      ''
    )
    .trim();

  if (obj.id === 'sun') return ['solar', 'corona'];
  if (obj.id === 'moon') return ['lunar'];
  if (obj.id === 'sagittarius-a-star') return ['Sagittarius', 'A*'];
  if (obj.id === 'iss') return ['International', 'Space', 'Station'];
  if (obj.id === 'tiangong') return ['Tiangong'];

  const tokens = cleanedName.split(/\s+/).filter((t) => t.length >= 2);
  return tokens.length > 0 ? tokens.slice(0, 2) : obj.searchQueries.researchQuery.split(/\s+/).slice(0, 2);
}

function matchesSubject(paper: ResearchPaper, tokens: string[]): boolean {
  const haystack = `${paper.title} ${paper.abstract}`.toLowerCase();
  const cleanTokens = tokens.map((t) => t.replace(/\*/g, '').toLowerCase()).filter((t) => t.length >= 2);
  return cleanTokens.every((t) => haystack.includes(t));
}

export async function fetchOpenAlexPapers(query: string): Promise<ResearchPaper[]> {
  const runSearch = async (extraFilter: string) => {
    const url = `https://api.openalex.org/works?search=${encodeURIComponent(
      query
    )}&sort=relevance_score:desc&per-page=8&filter=has_abstract:true,topics.subfield.id:subfields/3103${extraFilter}`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.results) ? data.results : [];
  };

  try {
    let items = await runSearch(',from_publication_date:2020-01-01');
    if (items.length < 2) {
      items = await runSearch('');
    }

    return items.map((item: any): ResearchPaper => {
      const authors = Array.isArray(item.authorships)
        ? item.authorships
            .slice(0, 4)
            .map((a: any) => a?.author?.display_name)
            .filter(Boolean)
        : [];
      const abstract = reconstructAbstract(item.abstract_inverted_index);
      const source =
        item?.primary_location?.source?.display_name ||
        item?.host_venue?.display_name ||
        'Peer-Reviewed / Preprint';
      const link =
        item?.doi ||
        item?.primary_location?.landing_page_url ||
        item?.id ||
        'https://openalex.org';
      return {
        id: String(item.id || item.title),
        title: item.title || 'Untitled Research Paper',
        authors: authors.length > 0 ? authors : ['Astronomy Collaboration'],
        publishedDate: item.publication_date || String(item.publication_year || ''),
        source,
        abstract: abstract.slice(0, 420) + (abstract.length > 420 ? '…' : ''),
        url: link,
        citations: typeof item.cited_by_count === 'number' ? item.cited_by_count : undefined,
        provider: 'OpenAlex',
      };
    });
  } catch {
    return [];
  }
}

export async function fetchArxivPapers(subjectTokens: string[]): Promise<ResearchPaper[]> {
  try {
    const clean = subjectTokens.map((t) => t.replace(/[^a-zA-Z0-9-]/g, '')).filter(Boolean);
    const tiClause = clean.map((t) => `ti:${encodeURIComponent(t)}`).join('+AND+');
    const absClause = clean.map((t) => `abs:${encodeURIComponent(t)}`).join('+AND+');
    const subjectClause = `((${tiClause})+OR+(${absClause}))`;
    const res = await fetch(
      `/api/arxiv/api/query?search_query=${subjectClause}+AND+${ASTRO_ARXIV_CATS}&start=0&max_results=8&sortBy=relevance&sortOrder=descending`
    );
    if (!res.ok) return [];
    const xmlText = await res.text();
    const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
    const entries = Array.from(doc.querySelectorAll('entry'));

    return entries.map((entry): ResearchPaper => {
      const title = (entry.querySelector('title')?.textContent || '').replace(/\s+/g, ' ').trim();
      const summary = (entry.querySelector('summary')?.textContent || '').replace(/\s+/g, ' ').trim();
      const published = (entry.querySelector('published')?.textContent || '').slice(0, 10);
      const idUrl = (entry.querySelector('id')?.textContent || '').trim();
      const authors = Array.from(entry.querySelectorAll('author > name'))
        .slice(0, 4)
        .map((n) => n.textContent || '')
        .filter(Boolean);

      return {
        id: idUrl || title,
        title,
        authors: authors.length > 0 ? authors : ['arXiv Astrophysics'],
        publishedDate: published,
        source: 'arXiv (astro-ph)',
        abstract: summary.slice(0, 420) + (summary.length > 420 ? '…' : ''),
        url: idUrl || 'https://arxiv.org/archive/astro-ph',
        provider: 'arXiv',
      };
    });
  } catch {
    return [];
  }
}

export async function fetchAllResearch(obj: CelestialObject): Promise<ResearchPaper[]> {
  const subjectTokens = extractSubjectTokens(obj);
  const subjectQuery = subjectTokens.join(' ');
  const [openAlexRaw, arxivRaw] = await Promise.all([
    fetchOpenAlexPapers(subjectQuery),
    fetchArxivPapers(subjectTokens),
  ]);

  const arxiv = arxivRaw
    .filter((p) => matchesSubject(p, subjectTokens))
    .sort((a, b) => (b.publishedDate || '').localeCompare(a.publishedDate || ''))
    .slice(0, 5);

  const openAlex = openAlexRaw
    .filter((p) => matchesSubject(p, subjectTokens))
    .sort((a, b) => (b.publishedDate || '').localeCompare(a.publishedDate || ''))
    .slice(0, 6);

  const curated: ResearchPaper[] = obj.curatedPapers.map((p, idx) => ({
    id: `curated-${obj.id}-${idx}`,
    title: p.title,
    authors: [p.authors],
    publishedDate: String(p.year),
    source: p.journal,
    abstract: p.summary,
    url: p.url,
    provider: 'Curated Archive',
  }));

  // Deduplicate by lowercase title prefix
  const seen = new Set<string>();
  const combined: ResearchPaper[] = [];
  for (const paper of [...arxiv, ...openAlex, ...curated]) {
    const key = paper.title.toLowerCase().slice(0, 48);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    combined.push(paper);
  }
  return combined;
}

export async function fetchNasaImages(query: string): Promise<NasaMediaItem[]> {
  try {
    const runQuery = async (q: string) => {
      const res = await fetch(
        `https://images-api.nasa.gov/search?q=${encodeURIComponent(q)}&media_type=image&page_size=6`
      );
      if (!res.ok) return [];
      const json = await res.json();
      return Array.isArray(json?.collection?.items) ? json.collection.items : [];
    };

    let items = await runQuery(query);
    if (items.length === 0) {
      const shorter = query.trim().split(/\s+/).slice(0, 2).join(' ');
      if (shorter && shorter !== query.trim()) {
        items = await runQuery(shorter);
      }
    }
    return items
      .slice(0, 6)
      .map((item: any): NasaMediaItem | null => {
        const meta = item?.data?.[0];
        const link = item?.links?.find((l: any) => l?.render === 'image') || item?.links?.[0];
        if (!meta || !link?.href) return null;
        return {
          nasaId: meta.nasa_id || meta.title,
          title: meta.title || 'NASA Image',
          description: (meta.description || '').slice(0, 180),
          dateCreated: (meta.date_created || '').slice(0, 10),
          thumbUrl: link.href,
        };
      })
      .filter((x: NasaMediaItem | null): x is NasaMediaItem => x !== null);
  } catch {
    return [];
  }
}

export async function fetchWikipediaSummary(
  wikiTitle: string
): Promise<{ extract: string; thumbnail?: string; url?: string } | null> {
  try {
    const res = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(wikiTitle)}`
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.extract) return null;
    return {
      extract: data.extract,
      thumbnail: data?.thumbnail?.source,
      url: data?.content_urls?.desktop?.page,
    };
  } catch {
    return null;
  }
}
