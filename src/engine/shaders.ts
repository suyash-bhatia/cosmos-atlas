import * as THREE from 'three';

const NOISE_GLSL = /* glsl */ `
  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
  vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

  float snoise(vec3 v) {
    const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
    vec3 i  = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);
    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);
    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;
    i = mod289(i);
    vec4 p = permute(permute(permute(
              i.z + vec4(0.0, i1.z, i2.z, 1.0))
            + i.y + vec4(0.0, i1.y, i2.y, 1.0))
            + i.x + vec4(0.0, i1.x, i2.x, 1.0));
    float n_ = 0.142857142857;
    vec3 ns = n_ * D.wyz - D.xzx;
    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);
    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);
    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);
    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));
    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);
    vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
    p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
    vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
  }

  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 3; i++) {
      v += a * snoise(p);
      p *= 2.07;
      a *= 0.5;
    }
    return v;
  }
`;

export function createSunPhotosphereMaterial(sunTexture?: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSunMap: { value: sunTexture ?? null },
      uHasMap: { value: sunTexture ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalDir;
      varying vec3 vLocalPos;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vLocalPos = normalize(position);
        vNormalDir = normalize(mat3(modelMatrix) * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform sampler2D uSunMap;
      uniform float uHasMap;
      varying vec2 vUv;
      varying vec3 vNormalDir;
      varying vec3 vLocalPos;
      varying vec3 vWorldPos;
      ${NOISE_GLSL}
      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float ndotv = max(0.0, dot(normalize(vNormalDir), viewDir));

        vec3 texCol = uHasMap > 0.5
          ? texture2D(uSunMap, vUv + vec2(uTime * 0.0018, 0.0)).rgb
          : vec3(1.0, 0.72, 0.3);

        vec3 p = vLocalPos * 5.2 + vec3(uTime * 0.025, -uTime * 0.018, uTime * 0.02);
        float gran = fbm(p * 2.1) * 0.18;
        // High-dynamic-range solar blackbody emission so the Sun shines brightly instead of dark brown
        vec3 baseGlow = mix(vec3(1.0, 0.48, 0.12), vec3(1.85, 1.48, 0.92), clamp(texCol.r * 1.15 + gran, 0.0, 1.0));
        float limb = pow(ndotv, 0.42);
        vec3 col = baseGlow * mix(0.55, 1.35, limb);
        col += vec3(1.4, 0.45, 0.08) * pow(1.0 - ndotv, 3.2) * 0.65;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

export function createSunCoronaMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float ang = atan(p.y, p.x);

        // Streamers & subtle coronal rays without circular sprite edges
        float rays = 0.86 + 0.14 * sin(ang * 9.0 + uTime * 0.18) * cos(ang * 5.0 - uTime * 0.12);
        float glow = exp(-r * 4.6) * 0.95 + exp(-r * 1.95) * 0.22 * rays;
        float fadeEdge = smoothstep(1.0, 0.62, r);

        vec3 col = mix(vec3(1.0, 0.45, 0.1), vec3(1.0, 0.86, 0.55), exp(-r * 5.2));
        gl_FragColor = vec4(col * glow * fadeEdge, clamp(glow * fadeEdge, 0.0, 0.95));
      }
    `,
  });
}

export function createAtmosphereMaterial(colorHex: string, intensity = 0.8): THREE.ShaderMaterial {
  const color = new THREE.Color(colorHex);
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: color },
      uSunDir: { value: new THREE.Vector3(1, 0, 0) },
      uIntensity: { value: intensity },
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vNormalDir;
      varying vec3 vWorldPos;
      void main() {
        vNormalDir = normalize(mat3(modelMatrix) * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform vec3 uSunDir;
      uniform float uIntensity;
      varying vec3 vNormalDir;
      varying vec3 vWorldPos;
      void main() {
        vec3 n = normalize(vNormalDir);
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 sunDir = normalize(uSunDir);

        // Tight physical Rayleigh limb arc hugging the planet horizon
        float limbFactor = clamp(0.68 - dot(-n, viewDir), 0.0, 1.0);
        float rim = pow(limbFactor, 4.4);
        float sunLit = smoothstep(-0.22, 0.42, dot(n, sunDir));
        // Forward Mie scattering boost when looking toward sunlit crescent
        float forwardScatter = pow(max(0.0, dot(-viewDir, sunDir)), 4.0) * 0.45;

        float alpha = rim * (mix(0.01, 0.95, sunLit) + forwardScatter * sunLit) * uIntensity;
        float terminator = smoothstep(-0.14, 0.06, dot(n, sunDir)) * (1.0 - smoothstep(0.06, 0.3, dot(n, sunDir)));
        vec3 scatterCol = mix(uColor, vec3(1.0, 0.52, 0.24), terminator * 0.48);

        gl_FragColor = vec4(scatterCol, clamp(alpha, 0.0, 0.9));
      }
    `,
  });
}

