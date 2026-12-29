export interface BackgroundStarRecord {
  name?: string;
  raDeg: number;
  decDeg: number;
  distanceLy: number;
  mag: number;
  tempK: number;
}

/**
 * Curated Yale Bright Star / Hipparcos real stars (RA, Dec J2000, distance in ly, apparent mag, tempK)
 * forming the recognizable night sky & constellation anchor points.
 */
export const BRIGHT_CATALOG_STARS: BackgroundStarRecord[] = [
  { name: 'Sirius', raDeg: 101.287, decDeg: -16.716, distanceLy: 8.6, mag: -1.46, tempK: 9940 },
  { name: 'Canopus', raDeg: 95.988, decDeg: -52.696, distanceLy: 310, mag: -0.74, tempK: 7400 },
  { name: 'Alpha Centauri', raDeg: 219.902, decDeg: -60.834, distanceLy: 4.37, mag: -0.27, tempK: 5790 },
  { name: 'Arcturus', raDeg: 213.915, decDeg: 19.182, distanceLy: 36.7, mag: -0.05, tempK: 4286 },
  { name: 'Vega', raDeg: 279.235, decDeg: 38.784, distanceLy: 25.04, mag: 0.03, tempK: 9602 },
  { name: 'Capella', raDeg: 79.172, decDeg: 45.998, distanceLy: 42.9, mag: 0.08, tempK: 4970 },
  { name: 'Rigel', raDeg: 78.634, decDeg: -8.202, distanceLy: 863, mag: 0.13, tempK: 12100 },
  { name: 'Procyon', raDeg: 114.825, decDeg: 5.225, distanceLy: 11.46, mag: 0.34, tempK: 6530 },
  { name: 'Achernar', raDeg: 24.429, decDeg: -57.237, distanceLy: 139, mag: 0.46, tempK: 15000 },
  { name: 'Betelgeuse', raDeg: 88.793, decDeg: 7.407, distanceLy: 548, mag: 0.5, tempK: 3600 },
  { name: 'Hadar', raDeg: 210.956, decDeg: -60.373, distanceLy: 390, mag: 0.61, tempK: 25000 },
  { name: 'Altair', raDeg: 297.696, decDeg: 8.868, distanceLy: 16.73, mag: 0.76, tempK: 7550 },
  { name: 'Acrux', raDeg: 186.65, decDeg: -63.099, distanceLy: 320, mag: 0.76, tempK: 28000 },
  { name: 'Aldebaran', raDeg: 68.98, decDeg: 16.509, distanceLy: 65.3, mag: 0.86, tempK: 3910 },
  { name: 'Antares', raDeg: 247.352, decDeg: -26.432, distanceLy: 550, mag: 0.96, tempK: 3660 },
  { name: 'Spica', raDeg: 201.298, decDeg: -11.161, distanceLy: 250, mag: 0.97, tempK: 25300 },
  { name: 'Pollux', raDeg: 116.329, decDeg: 28.026, distanceLy: 33.78, mag: 1.14, tempK: 4666 },
  { name: 'Fomalhaut', raDeg: 344.413, decDeg: -29.622, distanceLy: 25.13, mag: 1.16, tempK: 8590 },
  { name: 'Deneb', raDeg: 310.358, decDeg: 45.28, distanceLy: 2615, mag: 1.25, tempK: 8525 },
  { name: 'Mimosa', raDeg: 191.93, decDeg: -59.689, distanceLy: 280, mag: 1.25, tempK: 27000 },
  { name: 'Regulus', raDeg: 152.093, decDeg: 11.967, distanceLy: 79.3, mag: 1.39, tempK: 12460 },
  { name: 'Adhara', raDeg: 104.656, decDeg: -28.972, distanceLy: 430, mag: 1.5, tempK: 22900 },
  { name: 'Castor', raDeg: 113.65, decDeg: 31.888, distanceLy: 51, mag: 1.58, tempK: 10286 },
  { name: 'Shaula', raDeg: 263.402, decDeg: -37.104, distanceLy: 570, mag: 1.62, tempK: 25000 },
  { name: 'Bellatrix', raDeg: 81.283, decDeg: 6.35, distanceLy: 250, mag: 1.64, tempK: 22000 },
  { name: 'Elnath', raDeg: 81.573, decDeg: 28.607, distanceLy: 134, mag: 1.65, tempK: 13800 },
  { name: 'Miaplacidus', raDeg: 138.3, decDeg: -69.717, distanceLy: 113, mag: 1.69, tempK: 8866 },
  { name: 'Alnilam', raDeg: 84.053, decDeg: -1.202, distanceLy: 2000, mag: 1.69, tempK: 27500 },
  { name: 'Alnair', raDeg: 332.058, decDeg: -46.961, distanceLy: 101, mag: 1.74, tempK: 14050 },
  { name: 'Alioth', raDeg: 193.507, decDeg: 55.96, distanceLy: 82.6, mag: 1.77, tempK: 9020 },
  { name: 'Alnitak', raDeg: 85.19, decDeg: -1.943, distanceLy: 1260, mag: 1.77, tempK: 29500 },
  { name: 'Dubhe', raDeg: 165.932, decDeg: 61.751, distanceLy: 123, mag: 1.79, tempK: 4660 },
  { name: 'Mirfak', raDeg: 51.081, decDeg: 49.861, distanceLy: 510, mag: 1.8, tempK: 6350 },
  { name: 'Wezen', raDeg: 107.098, decDeg: -26.393, distanceLy: 1600, mag: 1.83, tempK: 6390 },
  { name: 'Sargas', raDeg: 264.33, decDeg: -42.998, distanceLy: 300, mag: 1.86, tempK: 7268 },
  { name: 'Kaus Australis', raDeg: 276.043, decDeg: -34.385, distanceLy: 143, mag: 1.85, tempK: 9960 },
  { name: 'Avior', raDeg: 125.629, decDeg: -59.51, distanceLy: 610, mag: 1.86, tempK: 3900 },
  { name: 'Alkaid', raDeg: 206.885, decDeg: 49.313, distanceLy: 104, mag: 1.86, tempK: 15540 },
  { name: 'Menkalinan', raDeg: 89.882, decDeg: 44.947, distanceLy: 81.1, mag: 1.9, tempK: 9350 },
  { name: 'Atria', raDeg: 252.166, decDeg: -69.028, distanceLy: 390, mag: 1.91, tempK: 4150 },
  { name: 'Alhena', raDeg: 99.428, decDeg: 16.399, distanceLy: 109, mag: 1.92, tempK: 9260 },
  { name: 'Peacock', raDeg: 306.412, decDeg: -56.735, distanceLy: 179, mag: 1.94, tempK: 17700 },
  { name: 'Polaris', raDeg: 37.954, decDeg: 89.264, distanceLy: 433, mag: 1.98, tempK: 6015 },
  { name: 'Mirzam', raDeg: 95.675, decDeg: -17.956, distanceLy: 500, mag: 1.98, tempK: 23200 },
  { name: 'Alphard', raDeg: 141.897, decDeg: -8.659, distanceLy: 177, mag: 1.99, tempK: 4120 },
  { name: 'Hamal', raDeg: 31.793, decDeg: 23.462, distanceLy: 65.8, mag: 2.0, tempK: 4480 },
  { name: 'Algieba', raDeg: 154.993, decDeg: 19.841, distanceLy: 130, mag: 2.01, tempK: 4470 },
  { name: 'Diphda', raDeg: 10.897, decDeg: -17.987, distanceLy: 96.3, mag: 2.04, tempK: 4797 },
  { name: 'Nunki', raDeg: 283.816, decDeg: -26.297, distanceLy: 228, mag: 2.05, tempK: 18890 },
  { name: 'Alpheratz', raDeg: 2.097, decDeg: 29.091, distanceLy: 97, mag: 2.06, tempK: 13800 },
  { name: 'Mirach', raDeg: 17.433, decDeg: 35.62, distanceLy: 197, mag: 2.07, tempK: 3842 },
  { name: 'Saiph', raDeg: 86.939, decDeg: -9.67, distanceLy: 650, mag: 2.09, tempK: 26500 },
  { name: 'Kochab', raDeg: 222.676, decDeg: 74.156, distanceLy: 130.9, mag: 2.08, tempK: 4030 },
  { name: 'Rasalhague', raDeg: 263.734, decDeg: 12.56, distanceLy: 48.6, mag: 2.08, tempK: 8000 },
  { name: 'Algol', raDeg: 47.042, decDeg: 40.956, distanceLy: 90, mag: 2.12, tempK: 13000 },
  { name: 'Denebola', raDeg: 177.265, decDeg: 14.572, distanceLy: 35.9, mag: 2.14, tempK: 8500 },
  { name: 'Schedar', raDeg: 10.127, decDeg: 56.537, distanceLy: 228, mag: 2.24, tempK: 4530 },
  { name: 'Mintaka', raDeg: 83.002, decDeg: -0.299, distanceLy: 1200, mag: 2.23, tempK: 29500 },
  { name: 'Caph', raDeg: 2.295, decDeg: 59.15, distanceLy: 54.7, mag: 2.28, tempK: 7079 },
  { name: 'Merak', raDeg: 165.46, decDeg: 56.382, distanceLy: 79.7, mag: 2.37, tempK: 9377 },
  { name: 'Phecda', raDeg: 178.458, decDeg: 53.695, distanceLy: 83.2, mag: 2.44, tempK: 9355 },
  { name: 'Gamma Cassiopeiae', raDeg: 14.177, decDeg: 60.717, distanceLy: 550, mag: 2.47, tempK: 25000 },
  { name: 'Markab', raDeg: 346.19, decDeg: 15.205, distanceLy: 133, mag: 2.48, tempK: 9765 },
  { name: 'Gienah', raDeg: 311.553, decDeg: 33.97, distanceLy: 72.8, mag: 2.48, tempK: 4710 },
  { name: 'Sadr', raDeg: 305.557, decDeg: 40.257, distanceLy: 1800, mag: 2.23, tempK: 5790 },
  { name: 'Albireo', raDeg: 292.68, decDeg: 27.96, distanceLy: 430, mag: 3.05, tempK: 4270 },
  { name: 'Mizar', raDeg: 200.981, decDeg: 54.925, distanceLy: 82.9, mag: 2.23, tempK: 9000 },
  { name: 'Megrez', raDeg: 183.856, decDeg: 57.033, distanceLy: 80.5, mag: 3.31, tempK: 9480 },
  { name: 'Alcyone', raDeg: 56.871, decDeg: 24.105, distanceLy: 440, mag: 2.87, tempK: 13000 },
  { name: 'Proxima Centauri', raDeg: 217.429, decDeg: -62.679, distanceLy: 4.246, mag: 11.13, tempK: 3042 },
  { name: 'Barnard Star', raDeg: 269.452, decDeg: 4.693, distanceLy: 5.96, mag: 9.51, tempK: 3134 },
  { name: 'Tau Ceti', raDeg: 26.017, decDeg: -15.937, distanceLy: 11.91, mag: 3.5, tempK: 5344 },
  { name: 'Epsilon Eridani', raDeg: 53.233, decDeg: -9.458, distanceLy: 10.47, mag: 3.73, tempK: 5084 },
];

