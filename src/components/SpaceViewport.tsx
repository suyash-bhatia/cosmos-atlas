import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { CATALOG_MAP, CATEGORY_META, COSMOS_CATALOG } from '../data/cosmosCatalog';
import { BRIGHT_CATALOG_STARS, generateGalacticStarfield } from '../data/starCatalog';
import { buildCelestialVisual, type BuiltCelestialVisual } from '../engine/objectBuilders';
import { getMilkyWayTexture } from '../engine/proceduralTextures';
import type { CelestialObject, ObserverLocation, SimulationScaleMode } from '../types/cosmos';
import {
  AU_TO_TRUE_UNITS,
  auToObservatoryRadius,
  computeObjectWorldPosition,
  getVisualRadius,
  horizontalToSceneDirection,
  kelvinToRGB,
  sampleOrbitCurve,
  sceneDirectionToHorizontal,
  skyCoordsToDirection,
  skyCoordsToScenePosition,
} from '../utils/astronomy';
import type { SkyAimState } from './SkyCompassHud';

export interface LayerToggles {
  orbits: boolean;
  constellations: boolean;
  spacecraft: boolean;
  labels: boolean;
}

interface SpaceViewportProps {
  selectedId: string;
  onSelectObject: (id: string) => void;
  flyTrigger: number;
  simEpochReset: { ms: number; seq: number };
  timeSpeedDaysPerSec: number;
  isPlaying: boolean;
  clockSpanRef: React.RefObject<HTMLSpanElement | null>;
  scaleMode: SimulationScaleMode;
  layers: LayerToggles;
  observerLocation: ObserverLocation | null;
  skyViewActive: boolean;
  skyPreviewOffsetHours: number;
  sensorActive?: boolean;
  sensorAim?: SkyAimState | null;
  onSkyAimChange?: (aim: SkyAimState) => void;
}

interface ProjectedLabel {
  id: string;
  name: string;
  x: number;
  y: number;
  color: string;
  isSelected: boolean;
  categoryLabel: string;
  isCompass?: boolean;
}

function getIdealCameraDistance(obj: CelestialObject, scaleMode: SimulationScaleMode): number {
  const r = getVisualRadius(obj, scaleMode);
  if (obj.category === 'constellation') return 880;
  if (obj.category === 'deep_sky') return Math.max(45, r * 3.6);
  if (obj.category === 'star' && obj.id !== 'sun') return Math.max(11, r * 5.2);
  if (obj.id === 'sun') return r * 5.5;
  if (obj.visual.rings) return r * 6.8;
  if (obj.category === 'satellite' || obj.category === 'spacecraft') {
    return Math.max(0.22, r * 5.5);
  }
  return Math.max(0.32, r * 5.6);
}

