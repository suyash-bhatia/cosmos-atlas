import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  Compass,
  Crosshair,
  ExternalLink,
  Flame,
  Loader2,
  PanelLeftOpen,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { CATALOG_MAP, CATEGORY_META, COSMOS_CATALOG } from '../data/cosmosCatalog';
import { fetchSpaceNews } from '../services/spaceIntelApi';
import type { CelestialCategory, NewsArticle } from '../types/cosmos';

interface LeftExplorerPanelProps {
  selectedId: string;
  onLocateObject: (id: string) => void;
}

const FILTER_GROUPS: Array<{ id: string; label: string; cats: CelestialCategory[] | null }> = [
  { id: 'all', label: 'Highlights', cats: null },
  { id: 'planets', label: 'Planets', cats: ['planet', 'dwarf_planet'] },
  { id: 'moons', label: 'Moons', cats: ['moon'] },
  { id: 'stars', label: 'Stars', cats: ['star'] },
  { id: 'constellations', label: 'Constellations', cats: ['constellation'] },
  { id: 'asteroids', label: 'Asteroids & Comets', cats: ['asteroid', 'comet'] },
  { id: 'satellites', label: 'Satellites & Craft', cats: ['satellite', 'spacecraft'] },
  { id: 'exoplanets', label: 'Exoplanets', cats: ['exoplanet'] },
  { id: 'deepsky', label: 'Deep Sky', cats: ['deep_sky'] },
];

const CURATED_HIGHLIGHTS: Array<{
  objectId: string;
  tag: string;
  headline: string;
  blurb: string;
}> = [
  {
    objectId: 'earth',
    tag: 'Homeworld',
    headline: 'Earth & Low-Earth Orbit Network',
    blurb: '2K Blue Marble terrain, Black Marble city lights, atmosphere scattering, ISS, Hubble & Moon.',
  },
  {
    objectId: 'saturn',
    tag: 'Outer Planets',
    headline: 'Saturn & Cassini Ring Shadowing',
    blurb: 'Real-time Cassini optical ring profile with dynamic planetary shadow cast across the ice rings.',
  },
  {
    objectId: 'jwst',
    tag: 'Space Observatory',
    headline: 'James Webb Space Telescope (L2)',
    blurb: 'Probing cosmic dawn galaxies >300M years post-Big Bang and exoplanet atmospheres from Sun–Earth L2.',
  },
  {
    objectId: 'bennu',
    tag: 'Asteroid Sample',
    headline: '101955 Bennu & OSIRIS-REx',
    blurb: 'Returned regolith revealed magnesium-sodium phosphates and prebiotic building blocks.',
  },
  {
    objectId: 'constellation-orion',
    tag: '3D Constellation',
    headline: 'Orion in True 3D Depth',
    blurb: 'See Betelgeuse (548 ly), Bellatrix (250 ly), and Alnilam (2,000 ly) in real 3D space.',
  },
  {
    objectId: 'voyager-1',
    tag: 'Interstellar',
    headline: 'Voyager 1 Beyond the Heliopause',
    blurb: 'Farthest human-made probe at ~171 AU transmitting live plasma data from interstellar space.',
  },
  {
    objectId: 'sagittarius-a-star',
    tag: 'Galactic Core',
    headline: 'Sagittarius A* Supermassive Black Hole',
    blurb: '4.3-million-solar-mass black hole at the Milky Way center imaged by Event Horizon Telescope.',
  },
];

