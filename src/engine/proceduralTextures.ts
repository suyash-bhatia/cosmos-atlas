import * as THREE from 'three';

type SurfacePreset =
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

export interface ProceduralPlanetMaps {
  albedo: THREE.Texture;
  normal?: THREE.Texture;
  clouds?: THREE.Texture;
  nightLights?: THREE.Texture;
  specular?: THREE.Texture;
}

const textureCache = new Map<string, ProceduralPlanetMaps>();
const loader = new THREE.TextureLoader();

function loadLocalTexture(url: string, isColor = true): THREE.Texture {
  const tex = loader.load(url);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  return tex;
}

const REAL_TEXTURE_URLS: Partial<
  Record<
    SurfacePreset,
    {
      albedo: string;
      normal?: string;
      clouds?: string;
      nightLights?: string;
      specular?: string;
    }
  >
> = {
  earth: {
    albedo: '/textures/planets/2k_earth_daymap.jpg',
    normal: '/textures/planets/earth_normal.jpg',
    clouds: '/textures/planets/2k_earth_clouds.jpg',
    nightLights: '/textures/planets/2k_earth_nightmap.jpg',
    specular: '/textures/planets/earth_specular.jpg',
  },
  moon: {
    albedo: '/textures/planets/2k_moon.jpg',
  },
  mercury: {
    albedo: '/textures/planets/2k_mercury.jpg',
  },
  venus: {
    albedo: '/textures/planets/2k_venus_atmosphere.jpg',
  },
  mars: {
    albedo: '/textures/planets/2k_mars.jpg',
  },
  jupiter: {
    albedo: '/textures/planets/2k_jupiter.jpg',
  },
  saturn: {
    albedo: '/textures/planets/2k_saturn.jpg',
  },
  uranus: {
    albedo: '/textures/planets/2k_uranus.jpg',
  },
  neptune: {
    albedo: '/textures/planets/2k_neptune.jpg',
  },
  ceres: {
    albedo: '/textures/planets/2k_ceres_fictional.jpg',
  },
  eris: {
    albedo: '/textures/planets/2k_eris_fictional.jpg',
  },
  io: {
    albedo: '/textures/planets/2k_io.jpg',
  },
  europa: {
    albedo: '/textures/planets/2k_europa.jpg',
  },
  ganymede: {
    albedo: '/textures/planets/2k_ganymede.png',
  },
  enceladus: {
    albedo: '/textures/planets/2k_enceladus.jpg',
  },
  titan: {
    albedo: '/textures/planets/2k_titan_clouds.jpg',
  },
  triton: {
    albedo: '/textures/planets/2k_triton.jpg',
  },
  pluto: {
    albedo: '/textures/planets/2k_pluto.jpg',
    normal: '/textures/planets/pluto_normal.png',
  },
};

/** Simple deterministic 2D value noise for procedural planetary/exoplanet maps */
function hash2(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function noise2(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2(x: number, y: number, seed: number, octaves = 5): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * noise2(x * freq, y * freq, seed + i * 17);
    freq *= 2.04;
    amp *= 0.5;
  }
  return val;
}

function makeCanvasTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function getPlanetMaps(preset: SurfacePreset): ProceduralPlanetMaps {
  if (textureCache.has(preset)) {
    return textureCache.get(preset)!;
  }

  // Use real 2K NASA / Solar System Scope planetary photography when available
  const realUrls = REAL_TEXTURE_URLS[preset];
  if (realUrls) {
    const maps: ProceduralPlanetMaps = {
      albedo: loadLocalTexture(realUrls.albedo, true),
      normal: realUrls.normal ? loadLocalTexture(realUrls.normal, false) : undefined,
      clouds: realUrls.clouds ? loadLocalTexture(realUrls.clouds, true) : undefined,
      nightLights: realUrls.nightLights ? loadLocalTexture(realUrls.nightLights, true) : undefined,
      specular: realUrls.specular ? loadLocalTexture(realUrls.specular, false) : undefined,
    };
    textureCache.set(preset, maps);
    return maps;
  }

  // Fast 512x256 procedural textures for exoplanets without resolved photography (zero mount stutter)
  const width = 512;
  const height = 256;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = width;
  albedoCanvas.height = height;
  const ctx = albedoCanvas.getContext('2d')!;
  const img = ctx.createImageData(width, height);
  const data = img.data;

  let specCanvas: HTMLCanvasElement | undefined;
  let specImg: ImageData | undefined;
  let specData: Uint8ClampedArray | undefined;
  let cloudCanvas: HTMLCanvasElement | undefined;
  let cloudImg: ImageData | undefined;
  let cloudData: Uint8ClampedArray | undefined;

  if (preset === 'trappist1e' || preset === 'kepler186f' || preset === 'proxima_b') {
    specCanvas = document.createElement('canvas');
    specCanvas.width = width;
    specCanvas.height = height;
    specImg = specCanvas.getContext('2d')!.createImageData(width, height);
    specData = specImg.data;

    cloudCanvas = document.createElement('canvas');
    cloudCanvas.width = width;
    cloudCanvas.height = height;
    cloudImg = cloudCanvas.getContext('2d')!.createImageData(width, height);
    cloudData = cloudImg.data;
  }

  const seedMap: Record<SurfacePreset, number> = {
    mercury: 11,
    venus: 23,
    earth: 37,
    mars: 47,
    jupiter: 59,
    saturn: 71,
    uranus: 83,
    neptune: 97,
    pluto: 103,
    moon: 113,
    io: 127,
    europa: 139,
    titan: 149,
    enceladus: 163,
    ganymede: 173,
    triton: 181,
    ceres: 193,
    eris: 199,
    trappist1e: 211,
    kepler186f: 223,
    proxima_b: 233,
    '55cancri_e': 241,
  };
  const seed = seedMap[preset];

  for (let y = 0; y < height; y++) {
    const v = y / (height - 1);
    const lat = (v - 0.5) * Math.PI;
    const absLat = Math.abs(v - 0.5) * 2;

    for (let x = 0; x < width; x++) {
      const u = x / width;
      const angle = u * Math.PI * 2;
      const nx = Math.cos(angle) * Math.cos(lat) * 2.2 + 4.0;
      const ny = Math.sin(angle) * Math.cos(lat) * 2.2 + 4.0;
      const nz = Math.sin(lat) * 2.2 + 4.0;
      const n1 = fbm2(nx + nz * 0.65, ny + nz * 0.45, seed, 3);
      const n2 = fbm2(nx * 2.4 - 1.3, ny * 2.4 + nz * 1.1, seed + 51, 3);

      const idx = (y * width + x) * 4;
      let r = 140;
      let g = 140;
      let b = 140;

      if (preset === 'trappist1e') {
        const elev = n1 * 0.78 + n2 * 0.22;
        const isPolarIce = absLat > 0.72 - n2 * 0.08;
        if (isPolarIce) {
          r = 236;
          g = 244;
          b = 250;
        } else if (elev < 0.51) {
          const depth = Math.max(0, (0.51 - elev) / 0.51);
          r = Math.round(14 + (1 - depth) * 24);
          g = Math.round(52 + (1 - depth) * 68);
          b = Math.round(118 + (1 - depth) * 86);
          if (specData) {
            specData[idx] = 220;
            specData[idx + 1] = 220;
            specData[idx + 2] = 220;
            specData[idx + 3] = 255;
          }
        } else {
          const landH = (elev - 0.51) / 0.49;
          r = Math.round(110 + landH * 64);
          g = Math.round(88 + n2 * 44);
          b = Math.round(62 + landH * 28);
        }
        if (cloudData) {
          const swirl = fbm2(nx * 2.8 + u * 2.0, ny * 2.8 + nz * 1.9, 555, 4);
          const cAlpha = Math.max(0, Math.min(255, Math.round((swirl - 0.48) * 620)));
          cloudData[idx] = 248;
          cloudData[idx + 1] = 251;
          cloudData[idx + 2] = 255;
          cloudData[idx + 3] = cAlpha;
        }
      } else if (preset === 'titan') {
        const swirl = fbm2(nx * 1.6 + Math.sin(v * 6) * 0.5, ny * 1.6 + nz, seed, 4);
        r = Math.round(188 + swirl * 38);
        g = Math.round(124 + swirl * 32);
        b = Math.round(52 + swirl * 22);
      } else if (preset === 'io') {
        const caldera = n2 > 0.72 ? 0.35 : 1.0;
        r = Math.round((226 + n1 * 24) * caldera);
        g = Math.round((194 + n1 * 32 - (n2 > 0.6 ? 70 : 0)) * caldera);
        b = Math.round((62 + n1 * 28) * caldera);
      } else if (preset === 'europa' || preset === 'enceladus') {
        const crack = Math.abs(Math.sin((nx * 4.5 + n1 * 3.2) * 3.0) * Math.cos((ny * 4.5 + n2 * 3.2) * 3.0));
        if (crack < 0.09 && preset === 'europa') {
          r = 148;
          g = 112;
          b = 92;
        } else {
          const base = preset === 'enceladus' ? 236 : 212;
          r = Math.round(base + n1 * 18);
          g = Math.round(base + n1 * 18);
          b = Math.round(base + 12 + n1 * 14);
        }
      } else if (preset === 'pluto') {
        const heart = Math.hypot((u - 0.52) * 1.6, (v - 0.52) * 2.2) < 0.24;
        if (heart) {
          r = 224;
          g = 212;
          b = 198;
        } else {
          r = Math.round(154 + n1 * 48);
          g = Math.round(122 + n1 * 40);
          b = Math.round(104 + n1 * 32);
        }
      } else if (preset === '55cancri_e') {
        const lava = n2 > 0.57;
        if (lava) {
          r = 250;
          g = Math.round(92 + n1 * 80);
          b = 20;
        } else {
          r = 46;
          g = 38;
          b = 36;
        }
      } else if (preset === 'kepler186f' || preset === 'proxima_b') {
        const sea = n1 < 0.46;
        if (sea) {
          const depth = (0.46 - n1) / 0.46;
          r = Math.round(16 + (1 - depth) * 18);
          g = Math.round(44 + (1 - depth) * 46);
          b = Math.round(92 + (1 - depth) * 64);
          if (specData) {
            specData[idx] = 200;
            specData[idx + 1] = 200;
            specData[idx + 2] = 200;
            specData[idx + 3] = 255;
          }
        } else {
          r = preset === 'kepler186f' ? Math.round(126 + n2 * 48) : Math.round(166 + n2 * 44);
          g = preset === 'kepler186f' ? Math.round(68 + n2 * 42) : Math.round(102 + n2 * 36);
          b = Math.round(58 + n2 * 28);
        }
        if (cloudData) {
          const swirl = fbm2(nx * 2.5 + u * 2.4, ny * 2.5 + nz * 1.8, seed + 411, 4);
          const cAlpha = Math.max(0, Math.min(255, Math.round((swirl - 0.5) * 580)));
          cloudData[idx] = 248;
          cloudData[idx + 1] = 242;
          cloudData[idx + 2] = 236;
          cloudData[idx + 3] = cAlpha;
        }
      } else {
        const crater = n2 < 0.34 ? 0.72 : 1.0;
        const base = preset === 'triton' ? 190 : 126;
        r = Math.round((base + n1 * 62) * crater);
        g = Math.round((base + n1 * 60) * crater);
        b = Math.round((base + (preset === 'triton' ? 14 : 0) + n1 * 58) * crater);
      }

      data[idx] = Math.max(0, Math.min(255, r));
      data[idx + 1] = Math.max(0, Math.min(255, g));
      data[idx + 2] = Math.max(0, Math.min(255, b));
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const maps: ProceduralPlanetMaps = {
    albedo: makeCanvasTexture(albedoCanvas),
  };

  if (specCanvas && specImg) {
    specCanvas.getContext('2d')!.putImageData(specImg, 0, 0);
    maps.specular = makeCanvasTexture(specCanvas);
  }
  if (cloudCanvas && cloudImg) {
    cloudCanvas.getContext('2d')!.putImageData(cloudImg, 0, 0);
    maps.clouds = makeCanvasTexture(cloudCanvas);
  }

  textureCache.set(preset, maps);
  return maps;
}

let saturnRingTex: THREE.Texture | null = null;
export function getSaturnRingTexture(): THREE.Texture {
  if (saturnRingTex) return saturnRingTex;
  saturnRingTex = loadLocalTexture('/textures/planets/2k_saturn_ring_alpha.png', true);
  saturnRingTex.wrapS = THREE.ClampToEdgeWrapping;
  saturnRingTex.wrapT = THREE.ClampToEdgeWrapping;
  return saturnRingTex;
}

let milkyWayTex: THREE.Texture | null = null;
export function getMilkyWayTexture(): THREE.Texture {
  if (milkyWayTex) return milkyWayTex;
  milkyWayTex = loadLocalTexture('/textures/planets/2k_stars_milky_way.jpg', true);
  return milkyWayTex;
}

let sunTex: THREE.Texture | null = null;
export function getSunTexture(): THREE.Texture {
  if (sunTex) return sunTex;
  sunTex = loadLocalTexture('/textures/planets/2k_sun.jpg', true);
  return sunTex;
}

let pinpointStarTex: THREE.CanvasTexture | null = null;
export function getPinpointStarTexture(): THREE.CanvasTexture {
  if (pinpointStarTex) return pinpointStarTex;
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  grad.addColorStop(0.14, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.32, 'rgba(255,255,255,0.16)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  pinpointStarTex = new THREE.CanvasTexture(canvas);
  return pinpointStarTex;
}

let glowSpriteTexture: THREE.CanvasTexture | null = null;
export function getRadialGlowTexture(): THREE.CanvasTexture {
  if (glowSpriteTexture) return glowSpriteTexture;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  grad.addColorStop(0.18, 'rgba(255,255,255,0.68)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.18)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  glowSpriteTexture = new THREE.CanvasTexture(canvas);
  return glowSpriteTexture;
}

let diffractionStarTex: THREE.CanvasTexture | null = null;
export function getDiffractionStarTexture(): THREE.CanvasTexture {
  if (diffractionStarTex) return diffractionStarTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  const radial = ctx.createRadialGradient(c, c, 0, c, c, c);
  radial.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  radial.addColorStop(0.08, 'rgba(255,255,255,0.92)');
  radial.addColorStop(0.22, 'rgba(255,255,255,0.28)');
  radial.addColorStop(0.55, 'rgba(255,255,255,0.05)');
  radial.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, size, size);

  // Subtle telescope diffraction spikes
  for (const [w, h] of [
    [size * 0.92, 2.2],
    [2.2, size * 0.92],
  ]) {
    const g =
      w > h
        ? ctx.createLinearGradient(c - w / 2, c, c + w / 2, c)
        : ctx.createLinearGradient(c, c - h / 2, c, c + h / 2);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.75)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(c - w / 2, c - h / 2, w, h);
  }

  diffractionStarTex = new THREE.CanvasTexture(canvas);
  return diffractionStarTex;
}

const deepSkyTexCache = new Map<string, THREE.Texture>();
export function getDeepSkyTexture(id: string): THREE.Texture | null {
  const urlMap: Record<string, string> = {
    'orion-nebula': '/textures/deepsky/orion_nebula.jpg',
    'crab-nebula': '/textures/deepsky/crab_nebula.jpg',
    andromeda: '/textures/deepsky/andromeda.jpg',
    'sagittarius-a-star': '/textures/deepsky/sgr_a_star.jpg',
  };
  const url = urlMap[id];
  if (!url) return null;
  if (!deepSkyTexCache.has(id)) {
    const tex = loader.load(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = 4;
    deepSkyTexCache.set(id, tex);
  }
  return deepSkyTexCache.get(id)!;
}

const asteroidTexCache = new Map<string, THREE.Texture>();
export function getAsteroidTexture(id: string): THREE.Texture {
  const urlMap: Record<string, string> = {
    phobos: '/textures/planets/2k_phobos.jpg',
    vesta: '/textures/planets/2k_vesta.jpg',
    bennu: '/textures/planets/2k_bennu.jpg',
    ryugu: '/textures/planets/2k_bennu.jpg',
    halley: '/textures/planets/2k_comet_67p.jpg',
    psyche: '/textures/planets/2k_mercury.jpg',
    apophis: '/textures/planets/2k_phobos.jpg',
    oumuamua: '/textures/planets/2k_comet_67p.jpg',
  };
  const url = urlMap[id] ?? '/textures/planets/2k_phobos.jpg';
  if (!asteroidTexCache.has(url)) {
    asteroidTexCache.set(url, loadLocalTexture(url, true));
  }
  return asteroidTexCache.get(url)!;
}

let solarPanelTex: THREE.CanvasTexture | null = null;
export function getSolarPanelTexture(): THREE.CanvasTexture {
  if (solarPanelTex) return solarPanelTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0f275c';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(147, 197, 253, 0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 8; i++) {
    const p = (i / 8) * size;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.16)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 32; i++) {
    const p = (i / 32) * size;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
  }
  solarPanelTex = makeCanvasTexture(canvas);
  return solarPanelTex;
}
