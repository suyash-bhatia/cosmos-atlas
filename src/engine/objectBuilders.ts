import * as THREE from 'three';
import type { CelestialObject } from '../types/cosmos';
import { kelvinToRGB, skyCoordsToScenePosition } from '../utils/astronomy';
import {
  getAsteroidTexture,
  getDeepSkyTexture,
  getDiffractionStarTexture,
  getPlanetMaps,
  getPinpointStarTexture,
  getRadialGlowTexture,
  getSaturnRingTexture,
  getSolarPanelTexture,
  getSunTexture,
} from './proceduralTextures';
import {
  createAtmosphereMaterial,
  createBlackHoleDiskMaterial,
  createBlackHoleEinsteinRingMaterial,
  createCloudLayerMaterial,
  createGalaxyDiskShaderMaterial,
  createNebulaPhotoShaderMaterial,
  createPlanetaryRingMaterial,
  createPlanetSurfaceMaterial,
  createStarCoronaMaterial,
  createStellarPhotosphereMaterial,
  createSunCoronaMaterial,
  createSunPhotosphereMaterial,
} from './shaders';

export interface BuiltCelestialVisual {
  group: THREE.Group;
  hitMesh: THREE.Object3D;
  tiltGroup?: THREE.Group;
  spinTarget?: THREE.Object3D;
  cloudTarget?: THREE.Object3D;
  binaryPivot?: THREE.Object3D;
  zSpinTarget?: THREE.Object3D;
  zSpinRate?: number;
  binarySpinRate?: number;
  cometTailGroup?: THREE.Group;
  sunUniformMat?: THREE.ShaderMaterial;
  coronaShaderMat?: THREE.ShaderMaterial;
  surfaceShaderMat?: THREE.ShaderMaterial;
  cloudShaderMat?: THREE.ShaderMaterial;
  atmoShaderMat?: THREE.ShaderMaterial;
  ringShaderMat?: THREE.ShaderMaterial;
  blackHoleShaderMat?: THREE.ShaderMaterial;
  extraUniformMats?: THREE.ShaderMaterial[];
}

function makeRockyAsteroidGeometry(radius: number, seed: number, id?: string): THREE.BufferGeometry {
  const geom = new THREE.IcosahedronGeometry(radius, 4);
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const len = Math.hypot(x, y, z) || 1;
    const nx = x / len;
    const ny = y / len;
    const nz = z / len;

    const lump =
      0.16 * Math.sin(nx * 3.1 + seed) * Math.cos(ny * 2.7 - seed) +
      0.09 * Math.sin(nz * 5.2 + nx * 3.9 + seed * 1.7) +
      0.05 * Math.cos((nx + ny + nz) * 8.4);
    const crater = Math.max(0, 0.14 - Math.hypot(nx - 0.6, ny - 0.3, nz - 0.5)) * 1.1;

    if (id === 'bennu' || id === 'ryugu') {
      // Spinning-top diamond asteroid shape with equatorial ridge
      const eqBulge = 1.16 - 0.24 * Math.abs(ny);
      const s = eqBulge + lump * 0.45 - crater * 0.6;
      pos.setXYZ(i, x * s, y * s * 0.88, z * s);
    } else if (id === 'halley') {
      // Bilobate "peanut" comet nucleus shape
      const pinch = 0.72 + 0.28 * Math.abs(nx);
      const s = pinch + lump * 0.65;
      pos.setXYZ(i, x * s * 1.48, y * s * 0.78, z * s * 0.82);
    } else if (id === 'oumuamua') {
      // Hyper-elongated interstellar shard
      const s = 1.0 + lump * 0.4;
      pos.setXYZ(i, x * s * 2.55, y * s * 0.48, z * s * 0.56);
    } else {
      const s = 1.0 + lump - crater;
      pos.setXYZ(i, x * s * 1.18, y * s * 0.84, z * s * 0.96);
    }
  }
  geom.computeVertexNormals();
  return geom;
}