export const SpaceViewport: React.FC<SpaceViewportProps> = React.memo(({
  selectedId,
  onSelectObject,
  flyTrigger,
  simEpochReset,
  timeSpeedDaysPerSec,
  isPlaying,
  clockSpanRef,
  scaleMode,
  layers,
  observerLocation,
  skyViewActive,
  skyPreviewOffsetHours,
  sensorActive,
  sensorAim,
  onSkyAimChange,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [labels, setLabels] = useState<ProjectedLabel[]>([]);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const hoveredIdRef = useRef<string | null>(null);
  hoveredIdRef.current = hoveredId;
  const hadLabelsRef = useRef<boolean>(false);

  const propsRef = useRef({
    selectedId,
    timeSpeedDaysPerSec,
    isPlaying,
    clockSpanRef,
    scaleMode,
    layers,
    observerLocation,
    skyViewActive,
    skyPreviewOffsetHours,
    sensorActive,
    sensorAim,
    onSkyAimChange,
    onSelectObject,
  });
  propsRef.current = {
    selectedId,
    timeSpeedDaysPerSec,
    isPlaying,
    clockSpanRef,
    scaleMode,
    layers,
    observerLocation,
    skyViewActive,
    skyPreviewOffsetHours,
    sensorActive,
    sensorAim,
    onSkyAimChange,
    onSelectObject,
  };

  const simJdRef = useRef<number>(simEpochReset.ms / 86_400_000 + 2440587.5);
  useEffect(() => {
    simJdRef.current = simEpochReset.ms / 86_400_000 + 2440587.5;
  }, [simEpochReset.seq, simEpochReset.ms]);

  const flyStateRef = useRef<{
    active: boolean;
    progress: number;
    startOrigin: [number, number, number];
    startCamOffset: THREE.Vector3;
    targetCamOffset: THREE.Vector3;
    targetId: string;
  }>({
    active: false,
    progress: 1,
    startOrigin: [0, 0, 0],
    startCamOffset: new THREE.Vector3(1.1, 0.5, 2.2),
    targetCamOffset: new THREE.Vector3(1.1, 0.5, 2.2),
    targetId: selectedId,
  });

  const originWorldRef = useRef<[number, number, number]>([0, 0, 0]);
  const rebuildMeshesRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const targetObj = CATALOG_MAP.get(selectedId);
    if (!targetObj) return;

    if (skyViewActive && observerLocation) {
      let lookDir = new THREE.Vector3(0.4, 0.4, 0.8).normalize();
      if (targetObj.skyCoords) {
        const d = skyCoordsToDirection(targetObj.skyCoords.raDeg, targetObj.skyCoords.decDeg);
        lookDir.set(d[0], d[1], d[2]).normalize();
      } else {
        const skyJd = simJdRef.current + skyPreviewOffsetHours / 24;
        const d = horizontalToSceneDirection(180, 22, observerLocation.latDeg, observerLocation.lonDeg, skyJd);
        lookDir.set(d[0], d[1], d[2]).normalize();
      }
      // Look outward from behind origin (0,0,0) toward +lookDir in sky dome mode
      flyStateRef.current = {
        active: true,
        progress: 0,
        startOrigin: [...originWorldRef.current],
        startCamOffset: flyStateRef.current.startCamOffset.clone(),
        targetCamOffset: lookDir.multiplyScalar(-2.0),
        targetId: selectedId,
      };
      return;
    }

    const idealDist = getIdealCameraDistance(targetObj, scaleMode);
    // Angle camera onto the sunlit crescent/terminator side based on current Sun-to-target vector
    const jd = simJdRef.current;
    const targetWp = computeObjectWorldPosition(targetObj, CATALOG_MAP, jd, scaleMode);
    let dir: THREE.Vector3;
    if (!targetObj.skyCoords && targetObj.id !== 'sun') {
      const toSun = new THREE.Vector3(-targetWp[0], -targetWp[1], -targetWp[2]).normalize();
      const side = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), toSun).normalize();
      // Place camera ~55 deg off the Sun-object line so you see sunlit continents + crisp night terminator + city lights!
      dir = toSun.multiplyScalar(0.62).add(side.multiplyScalar(0.75)).add(new THREE.Vector3(0, 0.24, 0)).normalize();
    } else {
      dir = new THREE.Vector3(0.55, 0.28, 0.78).normalize();
    }
    flyStateRef.current = {
      active: true,
      progress: 0,
      startOrigin: [...originWorldRef.current],
      startCamOffset: flyStateRef.current.startCamOffset.clone(),
      targetCamOffset: dir.multiplyScalar(idealDist),
      targetId: selectedId,
    };
  }, [selectedId, flyTrigger, scaleMode, skyViewActive, observerLocation, skyPreviewOffsetHours]);

  useEffect(() => {
    rebuildMeshesRef.current?.();
  }, [scaleMode]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000103);

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.002, 35000);
    camera.position.set(1.5, 0.65, 2.75);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      logarithmicDepthBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    container.appendChild(renderer.domElement);

    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(width * 0.5)), Math.max(1, Math.floor(height * 0.5))),
      0.32,
      0.26,
      0.94
    );
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.065;
    controls.minDistance = 0.04;
    controls.maxDistance = 9500;
    controls.zoomSpeed = 1.1;

    // Balanced solar point light + crisp orbital hemisphere light for PBR spacecraft/asteroids
    const sunLight = new THREE.PointLight(0xfff7ea, 1.9, 0, 0);
    scene.add(sunLight);
    const ambientFill = new THREE.AmbientLight(0x262626, 0.25);
    scene.add(ambientFill);
    const hemiFill = new THREE.HemisphereLight(0xd4d4d8, 0x09090b, 0.34);
    scene.add(hemiFill);

    // Subtle photographic Milky Way sky (neutral black-space attenuation)
    const skyMat = new THREE.MeshBasicMaterial({
      map: getMilkyWayTexture(),
      color: new THREE.Color(0x18181b),
      side: THREE.BackSide,
      depthWrite: false,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(18000, 64, 48), skyMat);
    skyDome.rotation.set(0.46, 0.85, 1.08);
    scene.add(skyDome);

    // Crisp Pinpoint Starfield (White & Natural Stellar Dots across Deep Space)
    const bgStarsGroup = new THREE.Group();
    scene.add(bgStarsGroup);
    {
      const allBg = [...BRIGHT_CATALOG_STARS, ...generateGalacticStarfield(5200)];
      const positions = new Float32Array(allBg.length * 3);
      const colors = new Float32Array(allBg.length * 3);
      const sizes = new Float32Array(allBg.length);
      const alphas = new Float32Array(allBg.length);

      for (let i = 0; i < allBg.length; i++) {
        const st = allBg[i];
        // Place background stars on the far celestial sphere so they stay behind every scene object
        const p = skyCoordsToScenePosition({
          raDeg: st.raDeg,
          decDeg: st.decDeg,
          distanceLy: Math.max(40, st.distanceLy),
        });
        const len = Math.hypot(p[0], p[1], p[2]) || 1;
        const sphereR = 13500 + (i % 97) * 28;
        positions[i * 3] = (p[0] / len) * sphereR;
        positions[i * 3 + 1] = (p[1] / len) * sphereR;
        positions[i * 3 + 2] = (p[2] / len) * sphereR;

        // Blend toward clean white so stars read as crisp white dots with subtle spectral character
        const [kr, kg, kb] = kelvinToRGB(st.tempK);
        const r = 0.72 + kr * 0.28;
        const g = 0.74 + kg * 0.26;
        const b = 0.76 + kb * 0.24;
        colors[i * 3] = r;
        colors[i * 3 + 1] = g;
        colors[i * 3 + 2] = b;

        const normMag = Math.max(0, Math.min(1, (6.8 - st.mag) / 8.2));
        sizes[i] = 1.65 + normMag * 2.8;
        alphas[i] = 0.42 + normMag * 0.56;
      }

      const starGeo = new THREE.BufferGeometry();
      starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      starGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
      starGeo.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));

      const starMat = new THREE.ShaderMaterial({
        uniforms: {
          uPixelRatio: { value: renderer.getPixelRatio() },
        },
        vertexShader: `
          attribute float aSize;
          attribute float aAlpha;
          varying vec3 vColor;
          varying float vAlpha;
          uniform float uPixelRatio;
          void main() {
            vColor = color;
            vAlpha = aAlpha;
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * mvPosition;
            gl_PointSize = aSize * uPixelRatio;
          }
        `,
        fragmentShader: `
          varying vec3 vColor;
          varying float vAlpha;
          void main() {
            float d = length(gl_PointCoord - vec2(0.5));
            if (d > 0.5) discard;
            float core = smoothstep(0.5, 0.16, d);
            gl_FragColor = vec4(vColor, vAlpha * core);
          }
        `,
        vertexColors: true,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      bgStarsGroup.add(new THREE.Points(starGeo, starMat));
    }

    const objectsGroup = new THREE.Group();
    scene.add(objectsGroup);
    const orbitsGroup = new THREE.Group();
    scene.add(orbitsGroup);

    // 3D Local Horizon Compass Ring & Zenith/Meridian arcs (shown in My Sky 3D View)
    const horizonSkyGroup = new THREE.Group();
    horizonSkyGroup.visible = false;
    scene.add(horizonSkyGroup);
    const HORIZON_RING_SEGMENTS = 128;
    const horizonRingPos = new Float32Array((HORIZON_RING_SEGMENTS + 1) * 3);
    const horizonRingGeo = new THREE.BufferGeometry();
    horizonRingGeo.setAttribute('position', new THREE.BufferAttribute(horizonRingPos, 3));
    horizonSkyGroup.add(
      new THREE.Line(
        horizonRingGeo,
        new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 })
      )
    );
    const alt30Pos = new Float32Array((HORIZON_RING_SEGMENTS + 1) * 3);
    const alt30Geo = new THREE.BufferGeometry();
    alt30Geo.setAttribute('position', new THREE.BufferAttribute(alt30Pos, 3));
    horizonSkyGroup.add(
      new THREE.Line(
        alt30Geo,
        new THREE.LineBasicMaterial({ color: 0xd4d4d8, transparent: true, opacity: 0.16 })
      )
    );
    const nsArcPos = new Float32Array((HORIZON_RING_SEGMENTS + 1) * 3);
    const nsArcGeo = new THREE.BufferGeometry();
    nsArcGeo.setAttribute('position', new THREE.BufferAttribute(nsArcPos, 3));
    horizonSkyGroup.add(
      new THREE.Line(
        nsArcGeo,
        new THREE.LineBasicMaterial({ color: 0xa1a1aa, transparent: true, opacity: 0.16 })
      )
    );
    const ewArcPos = new Float32Array((HORIZON_RING_SEGMENTS + 1) * 3);
    const ewArcGeo = new THREE.BufferGeometry();
    ewArcGeo.setAttribute('position', new THREE.BufferAttribute(ewArcPos, 3));
    horizonSkyGroup.add(
      new THREE.Line(
        ewArcGeo,
        new THREE.LineBasicMaterial({ color: 0xa1a1aa, transparent: true, opacity: 0.16 })
      )
    );
    let lastHorizonSig = '';

    const visualMap = new Map<string, BuiltCelestialVisual>();
    const orbitLineMap = new Map<string, THREE.Line>();
    const hitMeshes: THREE.Object3D[] = [];

    const rebuildSceneObjects = () => {
      const mode = propsRef.current.scaleMode;

      while (objectsGroup.children.length > 0) objectsGroup.remove(objectsGroup.children[0]);
      while (orbitsGroup.children.length > 0) orbitsGroup.remove(orbitsGroup.children[0]);
      visualMap.clear();
      orbitLineMap.clear();
      hitMeshes.length = 0;

      for (const obj of COSMOS_CATALOG) {
        const radius = getVisualRadius(obj, mode);
        const built = buildCelestialVisual(obj, radius);
        visualMap.set(obj.id, built);
        objectsGroup.add(built.group);
        hitMeshes.push(built.hitMesh);

        if (obj.orbit) {
          let rOrbit: number;
          if (obj.orbit.isPlanetocentric && obj.parentId) {
            const parent = CATALOG_MAP.get(obj.parentId);
            rOrbit =
              mode === 'true_scale'
                ? obj.orbit.semiMajorAxis * (AU_TO_TRUE_UNITS / 149_597_870.7)
                : obj.orbit.observatoryRadius ?? (parent ? parent.visual.observatorySize * 2.2 : 2);
          } else {
            rOrbit =
              mode === 'true_scale'
                ? obj.orbit.semiMajorAxis * AU_TO_TRUE_UNITS
                : obj.orbit.observatoryRadius ?? auToObservatoryRadius(obj.orbit.semiMajorAxis);
          }

          const pts = sampleOrbitCurve(obj.orbit, rOrbit, 180).map(
            (p) => new THREE.Vector3(p[0], p[1], p[2])
          );
          const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
          const lineMat = new THREE.LineBasicMaterial({
            color: new THREE.Color(obj.orbit.orbitColor ?? '#475569'),
            transparent: true,
            opacity: 0.25,
          });
          const line = new THREE.Line(lineGeo, lineMat);
          line.userData.celestialId = obj.id;
          line.userData.parentId = obj.parentId;
          orbitsGroup.add(line);
          orbitLineMap.set(obj.id, line);
        }
      }
    };

    rebuildMeshesRef.current = rebuildSceneObjects;
    rebuildSceneObjects();

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    let isPointerDown = false;
    let lastHoverRaycastMs = 0;

    const onPointerDown = (e: PointerEvent) => {
      isPointerDown = true;
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isPointerDown) return;
      const nowMs = performance.now();
      if (nowMs - lastHoverRaycastMs < 48) return;
      lastHoverRaycastMs = nowMs;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      const id = hits.length > 0 ? (hits[0].object.userData.celestialId as string) : null;
      if (id !== hoveredIdRef.current) {
        setHoveredId(id);
        renderer.domElement.style.cursor = id ? 'pointer' : 'grab';
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      isPointerDown = false;
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      if (hits.length > 0) {
        const id = hits[0].object.userData.celestialId as string;
        if (id) propsRef.current.onSelectObject(id);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer.setSize(w, h);
      bloomPass.resolution.set(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
    };
    window.addEventListener('resize', onResize);

    let rafId = 0;
    let lastTime = performance.now();
    let labelFrameCounter = 0;
    let lastClockUpdateMs = 0;
    let lastSkyAimUpdateMs = 0;
    let lastReportedAz = -999;
    let lastReportedAlt = -999;
    const posCache = new Map<string, [number, number, number]>();
    const tempVec = new THREE.Vector3();
    const sunRelative = new THREE.Vector3();
    const camToSun = new THREE.Vector3();
    const camLookDir = new THREE.Vector3();
    const toSunVec = new THREE.Vector3();
    const antiSunVec = new THREE.Vector3();
    const tailTargetVec = new THREE.Vector3();
    const tempWorldQ = new THREE.Quaternion();
    const flyStartDir = new THREE.Vector3();
    const flyTargetDir = new THREE.Vector3();
    const flyCurDir = new THREE.Vector3();

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const elapsedSec = now * 0.001;

      const {
        selectedId: curSelectedId,
        timeSpeedDaysPerSec: speedDays,
        isPlaying: playing,
        scaleMode: mode,
        layers: curLayers,
        clockSpanRef: clockRef,
        observerLocation: curObserver,
        skyViewActive: inSkyView,
        skyPreviewOffsetHours: skyOffsetHrs,
        sensorActive: curSensorActive,
        sensorAim: curSensorAim,
        onSkyAimChange: skyAimCb,
      } = propsRef.current;

      const isLocalSkyMode = Boolean(inSkyView && curObserver);
      if (isLocalSkyMode) {
        if (Math.abs(camera.fov - 46) > 0.1) {
          camera.fov += (46 - camera.fov) * 0.12;
          camera.updateProjectionMatrix();
        }
        controls.rotateSpeed = -0.45;
        controls.minDistance = 0.6;
        controls.maxDistance = 4.2;
      } else {
        if (Math.abs(camera.fov - 34) > 0.1) {
          camera.fov += (34 - camera.fov) * 0.12;
          camera.updateProjectionMatrix();
        }
        controls.rotateSpeed = 1.0;
        controls.minDistance = 0.04;
        controls.maxDistance = 9500;
      }

      if (playing) {
        simJdRef.current += speedDays * dt;
      }
      if (now - lastClockUpdateMs > 220 && clockRef.current) {
        lastClockUpdateMs = now;
        const ms = (simJdRef.current - 2440587.5) * 86_400_000;
        clockRef.current.textContent = new Date(ms).toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
      }

      const jd = simJdRef.current;
      posCache.clear();

      for (const obj of COSMOS_CATALOG) {
        computeObjectWorldPosition(obj, CATALOG_MAP, jd, mode, posCache);
      }

      const targetPos: [number, number, number] = isLocalSkyMode
        ? [0, 0, 0]
        : (posCache.get(curSelectedId) ?? [0, 0, 0]);
      const fly = flyStateRef.current;

      if (fly.active) {
        if (fly.progress === 0) {
          fly.startCamOffset.copy(camera.position);
        }
        fly.progress = Math.min(1, fly.progress + dt * 0.88);
        const tRaw = fly.progress;
        // C2 quintic smootherstep for silky zero-jerk cinematic transitions
        const ease = tRaw * tRaw * tRaw * (tRaw * (tRaw * 6 - 15) + 10);

        originWorldRef.current = [
          fly.startOrigin[0] + (targetPos[0] - fly.startOrigin[0]) * ease,
          fly.startOrigin[1] + (targetPos[1] - fly.startOrigin[1]) * ease,
          fly.startOrigin[2] + (targetPos[2] - fly.startOrigin[2]) * ease,
        ];

        // Spherical direction + log-radius interpolation prevents sudden zoom plunges
        const d0 = Math.max(0.05, fly.startCamOffset.length());
        const d1 = Math.max(0.05, fly.targetCamOffset.length());
        const curRadius = Math.exp(Math.log(d0) * (1 - ease) + Math.log(d1) * ease);
        flyStartDir.copy(fly.startCamOffset).divideScalar(d0);
        flyTargetDir.copy(fly.targetCamOffset).divideScalar(d1);
        flyCurDir.copy(flyStartDir).lerp(flyTargetDir, ease);
        if (flyCurDir.lengthSq() < 1e-6) {
          flyCurDir.set(0, 1, 0);
        } else {
          flyCurDir.normalize();
        }
        camera.position.copy(flyCurDir).multiplyScalar(curRadius);
        camera.lookAt(0, 0, 0);

        if (fly.progress >= 1) {
          fly.active = false;
          controls.target.set(0, 0, 0);
          controls.update();
        }
      } else {
        originWorldRef.current = [targetPos[0], targetPos[1], targetPos[2]];
        if (isLocalSkyMode && curObserver && curSensorActive && curSensorAim) {
          const sJd = jd + skyOffsetHrs / 24;
          const sd = horizontalToSceneDirection(
            curSensorAim.azimuthDeg,
            curSensorAim.altitudeDeg,
            curObserver.latDeg,
            curObserver.lonDeg,
            sJd
          );
          camera.position.set(-sd[0] * 2.0, -sd[1] * 2.0, -sd[2] * 2.0);
          camera.lookAt(0, 0, 0);
        } else {
          controls.update();
        }
      }

      const [ox, oy, oz] = originWorldRef.current;

      // Update 3D Horizon Compass Ring in My Sky 3D mode
      horizonSkyGroup.visible = isLocalSkyMode;
      const skyJd = jd + skyOffsetHrs / 24;
      if (isLocalSkyMode && curObserver) {
        horizonSkyGroup.position.set(-ox, -oy, -oz);
        const hSig = `${curObserver.latDeg.toFixed(3)}_${curObserver.lonDeg.toFixed(3)}_${Math.floor(skyJd * 1440)}`;
        if (hSig !== lastHorizonSig) {
          lastHorizonSig = hSig;
          const ringR = 1850;
          for (let i = 0; i <= HORIZON_RING_SEGMENTS; i++) {
            const az = (i / HORIZON_RING_SEGMENTS) * 360;
            const p0 = horizontalToSceneDirection(az, 0, curObserver.latDeg, curObserver.lonDeg, skyJd);
            horizonRingPos[i * 3] = p0[0] * ringR;
            horizonRingPos[i * 3 + 1] = p0[1] * ringR;
            horizonRingPos[i * 3 + 2] = p0[2] * ringR;

            const p30 = horizontalToSceneDirection(az, 30, curObserver.latDeg, curObserver.lonDeg, skyJd);
            alt30Pos[i * 3] = p30[0] * ringR;
            alt30Pos[i * 3 + 1] = p30[1] * ringR;
            alt30Pos[i * 3 + 2] = p30[2] * ringR;

            const arcAlt = (i / HORIZON_RING_SEGMENTS) * 180;
            const pNS = horizontalToSceneDirection(
              arcAlt <= 90 ? 0 : 180,
              arcAlt <= 90 ? arcAlt : 180 - arcAlt,
              curObserver.latDeg,
              curObserver.lonDeg,
              skyJd
            );
            nsArcPos[i * 3] = pNS[0] * ringR;
            nsArcPos[i * 3 + 1] = pNS[1] * ringR;
            nsArcPos[i * 3 + 2] = pNS[2] * ringR;

            const pEW = horizontalToSceneDirection(
              arcAlt <= 90 ? 90 : 270,
              arcAlt <= 90 ? arcAlt : 180 - arcAlt,
              curObserver.latDeg,
              curObserver.lonDeg,
              skyJd
            );
            ewArcPos[i * 3] = pEW[0] * ringR;
            ewArcPos[i * 3 + 1] = pEW[1] * ringR;
            ewArcPos[i * 3 + 2] = pEW[2] * ringR;
          }
          horizonRingGeo.attributes.position.needsUpdate = true;
          alt30Geo.attributes.position.needsUpdate = true;
          nsArcGeo.attributes.position.needsUpdate = true;
          ewArcGeo.attributes.position.needsUpdate = true;
        }
      }
      sunRelative.set(-ox, -oy, -oz);
      sunLight.position.copy(sunRelative);

      skyDome.position.copy(camera.position);
      bgStarsGroup.position.copy(camera.position);

      camToSun.copy(sunRelative).sub(camera.position);
      const sunDist = Math.max(1, camToSun.length());
      camera.getWorldDirection(camLookDir);
      if (isLocalSkyMode && curObserver && skyAimCb && now - lastSkyAimUpdateMs > 65) {
        lastSkyAimUpdateMs = now;
        const aim = sceneDirectionToHorizontal(
          [camLookDir.x, camLookDir.y, camLookDir.z],
          curObserver.latDeg,
          curObserver.lonDeg,
          skyJd
        );
        if (
          Math.abs(aim.azimuthDeg - lastReportedAz) > 0.35 ||
          Math.abs(aim.altitudeDeg - lastReportedAlt) > 0.35
        ) {
          lastReportedAz = aim.azimuthDeg;
          lastReportedAlt = aim.altitudeDeg;
          skyAimCb({ azimuthDeg: aim.azimuthDeg, altitudeDeg: aim.altitudeDeg });
        }
      }
      const sunAlignment = Math.max(0, camLookDir.dot(camToSun.normalize()));
      const glare = Math.pow(sunAlignment, 6) * Math.min(1, 24 / sunDist);
      bloomPass.strength = isLocalSkyMode ? 0.24 : 0.34 + glare * 0.32;

      for (const obj of COSMOS_CATALOG) {
        const built = visualMap.get(obj.id);
        const wp = posCache.get(obj.id);
        if (!built || !wp) continue;

        const rx = wp[0] - ox;
        const ry = wp[1] - oy;
        const rz = wp[2] - oz;
        built.group.position.set(rx, ry, rz);

        // In Local Sky View, show constellations + distant stars + deep sky cleanly (hide Solar System & Sun at origin)
        if (isLocalSkyMode) {
          built.group.visible =
            obj.category === 'constellation' ||
            (obj.category === 'star' && obj.id !== 'sun') ||
            obj.category === 'deep_sky';
        } else if (obj.category === 'constellation') {
          built.group.visible = curLayers.constellations || obj.id === curSelectedId;
        } else if (obj.category === 'satellite' || obj.category === 'spacecraft') {
          built.group.visible = curLayers.spacecraft || obj.id === curSelectedId;
        } else {
          built.group.visible = true;
        }

        if (built.spinTarget) {
          const rotSpeed = obj.physical.rotationHours
            ? (24 / obj.physical.rotationHours) * 0.25
            : 0.14;
          built.spinTarget.rotation.y += dt * rotSpeed * (playing ? 1 : 0.25);
        }
        if (built.cloudTarget) {
          built.cloudTarget.rotation.y += dt * 0.18;
        }

        if (built.binaryPivot) {
          built.binaryPivot.rotation.y += dt * (built.binarySpinRate ?? 0.22) * (playing ? 1 : 0.25);
        }
        if (built.zSpinTarget) {
          built.zSpinTarget.rotation.z += dt * (built.zSpinRate ?? 0.05) * (playing ? 1 : 0.25);
        }
        if (built.cometTailGroup) {
          antiSunVec.set(wp[0], wp[1], wp[2]).normalize();
          tailTargetVec.copy(built.group.position).add(antiSunVec);
          built.cometTailGroup.lookAt(tailTargetVec);
        }
        if (built.sunUniformMat) {
          built.sunUniformMat.uniforms.uTime.value = elapsedSec;
        }
        if (built.coronaShaderMat) {
          built.coronaShaderMat.uniforms.uTime.value = elapsedSec;
        }
        if (built.blackHoleShaderMat) {
          built.blackHoleShaderMat.uniforms.uTime.value = elapsedSec;
        }
        if (built.extraUniformMats) {
          for (const mat of built.extraUniformMats) {
            if (mat.uniforms.uTime) mat.uniforms.uTime.value = elapsedSec;
          }
        }
        // Align camera-facing billboards cleanly with zero per-frame allocations
        built.group.traverse((child) => {
          if (child.userData.billboardToCamera) {
            if (child.parent === built.group) {
              child.quaternion.copy(camera.quaternion);
            } else if (child.parent) {
              child.parent.getWorldQuaternion(tempWorldQ);
              child.quaternion.copy(tempWorldQ.invert()).multiply(camera.quaternion);
            }
          }
        });
        if (built.surfaceShaderMat || built.cloudShaderMat || built.atmoShaderMat || built.ringShaderMat) {
          toSunVec.set(-wp[0], -wp[1], -wp[2]).normalize();
          if (obj.skyCoords) {
            toSunVec.set(0.7, 0.35, 0.6).normalize();
          }
          if (built.surfaceShaderMat) {
            built.surfaceShaderMat.uniforms.uSunDir.value.copy(toSunVec);
            if (built.cloudTarget && built.spinTarget) {
              built.surfaceShaderMat.uniforms.uCloudOffset.value =
                (built.spinTarget.rotation.y - built.cloudTarget.rotation.y) / (Math.PI * 2);
            }
            if (built.spinTarget) {
              built.spinTarget.getWorldQuaternion(tempWorldQ);
              built.surfaceShaderMat.uniforms.uSunDirLocal.value
                .copy(toSunVec)
                .applyQuaternion(tempWorldQ.invert());
            }
          }
          if (built.cloudShaderMat) {
            built.cloudShaderMat.uniforms.uSunDir.value.copy(toSunVec);
          }
          if (built.atmoShaderMat) {
            built.atmoShaderMat.uniforms.uSunDir.value.copy(toSunVec);
          }
          if (built.ringShaderMat) {
            built.ringShaderMat.uniforms.uSunDir.value.copy(toSunVec);
            built.ringShaderMat.uniforms.uPlanetPos.value.set(rx, ry, rz);
            built.ringShaderMat.uniforms.uPlanetRadius.value = getVisualRadius(obj, mode);
          }
        }

        const orbitLine = orbitLineMap.get(obj.id);
        if (orbitLine) {
          // Only show orbit lines if "All Orbits" is toggled ON, or subtly for the selected object
          const isSelectedOrbit = obj.id === curSelectedId;
          const showAll =
            curLayers.orbits &&
            (obj.category !== 'satellite' && obj.category !== 'spacecraft'
              ? true
              : curLayers.spacecraft);
          orbitLine.visible = !isLocalSkyMode && (showAll || isSelectedOrbit);

          if (obj.orbit?.isPlanetocentric && obj.parentId) {
            const pPos = posCache.get(obj.parentId) ?? [0, 0, 0];
            orbitLine.position.set(pPos[0] - ox, pPos[1] - oy, pPos[2] - oz);
          } else {
            orbitLine.position.set(-ox, -oy, -oz);
          }

          const mat = orbitLine.material as THREE.LineBasicMaterial;
          mat.opacity = isSelectedOrbit ? 0.45 : obj.orbit?.isPlanetocentric ? 0.16 : 0.22;
        }
      }

      composer.render();

      // Clear-space HUD projection:
      // When labels=false (default), show ONLY hovered object reticle so space is 100% uncluttered!
      labelFrameCounter++;
      if (labelFrameCounter % 4 === 0) {
        const w = renderer.domElement.clientWidth;
        const h = renderer.domElement.clientHeight;
        const nextLabels: ProjectedLabel[] = [];
        const camDistFromOrigin = camera.position.length();
        const curHovered = hoveredIdRef.current;

        for (const obj of COSMOS_CATALOG) {
          const built = visualMap.get(obj.id);
          if (!built || !built.group.visible) continue;

          const isSelected = obj.id === curSelectedId;
          const isHovered = obj.id === curHovered;

          if (isLocalSkyMode) {
            if (obj.category !== 'constellation' && !isHovered) continue;
          } else if (!curLayers.labels) {
            // Clear space mode: only show a label if the user hovers over a body with their cursor
            if (!isHovered) continue;
          } else {
            if (
              !isSelected &&
              !isHovered &&
              (obj.category === 'moon' ||
                obj.category === 'satellite' ||
                obj.id === 'perseverance' ||
                obj.id === 'juno') &&
              obj.parentId !== curSelectedId &&
              camDistFromOrigin > 14
            ) {
              continue;
            }
            if (!isSelected && !isHovered && obj.category === 'asteroid' && camDistFromOrigin > 140) {
              continue;
            }
          }

          tempVec.copy(built.group.position);
          tempVec.project(camera);
          if (tempVec.z < -1 || tempVec.z > 1) continue;

          const sx = (tempVec.x * 0.5 + 0.5) * w;
          const sy = (-tempVec.y * 0.5 + 0.5) * h;
          if (sx < -40 || sx > w + 40 || sy < -30 || sy > h + 30) continue;

          nextLabels.push({
            id: obj.id,
            name: obj.name.replace(/\s*\(.*?\)/, ''),
            x: sx,
            y: sy,
            color: CATEGORY_META[obj.category].badgeColor,
            isSelected,
            categoryLabel: CATEGORY_META[obj.category].label,
          });
        }

        // Project 3D horizon cardinal compass markers (N, NE, E, SE, S, SW, W, NW, ZENITH) in My Sky 3D View
        if (isLocalSkyMode && curObserver) {
          const compassPts: Array<[string, number, number]> = [
            ['N', 0, 2],
            ['NE', 45, 2],
            ['E', 90, 2],
            ['SE', 135, 2],
            ['S', 180, 2],
            ['SW', 225, 2],
            ['W', 270, 2],
            ['NW', 315, 2],
            ['ZENITH', 0, 90],
          ];
          for (const [cLabel, cAz, cAlt] of compassPts) {
            const d = horizontalToSceneDirection(cAz, cAlt, curObserver.latDeg, curObserver.lonDeg, skyJd);
            tempVec.set(d[0] * 1850 - ox, d[1] * 1850 - oy, d[2] * 1850 - oz);
            tempVec.project(camera);
            if (tempVec.z < -1 || tempVec.z > 1) continue;
            const sx = (tempVec.x * 0.5 + 0.5) * w;
            const sy = (-tempVec.y * 0.5 + 0.5) * h;
            if (sx < 10 || sx > w - 10 || sy < 10 || sy > h - 10) continue;
            nextLabels.push({
              id: `compass-${cLabel}`,
              name: cLabel,
              x: sx,
              y: sy,
              color: '#ffffff',
              isSelected: cLabel === 'N' || cLabel === 'ZENITH',
              categoryLabel: 'Horizon Compass',
              isCompass: true,
            });
          }
        }

        if (nextLabels.length > 0 || hadLabelsRef.current) {
          hadLabelsRef.current = nextLabels.length > 0;
          setLabels(nextLabels);
        }
      }
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="viewport-root">
      <div ref={containerRef} className="webgl-canvas-mount" />

      <div className="hud-labels-layer">
        {labels.map((lbl) =>
          lbl.isCompass ? (
            <div
              key={lbl.id}
              className={`hud-compass-marker ${lbl.isSelected ? 'is-primary' : ''}`}
              style={{ transform: `translate3d(${lbl.x}px, ${lbl.y}px, 0)` }}
            >
              {lbl.name}
            </div>
          ) : (
            <button
              key={lbl.id}
              type="button"
              onClick={() => onSelectObject(lbl.id)}
              className={`hud-marker ${lbl.isSelected ? 'is-selected' : ''} ${
                hoveredId === lbl.id ? 'is-hovered' : ''
              }`}
              style={{
                transform: `translate3d(${lbl.x}px, ${lbl.y}px, 0)`,
                ['--marker-color' as string]: lbl.color,
              }}
              title={`${lbl.name} (${lbl.categoryLabel})`}
            >
              <span className="hud-reticle" />
              <span className="hud-label-text">{lbl.name}</span>
            </button>
          )
        )}
      </div>
    </div>
  );
});