export function createCloudLayerMaterial(cloudMap: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uCloudMap: { value: cloudMap },
      uSunDir: { value: new THREE.Vector3(1, 0, 0) },
    },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalDir;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vNormalDir = normalize(mat3(modelMatrix) * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uCloudMap;
      uniform vec3 uSunDir;
      varying vec2 vUv;
      varying vec3 vNormalDir;
      varying vec3 vWorldPos;
      void main() {
        vec3 n = normalize(vNormalDir);
        vec3 l = normalize(uSunDir);
        vec4 tex = texture2D(uCloudMap, vUv);
        // 2k_earth_clouds.jpg is grayscale (no alpha channel -> tex.a is 1.0), so drive opacity from luminance
        float density = smoothstep(0.18, 0.88, tex.r);
        float ndotl = dot(n, l);
        float lit = smoothstep(-0.08, 0.18, ndotl) * max(0.0, ndotl * 0.92 + 0.06);
        float twilight = smoothstep(-0.14, 0.02, ndotl) * (1.0 - smoothstep(0.02, 0.2, ndotl));
        vec3 cloudCol = mix(vec3(0.95, 0.97, 1.0), vec3(1.0, 0.62, 0.36), twilight * 0.45) * (lit * 1.02 + 0.003);
        float dayAlpha = density * 0.82 * smoothstep(-0.16, 0.14, ndotl);
        gl_FragColor = vec4(cloudCol, clamp(dayAlpha, 0.0, 0.85));
      }
    `,
  });
}

export function createPlanetSurfaceMaterial(params: {
  albedoMap: THREE.Texture;
  normalMap?: THREE.Texture;
  cloudShadowMap?: THREE.Texture;
  nightMap?: THREE.Texture;
  specularMap?: THREE.Texture;
  ringShadowMap?: THREE.Texture;
  ringInnerRatio?: number;
  ringOuterRatio?: number;
  planetRadius?: number;
  atmosphereColor?: string;
  atmosphereIntensity?: number;
  reliefStrength?: number;
  emissiveLava?: boolean;
}): THREE.ShaderMaterial {
  const atmoCol = new THREE.Color(params.atmosphereColor ?? '#60a5fa');
  return new THREE.ShaderMaterial({
    uniforms: {
      uAlbedoMap: { value: params.albedoMap },
      uNormalMap: { value: params.normalMap ?? params.albedoMap },
      uHasNormalMap: { value: params.normalMap ? 1.0 : 0.0 },
      uCloudShadowMap: { value: params.cloudShadowMap ?? params.albedoMap },
      uHasCloudShadow: { value: params.cloudShadowMap ? 1.0 : 0.0 },
      uCloudOffset: { value: 0.0 },
      uNightMap: { value: params.nightMap ?? params.albedoMap },
      uHasNightMap: { value: params.nightMap ? 1.0 : 0.0 },
      uSpecularMap: { value: params.specularMap ?? params.albedoMap },
      uHasSpecularMap: { value: params.specularMap ? 1.0 : 0.0 },
      uRingShadowMap: { value: params.ringShadowMap ?? params.albedoMap },
      uHasRingShadow: { value: params.ringShadowMap ? 1.0 : 0.0 },
      uRingInner: { value: params.ringInnerRatio ?? 1.24 },
      uRingOuter: { value: params.ringOuterRatio ?? 2.38 },
      uPlanetRadius: { value: params.planetRadius ?? 1.0 },
      uSunDir: { value: new THREE.Vector3(1, 0, 0) },
      uSunDirLocal: { value: new THREE.Vector3(1, 0, 0) },
      uAtmoColor: { value: atmoCol },
      uAtmoStrength: { value: params.atmosphereIntensity ?? 0.15 },
      uReliefStrength: { value: params.reliefStrength ?? 0.0 },
      uEmissiveLava: { value: params.emissiveLava ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalDir;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;
      void main() {
        vUv = uv;
        vLocalPos = position;
        vNormalDir = normalize(mat3(modelMatrix) * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAlbedoMap;
      uniform sampler2D uNormalMap;
      uniform float uHasNormalMap;
      uniform sampler2D uCloudShadowMap;
      uniform float uHasCloudShadow;
      uniform float uCloudOffset;
      uniform sampler2D uNightMap;
      uniform float uHasNightMap;
      uniform sampler2D uSpecularMap;
      uniform float uHasSpecularMap;
      uniform sampler2D uRingShadowMap;
      uniform float uHasRingShadow;
      uniform float uRingInner;
      uniform float uRingOuter;
      uniform float uPlanetRadius;
      uniform vec3 uSunDir;
      uniform vec3 uSunDirLocal;
      uniform vec3 uAtmoColor;
      uniform float uAtmoStrength;
      uniform float uReliefStrength;
      uniform float uEmissiveLava;
      varying vec2 vUv;
      varying vec3 vNormalDir;
      varying vec3 vWorldPos;
      varying vec3 vLocalPos;

      void main() {
        vec3 geoN = normalize(vNormalDir);
        vec3 n = geoN;
        vec3 l = normalize(uSunDir);
        vec3 v = normalize(cameraPosition - vWorldPos);

        // Tangent-space normal relief (explicit normal map OR procedural Sobel height gradient)
        if (uHasNormalMap > 0.5 || uReliefStrength > 0.01) {
          vec3 up = abs(geoN.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
          vec3 tangent = normalize(cross(up, geoN));
          vec3 bitangent = cross(geoN, tangent);
          if (uHasNormalMap > 0.5) {
            vec3 mapN = texture2D(uNormalMap, vUv).xyz * 2.0 - 1.0;
            mapN.xy *= 0.85;
            n = normalize(tangent * mapN.x + bitangent * mapN.y + geoN * mapN.z);
          } else {
            float eps = 0.0012;
            float hL = dot(texture2D(uAlbedoMap, vUv - vec2(eps, 0.0)).rgb, vec3(0.333));
            float hR = dot(texture2D(uAlbedoMap, vUv + vec2(eps, 0.0)).rgb, vec3(0.333));
            float hD = dot(texture2D(uAlbedoMap, vUv - vec2(0.0, eps)).rgb, vec3(0.333));
            float hU = dot(texture2D(uAlbedoMap, vUv + vec2(0.0, eps)).rgb, vec3(0.333));
            vec3 bump = vec3((hL - hR) * uReliefStrength, (hD - hU) * uReliefStrength, 1.0);
            n = normalize(tangent * bump.x + bitangent * bump.y + geoN * bump.z);
          }
        }

        vec3 albedo = texture2D(uAlbedoMap, vUv).rgb;
        float ndotl = dot(n, l);
        float geoNdotL = dot(geoN, l);
        // Photographic space terminator: razor sharp transition into pitch-dark night
        float diffuse = smoothstep(-0.04, 0.14, ndotl) * max(0.0, ndotl) * smoothstep(-0.12, 0.06, geoNdotL);

        // Real-time planetary ring shadow cast onto Saturn's cloud tops
        float ringShadow = 1.0;
        if (uHasRingShadow > 0.5 && geoNdotL > -0.05) {
          vec3 sLoc = normalize(uSunDirLocal);
          if (abs(sLoc.y) > 0.002) {
            float tHit = -vLocalPos.y / sLoc.y;
            if (tHit > 0.0) {
              vec3 hitPos = vLocalPos + sLoc * tHit;
              float rRatio = length(hitPos.xz) / max(0.0001, uPlanetRadius);
              if (rRatio >= uRingInner && rRatio <= uRingOuter) {
                float rt = (rRatio - uRingInner) / max(0.001, uRingOuter - uRingInner);
                float ringAlpha = texture2D(uRingShadowMap, vec2(rt, 0.5)).a;
                ringShadow = 1.0 - ringAlpha * 0.82;
              }
            }
          }
        }

        // Subtle Earth cloud shadow onto oceans & land
        float cloudShadow = 1.0;
        if (uHasCloudShadow > 0.5 && geoNdotL > 0.0) {
          vec2 shadowUv = vUv + vec2(uCloudOffset + 0.003, -0.002);
          float cDens = texture2D(uCloudShadowMap, shadowUv).r;
          cloudShadow = 1.0 - smoothstep(0.3, 0.85, cDens) * 0.32;
        }

        vec3 litColor = albedo * (diffuse * 1.18 * ringShadow * cloudShadow + 0.003);

        // Specular sunglint on Earth's oceans (delicate realistic glint)
        if (uHasSpecularMap > 0.5 && ndotl > 0.0) {
          float oceanMask = texture2D(uSpecularMap, vUv).r;
          vec3 halfVec = normalize(l + v);
          float spec = pow(max(dot(n, halfVec), 0.0), 84.0) * oceanMask * smoothstep(0.0, 0.18, ndotl) * cloudShadow;
          litColor += vec3(1.0, 0.96, 0.9) * spec * 0.28;
        }

        // Night-side city lights (NASA Black Marble)
        if (uHasNightMap > 0.5) {
          vec3 nightLights = texture2D(uNightMap, vUv).rgb;
          float nightMask = 1.0 - smoothstep(-0.1, 0.04, geoNdotL);
          litColor += nightLights * nightMask * 1.15;
        }

        // Emissive lava fissures
        if (uEmissiveLava > 0.5) {
          float glow = smoothstep(0.42, 0.85, albedo.r - albedo.b * 0.5);
          litColor += vec3(1.2, 0.32, 0.04) * glow * 0.85;
        }

        // Atmospheric aerial-perspective veil near sunlit grazing limb
        float fresnel = pow(1.0 - max(dot(geoN, v), 0.0), 3.4);
        float litLimb = smoothstep(-0.12, 0.38, geoNdotL);
        litColor += uAtmoColor * fresnel * litLimb * uAtmoStrength * 0.72;

        gl_FragColor = vec4(litColor, 1.0);
      }
    `,
  });
}

