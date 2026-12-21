// Real-time WebGL2 normal-mapped starship, 3D ray-shaded planet/star, and deep-space renderer
// with automatic graceful Canvas2D fallback if WebGL is unavailable.

import { SHIP_CLASSES } from '../data/ships.js';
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
  vUv.y = 1.0 - vUv.y;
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

export class WebGLRenderer {
  constructor(glCanvas, fxCanvas) {
    this.glCanvas = glCanvas;
    this.fxCanvas = fxCanvas;
    this.fx = fxCanvas.getContext('2d');
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = 1280;
    this.height = 720;
    this.useGL = false;
    this.shipTextures = {};
    this.shipImages = {};
    this.fighterImg = null;
    this.gl = null;
    this.whiteTex = null;
    this.blackTex = null;
    this.flatNormalTex = null;

    this._initGL();
    this._initProceduralAssets();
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
    };
    for (const [id, tex] of Object.entries(map)) {
      this.shipImages[id] = tex.diffuse;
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
          if (this.useGL) {
            this.shipTextures[s.id] = {
              diffuse: this._uploadTex(d),
              normal: n ? this._uploadTex(n) : this.flatNormalTex,
              emissive: e ? this._uploadTex(e) : this.blackTex,
            };
          }
        }
      });
    await Promise.all(jobs);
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
}
