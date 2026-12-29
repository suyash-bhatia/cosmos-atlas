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

const COMPASS_16 = [
  'N',
  'NNE',
  'NE',
  'ENE',
  'E',
  'ESE',
  'SE',
  'SSE',
  'S',
  'SSW',
  'SW',
  'WSW',
  'W',
  'WNW',
  'NW',
  'NNW',
];

export function azimuthToCompass(azDeg: number): string {
  const norm = ((azDeg % 360) + 360) % 360;
  return COMPASS_16[Math.round(norm / 22.5) % 16];
}

/**
 * Greenwich Mean Sidereal Time in degrees [0..360) from Julian Date (IAU 1982/2000 approximation).
 */
export function getGMSTDeg(jd: number): number {
  const d = jd - J2000_JD;
  const T = d / 36525.0;
  const gmst = 280.46061837 + 360.98564736629 * d + 0.000387933 * T * T - (T * T * T) / 38710000;
  return ((gmst % 360) + 360) % 360;
}

export function getLSTDeg(jd: number, lonDeg: number): number {
  return (((getGMSTDeg(jd) + lonDeg) % 360) + 360) % 360;
}

/**
 * Convert Equatorial J2000 (RA, Dec in deg) to Local Horizon (Altitude, Azimuth in deg).
 * Azimuth: 0 = North, 90 = East, 180 = South, 270 = West.
 */
export function equatorialToHorizontal(
  raDeg: number,
  decDeg: number,
  latDeg: number,
  lonDeg: number,
  jd: number
): { altitudeDeg: number; azimuthDeg: number; compass: string; hourAngleDeg: number } {
  const lst = getLSTDeg(jd, lonDeg);
  const haDeg = (((lst - raDeg) % 360) + 360) % 360;
  const ha = haDeg * DEG2RAD;
  const dec = decDeg * DEG2RAD;
  const lat = latDeg * DEG2RAD;

  const sinAlt = Math.sin(dec) * Math.sin(lat) + Math.cos(dec) * Math.cos(lat) * Math.cos(ha);
  const altRad = Math.asin(Math.max(-1, Math.min(1, sinAlt)));

  const y = -Math.cos(dec) * Math.sin(ha);
  const x = Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.sin(lat) * Math.cos(ha);
  const azDeg = (((Math.atan2(y, x) * RAD2DEG) % 360) + 360) % 360;

  return {
    altitudeDeg: altRad * RAD2DEG,
    azimuthDeg: azDeg,
    compass: azimuthToCompass(azDeg),
    hourAngleDeg: haDeg > 180 ? haDeg - 360 : haDeg,
  };
}

/**
 * Convert Local Horizon (Azimuth, Altitude) back to a unit vector in Three.js Ecliptic Y-up space.
 * Ensures the 3D Horizon Compass Ring matches computed sky Alt/Az with zero sign drift.
 */
export function horizontalToSceneDirection(
  azDeg: number,
  altDeg: number,
  latDeg: number,
  lonDeg: number,
  jd: number
): [number, number, number] {
  const az = azDeg * DEG2RAD;
  const alt = altDeg * DEG2RAD;
  const lat = latDeg * DEG2RAD;
  const lst = getLSTDeg(jd, lonDeg);

  const sinDec = Math.sin(alt) * Math.sin(lat) + Math.cos(alt) * Math.cos(lat) * Math.cos(az);
  const decRad = Math.asin(Math.max(-1, Math.min(1, sinDec)));

  const y = -Math.cos(alt) * Math.sin(az);
  const x = Math.sin(alt) * Math.cos(lat) - Math.cos(alt) * Math.sin(lat) * Math.cos(az);
  const haDeg = Math.atan2(y, x) * RAD2DEG;
  const raDeg = (((lst - haDeg) % 360) + 360) % 360;

  return skyCoordsToDirection(raDeg, decRad * RAD2DEG);
}

/**
 * Compute apparent solar RA/Dec from Julian Date (Meeus/USNO low-precision formula, ~0.01 deg accuracy).
 */
export function getSolarEquatorialCoords(jd: number): { raDeg: number; decDeg: number } {
  const n = jd - J2000_JD;
  const L = (((280.46 + 0.9856474 * n) % 360) + 360) % 360;
  const gRad = ((((357.528 + 0.9856003 * n) % 360) + 360) % 360) * DEG2RAD;
  const lambdaRad = (L + 1.915 * Math.sin(gRad) + 0.02 * Math.sin(2 * gRad)) * DEG2RAD;
  const epsRad = (23.439 - 0.0000004 * n) * DEG2RAD;

  const raRad = Math.atan2(Math.cos(epsRad) * Math.sin(lambdaRad), Math.cos(lambdaRad));
  const decRad = Math.asin(Math.max(-1, Math.min(1, Math.sin(epsRad) * Math.sin(lambdaRad))));
  return {
    raDeg: (((raRad * RAD2DEG) % 360) + 360) % 360,
    decDeg: decRad * RAD2DEG,
  };
}

