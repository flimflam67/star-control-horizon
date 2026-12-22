// Real-time WebGL2 normal-mapped starship, 3D ray-shaded planet/star, and deep-space renderer
// with automatic graceful Canvas2D fallback if WebGL is unavailable.

import { SHIP_CLASSES, FACTIONS } from '../data/ships.js';
import {
  generateSpathiTextures,
  generateYehatTextures,
  generateChmmrTextures,
  generatePkunkTextures,
  generateOrzTextures,
  generateMyconTextures,
  generateIlwrathTextures,
  generateMelnormeTextures,
  generateSaMatraTextures,
  generateFighterTexture,
} from './ProceduralShips.js';

const QUAD_VS = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const BG_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform vec2 uResolution;
uniform vec2 uCam;
uniform float uTime;
uniform float uWarp;
uniform vec3 uTint;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = rot * p * 2.03 + 17.1;
    a *= 0.5;
  }
  return v;
}

float starLayer(vec2 uv, float scale, float seed, float thresh, float speed) {
  vec2 p = uv * scale + uCam * speed + seed;
  vec2 id = floor(p);
  vec2 f = fract(p) - 0.5;
  float h = hash(id + seed);
  if (h < thresh) return 0.0;
  vec2 off = vec2(hash(id + 3.1) - 0.5, hash(id + 7.7) - 0.5) * 0.62;
  float d = length(f - off);
  float twinkle = 0.82 + 0.18 * sin(uTime * (1.2 + fract(h * 19.3) * 2.8) + h * 41.0);
  float core = smoothstep(0.09, 0.0, d) * twinkle;
  float halo = smoothstep(0.28, 0.0, d) * 0.22 * twinkle;
  return (core + halo) * smoothstep(thresh, 1.0, h);
}

void main() {
  vec2 aspect = vec2(uResolution.x / max(1.0, uResolution.y), 1.0);
  vec2 uv = (vUv - 0.5) * aspect;

  // Deep astronomical obsidian backdrop
  vec3 col = vec3(0.012, 0.018, 0.030);

  // Subtle realistic tilted galactic dust band & steel-blue / warm-ochre nebula wisps
  vec2 nUv = uv * 1.45 + uCam * 0.000045;
  mat2 tilt = mat2(0.89, -0.45, 0.45, 0.89);
  vec2 bUv = tilt * nUv;
  float band = exp(-pow(bUv.y * 2.05, 2.0));
  float n1 = fbm(bUv * 2.2 + vec2(3.1, -1.7));
  float n2 = fbm(bUv * 4.1 - vec2(1.4, 2.9));
  float dust = smoothstep(0.32, 0.82, n1);
  float darkLane = smoothstep(0.42, 0.78, n2);

  vec3 nebCool = vec3(0.045, 0.085, 0.135) * uTint;
  vec3 nebWarm = vec3(0.115, 0.072, 0.042);
  col += band * dust * mix(nebCool, nebWarm, smoothstep(0.35, 0.75, n2)) * (1.0 - 0.55 * darkLane);
  col += smoothstep(0.54, 0.92, n1 * n2 * 1.8) * vec3(0.06, 0.09, 0.12) * uTint;

  // Subtle volumetric warp streaks during hyperspace jump
  if (uWarp > 0.01) {
    float ang = atan(uv.y, uv.x);
    float rad = length(uv);
    float streak = pow(noise(vec2(ang * 42.0, uTime * 3.5 - rad * 1.2)), 5.0);
    col += vec3(0.45, 0.72, 1.0) * streak * uWarp * smoothstep(0.05, 0.65, rad) * 0.9;
  }

  // Multi-layer spectral-class stars (O/B blue-white, G solar white-gold, K/M amber)
  float s1 = starLayer(uv, 34.0, 11.3, 0.92, 0.00005);
  float s2 = starLayer(uv, 68.0, 27.9, 0.88, 0.00011);
  float s3 = starLayer(uv, 118.0, 53.1, 0.84, 0.00020);
  float s4 = starLayer(uv, 19.0, 81.4, 0.965, 0.00007);

  vec2 cid1 = floor(uv * 34.0 + uCam * 0.00005 + 11.3);
  float temp = hash(cid1 + 9.2);
  vec3 c1 = temp < 0.3 ? vec3(0.70, 0.84, 1.0) : (temp < 0.72 ? vec3(0.95, 0.96, 1.0) : vec3(1.0, 0.80, 0.58));
  col += s1 * c1 * 1.05;
  col += s2 * vec3(0.84, 0.90, 0.98) * 0.78;
  col += s3 * vec3(0.72, 0.78, 0.88) * 0.52;
  col += s4 * vec3(1.0, 0.92, 0.80) * 1.35;

  // Soft vignette
  float vig = 1.0 - dot(vUv - 0.5, vUv - 0.5) * 0.55;
  fragColor = vec4(col * clamp(vig, 0.58, 1.0), 1.0);
}`;

const PLANET_VS = `#version 300 es
in vec2 aPos;
out vec2 vLocal;
uniform vec2 uCenter;
uniform float uRadius;
uniform vec2 uResolution;
void main() {
  vLocal = aPos;
  vec2 px = uCenter + aPos * uRadius;
  vec2 ndc = (px / uResolution) * 2.0 - 1.0;
  ndc.y = -ndc.y;
  gl_Position = vec4(ndc, 0.0, 1.0);
}`;

const PLANET_FS = `#version 300 es
precision highp float;
in vec2 vLocal;
out vec4 fragColor;
uniform vec3 uBaseColor;
uniform vec3 uLandColor;
uniform vec3 uAtmoColor;
uniform vec3 uLightDir;
uniform float uTime;
uniform int uKind; // 0=terran, 1=barren, 2=volcanic, 3=gas, 4=ice, 5=shielded, 6=star

float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float vnoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
        mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
        mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
    f.z
  );
}
float fbm3(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p *= 2.06;
    a *= 0.5;
  }
  return v;
}

float hexLattice(vec2 p) {
  p = abs(p);
  float c = dot(p, normalize(vec2(1.0, 1.73205)));
  return max(c, p.x);
}

void main() {
  float r = length(vLocal);
  float planetR = uKind == 6 ? 0.56 : 0.78;

  // Star solar corona & granulation
  if (uKind == 6) {
    float corona = exp(-max(0.0, r - planetR * 0.85) * 4.9);
    float rays = 0.85 + 0.15 * sin(atan(vLocal.y, vLocal.x) * 14.0 + uTime * 0.7) * sin(atan(vLocal.y, vLocal.x) * 7.0 - uTime * 0.4);
    if (r > planetR) {
      float alpha = smoothstep(1.0, planetR, r) * corona * rays;
      vec3 c = mix(uBaseColor * 0.65, vec3(1.0, 0.96, 0.88), pow(corona, 2.2));
      fragColor = vec4(c * 1.15, alpha * 0.9);
      return;
    }
    vec2 sp = vLocal / planetR;
    float z = sqrt(max(0.0, 1.0 - dot(sp, sp)));
    vec3 n = vec3(sp.x, -sp.y, z);
    float g1 = fbm3(n * 4.5 + vec3(uTime * 0.09, uTime * 0.05, 0.0));
    float g2 = fbm3(n * 9.0 - vec3(0.0, uTime * 0.11, uTime * 0.06));
    float spot = smoothstep(0.28, 0.62, g1 * 0.65 + g2 * 0.35);
    float limb = pow(z, 0.42);
    vec3 starCol = mix(uBaseColor * 0.58, vec3(1.0, 0.98, 0.90), spot);
    starCol *= (0.55 + 0.75 * limb);
    fragColor = vec4(starCol, 1.0);
    return;
  }

  // Outer Rayleigh atmospheric halo
  if (r > planetR) {
    float halo = exp(-max(0.0, r - planetR) * 13.5);
    vec2 d = vLocal / max(0.001, r);
    float sunSide = clamp(dot(vec3(d.x, -d.y, 0.2), normalize(uLightDir)) * 0.5 + 0.6, 0.15, 1.0);
    float a = halo * smoothstep(1.0, planetR, r) * 0.78 * sunSide;
    fragColor = vec4(uAtmoColor * 1.1, a);
    return;
  }

  vec2 sp = vLocal / planetR;
  float z = sqrt(max(0.0, 1.0 - dot(sp, sp)));
  vec3 normal = normalize(vec3(sp.x, -sp.y, z));
  float rot = uTime * (uKind == 3 ? 0.08 : 0.045);
  mat2 rm = mat2(cos(rot), -sin(rot), sin(rot), cos(rot));
  vec3 p = normal;
  vec2 xz = rm * p.xz;
  p.x = xz.x; p.z = xz.y;

  vec3 lDir = normalize(uLightDir);
  float ndl = max(0.0, dot(normal, lDir));
  float diff = smoothstep(-0.08, 0.85, dot(normal, lDir));
  vec3 viewDir = vec3(0.0, 0.0, 1.0);
  vec3 halfV = normalize(lDir + viewDir);
  float fresnel = pow(1.0 - z, 3.2);

  vec3 albedo = uBaseColor;
  float spec = 0.0;
  vec3 emissive = vec3(0.0);

  if (uKind == 0 || uKind == 5) {
    // Domain-warped organic continents & realistic coastal depth
    vec3 q = p + vec3(1.7, -2.3, 0.9);
    float w1 = fbm3(q * 2.1 + vec3(3.2, 1.4, -0.7));
    float w2 = fbm3(q * 2.3 + vec3(-1.9, 4.1, 2.5));
    float cont = fbm3(q * 2.5 + vec3(w1, w2, w1 * 0.5) * 1.15);
    float detail = fbm3(p * 9.5 + vec3(4.1, -1.2, 3.7));
    float landMask = smoothstep(0.51, 0.555, cont + (detail - 0.5) * 0.16);
    float shelf = smoothstep(0.45, 0.515, cont) * (1.0 - landMask);
    float polar = smoothstep(0.77, 0.92, abs(normal.y) + (detail - 0.5) * 0.14);
    vec3 deepSea = uBaseColor * 0.42;
    vec3 shallowSea = mix(uBaseColor * 0.95, vec3(0.22, 0.54, 0.68), 0.5);
    vec3 ocean = mix(deepSea, shallowSea, shelf * 0.72 + detail * 0.16);
    vec3 land = mix(uLandColor * 0.68, vec3(0.44, 0.40, 0.31), smoothstep(0.55, 0.85, detail));
    albedo = mix(ocean, land, landMask);
    albedo = mix(albedo, vec3(0.84, 0.90, 0.95), polar);
    spec = (1.0 - landMask) * (1.0 - polar) * 0.48;
    // Delicate swirling cirrus cloud deck
    float cWarp = fbm3(p * 3.1 + vec3(uTime * 0.018, 2.2, -1.4));
    float clouds = smoothstep(0.57, 0.86, fbm3(p * 4.2 + vec3(uTime * 0.025 + cWarp * 0.9, 0.0, 2.1)));
    albedo = mix(albedo, vec3(0.92, 0.95, 0.99), clouds * 0.58);
    // Warm night-side city clusters
    float night = smoothstep(0.08, -0.28, dot(normal, lDir));
    float cities = smoothstep(0.68, 0.83, fbm3(p * 21.0 + 1.3)) * landMask * (1.0 - polar) * night;
    emissive += vec3(1.0, 0.72, 0.34) * cities * 0.95;
  } else if (uKind == 1) {
    // Barren silicate & craters
    float n1 = fbm3(p * 3.6);
    float n2 = fbm3(p * 11.0);
    float crater = abs(sin(n2 * 14.0)) * smoothstep(0.45, 0.85, n1);
    albedo = mix(uLandColor, uBaseColor, n1 * 0.7 + crater * 0.3);
  } else if (uKind == 2) {
    // Volcanic plutonic fissures
    float rock = fbm3(p * 4.2);
    float cracks = fbm3(p * 9.5 + 1.9);
    float lava = smoothstep(0.56, 0.67, cracks) * smoothstep(0.32, 0.68, rock);
    albedo = mix(uBaseColor * 0.6, uBaseColor * 1.35, rock);
    emissive += uLandColor * lava * 1.55;
  } else if (uKind == 3) {
    // Gas giant storm bands
    float turb = fbm3(p * vec3(2.2, 6.8, 2.2) + vec3(uTime * 0.03, 0.0, 0.0));
    float band = sin((normal.y * 12.0 + turb * 3.6)) * 0.5 + 0.5;
    float fine = fbm3(p * vec3(3.4, 15.0, 3.4));
    albedo = mix(uLandColor, uBaseColor, band * 0.72 + fine * 0.28);
    albedo = mix(albedo, vec3(0.84, 0.78, 0.68), smoothstep(0.75, 0.96, band) * 0.35);
  } else if (uKind == 4) {
    // Cryo methane ice plates
    float n = fbm3(p * 3.8);
    float crack = smoothstep(0.47, 0.51, fbm3(p * 9.0)) * smoothstep(0.53, 0.50, fbm3(p * 9.0));
    albedo = mix(uLandColor, uBaseColor, n);
    albedo = mix(albedo, vec3(0.86, 0.96, 1.0), crack * 0.75);
    spec = 0.42;
  } else if (uKind == 7) {
    // QuasiSpace Crystalline Quartz world with internal luminous facets
    float f1 = fbm3(p * 4.4 + vec3(1.2, -0.8, 2.3));
    float f2 = fbm3(p * 9.2 - vec3(2.1, 1.6, 0.5));
    float facet = abs(sin((p.x * 7.0 + p.y * 5.0 + f1 * 2.5) * 3.14159));
    float vein = smoothstep(0.58, 0.74, f2) * smoothstep(0.28, 0.85, facet);
    albedo = mix(uLandColor * 0.75, uBaseColor * 1.25, facet * 0.55 + f1 * 0.45);
    albedo = mix(albedo, vec3(0.82, 0.96, 1.0), vein * 0.45);
    emissive += mix(vec3(0.32, 0.92, 1.0), vec3(0.76, 0.48, 1.0), f1) * (vein * 0.95 + fresnel * 0.25);
    spec = 0.78;
  } else if (uKind == 8) {
    // QuasiSpace Void Nexus singularity world with swirling teal-violet rift filaments
    float ang = atan(p.y, p.x);
    float swirl = fbm3(vec3(cos(ang + fbm3(p * 3.2) * 2.4) * 2.2, sin(ang + uTime * 0.08) * 2.2, p.z * 3.2 + uTime * 0.05));
    float rift = smoothstep(0.52, 0.72, swirl);
    float crackN = fbm3(p * 8.5 + vec3(0.0, uTime * 0.06, 1.4));
    float cracks = smoothstep(0.47, 0.52, crackN) * (1.0 - smoothstep(0.52, 0.58, crackN));
    albedo = mix(vec3(0.04, 0.03, 0.09), uBaseColor * 0.85, rift * 0.75);
    emissive += mix(vec3(0.20, 0.92, 0.92), vec3(0.72, 0.34, 1.0), rift) * (rift * 0.65 + cracks * 1.4);
    spec = 0.35;
  } else if (uKind == 9) {
    // Precursor Ring / Arcology Megastructure shell with glowing circuit lattices
    float n = fbm3(p * 3.5);
    vec2 gUv = vec2(atan(p.x, p.z) * 3.2, p.y * 8.0);
    float gx = abs(fract(gUv.x * 1.5) - 0.5);
    float gy = abs(fract(gUv.y * 1.5) - 0.5);
    float pyBand = p.y * 7.5;
    float eqBand = exp(-(pyBand * pyBand));
    float grid = smoothstep(0.43, 0.49, max(gx, gy));
    float node = smoothstep(0.66, 0.82, fbm3(p * 12.0));
    albedo = mix(uLandColor * 0.7, uBaseColor * 1.15, n * 0.55 + eqBand * 0.45);
    albedo = mix(albedo, vec3(0.76, 0.68, 0.44), eqBand * 0.35);
    emissive += mix(vec3(0.32, 0.94, 0.96), vec3(1.0, 0.82, 0.42), eqBand) * (grid * 0.38 + eqBand * node * 1.1);
    spec = 0.62;
  }

  vec3 col = albedo * (0.045 + diff * 1.05);
  col += vec3(1.0, 0.96, 0.90) * pow(max(0.0, dot(normal, halfV)), 38.0) * spec * ndl;
  col += uAtmoColor * fresnel * (0.28 + 0.85 * diff);
  col += emissive;

  // Slave Shield animated crimson hexagonal lattice dome
  if (uKind == 5) {
    vec2 sUv = sp * 6.5;
    vec2 r1 = vec2(1.0, 1.73205);
    vec2 h = r1 * 0.5;
    vec2 a = mod(sUv, r1) - h;
    vec2 b = mod(sUv - h, r1) - h;
    vec2 gv = dot(a, a) < dot(b, b) ? a : b;
    float edge = smoothstep(0.44, 0.50, hexLattice(gv));
    float pulse = 0.65 + 0.35 * sin(uTime * 1.9 + sp.y * 5.0);
    vec3 shCol = uAtmoColor;
    col = mix(col, shCol, (edge * 0.48 + fresnel * 0.52) * pulse);
    col += shCol * edge * 0.38 * pulse;
  }

  float aa = smoothstep(planetR, planetR - 0.015, r);
  fragColor = vec4(col, aa);
}`;

const SHIP_VS = `#version 300 es
in vec2 aPos;
out vec2 vUv;
uniform vec2 uCenter;
uniform float uSize;
uniform float uAngle;
uniform vec2 uResolution;
void main() {
  vUv = aPos * 0.5 + 0.5;
  float c = cos(uAngle);
  float s = sin(uAngle);
  vec2 rot = vec2(aPos.x * c - aPos.y * s, aPos.x * s + aPos.y * c);
  vec2 px = uCenter + rot * (uSize * 0.5);
  vec2 ndc = (px / uResolution) * 2.0 - 1.0;
  ndc.y = -ndc.y;
  gl_Position = vec4(ndc, 0.0, 1.0);
}`;

const SHIP_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uDiffuse;
uniform sampler2D uNormal;
uniform sampler2D uEmissive;
uniform float uAngle;
uniform vec2 uWorldPos;
uniform vec2 uSunDir;
uniform float uDamageFlash;
uniform float uShieldPulse;
uniform vec3 uShieldColor;
uniform float uAlpha;
uniform int uNumLights;
uniform vec4 uLightPosRad[8];
uniform vec3 uLightCol[8];
uniform float uTime;

void main() {
  vec4 diff = texture(uDiffuse, vUv);
  if (diff.a < 0.03) discard;

  vec3 nTex = texture(uNormal, vUv).xyz * 2.0 - 1.0;
  // Rotate tangent-space XY normal into world space (flip Y for screen coords down)
  float c = cos(uAngle);
  float s = sin(uAngle);
  vec2 localN = vec2(nTex.x, -nTex.y);
  vec2 worldN = vec2(localN.x * c - localN.y * s, localN.x * s + localN.y * c);
  vec3 N = normalize(vec3(worldN.x, -worldN.y, max(0.2, nTex.z)));

  // Ambient starlight + primary directional sun light
  vec3 L = normalize(vec3(uSunDir.x, -uSunDir.y, 0.72));
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 H = normalize(L + V);
  float ndl = max(0.0, dot(N, L));
  float rim = pow(1.0 - max(0.0, N.z), 2.4);
  float spec = pow(max(0.0, dot(N, H)), 24.0) * ndl;

  vec3 col = diff.rgb * (0.48 + 0.94 * ndl) + vec3(0.88, 0.92, 1.0) * spec * 0.52;
  col += vec3(0.36, 0.54, 0.72) * rim * 0.28;

  // Dynamic point lights from nearby weapons, missiles, and detonations
  for (int i = 0; i < 8; i++) {
    if (i >= uNumLights) break;
    vec2 toL = uLightPosRad[i].xy - uWorldPos;
    float dist = length(toL);
    float rad = uLightPosRad[i].z;
    if (dist < rad) {
      float att = pow(1.0 - dist / rad, 1.8) * uLightPosRad[i].w;
      vec3 pl = normalize(vec3(toL.x, -toL.y, 65.0));
      float pDiff = max(0.15, dot(N, pl));
      vec3 pH = normalize(pl + V);
      float pSpec = pow(max(0.0, dot(N, pH)), 22.0);
      col += (diff.rgb * pDiff + vec3(1.0) * pSpec * 0.65) * uLightCol[i] * att;
    }
  }

  // Emissive reactor vents / crystal core / running lights
  vec3 em = texture(uEmissive, vUv).rgb;
  col += em * (1.1 + 0.22 * sin(uTime * 3.8));

  // Hull damage impact flash
  col = mix(col, vec3(1.0, 0.62, 0.34), uDamageFlash * 0.72);

  // Polarized shield sheen overlay
  if (uShieldPulse > 0.01) {
    col += uShieldColor * (rim * 0.9 + 0.28) * uShieldPulse;
  }

  fragColor = vec4(col, diff.a * uAlpha);
}`;