export function createPlanetaryRingMaterial(
  colorHex: string,
  opacity: number,
  innerRatio: number,
  outerRatio: number,
  ringTexture?: THREE.Texture
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
      uInner: { value: innerRatio },
      uOuter: { value: outerRatio },
      uRingMap: { value: ringTexture ?? null },
      uHasRingMap: { value: ringTexture ? 1.0 : 0.0 },
      uSunDir: { value: new THREE.Vector3(1, 0, 0) },
      uPlanetPos: { value: new THREE.Vector3(0, 0, 0) },
      uPlanetRadius: { value: 1.0 },
    },
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vLocalPos;
      varying vec3 vWorldPos;
      void main() {
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uInner;
      uniform float uOuter;
      uniform sampler2D uRingMap;
      uniform float uHasRingMap;
      uniform vec3 uSunDir;
      uniform vec3 uPlanetPos;
      uniform float uPlanetRadius;
      varying vec3 vLocalPos;
      varying vec3 vWorldPos;

      void main() {
        float r = length(vLocalPos.xy);
        float t = clamp((r - uInner) / max(0.001, uOuter - uInner), 0.0, 1.0);

        vec3 ringColor = uColor;
        float density = 0.0;

        if (uHasRingMap > 0.5) {
          vec4 tex = texture2D(uRingMap, vec2(t, 0.5));
          ringColor = tex.rgb * 1.1;
          density = tex.a;
        } else {
          float fine = 0.72 + 0.28 * sin(t * 140.0) * cos(t * 53.0);
          float med  = 0.78 + 0.22 * sin(t * 31.0 + 1.1);
          float cassini = 1.0 - 0.88 * exp(-pow((t - 0.63) / 0.028, 2.0));
          float edges   = smoothstep(0.0, 0.07, t) * (1.0 - smoothstep(0.93, 1.0, t));
          density = fine * med * cassini * edges;
        }

        // Real-time ray-sphere shadow from parent planet onto ring plane
        vec3 toFrag = vWorldPos - uPlanetPos;
        vec3 sunDir = normalize(uSunDir);
        float proj = dot(toFrag, sunDir);
        float shadow = 1.0;
        if (proj < 0.0) {
          float perpDist = length(toFrag - sunDir * proj);
          shadow = smoothstep(uPlanetRadius * 0.96, uPlanetRadius * 1.03, perpDist);
        }

        vec3 finalCol = ringColor * mix(0.015, 1.0, shadow);
        gl_FragColor = vec4(finalCol, clamp(density * uOpacity, 0.0, 0.95));
      }
    `,
  });
}

export function createBlackHoleDiskMaterial(ehtTexture?: THREE.Texture | null): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uEhtMap: { value: ehtTexture ?? null },
      uHasEht: { value: ehtTexture ? 1.0 : 0.0 },
    },
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform sampler2D uEhtMap;
      uniform float uHasEht;
      varying vec2 vUv;
      ${NOISE_GLSL}

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float angle = atan(p.y, p.x);

        // Relativistic inner shadow horizon + razor-bright photon ring + turbulent accretion filaments
        float shadowCut = smoothstep(0.24, 0.30, r);
        float outerCut = 1.0 - smoothstep(0.58, 0.96, r);
        float photonRing = exp(-pow((r - 0.315) / 0.024, 2.0)) * 1.65;

        float spiral = snoise(vec3(cos(angle - r * 7.5 + uTime * 1.1) * 2.6, sin(angle - r * 7.5 + uTime * 1.1) * 2.6, r * 5.0 - uTime * 0.4));
        float filaments = 0.55 + 0.45 * sin(angle * 3.0 - r * 16.0 + uTime * 2.2 + spiral * 2.4);
        float doppler = 0.70 + 0.55 * cos(angle + 0.65);

        vec3 hot = vec3(1.55, 0.92, 0.42);
        vec3 outer = vec3(0.92, 0.28, 0.04);
        vec3 procCol = mix(outer, hot, clamp(filaments * 0.65 + photonRing * 0.55, 0.0, 1.0)) * doppler;

        // Blend real Event Horizon Telescope Sgr A* ring morphology inside core radius
        vec3 ehtCol = vec3(0.0);
        if (uHasEht > 0.5) {
          vec2 ehtUv = p * 0.72 + 0.5;
          ehtCol = texture2D(uEhtMap, clamp(ehtUv, 0.0, 1.0)).rgb * 1.25;
        }

        float diskMask = shadowCut * outerCut;
        vec3 col = mix(procCol, max(procCol * 0.72, ehtCol * 1.15), uHasEht * smoothstep(0.85, 0.25, r));
        float alpha = (diskMask * (0.42 + 0.58 * filaments) + photonRing) * outerCut;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.96));
      }
    `,
  });
}

export function createBlackHoleEinsteinRingMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float ang = atan(p.y, p.x);
        float shadow = smoothstep(0.24, 0.29, r);
        float ring = exp(-pow((r - 0.305) / 0.032, 2.0)) * 1.15;
        float lensArc = exp(-pow((r - 0.38) / 0.085, 2.0)) * (0.35 + 0.65 * abs(sin(ang)));
        float shimmer = 0.85 + 0.15 * sin(ang * 5.0 - uTime * 1.9);
        float outer = 1.0 - smoothstep(0.65, 0.98, r);
        vec3 col = mix(vec3(1.0, 0.45, 0.1), vec3(1.5, 0.92, 0.52), ring);
        float alpha = shadow * outer * (ring + lensArc * 0.65) * shimmer;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
      }
    `,
  });
}

export function createStellarPhotosphereMaterial(params: {
  colorRGB: [number, number, number];
  temperatureK: number;
  sunTexture?: THREE.Texture;
  seed?: number;
}): THREE.ShaderMaterial {
  const isSupergiant = params.temperatureK < 3950;
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uBaseColor: { value: new THREE.Vector3(...params.colorRGB) },
      uSunMap: { value: params.sunTexture ?? null },
      uHasMap: { value: params.sunTexture ? 1.0 : 0.0 },
      uCellScale: { value: isSupergiant ? 2.4 : params.temperatureK > 8000 ? 7.5 : 5.4 },
      uSeed: { value: params.seed ?? 1.0 },
      uIsSupergiant: { value: isSupergiant ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalDir;
      varying vec3 vLocalPos;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vLocalPos = normalize(position);
        vNormalDir = normalize(mat3(modelMatrix) * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uBaseColor;
      uniform sampler2D uSunMap;
      uniform float uHasMap;
      uniform float uCellScale;
      uniform float uSeed;
      uniform float uIsSupergiant;
      varying vec2 vUv;
      varying vec3 vNormalDir;
      varying vec3 vLocalPos;
      varying vec3 vWorldPos;
      ${NOISE_GLSL}

      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float ndotv = max(0.0, dot(normalize(vNormalDir), viewDir));

        vec3 p = vLocalPos * uCellScale + vec3(uSeed * 13.7, -uSeed * 5.3, uTime * 0.022);
        float n1 = fbm(p);
        float n2 = fbm(p * 2.3 - vec3(uTime * 0.015));

        float texVal = uHasMap > 0.5 ? texture2D(uSunMap, vUv + vec2(uTime * 0.0014, 0.0)).r : 0.55;
        float gran = clamp(mix(n1 * 0.55 + n2 * 0.45 + 0.5, texVal, uIsSupergiant > 0.5 ? 0.22 : 0.42), 0.0, 1.0);

        // Huge dramatic dark-red convection troughs vs rich Planck-colored plumes (no white washout)
        float contrast = uIsSupergiant > 0.5 ? smoothstep(0.18, 0.88, gran) : smoothstep(0.12, 0.92, gran);
        vec3 darkShade = uBaseColor * (uIsSupergiant > 0.5 ? 0.18 : 0.45);
        vec3 brightCore = min(vec3(2.0), uBaseColor * (uIsSupergiant > 0.5 ? 1.32 : 1.55));
        vec3 surf = mix(darkShade, brightCore, contrast);

        float limb = pow(ndotv, 0.44);
        vec3 col = surf * mix(0.45, 1.25, limb);
        col += uBaseColor * pow(1.0 - ndotv, 3.0) * 0.48;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

export function createStarCoronaMaterial(colorRGB: [number, number, number], hasSpikes = true): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Vector3(...colorRGB) },
      uHasSpikes: { value: hasSpikes ? 1.0 : 0.0 },
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uHasSpikes;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float ang = atan(p.y, p.x);

        float rays = 0.88 + 0.12 * sin(ang * 7.0 + uTime * 0.16) * cos(ang * 4.0 - uTime * 0.1);
        float glow = exp(-r * 5.2) * 0.92 + exp(-r * 2.2) * 0.18 * rays;

        float spikeH = exp(-abs(p.y) * 52.0) * exp(-abs(p.x) * 3.2);
        float spikeV = exp(-abs(p.x) * 52.0) * exp(-abs(p.y) * 3.2);
        float spikes = (spikeH + spikeV) * 0.42 * uHasSpikes;

        float fadeEdge = smoothstep(1.0, 0.65, r);
        vec3 col = mix(uColor, vec3(1.0), exp(-r * 6.5));
        float total = (glow + spikes) * fadeEdge;
        gl_FragColor = vec4(col * total, clamp(total, 0.0, 0.95));
      }
    `,
  });
}

