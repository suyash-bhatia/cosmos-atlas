import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  Compass,
  Crosshair,
  ExternalLink,
  Flame,
  Loader2,
  MapPin,
  Navigation,
  PanelLeftOpen,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { CATALOG_MAP, CATEGORY_META, COSMOS_CATALOG } from '../data/cosmosCatalog';
import { OFFLINE_CITIES } from '../data/cities';
import { fetchSpaceNews } from '../services/spaceIntelApi';
import type { CelestialCategory, NewsArticle, ObserverLocation } from '../types/cosmos';
import { computeLocalSkyReport, dateToJD, type LocalSkyReport } from '../utils/astronomy';

interface LeftExplorerPanelProps {
  selectedId: string;
  onLocateObject: (id: string) => void;
  observerLocation: ObserverLocation | null;
  onSetObserverLocation: (loc: ObserverLocation | null) => void;
  skyViewActive: boolean;
  onToggleSkyView: () => void;
  onLocateInMySky: (id: string) => void;
  skyPreviewOffsetHours: number;
  onChangeSkyPreviewOffset: (hrs: number) => void;
}

const FILTER_GROUPS: Array<{ id: string; label: string; cats: CelestialCategory[] | null }> = [
  { id: 'all', label: 'Highlights', cats: null },
  { id: 'mysky', label: 'My Sky', cats: ['constellation'] },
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

function findNearestOfflineCity(latDeg: number, lonDeg: number): string | null {
  const toRad = Math.PI / 180;
  let bestName: string | null = null;
  let bestKm = 120;
  for (const c of OFFLINE_CITIES) {
    const dLat = (c.latDeg - latDeg) * toRad;
    const dLon = (c.lonDeg - lonDeg) * toRad;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(latDeg * toRad) * Math.cos(c.latDeg * toRad) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const km = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    if (km < bestKm) {
      bestKm = km;
      bestName = `${c.name}, ${c.country}`;
    }
  }
  return bestName;
}

function formatShortCoords(latDeg: number, lonDeg: number): string {
  const ns = latDeg >= 0 ? 'N' : 'S';
  const ew = lonDeg >= 0 ? 'E' : 'W';
  return `${Math.abs(latDeg).toFixed(2)}°${ns}, ${Math.abs(lonDeg).toFixed(2)}°${ew}`;
}

export const LeftExplorerPanel: React.FC<LeftExplorerPanelProps> = React.memo(({
  selectedId,
  onLocateObject,
  observerLocation,
  onSetObserverLocation,
  skyViewActive,
  onToggleSkyView,
  onLocateInMySky,
  skyPreviewOffsetHours,
  onChangeSkyPreviewOffset,
}) => {
  const [query, setQuery] = useState('');
  const [activeGroup, setActiveGroup] = useState('all');
  const [collapsed, setCollapsed] = useState(false);
  const [liveHighlights, setLiveHighlights] = useState<NewsArticle[]>([]);
  const [loadingHighlights, setLoadingHighlights] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'locating' | 'error'>('idle');
  const [gpsErrorMsg, setGpsErrorMsg] = useState('');
  const [showCustomCoords, setShowCustomCoords] = useState(false);
  const [customLat, setCustomLat] = useState('');
  const [customLon, setCustomLon] = useState('');
  const [minuteTick, setMinuteTick] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Refresh local sky angles smoothly every 30s while My Sky is open
  useEffect(() => {
    if (activeGroup !== 'mysky') return;
    const id = window.setInterval(() => setMinuteTick((n) => n + 1), 30_000);
    return () => window.clearInterval(id);
  }, [activeGroup]);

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

  const isMySkyTab = activeGroup === 'mysky' && query.trim().length === 0;
  const isSearchingOrFiltering = (query.trim().length > 0 || activeGroup !== 'all') && !isMySkyTab;

  const handleUseMyLocation = () => {
    if (!('geolocation' in navigator)) {
      setGpsStatus('error');
      setGpsErrorMsg('Geolocation is not supported in this browser. Pick a city below.');
      return;
    }
    setGpsStatus('locating');
    setGpsErrorMsg('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        const nearest = findNearestOfflineCity(lat, lon);
        onSetObserverLocation({
          label: nearest ? `Near ${nearest}` : formatShortCoords(lat, lon),
          latDeg: lat,
          lonDeg: lon,
          source: 'gps',
        });
        setGpsStatus('idle');
      },
      (err) => {
        setGpsStatus('error');
        setGpsErrorMsg(
          err.code === 1
            ? 'Location permission denied. Choose any city or enter coordinates below.'
            : 'Unable to detect GPS location right now. Choose a city below.'
        );
      },
      { enableHighAccuracy: false, timeout: 9000, maximumAge: 180_000 }
    );
  };

  const mySkyEntries = useMemo(() => {
    if (!observerLocation) return [];
    const targetDate = new Date(Date.now() + skyPreviewOffsetHours * 3_600_000);
    const jd = dateToJD(targetDate);

    const priority: Record<LocalSkyReport['status'], number> = {
      visible_now: 0,
      twilight_visible: 1,
      daytime_overhead: 2,
      rises_tonight: 3,
      below_horizon: 4,
    };

    const list = COSMOS_CATALOG.filter((o) => o.category === 'constellation' && o.skyCoords).map((obj) => {
      const report = computeLocalSkyReport(
        obj.skyCoords!.raDeg,
        obj.skyCoords!.decDeg,
        observerLocation.latDeg,
        observerLocation.lonDeg,
        jd
      );
      return { obj, report };
    });

    list.sort((a, b) => {
      const pDiff = priority[a.report.status] - priority[b.report.status];
      if (pDiff !== 0) return pDiff;
      return b.report.altitudeDeg - a.report.altitudeDeg;
    });
    return list;
  }, [observerLocation, skyPreviewOffsetHours, minuteTick]);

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

      {/* Body: My Sky, Search Results, OR Recent Highlights */}
      <div className="left-scroll-body">
        {isMySkyTab ? (
          <div className="left-mysky-stack">
            <div className="mysky-card">
              <div className="highlights-heading">
                <MapPin size={14} />
                <span>Your Observing Location</span>
              </div>

              <div className="mysky-actions-row">
                <button
                  type="button"
                  onClick={handleUseMyLocation}
                  disabled={gpsStatus === 'locating'}
                  className="mysky-gps-btn"
                >
                  {gpsStatus === 'locating' ? (
                    <Loader2 size={13} className="spin" />
                  ) : (
                    <Navigation size={13} />
                  )}
                  <span>{gpsStatus === 'locating' ? 'Locating…' : 'Use My Location'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowCustomCoords((v) => !v)}
                  className="mysky-coord-toggle"
                >
                  {showCustomCoords ? 'Hide Coords' : 'Lat / Lon'}
                </button>
              </div>

              <select
                className="mysky-city-select"
                aria-label="Select offline city fallback"
                value={
                  observerLocation?.source === 'city' ? observerLocation.label : ''
                }
                onChange={(e) => {
                  const found = OFFLINE_CITIES.find(
                    (c) => `${c.name}, ${c.country}` === e.target.value
                  );
                  if (found) {
                    setGpsErrorMsg('');
                    onSetObserverLocation({
                      label: `${found.name}, ${found.country}`,
                      latDeg: found.latDeg,
                      lonDeg: found.lonDeg,
                      source: 'city',
                    });
                  }
                }}
              >
                <option value="" disabled>
                  Or pick a city (works 100% offline)…
                </option>
                {OFFLINE_CITIES.map((c) => {
                  const label = `${c.name}, ${c.country}`;
                  return (
                    <option key={label} value={label}>
                      {label}
                    </option>
                  );
                })}
              </select>

              {showCustomCoords && (
                <form
                  className="mysky-custom-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const lat = parseFloat(customLat);
                    const lon = parseFloat(customLon);
                    if (
                      Number.isFinite(lat) &&
                      Number.isFinite(lon) &&
                      lat >= -90 &&
                      lat <= 90 &&
                      lon >= -180 &&
                      lon <= 180
                    ) {
                      setGpsErrorMsg('');
                      onSetObserverLocation({
                        label: formatShortCoords(lat, lon),
                        latDeg: lat,
                        lonDeg: lon,
                        source: 'custom',
                      });
                    }
                  }}
                >
                  <input
                    type="number"
                    step="0.01"
                    min="-90"
                    max="90"
                    placeholder="Lat (-90..90)"
                    value={customLat}
                    onChange={(e) => setCustomLat(e.target.value)}
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="-180"
                    max="180"
                    placeholder="Lon (-180..180)"
                    value={customLon}
                    onChange={(e) => setCustomLon(e.target.value)}
                  />
                  <button type="submit">Set</button>
                </form>
              )}

              {gpsErrorMsg && <p className="mysky-error-note">{gpsErrorMsg}</p>}

              {observerLocation && (
                <div className="mysky-active-banner">
                  <div className="mysky-active-top">
                    <div>
                      <strong>{observerLocation.label}</strong>
                      <div className="mysky-coords-sub">
                        {formatShortCoords(observerLocation.latDeg, observerLocation.lonDeg)}
                        {mySkyEntries[0] && (
                          <>
                            {' • '}
                            {mySkyEntries[0].report.skyPhase === 'night'
                              ? 'Night Sky (Dark)'
                              : mySkyEntries[0].report.skyPhase === 'twilight'
                                ? 'Twilight'
                                : 'Daytime Sky'}
                          </>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={onToggleSkyView}
                      className={`mysky-3d-btn ${skyViewActive ? 'is-active' : ''}`}
                      title="Look outward from your real Earth horizon"
                    >
                      <Compass size={12} />
                      <span>{skyViewActive ? 'Exit Sky' : '3D Sky'}</span>
                    </button>
                  </div>

                  <div className="mysky-time-row">
                    {[
                      [0, 'Right Now'],
                      [3, '+3 hrs'],
                      [6, '+6 hrs'],
                      [9, '+9 hrs'],
                    ].map(([hrs, lbl]) => (
                      <button
                        key={hrs}
                        type="button"
                        onClick={() => onChangeSkyPreviewOffset(hrs as number)}
                        className={`sky-time-pill ${skyPreviewOffsetHours === hrs ? 'is-active' : ''}`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>

                  {(() => {
                    const activeTarget =
                      mySkyEntries.find((e) => e.obj.id === selectedId) ?? mySkyEntries[0];
                    if (!activeTarget) return null;
                    const az = activeTarget.report.azimuthDeg;
                    const alt = activeTarget.report.altitudeDeg;
                    const shortTitle = activeTarget.obj.name.replace(/\s*\(.*?\)/, '');
                    return (
                      <div className="mysky-mini-compass-row">
                        <svg className="mysky-mini-rose" viewBox="0 0 64 64" aria-hidden="true">
                          <circle cx="32" cy="32" r="28" className="mini-rose-ring" />
                          <text x="32" y="13" textAnchor="middle" className="mini-rose-n">N</text>
                          <text x="53" y="35" textAnchor="middle" className="mini-rose-card">E</text>
                          <text x="32" y="57" textAnchor="middle" className="mini-rose-card">S</text>
                          <text x="11" y="35" textAnchor="middle" className="mini-rose-card">W</text>
                          <g transform={`rotate(${az} 32 32)`}>
                            <line x1="32" y1="32" x2="32" y2="10" className="mini-rose-needle" />
                            <circle cx="32" cy="10" r="3" className="mini-rose-tip" />
                          </g>
                          <circle cx="32" cy="32" r="2.2" className="mini-rose-hub" />
                        </svg>
                        <div className="mysky-mini-compass-text">
                          <span className="mini-label">Compass Guide • {shortTitle}</span>
                          <strong>
                            {activeTarget.report.compass} ({Math.round(az)}°) •{' '}
                            {alt >= 0 ? `${Math.round(alt)}° up` : `${Math.round(Math.abs(alt))}° below`}
                          </strong>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>

            {!observerLocation ? (
              <div className="omnibar-empty">
                <Compass size={16} />
                <span>
                  Tap <strong>Use My Location</strong> or select any city above to calculate live
                  compass directions and heights for 16 constellations above your horizon.
                </span>
              </div>
            ) : (
              mySkyEntries.map(({ obj, report }) => {
                const isSelected = obj.id === selectedId;
                const badgeText =
                  report.status === 'visible_now'
                    ? 'VISIBLE NOW'
                    : report.status === 'twilight_visible'
                      ? 'TWILIGHT'
                      : report.status === 'daytime_overhead'
                        ? 'DAYTIME SKY'
                        : report.status === 'rises_tonight'
                          ? 'RISES TONIGHT'
                          : 'BELOW HORIZON';

                const aimText =
                  report.altitudeDeg >= 5
                    ? `Look ${report.compass} (${Math.round(report.azimuthDeg)}°) • ${Math.round(report.altitudeDeg)}° up`
                    : report.nextGoodWindowMs
                      ? `Look ${report.nextGoodCompass} after ${new Date(report.nextGoodWindowMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                      : `Below horizon (Max peak ${Math.round(report.peakAltitudeDeg)}°)`;

                return (
                  <button
                    key={obj.id}
                    type="button"
                    onClick={() => onLocateInMySky(obj.id)}
                    className={`left-object-card mysky-result-card ${isSelected ? 'is-selected' : ''}`}
                  >
                    <span
                      className="sky-compass-arrow"
                      style={{ transform: `rotate(${Math.round(report.azimuthDeg)}deg)` }}
                      title={`${Math.round(report.azimuthDeg)}° azimuth`}
                    >
                      ↑
                    </span>
                    <div className="result-main">
                      <div className="result-title-line">
                        <span className="result-name">{obj.name}</span>
                        <span className={`sky-status-pill status-${report.status}`}>{badgeText}</span>
                      </div>
                      <div className="result-sub-meta">
                        <span>{aimText}</span>
                      </div>
                    </div>
                    <span className="locate-cta">
                      <Crosshair size={13} />
                      Point
                    </span>
                  </button>
                );
              })
            )}
          </div>
        ) : isSearchingOrFiltering ? (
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