const PLUME_VS = `#version 300 es
in vec2 aPos;
out vec2 vLocal;
uniform vec2 uCenter;
uniform float uLength;
uniform float uWidth;
uniform float uAngle;
uniform vec2 uResolution;
void main() {
  vLocal = aPos * 0.5 + 0.5; // x: 0 at nozzle -> 1 at tip, y: 0..1 across width
  vec2 offset = vec2(vLocal.x * uLength, (vLocal.y - 0.5) * uWidth);
  float c = cos(uAngle);
  float s = sin(uAngle);
  vec2 rot = vec2(offset.x * c - offset.y * s, offset.x * s + offset.y * c);
  vec2 px = uCenter + rot;
  vec2 ndc = (px / uResolution) * 2.0 - 1.0;
  ndc.y = -ndc.y;
  gl_Position = vec4(ndc, 0.0, 1.0);
}`;

const PLUME_FS = `#version 300 es
precision highp float;
in vec2 vLocal;
out vec4 fragColor;
uniform vec3 uColor;
uniform float uIntensity;
uniform float uTime;
void main() {
  float x = vLocal.x;
  float y = abs(vLocal.y - 0.5) * 2.0;
  float taper = max(0.06, 1.0 - x * 0.88);
  float edge = 1.0 - smoothstep(0.0, taper, y);
  float flicker = 0.88 + 0.12 * sin(uTime * 48.0 - x * 16.0);
  float core = pow(max(0.0, 1.0 - y / max(0.05, taper * 0.55)), 2.2) * (1.0 - smoothstep(0.0, 0.65, x));
  float outer = pow(edge, 1.6) * (1.0 - x) * flicker;
  vec3 col = uColor * outer * 1.15 + vec3(1.0) * core * 1.35;
  float alpha = clamp((outer * 0.82 + core * 0.9) * uIntensity, 0.0, 1.0);
  fragColor = vec4(col, alpha);
}`;

// === Instanced Armada Shaders (2,048 ships, 8,192 projectiles, 2,048 beams, 1,024 fighters, 4,096 particles) ===

const INST_SHIP_VS = `#version 300 es
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec4 aInst0; // worldX, worldY, worldSize, heading
layout(location = 2) in vec4 aInst1; // r, g, b, layerIdx
layout(location = 3) in vec4 aInst2; // hitFlash, shieldAlpha, hullRatio, thrust
layout(location = 4) in vec4 aInst3; // alpha, flags (1=player,2=focus,4=selected,8=boss,16=cloaked), team, roleHint

uniform vec2 uResolution;
uniform vec2 uCam;
uniform float uZoom;
uniform vec2 uShake;

out vec2 vLocal;
out vec2 vSunDir;
out float vTexAngle;
out vec3 vFacCol;
out float vLayer;
out float vHitFlash;
out float vShield;
out float vHullRatio;
out float vThrust;
out float vAlpha;
out float vFlags;
out float vTeam;
out float vRole;
out float vScreenSize;

void main() {
  const float PAD = 1.40;
  float flags = aInst3.y;
  bool isBoss = mod(floor(flags / 8.0), 2.0) >= 0.5;
  bool isPlayer = mod(flags, 2.0) >= 0.5;

  float rawPx = aInst0.z * uZoom;
  float wideScale = (isBoss || isPlayer) ? 1.0 : mix(0.79, 1.0, smoothstep(0.22, 0.38, uZoom));
  float minPx = isBoss ? 30.0 : (isPlayer ? 14.0 : (uZoom < 0.25 ? 5.8 : 7.8));
  float screenPx = max(rawPx * wideScale, minPx);
  float texAngle = aInst0.w + 1.57079632679;
  float c = cos(texAngle);
  float s = sin(texAngle);

  vLocal = aPos * PAD;
  vec2 rot = vec2(vLocal.x * c - vLocal.y * s, vLocal.x * s + vLocal.y * c);
  vec2 centerPx = (aInst0.xy - uCam) * uZoom + uResolution * 0.5 + uShake;
  vec2 px = centerPx + rot * (screenPx * 0.5);
  vec2 ndc = (px / uResolution) * 2.0 - 1.0;
  ndc.y = -ndc.y;
  gl_Position = vec4(ndc, 0.0, 1.0);

  vec2 toStar = -aInst0.xy;
  float starLen = max(1.0, length(toStar));
  vSunDir = toStar / starLen;
  vTexAngle = texAngle;
  vFacCol = aInst1.rgb;
  vLayer = aInst1.w;
  vHitFlash = aInst2.x;
  vShield = aInst2.y;
  vHullRatio = aInst2.z;
  vThrust = aInst2.w;
  vAlpha = aInst3.x;
  vFlags = flags;
  vTeam = aInst3.z;
  vRole = aInst3.w;
  vScreenSize = screenPx;
}`;