export function createNebulaPhotoShaderMaterial(
  texture: THREE.Texture,
  opacity = 0.98,
  mode: 'orion' | 'crab' = 'orion'
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: texture },
      uOpacity: { value: opacity },
      uTime: { value: 0 },
      uMode: { value: mode === 'crab' ? 2.0 : 1.0 },
    },
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uOpacity;
      uniform float uTime;
      uniform float uMode;
      varying vec2 vUv;
      ${NOISE_GLSL}

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        vec2 radDir = r > 0.001 ? p / r : vec2(0.0);

        // Gentle physically grounded gas advection (photoevaporative outflow in Orion; synchrotron expansion in Crab)
        float nX = snoise(vec3(p * 3.2, uTime * 0.09));
        float nY = snoise(vec3(p * 3.2 + 7.1, uTime * 0.09));
        vec2 rawFlow = vec2(nX, nY) * 0.0038 + radDir * sin(uTime * 0.28 - r * 4.5) * 0.0018;

        vec3 baseTex = texture2D(uMap, vUv).rgb;
        float starMask = smoothstep(0.55, 0.92, dot(baseTex, vec3(0.333)));
        // Keep embedded stars crisp while letting ionized hydrogen & filaments subtly churn
        vec2 uvFlow = clamp(vUv - rawFlow * (1.0 - starMask), 0.0, 1.0);
        vec3 tex = texture2D(uMap, uvFlow).rgb;
        float lum = dot(tex, vec3(0.299, 0.587, 0.114));

        if (uMode > 1.5) {
          // Crab Nebula: concentric relativistic synchrotron pulsar-wind wisps rippling outward from central pulsar
          float wisp = exp(-r * 3.1) * pow(0.5 + 0.5 * sin(r * 28.0 - uTime * 3.4), 4.0);
          tex += vec3(0.28, 0.68, 1.0) * wisp * 0.22 * smoothstep(0.12, 0.65, lum);
        } else {
          // Orion Nebula: subtle Lyman-alpha ionization wave drifting outward from the Trapezium cavity
          float ionWave = 0.97 + 0.055 * sin(r * 15.0 - uTime * 1.15) * exp(-r * 1.6);
          tex *= ionWave;
        }

        // Seamless radial edge vignette + fade pitch-black background perimeter cleanly into black space
        float radialMask = smoothstep(0.98, 0.48, r);
        float outerBlackAlpha = mix(1.0, smoothstep(0.015, 0.18, lum), smoothstep(0.28, 0.78, r));
        float alpha = radialMask * outerBlackAlpha * smoothstep(0.008, 0.045, lum + (1.0 - smoothstep(0.0, 0.55, r)) * 0.25) * uOpacity;

        gl_FragColor = vec4(tex * 1.12, clamp(alpha, 0.0, 1.0));
      }
    `,
  });
}

export function createGalaxyDiskShaderMaterial(texture: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: texture },
      uTime: { value: 0 },
    },
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uTime;
      varying vec2 vUv;
      ${NOISE_GLSL}

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        // Subtle spiral-arm H-II region shimmer & bulge glow pulse without distorting tilted silhouette
        float shimmer = 0.97 + 0.05 * snoise(vec3(p * 6.5, uTime * 0.12));
        vec3 tex = texture2D(uMap, vUv).rgb * shimmer;
        float lum = dot(tex, vec3(0.299, 0.587, 0.114));
        float radialMask = smoothstep(0.99, 0.42, r);
        // Keep bright spiral arms, golden core & M32/M110 glowing while melting sky background to transparent
        float starSkyCutoff = smoothstep(0.055, 0.34, lum);
        float alpha = radialMask * clamp(starSkyCutoff * 1.15, 0.0, 1.0);
        gl_FragColor = vec4(tex * 1.16, alpha);
      }
    `,
  });
}