/** Match a live news article headline/summary to the most relevant object in our 3D simulation */
function matchArticleToCatalogId(article: NewsArticle): string | null {
  const text = `${article.title} ${article.summary}`.toLowerCase();
  const rules: Array<[RegExp, string]> = [
    [/\bwebb\b|\bjwst\b/, 'jwst'],
    [/\biss\b|space station/, 'iss'],
    [/\btiangong\b|shenzhou/, 'tiangong'],
    [/\bhubble\b/, 'hubble'],
    [/\bperseverance\b|jezero/, 'perseverance'],
    [/\bmars\b|martian/, 'mars'],
    [/\beuropa clipper\b/, 'europa-clipper'],
    [/\beuropa\b/, 'europa'],
    [/\bmoon\b|lunar|artemis|chang'e/, 'moon'],
    [/\bparker solar\b|solar flare|sun|corona/, 'sun'],
    [/\bvoyager 1\b/, 'voyager-1'],
    [/\bvoyager 2\b/, 'voyager-2'],
    [/\bvoyager\b/, 'voyager-1'],
    [/\bjuno\b|\bjupiter\b/, 'jupiter'],
    [/\bsaturn\b|titan|enceladus/, 'saturn'],
    [/\bbennu\b|osiris/, 'bennu'],
    [/\bapophis\b/, 'apophis'],
    [/\bpsyche\b/, 'psyche'],
    [/\bvenus\b/, 'venus'],
    [/\bmercury\b|bepicolombo/, 'mercury'],
    [/\bblack hole\b|sagittarius/, 'sagittarius-a-star'],
    [/\bandromeda\b/, 'andromeda'],
    [/\bexoplanet\b|trappist/, 'trappist-1e'],
  ];
  for (const [re, id] of rules) {
    if (re.test(text)) return id;
  }
  return null;
}

export const LeftExplorerPanel: React.FC<LeftExplorerPanelProps> = React.memo(({
  selectedId,
  onLocateObject,
}) => {
  const [query, setQuery] = useState('');
  const [activeGroup, setActiveGroup] = useState('all');
  const [collapsed, setCollapsed] = useState(false);
  const [liveHighlights, setLiveHighlights] = useState<NewsArticle[]>([]);
  const [loadingHighlights, setLoadingHighlights] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Cmd/Ctrl + K or "/" focuses search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCollapsed(false);
        setTimeout(() => inputRef.current?.focus(), 40);
      } else if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        setCollapsed(false);
        setTimeout(() => inputRef.current?.focus(), 40);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Load Recent Highlights feed once on mount
  useEffect(() => {
    let cancelled = false;
    setLoadingHighlights(true);
    fetchSpaceNews('NASA')
      .then((articles) => {
        if (!cancelled) setLiveHighlights(articles.slice(0, 5));
      })
      .finally(() => {
        if (!cancelled) setLoadingHighlights(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const isSearchingOrFiltering = query.trim().length > 0 || activeGroup !== 'all';

  const filteredObjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    const group = FILTER_GROUPS.find((g) => g.id === activeGroup);
    return COSMOS_CATALOG.filter((obj) => {
      if (group?.cats && !group.cats.includes(obj.category)) return false;
      if (!q) return true;
      const haystack = [
        obj.name,
        obj.subtitle,
        CATEGORY_META[obj.category].label,
        ...(obj.aliases ?? []),
        obj.encyclopedia.summary,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [query, activeGroup]);

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={() => setCollapsed(false)}
        className="left-reopen-btn"
        title="Open Search & Recent Highlights"
      >
        <PanelLeftOpen size={16} />
        <span>Explore Cosmos</span>
      </button>
    );
  }

  return (
    <aside className="left-sidebar">
      {/* Brand Header */}
      <div className="left-header">
        <div className="left-brand">
          <div className="brand-badge">
            <Compass size={17} />
          </div>
          <div>
            <h1 className="brand-title">COSMOS ATLAS</h1>
            <p className="brand-subtitle">Explored Universe 3D Simulation</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          className="collapse-left-btn"
          title="Collapse sidebar for full-screen space"
        >
          <ChevronLeft size={16} />
        </button>
      </div>

      {/* Search Bar */}
      <div className="left-search-section">
        <div className="left-search-box">
          <Search size={15} className="search-icon" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search"
            aria-label="Search explored space"
          />
          {query ? (
            <button
              type="button"
              className="clear-btn"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
            >
              <X size={13} />
            </button>
          ) : (
            <kbd className="kbd-hint">⌘K</kbd>
          )}
        </div>

        {/* Category Pills */}
        <div className="left-filter-strip">
          {FILTER_GROUPS.map((grp) => (
            <button
              key={grp.id}
              type="button"
              onClick={() => setActiveGroup(grp.id)}
              className={`filter-pill ${activeGroup === grp.id ? 'is-active' : ''}`}
            >
              {grp.label}
            </button>
          ))}
        </div>
      </div>

      {/* Body: Search Results OR Recent Highlights */}
      <div className="left-scroll-body">
        {isSearchingOrFiltering ? (
          <div className="left-results-stack">
            <div className="section-caption">
              <span>
                {filteredObjects.length} {filteredObjects.length === 1 ? 'object' : 'objects'} found
              </span>
              {(query || activeGroup !== 'all') && (
                <button
                  type="button"
                  className="reset-filter-link"
                  onClick={() => {
                    setQuery('');
                    setActiveGroup('all');
                  }}
                >
                  Back to Highlights
                </button>
              )}
            </div>

            {filteredObjects.length === 0 ? (
              <div className="omnibar-empty">
                <Sparkles size={16} />
                <span>No objects matched “{query}”. Try Mars, Orion, Bennu, JWST, or Sirius.</span>
              </div>
            ) : (
              filteredObjects.map((obj) => {
                const meta = CATEGORY_META[obj.category];
                const isSelected = obj.id === selectedId;
                return (
                  <button
                    key={obj.id}
                    type="button"
                    onClick={() => onLocateObject(obj.id)}
                    className={`left-object-card ${isSelected ? 'is-selected' : ''}`}
                  >
                    <span
                      className="result-dot"
                      style={{ backgroundColor: obj.visual.color }}
                    />
                    <div className="result-main">
                      <div className="result-title-line">
                        <span className="result-name">{obj.name}</span>
                      </div>
                      <div className="result-sub-meta">
                        <span style={{ color: meta.badgeColor }}>{meta.label}</span>
                        <span>•</span>
                        <span>{obj.physical.distanceLabel}</span>
                      </div>
                    </div>
                    <span className="locate-cta">
                      <Crosshair size={13} />
                      Locate
                    </span>
                  </button>
                );
              })
            )}
          </div>
        ) : (
          <div className="left-highlights-stack">
            {/* Recent Live Space Highlights */}
            <div className="highlights-block">
              <div className="highlights-heading">
                <Flame size={14} />
                <span>Recent Space Highlights</span>
                {loadingHighlights && <Loader2 size={13} className="spin" style={{ marginLeft: 'auto' }} />}
              </div>

              {liveHighlights.map((article) => {
                const matchedId = matchArticleToCatalogId(article);
                const matchedObj = matchedId ? CATALOG_MAP.get(matchedId) : undefined;
                return (
                  <div key={article.id} className="highlight-news-item">
                    <div className="highlight-news-top">
                      <span className="news-site">{article.news_site}</span>
                      <span className="highlight-date">
                        {new Date(article.published_at).toLocaleDateString()}
                      </span>
                    </div>
                    <a
                      href={article.url}
                      target="_blank"
                      rel="noreferrer"
                      className="highlight-news-title"
                    >
                      {article.title}
                      <ExternalLink size={11} className="inline ml-1 opacity-60" />
                    </a>
                    {matchedObj && (
                      <button
                        type="button"
                        onClick={() => onLocateObject(matchedObj.id)}
                        className="highlight-locate-btn"
                      >
                        <Crosshair size={12} />
                        <span>Locate {matchedObj.name.replace(/\s*\(.*?\)/, '')} in Space</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Curated Explored Cosmos Highlights */}
            <div className="highlights-block">
              <div className="highlights-heading">
                <Sparkles size={14} />
                <span>Explored Cosmos Tours</span>
              </div>

              {CURATED_HIGHLIGHTS.map((item) => {
                const obj = CATALOG_MAP.get(item.objectId);
                if (!obj) return null;
                const isSelected = obj.id === selectedId;
                return (
                  <button
                    key={item.objectId}
                    type="button"
                    onClick={() => onLocateObject(obj.id)}
                    className={`featured-highlight-card ${isSelected ? 'is-selected' : ''}`}
                  >
                    <div className="featured-card-top">
                      <span className="featured-tag">{item.tag}</span>
                      <span className="locate-cta">
                        <Crosshair size={12} />
                        Locate
                      </span>
                    </div>
                    <h5>{item.headline}</h5>
                    <p>{item.blurb}</p>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
});