const INST_SHIP_FS = `#version 300 es
precision highp float;
precision highp sampler2DArray;

in vec2 vLocal;
in vec2 vSunDir;
in float vTexAngle;
in vec3 vFacCol;
in float vLayer;
in float vHitFlash;
in float vShield;
in float vHullRatio;
in float vThrust;
in float vAlpha;
in float vFlags;
in float vTeam;
in float vRole;
in float vScreenSize;

uniform sampler2DArray uDiffArr;
uniform sampler2DArray uNormArr;
uniform sampler2DArray uEmisArr;
uniform float uZoom;
uniform float uTime;

out vec4 fragColor;

float sdSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(0.0001, dot(ba, ba)), 0.0, 1.0);
  return length(pa - ba * h);
}

// High-contrast crisp faction tactical chevron/silhouette in vLocal (nose = -Y)
float tacticalShape(vec2 p, float role, bool isBoss) {
  float x = abs(p.x);
  float y = p.y;
  if (isBoss) {
    // Octagonal monolith citadel silhouette
    float d = max(max(x, abs(y)), (x + abs(y)) * 0.72) - 0.84;
    return d;
  }
  if (role > 3.5) {
    // Carrier / dreadnought broad winged arrow
    float edge = 0.22 + (y + 0.86) * 0.56;
    float wing = max(x - edge, max(-0.88 - y, y - 0.76));
    float notch = 0.36 - length(vec2(x, y - 0.88) * vec2(1.1, 1.4));
    return max(wing, -notch);
  }
  if (role > 1.5 && role < 2.5) {
    // Artillery slim spearhead
    float edge = 0.08 + (y + 0.90) * 0.42;
    return max(x - edge, max(-0.90 - y, y - 0.72));
  }
  // Swept tactical chevron (fighters/brawlers/flankers)
  float outer = min(
    sdSegment(vec2(x, y), vec2(0.0, -0.82), vec2(0.76, 0.62)),
    sdSegment(vec2(x, y), vec2(0.76, 0.62), vec2(0.0, 0.26))
  );
  // Closed triangle hull fill
  float inside = step(y, 0.64) * step(x, (y + 0.84) * 0.53) * step(y, 0.26 + x * 0.48);
  return inside > 0.5 ? -outer : outer;
}

void main() {
  bool isPlayer = mod(vFlags, 2.0) >= 0.5;
  bool isFocus = mod(floor(vFlags / 2.0), 2.0) >= 0.5;
  bool isBoss = mod(floor(vFlags / 8.0), 2.0) >= 0.5;
  bool isCloaked = mod(floor(vFlags / 16.0), 2.0) >= 0.5;

  float r = length(vLocal);
  if (r > 1.42) discard;

  // LOD crossfade: crisp tactical icons below 0.35 zoom, full normal-mapped hulls above 0.40
  float lod = isBoss ? smoothstep(0.10, 0.22, uZoom) : smoothstep(0.24, 0.40, uZoom);
  float aa = max(0.04, 2.0 / max(8.0, vScreenSize));

  // === Tactical Chevron Layer (wide armada theater zoom) ===
  vec4 iconCol = vec4(0.0);
  if (lod < 0.995) {
    float d = tacticalShape(vLocal, vRole, isBoss);
    float fill = 1.0 - smoothstep(-aa * 0.8, aa * 0.8, d);
    float border = 1.0 - smoothstep(0.02, 0.14 + aa, abs(d));
    float core = exp(-dot(vLocal - vec2(0.0, -0.10), vLocal - vec2(0.0, -0.10)) * 10.5);
    float halo = exp(-r * r * 3.6) * (isPlayer ? 0.50 : 0.19);

    vec3 baseCol = mix(vFacCol, vec3(1.0, 0.62, 0.34), vHitFlash * 0.85);
    vec3 rimCol = vTeam < 0.5 ? mix(baseCol, vec3(0.75, 0.97, 1.0), 0.35) : mix(baseCol, vec3(1.0, 0.72, 0.52), 0.30);
    if (isPlayer) {
      baseCol = mix(baseCol, vec3(0.55, 0.96, 1.0), 0.45);
      rimCol = vec3(1.0, 1.0, 1.0);
    }

    vec3 c = baseCol * halo * 1.15;
    float a = halo * 0.62;
    // Crisp dark contrast stroke for dense overlaps
    float backStroke = (1.0 - smoothstep(0.05, 0.22 + aa, d)) * (1.0 - fill);
    c = mix(c, vec3(0.02, 0.04, 0.08), backStroke * 0.72);
    a = max(a, backStroke * 0.72);
    // Vivid filled hull silhouette + hot center
    vec3 hullIcon = mix(baseCol * 0.92, rimCol, border * 0.65) + vec3(1.0) * core * 0.65;
    c = mix(c, hullIcon, fill);
    a = max(a, fill * 0.97);
    iconCol = vec4(c, a);
  }

  // === Full Normal-Mapped Hull Layer (close/mid zoom) ===
  vec4 hullCol = vec4(0.0);
  if (lod > 0.005) {
    vec2 uv = vLocal * 0.5 + 0.5;
    float inBox = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
    vec2 uvC = clamp(uv, 0.0, 1.0);
    float layer = max(0.0, floor(vLayer + 0.5));
    vec4 diff = texture(uDiffArr, vec3(uvC, layer));
    diff.a *= inBox;
    if (diff.a > 0.04) {
      vec3 nTex = texture(uNormArr, vec3(uvC, layer)).xyz * 2.0 - 1.0;
      float ca = cos(vTexAngle);
      float sa = sin(vTexAngle);
      vec2 localN = vec2(nTex.x, -nTex.y);
      vec2 worldN = vec2(localN.x * ca - localN.y * sa, localN.x * sa + localN.y * ca);
      vec3 N = normalize(vec3(worldN.x, -worldN.y, max(0.22, nTex.z)));

      vec3 L = normalize(vec3(vSunDir.x, -vSunDir.y, 0.72));
      vec3 V = vec3(0.0, 0.0, 1.0);
      vec3 H = normalize(L + V);
      float ndl = max(0.0, dot(N, L));
      float rim = pow(max(0.0, 1.0 - max(0.0, N.z)), 2.3);
      float spec = pow(max(0.0, dot(N, H)), 24.0) * ndl;

      vec3 col = diff.rgb * (0.50 + 0.92 * ndl) + vec3(0.90, 0.94, 1.0) * spec * 0.48;
      col += mix(vec3(0.36, 0.56, 0.74), vFacCol, 0.38) * rim * 0.34;
      col += texture(uEmisArr, vec3(uvC, layer)).rgb * (1.1 + 0.20 * sin(uTime * 3.8));

      // Low-hull subtle ember pulse
      if (vHullRatio < 0.38) {
        float dmg = (1.0 - vHullRatio / 0.38) * (0.3 + 0.25 * sin(uTime * 9.0 + vLayer * 3.1));
        col = mix(col, vec3(1.0, 0.32, 0.12), dmg * 0.28);
      }
      // Impact flash
      col = mix(col, vec3(1.0, 0.64, 0.34), vHitFlash * 0.78);
      // Subtle engine flare at tail nozzle inside quad
      if (vThrust > 0.05) {
        float tailDist = length((vLocal - vec2(0.0, 0.88)) * vec2(1.4, 1.0));
        float flare = exp(-tailDist * tailDist * 14.0) * vThrust;
        col += mix(vFacCol, vec3(1.0), 0.55) * flare * 0.65;
      }
      // Subtle active shield sheen
      if (vShield > 0.02) {
        vec3 shTint = vTeam < 0.5 ? vec3(0.42, 0.88, 1.0) : vec3(1.0, 0.56, 0.30);
        col += shTint * (rim * 0.95 + 0.25) * vShield;
      }
      hullCol = vec4(col, diff.a);
    }
  }

  vec4 outCol = mix(iconCol, hullCol, lod);

  // Crisp Shield Energy Ring (visible whenever shield is active/hit!)
  if (vShield > 0.02) {
    float ring = 1.0 - smoothstep(0.0, 0.11, abs(r - 1.06));
    float inner = (1.0 - smoothstep(0.65, 1.06, r)) * 0.12 * vShield;
    float pulse = 0.82 + 0.18 * sin(uTime * 8.0 + atan(vLocal.y, vLocal.x) * 4.0);
    vec3 shCol = vTeam < 0.5 ? vec3(0.42, 0.88, 1.0) : vec3(1.0, 0.50, 0.26);
    float sa = clamp((ring * 0.78 + inner) * vShield * pulse, 0.0, 0.95);
    outCol.rgb = mix(outCol.rgb, shCol * 1.25, sa);
    outCol.a = max(outCol.a, sa);
  }

  // Player / Focus subtle glowing halo ring
  if (isPlayer || isFocus) {
    float ringR = isPlayer ? 1.18 : 1.22;
    float pulse = 0.82 + 0.18 * sin(uTime * (isPlayer ? 4.5 : 7.0));
    float rr = (1.0 - smoothstep(0.0, 0.085, abs(r - ringR))) * pulse;
    vec3 rCol = isPlayer ? vec3(0.40, 0.92, 1.0) : vec3(1.0, 0.36, 0.28);
    outCol.rgb = mix(outCol.rgb, rCol * 1.35, rr * 0.9);
    outCol.a = max(outCol.a, rr * 0.92);
  }

  // Cloaked phase shimmer
  float alphaMult = vAlpha * (isCloaked ? (0.28 + 0.08 * sin(uTime * 6.0 + vLocal.y * 8.0)) : 1.0);
  outCol.a *= alphaMult;
  if (outCol.a < 0.015) discard;
  fragColor = outCol;
}`;

const INST_PLUME_VS = `#version 300 es
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec4 aInst0; // worldX, worldY, angle(tail dir), length
layout(location = 2) in vec4 aInst1; // r, g, b, widthAndIntensity (pack: width + fract?) -> separate?
layout(location = 3) in vec2 aInst2; // width, intensity

uniform vec2 uResolution;
uniform vec2 uCam;
uniform float uZoom;
uniform vec2 uShake;

out vec2 vLocal;
out vec3 vColor;
out float vIntensity;

void main() {
  vLocal = aPos * 0.5 + 0.5; // x: 0 at nozzle -> 1 at tip
  float lenPx = max(6.0, aInst0.w * uZoom);
  float widPx = max(2.5, aInst2.x * uZoom);
  vec2 offset = vec2(vLocal.x * lenPx, (vLocal.y - 0.5) * widPx);
  float c = cos(aInst0.z);
  float s = sin(aInst0.z);
  vec2 rot = vec2(offset.x * c - offset.y * s, offset.x * s + offset.y * c);
  vec2 centerPx = (aInst0.xy - uCam) * uZoom + uResolution * 0.5 + uShake;
  vec2 px = centerPx + rot;
  vec2 ndc = (px / uResolution) * 2.0 - 1.0;
  ndc.y = -ndc.y;
  gl_Position = vec4(ndc, 0.0, 1.0);
  vColor = aInst1.rgb;
  vIntensity = aInst2.y;
}`;

const INST_PLUME_FS = `#version 300 es
precision highp float;
in vec2 vLocal;
in vec3 vColor;
in float vIntensity;
uniform float uTime;
out vec4 fragColor;
void main() {
  float x = vLocal.x;
  float y = abs(vLocal.y - 0.5) * 2.0;
  float taper = max(0.08, 1.0 - x * 0.88);
  float edge = 1.0 - smoothstep(0.0, taper, y);
  float flicker = 0.86 + 0.14 * sin(uTime * 42.0 - x * 14.0);
  float core = pow(max(0.0, 1.0 - y / max(0.06, taper * 0.55)), 2.2) * (1.0 - smoothstep(0.0, 0.62, x));
  float outer = pow(edge, 1.65) * (1.0 - x) * flicker;
  vec3 col = vColor * outer * 1.15 + vec3(1.0) * core * 1.25;
  float alpha = clamp((outer * 0.72 + core * 0.85) * vIntensity, 0.0, 1.0);
  if (alpha < 0.01) discard;
  fragColor = vec4(col, alpha);
}`;

const INST_PROJ_VS = `#version 300 es
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec4 aInst0; // worldX, worldY, angle, length
layout(location = 2) in vec4 aInst1; // r, g, b, width
layout(location = 3) in vec2 aInst2; // kind (0=bolt,1=orb,2=ring,3=chakram), alpha

uniform vec2 uResolution;
uniform vec2 uCam;
uniform float uZoom;
uniform vec2 uShake;

out vec2 vPos;
out vec3 vColor;
out float vKind;
out float vAlpha;

void main() {
  vPos = aPos;
  float kind = aInst2.x;
  float lenPx = kind > 0.5 && kind < 2.5 ? max(aInst0.w * uZoom, kind > 1.5 ? 10.0 : 5.5) : max(aInst0.w * uZoom, 6.0);
  float widPx = kind > 0.5 && kind < 2.5 ? lenPx : max(aInst1.w * uZoom, 2.6);
  vec2 local = vec2(aPos.x * lenPx * 0.5, aPos.y * widPx * 0.5);
  float c = cos(aInst0.z);
  float s = sin(aInst0.z);
  vec2 rot = vec2(local.x * c - local.y * s, local.x * s + local.y * c);
  vec2 centerPx = (aInst0.xy - uCam) * uZoom + uResolution * 0.5 + uShake;
  vec2 px = centerPx + rot;
  vec2 ndc = (px / uResolution) * 2.0 - 1.0;
  ndc.y = -ndc.y;
  gl_Position = vec4(ndc, 0.0, 1.0);
  vColor = aInst1.rgb;
  vKind = kind;
  vAlpha = aInst2.y;
}`;

const INST_PROJ_FS = `#version 300 es
precision highp float;
in vec2 vPos;
in vec3 vColor;
in float vKind;
in float vAlpha;
uniform float uTime;
out vec4 fragColor;
void main() {
  float r = length(vPos);
  if (vKind < 0.5) {
    // Elongated plasma / railgun / missile streak
    float core = exp(-vPos.y * vPos.y * 10.0) * (1.0 - smoothstep(0.15, 1.0, abs(vPos.x)));
    float tip = exp(-((vPos.x - 0.35) * (vPos.x - 0.35) * 4.5 + vPos.y * vPos.y * 5.0));
    float glow = exp(-(vPos.x * vPos.x * 1.4 + vPos.y * vPos.y * 3.0));
    vec3 col = vColor * (glow * 0.85 + core * 0.9) + vec3(1.0) * (core * 0.65 + tip * 0.85);
    float a = clamp((glow * 0.7 + core * 0.9) * vAlpha, 0.0, 1.0);
    if (a < 0.01) discard;
    fragColor = vec4(col, a);
  } else if (vKind < 1.5) {
    // Luminous orb (hellbore, plasma sphere, disruptor, shard)
    if (r > 1.0) discard;
    float core = exp(-r * r * 9.0);
    float halo = exp(-r * r * 2.6) * (1.0 - r);
    vec3 col = vColor * halo * 1.35 + vec3(1.0) * core * 1.4;
    fragColor = vec4(col, clamp((halo + core) * vAlpha, 0.0, 1.0));
  } else if (vKind < 2.5) {
    // Expanding shock-ring (FRIED / EMP Nova)
    if (r > 1.0) discard;
    float ring = 1.0 - smoothstep(0.0, 0.24, abs(r - 0.82));
    float inner = (1.0 - smoothstep(0.3, 0.85, r)) * 0.22;
    vec3 col = vColor * (ring * 1.35 + inner) + vec3(1.0, 0.95, 0.82) * pow(ring, 3.0) * 0.9;
    fragColor = vec4(col, clamp((ring + inner) * vAlpha, 0.0, 1.0));
  } else {
    // Spinning sawblade chakram / mine
    if (r > 1.0) discard;
    float ang = atan(vPos.y, vPos.x) + uTime * 16.0;
    float teeth = 0.72 + 0.24 * sin(ang * 8.0);
    float disc = 1.0 - smoothstep(teeth - 0.14, teeth, r);
    float rim = (1.0 - smoothstep(0.0, 0.22, abs(r - teeth + 0.1))) * disc;
    vec3 col = vColor * (disc * 0.9 + rim * 1.2) + vec3(1.0) * rim * 0.8;
    fragColor = vec4(col, clamp((disc * 0.88 + rim * 0.6) * vAlpha, 0.0, 1.0));
  }
}`;

