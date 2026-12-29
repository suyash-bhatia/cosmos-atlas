import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BookOpen,
  ChevronRight,
  Crosshair,
  ExternalLink,
  FlaskConical,
  Globe2,
  Image as ImageIcon,
  Loader2,
  Newspaper,
  Orbit,
  PanelRightClose,
  PanelRightOpen,
  Sparkles,
} from 'lucide-react';
import { CATALOG_MAP, CATEGORY_META, COSMOS_CATALOG } from '../data/cosmosCatalog';
import {
  fetchAllResearch,
  fetchNasaImages,
  fetchSpaceNews,
  fetchWikipediaSummary,
} from '../services/spaceIntelApi';
import type {
  CelestialObject,
  NasaMediaItem,
  NewsArticle,
  ObserverLocation,
  ResearchPaper,
} from '../types/cosmos';
import { computeLocalSkyReport, dateToJD, getLightTimeLabel } from '../utils/astronomy';

interface ObjectDossierProps {
  object: CelestialObject;
  onSelectObject: (id: string) => void;
  onRelocate: () => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  observerLocation: ObserverLocation | null;
  skyPreviewOffsetHours: number;
}

type DossierTab = 'encyclopedia' | 'telemetry' | 'news' | 'research';

export const ObjectDossier: React.FC<ObjectDossierProps> = React.memo(({
  object,
  onSelectObject,
  onRelocate,
  isCollapsed,
  onToggleCollapse,
  observerLocation,
  skyPreviewOffsetHours,
}) => {
  const [activeTab, setActiveTab] = useState<DossierTab>('encyclopedia');

  const localSkyReport = useMemo(() => {
    if (!observerLocation || !object.skyCoords) return null;
    const targetDate = new Date(Date.now() + skyPreviewOffsetHours * 3_600_000);
    return computeLocalSkyReport(
      object.skyCoords.raDeg,
      object.skyCoords.decDeg,
      observerLocation.latDeg,
      observerLocation.lonDeg,
      dateToJD(targetDate)
    );
  }, [observerLocation, object.skyCoords, skyPreviewOffsetHours]);
  const [news, setNews] = useState<NewsArticle[]>([]);
  const [papers, setPapers] = useState<ResearchPaper[]>([]);
  const [nasaImages, setNasaImages] = useState<NasaMediaItem[]>([]);
  const [wiki, setWiki] = useState<{ extract: string; thumbnail?: string; url?: string } | null>(
    null
  );
  const [loadingIntel, setLoadingIntel] = useState(false);

  const meta = CATEGORY_META[object.category];

  // Related bodies: parent + children (moons, satellites, rovers, orbiters)
  const relatedBodies = useMemo(() => {
    const parent = object.parentId ? CATALOG_MAP.get(object.parentId) : undefined;
    const children = COSMOS_CATALOG.filter((o) => o.parentId === object.id);
    return { parent, children };
  }, [object.id, object.parentId]);

  useEffect(() => {
    let cancelled = false;
    setLoadingIntel(true);
    setNews([]);
    setPapers([]);
    setNasaImages([]);
    setWiki(null);

    Promise.all([
      fetchSpaceNews(object.searchQueries.newsQuery),
      fetchAllResearch(object),
      fetchNasaImages(object.searchQueries.nasaQuery),
      fetchWikipediaSummary(object.searchQueries.wikiTitle),
    ])
      .then(([newsRes, papersRes, nasaRes, wikiRes]) => {
        if (cancelled) return;
        setNews(newsRes);
        setPapers(papersRes);
        setNasaImages(nasaRes);
        setWiki(wikiRes);
      })
      .finally(() => {
        if (!cancelled) setLoadingIntel(false);
      });

    return () => {
      cancelled = true;
    };
  }, [object.id]);

  if (isCollapsed) {
    return (
      <button
        type="button"
        onClick={onToggleCollapse}
        className="dossier-reopen-btn"
        title="Open Celestial Dossier"
      >
        <PanelRightOpen size={16} />
        <span>{object.name}</span>
      </button>
    );
  }

  return (
    <aside className="dossier-drawer">
      {/* Header */}
      <div className="dossier-header">
        <div className="dossier-header-top">
          <span
            className="dossier-cat-pill"
            style={{
              color: meta.badgeColor,
              borderColor: `${meta.badgeColor}55`,
              backgroundColor: `${meta.badgeColor}18`,
            }}
          >
            {meta.label}
          </span>
          <div className="dossier-header-actions">
            <button
              type="button"
              onClick={onRelocate}
              className="icon-action-btn"
              title="Re-center camera on this object"
            >
              <Crosshair size={15} />
              <span>Focus</span>
            </button>
            <button
              type="button"
              onClick={onToggleCollapse}
              className="icon-action-btn"
              title="Collapse dossier panel"
            >
              <PanelRightClose size={15} />
            </button>
          </div>
        </div>

        <h2 className="dossier-title">{object.name}</h2>
        <p className="dossier-subtitle">{object.subtitle}</p>

        {/* Parent / Child System Links */}
        {(relatedBodies.parent || relatedBodies.children.length > 0) && (
          <div className="system-links-bar">
            {relatedBodies.parent && (
              <button
                type="button"
                className="system-chip is-parent"
                onClick={() => onSelectObject(relatedBodies.parent!.id)}
              >
                <Orbit size={12} />
                <span>Parent: {relatedBodies.parent.name}</span>
              </button>
            )}
            {relatedBodies.children.slice(0, 6).map((child) => (
              <button
                key={child.id}
                type="button"
                className="system-chip"
                onClick={() => onSelectObject(child.id)}
              >
                <span>{child.name.replace(/\s*\(.*?\)/, '')}</span>
                <ChevronRight size={11} />
              </button>
            ))}
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="dossier-tabs">
          <button
            type="button"
            className={`dossier-tab ${activeTab === 'encyclopedia' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('encyclopedia')}
          >
            <BookOpen size={14} />
            <span>Encyclopedia</span>
          </button>
          <button
            type="button"
            className={`dossier-tab ${activeTab === 'telemetry' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('telemetry')}
          >
            <Activity size={14} />
            <span>Telemetry</span>
          </button>
          <button
            type="button"
            className={`dossier-tab ${activeTab === 'news' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('news')}
          >
            <Newspaper size={14} />
            <span>News</span>
            {news.length > 0 && <span className="tab-count">{news.length}</span>}
          </button>
          <button
            type="button"
            className={`dossier-tab ${activeTab === 'research' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('research')}
          >
            <FlaskConical size={14} />
            <span>Research</span>
            {papers.length > 0 && <span className="tab-count">{papers.length}</span>}
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="dossier-body">
        {activeTab === 'encyclopedia' && (
          <div className="dossier-section-stack">
            <div className="dossier-card highlight-card">
              <p className="summary-lead">{object.encyclopedia.summary}</p>
            </div>

            <div className="dossier-card">
              <h4>Discovery & Origin</h4>
              <p>{object.encyclopedia.discovery}</p>
            </div>

            <div className="dossier-card">
              <h4>Physical Structure & Composition</h4>
              <p>{object.encyclopedia.composition}</p>
            </div>

            <div className="dossier-card">
              <h4>Human Exploration & Missions</h4>
              <p>{object.encyclopedia.exploration}</p>
            </div>

            <div className="dossier-card">
              <h4>Key Scientific Highlights</h4>
              <ul className="facts-list">
                {object.encyclopedia.keyFacts.map((fact, idx) => (
                  <li key={idx}>{fact}</li>
                ))}
              </ul>
            </div>

            <div className="dossier-funfact">
              <Sparkles size={15} className="text-amber-400 shrink-0 mt-0.5" />
              <p>
                <strong>Did you know?</strong> {object.encyclopedia.funFact}
              </p>
            </div>

            {/* Live Wikipedia Archive */}
            {wiki && (
              <div className="dossier-card">
                <div className="card-header-row">
                  <h4>
                    <Globe2 size={14} /> Live Wikipedia Brief
                  </h4>
                  {wiki.url && (
                    <a href={wiki.url} target="_blank" rel="noreferrer" className="ext-link">
                      Read full article <ExternalLink size={12} />
                    </a>
                  )}
                </div>
                <div className="wiki-flex">
                  {wiki.thumbnail && (
                    <img src={wiki.thumbnail} alt={object.name} className="wiki-thumb" />
                  )}
                  <p>{wiki.extract}</p>
                </div>
              </div>
            )}

            {/* Live NASA Image Gallery */}
            <div className="dossier-card">
              <div className="card-header-row">
                <h4>
                  <ImageIcon size={14} /> NASA Image Archive
                </h4>
                {loadingIntel && nasaImages.length === 0 && (
                  <Loader2 size={14} className="spin text-cyan-400" />
                )}
              </div>
              {nasaImages.length > 0 ? (
                <div className="nasa-gallery-grid">
                  {nasaImages.map((img) => (
                    <a
                      key={img.nasaId}
                      href={`https://images.nasa.gov/details/${encodeURIComponent(img.nasaId)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="nasa-photo-tile"
                      title={img.title}
                    >
                      <img src={img.thumbUrl} alt={img.title} loading="lazy" />
                      <span className="nasa-photo-caption">{img.title}</span>
                    </a>
                  ))}
                </div>
              ) : (
                !loadingIntel && (
                  <p className="muted-note">No public NASA media items returned for this query.</p>
                )
              )}
            </div>
          </div>
        )}

        {activeTab === 'telemetry' && (
          <div className="dossier-section-stack">
            <div className="telemetry-grid">
              <div className="telemetry-cell">
                <span className="tel-label">Distance / Location</span>
                <span className="tel-value">{object.physical.distanceLabel}</span>
              </div>
              <div className="telemetry-cell">
                <span className="tel-label">One-Way Light Time</span>
                <span className="tel-value">{getLightTimeLabel(object)}</span>
              </div>
              {object.physical.radiusKm !== undefined && (
                <div className="telemetry-cell">
                  <span className="tel-label">Mean Radius</span>
                  <span className="tel-value">
                    {object.physical.radiusKm >= 1
                      ? `${object.physical.radiusKm.toLocaleString()} km`
                      : `${(object.physical.radiusKm * 1000).toFixed(0)} m`}
                  </span>
                </div>
              )}
              {object.physical.massLabel && (
                <div className="telemetry-cell">
                  <span className="tel-label">Mass</span>
                  <span className="tel-value">{object.physical.massLabel}</span>
                </div>
              )}
              {object.physical.temperatureLabel && (
                <div className="telemetry-cell">
                  <span className="tel-label">Temperature</span>
                  <span className="tel-value">{object.physical.temperatureLabel}</span>
                </div>
              )}
              {object.physical.gravityLabel && (
                <div className="telemetry-cell">
                  <span className="tel-label">Surface Gravity</span>
                  <span className="tel-value">{object.physical.gravityLabel}</span>
                </div>
              )}
              {object.physical.orbitalPeriodLabel && (
                <div className="telemetry-cell">
                  <span className="tel-label">Orbital Period</span>
                  <span className="tel-value">{object.physical.orbitalPeriodLabel}</span>
                </div>
              )}
              {object.physical.spectralType && (
                <div className="telemetry-cell">
                  <span className="tel-label">Spectral / Classification</span>
                  <span className="tel-value">{object.physical.spectralType}</span>
                </div>
              )}
              {object.physical.magnitude !== undefined && (
                <div className="telemetry-cell">
                  <span className="tel-label">Apparent Magnitude</span>
                  <span className="tel-value">{object.physical.magnitude}</span>
                </div>
              )}
              {object.physical.axialTiltDeg !== undefined && (
                <div className="telemetry-cell">
                  <span className="tel-label">Axial Tilt</span>
                  <span className="tel-value">{object.physical.axialTiltDeg}°</span>
                </div>
              )}
              {object.physical.rotationHours !== undefined && (
                <div className="telemetry-cell">
                  <span className="tel-label">Sidereal Rotation</span>
                  <span className="tel-value">
                    {Math.abs(object.physical.rotationHours).toFixed(2)} hrs{' '}
                    {object.physical.rotationHours < 0 ? '(Retrograde)' : ''}
                  </span>
                </div>
              )}
              {object.physical.missionStatus && (
                <div className="telemetry-cell full-span">
                  <span className="tel-label">Mission Status</span>
                  <span className="tel-value text-emerald-300">{object.physical.missionStatus}</span>
                </div>
              )}
              {object.physical.launchDate && (
                <div className="telemetry-cell">
                  <span className="tel-label">Launch Date</span>
                  <span className="tel-value">{object.physical.launchDate}</span>
                </div>
              )}
              {object.physical.operator && (
                <div className="telemetry-cell">
                  <span className="tel-label">Operator / Agency</span>
                  <span className="tel-value">{object.physical.operator}</span>
                </div>
              )}
            </div>

            {object.orbit && (
              <div className="dossier-card">
                <h4>Keplerian Orbital Elements (J2000)</h4>
                <div className="kepler-table">
                  <div>
                    <span>Semi-Major Axis (a)</span>
                    <strong>
                      {object.orbit.isPlanetocentric
                        ? `${object.orbit.semiMajorAxis.toLocaleString()} km`
                        : `${object.orbit.semiMajorAxis} AU`}
                    </strong>
                  </div>
                  <div>
                    <span>Eccentricity (e)</span>
                    <strong>{object.orbit.eccentricity}</strong>
                  </div>
                  <div>
                    <span>Inclination (i)</span>
                    <strong>{object.orbit.inclinationDeg}°</strong>
                  </div>
                  <div>
                    <span>Ascending Node (Ω)</span>
                    <strong>{object.orbit.ascendingNodeDeg}°</strong>
                  </div>
                  <div>
                    <span>Arg. Periapsis (ω)</span>
                    <strong>{object.orbit.argPeriapsisDeg}°</strong>
                  </div>
                </div>
              </div>
            )}

            {object.skyCoords && (
              <div className="dossier-card">
                <h4>ICRS / J2000 Celestial Coordinates</h4>
                <div className="kepler-table">
                  <div>
                    <span>Right Ascension (RA)</span>
                    <strong>{object.skyCoords.raDeg.toFixed(3)}°</strong>
                  </div>
                  <div>
                    <span>Declination (Dec)</span>
                    <strong>{object.skyCoords.decDeg.toFixed(3)}°</strong>
                  </div>
                  <div>
                    <span>Heliocentric Distance</span>
                    <strong>{object.skyCoords.distanceLy.toLocaleString()} ly</strong>
                  </div>
                </div>
              </div>
            )}

            {localSkyReport && observerLocation && (
              <div className="dossier-card">
                <h4>Your Local Sky ({observerLocation.label})</h4>
                <div className="kepler-table">
                  <div>
                    <span>Direction (Azimuth)</span>
                    <strong>
                      {localSkyReport.compass} ({localSkyReport.azimuthDeg.toFixed(1)}°)
                    </strong>
                  </div>
                  <div>
                    <span>Elevation (Altitude)</span>
                    <strong>
                      {localSkyReport.altitudeDeg >= 0 ? '+' : ''}
                      {localSkyReport.altitudeDeg.toFixed(1)}°
                    </strong>
                  </div>
                  <div>
                    <span>Visibility Status</span>
                    <strong>
                      {localSkyReport.status === 'visible_now'
                        ? 'Visible Now'
                        : localSkyReport.status === 'twilight_visible'
                          ? 'Twilight Sky'
                          : localSkyReport.status === 'daytime_overhead'
                            ? 'Daytime Overhead'
                            : localSkyReport.status === 'rises_tonight'
                              ? 'Rises Tonight'
                              : 'Below Horizon'}
                    </strong>
                  </div>
                  <div>
                    <span>Max Peak Altitude</span>
                    <strong>{localSkyReport.peakAltitudeDeg.toFixed(1)}°</strong>
                  </div>
                  {localSkyReport.nextGoodWindowMs && (
                    <div>
                      <span>Next Dark Window</span>
                      <strong>
                        {new Date(localSkyReport.nextGoodWindowMs).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        ({localSkyReport.nextGoodCompass})
                      </strong>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'news' && (
          <div className="dossier-section-stack">
            <div className="intel-source-banner">
              <span>Live feed via Spaceflight News API v4</span>
              {loadingIntel && <Loader2 size={14} className="spin" />}
            </div>

            {news.length === 0 && !loadingIntel && (
              <div className="dossier-card">
                <p className="muted-note">
                  No recent spaceflight news articles matched “{object.searchQueries.newsQuery}”.
                </p>
              </div>
            )}

            {news.map((item) => (
              <a
                key={item.id}
                href={item.url}
                target="_blank"
                rel="noreferrer"
                className="news-article-card"
              >
                {item.image_url && (
                  <img
                    src={item.image_url}
                    alt={item.title}
                    className="news-thumb"
                    loading="lazy"
                  />
                )}
                <div className="news-content">
                  <div className="news-meta">
                    <span className="news-site">{item.news_site}</span>
                    <span>{new Date(item.published_at).toLocaleDateString()}</span>
                  </div>
                  <h5>{item.title}</h5>
                  <p>{item.summary}</p>
                </div>
              </a>
            ))}
          </div>
        )}

        {activeTab === 'research' && (
          <div className="dossier-section-stack">
            <div className="intel-source-banner">
              <span>Live scientific literature via OpenAlex, arXiv & Curated Archive</span>
              {loadingIntel && <Loader2 size={14} className="spin" />}
            </div>

            {papers.length === 0 && !loadingIntel && (
              <div className="dossier-card">
                <p className="muted-note">
                  No recent papers retrieved. Check your network connection or try another object.
                </p>
              </div>
            )}

            {papers.map((paper) => (
              <a
                key={paper.id}
                href={paper.url}
                target="_blank"
                rel="noreferrer"
                className="paper-card"
              >
                <div className="paper-badges">
                  <span className={`provider-pill provider-${paper.provider.toLowerCase().replace(/\s+/g, '-')}`}>
                    {paper.provider}
                  </span>
                  <span className="paper-date">{paper.publishedDate}</span>
                  {paper.citations !== undefined && paper.citations > 0 && (
                    <span className="paper-cites">{paper.citations} citations</span>
                  )}
                </div>
                <h5>{paper.title}</h5>
                <div className="paper-authors">
                  {paper.authors.join(', ')} • <em>{paper.source}</em>
                </div>
                {paper.abstract && <p className="paper-abstract">{paper.abstract}</p>}
                <span className="paper-read-link">
                  Open publication <ExternalLink size={12} />
                </span>
              </a>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
});