function buildSpacecraftAssembly(obj: CelestialObject, baseSize: number): THREE.Group {
  const root = new THREE.Group();
  const s = baseSize;

  const goldFoil = new THREE.MeshStandardMaterial({
    color: 0xd99b26,
    metalness: 0.55,
    roughness: 0.42,
    emissive: 0x261002,
    emissiveIntensity: 0.25,
  });
  const silverMetal = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.48,
    roughness: 0.48,
    emissive: 0x0f172a,
    emissiveIntensity: 0.2,
  });
  const solarBlue = new THREE.MeshStandardMaterial({
    map: getSolarPanelTexture(),
    color: 0xffffff,
    metalness: 0.48,
    roughness: 0.34,
    emissive: 0x09163a,
    emissiveIntensity: 0.28,
  });
  const darkCarbon = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.45,
    roughness: 0.6,
  });

  const kind = obj.visual.kind;

  if (kind === 'spacecraft_jwst') {
    // 5-layer diamond Kapton sunshield
    for (let layer = 0; layer < 4; layer++) {
      const shieldGeo = new THREE.PlaneGeometry(s * 2.2, s * 1.45);
      shieldGeo.rotateZ(Math.PI / 4);
      shieldGeo.scale(1.25, 0.75, 1);
      const shield = new THREE.Mesh(
        shieldGeo,
        new THREE.MeshStandardMaterial({
          color: layer === 0 ? 0xfbbf24 : 0xcbd5e1,
          metalness: 0.9,
          roughness: 0.25,
          side: THREE.DoubleSide,
          emissive: 0x221506,
        })
      );
      shield.rotation.x = Math.PI / 2;
      shield.position.y = -layer * s * 0.08;
      root.add(shield);
    }
    // 18-segment hexagonal gold mirror array approximation (7-hex rosette)
    const hexGeo = new THREE.CylinderGeometry(s * 0.22, s * 0.22, s * 0.06, 6);
    hexGeo.rotateX(Math.PI / 2);
    const offsets = [
      [0, 0],
      [0.42, 0],
      [-0.42, 0],
      [0.21, 0.36],
      [-0.21, 0.36],
      [0.21, -0.36],
      [-0.21, -0.36],
    ];
    for (const [ox, oy] of offsets) {
      const seg = new THREE.Mesh(hexGeo, goldFoil);
      seg.position.set(ox * s, s * 0.55 + oy * s, s * 0.1);
      root.add(seg);
    }
    // Secondary mirror tripod
    const sec = new THREE.Mesh(new THREE.CylinderGeometry(s * 0.1, s * 0.1, s * 0.08, 12), silverMetal);
    sec.rotation.x = Math.PI / 2;
    sec.position.set(0, s * 0.55, s * 0.88);
    root.add(sec);
  } else if (kind === 'spacecraft_iss') {
    // Main integrated truss
    const truss = new THREE.Mesh(new THREE.BoxGeometry(s * 2.6, s * 0.1, s * 0.12), silverMetal);
    root.add(truss);
    // Pressurized module spine
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(s * 0.14, s * 0.14, s * 1.4, 12), silverMetal);
    spine.rotation.x = Math.PI / 2;
    root.add(spine);
    const crossLab = new THREE.Mesh(new THREE.CylinderGeometry(s * 0.11, s * 0.11, s * 0.85, 12), silverMetal);
    crossLab.rotation.z = Math.PI / 2;
    crossLab.position.set(0, 0, s * 0.25);
    root.add(crossLab);
    // 8 Solar Array Wings
    const wingGeo = new THREE.BoxGeometry(s * 0.28, s * 0.02, s * 1.15);
    for (const xSign of [-1, 1]) {
      for (const xOff of [0.75, 1.1]) {
        for (const zSign of [-1, 1]) {
          const wing = new THREE.Mesh(wingGeo, obj.id === 'tiangong' ? silverMetal : solarBlue);
          wing.position.set(xSign * xOff * s, 0, zSign * s * 0.68);
          root.add(wing);
        }
      }
    }
  } else if (kind === 'spacecraft_hubble') {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(s * 0.28, s * 0.28, s * 1.35, 16), silverMetal);
    tube.rotation.x = Math.PI / 2;
    root.add(tube);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(s * 0.34, s * 0.34, s * 0.3, 16), darkCarbon);
    ring.rotation.x = Math.PI / 2;
    ring.position.z = -s * 0.45;
    root.add(ring);
    for (const side of [-1, 1]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(s * 1.1, s * 0.03, s * 0.38), solarBlue);
      panel.position.set(side * s * 0.82, 0, 0);
      root.add(panel);
    }
  } else if (kind === 'spacecraft_voyager') {
    // High-gain parabolic dish
    const dish = new THREE.Mesh(
      new THREE.CylinderGeometry(s * 0.72, s * 0.14, s * 0.22, 24, 1, true),
      silverMetal
    );
    dish.material = silverMetal.clone();
    dish.material.side = THREE.DoubleSide;
    root.add(dish);
    const bus = new THREE.Mesh(new THREE.CylinderGeometry(s * 0.28, s * 0.28, s * 0.24, 10), goldFoil);
    bus.position.y = -s * 0.2;
    root.add(bus);
    // Long magnetometer boom + RTG boom
    const magBoom = new THREE.Mesh(new THREE.CylinderGeometry(s * 0.02, s * 0.02, s * 2.2, 6), silverMetal);
    magBoom.rotation.z = Math.PI / 2;
    magBoom.position.set(s * 1.1, -s * 0.2, 0);
    root.add(magBoom);
    const rtgBoom = new THREE.Mesh(new THREE.CylinderGeometry(s * 0.04, s * 0.04, s * 1.0, 8), darkCarbon);
    rtgBoom.rotation.z = -Math.PI / 3;
    rtgBoom.position.set(-s * 0.55, -s * 0.35, 0);
    root.add(rtgBoom);
  } else {
    // General probe / Juno / Parker / Europa Clipper / GPS
    const bus = new THREE.Mesh(new THREE.OctahedronGeometry(s * 0.32, 0), goldFoil);
    root.add(bus);
    if (obj.id === 'parker-solar-probe') {
      const heatShield = new THREE.Mesh(new THREE.CylinderGeometry(s * 0.72, s * 0.72, s * 0.09, 12), darkCarbon);
      heatShield.position.y = s * 0.36;
      root.add(heatShield);
    } else if (obj.id === 'juno') {
      for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2;
        const arm = new THREE.Mesh(new THREE.BoxGeometry(s * 1.5, s * 0.03, s * 0.34), solarBlue);
        arm.position.set(Math.cos(ang) * s * 0.9, 0, Math.sin(ang) * s * 0.9);
        arm.rotation.y = -ang;
        root.add(arm);
      }
    } else {
      for (const side of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(s * 1.25, s * 0.03, s * 0.36), solarBlue);
        wing.position.set(side * s * 0.85, 0, 0);
        root.add(wing);
      }
    }
  }

  return root;
}