/**
 * Generate a realistic Milky Way galactic disk + deep field starfield aligned to true
 * J2000 Galactic Coordinates (North Galactic Pole: RA 192.8595 deg, Dec +27.1283 deg,
 * Galactic Center: RA 266.4168 deg, Dec -29.0078 deg).
 */
export function generateGalacticStarfield(count = 3600): BackgroundStarRecord[] {
  // Deterministic PRNG (Mulberry32) so the sky is consistent across reloads
  let seed = 421907;
  const rand = () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const DEG = Math.PI / 180;
  // Galactic-to-Equatorial J2000 rotation parameters
  const raNGP = 192.85948 * DEG;
  const decNGP = 27.12825 * DEG;
  const lNCP = 122.93192 * DEG;

  const stars: BackgroundStarRecord[] = [];
  for (let i = 0; i < count; i++) {
    // 62% concentrated in the Milky Way galactic band, 38% isotropic deep halo
    const inPlane = i < count * 0.62;
    const l = rand() * Math.PI * 2;
    // Bias Galactic longitude slightly toward Sagittarius bulge (l ~ 0)
    const b = inPlane
      ? (rand() + rand() + rand() - 1.5) * 0.16 // Gaussian-like thin galactic band
      : Math.asin(2 * rand() - 1);

    // Galactic (l, b) -> Equatorial (ra, dec)
    const sinDec =
      Math.sin(decNGP) * Math.sin(b) + Math.cos(decNGP) * Math.cos(b) * Math.cos(lNCP - l);
    const dec = Math.asin(Math.max(-1, Math.min(1, sinDec)));
    const y = Math.cos(b) * Math.sin(lNCP - l);
    const x =
      Math.cos(decNGP) * Math.sin(b) - Math.sin(decNGP) * Math.cos(b) * Math.cos(lNCP - l);
    let ra = raNGP + Math.atan2(y, x);
    if (ra < 0) ra += Math.PI * 2;

    const distanceLy = inPlane ? 150 + rand() * 8500 : 40 + rand() * 3500;
    const mag = inPlane ? 3.2 + rand() * 4.4 : 2.6 + rand() * 4.2;

    // Realistic stellar population temperature distribution
    const p = rand();
    let tempK = 5800;
    if (p < 0.08) tempK = 14000 + rand() * 14000;
    else if (p < 0.25) tempK = 8000 + rand() * 4000;
    else if (p < 0.65) tempK = 4800 + rand() * 2400;
    else tempK = 3100 + rand() * 1600;

    stars.push({
      raDeg: (ra * 180) / Math.PI,
      decDeg: (dec * 180) / Math.PI,
      distanceLy,
      mag,
      tempK,
    });
  }
  return stars;
}
