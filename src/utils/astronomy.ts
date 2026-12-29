import type { CelestialObject, KeplerianOrbit, SimulationScaleMode, SkyCoordinates } from '../types/cosmos';

export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;
export const J2000_JD = 2451545.0;
export const OBLIQUITY_J2000_RAD = 23.4392911 * DEG2RAD;

/** True-scale conversion: 1 AU = 240 scene units; 1 km = 240 / 149597870.7 */
export const AU_TO_TRUE_UNITS = 240;
export const KM_TO_TRUE_UNITS = AU_TO_TRUE_UNITS / 149_597_870.7;

/** Convert JS Date to Julian Date */
export function dateToJD(date: Date): number {
  return date.getTime() / 86_400_000 + 2440587.5;
}

/** Convert Julian Date back to JS Date */
export function jdToDate(jd: number): Date {
  return new Date((jd - 2440587.5) * 86_400_000);
}

/**
 * Solve Kepler's Equation M = E - e*sin(E) for eccentric anomaly E using Newton-Raphson.
 */
export function solveKepler(meanAnomalyRad: number, eccentricity: number): number {
  const M = ((meanAnomalyRad % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  let E = eccentricity < 0.8 ? M : Math.PI;
  for (let iter = 0; iter < 12; iter++) {
    const f = E - eccentricity * Math.sin(E) - M;
    const fPrime = 1 - eccentricity * Math.cos(E);
    const delta = f / fPrime;
    E -= delta;
    if (Math.abs(delta) < 1e-10) break;
  }
  return E;
}

/**
 * Compute 3D position in ecliptic frame (Three.js Y-up: X = vernal equinox, Z = -sin, Y = ecliptic north).
 * Returns position in the same unit as `orbit.semiMajorAxis` (AU or km).
 */
export function computeKeplerianOffset(
  orbit: KeplerianOrbit,
  jd: number,
  radiusOverride?: number
): [number, number, number] {
  const daysSinceJ2000 = jd - J2000_JD;
  const meanMotionDegPerDay = 360 / Math.max(0.01, orbit.periodDays);
  const M = (orbit.meanAnomalyJ2000Deg + meanMotionDegPerDay * daysSinceJ2000) * DEG2RAD;
  const e = Math.min(0.98, Math.max(0, orbit.eccentricity));
  const E = solveKepler(M, e);

  const a = radiusOverride ?? orbit.semiMajorAxis;
  const xv = a * (Math.cos(E) - e);
  const yv = a * Math.sqrt(1 - e * e) * Math.sin(E);

  const v = Math.atan2(yv, xv);
  const r = Math.hypot(xv, yv);

  const omega = orbit.argPeriapsisDeg * DEG2RAD;
  const node = orbit.ascendingNodeDeg * DEG2RAD;
  const inc = orbit.inclinationDeg * DEG2RAD;

  const u = v + omega;
  const cosNode = Math.cos(node);
  const sinNode = Math.sin(node);
  const cosU = Math.cos(u);
  const sinU = Math.sin(u);
  const cosInc = Math.cos(inc);
  const sinInc = Math.sin(inc);

  const xEcl = r * (cosNode * cosU - sinNode * sinU * cosInc);
  const yEcl = r * (sinNode * cosU + cosNode * sinU * cosInc);
  const zEcl = r * (sinU * sinInc);

  // Map Ecliptic (X, Y, Z_north) -> Three.js (X, Z_north as Y, -Y as Z) for right-handed CCW prograde motion
  return [xEcl, zEcl, -yEcl];
}

/**
 * Sample N points along a Keplerian orbit for rendering crisp elliptical orbit curves.
 */
export function sampleOrbitCurve(
  orbit: KeplerianOrbit,
  radiusOverride?: number,
  segments = 160
): Array<[number, number, number]> {
  const pts: Array<[number, number, number]> = [];
  const a = radiusOverride ?? orbit.semiMajorAxis;
  const e = Math.min(0.98, Math.max(0, orbit.eccentricity));
  const omega = orbit.argPeriapsisDeg * DEG2RAD;
  const node = orbit.ascendingNodeDeg * DEG2RAD;
  const inc = orbit.inclinationDeg * DEG2RAD;

  const cosNode = Math.cos(node);
  const sinNode = Math.sin(node);
  const cosInc = Math.cos(inc);
  const sinInc = Math.sin(inc);

  for (let i = 0; i <= segments; i++) {
    const E = (i / segments) * Math.PI * 2;
    const xv = a * (Math.cos(E) - e);
    const yv = a * Math.sqrt(1 - e * e) * Math.sin(E);
    const v = Math.atan2(yv, xv);
    const r = Math.hypot(xv, yv);
    const u = v + omega;
    const cosU = Math.cos(u);
    const sinU = Math.sin(u);

    const xEcl = r * (cosNode * cosU - sinNode * sinU * cosInc);
    const yEcl = r * (sinNode * cosU + cosNode * sinU * cosInc);
    const zEcl = r * (sinU * sinInc);
    pts.push([xEcl, zEcl, -yEcl]);
  }
  return pts;
}

/**
 * Convert Equatorial J2000 (RA, Dec in deg) into a unit direction vector in Three.js Ecliptic-Y-up space.
 */
export function skyCoordsToDirection(raDeg: number, decDeg: number): [number, number, number] {
  const ra = raDeg * DEG2RAD;
  const dec = decDeg * DEG2RAD;

  // Equatorial Cartesian
  const xEq = Math.cos(dec) * Math.cos(ra);
  const yEq = Math.cos(dec) * Math.sin(ra);
  const zEq = Math.sin(dec);

  // Rotate around X axis by -obliquity to convert Equatorial -> Ecliptic
  const cosE = Math.cos(OBLIQUITY_J2000_RAD);
  const sinE = Math.sin(OBLIQUITY_J2000_RAD);
  const xEcl = xEq;
  const yEcl = yEq * cosE + zEq * sinE;
  const zEcl = -yEq * sinE + zEq * cosE;

  return [xEcl, zEcl, -yEcl];
}

/**
 * Map true light-year distance to logarithmic interstellar scene radius so constellations,
 * nearby exoplanets, Milky Way core, and Andromeda sit far outside the Solar System at
 * real directions and true relative depth without crowding nearby planets.
 */
export function distanceLyToSceneRadius(distanceLy: number): number {
  return 2600 + 850 * Math.log10(1 + Math.max(0.1, distanceLy) * 0.55);
}

export function skyCoordsToScenePosition(sky: SkyCoordinates): [number, number, number] {
  const dir = skyCoordsToDirection(sky.raDeg, sky.decDeg);
  const r = distanceLyToSceneRadius(sky.distanceLy);
  return [dir[0] * r, dir[1] * r, dir[2] * r];
}

/**
 * Map heliocentric distance in AU to Observatory scene radius (smooth non-linear compression
 * so inner rocky planets, asteroid belt, gas giants, and Kuiper belt are all clearly readable).
 */
export function auToObservatoryRadius(au: number): number {
  if (au <= 0) return 0;
  return 11.5 * Math.pow(au, 0.58) + 2.2 * Math.log10(1 + au * 4);
}

/**
 * Get the effective visual radius of a celestial body in the current scale mode.
 */
export function getVisualRadius(obj: CelestialObject, scaleMode: SimulationScaleMode): number {
  if (scaleMode === 'observatory') {
    return obj.visual.observatorySize;
  }
  const km = obj.physical.radiusKm;
  if (!km) return obj.visual.observatorySize * 0.5;
  // In true scale, enforce a tiny minimum floor for 10m-100m spacecraft so they remain visible when focused
  return Math.max(0.00025, km * KM_TO_TRUE_UNITS);
}

/**
 * Compute world position (Float64 [x, y, z]) of any CelestialObject at Julian Date `jd`.
 */
export function computeObjectWorldPosition(
  obj: CelestialObject,
  catalogMap: Map<string, CelestialObject>,
  jd: number,
  scaleMode: SimulationScaleMode,
  cache?: Map<string, [number, number, number]>
): [number, number, number] {
  if (cache?.has(obj.id)) {
    return cache.get(obj.id)!;
  }

  let pos: [number, number, number] = [0, 0, 0];

  if (obj.id === 'sun') {
    pos = [0, 0, 0];
  } else if (obj.skyCoords) {
    pos = skyCoordsToScenePosition(obj.skyCoords);
  } else if (obj.escapeTrajectory) {
    const yearsSinceJ2000 = (jd - J2000_JD) / 365.25;
    // Reference distances are near 2026 (~26.98 years post J2000)
    const auNow = Math.max(
      1,
      obj.escapeTrajectory.distanceAU + (yearsSinceJ2000 - 26.98) * obj.escapeTrajectory.speedAUPerYear
    );
    const r = scaleMode === 'true_scale' ? auNow * AU_TO_TRUE_UNITS : auToObservatoryRadius(auNow);
    const dir = skyCoordsToDirection(obj.escapeTrajectory.raDeg, obj.escapeTrajectory.decDeg);
    pos = [dir[0] * r, dir[1] * r, dir[2] * r];
  } else if (obj.orbit) {
    if (obj.orbit.isPlanetocentric && obj.parentId) {
      const parent = catalogMap.get(obj.parentId);
      const parentPos = parent
        ? computeObjectWorldPosition(parent, catalogMap, jd, scaleMode, cache)
        : ([0, 0, 0] as [number, number, number]);

      let rOrbit: number;
      if (scaleMode === 'true_scale') {
        rOrbit = obj.orbit.semiMajorAxis * KM_TO_TRUE_UNITS;
      } else {
        const parentRadius = parent ? parent.visual.observatorySize : 1;
        rOrbit = obj.orbit.observatoryRadius ?? parentRadius * 2.2;
      }
      const rel = computeKeplerianOffset(obj.orbit, jd, rOrbit);
      pos = [parentPos[0] + rel[0], parentPos[1] + rel[1], parentPos[2] + rel[2]];
    } else {
      const rOrbit =
        scaleMode === 'true_scale'
          ? obj.orbit.semiMajorAxis * AU_TO_TRUE_UNITS
          : obj.orbit.observatoryRadius ?? auToObservatoryRadius(obj.orbit.semiMajorAxis);
      pos = computeKeplerianOffset(obj.orbit, jd, rOrbit);
    }
  }

  cache?.set(obj.id, pos);
  return pos;
}

/**
 * Convert Planck blackbody temperature (Kelvin) to RGB [0..1, 0..1, 0..1].
 * Approximation by Tanner Helland, tuned for astronomical stellar spectra.
 */
export function kelvinToRGB(kelvin: number): [number, number, number] {
  const temp = Math.max(1500, Math.min(40000, kelvin)) / 100;
  let r: number;
  let g: number;
  let b: number;

  if (temp <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(temp) - 161.1195681661;
    b = temp <= 19 ? 0 : 138.5177312231 * Math.log(temp - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(temp - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(temp - 60, -0.0755148492);
    b = 255;
  }

  const clamp = (v: number) => Math.max(0, Math.min(255, v)) / 255;
  return [clamp(r), clamp(g), clamp(b)];
}

export function formatJulianDateLabel(jd: number): string {
  const d = jdToDate(jd);
  return d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
}

/**
 * Compute real one-way light travel time label for an object from Earth.
 */
export function getLightTimeLabel(obj: CelestialObject): string {
  if (obj.id === 'earth') return '0 ms (Reference Frame)';
  if (obj.parentId === 'earth') {
    if (obj.orbit?.semiMajorAxis) {
      const sec = obj.orbit.semiMajorAxis / 299_792.458;
      return sec < 1 ? `${(sec * 1000).toFixed(1)} ms` : `${sec.toFixed(2)} s`;
    }
    return '~1.28 s';
  }
  if (obj.skyCoords) {
    const ly = obj.skyCoords.distanceLy;
    if (ly >= 1_000_000) return `${(ly / 1_000_000).toFixed(2)} million years`;
    if (ly >= 1_000) return `${ly.toLocaleString()} years`;
    return `${ly} years`;
  }
  if (obj.escapeTrajectory) {
    const mins = (obj.escapeTrajectory.distanceAU * 499.005) / 60;
    return `${mins.toFixed(1)} hours`;
  }
  if (obj.id === 'sun') return '8 min 19 sec';
  if (obj.orbit && !obj.orbit.isPlanetocentric) {
    const mins = (obj.orbit.semiMajorAxis * 499.005) / 60;
    if (mins < 2) return `${(obj.orbit.semiMajorAxis * 499.005).toFixed(0)} sec`;
    if (mins > 120) return `${(mins / 60).toFixed(1)} hours`;
    return `${mins.toFixed(1)} min`;
  }
  return 'Variable';
}
