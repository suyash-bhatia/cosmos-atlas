export type CelestialCategory =
  | 'star'
  | 'planet'
  | 'dwarf_planet'
  | 'moon'
  | 'asteroid'
  | 'comet'
  | 'satellite'
  | 'spacecraft'
  | 'exoplanet'
  | 'constellation'
  | 'deep_sky';

export type ScaleZone = 'earth' | 'solar' | 'interstellar' | 'deep_sky';

export type SimulationScaleMode = 'observatory' | 'true_scale';

export interface ObserverLocation {
  label: string;
  latDeg: number;
  lonDeg: number;
  source: 'gps' | 'city' | 'custom';
}

export interface KeplerianOrbit {
  /** Semi-major axis in AU (for heliocentric) or km (for planetocentric) */
  semiMajorAxis: number;
  /** Eccentricity (0 = circle, <1 = ellipse) */
  eccentricity: number;
  /** Inclination in degrees */
  inclinationDeg: number;
  /** Longitude of ascending node in degrees */
  ascendingNodeDeg: number;
  /** Argument of periapsis in degrees */
  argPeriapsisDeg: number;
  /** Mean anomaly at J2000 epoch in degrees */
  meanAnomalyJ2000Deg: number;
  /** Orbital period in Earth days */
  periodDays: number;
  /** Whether semiMajorAxis is in km around parentId instead of AU around Sun */
  isPlanetocentric?: boolean;
  /** Optional radial offset override in Observatory mode for crisp visibility */
  observatoryRadius?: number;
  /** Color of the orbit line */
  orbitColor?: string;
}

export interface SkyCoordinates {
  /** Right Ascension in degrees (0..360) */
  raDeg: number;
  /** Declination in degrees (-90..90) */
  decDeg: number;
  /** Distance from Solar System in light-years */
  distanceLy: number;
}

export type VisualKind =
  | 'sun'
  | 'earth'
  | 'rocky_planet'
  | 'gas_giant'
  | 'ice_giant'
  | 'moon_rocky'
  | 'moon_icy'
  | 'asteroid_mesh'
  | 'comet_mesh'
  | 'spacecraft_jwst'
  | 'spacecraft_iss'
  | 'spacecraft_voyager'
  | 'spacecraft_hubble'
  | 'spacecraft_probe'
  | 'satellite_orbit'
  | 'star_point'
  | 'exoplanet_world'
  | 'constellation_group'
  | 'nebula'
  | 'galaxy'
  | 'black_hole';

export interface VisualProfile {
  kind: VisualKind;
  /** Base observatory radius in scene units */
  observatorySize: number;
  /** Primary color hex */
  color: string;
  /** Secondary / band / accent color hex */
  secondaryColor?: string;
  /** Atmosphere rim color */
  atmosphereColor?: string;
  atmosphereIntensity?: number;
  /** Ring configuration */
  rings?: {
    innerRadiusRatio: number;
    outerRadiusRatio: number;
    color: string;
    opacity: number;
  };
  /** Blackbody temperature for stars (Kelvin) */
  temperatureK?: number;
  /** Planet procedural texture preset */
  surfacePreset?:
    | 'mercury'
    | 'venus'
    | 'earth'
    | 'mars'
    | 'jupiter'
    | 'saturn'
    | 'uranus'
    | 'neptune'
    | 'pluto'
    | 'moon'
    | 'io'
    | 'europa'
    | 'titan'
    | 'enceladus'
    | 'ganymede'
    | 'triton'
    | 'ceres'
    | 'eris'
    | 'trappist1e'
    | 'kepler186f'
    | 'proxima_b'
    | '55cancri_e';
  /** Constellation star vertices and edges */
  constellationData?: {
    stars: Array<{
      name: string;
      raDeg: number;
      decDeg: number;
      distanceLy: number;
      mag: number;
      tempK: number;
    }>;
    segments: Array<[number, number]>;
  };
}

export interface PhysicalStats {
  radiusKm?: number;
  massLabel?: string;
  temperatureLabel?: string;
  gravityLabel?: string;
  spectralType?: string;
  magnitude?: number;
  distanceLabel: string;
  orbitalPeriodLabel?: string;
  axialTiltDeg?: number;
  rotationHours?: number;
  missionStatus?: string;
  launchDate?: string;
  operator?: string;
  targetOrOrbit?: string;
}

export interface CuratedPaper {
  title: string;
  authors: string;
  year: number;
  journal: string;
  summary: string;
  url: string;
}

export interface EncyclopediaData {
  summary: string;
  discovery: string;
  composition: string;
  exploration: string;
  keyFacts: string[];
  funFact: string;
}

export interface CelestialObject {
  id: string;
  name: string;
  subtitle: string;
  category: CelestialCategory;
  scaleZone: ScaleZone;
  parentId?: string;
  aliases?: string[];
  orbit?: KeplerianOrbit;
  /** Fixed helio/deep-space trajectory direction (e.g. Voyager escaping Solar System) */
  escapeTrajectory?: {
    raDeg: number;
    decDeg: number;
    distanceAU: number;
    speedAUPerYear: number;
  };
  skyCoords?: SkyCoordinates;
  physical: PhysicalStats;
  visual: VisualProfile;
  encyclopedia: EncyclopediaData;
  searchQueries: {
    newsQuery: string;
    researchQuery: string;
    nasaQuery: string;
    wikiTitle: string;
  };
  curatedPapers: CuratedPaper[];
}

export interface NewsArticle {
  id: string | number;
  title: string;
  url: string;
  image_url?: string;
  news_site: string;
  summary: string;
  published_at: string;
}

export interface ResearchPaper {
  id: string;
  title: string;
  authors: string[];
  publishedDate: string;
  source: string;
  abstract: string;
  url: string;
  citations?: number;
  provider: 'OpenAlex' | 'arXiv' | 'Curated Archive';
}

export interface NasaMediaItem {
  nasaId: string;
  title: string;
  description: string;
  dateCreated: string;
  thumbUrl: string;
}