const INST_BEAM_VS = `#version 300 es
layout(location = 0) in vec2 aPos; // x: -1..1 along beam, y: -1..1 across
layout(location = 1) in vec4 aInst0; // x1, y1, x2, y2
layout(location = 2) in vec4 aInst1; // r, g, b, alpha
layout(location = 3) in vec2 aInst2; // width, kind (0=beam, 1=lightning)

uniform vec2 uResolution;
uniform vec2 uCam;
uniform float uZoom;
uniform vec2 uShake;

out vec2 vPos;
out vec3 vColor;
out float vAlpha;
out float vKind;

void main() {
  vPos = aPos;
  vec2 p1 = (aInst0.xy - uCam) * uZoom + uResolution * 0.5 + uShake;
  vec2 p2 = (aInst0.zw - uCam) * uZoom + uResolution * 0.5 + uShake;
  vec2 d = p2 - p1;
  float len = max(1.0, length(d));
  vec2 dir = d / len;
  vec2 nrm = vec2(-dir.y, dir.x);
  float widPx = max(aInst2.x * uZoom, aInst2.y > 0.5 ? 5.0 : 2.8);
  vec2 px = mix(p1, p2, aPos.x * 0.5 + 0.5) + nrm * (aPos.y * widPx * 0.5);
  vec2 ndc = (px / uResolution) * 2.0 - 1.0;
  ndc.y = -ndc.y;
  gl_Position = vec4(ndc, 0.0, 1.0);
  vColor = aInst1.rgb;
  vAlpha = aInst1.w;
  vKind = aInst2.y;
}`;

const INST_BEAM_FS = `#version 300 es
precision highp float;
in vec2 vPos;
in vec3 vColor;
in float vAlpha;
in float vKind;
uniform float uTime;
out vec4 fragColor;
void main() {
  float y = abs(vPos.y);
  if (vKind > 0.5) {
    // Crackling lightning / DOGI tether
    float wave = sin(vPos.x * 22.0 + uTime * 38.0) * 0.32 + sin(vPos.x * 47.0 - uTime * 29.0) * 0.16;
    y = abs(vPos.y - wave);
  }
  float core = exp(-y * y * 24.0);
  float glow = exp(-y * y * 4.2);
  float ends = 1.0 - smoothstep(0.92, 1.0, abs(vPos.x));
  vec3 col = vColor * glow * 1.25 + vec3(1.0) * core * 1.4;
  float a = clamp((glow * 0.72 + core * 0.95) * ends * vAlpha, 0.0, 1.0);
  if (a < 0.01) discard;
  fragColor = vec4(col, a);
}`;

const INST_FIGHTER_VS = `#version 300 es
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec4 aInst0; // x, y, heading, size
layout(location = 2) in vec4 aInst1; // r, g, b, alpha

uniform vec2 uResolution;
uniform vec2 uCam;
uniform float uZoom;
uniform vec2 uShake;

out vec2 vLocal;
out vec3 vColor;
out float vAlpha;

void main() {
  vLocal = aPos;
  float sz = max(aInst0.w * uZoom, 4.5);
  float ang = aInst0.z + 1.57079632679;
  float c = cos(ang);
  float s = sin(ang);
  vec2 rot = vec2(aPos.x * c - aPos.y * s, aPos.x * s + aPos.y * c);
  vec2 centerPx = (aInst0.xy - uCam) * uZoom + uResolution * 0.5 + uShake;
  vec2 px = centerPx + rot * (sz * 0.5);
  vec2 ndc = (px / uResolution) * 2.0 - 1.0;
  ndc.y = -ndc.y;
  gl_Position = vec4(ndc, 0.0, 1.0);
  vColor = aInst1.rgb;
  vAlpha = aInst1.w;
}`;

const INST_FIGHTER_FS = `#version 300 es
precision highp float;
in vec2 vLocal;
in vec3 vColor;
in float vAlpha;
out vec4 fragColor;
void main() {
  float x = abs(vLocal.x);
  float y = vLocal.y;
  float tri = step(y, 0.65) * step(x, (y + 0.90) * 0.58) * step(y, 0.15 + x * 0.9);
  float spark = exp(-dot(vLocal - vec2(0.0, 0.55), vLocal - vec2(0.0, 0.55)) * 12.0);
  float a = max(tri * 0.92, spark * 0.7) * vAlpha;
  if (a < 0.02) discard;
  vec3 col = mix(vColor * 1.1, vec3(1.0), spark * 0.8 + (1.0 - step(0.18, x)) * 0.25 * tri);
  fragColor = vec4(col, a);
}`;

const INST_PART_VS = `#version 300 es
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec4 aInst0; // x, y, radius, alpha
layout(location = 2) in vec4 aInst1; // r, g, b, kind (0=fire/glow, 1=ring, 2=spark)

uniform vec2 uResolution;
uniform vec2 uCam;
uniform float uZoom;
uniform vec2 uShake;

out vec2 vPos;
out vec3 vColor;
out float vAlpha;
out float vKind;

void main() {
  vPos = aPos;
  float radPx = max(aInst0.z * uZoom, aInst1.w > 0.5 && aInst1.w < 1.5 ? 6.0 : 2.5);
  vec2 centerPx = (aInst0.xy - uCam) * uZoom + uResolution * 0.5 + uShake;
  vec2 px = centerPx + aPos * radPx;
  vec2 ndc = (px / uResolution) * 2.0 - 1.0;
  ndc.y = -ndc.y;
  gl_Position = vec4(ndc, 0.0, 1.0);
  vColor = aInst1.rgb;
  vAlpha = aInst0.w;
  vKind = aInst1.w;
}`;

