import { DEEP_SPACE_OBJECTS } from './deepSpaceData';
import { SOLAR_SYSTEM_OBJECTS } from './solarSystemData';
import { SPACECRAFT_OBJECTS } from './spacecraftData';
import type { CelestialCategory, CelestialObject } from '../types/cosmos';

export const COSMOS_CATALOG: CelestialObject[] = [
  ...SOLAR_SYSTEM_OBJECTS,
  ...SPACECRAFT_OBJECTS,
  ...DEEP_SPACE_OBJECTS,
];

export const CATALOG_MAP: Map<string, CelestialObject> = new Map(
  COSMOS_CATALOG.map((obj) => [obj.id, obj])
);

export const CATEGORY_META: Record<
  CelestialCategory,
  { label: string; plural: string; badgeColor: string }
> = {
  star: { label: 'Star', plural: 'Stars', badgeColor: '#ffffff' },
  planet: { label: 'Planet', plural: 'Planets', badgeColor: '#ffffff' },
  dwarf_planet: { label: 'Dwarf Planet', plural: 'Dwarf Planets', badgeColor: '#e4e4e7' },
  moon: { label: 'Moon', plural: 'Moons', badgeColor: '#e4e4e7' },
  asteroid: { label: 'Asteroid', plural: 'Asteroids', badgeColor: '#d4d4d8' },
  comet: { label: 'Comet / Interstellar', plural: 'Comets', badgeColor: '#e4e4e7' },
  satellite: { label: 'Satellite / Station', plural: 'Satellites', badgeColor: '#ffffff' },
  spacecraft: { label: 'Spacecraft / Probe', plural: 'Spacecraft', badgeColor: '#ffffff' },
  exoplanet: { label: 'Exoplanet', plural: 'Exoplanets', badgeColor: '#e4e4e7' },
  constellation: { label: 'Constellation', plural: 'Constellations', badgeColor: '#e4e4e7' },
  deep_sky: { label: 'Deep Sky / Galaxy', plural: 'Deep Sky', badgeColor: '#ffffff' },
};