export function getSunAltitudeDeg(latDeg: number, lonDeg: number, jd: number): number {
  const sun = getSolarEquatorialCoords(jd);
  return equatorialToHorizontal(sun.raDeg, sun.decDeg, latDeg, lonDeg, jd).altitudeDeg;
}

export type LocalVisibilityStatus =
  | 'visible_now'
  | 'twilight_visible'
  | 'daytime_overhead'
  | 'rises_tonight'
  | 'below_horizon';

export interface LocalSkyReport {
  altitudeDeg: number;
  azimuthDeg: number;
  compass: string;
  sunAltitudeDeg: number;
  skyPhase: 'night' | 'twilight' | 'day';
  status: LocalVisibilityStatus;
  peakAltitudeDeg: number;
  nextGoodWindowMs: number | null;
  nextGoodCompass: string | null;
}

export function computeLocalSkyReport(
  raDeg: number,
  decDeg: number,
  latDeg: number,
  lonDeg: number,
  jd: number
): LocalSkyReport {
  const cur = equatorialToHorizontal(raDeg, decDeg, latDeg, lonDeg, jd);
  const sunAlt = getSunAltitudeDeg(latDeg, lonDeg, jd);
  const skyPhase: 'night' | 'twilight' | 'day' =
    sunAlt <= -6 ? 'night' : sunAlt <= 0 ? 'twilight' : 'day';
  const peakAltitudeDeg = Math.max(-90, 90 - Math.abs(latDeg - decDeg));

  let nextGoodWindowMs: number | null = null;
  let nextGoodCompass: string | null = null;

  // Scan the next 24h in 15-min steps (~96 ops = <0.04ms) to find next clear night window
  for (let step = 1; step <= 96; step++) {
    const futureJd = jd + (step * 15) / 1440;
    const futureSun = getSunAltitudeDeg(latDeg, lonDeg, futureJd);
    if (futureSun <= -6) {
      const futureHoriz = equatorialToHorizontal(raDeg, decDeg, latDeg, lonDeg, futureJd);
      if (futureHoriz.altitudeDeg >= 10) {
        nextGoodWindowMs = jdToDate(futureJd).getTime();
        nextGoodCompass = futureHoriz.compass;
        break;
      }
    }
  }

  let status: LocalVisibilityStatus;
  if (cur.altitudeDeg >= 5 && skyPhase === 'night') {
    status = 'visible_now';
  } else if (cur.altitudeDeg >= 8 && skyPhase === 'twilight') {
    status = 'twilight_visible';
  } else if (cur.altitudeDeg >= 5 && skyPhase === 'day') {
    status = 'daytime_overhead';
  } else if (nextGoodWindowMs !== null) {
    status = 'rises_tonight';
  } else {
    status = 'below_horizon';
  }

  return {
    altitudeDeg: cur.altitudeDeg,
    azimuthDeg: cur.azimuthDeg,
    compass: cur.compass,
    sunAltitudeDeg: sunAlt,
    skyPhase,
    status,
    peakAltitudeDeg,
    nextGoodWindowMs,
    nextGoodCompass,
  };
}

/**
 * Convert a 3D unit look vector in Three.js Ecliptic Y-up scene space back into
 * local observer Horizon (Azimuth, Altitude in degrees) at (latDeg, lonDeg, jd).
 */
export function sceneDirectionToHorizontal(
  dir: [number, number, number],
  latDeg: number,
  lonDeg: number,
  jd: number
): { azimuthDeg: number; altitudeDeg: number; compass: string } {
  const dirN = horizontalToSceneDirection(0, 0, latDeg, lonDeg, jd);
  const dirE = horizontalToSceneDirection(90, 0, latDeg, lonDeg, jd);
  const dirZ = horizontalToSceneDirection(0, 90, latDeg, lonDeg, jd);

  const vN = dir[0] * dirN[0] + dir[1] * dirN[1] + dir[2] * dirN[2];
  const vE = dir[0] * dirE[0] + dir[1] * dirE[1] + dir[2] * dirE[2];
  const vU = dir[0] * dirZ[0] + dir[1] * dirZ[1] + dir[2] * dirZ[2];

  const altitudeDeg = Math.asin(Math.max(-1, Math.min(1, vU))) * RAD2DEG;
  const azimuthDeg = (((Math.atan2(vE, vN) * RAD2DEG) % 360) + 360) % 360;
  return {
    azimuthDeg,
    altitudeDeg,
    compass: azimuthToCompass(azimuthDeg),
  };
}

/** Signed shortest angular difference target - current in [-180, 180] */
export function getShortestAngleDeltaDeg(targetDeg: number, currentDeg: number): number {
  let d = (((targetDeg - currentDeg) % 360) + 360) % 360;
  if (d > 180) d -= 360;
  return d;
}