const INST_PART_FS = `#version 300 es
precision highp float;
in vec2 vPos;
in vec3 vColor;
in float vAlpha;
in float vKind;
out vec4 fragColor;
void main() {
  float r = length(vPos);
  if (r > 1.0) discard;
  if (vKind > 0.5 && vKind < 1.5) {
    // Shockwave ring
    float ring = 1.0 - smoothstep(0.0, 0.22, abs(r - 0.80));
    float a = ring * vAlpha;
    if (a < 0.01) discard;
    fragColor = vec4(mix(vColor, vec3(1.0), ring * 0.45) * 1.25, a);
  } else {
    // Soft fireball / spark
    float fall = vKind > 1.5 ? exp(-r * r * 6.5) : exp(-r * r * 3.2) * (1.0 - r);
    vec3 col = vColor * fall * 1.2 + vec3(1.0, 0.94, 0.80) * pow(fall, 2.5) * 0.9;
    float a = clamp(fall * vAlpha, 0.0, 1.0);
    if (a < 0.01) discard;
    fragColor = vec4(col, a);
  }
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(s));
  }
  return s;
}

function link(gl, vsSrc, fsSrc) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(p));
  }
  return p;
}

const ATLAS_SIZE = 256;
const ATLAS_MAX_LAYERS = 24;
const ATLAS_MIP_LEVELS = 9; // 256..1
const MAX_BATCH_SHIPS = 2048;
const MAX_BATCH_PLUMES = 2048;
const MAX_BATCH_PROJS = 8192;
const MAX_BATCH_BEAMS = 2048;
const MAX_BATCH_FIGHTERS = 1024;
const MAX_BATCH_PARTS = 4096;

const SHIP_STRIDE = 16;   // 4 vec4s
const PLUME_STRIDE = 10;  // 2 vec4s + vec2
const PROJ_STRIDE = 10;   // 2 vec4s + vec2
const BEAM_STRIDE = 10;   // 2 vec4s + vec2
const FIGHTER_STRIDE = 8; // 2 vec4s
const PART_STRIDE = 8;    // 2 vec4s

const ROLE_HINT = {
  brawler: 0,
  flanker: 1,
  artillery: 2,
  support: 3,
  carrier: 4,
};

const _hexCache = new Map();
function hexToRgb01(hex) {
  if (!hex || typeof hex !== 'string') return [0.62, 0.70, 0.80];
  let cached = _hexCache.get(hex);
  if (cached) return cached;
  let h = hex.trim();
  if (h.startsWith('#')) h = h.slice(1);
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h, 16);
  if (Number.isNaN(n)) return [0.62, 0.70, 0.80];
  cached = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  _hexCache.set(hex, cached);
  return cached;
}

function getUniforms(gl, prog, names) {
  const out = {};
  for (const name of names) out[name] = gl.getUniformLocation(prog, name);
  return out;
}

// Procedural 512px Precursor Architect / Eternal Core mega-boss textures (diffuse + normal + emissive)
function generateArchitectTextures() {
  const s = 512;
  const makeC = () => {
    const c = document.createElement('canvas');
    c.width = s;
    c.height = s;
    return c;
  };
  const c = makeC();
  const ctx = c.getContext('2d');
  const em = makeC();
  const ectx = em.getContext('2d');
  ectx.fillStyle = '#000';
  ectx.fillRect(0, 0, s, s);

  ctx.save();
  ctx.translate(s / 2, s / 2);

  // Outer rotating Precursor gyroscope ring
  ctx.strokeStyle = '#38465a';
  ctx.lineWidth = 26;
  ctx.beginPath();
  ctx.arc(0, 0, 206, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#7cd8f0';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 218, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#d4a652';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 193, 0, Math.PI * 2);
  ctx.stroke();

  // Six crystalline pylon monolith arms
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i / 6) * Math.PI * 2);
    const ag = ctx.createLinearGradient(-22, -236, 22, -88);
    ag.addColorStop(0, '#9ee8ff');
    ag.addColorStop(0.35, '#4c5c7c');
    ag.addColorStop(1, '#1d2436');
    ctx.fillStyle = ag;
    ctx.strokeStyle = '#0d111a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, -242);
    ctx.lineTo(30, -172);
    ctx.lineTo(36, -86);
    ctx.lineTo(-36, -86);
    ctx.lineTo(-30, -172);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = i % 2 === 0 ? '#50f0ea' : '#b882ff';
    ctx.fillRect(-6, -212, 12, 76);
    ctx.restore();
  }

  // Central obsidian-gold octagonal vault
  const cg = ctx.createRadialGradient(-20, -20, 14, 0, 0, 134);
  cg.addColorStop(0, '#e6fbff');
  cg.addColorStop(0.24, '#6de8f2');
  cg.addColorStop(0.55, '#3b2e64');
  cg.addColorStop(0.88, '#1b1d2e');
  cg.addColorStop(1, '#0d0f18');
  ctx.fillStyle = cg;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const px = Math.cos(a) * 128;
    const py = Math.sin(a) * 128;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#d4a652';
  ctx.lineWidth = 5;
  ctx.stroke();

  // Inner Eternal Core singularity ring
  ctx.fillStyle = '#0a0e1a';
  ctx.beginPath();
  ctx.arc(0, 0, 56, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#5ef4f0';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.fillStyle = '#f2fcff';
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Emissive map
  ectx.save();
  ectx.translate(s / 2, s / 2);
  ectx.fillStyle = 'rgba(130, 245, 255, 0.98)';
  ectx.beginPath();
  ectx.arc(0, 0, 34, 0, Math.PI * 2);
  ectx.fill();
  ectx.strokeStyle = 'rgba(182, 128, 255, 0.85)';
  ectx.lineWidth = 8;
  ectx.beginPath();
  ectx.arc(0, 0, 56, 0, Math.PI * 2);
  ectx.stroke();
  for (let i = 0; i < 6; i++) {
    ectx.save();
    ectx.rotate((i / 6) * Math.PI * 2);
    ectx.fillStyle = i % 2 === 0 ? 'rgba(84, 248, 238, 0.92)' : 'rgba(184, 130, 255, 0.92)';
    ectx.fillRect(-6, -212, 12, 76);
    ectx.restore();
  }
  ectx.restore();

  // Lightweight Sobel normal map from diffuse alpha/luminance
  const src = ctx.getImageData(0, 0, s, s).data;
  const nCanvas = makeC();
  const nctx = nCanvas.getContext('2d');
  const out = nctx.createImageData(s, s);
  const od = out.data;
  const h = new Float32Array(s * s);
  for (let i = 0; i < s * s; i++) {
    const idx = i * 4;
    const a = src[idx + 3] / 255;
    const lum = (0.299 * src[idx] + 0.587 * src[idx + 1] + 0.114 * src[idx + 2]) / 255;
    h[i] = a * (0.45 + lum * 0.55);
  }
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const idx = (y * s + x) * 4;
      if (src[idx + 3] < 8) {
        od[idx] = 128; od[idx + 1] = 128; od[idx + 2] = 255; od[idx + 3] = 255;
        continue;
      }
      const x0 = Math.max(0, x - 2), x1 = Math.min(s - 1, x + 2);
      const y0 = Math.max(0, y - 2), y1 = Math.min(s - 1, y + 2);
      const dx = (h[y * s + x1] - h[y * s + x0]) * 4.5;
      const dy = (h[y1 * s + x] - h[y0 * s + x]) * 4.5;
      const inv = 1 / Math.hypot(-dx, dy, 1.0);
      od[idx] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      od[idx + 1] = Math.round((dy * inv * 0.5 + 0.5) * 255);
      od[idx + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      od[idx + 3] = 255;
    }
  }
  nctx.putImageData(out, 0, 0);
  return { diffuse: c, normal: nCanvas, emissive: em };
}

export class WebGLRenderer {
  constructor(glCanvas, fxCanvas) {
    this.glCanvas = glCanvas;
    this.fxCanvas = fxCanvas;
    this.fx = fxCanvas.getContext('2d');
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = 1280;
    this.height = 720;
    this.useGL = false;
    this.useInstancedGL = false;
    this.shipTextures = {};
    this.shipImages = {};
    this.shipSources = {};
    this.fighterImg = null;
    this.gl = null;
    this.whiteTex = null;
    this.blackTex = null;
    this.flatNormalTex = null;

    // Instanced armada batching state
    this.classLayerMap = new Map();
    this.nextLayer = 0;
    this._atlasMipDirty = false;
    this._atlasCanvas = null;
    this._atlasCtx = null;

    this._initGL();
    this._initProceduralAssets();
    if (this.useGL) this._initInstancedPipelines();
    this.resize();
  }

  _initGL() {
    try {
      const gl = this.glCanvas.getContext('webgl2', {
        alpha: false,
        antialias: true,
        premultipliedAlpha: false,
      });
      if (!gl) return;
      this.gl = gl;

      this.bgProg = link(gl, QUAD_VS, BG_FS);
      this.planetProg = link(gl, PLANET_VS, PLANET_FS);
      this.shipProg = link(gl, SHIP_VS, SHIP_FS);
      this.plumeProg = link(gl, PLUME_VS, PLUME_FS);

      const verts = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
      this.quadVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVbo);
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);

      this.blackTex = this._solidTex([0, 0, 0, 255]);
      this.flatNormalTex = this._solidTex([128, 128, 255, 255]);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      this.useGL = true;
    } catch (err) {
      console.warn('WebGL2 unavailable, falling back to Canvas2D:', err);
      this.useGL = false;
    }
  }

  _solidTex(rgba) {
    const gl = this.gl;
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(rgba));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return t;
  }

  _uploadTex(source) {
    if (!this.useGL) return null;
    const gl = this.gl;
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  _initProceduralAssets() {
    this.fighterImg = generateFighterTexture();
    const map = {
      spathi: generateSpathiTextures(),
      yehat: generateYehatTextures(),
      chmmr: generateChmmrTextures(),
      pkunk: generatePkunkTextures(),
      orz: generateOrzTextures(),
      mycon: generateMyconTextures(),
      ilwrath: generateIlwrathTextures(),
      melnorme: generateMelnormeTextures(),
      samatra: generateSaMatraTextures(),
      architect: generateArchitectTextures(),
    };
    for (const [id, tex] of Object.entries(map)) {
      this.shipImages[id] = tex.diffuse;
      this.shipSources[id] = tex;
      if (this.useGL) {
        this.shipTextures[id] = {
          diffuse: this._uploadTex(tex.diffuse),
          normal: this._uploadTex(tex.normal),
          emissive: this._uploadTex(tex.emissive),
        };
      }
    }
  }

  drawPlume({ sx, sy, angle, length, width, color, intensity = 1.0, time = 0 }) {
    if (!this.useGL || !this.plumeProg) return;
    const gl = this.gl;
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.useProgram(this.plumeProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVbo);
    const loc = gl.getAttribLocation(this.plumeProg, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(gl.getUniformLocation(this.plumeProg, 'uResolution'), this.width, this.height);
    gl.uniform2f(gl.getUniformLocation(this.plumeProg, 'uCenter'), sx, sy);
    gl.uniform1f(gl.getUniformLocation(this.plumeProg, 'uLength'), length);
    gl.uniform1f(gl.getUniformLocation(this.plumeProg, 'uWidth'), width);
    gl.uniform1f(gl.getUniformLocation(this.plumeProg, 'uAngle'), angle);
    gl.uniform3f(gl.getUniformLocation(this.plumeProg, 'uColor'), color[0], color[1], color[2]);
    gl.uniform1f(gl.getUniformLocation(this.plumeProg, 'uIntensity'), intensity);
    gl.uniform1f(gl.getUniformLocation(this.plumeProg, 'uTime'), time);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  async loadShipAssets() {
    const loadImg = (url) =>
      new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = url;
      });

    const jobs = Object.values(SHIP_CLASSES)
      .filter((s) => !s.procedural && s.texture)
      .map(async (s) => {
        const [d, n, e] = await Promise.all([
          loadImg(s.texture),
          loadImg(s.normalMap),
          loadImg(s.emissiveMap),
        ]);
        if (d) {
          this.shipImages[s.id] = d;
          this.shipSources[s.id] = { diffuse: d, normal: n || null, emissive: e || null };
          if (this.useGL) {
            this.shipTextures[s.id] = {
              diffuse: this._uploadTex(d),
              normal: n ? this._uploadTex(n) : this.flatNormalTex,
              emissive: e ? this._uploadTex(e) : this.blackTex,
            };
            if (this.useInstancedGL) this._syncShipAtlasLayer(s.id);
          }
        }
      });
    await Promise.all(jobs);
    if (this.useInstancedGL) this._flushAtlasMipmaps();
  }

  getShipPreviewUrl(classId) {
    const img = this.shipImages[classId];
    if (!img) return null;
    if (img instanceof HTMLImageElement) return img.src;
    if (img instanceof HTMLCanvasElement) {
      if (!img._cachedUrl) img._cachedUrl = img.toDataURL('image/png');
      return img._cachedUrl;
    }
    return null;
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.width = w;
    this.height = h;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.glCanvas.width = Math.round(w * this.dpr);
    this.glCanvas.height = Math.round(h * this.dpr);
    this.glCanvas.style.width = `${w}px`;
    this.glCanvas.style.height = `${h}px`;

    this.fxCanvas.width = Math.round(w * this.dpr);
    this.fxCanvas.height = Math.round(h * this.dpr);
    this.fxCanvas.style.width = `${w}px`;
    this.fxCanvas.style.height = `${h}px`;

    if (this.useGL) {
      this.gl.viewport(0, 0, this.glCanvas.width, this.glCanvas.height);
    }
    this.fx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  clearFX() {
    this.fx.clearRect(0, 0, this.width, this.height);
  }

  drawBackground(camX, camY, time, warp = 0, tint = [1.0, 1.0, 1.0]) {
    if (this.useGL) {
      const gl = this.gl;
      gl.useProgram(this.bgProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVbo);
      const loc = gl.getAttribLocation(this.bgProg, 'aPos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      gl.uniform2f(gl.getUniformLocation(this.bgProg, 'uResolution'), this.width, this.height);
      gl.uniform2f(gl.getUniformLocation(this.bgProg, 'uCam'), camX, camY);
      gl.uniform1f(gl.getUniformLocation(this.bgProg, 'uTime'), time);
      gl.uniform1f(gl.getUniformLocation(this.bgProg, 'uWarp'), warp);
      gl.uniform3f(gl.getUniformLocation(this.bgProg, 'uTint'), tint[0], tint[1], tint[2]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    } else {
      const ctx = this.fx;
      ctx.fillStyle = '#05080f';
      ctx.fillRect(0, 0, this.width, this.height);
      for (let i = 0; i < 140; i++) {
        const sx = ((i * 197.3 - camX * 0.08) % this.width + this.width) % this.width;
        const sy = ((i * 313.7 - camY * 0.08) % this.height + this.height) % this.height;
        const a = 0.25 + ((i * 43) % 70) / 100;
        ctx.fillStyle = `rgba(210,228,248,${a})`;
        ctx.fillRect(sx, sy, i % 9 === 0 ? 2 : 1.2, i % 9 === 0 ? 2 : 1.2);
      }
    }
  }

  drawCelestial({ x, y, radius, kind, baseColor, landColor, atmoColor, lightDir = [0.7, 0.4, 0.6], time = 0, rings = false }) {
    if (rings) {
      // Back ring arc drawn in FX underneath? We draw a subtle ellipse ring around sphere.
      this.fx.save();
      this.fx.translate(x, y);
      this.fx.rotate(-0.26);
      const rg = this.fx.createRadialGradient(0, 0, radius * 0.92, 0, 0, radius * 1.85);
      rg.addColorStop(0, 'rgba(200,180,150,0)');
      rg.addColorStop(0.28, 'rgba(205,186,154,0.28)');
      rg.addColorStop(0.55, 'rgba(145,128,108,0.12)');
      rg.addColorStop(0.78, 'rgba(215,196,162,0.25)');
      rg.addColorStop(1, 'rgba(180,160,130,0)');
      this.fx.fillStyle = rg;
      this.fx.beginPath();
      this.fx.ellipse(0, 0, radius * 1.82, radius * 0.46, 0, Math.PI, Math.PI * 2);
      this.fx.fill();
      this.fx.restore();
    }

    if (this.useGL) {
      const gl = this.gl;
      gl.useProgram(this.planetProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVbo);
      const loc = gl.getAttribLocation(this.planetProg, 'aPos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      gl.uniform2f(gl.getUniformLocation(this.planetProg, 'uResolution'), this.width, this.height);
      gl.uniform2f(gl.getUniformLocation(this.planetProg, 'uCenter'), x, y);
      gl.uniform1f(gl.getUniformLocation(this.planetProg, 'uRadius'), radius);
      gl.uniform3f(gl.getUniformLocation(this.planetProg, 'uBaseColor'), baseColor[0], baseColor[1], baseColor[2]);
      gl.uniform3f(gl.getUniformLocation(this.planetProg, 'uLandColor'), landColor[0], landColor[1], landColor[2]);
      gl.uniform3f(gl.getUniformLocation(this.planetProg, 'uAtmoColor'), atmoColor[0], atmoColor[1], atmoColor[2]);
      gl.uniform3f(gl.getUniformLocation(this.planetProg, 'uLightDir'), lightDir[0], lightDir[1], lightDir[2]);
      gl.uniform1f(gl.getUniformLocation(this.planetProg, 'uTime'), time);
      gl.uniform1i(gl.getUniformLocation(this.planetProg, 'uKind'), kind);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    } else {
      const ctx = this.fx;
      const g = ctx.createRadialGradient(x - radius * 0.25, y - radius * 0.25, radius * 0.08, x, y, radius * 0.8);
      g.addColorStop(0, `rgb(${Math.round(baseColor[0] * 255)},${Math.round(baseColor[1] * 255)},${Math.round(baseColor[2] * 255)})`);
      g.addColorStop(1, '#090e16');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, radius * (kind === 6 ? 0.56 : 0.78), 0, Math.PI * 2);
      ctx.fill();
    }

    if (rings) {
      this.fx.save();
      this.fx.translate(x, y);
      this.fx.rotate(-0.26);
      const rg = this.fx.createRadialGradient(0, 0, radius * 0.92, 0, 0, radius * 1.85);
      rg.addColorStop(0, 'rgba(200,180,150,0)');
      rg.addColorStop(0.28, 'rgba(205,186,154,0.34)');
      rg.addColorStop(0.55, 'rgba(145,128,108,0.14)');
      rg.addColorStop(0.78, 'rgba(215,196,162,0.3)');
      rg.addColorStop(1, 'rgba(180,160,130,0)');
      this.fx.fillStyle = rg;
      this.fx.beginPath();
      this.fx.ellipse(0, 0, radius * 1.82, radius * 0.46, 0, 0, Math.PI);
      this.fx.fill();
      this.fx.restore();
    }
  }

  drawShip({
    classId,
    sx,
    sy,
    worldX = 0,
    worldY = 0,
    size,
    heading,
    sunDir = [0.7, -0.5],
    damageFlash = 0,
    shieldPulse = 0,
    shieldColor = [0.45, 0.85, 1.0],
    alpha = 1.0,
    lights = [],
    time = 0,
  }) {
    const texAngle = heading + Math.PI / 2;
    const tset = this.shipTextures[classId];

    if (this.useGL && tset) {
      const gl = this.gl;
      gl.useProgram(this.shipProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVbo);
      const loc = gl.getAttribLocation(this.shipProg, 'aPos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tset.diffuse);
      gl.uniform1i(gl.getUniformLocation(this.shipProg, 'uDiffuse'), 0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, tset.normal);
      gl.uniform1i(gl.getUniformLocation(this.shipProg, 'uNormal'), 1);

      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, tset.emissive);
      gl.uniform1i(gl.getUniformLocation(this.shipProg, 'uEmissive'), 2);

      gl.uniform2f(gl.getUniformLocation(this.shipProg, 'uResolution'), this.width, this.height);
      gl.uniform2f(gl.getUniformLocation(this.shipProg, 'uCenter'), sx, sy);
      gl.uniform1f(gl.getUniformLocation(this.shipProg, 'uSize'), size);
      gl.uniform1f(gl.getUniformLocation(this.shipProg, 'uAngle'), texAngle);
      gl.uniform2f(gl.getUniformLocation(this.shipProg, 'uWorldPos'), worldX, worldY);
      gl.uniform2f(gl.getUniformLocation(this.shipProg, 'uSunDir'), sunDir[0], sunDir[1]);
      gl.uniform1f(gl.getUniformLocation(this.shipProg, 'uDamageFlash'), damageFlash);
      gl.uniform1f(gl.getUniformLocation(this.shipProg, 'uShieldPulse'), shieldPulse);
      gl.uniform3f(gl.getUniformLocation(this.shipProg, 'uShieldColor'), shieldColor[0], shieldColor[1], shieldColor[2]);
      gl.uniform1f(gl.getUniformLocation(this.shipProg, 'uAlpha'), alpha);
      gl.uniform1f(gl.getUniformLocation(this.shipProg, 'uTime'), time);

      const n = Math.min(8, lights.length);
      gl.uniform1i(gl.getUniformLocation(this.shipProg, 'uNumLights'), n);
      const posArr = new Float32Array(32);
      const colArr = new Float32Array(24);
      for (let i = 0; i < n; i++) {
        const l = lights[i];
        posArr[i * 4] = l.x;
        posArr[i * 4 + 1] = l.y;
        posArr[i * 4 + 2] = l.radius;
        posArr[i * 4 + 3] = l.intensity;
        colArr[i * 3] = l.r;
        colArr[i * 3 + 1] = l.g;
        colArr[i * 3 + 2] = l.b;
      }
      gl.uniform4fv(gl.getUniformLocation(this.shipProg, 'uLightPosRad'), posArr);
      gl.uniform3fv(gl.getUniformLocation(this.shipProg, 'uLightCol'), colArr);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return;
    }

    // Fallback Canvas2D
    const img = this.shipImages[classId];
    if (!img) return;
    const ctx = this.fx;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(sx, sy);
    ctx.rotate(texAngle);
    ctx.drawImage(img, -size / 2, -size / 2, size, size);
    ctx.restore();
  }

  // === High-Speed WebGL2 Instanced Armada Rendering (1000 v 1000+) ===

  _createDynamicVbo(byteSize) {
    const gl = this.gl;
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, byteSize, gl.DYNAMIC_DRAW);
    return vbo;
  }

  _bindQuadAttr(loc) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVbo);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(loc, 0);
  }

  _bindInstAttr(vbo, loc, comps, strideFloats, offsetFloats) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, comps, gl.FLOAT, false, strideFloats * 4, offsetFloats * 4);
    gl.vertexAttribDivisor(loc, 1);
  }

  _initInstancedPipelines() {
    const gl = this.gl;
    try {
      // Reusable 256x256 scratch canvas for centering/normalizing sprites into TEXTURE_2D_ARRAY
      this._atlasCanvas = document.createElement('canvas');
      this._atlasCanvas.width = ATLAS_SIZE;
      this._atlasCanvas.height = ATLAS_SIZE;
      this._atlasCtx = this._atlasCanvas.getContext('2d', { willReadFrequently: false });

      const makeTexArray = () => {
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
        gl.texStorage3D(gl.TEXTURE_2D_ARRAY, ATLAS_MIP_LEVELS, gl.RGBA8, ATLAS_SIZE, ATLAS_SIZE, ATLAS_MAX_LAYERS);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        return tex;
      };
      this.shipDiffArr = makeTexArray();
      this.shipNormArr = makeTexArray();
      this.shipEmisArr = makeTexArray();

      // Compile programs & cache uniform locations once
      this.instShipProg = link(gl, INST_SHIP_VS, INST_SHIP_FS);
      this.instShipU = getUniforms(gl, this.instShipProg, [
        'uResolution', 'uCam', 'uZoom', 'uShake', 'uTime', 'uDiffArr', 'uNormArr', 'uEmisArr',
      ]);

      this.instPlumeProg = link(gl, INST_PLUME_VS, INST_PLUME_FS);
      this.instPlumeU = getUniforms(gl, this.instPlumeProg, [
        'uResolution', 'uCam', 'uZoom', 'uShake', 'uTime',
      ]);

      this.instProjProg = link(gl, INST_PROJ_VS, INST_PROJ_FS);
      this.instProjU = getUniforms(gl, this.instProjProg, [
        'uResolution', 'uCam', 'uZoom', 'uShake', 'uTime',
      ]);

      this.instBeamProg = link(gl, INST_BEAM_VS, INST_BEAM_FS);
      this.instBeamU = getUniforms(gl, this.instBeamProg, [
        'uResolution', 'uCam', 'uZoom', 'uShake', 'uTime',
      ]);

      this.instFighterProg = link(gl, INST_FIGHTER_VS, INST_FIGHTER_FS);
      this.instFighterU = getUniforms(gl, this.instFighterProg, [
        'uResolution', 'uCam', 'uZoom', 'uShake',
      ]);

      this.instPartProg = link(gl, INST_PART_VS, INST_PART_FS);
      this.instPartU = getUniforms(gl, this.instPartProg, [
        'uResolution', 'uCam', 'uZoom', 'uShake',
      ]);

      // Pre-allocated CPU Float32 staging buffers (zero GC per frame)
      this._shipBuf = new Float32Array(MAX_BATCH_SHIPS * SHIP_STRIDE);
      this._plumeBuf = new Float32Array(MAX_BATCH_PLUMES * PLUME_STRIDE);
      this._projBuf = new Float32Array(MAX_BATCH_PROJS * PROJ_STRIDE);
      this._beamBuf = new Float32Array(MAX_BATCH_BEAMS * BEAM_STRIDE);
      this._fighterBuf = new Float32Array(MAX_BATCH_FIGHTERS * FIGHTER_STRIDE);
      this._partBuf = new Float32Array(MAX_BATCH_PARTS * PART_STRIDE);

      // Pre-allocated GPU dynamic VBOs & VAOs
      this.shipInstVbo = this._createDynamicVbo(this._shipBuf.byteLength);
      this.shipVao = gl.createVertexArray();
      gl.bindVertexArray(this.shipVao);
      this._bindQuadAttr(0);
      this._bindInstAttr(this.shipInstVbo, 1, 4, SHIP_STRIDE, 0);
      this._bindInstAttr(this.shipInstVbo, 2, 4, SHIP_STRIDE, 4);
      this._bindInstAttr(this.shipInstVbo, 3, 4, SHIP_STRIDE, 8);
      this._bindInstAttr(this.shipInstVbo, 4, 4, SHIP_STRIDE, 12);

      this.plumeInstVbo = this._createDynamicVbo(this._plumeBuf.byteLength);
      this.plumeVao = gl.createVertexArray();
      gl.bindVertexArray(this.plumeVao);
      this._bindQuadAttr(0);
      this._bindInstAttr(this.plumeInstVbo, 1, 4, PLUME_STRIDE, 0);
      this._bindInstAttr(this.plumeInstVbo, 2, 4, PLUME_STRIDE, 4);
      this._bindInstAttr(this.plumeInstVbo, 3, 2, PLUME_STRIDE, 8);

      this.projInstVbo = this._createDynamicVbo(this._projBuf.byteLength);
      this.projVao = gl.createVertexArray();
      gl.bindVertexArray(this.projVao);
      this._bindQuadAttr(0);
      this._bindInstAttr(this.projInstVbo, 1, 4, PROJ_STRIDE, 0);
      this._bindInstAttr(this.projInstVbo, 2, 4, PROJ_STRIDE, 4);
      this._bindInstAttr(this.projInstVbo, 3, 2, PROJ_STRIDE, 8);

      this.beamInstVbo = this._createDynamicVbo(this._beamBuf.byteLength);
      this.beamVao = gl.createVertexArray();
      gl.bindVertexArray(this.beamVao);
      this._bindQuadAttr(0);
      this._bindInstAttr(this.beamInstVbo, 1, 4, BEAM_STRIDE, 0);
      this._bindInstAttr(this.beamInstVbo, 2, 4, BEAM_STRIDE, 4);
      this._bindInstAttr(this.beamInstVbo, 3, 2, BEAM_STRIDE, 8);

      this.fighterInstVbo = this._createDynamicVbo(this._fighterBuf.byteLength);
      this.fighterVao = gl.createVertexArray();
      gl.bindVertexArray(this.fighterVao);
      this._bindQuadAttr(0);
      this._bindInstAttr(this.fighterInstVbo, 1, 4, FIGHTER_STRIDE, 0);
      this._bindInstAttr(this.fighterInstVbo, 2, 4, FIGHTER_STRIDE, 4);

      this.partInstVbo = this._createDynamicVbo(this._partBuf.byteLength);
      this.partVao = gl.createVertexArray();
      gl.bindVertexArray(this.partVao);
      this._bindQuadAttr(0);
      this._bindInstAttr(this.partInstVbo, 1, 4, PART_STRIDE, 0);
      this._bindInstAttr(this.partInstVbo, 2, 4, PART_STRIDE, 4);

      gl.bindVertexArray(null);
      this.useInstancedGL = true;

      // Upload already-generated procedural textures into the texture array
      for (const id of Object.keys(this.shipImages)) {
        this._syncShipAtlasLayer(id);
      }
      this._flushAtlasMipmaps();
    } catch (err) {
      console.warn('WebGL2 instanced armada pipeline unavailable, falling back to Canvas2D:', err);
      this.useInstancedGL = false;
      gl.bindVertexArray(null);
    }
  }

  _drawToAtlasCanvas(source, fillStyle = null, classId = null, isDiffuse = false) {
    const ctx = this._atlasCtx;
    if (!ctx) return;
    ctx.clearRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);
    if (fillStyle) {
      ctx.fillStyle = fillStyle;
      ctx.fillRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);
    }
    if (source) {
      const iw = source.naturalWidth || source.width || ATLAS_SIZE;
      const ih = source.naturalHeight || source.height || ATLAS_SIZE;
      const fit = Math.min(ATLAS_SIZE / Math.max(1, iw), ATLAS_SIZE / Math.max(1, ih));
      const dw = iw * fit;
      const dh = ih * fit;
      ctx.drawImage(source, (ATLAS_SIZE - dw) * 0.5, (ATLAS_SIZE - dh) * 0.5, dw, dh);
    } else if (isDiffuse && classId) {
      // Crisp fallback silhouette for any class whose PNG hasn't finished loading
      const spec = SHIP_CLASSES[classId];
      const f = (spec && FACTIONS[spec.faction]) || FACTIONS.neutral;
      ctx.save();
      ctx.translate(ATLAS_SIZE * 0.5, ATLAS_SIZE * 0.5);
      ctx.fillStyle = f.color;
      ctx.strokeStyle = '#0c121b';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(0, -104);
      ctx.lineTo(84, 72);
      ctx.lineTo(0, 36);
      ctx.lineTo(-84, 72);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = f.secondary || '#ffffff';
      ctx.beginPath();
      ctx.arc(0, -16, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  _registerClassLayer(classId) {
    if (this.classLayerMap.has(classId)) return this.classLayerMap.get(classId);
    const layer = this.nextLayer < ATLAS_MAX_LAYERS ? this.nextLayer++ : 0;
    this.classLayerMap.set(classId, layer);
    this._syncShipAtlasLayer(classId);
    return layer;
  }

  _syncShipAtlasLayer(classId) {
    if (!this.useInstancedGL) return 0;
    const gl = this.gl;
    let layer = this.classLayerMap.get(classId);
    if (layer === undefined) {
      if (this.nextLayer >= ATLAS_MAX_LAYERS) return 0;
      layer = this.nextLayer++;
      this.classLayerMap.set(classId, layer);
    }
    const src = this.shipSources[classId] || {
      diffuse: this.shipImages[classId] || null,
      normal: null,
      emissive: null,
    };

    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);

    this._drawToAtlasCanvas(src.diffuse, null, classId, true);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.shipDiffArr);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, ATLAS_SIZE, ATLAS_SIZE, 1, gl.RGBA, gl.UNSIGNED_BYTE, this._atlasCanvas);

    this._drawToAtlasCanvas(src.normal, '#8080ff', null, false);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.shipNormArr);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, ATLAS_SIZE, ATLAS_SIZE, 1, gl.RGBA, gl.UNSIGNED_BYTE, this._atlasCanvas);

    this._drawToAtlasCanvas(src.emissive, '#000000', null, false);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.shipEmisArr);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, ATLAS_SIZE, ATLAS_SIZE, 1, gl.RGBA, gl.UNSIGNED_BYTE, this._atlasCanvas);

    this._atlasMipDirty = true;
    return layer;
  }

  _flushAtlasMipmaps() {
    if (!this.useInstancedGL || !this._atlasMipDirty) return;
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.shipDiffArr);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.shipNormArr);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.shipEmisArr);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    this._atlasMipDirty = false;
  }

  _ensureClassCache(classIds) {
    if (!classIds || !classIds.length) return [];
    if (this._cachedClassIdsRef === classIds && this._cachedClassMeta && this._cachedClassMeta.length === classIds.length) {
      return this._cachedClassMeta;
    }
    const meta = new Array(classIds.length);
    for (let i = 0; i < classIds.length; i++) {
      const id = classIds[i];
      const spec = SHIP_CLASSES[id] || null;
      const fac = (spec && FACTIONS[spec.faction]) || FACTIONS.neutral;
      const rgb = hexToRgb01(fac.color);
      const layer = this.useInstancedGL ? this._registerClassLayer(id) : 0;
      const renderSize = spec ? (spec.renderSize || spec.radius * 2.9 || 84) : 84;
      const radius = spec ? (spec.radius || 28) : 28;
      const roleHint = spec && spec.aiRole ? (ROLE_HINT[spec.aiRole] ?? 0) : 0;
      const eo = spec && spec.engineOffsets && spec.engineOffsets[0];
      const plumeRgb = eo && eo.color ? eo.color : rgb;
      meta[i] = { id, rgb, layer, renderSize, radius, roleHint, plumeRgb };
    }
    this._cachedClassIdsRef = classIds;
    this._cachedClassMeta = meta;
    if (this.useInstancedGL) this._flushAtlasMipmaps();
    return meta;
  }

  drawArmadaBatch(simState, camX = 0, camY = 0, zoom = 0.5, opts = {}) {
    if (!simState) return;
    const z = Math.max(0.08, Math.min(2.5, zoom || 0.5));
    const time = opts.time ?? simState.time ?? 0;
    const shakeX = opts.shakeX || 0;
    const shakeY = opts.shakeY || 0;
    const drawAsteroids = opts.drawAsteroids !== false;
    const drawBoss = opts.drawBoss === true;
    const INV255 = 1 / 255;

    const w = this.width;
    const h = this.height;
    const halfW = (w * 0.5) / z + 180;
    const halfH = (h * 0.5) / z + 180;
    const minX = camX - halfW;
    const maxX = camX + halfW;
    const minY = camY - halfH;
    const maxY = camY + halfH;

    const classIds = simState.classIds || [];
    const classMeta = this._ensureClassCache(classIds);

    // Optional asteroids on FX canvas (crisp silhouette rocks using real ArmadaSim verts)
    if (drawAsteroids && simState.asteroids && simState.asteroids.length) {
      const ctx = this.fx;
      ctx.save();
      ctx.fillStyle = '#313742';
      ctx.strokeStyle = '#5c6678';
      ctx.lineWidth = Math.max(0.8, 1.2 * z);
      for (let i = 0; i < simState.asteroids.length; i++) {
        const a = simState.asteroids[i];
        if (a.x < minX || a.x > maxX || a.y < minY || a.y > maxY) continue;
        const sx = (a.x - camX) * z + w * 0.5 + shakeX;
        const sy = (a.y - camY) * z + h * 0.5 + shakeY;
        const rot = a.rot || 0;
        const cr = Math.cos(rot);
        const sr = Math.sin(rot);
        ctx.beginPath();
        if (a.verts && a.verts.length >= 3) {
          for (let k = 0; k < a.verts.length; k++) {
            const v = a.verts[k];
            const rx = (v.x * cr - v.y * sr) * z;
            const ry = (v.x * sr + v.y * cr) * z;
            if (k === 0) ctx.moveTo(sx + rx, sy + ry);
            else ctx.lineTo(sx + rx, sy + ry);
          }
        } else {
          const rr = Math.max(2.5, (a.r || a.radius || 22) * z);
          const sides = 7;
          for (let k = 0; k < sides; k++) {
            const ang = rot + (k / sides) * Math.PI * 2;
            const jag = 0.78 + (((i * 31 + k * 17) % 10) * 0.032);
            const px = sx + Math.cos(ang) * rr * jag;
            const py = sy + Math.sin(ang) * rr * jag;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    if (!this.useGL || !this.useInstancedGL) {
      this._drawArmadaFallback2D(simState, classMeta, camX, camY, z, shakeX, shakeY, time, minX, maxX, minY, maxY, drawBoss);
      return;
    }

    const gl = this.gl;
    const shipBuf = this._shipBuf;
    const plumeBuf = this._plumeBuf;
    const projBuf = this._projBuf;
    const beamBuf = this._beamBuf;
    const fighterBuf = this._fighterBuf;
    const partBuf = this._partBuf;

    let shipCount = 0;
    let plumeCount = 0;

    // 1. Pack Ships & Engine Plumes (ArmadaSim SoA: shipX/Y/Heading/Alive/ColorR/G/B...)
    const sxArr = simState.shipX || simState.x;
    const syArr = simState.shipY || simState.y;
    const shArr = simState.shipHeading || simState.heading;
    const aliveArr = simState.shipAlive || simState.alive;
    const teamArr = simState.shipTeam || simState.team;
    const clsArr = simState.shipClassIdx || simState.classIdx;
    const hullArr = simState.shipHull || simState.hull;
    const maxHullArr = simState.shipMaxHull || simState.maxHull;
    const shieldArr = simState.shipShield || simState.shield;
    const maxShieldArr = simState.shipMaxShield || simState.maxShield;
    const shieldActiveArr = simState.shipShieldActive;
    const shieldPulseArr = simState.shipShieldPulse;
    const flashArr = simState.shipHitFlash || simState.hitFlash;
    const thrustArr = simState.shipThrustOn || simState.thrustOn;
    const cloakArr = simState.shipCloaked || simState.cloaked;
    const warpAlphaArr = simState.shipWarpAlpha;
    const colR = simState.shipColorR;
    const colG = simState.shipColorG;
    const colB = simState.shipColorB;
    const radArr = simState.shipRadius;
    const roleArr = simState.shipRole;
    const shipCountTotal = simState.shipCount ?? (aliveArr ? aliveArr.length : 0);
    const playerIdx = simState.playerIdx ?? -1;
    const focusIdx = simState.waypoint && simState.waypoint.focusShipIdx != null ? simState.waypoint.focusShipIdx : -1;
    const drawPlumes = z >= 0.22;

    if (sxArr && syArr && aliveArr) {
      for (let i = 0; i < shipCountTotal && shipCount < MAX_BATCH_SHIPS; i++) {
        if (!aliveArr[i]) continue;
        const wx = sxArr[i];
        const wy = syArr[i];
        if (wx < minX || wx > maxX || wy < minY || wy > maxY) continue;

        const cIdx = clsArr ? clsArr[i] : 0;
        const meta = classMeta[cIdx];
        const rr = colR ? colR[i] * INV255 : (meta ? meta.rgb[0] : 0.6);
        const rg = colG ? colG[i] * INV255 : (meta ? meta.rgb[1] : 0.72);
        const rb = colB ? colB[i] * INV255 : (meta ? meta.rgb[2] : 0.85);
        const pRgb = meta ? meta.plumeRgb : [rr, rg, rb];
        const rad = radArr ? radArr[i] : (meta ? meta.radius : 28);
        const size = meta ? meta.renderSize : rad * 2.9;
        const heading = shArr ? shArr[i] : 0;
        const team = teamArr ? teamArr[i] : 0;
        const hullRatio = hullArr && maxHullArr && maxHullArr[i] > 0 ? hullArr[i] / maxHullArr[i] : 1;
        let shieldVis = 0;
        if (shieldActiveArr && shieldActiveArr[i]) shieldVis = 0.92;
        if (shieldPulseArr && shieldPulseArr[i] > shieldVis) shieldVis = shieldPulseArr[i];
        if (!shieldVis && shieldArr && maxShieldArr && maxShieldArr[i] > 0) {
          shieldVis = (shieldArr[i] / maxShieldArr[i]) * 0.45;
        }
        const flash = flashArr ? Math.min(1, flashArr[i]) : 0;
        const thrust = thrustArr ? (thrustArr[i] ? 1 : 0) : 0;
        const alpha = warpAlphaArr ? Math.max(0.05, Math.min(1, warpAlphaArr[i])) : 1.0;
        const roleHint = roleArr ? roleArr[i] : (meta ? meta.roleHint : 0);

        let flags = 0;
        if (i === playerIdx) flags |= 1;
        if (i === focusIdx) flags |= 2;
        if (cloakArr && cloakArr[i]) flags |= 16;

        const o = shipCount * SHIP_STRIDE;
        shipBuf[o] = wx;
        shipBuf[o + 1] = wy;
        shipBuf[o + 2] = size;
        shipBuf[o + 3] = heading;
        shipBuf[o + 4] = rr;
        shipBuf[o + 5] = rg;
        shipBuf[o + 6] = rb;
        shipBuf[o + 7] = meta ? meta.layer : 0;
        shipBuf[o + 8] = flash;
        shipBuf[o + 9] = Math.min(1, Math.max(0, shieldVis));
        shipBuf[o + 10] = Math.min(1, Math.max(0, hullRatio));
        shipBuf[o + 11] = thrust;
        shipBuf[o + 12] = alpha;
        shipBuf[o + 13] = flags;
        shipBuf[o + 14] = team;
        shipBuf[o + 15] = roleHint;
        shipCount++;

        if (drawPlumes && thrust > 0.05 && plumeCount < MAX_BATCH_PLUMES && !(cloakArr && cloakArr[i])) {
          const po = plumeCount * PLUME_STRIDE;
          const tailAng = heading + Math.PI;
          plumeBuf[po] = wx + Math.cos(tailAng) * (rad * 0.92);
          plumeBuf[po + 1] = wy + Math.sin(tailAng) * (rad * 0.92);
          plumeBuf[po + 2] = tailAng;
          plumeBuf[po + 3] = rad * 1.48;
          plumeBuf[po + 4] = pRgb[0];
          plumeBuf[po + 5] = pRgb[1];
          plumeBuf[po + 6] = pRgb[2];
          plumeBuf[po + 7] = 0;
          plumeBuf[po + 8] = rad * 0.65;
          plumeBuf[po + 9] = z < 0.35 ? 0.62 : 0.85;
          plumeCount++;
        }
      }
    }

    // 2. Pack Projectiles (dense swap-remove SoA: 0..projCount-1) + Shock Rings (ringPool)
    let projCount = 0;
    if (simState.projX && simState.projY) {
      const px = simState.projX;
      const py = simState.projY;
      const pvx = simState.projVx;
      const pvy = simState.projVy;
      const pAng = simState.projAngle;
      const pTeam = simState.projTeam;
      const pKindArr = simState.projKind;
      const pRad = simState.projRadius;
      const pLife = simState.projLife;
      const pR = simState.projR;
      const pG = simState.projG;
      const pB = simState.projB;
      const n = simState.projCount ?? 0;
      // projKind: 0=pulse,1=railgun,2=fusion,3=hellbore,4=missile,5=chakram,6=shard,7=dogi,8=marine,9=mine,10=emp,11=pd
      for (let i = 0; i < n && projCount < MAX_BATCH_PROJS; i++) {
        if (pLife && pLife[i] <= 0) continue;
        const wx = px[i];
        const wy = py[i];
        if (wx < minX || wx > maxX || wy < minY || wy > maxY) continue;
        const tm = pTeam ? pTeam[i] : 0;
        const kd = pKindArr ? pKindArr[i] : 0;
        const rSize = pRad ? pRad[i] : 5;
        let visKind = 0;
        if (kd === 2 || kd === 3 || kd === 7 || kd === 8 || kd === 10) visKind = 1;
        else if (kd === 5 || kd === 9) visKind = 3;
        const rc = pR ? pR[i] * INV255 : (tm === 0 ? 0.42 : 1.0);
        const gc = pG ? pG[i] * INV255 : (tm === 0 ? 0.88 : 0.48);
        const bc = pB ? pB[i] * INV255 : (tm === 0 ? 1.0 : 0.24);
        const ang = pAng ? pAng[i] : Math.atan2(pvy ? pvy[i] : 0, pvx ? pvx[i] : 1);
        const len = visKind === 0
          ? Math.max(kd === 1 ? 30 : (kd === 4 ? 26 : 18), rSize * (kd === 1 ? 6.0 : 4.2))
          : Math.max(kd === 3 ? 22 : 14, rSize * 2.8);
        const wid = visKind === 0 ? Math.max(4.5, rSize * (kd === 4 ? 1.55 : 1.25)) : len;
        const po = projCount * PROJ_STRIDE;
        projBuf[po] = wx;
        projBuf[po + 1] = wy;
        projBuf[po + 2] = ang;
        projBuf[po + 3] = len;
        projBuf[po + 4] = rc;
        projBuf[po + 5] = gc;
        projBuf[po + 6] = bc;
        projBuf[po + 7] = wid;
        projBuf[po + 8] = visKind;
        projBuf[po + 9] = kd === 11 ? 0.78 : 0.96;
        projCount++;
      }
    }

    // Append expanding shockwave / F.R.I.E.D. / EMP rings into the same instanced projectile pass
    const rp = simState.ringPool;
    if (rp && rp.count > 0 && rp.x && rp.y) {
      for (let i = 0; i < rp.count && projCount < MAX_BATCH_PROJS; i++) {
        const wx = rp.x[i];
        const wy = rp.y[i];
        const rad = rp.radius ? rp.radius[i] : 40;
        if (wx + rad < minX || wx - rad > maxX || wy + rad < minY || wy - rad > maxY) continue;
        const po = projCount * PROJ_STRIDE;
        projBuf[po] = wx;
        projBuf[po + 1] = wy;
        projBuf[po + 2] = 0;
        projBuf[po + 3] = Math.max(16, rad * 2.4);
        projBuf[po + 4] = rp.r ? rp.r[i] * INV255 : 1.0;
        projBuf[po + 5] = rp.g ? rp.g[i] * INV255 : 0.52;
        projBuf[po + 6] = rp.b ? rp.b[i] * INV255 : 0.22;
        projBuf[po + 7] = rad * 2.4;
        projBuf[po + 8] = 2; // ring SDF
        projBuf[po + 9] = rp.alpha ? Math.min(1, Math.max(0, rp.alpha[i])) : 0.72;
        projCount++;
      }
    }

    // 3. Pack Beams (beamPool SoA: { count, x1, y1, x2, y2, life, maxLife, width, r, g, b })
    let beamCount = 0;
    const bp = simState.beamPool;
    if (bp && bp.count > 0 && bp.x1 && bp.y1 && bp.x2 && bp.y2) {
      const bn = bp.count;
      for (let i = 0; i < bn && beamCount < MAX_BATCH_BEAMS; i++) {
        const life = bp.life ? bp.life[i] : 1;
        if (life <= 0) continue;
        const x1 = bp.x1[i];
        const y1 = bp.y1[i];
        const x2 = bp.x2[i];
        const y2 = bp.y2[i];
        if (Math.max(x1, x2) < minX || Math.min(x1, x2) > maxX || Math.max(y1, y2) < minY || Math.min(y1, y2) > maxY) continue;
        const maxL = bp.maxLife && bp.maxLife[i] > 0 ? bp.maxLife[i] : 0.2;
        const width = bp.width ? bp.width[i] : 4.0;
        const bo = beamCount * BEAM_STRIDE;
        beamBuf[bo] = x1;
        beamBuf[bo + 1] = y1;
        beamBuf[bo + 2] = x2;
        beamBuf[bo + 3] = y2;
        beamBuf[bo + 4] = bp.r ? bp.r[i] * INV255 : 0.55;
        beamBuf[bo + 5] = bp.g ? bp.g[i] * INV255 : 0.90;
        beamBuf[bo + 6] = bp.b ? bp.b[i] * INV255 : 1.0;
        beamBuf[bo + 7] = Math.min(1, Math.max(0.08, life / maxL));
        beamBuf[bo + 8] = width;
        beamBuf[bo + 9] = width >= 5.5 ? 0 : (bp.b && bp.r && bp.b[i] > 210 && bp.r[i] > 180 ? 1 : 0);
        beamCount++;
      }
    }

    // 4. Pack Fighters (dense swap-remove SoA: 0..fighterCount-1)
    let fighterCount = 0;
    if (simState.fighterX && simState.fighterY) {
      const fn = simState.fighterCount ?? 0;
      const fx = simState.fighterX;
      const fy = simState.fighterY;
      const fh = simState.fighterHeading;
      const ft = simState.fighterTeam;
      const fR = simState.fighterR;
      const fG = simState.fighterG;
      const fB = simState.fighterB;
      for (let i = 0; i < fn && fighterCount < MAX_BATCH_FIGHTERS; i++) {
        const wx = fx[i];
        const wy = fy[i];
        if (wx < minX || wx > maxX || wy < minY || wy > maxY) continue;
        const tm = ft ? ft[i] : 0;
        const fo = fighterCount * FIGHTER_STRIDE;
        fighterBuf[fo] = wx;
        fighterBuf[fo + 1] = wy;
        fighterBuf[fo + 2] = fh ? fh[i] : 0;
        fighterBuf[fo + 3] = 17;
        fighterBuf[fo + 4] = fR ? fR[i] * INV255 : (tm === 0 ? 0.45 : 1.0);
        fighterBuf[fo + 5] = fG ? fG[i] * INV255 : (tm === 0 ? 0.95 : 0.52);
        fighterBuf[fo + 6] = fB ? fB[i] * INV255 : (tm === 0 ? 0.84 : 0.30);
        fighterBuf[fo + 7] = 0.96;
        fighterCount++;
      }
    }

    // 5. Pack Particles / Fireballs / Sparks (dense swap-remove SoA: 0..partCount-1)
    let partCount = 0;
    if (simState.partX && simState.partY && simState.partLife) {
      const pn = simState.partCount ?? 0;
      const px = simState.partX;
      const py = simState.partY;
      const pl = simState.partLife;
      const pml = simState.partMaxLife;
      const ps = simState.partSize;
      const pr = simState.partR;
      const pg = simState.partG;
      const pb = simState.partB;
      const pa = simState.partAdditive;
      for (let i = 0; i < pn && partCount < MAX_BATCH_PARTS; i++) {
        const life = pl[i];
        if (life <= 0) continue;
        const wx = px[i];
        const wy = py[i];
        if (wx < minX || wx > maxX || wy < minY || wy > maxY) continue;
        const maxL = pml && pml[i] > 0 ? pml[i] : 1.0;
        const po = partCount * PART_STRIDE;
        partBuf[po] = wx;
        partBuf[po + 1] = wy;
        partBuf[po + 2] = ps ? ps[i] : 16;
        partBuf[po + 3] = Math.min(1, life / maxL);
        partBuf[po + 4] = pr ? pr[i] * INV255 : 1.0;
        partBuf[po + 5] = pg ? pg[i] * INV255 : 0.58;
        partBuf[po + 6] = pb ? pb[i] * INV255 : 0.24;
        partBuf[po + 7] = pa && !pa[i] ? 2 : 0;
        partCount++;
      }
    }

    // === Execute Batched GPU Draw Calls (typically 6 draw calls total for 2,000+ ships!) ===
    this._flushAtlasMipmaps();

    // Pass A: Engine plumes (additive)
    if (plumeCount > 0) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.useProgram(this.instPlumeProg);
      gl.uniform2f(this.instPlumeU.uResolution, w, h);
      gl.uniform2f(this.instPlumeU.uCam, camX, camY);
      gl.uniform1f(this.instPlumeU.uZoom, z);
      gl.uniform2f(this.instPlumeU.uShake, shakeX, shakeY);
      gl.uniform1f(this.instPlumeU.uTime, time);
      gl.bindVertexArray(this.plumeVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.plumeInstVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, plumeBuf, 0, plumeCount * PLUME_STRIDE);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, plumeCount);
    }

    // Pass B: Ships (standard alpha over, normal-mapped hull + LOD tactical chevrons)
    if (shipCount > 0) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(this.instShipProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.shipDiffArr);
      gl.uniform1i(this.instShipU.uDiffArr, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.shipNormArr);
      gl.uniform1i(this.instShipU.uNormArr, 1);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.shipEmisArr);
      gl.uniform1i(this.instShipU.uEmisArr, 2);
      gl.uniform2f(this.instShipU.uResolution, w, h);
      gl.uniform2f(this.instShipU.uCam, camX, camY);
      gl.uniform1f(this.instShipU.uZoom, z);
      gl.uniform2f(this.instShipU.uShake, shakeX, shakeY);
      gl.uniform1f(this.instShipU.uTime, time);
      gl.bindVertexArray(this.shipVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.shipInstVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, shipBuf, 0, shipCount * SHIP_STRIDE);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, shipCount);
    }

    // Pass C: Fighters (standard alpha)
    if (fighterCount > 0) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(this.instFighterProg);
      gl.uniform2f(this.instFighterU.uResolution, w, h);
      gl.uniform2f(this.instFighterU.uCam, camX, camY);
      gl.uniform1f(this.instFighterU.uZoom, z);
      gl.uniform2f(this.instFighterU.uShake, shakeX, shakeY);
      gl.bindVertexArray(this.fighterVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.fighterInstVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, fighterBuf, 0, fighterCount * FIGHTER_STRIDE);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, fighterCount);
    }

    // Pass D: Projectiles + Shock/EMP Rings (additive)
    if (projCount > 0) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.useProgram(this.instProjProg);
      gl.uniform2f(this.instProjU.uResolution, w, h);
      gl.uniform2f(this.instProjU.uCam, camX, camY);
      gl.uniform1f(this.instProjU.uZoom, z);
      gl.uniform2f(this.instProjU.uShake, shakeX, shakeY);
      gl.uniform1f(this.instProjU.uTime, time);
      gl.bindVertexArray(this.projVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.projInstVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, projBuf, 0, projCount * PROJ_STRIDE);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, projCount);
    }

    // Pass E: Instantaneous Beams (additive laser/fusion/lightning/PD)
    if (beamCount > 0) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.useProgram(this.instBeamProg);
      gl.uniform2f(this.instBeamU.uResolution, w, h);
      gl.uniform2f(this.instBeamU.uCam, camX, camY);
      gl.uniform1f(this.instBeamU.uZoom, z);
      gl.uniform2f(this.instBeamU.uShake, shakeX, shakeY);
      gl.uniform1f(this.instBeamU.uTime, time);
      gl.bindVertexArray(this.beamVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.beamInstVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, beamBuf, 0, beamCount * BEAM_STRIDE);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, beamCount);
    }

    // Pass F: Particles & Fireballs (additive)
    if (partCount > 0) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.useProgram(this.instPartProg);
      gl.uniform2f(this.instPartU.uResolution, w, h);
      gl.uniform2f(this.instPartU.uCam, camX, camY);
      gl.uniform1f(this.instPartU.uZoom, z);
      gl.uniform2f(this.instPartU.uShake, shakeX, shakeY);
      gl.bindVertexArray(this.partVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.partInstVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, partBuf, 0, partCount * PART_STRIDE);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, partCount);
    }

    // Restore clean default GL state so legacy non-VAO draw methods continue working identically
    gl.bindVertexArray(null);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    // Optional boss citadel draw (disabled by default when SystemEngine renders boss itself)
    if (drawBoss && simState.boss && simState.boss.hull > 0) {
      const b = simState.boss;
      const bx = (b.x - camX) * z + w * 0.5 + shakeX;
      const by = (b.y - camY) * z + h * 0.5 + shakeY;
      const classId = b.id === 'architect' ? 'architect' : 'samatra';
      this.drawShip({
        classId,
        sx: bx,
        sy: by,
        worldX: b.x,
        worldY: b.y,
        size: (b.radius || 110) * 2.4 * z,
        heading: (b.turretAngle ?? time * 0.3) * 0.25,
        damageFlash: b.flash || 0,
        shieldPulse: (b.pylons || 0) > 0 ? 0.55 : 0,
        shieldColor: classId === 'architect' ? [0.42, 0.92, 1.0] : [1.0, 0.45, 0.25],
        time,
      });
    }
  }

  _drawArmadaFallback2D(simState, classMeta, camX, camY, z, shakeX, shakeY, time, minX, maxX, minY, maxY, drawBoss) {
    const ctx = this.fx;
    const w = this.width;
    const h = this.height;
    const sxArr = simState.shipX || simState.x;
    const syArr = simState.shipY || simState.y;
    const shArr = simState.shipHeading || simState.heading;
    const aliveArr = simState.shipAlive || simState.alive;
    const teamArr = simState.shipTeam || simState.team;
    const clsArr = simState.shipClassIdx || simState.classIdx;
    const colR = simState.shipColorR;
    const colG = simState.shipColorG;
    const colB = simState.shipColorB;
    const count = simState.shipCount ?? (aliveArr ? aliveArr.length : 0);
    const playerIdx = simState.playerIdx ?? -1;

    ctx.save();
    if (sxArr && syArr && aliveArr) {
      for (let i = 0; i < count; i++) {
        if (!aliveArr[i]) continue;
        const wx = sxArr[i];
        const wy = syArr[i];
        if (wx < minX || wx > maxX || wy < minY || wy > maxY) continue;
        const sx = (wx - camX) * z + w * 0.5 + shakeX;
        const sy = (wy - camY) * z + h * 0.5 + shakeY;
        const meta = classMeta[clsArr ? clsArr[i] : 0];
        const wideScale = (z < 0.35 && i !== playerIdx) ? 0.79 : 1.0;
        const sz = Math.max(i === playerIdx ? 8 : 4.8, (meta ? meta.renderSize : 80) * z * wideScale);
        const heading = shArr ? shArr[i] : 0;
        const img = meta ? this.shipImages[meta.id] : null;
        if (z >= 0.35 && img) {
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(heading + Math.PI * 0.5);
          ctx.drawImage(img, -sz * 0.5, -sz * 0.5, sz, sz);
          ctx.restore();
        } else {
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(heading);
          ctx.fillStyle = colR
            ? `rgb(${colR[i]},${colG[i]},${colB[i]})`
            : ((teamArr && teamArr[i] === 1) ? '#e0673a' : '#56b8d6');
          ctx.beginPath();
          ctx.moveTo(sz * 0.45, 0);
          ctx.lineTo(-sz * 0.35, -sz * 0.3);
          ctx.lineTo(-sz * 0.18, 0);
          ctx.lineTo(-sz * 0.35, sz * 0.3);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        if (i === playerIdx) {
          ctx.strokeStyle = '#62e0ff';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(sx, sy, sz * 0.65, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    // Fallback projectiles
    if (simState.projX && simState.projY) {
      const pn = simState.projCount ?? 0;
      for (let i = 0; i < pn; i++) {
        const wx = simState.projX[i];
        const wy = simState.projY[i];
        if (wx < minX || wx > maxX || wy < minY || wy > maxY) continue;
        const sx = (wx - camX) * z + w * 0.5 + shakeX;
        const sy = (wy - camY) * z + h * 0.5 + shakeY;
        ctx.fillStyle = simState.projR
          ? `rgb(${simState.projR[i]},${simState.projG[i]},${simState.projB[i]})`
          : '#8ae4ff';
        ctx.fillRect(sx - 2, sy - 2, 4, 4);
      }
    }

    // Fallback shock rings
    const rp = simState.ringPool;
    if (rp && rp.count > 0 && rp.x && rp.y) {
      for (let i = 0; i < rp.count; i++) {
        const sx = (rp.x[i] - camX) * z + w * 0.5 + shakeX;
        const sy = (rp.y[i] - camY) * z + h * 0.5 + shakeY;
        ctx.globalAlpha = rp.alpha ? Math.max(0.08, Math.min(1, rp.alpha[i])) : 0.6;
        ctx.strokeStyle = rp.r ? `rgb(${rp.r[i]},${rp.g[i]},${rp.b[i]})` : '#ff8c40';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(4, (rp.radius ? rp.radius[i] : 40) * z), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // Fallback beams
    const bp = simState.beamPool;
    if (bp && bp.count > 0 && bp.x1 && bp.y1 && bp.x2 && bp.y2) {
      for (let i = 0; i < bp.count; i++) {
        if (bp.life && bp.life[i] <= 0) continue;
        const x1 = (bp.x1[i] - camX) * z + w * 0.5 + shakeX;
        const y1 = (bp.y1[i] - camY) * z + h * 0.5 + shakeY;
        const x2 = (bp.x2[i] - camX) * z + w * 0.5 + shakeX;
        const y2 = (bp.y2[i] - camY) * z + h * 0.5 + shakeY;
        ctx.strokeStyle = bp.r ? `rgb(${bp.r[i]},${bp.g[i]},${bp.b[i]})` : '#8af0ff';
        ctx.lineWidth = Math.max(1.2, (bp.width ? bp.width[i] : 3) * z);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    }

    // Fallback fighters
    if (simState.fighterX && simState.fighterY) {
      const fn = simState.fighterCount ?? 0;
      for (let i = 0; i < fn; i++) {
        const sx = (simState.fighterX[i] - camX) * z + w * 0.5 + shakeX;
        const sy = (simState.fighterY[i] - camY) * z + h * 0.5 + shakeY;
        ctx.fillStyle = simState.fighterR
          ? `rgb(${simState.fighterR[i]},${simState.fighterG[i]},${simState.fighterB[i]})`
          : '#6af0d8';
        ctx.fillRect(sx - 1.5, sy - 1.5, 3, 3);
      }
    }

    // Fallback particles
    if (simState.partX && simState.partY && simState.partLife) {
      const pn = simState.partCount ?? 0;
      for (let i = 0; i < pn; i++) {
        const life = simState.partLife[i];
        if (life <= 0) continue;
        const sx = (simState.partX[i] - camX) * z + w * 0.5 + shakeX;
        const sy = (simState.partY[i] - camY) * z + h * 0.5 + shakeY;
        const maxL = simState.partMaxLife && simState.partMaxLife[i] > 0 ? simState.partMaxLife[i] : 1;
        ctx.globalAlpha = Math.max(0.08, Math.min(1, life / maxL));
        ctx.fillStyle = simState.partR
          ? `rgb(${simState.partR[i]},${simState.partG[i]},${simState.partB[i]})`
          : '#ff9848';
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(2, (simState.partSize ? simState.partSize[i] : 14) * z), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    if (drawBoss && simState.boss && simState.boss.hull > 0) {
      const b = simState.boss;
      const bx = (b.x - camX) * z + w * 0.5 + shakeX;
      const by = (b.y - camY) * z + h * 0.5 + shakeY;
      const img = this.shipImages[b.id === 'architect' ? 'architect' : 'samatra'];
      const bsz = (b.radius || 110) * 2.4 * z;
      if (img) {
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate((b.turretAngle ?? time * 0.3) * 0.25);
        ctx.drawImage(img, -bsz * 0.5, -bsz * 0.5, bsz, bsz);
        ctx.restore();
      }
    }
    ctx.restore();
  }
}