export function buildCelestialVisual(obj: CelestialObject, radius: number): BuiltCelestialVisual {
  const group = new THREE.Group();
  group.name = obj.id;
  const kind = obj.visual.kind;

  // 1. THE SUN
  if (kind === 'sun') {
    const sunGeom = new THREE.SphereGeometry(radius, 48, 48);
    const sunMat = createSunPhotosphereMaterial(getSunTexture());
    const sunMesh = new THREE.Mesh(sunGeom, sunMat);
    sunMesh.userData.celestialId = obj.id;
    group.add(sunMesh);

    const coronaMat = createSunCoronaMaterial();
    const coronaPlane = new THREE.Mesh(new THREE.PlaneGeometry(radius * 6.5, radius * 6.5), coronaMat);
    coronaPlane.userData.billboardToCamera = true;
    group.add(coronaPlane);

    return {
      group,
      hitMesh: sunMesh,
      spinTarget: sunMesh,
      sunUniformMat: sunMat,
      coronaShaderMat: coronaMat,
    };
  }

  // 2. PLANETS, DWARF PLANETS, MOONS, EXOPLANETS
  if (
    kind === 'earth' ||
    kind === 'rocky_planet' ||
    kind === 'gas_giant' ||
    kind === 'ice_giant' ||
    kind === 'moon_rocky' ||
    kind === 'moon_icy' ||
    kind === 'exoplanet_world'
  ) {
    const tiltGroup = new THREE.Group();
    if (obj.physical.axialTiltDeg) {
      tiltGroup.rotation.z = THREE.MathUtils.degToRad(obj.physical.axialTiltDeg);
    }
    group.add(tiltGroup);

    const preset = obj.visual.surfacePreset ?? 'mercury';
    const maps = getPlanetMaps(preset);
    const isSaturn = obj.id === 'saturn' && obj.visual.rings;
    const saturnRingTex = isSaturn ? getSaturnRingTexture() : undefined;
    const reliefMap: Record<string, number> = {
      moon: 3.4,
      mercury: 3.2,
      mars: 2.6,
      ceres: 2.8,
      eris: 2.2,
      pluto: 2.5,
      io: 2.4,
      europa: 1.9,
      ganymede: 2.6,
      enceladus: 2.3,
      titan: 0.3,
      triton: 2.2,
      trappist1e: 1.6,
      kepler186f: 1.6,
      proxima_b: 1.6,
      '55cancri_e': 2.0,
    };

    const surfaceMat = createPlanetSurfaceMaterial({
      albedoMap: maps.albedo,
      normalMap: maps.normal,
      cloudShadowMap: maps.clouds,
      nightMap: maps.nightLights,
      specularMap: maps.specular,
      ringShadowMap: saturnRingTex,
      ringInnerRatio: obj.visual.rings?.innerRadiusRatio,
      ringOuterRatio: obj.visual.rings?.outerRadiusRatio,
      planetRadius: radius,
      atmosphereColor: obj.visual.atmosphereColor,
      atmosphereIntensity: obj.visual.atmosphereIntensity ?? 0.16,
      reliefStrength: reliefMap[preset] ?? 0.0,
      emissiveLava: preset === '55cancri_e',
    });

    const sphereGeom = new THREE.SphereGeometry(radius, 48, 48);
    if (obj.id === 'haumea') {
      sphereGeom.scale(1.35, 0.78, 1.02);
    }
    const mesh = new THREE.Mesh(sphereGeom, surfaceMat);
    mesh.userData.celestialId = obj.id;
    tiltGroup.add(mesh);

    let cloudMesh: THREE.Mesh | undefined;
    let cloudMat: THREE.ShaderMaterial | undefined;
    if (maps.clouds) {
      cloudMat = createCloudLayerMaterial(maps.clouds);
      cloudMesh = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.008, 40, 40), cloudMat);
      tiltGroup.add(cloudMesh);
    }

    let atmoMat: THREE.ShaderMaterial | undefined;
    if (obj.visual.atmosphereColor && obj.visual.atmosphereIntensity) {
      atmoMat = createAtmosphereMaterial(obj.visual.atmosphereColor, obj.visual.atmosphereIntensity);
      const atmoMesh = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.028, 36, 36), atmoMat);
      tiltGroup.add(atmoMesh);
    }

    let ringMat: THREE.ShaderMaterial | undefined;
    if (obj.visual.rings) {
      const inner = radius * obj.visual.rings.innerRadiusRatio;
      const outer = radius * obj.visual.rings.outerRadiusRatio;
      const ringGeo = new THREE.RingGeometry(inner, outer, 128, 1);
      ringMat = createPlanetaryRingMaterial(
        obj.visual.rings.color,
        obj.visual.rings.opacity,
        inner,
        outer,
        saturnRingTex
      );
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = Math.PI / 2;
      tiltGroup.add(ringMesh);
    }

    return {
      group,
      hitMesh: mesh,
      tiltGroup,
      spinTarget: mesh,
      cloudTarget: cloudMesh,
      surfaceShaderMat: surfaceMat,
      cloudShaderMat: cloudMat,
      atmoShaderMat: atmoMat,
      ringShaderMat: ringMat,
    };
  }

  // 3. ASTEROIDS & COMETS (Photographic Regolith Maps + Real Anti-Sun Comet Tail)
  if (kind === 'asteroid_mesh' || kind === 'comet_mesh') {
    const seed = obj.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    const astGeo = makeRockyAsteroidGeometry(radius, seed, obj.id);
    const astTex = getAsteroidTexture(obj.id);
    const tint =
      obj.id === 'oumuamua'
        ? 0xd67c6a
        : obj.id === 'psyche'
          ? 0xd4dce6
          : obj.id === 'bennu' || obj.id === 'ryugu'
            ? 0xcccccc
            : 0xffffff;
    const astMat = new THREE.MeshStandardMaterial({
      map: astTex,
      bumpMap: astTex,
      bumpScale: radius * 0.08,
      color: new THREE.Color(tint),
      roughness: obj.id === 'psyche' ? 0.56 : 0.9,
      metalness: obj.id === 'psyche' ? 0.62 : 0.08,
    });
    const mesh = new THREE.Mesh(astGeo, astMat);
    mesh.userData.celestialId = obj.id;
    group.add(mesh);

    let cometTailGroup: THREE.Group | undefined;
    if (kind === 'comet_mesh') {
      const coma = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: getRadialGlowTexture(),
          color: 0x99f6e4,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      coma.scale.set(radius * 6.5, radius * 6.5, 1);
      group.add(coma);

      cometTailGroup = new THREE.Group();
      // Narrow bright cyan-blue plasma/ion tail streaming straight along +Z away from Sun
      const ionGeo = new THREE.ConeGeometry(radius * 0.95, radius * 18, 20, 1, true);
      ionGeo.translate(0, radius * 9, 0);
      ionGeo.rotateX(Math.PI / 2);
      const ionMat = new THREE.MeshBasicMaterial({
        color: 0x60a5fa,
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      cometTailGroup.add(new THREE.Mesh(ionGeo, ionMat));

      // Broader slightly swept warm-white dust tail
      const dustGeo = new THREE.ConeGeometry(radius * 2.2, radius * 14, 20, 1, true);
      dustGeo.translate(0, radius * 7, 0);
      dustGeo.rotateX(Math.PI / 2);
      const dustMesh = new THREE.Mesh(
        dustGeo,
        new THREE.MeshBasicMaterial({
          color: 0xfde68a,
          transparent: true,
          opacity: 0.16,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      dustMesh.rotation.y = 0.22;
      cometTailGroup.add(dustMesh);

      group.add(cometTailGroup);
    }

    return { group, hitMesh: mesh, spinTarget: mesh, cometTailGroup };
  }

  // 4. SPACECRAFT & SATELLITES
  if (
    kind === 'spacecraft_jwst' ||
    kind === 'spacecraft_iss' ||
    kind === 'spacecraft_hubble' ||
    kind === 'spacecraft_voyager' ||
    kind === 'spacecraft_probe' ||
    kind === 'satellite_orbit'
  ) {
    const craft = buildSpacecraftAssembly(obj, radius);
    group.add(craft);

    // Invisible slightly larger pick sphere for effortless clicking
    const hitSphere = new THREE.Mesh(
      new THREE.SphereGeometry(Math.max(radius * 2.2, 0.12), 12, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitSphere.userData.celestialId = obj.id;
    group.add(hitSphere);

    return { group, hitMesh: hitSphere, spinTarget: craft };
  }

  // 5. INTERSTELLAR STARS (Convective Photospheres, Limb Darkening, Diffraction Spikes & Binaries)
  if (kind === 'star_point') {
    const tempK = obj.visual.temperatureK ?? 5800;
    const rgb = kelvinToRGB(tempK);
    const seed = obj.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) * 0.17;
    const extraUniformMats: THREE.ShaderMaterial[] = [];

    const starGeom = new THREE.SphereGeometry(radius, 48, 48);
    if (obj.id === 'vega') {
      // Vega's rapid 12.5-hour spin flattens it into an oblate spheroid
      starGeom.scale(1.12, 0.88, 1.12);
    }
    const starMat = createStellarPhotosphereMaterial({
      colorRGB: rgb,
      temperatureK: tempK,
      sunTexture: getSunTexture(),
      seed,
    });
    extraUniformMats.push(starMat);

    const starMesh = new THREE.Mesh(starGeom, starMat);
    starMesh.userData.celestialId = obj.id;
    group.add(starMesh);

    const coronaMat = createStarCoronaMaterial(rgb, tempK >= 4800 || obj.id === 'betelgeuse');
    extraUniformMats.push(coronaMat);
    const coronaPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(radius * (obj.id === 'betelgeuse' ? 5.6 : 6.4), radius * (obj.id === 'betelgeuse' ? 5.6 : 6.4)),
      coronaMat
    );
    coronaPlane.userData.billboardToCamera = true;
    group.add(coronaPlane);

    let binaryPivot: THREE.Group | undefined;
    if (obj.id === 'alpha-centauri' || obj.id === 'sirius' || obj.id === 'polaris') {
      binaryPivot = new THREE.Group();
      const compSpec =
        obj.id === 'alpha-centauri'
          ? { r: radius * 0.72, dist: radius * 2.85, temp: 5260 }
          : obj.id === 'sirius'
            ? { r: radius * 0.16, dist: radius * 2.35, temp: 25200 }
            : { r: radius * 0.24, dist: radius * 2.95, temp: 6900 };

      const compRgb = kelvinToRGB(compSpec.temp);
      const compMat = createStellarPhotosphereMaterial({
        colorRGB: compRgb,
        temperatureK: compSpec.temp,
        sunTexture: getSunTexture(),
        seed: seed + 4.3,
      });
      extraUniformMats.push(compMat);

      const compMesh = new THREE.Mesh(new THREE.SphereGeometry(compSpec.r, 32, 32), compMat);
      compMesh.position.set(compSpec.dist, compSpec.r * 0.35, 0);
      binaryPivot.add(compMesh);

      const compCoronaMat = createStarCoronaMaterial(compRgb, true);
      extraUniformMats.push(compCoronaMat);
      const compCorona = new THREE.Mesh(new THREE.PlaneGeometry(compSpec.r * 6.5, compSpec.r * 6.5), compCoronaMat);
      compCorona.position.copy(compMesh.position);
      compCorona.userData.billboardToCamera = true;
      binaryPivot.add(compCorona);

      binaryPivot.rotation.z = 0.22;
      group.add(binaryPivot);
    }

    return {
      group,
      hitMesh: starMesh,
      spinTarget: starMesh,
      binaryPivot,
      coronaShaderMat: coronaMat,
      extraUniformMats,
    };
  }

  // 6. 3D CONSTELLATIONS
  if (kind === 'constellation_group' && obj.visual.constellationData) {
    const cData = obj.visual.constellationData;
    const anchor = obj.skyCoords ? skyCoordsToScenePosition(obj.skyCoords) : [0, 0, 0];
    const linePts: THREE.Vector3[] = [];
    const starWorldPts: THREE.Vector3[] = [];

    for (const s of cData.stars) {
      const wp = skyCoordsToScenePosition({
        raDeg: s.raDeg,
        decDeg: s.decDeg,
        distanceLy: s.distanceLy,
      });
      const local = new THREE.Vector3(wp[0] - anchor[0], wp[1] - anchor[1], wp[2] - anchor[2]);
      starWorldPts.push(local);

      const [r, g, b] = kelvinToRGB(s.tempK);
      const starNode = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: getDiffractionStarTexture(),
          color: new THREE.Color(r, g, b),
          transparent: true,
          opacity: 0.96,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const magScale = Math.max(5.5, 14.5 - s.mag * 2.2);
      starNode.scale.set(magScale, magScale, 1);
      starNode.position.copy(local);
      group.add(starNode);
    }

    for (const [a, b] of cData.segments) {
      if (starWorldPts[a] && starWorldPts[b]) {
        linePts.push(starWorldPts[a], starWorldPts[b]);
      }
    }

    const lineGeo = new THREE.BufferGeometry().setFromPoints(linePts);
    const lineMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(obj.visual.color),
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const lines = new THREE.LineSegments(lineGeo, lineMat);
    lines.userData.isConstellationLine = true;
    group.add(lines);

    const hitSphere = new THREE.Mesh(
      new THREE.SphereGeometry(24, 12, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitSphere.userData.celestialId = obj.id;
    group.add(hitSphere);

    return { group, hitMesh: hitSphere };
  }

  // 7. SAGITTARIUS A* BLACK HOLE (EHT Horizon Ring, Relativistic Lensing & Orbiting S-Stars like S2)
  if (kind === 'black_hole') {
    const extraUniformMats: THREE.ShaderMaterial[] = [];
    const horizon = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 0.34, 48, 48),
      new THREE.MeshBasicMaterial({ color: 0x000000 })
    );
    horizon.userData.celestialId = obj.id;
    group.add(horizon);

    const diskGeo = new THREE.PlaneGeometry(radius * 2.9, radius * 2.9);
    const diskMat = createBlackHoleDiskMaterial(getDeepSkyTexture(obj.id));
    extraUniformMats.push(diskMat);
    const disk = new THREE.Mesh(diskGeo, diskMat);
    disk.rotation.x = Math.PI * 0.38;
    disk.rotation.y = 0.25;
    group.add(disk);

    const einsteinMat = createBlackHoleEinsteinRingMaterial();
    extraUniformMats.push(einsteinMat);
    const einsteinPlane = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2.85, radius * 2.85), einsteinMat);
    einsteinPlane.userData.billboardToCamera = true;
    group.add(einsteinPlane);

    // Orbiting S-stars (Star S2 & inner galactic center stars whipping around the black hole)
    const sStarPivot = new THREE.Group();
    sStarPivot.rotation.set(0.45, 0.2, 0.65);
    const s2 = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getDiffractionStarTexture(),
        color: 0xdbeafe,
        transparent: true,
        opacity: 0.98,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    s2.scale.set(radius * 0.34, radius * 0.34, 1);
    s2.position.set(radius * 1.15, radius * 0.18, radius * 0.42);
    sStarPivot.add(s2);

    const s62 = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getPinpointStarTexture(),
        color: 0xfef3c7,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    s62.scale.set(radius * 0.22, radius * 0.22, 1);
    s62.position.set(-radius * 0.92, -radius * 0.24, -radius * 0.68);
    sStarPivot.add(s62);
    group.add(sStarPivot);

    return {
      group,
      hitMesh: horizon,
      blackHoleShaderMat: diskMat,
      binaryPivot: sStarPivot,
      binarySpinRate: 0.55,
      extraUniformMats,
    };
  }

  // 8. PHOTO-ACCURATE GALAXIES & NEBULAE (Hubble Imagery + Real Physical Motion)
  if (kind === 'galaxy' || kind === 'nebula') {
    const deepTex = getDeepSkyTexture(obj.id);
    if (deepTex) {
      const extraUniformMats: THREE.ShaderMaterial[] = [];

      if (kind === 'nebula') {
        const nebulaMode = obj.id === 'crab-nebula' ? 'crab' : 'orion';
        const nebulaMat = createNebulaPhotoShaderMaterial(deepTex, 0.98, nebulaMode);
        extraUniformMats.push(nebulaMat);
        const photoPlane = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2.35, radius * 2.35), nebulaMat);
        photoPlane.userData.billboardToCamera = true;
        group.add(photoPlane);

        // Foreground & interior 3D star cluster (Trapezium OB stars in Orion / Crab Pulsar + twin jets)
        const clusterCount = 120;
        const positions = new Float32Array(clusterCount * 3);
        const colors = new Float32Array(clusterCount * 3);
        let seed = obj.id === 'orion-nebula' ? 4201 : 1054;
        const rand = () => {
          seed = (seed * 1664525 + 1013904223) % 4294967296;
          return seed / 4294967296;
        };
        for (let i = 0; i < clusterCount; i++) {
          const r = Math.pow(rand(), 1.4) * radius * 0.95;
          const th = rand() * Math.PI * 2;
          const ph = Math.acos(2 * rand() - 1);
          positions[i * 3] = r * Math.sin(ph) * Math.cos(th);
          positions[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th);
          positions[i * 3 + 2] = r * Math.cos(ph);
          const hot = i < 16;
          colors[i * 3] = hot ? 0.88 : 1.0;
          colors[i * 3 + 1] = hot ? 0.94 : 0.86 + rand() * 0.14;
          colors[i * 3 + 2] = 1.0;
        }
        const clGeo = new THREE.BufferGeometry();
        clGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        clGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        const clusterPoints = new THREE.Points(
          clGeo,
          new THREE.PointsMaterial({
            size: 0.72,
            map: getPinpointStarTexture(),
            vertexColors: true,
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        group.add(clusterPoints);

        let pulsarPivot: THREE.Group | undefined;
        if (nebulaMode === 'crab') {
          // Spinning central Crab Pulsar neutron star & twin synchrotron polar jets
          pulsarPivot = new THREE.Group();
          pulsarPivot.rotation.set(0.35, 0.0, 0.65);
          const pulsarCore = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: getDiffractionStarTexture(),
              color: 0xa5f3fc,
              transparent: true,
              opacity: 0.95,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          );
          pulsarCore.scale.set(radius * 0.36, radius * 0.36, 1);
          pulsarPivot.add(pulsarCore);

          const jetGeo = new THREE.ConeGeometry(radius * 0.055, radius * 0.72, 12, 1, true);
          const jetMat = new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.28,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            depthWrite: false,
          });
          const jetNorth = new THREE.Mesh(jetGeo, jetMat);
          jetNorth.position.y = radius * 0.36;
          jetNorth.rotation.x = Math.PI;
          pulsarPivot.add(jetNorth);

          const jetSouth = new THREE.Mesh(jetGeo, jetMat);
          jetSouth.position.y = -radius * 0.36;
          pulsarPivot.add(jetSouth);
          group.add(pulsarPivot);
        }

        const hitSphere = new THREE.Mesh(
          new THREE.SphereGeometry(radius * 0.95, 16, 16),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        hitSphere.userData.celestialId = obj.id;
        group.add(hitSphere);

        return {
          group,
          hitMesh: hitSphere,
          binaryPivot: pulsarPivot ?? clusterPoints,
          binarySpinRate: nebulaMode === 'crab' ? 1.8 : 0.025,
          extraUniformMats,
        };
      } else {
        // Real Andromeda (M31) 3D tilted spiral galactic plane + warm 3D central bulge + differentially rotating spiral stars
        const diskGroup = new THREE.Group();
        const galaxyMat = createGalaxyDiskShaderMaterial(deepTex);
        extraUniformMats.push(galaxyMat);
        const diskPlane = new THREE.Mesh(
          new THREE.PlaneGeometry(radius * 2.85, radius * 1.92),
          galaxyMat
        );
        diskGroup.add(diskPlane);

        const bulge = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: getRadialGlowTexture(),
            color: 0xffe4b5,
            transparent: true,
            opacity: 0.42,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        bulge.scale.set(radius * 0.9, radius * 0.55, 1);
        diskGroup.add(bulge);

        // Tilted 3D spiral star-stream plane aligned to Andromeda's 77° inclination so stars revolve around the core
        const spiralPlaneContainer = new THREE.Group();
        spiralPlaneContainer.rotation.set(Math.PI * 0.41, 0.0, -0.58);
        const armCount = 900;
        const armPos = new Float32Array(armCount * 3);
        const armCol = new Float32Array(armCount * 3);
        let gSeed = 2241;
        const gRand = () => {
          gSeed = (gSeed * 1664525 + 1013904223) % 4294967296;
          return gSeed / 4294967296;
        };
        for (let i = 0; i < armCount; i++) {
          const arm = i % 2;
          const r = (0.14 + Math.pow(gRand(), 1.1) * 0.95) * radius * 1.25;
          const spin = r * 0.14 + arm * Math.PI + (gRand() - 0.5) * 0.55;
          armPos[i * 3] = Math.cos(spin) * r;
          armPos[i * 3 + 1] = Math.sin(spin) * r;
          armPos[i * 3 + 2] = (gRand() - 0.5) * radius * 0.05;
          const coreMix = Math.max(0, 1 - r / (radius * 0.8));
          armCol[i * 3] = 0.85 + coreMix * 0.15;
          armCol[i * 3 + 1] = 0.82 + coreMix * 0.12;
          armCol[i * 3 + 2] = 0.98 - coreMix * 0.18;
        }
        const spiralGeo = new THREE.BufferGeometry();
        spiralGeo.setAttribute('position', new THREE.BufferAttribute(armPos, 3));
        spiralGeo.setAttribute('color', new THREE.BufferAttribute(armCol, 3));
        const spiralStars = new THREE.Points(
          spiralGeo,
          new THREE.PointsMaterial({
            size: 0.78,
            map: getPinpointStarTexture(),
            vertexColors: true,
            transparent: true,
            opacity: 0.65,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        spiralPlaneContainer.add(spiralStars);
        diskGroup.add(spiralPlaneContainer);

        diskGroup.rotation.set(0.32, 0.14, -0.38);
        group.add(diskGroup);

        const hitSphere = new THREE.Mesh(
          new THREE.SphereGeometry(radius * 0.95, 16, 16),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        hitSphere.userData.celestialId = obj.id;
        group.add(hitSphere);

        return {
          group,
          hitMesh: hitSphere,
          zSpinTarget: spiralStars,
          zSpinRate: 0.045,
          extraUniformMats,
        };
      }
    }

    const count = kind === 'galaxy' ? 2800 : 1200;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const c1 = new THREE.Color(obj.visual.color);
    const c2 = new THREE.Color(obj.visual.secondaryColor ?? '#60a5fa');

    let seed = kind === 'galaxy' ? 7711 : 3329;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (let i = 0; i < count; i++) {
      if (kind === 'galaxy') {
        const arm = i % 2;
        const r = Math.pow(rand(), 1.35) * radius * 2.2;
        const spin = r * 0.22 + arm * Math.PI;
        const scatter = (rand() - 0.5) * (0.4 + r * 0.14);
        const angle = spin + scatter;
        positions[i * 3] = Math.cos(angle) * r;
        positions[i * 3 + 1] = (rand() - 0.5) * radius * 0.18 * Math.exp(-r / (radius * 0.9));
        positions[i * 3 + 2] = Math.sin(angle) * r;

        const mixT = Math.min(1, r / (radius * 1.4));
        const col = c1.clone().lerp(c2, mixT);
        colors[i * 3] = col.r;
        colors[i * 3 + 1] = col.g;
        colors[i * 3 + 2] = col.b;
      } else {
        const theta = rand() * Math.PI * 2;
        const phi = Math.acos(2 * rand() - 1);
        const r = Math.pow(rand(), 0.7) * radius * 1.4;
        positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta) * 0.72;
        positions[i * 3 + 2] = r * Math.cos(phi);
        const col = c1.clone().lerp(c2, rand());
        colors[i * 3] = col.r;
        colors[i * 3 + 1] = col.g;
        colors[i * 3 + 2] = col.b;
      }
    }

    const ptGeo = new THREE.BufferGeometry();
    ptGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    ptGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const pts = new THREE.Points(
      ptGeo,
      new THREE.PointsMaterial({
        size: kind === 'galaxy' ? 1.85 : 3.4,
        map: getRadialGlowTexture(),
        vertexColors: true,
        transparent: true,
        opacity: kind === 'galaxy' ? 0.85 : 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    if (kind === 'galaxy') {
      pts.rotation.x = 0.65;
      pts.rotation.z = 0.42;
    }
    group.add(pts);

    const hitSphere = new THREE.Mesh(
      new THREE.SphereGeometry(radius * 1.1, 16, 16),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitSphere.userData.celestialId = obj.id;
    group.add(hitSphere);

    return { group, hitMesh: hitSphere, spinTarget: kind === 'galaxy' ? pts : undefined };
  }

  // Fallback sphere
  const fallback = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 24, 24),
    new THREE.MeshStandardMaterial({ color: obj.visual.color })
  );
  fallback.userData.celestialId = obj.id;
  group.add(fallback);
  return { group, hitMesh: fallback };
}
