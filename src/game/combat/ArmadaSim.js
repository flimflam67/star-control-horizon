// Zero-GC TypedArray SoA fleet simulation engine for STAR CONTROL: HORIZON.
// Scales seamlessly from 1v1 duels to 1000v1000 (2,000 ships) inside a live solar system.
// Pure ES module with zero browser-only globals for effortless headless Node benchmarking.

import * as ShipsData from '../../data/ships.js';
import {
  getClassAIProfile,
  computeFormationOffset,
  evaluateFleetAI,
  TACTICAL_ORDERS,
  DOCTRINES,
} from './FleetAI.js';

const { SHIP_CLASSES, SHIP_ORDER, FACTIONS, ESCORT_MODS, FLAGSHIP_MODULES, getShipRank } = ShipsData;

export const MAX_PER_SIDE = 1000;
export const MAX_SHIPS = 2048;
export const MAX_PROJECTILES = 8192;
export const MAX_PARTICLES = 4096;
export const MAX_FIGHTERS = 512;
export const MAX_BEAMS = 1024;
export const MAX_RINGS = 128;
export const MAX_MINIMAP_DOTS = 800;

export const CLASS_IDS = [...SHIP_ORDER];
const CLASS_TO_IDX = new Map();
for (let i = 0; i < CLASS_IDS.length; i++) CLASS_TO_IDX.set(CLASS_IDS[i], i);

// Uniform Spatial Hash Grid covering [-7040, +7040] at cellSize = 220 (64x64 = 4096 cells).
const CELL_SIZE = 220;
const INV_CELL_SIZE = 1 / CELL_SIZE;
const GRID_DIM = 64;
const GRID_CELLS = GRID_DIM * GRID_DIM;
const GRID_ORIGIN = -GRID_DIM * CELL_SIZE * 0.5; // -7040

// Projectile archetypes
export const PROJ_PULSE = 0;
export const PROJ_RAILGUN = 1;
export const PROJ_FUSION = 2;
export const PROJ_HELLBORE = 3;
export const PROJ_MISSILE = 4;
export const PROJ_CHAKRAM = 5;
export const PROJ_SHARD = 6;
export const PROJ_DOGI = 7;
export const PROJ_MARINE = 8;
export const PROJ_MINE = 9;
export const PROJ_EMP = 10;
export const PROJ_PD = 11;

// Flagship weapon kind encodings
const PRIM_RAILGUN = 0;
const PRIM_MISSILES = 1;
const PRIM_FUSION = 2;
const PRIM_HELLBORE = 3;

const SPEC_PD = 0;
const SPEC_SHIELD = 1;
const SPEC_FIGHTERS = 2;
const SPEC_RING = 3;

const PRIM_KIND_MAP = {
  railgun: PRIM_RAILGUN,
  missiles: PRIM_MISSILES,
  fusion: PRIM_FUSION,
  hellbore: PRIM_HELLBORE,
  beam: PRIM_FUSION,
  nova: PRIM_HELLBORE,
};

const SPEC_KIND_MAP = {
  pd: SPEC_PD,
  shield: SPEC_SHIELD,
  fighters: SPEC_FIGHTERS,
  ring: SPEC_RING,
  emp: SPEC_RING,
  aegis: SPEC_SHIELD,
  singularity: SPEC_RING,
};

// Built-in fallback boss specs in case BOSS_SPECS hasn't loaded yet.
const FALLBACK_BOSS_SPECS = {
  samatra: {
    id: 'samatra',
    name: 'SA-MATRA CITADEL',
    radius: 98,
    maxHull: 920,
    pylons: 4,
    pylonHp: 140,
    pylonRadius: 18,
    shieldMitigation: 0.5,
    pulseInterval: 4.6,
    primaryColor: '#ff6e38',
    accentColor: '#ffb464',
    beamColor: '#ff7048',
  },
  architect: {
    id: 'architect',
    name: 'PRECURSOR ARCHITECT CORE',
    radius: 122,
    maxHull: 1850,
    pylons: 6,
    pylonHp: 210,
    pylonRadius: 20,
    shieldMitigation: 0.4,
    pulseInterval: 3.6,
    primaryColor: '#7be8ff',
    accentColor: '#d09bff',
    beamColor: '#b988ff',
  },
};

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function wrapAngle(a) {
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  if (a > Math.PI || a < -Math.PI) {
    a = ((a + Math.PI) % (Math.PI * 2));
    if (a < 0) a += Math.PI * 2;
    a -= Math.PI;
  }
  return a;
}

function hexToRgb(hex) {
  if (typeof hex !== 'string' || hex.length < 4) return [160, 185, 210];
  let h = hex[0] === '#' ? hex.slice(1) : hex;
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h.slice(0, 6), 16);
  if (!Number.isFinite(n)) return [160, 185, 210];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function computeFlagshipSpecLocal(modules) {
  const base = SHIP_CLASSES.flagship;
  if (!modules || !FLAGSHIP_MODULES) return base;
  const pick = (cat, id) => {
    const arr = FLAGSHIP_MODULES[cat];
    if (!arr || arr.length === 0) return null;
    return arr.find((m) => m.id === id) || arr[0];
  };
  const p = pick('primary', modules.primary);
  const s = pick('secondary', modules.secondary);
  const h = pick('hull', modules.hull);
  const d = pick('drive', modules.drive);
  const r = pick('reactor', modules.reactor);
  return {
    ...base,
    maxHull: h?.maxHull ?? base.maxHull,
    maxCrew: h?.maxCrew ?? base.maxCrew,
    maxEnergy: r?.maxEnergy ?? base.maxEnergy,
    energyRegen: r?.energyRegen ?? base.energyRegen,
    thrust: d?.thrust ?? base.thrust,
    maxSpeed: d?.maxSpeed ?? base.maxSpeed,
    turnRate: d?.turnRate ?? base.turnRate,
    primaryName: p?.name ?? base.primaryName,
    primaryCost: p?.energyCost ?? base.primaryCost,
    primaryCooldown: p?.cooldown ?? base.primaryCooldown,
    primaryDamage: p?.damage ?? 14,
    primarySpeed: p?.speed ?? 790,
    primaryKind: p?.kind ?? 'railgun',
    specialName: s?.name ?? base.specialName,
    specialCost: s?.energyCost ?? base.specialCost,
    specialCooldown: s?.cooldown ?? base.specialCooldown,
    specialKind: s?.kind ?? 'pd',
  };
}

function getBossSpec(id) {
  const external = ShipsData.BOSS_SPECS?.[id];
  const fb = FALLBACK_BOSS_SPECS[id] || FALLBACK_BOSS_SPECS.samatra;
  if (!external) return fb;
  const pylonCount = Number.isFinite(external.pylons)
    ? external.pylons
    : Array.isArray(external.pylons)
      ? external.pylons.length
      : fb.pylons;
  const radius = external.radius || fb.radius;
  const mitigation = Number.isFinite(external.pylonDamageMitigation)
    ? external.pylonDamageMitigation
    : (external.shieldMitigation ?? fb.shieldMitigation);
  return {
    id: external.id || id,
    name: external.name || fb.name,
    radius,
    maxHull: external.maxHull || external.hull || fb.maxHull,
    pylons: pylonCount || fb.pylons,
    pylonHp: external.pylonHp || external.pylonMaxHp || fb.pylonHp,
    pylonOrbitRadius: external.pylonOrbitRadius || (radius * 1.24),
    pylonRadius: external.pylonRadius || fb.pylonRadius,
    // Damage taken multiplier while pylons remain active
    damageScaleWithPylons: clamp(1 - mitigation, 0.1, 1.0),
    pulseInterval: external.pulseInterval || fb.pulseInterval,
    phases: external.phases || 2,
    primaryColor: external.colors?.core || external.primaryColor || external.color || fb.primaryColor,
    accentColor: external.colors?.trim || external.accentColor || fb.accentColor,
    beamColor: external.colors?.glow || external.beamColor || external.accentColor || fb.beamColor,
    colors: external.colors || null,
  };
}

// Per-class RGB lookup precomputed once at module load.
const CLASS_PRIMARY_RGB = CLASS_IDS.map((cid) => {
  const spec = SHIP_CLASSES[cid];
  const faction = FACTIONS[spec?.faction] || FACTIONS.neutral;
  return hexToRgb(faction.color);
});

const CLASS_WEAPON_RGB = {
  flagship: [180, 236, 255],
  earthling: [255, 190, 107],
  urquan: [88, 255, 200],
  kohrah: [255, 126, 56],
  chenjesu: [138, 226, 255],
  chmmr: [184, 242, 255],
  spathi: [255, 208, 102],
  yehat: [255, 124, 110],
  pkunk: [138, 245, 178],
  orz: [255, 166, 92],
  mycon: [255, 110, 52],
  ilwrath: [255, 116, 48],
  melnorme: [255, 220, 112],
};

export class ArmadaSim {
  constructor() {
    // Public state properties matching shared contract
    this.active = false;
    this.finished = false;
    this.paused = false;
    this.simSpeed = 1.0;
    this.time = 0;
    this.order = 'ENGAGE';
    this.playerIdx = -1;
    this.allyAlive = 0;
    this.allyTotal = 0;
    this.enemyAlive = 0;
    this.enemyTotal = 0;
    this.kills = 0;
    this.allyLosses = 0;
    this.boss = null;
    this.onComplete = null;
    this.outcome = null;
    this.retreatSpool = 0;
    this.worldRadius = 1400;
    this.starRadius = 70;
    this.isSkirmish = false;
    this.isFinalBoss = false;
    this.bossId = null;
    this.allyDoctrine = 'balanced';
    this.enemyDoctrine = 'balanced';
    this.waypoint = { x: 0, y: 0, active: false, focusShipIdx: -1 };
    this.classIds = CLASS_IDS;

    this.mode = 'fleet';
    this.enemyLabel = 'HOSTILE FLEET';
    this.settings = { difficulty: 'tactical', shake: true, mouseAim: true, dmgNumbers: true };
    this.finishTimer = 0;
    this.coalitionAllies = [];
    this.coalitionSpawned = false;
    this.asteroids = [];

    // Team macro anchors & headings (updated every tick in O(N))
    this.allyCx = -600;
    this.allyCy = 0;
    this.enemyCx = 600;
    this.enemyCy = 0;
    this.allyForwardAngle = 0;
    this.enemyForwardAngle = Math.PI;
    this.allyMinX = -9999; this.allyMaxX = 9999; this.allyMinY = -9999; this.allyMaxY = 9999;
    this.enemyMinX = -9999; this.enemyMaxX = 9999; this.enemyMinY = -9999; this.enemyMaxY = 9999;

    // Fast deterministic LCG PRNG state
    this._rng = 0x12345678;
    this._manualOverrideTimer = 0;
    this._hudSquadCache = [];
    this._bossSpec = null;

    // Spatial Hash Grid constants exposed for FleetAI
    this.cellSize = CELL_SIZE;
    this.invCellSize = INV_CELL_SIZE;
    this.gridDim = GRID_DIM;
    this.gridOrigin = GRID_ORIGIN;

    // Spatial hash head/next arrays (zero GC)
    this.gridHead = new Int32Array(GRID_CELLS);
    this.allyGridHead = new Int32Array(GRID_CELLS);
    this.enemyGridHead = new Int32Array(GRID_CELLS);
    this.pdProjGridHead = new Int32Array(GRID_CELLS);

    this.gridNext = new Int32Array(MAX_SHIPS);
    this.teamGridNext = new Int32Array(MAX_SHIPS);
    this.pdProjGridNext = new Int32Array(MAX_PROJECTILES);

    // Compact alive indices per team for O(1) strided long-range target sampling
    this.allyList = new Int32Array(MAX_SHIPS);
    this.enemyList = new Int32Array(MAX_SHIPS);

    // === Ship SoA Buffers (MAX_SHIPS = 2048) ===
    this.shipCount = 0;
    this.shipX = new Float32Array(MAX_SHIPS);
    this.shipY = new Float32Array(MAX_SHIPS);
    this.shipVx = new Float32Array(MAX_SHIPS);
    this.shipVy = new Float32Array(MAX_SHIPS);
    this.shipHeading = new Float32Array(MAX_SHIPS);
    this.shipTurretAngle = new Float32Array(MAX_SHIPS);
    this.shipHull = new Float32Array(MAX_SHIPS);
    this.shipMaxHull = new Float32Array(MAX_SHIPS);
    this.shipEnergy = new Float32Array(MAX_SHIPS);
    this.shipMaxEnergy = new Float32Array(MAX_SHIPS);
    this.shipEnergyRegen = new Float32Array(MAX_SHIPS);
    this.shipCrew = new Float32Array(MAX_SHIPS);
    this.shipMaxCrew = new Float32Array(MAX_SHIPS);
    this.shipShield = new Float32Array(MAX_SHIPS);
    this.shipMaxShield = new Float32Array(MAX_SHIPS);
    this.shipShieldActive = new Float32Array(MAX_SHIPS);
    this.shipShieldPulse = new Float32Array(MAX_SHIPS);
    this.shipRadius = new Float32Array(MAX_SHIPS);
    this.shipMass = new Float32Array(MAX_SHIPS);
    this.shipInvMass = new Float32Array(MAX_SHIPS);
    this.shipThrust = new Float32Array(MAX_SHIPS);
    this.shipMaxSpeed = new Float32Array(MAX_SHIPS);
    this.shipTurnRate = new Float32Array(MAX_SHIPS);
    this.shipDmgMult = new Float32Array(MAX_SHIPS);
    this.shipSpeedMult = new Float32Array(MAX_SHIPS);
    this.shipMissileDodge = new Float32Array(MAX_SHIPS);
    this.shipPreferredRange = new Float32Array(MAX_SHIPS);
    this.shipFireCd = new Float32Array(MAX_SHIPS);
    this.shipSpecCd = new Float32Array(MAX_SHIPS);
    this.shipZapsatCd = new Float32Array(MAX_SHIPS);
    this.shipZapsatAngle = new Float32Array(MAX_SHIPS);
    this.shipAiTimer = new Float32Array(MAX_SHIPS);
    this.shipConfused = new Float32Array(MAX_SHIPS);
    this.shipHitFlash = new Float32Array(MAX_SHIPS);
    this.shipWarpAlpha = new Float32Array(MAX_SHIPS);
    this.shipFormX = new Float32Array(MAX_SHIPS);
    this.shipFormY = new Float32Array(MAX_SHIPS);
    this.shipPrimaryCost = new Float32Array(MAX_SHIPS);
    this.shipPrimaryCooldown = new Float32Array(MAX_SHIPS);
    this.shipPrimaryDamage = new Float32Array(MAX_SHIPS);
    this.shipPrimarySpeed = new Float32Array(MAX_SHIPS);
    this.shipSpecialCost = new Float32Array(MAX_SHIPS);
    this.shipSpecialCooldown = new Float32Array(MAX_SHIPS);
    this.shipTurnCmd = new Float32Array(MAX_SHIPS);
    this.shipThrustCmd = new Float32Array(MAX_SHIPS);
    this.shipBrakeCmd = new Float32Array(MAX_SHIPS);
    this.shipXp = new Float32Array(MAX_SHIPS);

    this.shipTeam = new Uint8Array(MAX_SHIPS);
    this.shipClassIdx = new Uint8Array(MAX_SHIPS);
    this.shipAlive = new Uint8Array(MAX_SHIPS);
    this.shipRole = new Uint8Array(MAX_SHIPS);
    this.shipAiState = new Uint8Array(MAX_SHIPS);
    this.shipThrustOn = new Uint8Array(MAX_SHIPS);
    this.shipCloaked = new Uint8Array(MAX_SHIPS);
    this.shipRebornUsed = new Uint8Array(MAX_SHIPS);
    this.shipIsFlagship = new Uint8Array(MAX_SHIPS);
    this.shipMuzzleToggle = new Uint8Array(MAX_SHIPS);
    this.shipFighterCount = new Uint8Array(MAX_SHIPS);
    this.shipFire1Cmd = new Uint8Array(MAX_SHIPS);
    this.shipFire2Cmd = new Uint8Array(MAX_SHIPS);
    this.shipPrimaryKind = new Uint8Array(MAX_SHIPS);
    this.shipSpecialKind = new Uint8Array(MAX_SHIPS);
    this.shipColorR = new Uint8Array(MAX_SHIPS);
    this.shipColorG = new Uint8Array(MAX_SHIPS);
    this.shipColorB = new Uint8Array(MAX_SHIPS);

    this.shipStrafeDir = new Int8Array(MAX_SHIPS);
    this.shipSlot = new Uint16Array(MAX_SHIPS);
    this.shipKillCount = new Uint16Array(MAX_SHIPS);
    this.shipTargetIdx = new Int32Array(MAX_SHIPS);
    this.shipActiveShard = new Int32Array(MAX_SHIPS);

    // Non-hot metadata array populated at spawn only (zero GC per tick)
    this.shipMeta = new Array(MAX_SHIPS);

    // === Projectile Pool SoA (MAX_PROJECTILES = 8192) ===
    this.projCount = 0;
    this.projX = new Float32Array(MAX_PROJECTILES);
    this.projY = new Float32Array(MAX_PROJECTILES);
    this.projVx = new Float32Array(MAX_PROJECTILES);
    this.projVy = new Float32Array(MAX_PROJECTILES);
    this.projSpeed = new Float32Array(MAX_PROJECTILES);
    this.projDamage = new Float32Array(MAX_PROJECTILES);
    this.projLife = new Float32Array(MAX_PROJECTILES);
    this.projMaxLife = new Float32Array(MAX_PROJECTILES);
    this.projRadius = new Float32Array(MAX_PROJECTILES);
    this.projTurnRate = new Float32Array(MAX_PROJECTILES);
    this.projAngle = new Float32Array(MAX_PROJECTILES);
    this.projTeam = new Uint8Array(MAX_PROJECTILES);
    this.projKind = new Uint8Array(MAX_PROJECTILES);
    this.projR = new Uint8Array(MAX_PROJECTILES);
    this.projG = new Uint8Array(MAX_PROJECTILES);
    this.projB = new Uint8Array(MAX_PROJECTILES);
    this.projOwnerIdx = new Int32Array(MAX_PROJECTILES);
    this.projTargetIdx = new Int32Array(MAX_PROJECTILES);

    // === Particle Pool SoA (MAX_PARTICLES = 4096) ===
    this.partCount = 0;
    this._partCursor = 0;
    this.partX = new Float32Array(MAX_PARTICLES);
    this.partY = new Float32Array(MAX_PARTICLES);
    this.partVx = new Float32Array(MAX_PARTICLES);
    this.partVy = new Float32Array(MAX_PARTICLES);
    this.partLife = new Float32Array(MAX_PARTICLES);
    this.partMaxLife = new Float32Array(MAX_PARTICLES);
    this.partSize = new Float32Array(MAX_PARTICLES);
    this.partR = new Uint8Array(MAX_PARTICLES);
    this.partG = new Uint8Array(MAX_PARTICLES);
    this.partB = new Uint8Array(MAX_PARTICLES);
    this.partAdditive = new Uint8Array(MAX_PARTICLES);

    // === Fighter Pool SoA (MAX_FIGHTERS = 512) ===
    this.fighterCount = 0;
    this.fighterX = new Float32Array(MAX_FIGHTERS);
    this.fighterY = new Float32Array(MAX_FIGHTERS);
    this.fighterVx = new Float32Array(MAX_FIGHTERS);
    this.fighterVy = new Float32Array(MAX_FIGHTERS);
    this.fighterHeading = new Float32Array(MAX_FIGHTERS);
    this.fighterHp = new Float32Array(MAX_FIGHTERS);
    this.fighterFireCd = new Float32Array(MAX_FIGHTERS);
    this.fighterTeam = new Uint8Array(MAX_FIGHTERS);
    this.fighterAmmo = new Uint8Array(MAX_FIGHTERS);
    this.fighterReturning = new Uint8Array(MAX_FIGHTERS);
    this.fighterR = new Uint8Array(MAX_FIGHTERS);
    this.fighterG = new Uint8Array(MAX_FIGHTERS);
    this.fighterB = new Uint8Array(MAX_FIGHTERS);
    this.fighterOwnerIdx = new Int32Array(MAX_FIGHTERS);
    this.fighterTargetIdx = new Int32Array(MAX_FIGHTERS);

    // === Beam Pool SoA (MAX_BEAMS = 1024) ===
    this.beamCount = 0;
    this.beamX1 = new Float32Array(MAX_BEAMS);
    this.beamY1 = new Float32Array(MAX_BEAMS);
    this.beamX2 = new Float32Array(MAX_BEAMS);
    this.beamY2 = new Float32Array(MAX_BEAMS);
    this.beamLife = new Float32Array(MAX_BEAMS);
    this.beamMaxLife = new Float32Array(MAX_BEAMS);
    this.beamWidth = new Float32Array(MAX_BEAMS);
    this.beamR = new Uint8Array(MAX_BEAMS);
    this.beamG = new Uint8Array(MAX_BEAMS);
    this.beamB = new Uint8Array(MAX_BEAMS);

    // === Expanding Ring / Shockwave Pool SoA (MAX_RINGS = 128) ===
    this.ringCount = 0;
    this.ringX = new Float32Array(MAX_RINGS);
    this.ringY = new Float32Array(MAX_RINGS);
    this.ringRadius = new Float32Array(MAX_RINGS);
    this.ringMaxRadius = new Float32Array(MAX_RINGS);
    this.ringSpeed = new Float32Array(MAX_RINGS);
    this.ringDamage = new Float32Array(MAX_RINGS);
    this.ringAlpha = new Float32Array(MAX_RINGS);
    this.ringTeam = new Uint8Array(MAX_RINGS);
    this.ringLethal = new Uint8Array(MAX_RINGS);
    this.ringKind = new Uint8Array(MAX_RINGS); // 0=visual, 1=damage, 2=emp
    this.ringR = new Uint8Array(MAX_RINGS);
    this.ringG = new Uint8Array(MAX_RINGS);
    this.ringB = new Uint8Array(MAX_RINGS);
    this.ringOwnerIdx = new Int32Array(MAX_RINGS);

    // Reusable zero-GC minimap buffers
    this._minimapX = new Float32Array(MAX_MINIMAP_DOTS);
    this._minimapY = new Float32Array(MAX_MINIMAP_DOTS);
    this._minimapTeam = new Uint8Array(MAX_MINIMAP_DOTS);
    this._minimapObj = {
      allyTotal: 0,
      enemyTotal: 0,
      allyAlive: 0,
      enemyAlive: 0,
      dotCount: 0,
      dotX: this._minimapX,
      dotY: this._minimapY,
      dotTeam: this._minimapTeam,
      worldRadius: 1400,
      starRadius: 70,
      playerX: 0,
      playerY: 0,
      playerAlive: false,
      boss: null,
      waypoint: this.waypoint,
    };

    // Reusable zero-copy render state view referencing TypedArrays directly
    this._beamPoolView = {
      count: 0,
      x1: this.beamX1,
      y1: this.beamY1,
      x2: this.beamX2,
      y2: this.beamY2,
      life: this.beamLife,
      maxLife: this.beamMaxLife,
      width: this.beamWidth,
      r: this.beamR,
      g: this.beamG,
      b: this.beamB,
    };

    this._ringPoolView = {
      count: 0,
      x: this.ringX,
      y: this.ringY,
      radius: this.ringRadius,
      maxRadius: this.ringMaxRadius,
      alpha: this.ringAlpha,
      r: this.ringR,
      g: this.ringG,
      b: this.ringB,
      kind: this.ringKind,
    };

    this._renderState = {
      active: false,
      finished: false,
      paused: false,
      time: 0,
      worldRadius: 1400,
      starRadius: 70,
      playerIdx: -1,
      shipCount: 0,
      allyAlive: 0,
      allyTotal: 0,
      enemyAlive: 0,
      enemyTotal: 0,
      kills: 0,
      order: 'ENGAGE',
      retreatSpool: 0,
      classIds: CLASS_IDS,
      asteroids: this.asteroids,
      boss: null,
      waypoint: this.waypoint,
      // Ship SoA references
      shipX: this.shipX,
      shipY: this.shipY,
      shipVx: this.shipVx,
      shipVy: this.shipVy,
      shipHeading: this.shipHeading,
      shipTurretAngle: this.shipTurretAngle,
      shipHull: this.shipHull,
      shipMaxHull: this.shipMaxHull,
      shipEnergy: this.shipEnergy,
      shipMaxEnergy: this.shipMaxEnergy,
      shipShield: this.shipShield,
      shipMaxShield: this.shipMaxShield,
      shipShieldActive: this.shipShieldActive,
      shipShieldPulse: this.shipShieldPulse,
      shipRadius: this.shipRadius,
      shipTeam: this.shipTeam,
      shipClassIdx: this.shipClassIdx,
      shipAlive: this.shipAlive,
      shipRole: this.shipRole,
      shipAiState: this.shipAiState,
      shipThrustOn: this.shipThrustOn,
      shipCloaked: this.shipCloaked,
      shipHitFlash: this.shipHitFlash,
      shipWarpAlpha: this.shipWarpAlpha,
      shipIsFlagship: this.shipIsFlagship,
      shipZapsatAngle: this.shipZapsatAngle,
      shipColorR: this.shipColorR,
      shipColorG: this.shipColorG,
      shipColorB: this.shipColorB,
      shipKillCount: this.shipKillCount,
      // Projectile SoA references
      projCount: 0,
      projX: this.projX,
      projY: this.projY,
      projVx: this.projVx,
      projVy: this.projVy,
      projKind: this.projKind,
      projTeam: this.projTeam,
      projRadius: this.projRadius,
      projLife: this.projLife,
      projMaxLife: this.projMaxLife,
      projAngle: this.projAngle,
      projR: this.projR,
      projG: this.projG,
      projB: this.projB,
      // Particle SoA references
      partCount: 0,
      partX: this.partX,
      partY: this.partY,
      partVx: this.partVx,
      partVy: this.partVy,
      partLife: this.partLife,
      partMaxLife: this.partMaxLife,
      partSize: this.partSize,
      partR: this.partR,
      partG: this.partG,
      partB: this.partB,
      partAdditive: this.partAdditive,
      // Fighter SoA references
      fighterCount: 0,
      fighterX: this.fighterX,
      fighterY: this.fighterY,
      fighterVx: this.fighterVx,
      fighterVy: this.fighterVy,
      fighterHeading: this.fighterHeading,
      fighterTeam: this.fighterTeam,
      fighterR: this.fighterR,
      fighterG: this.fighterG,
      fighterB: this.fighterB,
      // Beam & ring pools
      beamPool: this._beamPoolView,
      ringPool: this._ringPoolView,
    };

    // Scratch arrays for planet normalization (avoids per-frame allocation)
    this._planetScratch = [];
    this._emptyPlanets = [];
    this._lastPlanets = this._emptyPlanets;
    this._lastPlanetCount = 0;
  }

  _nextRand() {
    let x = this._rng | 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this._rng = x | 0;
    return x & 0x7fffffff;
  }

  _rand01() {
    return (this._nextRand() & 0xfffffff) / 0x10000000;
  }

  _expandRoster(counts, fleet, team, flagshipModules, diffMult) {
    const out = [];
    if (fleet && Array.isArray(fleet) && fleet.length > 0) {
      for (let i = 0; i < fleet.length && out.length < MAX_PER_SIDE; i++) {
        const entry = fleet[i];
        if (typeof entry === 'string') {
          const cid = SHIP_CLASSES[entry] ? entry : 'earthling';
          const spec = SHIP_CLASSES[cid];
          const f = FACTIONS[spec?.faction] || FACTIONS.neutral;
          out.push({
            uid: `${team === 0 ? 'ally' : 'enemy'}_${i}`,
            classId: cid,
            name: `${f.shortName} ${i + 1}`,
            isFlagship: team === 0 && cid === 'flagship',
            hull: Math.round(spec.maxHull * (team === 1 ? diffMult : 1)),
            maxHull: Math.round(spec.maxHull * (team === 1 ? diffMult : 1)),
            crew: spec.maxCrew,
            maxCrew: spec.maxCrew,
            xp: 0,
            kills: 0,
            mod: 'none',
            spec: (team === 0 && cid === 'flagship' && flagshipModules)
              ? computeFlagshipSpecLocal(flagshipModules)
              : spec,
          });
        } else if (entry && typeof entry === 'object') {
          const cid = SHIP_CLASSES[entry.classId] ? entry.classId : 'earthling';
          const baseSpec = (team === 0 && (entry.isFlagship || cid === 'flagship') && flagshipModules)
            ? computeFlagshipSpecLocal(flagshipModules)
            : (entry.spec || SHIP_CLASSES[cid]);
          const maxH = Math.round((entry.maxHull ?? baseSpec.maxHull) * (team === 1 ? diffMult : 1));
          out.push({
            uid: entry.uid || `${team === 0 ? 'ally' : 'enemy'}_${i}`,
            classId: cid,
            name: entry.name || `${baseSpec.name}`,
            isFlagship: !!(entry.isFlagship || (team === 0 && cid === 'flagship')),
            hull: entry.hull ?? maxH,
            maxHull: maxH,
            crew: entry.crew ?? baseSpec.maxCrew,
            maxCrew: entry.maxCrew ?? baseSpec.maxCrew,
            xp: entry.xp || 0,
            kills: entry.kills || 0,
            mod: entry.mod || 'none',
            spec: baseSpec,
          });
        }
      }
    } else if (counts && typeof counts === 'object') {
      let idx = 0;
      for (let c = 0; c < CLASS_IDS.length && out.length < MAX_PER_SIDE; c++) {
        const cid = CLASS_IDS[c];
        const qty = Math.max(0, Math.floor(counts[cid] || 0));
        if (qty <= 0) continue;
        const spec = (team === 0 && cid === 'flagship' && flagshipModules)
          ? computeFlagshipSpecLocal(flagshipModules)
          : SHIP_CLASSES[cid];
        const f = FACTIONS[spec?.faction] || FACTIONS.neutral;
        const maxH = Math.round(spec.maxHull * (team === 1 ? diffMult : 1));
        for (let k = 0; k < qty && out.length < MAX_PER_SIDE; k++) {
          idx++;
          out.push({
            uid: `${team === 0 ? 'ally' : 'enemy'}_${cid}_${k}`,
            classId: cid,
            name: cid === 'flagship' && k === 0 ? 'INS Horizon' : `${f.shortName} ${idx}`,
            isFlagship: team === 0 && cid === 'flagship' && k === 0,
            hull: maxH,
            maxHull: maxH,
            crew: spec.maxCrew,
            maxCrew: spec.maxCrew,
            xp: 0,
            kills: 0,
            mod: 'none',
            spec,
          });
        }
      }
    }
    return out;
  }

  start({
    allyCounts = null,
    enemyCounts = null,
    allyFleet = null,
    enemyFleet = null,
    flagshipModules = null,
    system = null,
    mode = 'fleet',
    isSkirmish = false,
    isFinalBoss = false,
    bossId = null,
    coalitionAllies = [],
    allyDoctrine = 'balanced',
    enemyDoctrine = 'balanced',
    settings = null,
    worldRadius = 0,
    enemyLabel = 'HOSTILE FLEET',
    onComplete = null,
  } = {}) {
    if (settings) this.settings = { ...this.settings, ...settings };
    this._rng = (0x9e3779b9 ^ ((system?.id?.length || 7) * 2654435761)) >>> 0;

    this.active = true;
    this.finished = false;
    this.paused = false;
    this.simSpeed = 1.0;
    this.time = 0;
    this.outcome = null;
    this.finishTimer = 0;
    this.retreatSpool = 0;
    this.onComplete = onComplete;
    this.mode = mode;
    this.isSkirmish = !!isSkirmish;
    this.isFinalBoss = !!isFinalBoss;
    this.bossId = bossId || (isFinalBoss ? 'samatra' : null);
    this.allyDoctrine = DOCTRINES.includes(allyDoctrine) ? allyDoctrine : 'balanced';
    this.enemyDoctrine = DOCTRINES.includes(enemyDoctrine) ? enemyDoctrine : 'balanced';
    this.order = 'ENGAGE';
    this.enemyLabel = enemyLabel;
    this.coalitionAllies = Array.isArray(coalitionAllies) ? coalitionAllies : [];
    this.coalitionSpawned = false;
    this.waypoint.x = 0;
    this.waypoint.y = 0;
    this.waypoint.active = false;
    this.waypoint.focusShipIdx = -1;
    this._manualOverrideTimer = 0;

    // Reset pools
    this.shipCount = 0;
    this.projCount = 0;
    this.partCount = 0;
    this._partCursor = 0;
    this.fighterCount = 0;
    this.beamCount = 0;
    this.ringCount = 0;
    this.kills = 0;
    this.allyLosses = 0;
    this.playerIdx = -1;
    this.shipMeta.fill(null);

    const diffMult = this.settings.difficulty === 'story' ? 0.78 : this.settings.difficulty === 'admiral' ? 1.24 : 1.0;
    const allies = this._expandRoster(allyCounts, allyFleet, 0, flagshipModules, 1.0);
    const enemies = this._expandRoster(enemyCounts, enemyFleet, 1, null, diffMult);

    this.allyTotal = allies.length;
    this.enemyTotal = enemies.length;
    this.allyAlive = allies.length;
    this.enemyAlive = enemies.length;

    // Star & world scaling
    this.starRadius = Number.isFinite(system?.starRadius) ? system.starRadius * 1.15 : 70;
    const maxSide = Math.max(allies.length, enemies.length, 1);
    const autoWorldR = Math.round(clamp(1080 + Math.sqrt(maxSide) * 146, 1150, 5800));
    this.worldRadius = Number.isFinite(worldRadius) && worldRadius >= 900 ? worldRadius : autoWorldR;

    // Build initial system planets snapshot for safe spawn clearance
    const initPlanets = [];
    let maxOrbitR = 380;
    if (Array.isArray(system?.planets)) {
      for (let i = 0; i < system.planets.length; i++) {
        const p = system.planets[i];
        const ang = p.angle || 0;
        const r = p.orbitR || (160 + i * 95);
        if (r > maxOrbitR) maxOrbitR = r;
        initPlanets.push({ x: Math.cos(ang) * r, y: Math.sin(ang) * r * 0.72, radius: (p.size || 24) * 1.3 });
      }
    }
    this._lastPlanets = initPlanets;
    this._lastPlanetCount = initPlanets.length;

    // Optional boss setup (Samatra / Architect)
    this.boss = null;
    this._bossSpec = null;
    if (this.bossId) {
      const bs = getBossSpec(this.bossId);
      this._bossSpec = bs;
      const pylonList = [];
      const orbitR = bs.pylonOrbitRadius || bs.radius * 1.24;
      for (let i = 0; i < bs.pylons; i++) {
        const a = (i / bs.pylons) * Math.PI * 2;
        pylonList.push({
          id: i,
          angle: a,
          x: Math.cos(a) * orbitR,
          y: Math.sin(a) * orbitR,
          hp: bs.pylonHp,
          maxHp: bs.pylonHp,
          radius: bs.pylonRadius,
        });
      }
      this.boss = {
        id: bs.id,
        name: bs.name,
        x: 0,
        y: 0,
        hull: bs.maxHull,
        maxHull: bs.maxHull,
        pylons: bs.pylons,
        maxPylons: bs.pylons,
        pylonOrbitRadius: orbitR,
        radius: bs.radius,
        phase: 1,
        pylonsList: pylonList,
        flash: 0,
        turretAngle: 0,
        pulseCd: bs.pulseInterval,
        beamCd: 2.8,
        primaryColor: bs.primaryColor,
        accentColor: bs.accentColor,
        beamColor: bs.beamColor,
        colors: bs.colors,
      };
    }

    // Spawn asteroids in safe ring outside star & spawn lines
    this.asteroids = [];
    const astCount = maxSide >= 200 ? 16 : (this.boss ? 8 : 11);
    for (let i = 0; i < astCount; i++) {
      const ang = (i / astCount) * Math.PI * 2 + this._rand01() * 0.4;
      const dist = clamp(this.starRadius + 240 + this._rand01() * (this.worldRadius * 0.45), 320, this.worldRadius - 300);
      const r = 18 + this._rand01() * 20;
      const verts = [];
      const vc = 7 + (i % 3);
      for (let v = 0; v < vc; v++) {
        const va = (v / vc) * Math.PI * 2;
        const vr = r * (0.72 + this._rand01() * 0.38);
        verts.push({ x: Math.cos(va) * vr, y: Math.sin(va) * vr });
      }
      this.asteroids.push({
        x: Math.cos(ang) * dist,
        y: Math.sin(ang) * dist,
        vx: (this._rand01() - 0.5) * 20,
        vy: (this._rand01() - 0.5) * 20,
        r,
        hp: r * 3.0,
        rot: this._rand01() * Math.PI * 2,
        rotSpeed: (this._rand01() - 0.5) * 0.55,
        verts,
      });
    }

    // Formation spacing & anchor distance (keeps both armadas safely outside star & planets!)
    const spacing = maxSide <= 6 ? 130 : maxSide <= 60 ? 105 : maxSide <= 250 ? 94 : 88;
    const minAnchor = Math.max(this.starRadius + 300, maxOrbitR * 0.8 + 160, 520);
    const spawnDist = maxSide <= 2
      ? clamp(540, minAnchor * 0.85, this.worldRadius * 0.52)
      : clamp(minAnchor + Math.sqrt(maxSide) * 46, minAnchor, this.worldRadius * 0.48);

    // Spawn allies on left (-X facing 0)
    const allyAnchorX = -spawnDist;
    const allyAnchorY = 0;
    for (let i = 0; i < allies.length; i++) {
      const idx = this._spawnShip(allies[i], 0, i, allies.length, allyAnchorX, allyAnchorY, 0, spacing, initPlanets);
      if (this.playerIdx === -1 && allies[i].isFlagship) this.playerIdx = idx;
    }
    if (this.playerIdx === -1 && allies.length > 0) this.playerIdx = 0;

    // Spawn enemies on right (+X facing Math.PI)
    const enemyAnchorX = spawnDist;
    const enemyAnchorY = 0;
    for (let i = 0; i < enemies.length; i++) {
      this._spawnShip(enemies[i], 1, i, enemies.length, enemyAnchorX, enemyAnchorY, Math.PI, spacing, initPlanets);
    }

    this._recomputeMacroAndGrid();
    this._syncViews();
  }

  _spawnShip(rec, team, slotIdx, totalInTeam, anchorX, anchorY, heading, spacing, planets) {
    if (this.shipCount >= MAX_SHIPS) return -1;
    const i = this.shipCount++;
    const cid = SHIP_CLASSES[rec.classId] ? rec.classId : 'earthling';
    const spec = rec.spec || SHIP_CLASSES[cid];
    const mod = ESCORT_MODS?.[rec.mod || 'none'] || ESCORT_MODS?.none || { hullMult: 1, energyMult: 1, missileDodge: 0 };
    const rank = getShipRank ? getShipRank(rec.xp || 0) : { code: 'ENS', dmgMult: 1, regenMult: 1, speedMult: 1 };
    const prof = getClassAIProfile(cid, spec);
    const cIdx = CLASS_TO_IDX.has(cid) ? CLASS_TO_IDX.get(cid) : 0;

    const form = computeFormationOffset(team === 0 ? this.order : 'LINE', prof.role, slotIdx, totalInTeam, spacing);
    const cf = Math.cos(heading);
    const sf = Math.sin(heading);
    let sx = anchorX + form.x * cf - form.y * sf;
    let sy = anchorY + form.x * sf + form.y * cf;

    // Push ship cleanly outside star, planets, and worldRadius
    const safeStar = this.starRadius + spec.radius + 140;
    let sdSq = sx * sx + sy * sy;
    if (sdSq < safeStar * safeStar) {
      const sd = Math.sqrt(sdSq) || 1;
      const nx = sdSq > 0.01 ? sx / sd : (team === 0 ? -1 : 1);
      const ny = sdSq > 0.01 ? sy / sd : 0;
      sx = nx * safeStar;
      sy = ny * safeStar;
    }
    if (planets) {
      for (let p = 0; p < planets.length; p++) {
        const pl = planets[p];
        const dx = sx - pl.x;
        const dy = sy - pl.y;
        const minD = pl.radius + spec.radius + 55;
        const dSq = dx * dx + dy * dy;
        if (dSq < minD * minD) {
          const d = Math.sqrt(dSq) || 1;
          sx = pl.x + (dSq > 0.01 ? dx / d : (team === 0 ? -1 : 1)) * minD;
          sy = pl.y + (dSq > 0.01 ? dy / d : 0.7) * minD;
        }
      }
    }
    const maxR = this.worldRadius - 120;
    const rLen = Math.hypot(sx, sy);
    if (rLen > maxR) {
      sx = (sx / rLen) * maxR;
      sy = (sy / rLen) * maxR;
    }

    const maxHull = Math.max(10, Math.round((rec.maxHull ?? spec.maxHull) * (mod.hullMult || 1)));
    const maxEnergy = Math.max(20, Math.round((spec.maxEnergy || 80) * (mod.energyMult || 1)));
    const mass = Math.max(1, spec.mass || 6);
    const rgb = CLASS_PRIMARY_RGB[cIdx] || [160, 185, 210];
    const hasShieldClass = cid === 'yehat' || cid === 'chmmr' || cid === 'flagship';
    const maxShield = hasShieldClass ? Math.round(maxHull * 0.25) : 0;

    this.shipX[i] = sx;
    this.shipY[i] = sy;
    this.shipVx[i] = Math.cos(heading) * 45;
    this.shipVy[i] = Math.sin(heading) * 45;
    this.shipHeading[i] = heading;
    this.shipTurretAngle[i] = heading;
    this.shipHull[i] = Math.max(10, Math.min(maxHull, rec.hull ?? maxHull));
    this.shipMaxHull[i] = maxHull;
    this.shipEnergy[i] = maxEnergy;
    this.shipMaxEnergy[i] = maxEnergy;
    this.shipEnergyRegen[i] = (spec.energyRegen || 12) * (mod.energyMult || 1) * (rank.regenMult || 1);
    this.shipCrew[i] = Math.max(1, rec.crew ?? spec.maxCrew ?? 20);
    this.shipMaxCrew[i] = Math.max(1, rec.maxCrew ?? spec.maxCrew ?? 20);
    this.shipShield[i] = maxShield;
    this.shipMaxShield[i] = maxShield;
    this.shipShieldActive[i] = 0;
    this.shipShieldPulse[i] = 0;
    this.shipRadius[i] = spec.radius || 28;
    this.shipMass[i] = mass;
    this.shipInvMass[i] = 1 / mass;
    this.shipThrust[i] = spec.thrust || 220;
    this.shipMaxSpeed[i] = (spec.maxSpeed || 250) * (rank.speedMult || 1);
    this.shipTurnRate[i] = spec.turnRate || 2.5;
    this.shipDmgMult[i] = rank.dmgMult || 1.0;
    this.shipSpeedMult[i] = rank.speedMult || 1.0;
    this.shipMissileDodge[i] = mod.missileDodge || 0;
    this.shipPreferredRange[i] = prof.preferredRange;
    this.shipFireCd[i] = this._rand01() * 0.25;
    this.shipSpecCd[i] = this._rand01() * 0.4;
    this.shipZapsatCd[i] = 0.4 + this._rand01() * 0.4;
    this.shipZapsatAngle[i] = this._rand01() * Math.PI * 2;
    this.shipAiTimer[i] = this._rand01() * 0.65;
    this.shipConfused[i] = 0;
    this.shipHitFlash[i] = 0;
    this.shipWarpAlpha[i] = 0.25;
    this.shipFormX[i] = form.x;
    this.shipFormY[i] = form.y;
    this.shipXp[i] = rec.xp || 0;

    // Weapon specs cached flat in TypedArrays
    this.shipPrimaryCost[i] = spec.primaryCost ?? 8;
    this.shipPrimaryCooldown[i] = spec.primaryCooldown ?? 0.35;
    this.shipPrimaryDamage[i] = spec.primaryDamage ?? 14;
    this.shipPrimarySpeed[i] = spec.primarySpeed ?? prof.projSpeed;
    this.shipSpecialCost[i] = spec.specialCost ?? 16;
    this.shipSpecialCooldown[i] = spec.specialCooldown ?? 0.9;
    this.shipPrimaryKind[i] = rec.isFlagship ? (PRIM_KIND_MAP[spec.primaryKind] ?? PRIM_RAILGUN) : 0;
    this.shipSpecialKind[i] = rec.isFlagship ? (SPEC_KIND_MAP[spec.specialKind] ?? SPEC_PD) : 0;

    this.shipTurnCmd[i] = 0;
    this.shipThrustCmd[i] = 0;
    this.shipBrakeCmd[i] = 0;
    this.shipFire1Cmd[i] = 0;
    this.shipFire2Cmd[i] = 0;

    this.shipTeam[i] = team;
    this.shipClassIdx[i] = cIdx;
    this.shipAlive[i] = 1;
    this.shipRole[i] = prof.role;
    this.shipAiState[i] = 0;
    this.shipThrustOn[i] = 0;
    this.shipCloaked[i] = 0;
    this.shipRebornUsed[i] = 0;
    this.shipIsFlagship[i] = rec.isFlagship ? 1 : 0;
    this.shipMuzzleToggle[i] = 0;
    this.shipFighterCount[i] = 0;
    this.shipColorR[i] = rgb[0];
    this.shipColorG[i] = rgb[1];
    this.shipColorB[i] = rgb[2];
    this.shipStrafeDir[i] = (slotIdx & 1) === 0 ? 1 : -1;
    this.shipSlot[i] = slotIdx;
    this.shipKillCount[i] = rec.kills || 0;
    this.shipTargetIdx[i] = -1;
    this.shipActiveShard[i] = -1;

    this.shipMeta[i] = {
      uid: rec.uid || `s_${i}`,
      classId: cid,
      name: rec.name || spec.name,
      isFlagship: !!rec.isFlagship,
      rankCode: rank.code || 'ENS',
      mod: rec.mod || 'none',
    };

    if (totalInTeam <= 48) {
      this._spawnRing(sx, sy, 10, 108, 300, 0, team === 0 ? 100 : 255, team === 0 ? 205 : 115, team === 0 ? 255 : 65, 0.85, false, team, -1);
    }
    return i;
  }

  _recomputeAllyFormations() {
    const alive = this.allyAlive || 1;
    const spacing = alive <= 6 ? 130 : alive <= 60 ? 105 : alive <= 250 ? 94 : 88;
    let slot = 0;
    for (let i = 0; i < this.shipCount; i++) {
      if (this.shipAlive[i] === 1 && this.shipTeam[i] === 0) {
        const off = computeFormationOffset(this.order, this.shipRole[i], slot++, alive, spacing);
        this.shipFormX[i] = off.x;
        this.shipFormY[i] = off.y;
      }
    }
  }

  setOrder(order) {
    if (!TACTICAL_ORDERS.includes(order)) return;
    this.order = order;
    this._recomputeAllyFormations();
  }

  setFleetWaypoint(wx, wy, focusShipIdx = -1) {
    this.waypoint.x = clamp(Number.isFinite(wx) ? wx : 0, -this.worldRadius, this.worldRadius);
    this.waypoint.y = clamp(Number.isFinite(wy) ? wy : 0, -this.worldRadius, this.worldRadius);
    this.waypoint.active = true;
    this.waypoint.focusShipIdx = (Number.isInteger(focusShipIdx) && focusShipIdx >= 0 && focusShipIdx < this.shipCount) ? focusShipIdx : -1;
    if (this.waypoint.focusShipIdx >= 0 && this.shipAlive[this.waypoint.focusShipIdx] && this.shipTeam[this.waypoint.focusShipIdx] === 1) {
      this.order = 'FOCUS';
    }
  }

  togglePause() {
    this.paused = !this.paused;
    return this.paused;
  }

  setSimSpeed(speed) {
    if (!Number.isFinite(speed)) return;
    this.simSpeed = clamp(speed, 0.25, 4.0);
  }

  requestRetreat() {
    if (this.finished || this.retreatSpool > 0) return;
    this.order = 'RETREAT';
    this.retreatSpool = 2.8;
  }

  selectShipByIndex(idx) {
    let seen = 0;
    // Flagship first to match getHUD().squad order
    for (let i = 0; i < this.shipCount; i++) {
      if (this.shipAlive[i] === 1 && this.shipTeam[i] === 0 && this.shipIsFlagship[i] === 1) {
        if (seen === idx) { this.playerIdx = i; return i; }
        seen++;
      }
    }
    for (let i = 0; i < this.shipCount; i++) {
      if (this.shipAlive[i] === 1 && this.shipTeam[i] === 0 && this.shipIsFlagship[i] === 0) {
        if (seen === idx) { this.playerIdx = i; return i; }
        seen++;
      }
    }
    return -1;
  }

  pickShip(wx, wy, teamFilter = -1) {
    const gx = Math.floor((wx - GRID_ORIGIN) * INV_CELL_SIZE);
    const gy = Math.floor((wy - GRID_ORIGIN) * INV_CELL_SIZE);
    let best = -1;
    let bestDistSq = Infinity;
    const minX = Math.max(0, gx - 1);
    const maxX = Math.min(GRID_DIM - 1, gx + 1);
    const minY = Math.max(0, gy - 1);
    const maxY = Math.min(GRID_DIM - 1, gy + 1);
    const head = teamFilter === 0 ? this.allyGridHead : teamFilter === 1 ? this.enemyGridHead : this.gridHead;
    const next = teamFilter === -1 ? this.gridNext : this.teamGridNext;

    for (let cy = minY; cy <= maxY; cy++) {
      const row = cy * GRID_DIM;
      for (let cx = minX; cx <= maxX; cx++) {
        let j = head[row + cx];
        while (j !== -1) {
          if (this.shipAlive[j] === 1 && (teamFilter === -1 || this.shipTeam[j] === teamFilter)) {
            if (teamFilter !== 1 || this.shipCloaked[j] === 0) {
              const dx = wx - this.shipX[j];
              const dy = wy - this.shipY[j];
              const pickR = this.shipRadius[j] + 24;
              const dSq = dx * dx + dy * dy;
              if (dSq <= pickR * pickR && dSq < bestDistSq) {
                bestDistSq = dSq;
                best = j;
              }
            }
          }
          j = next[j];
        }
      }
    }
    return best;
  }

  selectShipAt(wx, wy) {
    const idx = this.pickShip(wx, wy, 0);
    if (idx >= 0) this.playerIdx = idx;
    return idx;
  }

  // Called by FleetAI during target acquisition — O(1) expanding ring + strided sample fallback.
  findNearestEnemy(selfIdx, sx, sy, oppTeam) {
    const head = oppTeam === 0 ? this.allyGridHead : this.enemyGridHead;
    const next = this.teamGridNext;
    const oppList = oppTeam === 0 ? this.allyList : this.enemyList;
    const oppCount = oppTeam === 0 ? this.allyAlive : this.enemyAlive;

    let best = -1;
    let bestDSq = Infinity;

    const gx = Math.floor((sx - GRID_ORIGIN) * INV_CELL_SIZE);
    const gy = Math.floor((sy - GRID_ORIGIN) * INV_CELL_SIZE);

    const pad = CELL_SIZE * 2.1;
    const nearOppBox = oppTeam === 0
      ? (sx >= this.allyMinX - pad && sx <= this.allyMaxX + pad && sy >= this.allyMinY - pad && sy <= this.allyMaxY + pad)
      : (sx >= this.enemyMinX - pad && sx <= this.enemyMaxX + pad && sy >= this.enemyMinY - pad && sy <= this.enemyMaxY + pad);

    if (nearOppBox && gx >= 0 && gx < GRID_DIM && gy >= 0 && gy < GRID_DIM) {
      // Search expanding square rings r=0..2 (~550px radius) for fast local brawl target!
      for (let ring = 0; ring <= 2; ring++) {
        const minX = Math.max(0, gx - ring);
        const maxX = Math.min(GRID_DIM - 1, gx + ring);
        const minY = Math.max(0, gy - ring);
        const maxY = Math.min(GRID_DIM - 1, gy + ring);
        for (let cy = minY; cy <= maxY; cy++) {
          const row = cy * GRID_DIM;
          const isEdgeY = cy === minY || cy === maxY;
          for (let cx = minX; cx <= maxX; cx++) {
            if (!isEdgeY && cx !== minX && cx !== maxX) continue;
            let j = head[row + cx];
            while (j !== -1) {
              if (this.shipAlive[j] === 1 && this.shipCloaked[j] === 0) {
                const dx = sx - this.shipX[j];
                const dy = sy - this.shipY[j];
                const dSq = dx * dx + dy * dy;
                if (dSq < bestDSq) { bestDSq = dSq; best = j; }
              }
              j = next[j];
            }
          }
        }
        if (best !== -1 && ring >= 1) break;
      }
    }

    // Long-range fallback: O(1) strided sample of opposing alive list (max 16 checks)
    if (best === -1 && oppCount > 0) {
      const samples = oppCount <= 16 ? oppCount : 16;
      const step = Math.max(1, Math.floor(oppCount / samples));
      const start = this._nextRand() % oppCount;
      for (let s = 0; s < samples; s++) {
        const j = oppList[(start + s * step) % oppCount];
        if (this.shipAlive[j] === 1 && this.shipCloaked[j] === 0) {
          const dx = sx - this.shipX[j];
          const dy = sy - this.shipY[j];
          const dSq = dx * dx + dy * dy;
          if (dSq < bestDSq) { bestDSq = dSq; best = j; }
        }
      }
    }

    // Consider boss target for allies
    if (oppTeam === 1 && this.boss && this.boss.hull > 0) {
      const dx = sx - this.boss.x;
      const dy = sy - this.boss.y;
      const bdSq = dx * dx + dy * dy;
      if (best === -1 || bdSq < bestDSq * 0.85) return -2;
    }

    return best;
  }

  hasNearbyThreatProj(sx, sy, team, range) {
    const gx = Math.floor((sx - GRID_ORIGIN) * INV_CELL_SIZE);
    const gy = Math.floor((sy - GRID_ORIGIN) * INV_CELL_SIZE);
    const rSq = range * range;
    const minX = Math.max(0, gx - 1);
    const maxX = Math.min(GRID_DIM - 1, gx + 1);
    const minY = Math.max(0, gy - 1);
    const maxY = Math.min(GRID_DIM - 1, gy + 1);
    for (let cy = minY; cy <= maxY; cy++) {
      const row = cy * GRID_DIM;
      for (let cx = minX; cx <= maxX; cx++) {
        let p = this.pdProjGridHead[row + cx];
        while (p !== -1) {
          if (this.projTeam[p] !== team) {
            const dx = sx - this.projX[p];
            const dy = sy - this.projY[p];
            if (dx * dx + dy * dy <= rSq) return true;
          }
          p = this.pdProjGridNext[p];
        }
      }
    }
    return false;
  }

  _recomputeMacroAndGrid() {
    this.gridHead.fill(-1);
    this.allyGridHead.fill(-1);
    this.enemyGridHead.fill(-1);

    let aCnt = 0;
    let eCnt = 0;
    let aX = 0;
    let aY = 0;
    let eX = 0;
    let eY = 0;
    let aMinX = Infinity; let aMaxX = -Infinity; let aMinY = Infinity; let aMaxY = -Infinity;
    let eMinX = Infinity; let eMaxX = -Infinity; let eMinY = Infinity; let eMaxY = -Infinity;

    const n = this.shipCount;
    for (let i = 0; i < n; i++) {
      if (this.shipAlive[i] !== 1) continue;
      const sx = this.shipX[i];
      const sy = this.shipY[i];
      const team = this.shipTeam[i];

      if (team === 0) {
        this.allyList[aCnt++] = i;
        aX += sx;
        aY += sy;
        if (sx < aMinX) aMinX = sx;
        if (sx > aMaxX) aMaxX = sx;
        if (sy < aMinY) aMinY = sy;
        if (sy > aMaxY) aMaxY = sy;
      } else {
        this.enemyList[eCnt++] = i;
        eX += sx;
        eY += sy;
        if (sx < eMinX) eMinX = sx;
        if (sx > eMaxX) eMaxX = sx;
        if (sy < eMinY) eMinY = sy;
        if (sy > eMaxY) eMaxY = sy;
      }

      let gx = Math.floor((sx - GRID_ORIGIN) * INV_CELL_SIZE);
      let gy = Math.floor((sy - GRID_ORIGIN) * INV_CELL_SIZE);
      if (gx < 0) gx = 0; else if (gx >= GRID_DIM) gx = GRID_DIM - 1;
      if (gy < 0) gy = 0; else if (gy >= GRID_DIM) gy = GRID_DIM - 1;
      const cell = gy * GRID_DIM + gx;

      this.gridNext[i] = this.gridHead[cell];
      this.gridHead[cell] = i;

      if (team === 0) {
        this.teamGridNext[i] = this.allyGridHead[cell];
        this.allyGridHead[cell] = i;
      } else {
        this.teamGridNext[i] = this.enemyGridHead[cell];
        this.enemyGridHead[cell] = i;
      }
    }

    this.allyAlive = aCnt;
    this.enemyAlive = eCnt;

    if (aCnt > 0) {
      this.allyCx = aX / aCnt; this.allyCy = aY / aCnt;
      this.allyMinX = aMinX; this.allyMaxX = aMaxX; this.allyMinY = aMinY; this.allyMaxY = aMaxY;
    }
    if (eCnt > 0) {
      this.enemyCx = eX / eCnt; this.enemyCy = eY / eCnt;
      this.enemyMinX = eMinX; this.enemyMaxX = eMaxX; this.enemyMinY = eMinY; this.enemyMaxY = eMaxY;
    } else if (this.boss && this.boss.hull > 0) {
      this.enemyCx = this.boss.x; this.enemyCy = this.boss.y;
      this.enemyMinX = this.boss.x - this.boss.radius; this.enemyMaxX = this.boss.x + this.boss.radius;
      this.enemyMinY = this.boss.y - this.boss.radius; this.enemyMaxY = this.boss.y + this.boss.radius;
    }

    const dx = this.enemyCx - this.allyCx;
    const dy = this.enemyCy - this.allyCy;
    if (dx * dx + dy * dy > 1) {
      this.allyForwardAngle = Math.atan2(dy, dx);
      this.enemyForwardAngle = this.allyForwardAngle + Math.PI;
    }
  }

  _rebuildPdProjGrid() {
    this.pdProjGridHead.fill(-1);
    const pc = this.projCount;
    for (let p = 0; p < pc; p++) {
      const k = this.projKind[p];
      if (k !== PROJ_MISSILE && k !== PROJ_MARINE && k !== PROJ_HELLBORE) continue;
      let gx = Math.floor((this.projX[p] - GRID_ORIGIN) * INV_CELL_SIZE);
      let gy = Math.floor((this.projY[p] - GRID_ORIGIN) * INV_CELL_SIZE);
      if (gx < 0) gx = 0; else if (gx >= GRID_DIM) gx = GRID_DIM - 1;
      if (gy < 0) gy = 0; else if (gy >= GRID_DIM) gy = GRID_DIM - 1;
      const cell = gy * GRID_DIM + gx;
      this.pdProjGridNext[p] = this.pdProjGridHead[cell];
      this.pdProjGridHead[cell] = p;
    }
  }

  update(rawDt, input = null, planetPositions = null) {
    if (!this.active) return;
    if (!Number.isFinite(rawDt) || rawDt <= 0) return;

    if (this.paused && !this.finished) {
      this._syncViews();
      return;
    }

    const clampedRaw = Math.min(rawDt, 0.05);
    const totalDt = clampedRaw * this.simSpeed;
    const steps = totalDt > 0.04 ? Math.min(3, Math.ceil(totalDt / 0.033)) : 1;
    const dt = totalDt / steps;

    // Normalize planet positions into reusable scratch array (zero GC)
    let pCount = 0;
    let planets = this._emptyPlanets;
    if (planetPositions && planetPositions.length > 0) {
      planets = this._planetScratch;
      for (let i = 0; i < planetPositions.length; i++) {
        const pp = planetPositions[i];
        const rx = pp.x;
        const ry = pp.y;
        const rad = Number.isFinite(pp.radius) ? pp.radius : (pp.planet?.size ? pp.planet.size * 1.25 : 28);
        if (!Number.isFinite(rx) || !Number.isFinite(ry)) continue;
        if (pCount < planets.length) {
          planets[pCount].x = rx;
          planets[pCount].y = ry;
          planets[pCount].radius = rad;
        } else {
          planets.push({ x: rx, y: ry, radius: rad });
        }
        pCount++;
      }
      this._lastPlanets = planets;
      this._lastPlanetCount = pCount;
    } else {
      planets = this._lastPlanets;
      pCount = this._lastPlanetCount;
    }

    for (let s = 0; s < steps; s++) {
      this._step(dt, clampedRaw / steps, input, planets, pCount);
      if (!this.active) break;
    }

    this._syncViews();
  }

  _step(dt, realDt, input, planets, planetCount) {
    this.time += dt;

    // Retreat hyperdrive spool
    if (this.retreatSpool > 0 && !this.finished) {
      this.retreatSpool -= realDt;
      if (this.retreatSpool <= 0) {
        this.retreatSpool = 0;
        this._endBattle('retreat');
      }
    }

    // 1) Rebuild spatial hash grid & macro team centroids
    this._recomputeMacroAndGrid();
    this._rebuildPdProjGrid();

    // Parse optional player control input
    let hasPlayerInput = false;
    let pUp = false;
    let pDown = false;
    let pLeft = false;
    let pRight = false;
    let pFire1 = false;
    let pFire2 = false;
    let pMouseAim = false;
    let pMouseWx = 0;
    let pMouseWy = 0;

    if (input && !this.finished && this.playerIdx >= 0 && this.shipAlive[this.playerIdx] === 1) {
      if (typeof input.isDown === 'function') {
        pUp = input.isDown('KeyW', 'ArrowUp');
        pDown = input.isDown('KeyS', 'ArrowDown');
        pLeft = input.isDown('KeyA', 'ArrowLeft');
        pRight = input.isDown('KeyD', 'ArrowRight');
        pFire1 = input.isDown('Space', 'KeyJ');
        pFire2 = input.isDown('ShiftLeft', 'ShiftRight', 'KeyK');
      } else {
        pUp = !!input.up;
        pDown = !!input.down;
        pLeft = !!input.left;
        pRight = !!input.right;
        pFire1 = !!input.fire1;
        pFire2 = !!input.fire2;
        if (input.mouseAim && Number.isFinite(input.mouseWorldX) && Number.isFinite(input.mouseWorldY)) {
          pMouseAim = true;
          pMouseWx = input.mouseWorldX;
          pMouseWy = input.mouseWorldY;
        }
      }
      hasPlayerInput = pUp || pDown || pLeft || pRight || pFire1 || pFire2 || pMouseAim;
      if (hasPlayerInput) this._manualOverrideTimer = 1.6;
    }
    if (this._manualOverrideTimer > 0) this._manualOverrideTimer -= realDt;
    const useManualPlayer = !this.finished && this.playerIdx >= 0 && this.shipAlive[this.playerIdx] === 1 && (hasPlayerInput || this._manualOverrideTimer > 0);

    // 2) Update all alive ships: timers, AI/player commands, weapons, integration
    const n = this.shipCount;
    const wr = this.worldRadius;
    const starR = this.starRadius;
    const dragPow = Math.pow(0.84, dt);
    const brakePow = Math.pow(0.18, dt);

    for (let i = 0; i < n; i++) {
      if (this.shipAlive[i] !== 1) continue;

      if (this.shipWarpAlpha[i] < 1) this.shipWarpAlpha[i] = Math.min(1, this.shipWarpAlpha[i] + dt * 2.4);
      if (this.shipFireCd[i] > 0) this.shipFireCd[i] = Math.max(0, this.shipFireCd[i] - dt);
      if (this.shipSpecCd[i] > 0) this.shipSpecCd[i] = Math.max(0, this.shipSpecCd[i] - dt);
      if (this.shipShieldActive[i] > 0) this.shipShieldActive[i] = Math.max(0, this.shipShieldActive[i] - dt);
      if (this.shipShieldPulse[i] > 0) this.shipShieldPulse[i] = Math.max(0, this.shipShieldPulse[i] - dt * 2.6);
      if (this.shipHitFlash[i] > 0) this.shipHitFlash[i] = Math.max(0, this.shipHitFlash[i] - dt * 4.5);
      if (this.shipConfused[i] > 0) this.shipConfused[i] = Math.max(0, this.shipConfused[i] - dt);

      const maxE = this.shipMaxEnergy[i];
      if (this.shipEnergy[i] < maxE) {
        this.shipEnergy[i] = Math.min(maxE, this.shipEnergy[i] + this.shipEnergyRegen[i] * dt);
      }
      if (this.shipMaxShield[i] > 0 && this.shipShield[i] < this.shipMaxShield[i]) {
        this.shipShield[i] = Math.min(this.shipMaxShield[i], this.shipShield[i] + this.shipMaxShield[i] * 0.05 * dt);
      }

      if (this.shipCloaked[i] === 1) {
        this.shipEnergy[i] -= dt * 4.5;
        if (this.shipEnergy[i] <= 2) this.shipCloaked[i] = 0;
      }

      // Chmmr permanent orbiting ZapSat defense satellite
      const classId = CLASS_IDS[this.shipClassIdx[i]];
      if (classId === 'chmmr') {
        this.shipZapsatAngle[i] += dt * 1.9;
        this.shipZapsatCd[i] -= dt;
        if (this.shipZapsatCd[i] <= 0) {
          const zt = this.shipTargetIdx[i];
          if (zt >= 0 && zt < n && this.shipAlive[zt] === 1 && this.shipTeam[zt] !== this.shipTeam[i] && this.shipCloaked[zt] === 0) {
            const zdx = this.shipX[zt] - this.shipX[i];
            const zdy = this.shipY[zt] - this.shipY[i];
            if (zdx * zdx + zdy * zdy < 235 * 235) {
              this.shipZapsatCd[i] = 0.72;
              const sx = this.shipX[i] + Math.cos(this.shipZapsatAngle[i]) * 50;
              const sy = this.shipY[i] + Math.sin(this.shipZapsatAngle[i]) * 50;
              this._spawnBeam(sx, sy, this.shipX[zt], this.shipY[zt], 0.12, 3.0, 158, 232, 255);
              this._damageShip(zt, 6 * this.shipDmgMult[i], this.shipX[zt], this.shipY[zt], i);
            }
          }
        }
      }

      if (useManualPlayer && i === this.playerIdx) {
        this.shipThrustCmd[i] = pUp ? 1 : 0;
        this.shipBrakeCmd[i] = pDown ? 1 : 0;
        let turn = (pRight ? 1 : 0) - (pLeft ? 1 : 0);
        if (pMouseAim && turn === 0) {
          const diff = wrapAngle(Math.atan2(pMouseWy - this.shipY[i], pMouseWx - this.shipX[i]) - this.shipHeading[i]);
          if (Math.abs(diff) > 0.06) turn = clamp(diff * 3.2, -1, 1);
        }
        this.shipTurnCmd[i] = turn;
        this.shipFire1Cmd[i] = pFire1 ? 1 : 0;
        this.shipFire2Cmd[i] = pFire2 ? 1 : 0;
      } else {
        evaluateFleetAI(this, i, dt, planets, planetCount, starR);
      }

      // Weapons firing
      if (this.shipFire1Cmd[i] === 1) {
        this._tryFirePrimary(i);
      } else if (this.shipActiveShard[i] >= 0) {
        const sh = this.shipActiveShard[i];
        this.shipActiveShard[i] = -1;
        if (sh < this.projCount && this.projKind[sh] === PROJ_SHARD && this.projOwnerIdx[sh] === i) {
          this._detonateShard(sh);
        }
      }
      if (this.shipFire2Cmd[i] === 1) {
        this._tryFireSpecial(i);
      }

      // Physics integration
      let heading = wrapAngle(this.shipHeading[i] + this.shipTurnCmd[i] * this.shipTurnRate[i] * dt);
      this.shipHeading[i] = heading;
      const fx = Math.cos(heading);
      const fy = Math.sin(heading);

      let vx = this.shipVx[i];
      let vy = this.shipVy[i];
      const thr = this.shipThrustCmd[i];
      if (thr > 0) {
        const accel = this.shipThrust[i] * thr * dt;
        vx += fx * accel;
        vy += fy * accel;
        this.shipThrustOn[i] = 1;
      } else {
        this.shipThrustOn[i] = 0;
      }

      const damp = this.shipBrakeCmd[i] > 0.2 ? brakePow : dragPow;
      vx *= damp;
      vy *= damp;

      const maxSpd = this.shipMaxSpeed[i];
      const spdSq = vx * vx + vy * vy;
      if (spdSq > maxSpd * maxSpd) {
        const sInv = maxSpd / Math.sqrt(spdSq);
        vx *= sInv;
        vy *= sInv;
      }

      let x = this.shipX[i] + vx * dt;
      let y = this.shipY[i] + vy * dt;

      // Soft circular world boundary bounce
      const rSq = x * x + y * y;
      if (rSq > wr * wr) {
        const r = Math.sqrt(rSq);
        const nx = x / r;
        const ny = y / r;
        x = nx * wr;
        y = ny * wr;
        const vn = vx * nx + vy * ny;
        if (vn > 0) {
          vx -= 1.45 * vn * nx;
          vy -= 1.45 * vn * ny;
        }
      }

      // Star exclusion bounce
      const shipRad = this.shipRadius[i];
      const minStar = starR + shipRad + 16;
      const stSq = x * x + y * y;
      if (stSq < minStar * minStar) {
        const d = Math.sqrt(stSq) || 0.1;
        const nx = stSq > 0.01 ? x / d : 1;
        const ny = stSq > 0.01 ? y / d : 0;
        x = nx * minStar;
        y = ny * minStar;
        const vn = vx * nx + vy * ny;
        if (vn < 0) { vx -= 1.6 * vn * nx; vy -= 1.6 * vn * ny; }
      }

      // Planet exclusion bounce
      for (let p = 0; p < planetCount; p++) {
        const pl = planets[p];
        const dx = x - pl.x;
        const dy = y - pl.y;
        const minP = pl.radius + shipRad + 4;
        const pdSq = dx * dx + dy * dy;
        if (pdSq < minP * minP) {
          const d = Math.sqrt(pdSq) || 0.1;
          const nx = pdSq > 0.01 ? dx / d : 1;
          const ny = pdSq > 0.01 ? dy / d : 0;
          x = pl.x + nx * minP;
          y = pl.y + ny * minP;
          const vn = vx * nx + vy * ny;
          if (vn < 0) { vx -= 1.5 * vn * nx; vy -= 1.5 * vn * ny; }
        }
      }

      // Boss body collision bounce
      if (this.boss && this.boss.hull > 0) {
        const dx = x - this.boss.x;
        const dy = y - this.boss.y;
        const minB = this.boss.radius + shipRad;
        const bdSq = dx * dx + dy * dy;
        if (bdSq < minB * minB) {
          const d = Math.sqrt(bdSq) || 0.1;
          const nx = bdSq > 0.01 ? dx / d : 1;
          const ny = bdSq > 0.01 ? dy / d : 0;
          x = this.boss.x + nx * minB;
          y = this.boss.y + ny * minB;
          const vn = vx * nx + vy * ny;
          if (vn < 0) { vx -= 1.6 * vn * nx; vy -= 1.6 * vn * ny; }
          this._damageShip(i, 14 * dt + 1.5, x, y, -1);
        }
      }

      this.shipX[i] = x;
      this.shipY[i] = y;
      this.shipVx[i] = vx;
      this.shipVy[i] = vy;

      // Smoke particle only for damaged ships when particle budget is relaxed
      if (this.partCount < MAX_PARTICLES - 128 && this.shipHull[i] < this.shipMaxHull[i] * 0.35 && (this._nextRand() & 63) === 0) {
        this._spawnParticle(x, y, (this._rand01() - 0.5) * 32, (this._rand01() - 0.5) * 32, 0.42, 6.5, 240, 125, 52, 0);
      }
    }

    // 3) O(N) Spatial Hash ship-to-ship impulse collision + asteroid collision
    this._resolveShipCollisions();
    this._updateAsteroids(dt);

    // 4) Boss update
    this._updateBoss(dt);

    // 5) Projectiles, fighters, rings, beams, particles
    this._updateProjectiles(dt, planets, planetCount);
    this._updateFighters(dt);
    this._updateRings(dt);
    this._updateBeams(dt);
    this._updateParticles(dt);

    // 6) Coalition reinforcement arrival in Rigel boss battle
    if (this.isFinalBoss && !this.coalitionSpawned && this.boss && this.boss.hull < this.boss.maxHull * 0.72 && this.coalitionAllies.length > 0) {
      this.coalitionSpawned = true;
      const cap = Math.min(2, this.coalitionAllies.length);
      for (let k = 0; k < cap; k++) {
        const cid = this.coalitionAllies[k];
        if (SHIP_CLASSES[cid]) {
          this._spawnShip({ uid: `coalition_${k}`, classId: cid, name: `ALLY ${SHIP_CLASSES[cid].name.split(' ')[0]}`, spec: SHIP_CLASSES[cid] }, 0, k, cap, -460, (k === 0 ? -120 : 120), 0, 120, planets);
          this.allyTotal++;
          this.allyAlive++;
        }
      }
    }

    // 7) Ensure playerIdx points at an alive ally ship
    if (this.allyAlive > 0 && (this.playerIdx < 0 || this.shipAlive[this.playerIdx] !== 1)) {
      this.playerIdx = this.allyList[0];
    }

    // 8) Check victory/defeat conditions
    if (!this.finished) {
      const bossAlive = this.boss !== null && this.boss.hull > 0;
      if (this.allyAlive === 0) {
        this._endBattle('defeat');
      } else if (this.boss && !bossAlive && this.enemyAlive === 0) {
        this._endBattle('victory');
      } else if (!this.boss && this.enemyAlive === 0) {
        this._endBattle('victory');
      }
    } else if (this.finishTimer > 0) {
      this.finishTimer -= realDt;
      if (this.finishTimer <= 0 && this.onComplete) {
        const cb = this.onComplete;
        this.onComplete = null;
        this.active = false;
        cb(this.getResult());
      }
    }
  }

  _resolveShipCollisions() {
    const n = this.shipCount;
    const head = this.gridHead;
    const next = this.gridNext;
    const asts = this.asteroids;
    const astLen = asts.length;

    for (let i = 0; i < n; i++) {
      if (this.shipAlive[i] !== 1) continue;
      let ax = this.shipX[i];
      let ay = this.shipY[i];
      let avx = this.shipVx[i];
      let avy = this.shipVy[i];
      const ar = this.shipRadius[i];
      const aInvM = this.shipInvMass[i];
      const aTeam = this.shipTeam[i];

      const check = ar + 42;
      let x0 = Math.floor((ax - check - GRID_ORIGIN) * INV_CELL_SIZE);
      let x1 = Math.floor((ax + check - GRID_ORIGIN) * INV_CELL_SIZE);
      let y0 = Math.floor((ay - check - GRID_ORIGIN) * INV_CELL_SIZE);
      let y1 = Math.floor((ay + check - GRID_ORIGIN) * INV_CELL_SIZE);
      if (x0 < 0) x0 = 0; if (x1 >= GRID_DIM) x1 = GRID_DIM - 1;
      if (y0 < 0) y0 = 0; if (y1 >= GRID_DIM) y1 = GRID_DIM - 1;

      for (let cy = y0; cy <= y1; cy++) {
        const row = cy * GRID_DIM;
        for (let cx = x0; cx <= x1; cx++) {
          let j = head[row + cx];
          while (j !== -1) {
            if (j > i && this.shipAlive[j] === 1) {
              const bx = this.shipX[j];
              const by = this.shipY[j];
              const dx = bx - ax;
              const dy = by - ay;
              const minD = ar + this.shipRadius[j];
              const dSq = dx * dx + dy * dy;
              if (dSq > 0.0001 && dSq < minD * minD) {
                const d = Math.sqrt(dSq);
                const nx = dx / d;
                const ny = dy / d;
                const overlap = minD - d;
                const bInvM = this.shipInvMass[j];
                const invSum = aInvM + bInvM;
                const aShare = aInvM / invSum;
                const bShare = bInvM / invSum;

                ax -= nx * overlap * aShare;
                ay -= ny * overlap * aShare;
                this.shipX[j] = bx + nx * overlap * bShare;
                this.shipY[j] = by + ny * overlap * bShare;

                const rvx = this.shipVx[j] - avx;
                const rvy = this.shipVy[j] - avy;
                const velAlongN = rvx * nx + rvy * ny;
                if (velAlongN < 0) {
                  const jImp = (-1.52 * velAlongN) / invSum;
                  avx -= jImp * aInvM * nx;
                  avy -= jImp * aInvM * ny;
                  this.shipVx[j] += jImp * bInvM * nx;
                  this.shipVy[j] += jImp * bInvM * ny;

                  const ramSpd = -velAlongN;
                  if (ramSpd > 85 && aTeam !== this.shipTeam[j]) {
                    const cxHit = (ax + this.shipX[j]) * 0.5;
                    const cyHit = (ay + this.shipY[j]) * 0.5;
                    this._spawnSparks(cxHit, cyHit, 4, 255, 195, 110);
                    this._damageShip(i, Math.min(18, ramSpd * 0.05 * (this.shipMass[j] * aInvM)), cxHit, cyHit, j);
                    this._damageShip(j, Math.min(18, ramSpd * 0.05 * (this.shipMass[i] * bInvM)), cxHit, cyHit, i);
                  }
                }
              }
            }
            j = next[j];
          }
        }
      }

      // Ship-to-asteroid bounce
      for (let a = 0; a < astLen; a++) {
        const ast = asts[a];
        const dx = ax - ast.x;
        const dy = ay - ast.y;
        const minD = ar + ast.r;
        const dSq = dx * dx + dy * dy;
        if (dSq > 0.0001 && dSq < minD * minD) {
          const d = Math.sqrt(dSq);
          const nx = dx / d;
          const ny = dy / d;
          const overlap = minD - d;
          ax += nx * overlap * 0.72;
          ay += ny * overlap * 0.72;
          ast.x -= nx * overlap * 0.28;
          ast.y -= ny * overlap * 0.28;
          const relV = (avx - ast.vx) * nx + (avy - ast.vy) * ny;
          if (relV < 0) {
            avx -= 1.45 * relV * nx;
            avy -= 1.45 * relV * ny;
            ast.vx += 0.55 * relV * nx;
            ast.vy += 0.55 * relV * ny;
            if (relV < -110) this._damageShip(i, 5, ast.x + nx * ast.r, ast.y + ny * ast.r, -1);
          }
        }
      }

      this.shipX[i] = ax;
      this.shipY[i] = ay;
      this.shipVx[i] = avx;
      this.shipVy[i] = avy;
    }
  }

  _tryFirePrimary(i) {
    if (this.shipFireCd[i] > 0 || this.shipEnergy[i] < this.shipPrimaryCost[i]) return;
    const dmgScale = this.shipDmgMult[i];
    this.shipFireCd[i] = this.shipPrimaryCooldown[i] / Math.sqrt(dmgScale);
    this.shipEnergy[i] -= this.shipPrimaryCost[i];
    this.shipCloaked[i] = 0;

    const sx = this.shipX[i];
    const sy = this.shipY[i];
    const svx = this.shipVx[i];
    const svy = this.shipVy[i];
    const heading = this.shipHeading[i];
    const fx = Math.cos(heading);
    const fy = Math.sin(heading);
    const team = this.shipTeam[i];
    const sr = this.shipRadius[i];
    const mx = sx + fx * (sr + 6);
    const my = sy + fy * (sr + 6);

    if (this.shipIsFlagship[i] === 1) {
      const k = this.shipPrimaryKind[i];
      const dmg = Math.round((this.shipPrimaryDamage[i] || 14) * dmgScale);
      if (k === PRIM_MISSILES) {
        this._spawnProj(PROJ_MISSILE, mx, my, svx * 0.25 + fx * 300, svy * 0.25 + fy * 300, 460, dmg, 3.1, 6, 3.4, team, i, 255, 184, 102);
      } else if (k === PRIM_FUSION) {
        this._spawnProj(PROJ_FUSION, mx, my, svx * 0.2 + fx * 660, svy * 0.2 + fy * 660, 660, dmg, 1.45, 9, 0, team, i, 88, 255, 200);
      } else if (k === PRIM_HELLBORE) {
        this._spawnProj(PROJ_HELLBORE, mx, my, fx * 560, fy * 560, 580, dmg, 1.9, 10, 2.3, team, i, 255, 207, 110);
      } else {
        this._spawnProj(PROJ_RAILGUN, mx, my, svx * 0.2 + fx * 820, svy * 0.2 + fy * 820, 820, dmg, 1.05, 4, 0, team, i, 180, 236, 255);
      }
      this.shipVx[i] -= fx * 10;
      this.shipVy[i] -= fy * 10;
      return;
    }

    const cid = CLASS_IDS[this.shipClassIdx[i]];
    const wRgb = CLASS_WEAPON_RGB[cid] || [200, 225, 255];

    switch (cid) {
      case 'earthling':
        this._spawnProj(PROJ_MISSILE, mx, my, svx * 0.25 + fx * 265, svy * 0.25 + fy * 265, 440, 22 * dmgScale, 3.1, 6, 3.2, team, i, wRgb[0], wRgb[1], wRgb[2]);
        break;
      case 'urquan':
        this._spawnProj(PROJ_FUSION, mx, my, svx * 0.2 + fx * 620, svy * 0.2 + fy * 620, 620, 34 * dmgScale, 1.4, 9.5, 0, team, i, wRgb[0], wRgb[1], wRgb[2]);
        this.shipVx[i] -= fx * 22;
        this.shipVy[i] -= fy * 22;
        break;
      case 'kohrah':
        this._spawnProj(PROJ_CHAKRAM, mx, my, svx * 0.2 + fx * 425, svy * 0.2 + fy * 425, 425, 22 * dmgScale, 2.6, 10.5, 1.8, team, i, wRgb[0], wRgb[1], wRgb[2]);
        break;
      case 'chenjesu': {
        const pIdx = this._spawnProj(PROJ_SHARD, mx, my, svx * 0.2 + fx * 465, svy * 0.2 + fy * 465, 465, 20 * dmgScale, 2.3, 8, 1.6, team, i, wRgb[0], wRgb[1], wRgb[2]);
        if (pIdx >= 0) this.shipActiveShard[i] = pIdx;
        break;
      }
      case 'chmmr': {
        // High-energy focus laser beam hitting nearest target along forward arc
        const range = 385;
        let hitIdx = -1;
        let bestProj = range;
        const zt = this.shipTargetIdx[i];
        if (zt >= 0 && zt < this.shipCount && this.shipAlive[zt] === 1 && this.shipTeam[zt] !== team && this.shipCloaked[zt] === 0) {
          const dx = this.shipX[zt] - sx;
          const dy = this.shipY[zt] - sy;
          const proj = dx * fx + dy * fy;
          const perp = Math.abs(dx * fy - dy * fx);
          if (proj > 0 && proj < bestProj && perp < this.shipRadius[zt] + 18) {
            bestProj = proj;
            hitIdx = zt;
          }
        }
        const ex = sx + fx * bestProj;
        const ey = sy + fy * bestProj;
        this._spawnBeam(mx, my, ex, ey, 0.14, 4.8, 184, 242, 255);
        if (hitIdx >= 0) {
          this._damageShip(hitIdx, 11 * dmgScale, ex, ey, i);
        } else if (team === 0 && this.boss && this.boss.hull > 0) {
          const bx = this.boss.x - sx;
          const by = this.boss.y - sy;
          const proj = bx * fx + by * fy;
          const perp = Math.abs(bx * fy - by * fx);
          if (proj > 0 && proj < range && perp < this.boss.radius + 8) {
            this._damageBoss(11 * dmgScale, sx + fx * (proj - this.boss.radius * 0.5), sy + fy * (proj - this.boss.radius * 0.5));
          }
        }
        break;
      }
      case 'spathi':
        this._spawnProj(PROJ_PULSE, mx, my, svx * 0.25 + fx * 680, svy * 0.25 + fy * 680, 680, 7 * dmgScale, 0.78, 3.5, 0, team, i, wRgb[0], wRgb[1], wRgb[2]);
        break;
      case 'yehat':
        this._spawnProj(PROJ_PULSE, mx, my, svx * 0.25 + fx * 720, svy * 0.25 + fy * 720, 720, 10 * dmgScale, 0.88, 4, 0, team, i, wRgb[0], wRgb[1], wRgb[2]);
        break;
      case 'pkunk':
        // Tri-way emerald kinetic needle spread
        for (let o = 0; o < 3; o++) {
          const a = heading + (o === 0 ? 0 : o === 1 ? -1.25 : 1.25);
          this._spawnProj(PROJ_PULSE, sx + Math.cos(a) * 18, sy + Math.sin(a) * 18, Math.cos(a) * 680, Math.sin(a) * 680, 680, 8 * dmgScale, 0.65, 3.5, 0, team, i, wRgb[0], wRgb[1], wRgb[2]);
        }
        break;
      case 'orz': {
        const t = this.shipTargetIdx[i];
        let a = heading;
        if (t === -2 && this.boss) a = Math.atan2(this.boss.y - sy, this.boss.x - sx);
        else if (t >= 0 && t < this.shipCount && this.shipAlive[t] === 1) a = Math.atan2(this.shipY[t] - sy, this.shipX[t] - sx);
        this.shipTurretAngle[i] = a;
        this._spawnProj(PROJ_RAILGUN, sx + Math.cos(a) * 20, sy + Math.sin(a) * 20, Math.cos(a) * 640, Math.sin(a) * 640, 640, 14 * dmgScale, 0.95, 5, 0, team, i, wRgb[0], wRgb[1], wRgb[2]);
        break;
      }
      case 'mycon':
        this._spawnProj(PROJ_HELLBORE, mx, my, fx * 285, fy * 285, 305, 42 * dmgScale, 3.0, 12, 2.2, team, i, wRgb[0], wRgb[1], wRgb[2]);
        break;
      case 'ilwrath':
        for (let f = 0; f < 3; f++) {
          const a = heading + (this._rand01() - 0.5) * 0.4;
          const spd = 360 + this._rand01() * 140;
          this._spawnProj(PROJ_PULSE, mx, my, Math.cos(a) * spd, Math.sin(a) * spd, spd, 6 * dmgScale, 0.38, 7.2, 0, team, i, 255, f === 0 ? 208 : 88, f === 0 ? 104 : 48);
        }
        break;
      case 'melnorme':
        this._spawnProj(PROJ_FUSION, mx, my, fx * 540, fy * 540, 540, 24 * dmgScale, 1.5, 9, 0, team, i, wRgb[0], wRgb[1], wRgb[2]);
        break;
      default:
        this._spawnProj(PROJ_RAILGUN, mx, my, fx * 720, fy * 720, 720, 12 * dmgScale, 1.0, 4, 0, team, i, wRgb[0], wRgb[1], wRgb[2]);
        break;
    }
  }

  _tryFireSpecial(i) {
    if (this.shipSpecCd[i] > 0 || this.shipEnergy[i] < this.shipSpecialCost[i]) return;
    const team = this.shipTeam[i];
    const sx = this.shipX[i];
    const sy = this.shipY[i];
    const heading = this.shipHeading[i];
    const cid = CLASS_IDS[this.shipClassIdx[i]];
    const dmgScale = this.shipDmgMult[i];

    // Map special kind
    let specType = 'none';
    if (this.shipIsFlagship[i] === 1) {
      const k = this.shipSpecialKind[i];
      specType = k === SPEC_SHIELD ? 'shield' : k === SPEC_FIGHTERS ? 'fighters' : k === SPEC_RING ? 'ring' : 'pd';
    } else {
      specType =
        cid === 'earthling' ? 'pd' :
          cid === 'urquan' ? 'fighters' :
            cid === 'kohrah' ? 'ring' :
              cid === 'chenjesu' ? 'dogi' :
                cid === 'chmmr' ? 'tractor' :
                  cid === 'spathi' ? 'butt' :
                    cid === 'yehat' ? 'shield' :
                      cid === 'pkunk' ? 'chant' :
                        cid === 'orz' ? 'marines' :
                          cid === 'mycon' ? 'regen' :
                            cid === 'ilwrath' ? 'cloak' :
                              cid === 'melnorme' ? 'emp' : 'none';
    }

    if (specType === 'pd') {
      // Point-defense intercepts nearby missiles/marines via spatial hash grid!
      const gx = Math.floor((sx - GRID_ORIGIN) * INV_CELL_SIZE);
      const gy = Math.floor((sy - GRID_ORIGIN) * INV_CELL_SIZE);
      let bestP = -1;
      let bestDSq = 285 * 285;
      const minX = Math.max(0, gx - 1);
      const maxX = Math.min(GRID_DIM - 1, gx + 1);
      const minY = Math.max(0, gy - 1);
      const maxY = Math.min(GRID_DIM - 1, gy + 1);
      for (let cy = minY; cy <= maxY; cy++) {
        const row = cy * GRID_DIM;
        for (let cx = minX; cx <= maxX; cx++) {
          let p = this.pdProjGridHead[row + cx];
          while (p !== -1) {
            if (this.projTeam[p] !== team) {
              const dx = this.projX[p] - sx;
              const dy = this.projY[p] - sy;
              const dSq = dx * dx + dy * dy;
              if (dSq < bestDSq) { bestDSq = dSq; bestP = p; }
            }
            p = this.pdProjGridNext[p];
          }
        }
      }
      if (bestP >= 0) {
        this.shipSpecCd[i] = this.shipSpecialCooldown[i];
        this.shipEnergy[i] -= this.shipSpecialCost[i];
        this._spawnBeam(sx, sy, this.projX[bestP], this.projY[bestP], 0.1, 2.2, 134, 226, 255);
        this._spawnSparks(this.projX[bestP], this.projY[bestP], 3, 255, 210, 120);
        this.projLife[bestP] = 0;
        return;
      }
      // Fallback: zap nearby enemy ship
      const t = this.shipTargetIdx[i];
      if (t >= 0 && t < this.shipCount && this.shipAlive[t] === 1 && this.shipTeam[t] !== team && this.shipCloaked[t] === 0) {
        const dx = this.shipX[t] - sx;
        const dy = this.shipY[t] - sy;
        if (dx * dx + dy * dy < 280 * 280) {
          this.shipSpecCd[i] = this.shipSpecialCooldown[i];
          this.shipEnergy[i] -= this.shipSpecialCost[i];
          this._spawnBeam(sx, sy, this.shipX[t], this.shipY[t], 0.1, 2.0, 134, 226, 255);
          this._damageShip(t, 8 * dmgScale, this.shipX[t], this.shipY[t], i);
        }
      }
      return;
    }

    this.shipSpecCd[i] = this.shipSpecialCooldown[i];
    this.shipEnergy[i] -= this.shipSpecialCost[i];

    switch (specType) {
      case 'shield':
        this.shipShieldActive[i] = 0.58;
        this.shipShieldPulse[i] = 1.0;
        break;
      case 'fighters':
        if (this.shipFighterCount[i] >= 6 || this.fighterCount >= MAX_FIGHTERS - 1) return;
        for (let side = -1; side <= 1; side += 2) {
          if (this.fighterCount >= MAX_FIGHTERS) break;
          const fa = heading + side * 1.4;
          const fx = sx + Math.cos(fa) * 24;
          const fy = sy + Math.sin(fa) * 24;
          const fIdx = this.fighterCount++;
          this.fighterX[fIdx] = fx;
          this.fighterY[fIdx] = fy;
          this.fighterVx[fIdx] = this.shipVx[i] * 0.5 + Math.cos(fa) * 145;
          this.fighterVy[fIdx] = this.shipVy[i] * 0.5 + Math.sin(fa) * 145;
          this.fighterHeading[fIdx] = heading;
          this.fighterHp[fIdx] = 16;
          this.fighterFireCd[fIdx] = 0.35;
          this.fighterTeam[fIdx] = team;
          this.fighterAmmo[fIdx] = 5;
          this.fighterReturning[fIdx] = 0;
          this.fighterR[fIdx] = team === 0 ? 104 : 101;
          this.fighterG[fIdx] = team === 0 ? 210 : 242;
          this.fighterB[fIdx] = team === 0 ? 255 : 182;
          this.fighterOwnerIdx[fIdx] = i;
          this.fighterTargetIdx[fIdx] = this.shipTargetIdx[i];
          this.shipFighterCount[i]++;
        }
        break;
      case 'ring':
        this._spawnRing(sx, sy, 28, 290, 440, 1, 255, 112, 38, 0.95, 34 * dmgScale, team, i);
        break;
      case 'dogi':
        this._spawnProj(PROJ_DOGI, sx, sy, Math.cos(heading) * 320, Math.sin(heading) * 320, 420, 0, 4.2, 9, 4.6, team, i, 156, 240, 255);
        break;
      case 'butt': {
        const bx = -Math.cos(heading);
        const by = -Math.sin(heading);
        this._spawnProj(PROJ_MISSILE, sx + bx * 24, sy + by * 24, bx * 340, by * 340, 460, 17 * dmgScale, 3.0, 5.5, 4.2, team, i, 230, 184, 88);
        break;
      }
      case 'tractor': {
        const t = this.shipTargetIdx[i];
        if (t >= 0 && t < this.shipCount && this.shipAlive[t] === 1 && this.shipTeam[t] !== team) {
          const dx = sx - this.shipX[t];
          const dy = sy - this.shipY[t];
          const d = Math.hypot(dx, dy);
          if (d > 1 && d < 460) {
            this.shipVx[t] += (dx / d) * 185;
            this.shipVy[t] += (dy / d) * 185;
            this._spawnBeam(sx, sy, this.shipX[t], this.shipY[t], 0.22, 3.4, 207, 168, 255);
          }
        }
        break;
      }
      case 'chant':
        this.shipEnergy[i] = Math.min(this.shipMaxEnergy[i], this.shipEnergy[i] + 34);
        this._spawnRing(sx, sy, 10, 72, 190, 0, 130, 242, 165, 0.8, 0, team, i);
        break;
      case 'marines':
        this._spawnProj(PROJ_MARINE, sx + Math.cos(heading) * 24, sy + Math.sin(heading) * 24, Math.cos(heading) * 235, Math.sin(heading) * 235, 245, 24 * dmgScale, 4.8, 5.5, 5.4, team, i, 255, 173, 94);
        break;
      case 'regen':
        this.shipHull[i] = Math.min(this.shipMaxHull[i], this.shipHull[i] + 32);
        this.shipCrew[i] = Math.min(this.shipMaxCrew[i], Math.round(this.shipMaxCrew[i] * (this.shipHull[i] / this.shipMaxHull[i])));
        this._spawnSparks(sx, sy, 4, 255, 118, 66);
        break;
      case 'cloak':
        this.shipCloaked[i] = this.shipCloaked[i] === 1 ? 0 : 1;
        break;
      case 'emp':
        this._spawnRing(sx, sy, 18, 280, 410, 2, 255, 214, 96, 0.9, 28, team, i);
        break;
      default:
        break;
    }
  }

  _spawnProj(kind, x, y, vx, vy, speed, damage, life, radius, turnRate, team, ownerIdx, r, g, b) {
    if (this.projCount >= MAX_PROJECTILES) return -1;
    const p = this.projCount++;
    this.projX[p] = x;
    this.projY[p] = y;
    this.projVx[p] = vx;
    this.projVy[p] = vy;
    this.projSpeed[p] = speed;
    this.projDamage[p] = damage;
    this.projLife[p] = life;
    this.projMaxLife[p] = life;
    this.projRadius[p] = radius;
    this.projTurnRate[p] = turnRate;
    this.projAngle[p] = 0;
    this.projTeam[p] = team;
    this.projKind[p] = kind;
    this.projR[p] = r;
    this.projG[p] = g;
    this.projB[p] = b;
    this.projOwnerIdx[p] = ownerIdx;
    this.projTargetIdx[p] = (ownerIdx >= 0 && ownerIdx < this.shipCount) ? this.shipTargetIdx[ownerIdx] : -1;
    return p;
  }

  _removeProj(p) {
    const owner = this.projOwnerIdx[p];
    if (owner >= 0 && this.shipActiveShard[owner] === p) this.shipActiveShard[owner] = -1;
    const last = --this.projCount;
    if (p < last) {
      this.projX[p] = this.projX[last];
      this.projY[p] = this.projY[last];
      this.projVx[p] = this.projVx[last];
      this.projVy[p] = this.projVy[last];
      this.projSpeed[p] = this.projSpeed[last];
      this.projDamage[p] = this.projDamage[last];
      this.projLife[p] = this.projLife[last];
      this.projMaxLife[p] = this.projMaxLife[last];
      this.projRadius[p] = this.projRadius[last];
      this.projTurnRate[p] = this.projTurnRate[last];
      this.projAngle[p] = this.projAngle[last];
      this.projTeam[p] = this.projTeam[last];
      this.projKind[p] = this.projKind[last];
      this.projR[p] = this.projR[last];
      this.projG[p] = this.projG[last];
      this.projB[p] = this.projB[last];
      this.projOwnerIdx[p] = this.projOwnerIdx[last];
      this.projTargetIdx[p] = this.projTargetIdx[last];
      const movedOwner = this.projOwnerIdx[p];
      if (movedOwner >= 0 && this.shipActiveShard[movedOwner] === last) {
        this.shipActiveShard[movedOwner] = p;
      }
    }
  }

  _detonateShard(p) {
    const px = this.projX[p];
    const py = this.projY[p];
    const team = this.projTeam[p];
    const owner = this.projOwnerIdx[p];
    this._removeProj(p);
    this._spawnSparks(px, py, 6, 130, 228, 255);
    this._spawnRing(px, py, 6, 62, 240, 0, 130, 228, 255, 0.8, 0, team, owner);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      this._spawnProj(PROJ_PULSE, px, py, Math.cos(a) * 520, Math.sin(a) * 520, 520, 9, 0.42, 3.5, 0, team, owner, 168, 240, 255);
    }
  }

  _spawnBeam(x1, y1, x2, y2, life, width, r, g, b) {
    if (this.beamCount >= MAX_BEAMS) return;
    const i = this.beamCount++;
    this.beamX1[i] = x1;
    this.beamY1[i] = y1;
    this.beamX2[i] = x2;
    this.beamY2[i] = y2;
    this.beamLife[i] = life;
    this.beamMaxLife[i] = life;
    this.beamWidth[i] = width;
    this.beamR[i] = r;
    this.beamG[i] = g;
    this.beamB[i] = b;
  }

  _spawnRing(x, y, radius, maxRadius, speed, kind, r, g, b, alpha, damage, team, ownerIdx) {
    if (this.ringCount >= MAX_RINGS) return;
    const i = this.ringCount++;
    this.ringX[i] = x;
    this.ringY[i] = y;
    this.ringRadius[i] = radius;
    this.ringMaxRadius[i] = maxRadius;
    this.ringSpeed[i] = speed;
    this.ringKind[i] = kind;
    this.ringLethal[i] = kind > 0 ? 1 : 0;
    this.ringR[i] = r;
    this.ringG[i] = g;
    this.ringB[i] = b;
    this.ringAlpha[i] = alpha;
    this.ringDamage[i] = damage;
    this.ringTeam[i] = team;
    this.ringOwnerIdx[i] = ownerIdx;
  }

  _spawnParticle(x, y, vx, vy, life, size, r, g, b, additive) {
    let i;
    if (this.partCount < MAX_PARTICLES) {
      i = this.partCount++;
    } else {
      i = this._partCursor;
      this._partCursor = (this._partCursor + 1) & (MAX_PARTICLES - 1);
    }
    this.partX[i] = x;
    this.partY[i] = y;
    this.partVx[i] = vx;
    this.partVy[i] = vy;
    this.partLife[i] = life;
    this.partMaxLife[i] = life;
    this.partSize[i] = size;
    this.partR[i] = r;
    this.partG[i] = g;
    this.partB[i] = b;
    this.partAdditive[i] = additive;
  }

  _spawnSparks(x, y, count, r, g, b) {
    const budget = this.partCount > MAX_PARTICLES - 256 ? Math.min(count, 2) : count;
    for (let k = 0; k < budget; k++) {
      const a = this._rand01() * Math.PI * 2;
      const spd = 70 + this._rand01() * 210;
      this._spawnParticle(x, y, Math.cos(a) * spd, Math.sin(a) * spd, 0.22 + this._rand01() * 0.24, 3 + this._rand01() * 4, r, g, b, 1);
    }
  }

  _damageBoss(amt, hx, hy) {
    const b = this.boss;
    if (!b || b.hull <= 0) return;
    const scale = b.pylons > 0 ? (this._bossSpec?.damageScaleWithPylons ?? 0.5) : 1.0;
    b.hull = Math.max(0, b.hull - amt * scale);
    b.flash = 1.0;
    this._spawnSparks(hx, hy, 6, 255, 165, 75);
    const ratio = b.hull / b.maxHull;
    const maxPhases = this._bossSpec?.phases || 2;
    b.phase = maxPhases >= 3
      ? (ratio > 0.65 ? 1 : ratio > 0.32 ? 2 : 3)
      : (ratio > 0.5 ? 1 : 2);
    if (b.hull <= 0) {
      this.kills++;
      this._spawnRing(b.x, b.y, 24, 580, 480, 0, 255, 155, 68, 1.0, 0, 1, -1);
      this._spawnSparks(b.x, b.y, 48, 255, 190, 95);
    }
  }

  _damageShip(targetIdx, amt, hx, hy, attackerIdx) {
    if (targetIdx < 0 || targetIdx >= this.shipCount || this.shipAlive[targetIdx] !== 1) return;
    if (this.shipShieldActive[targetIdx] > 0) {
      this.shipShieldPulse[targetIdx] = 1.0;
      this._spawnSparks(hx, hy, 3, 120, 215, 255);
      return;
    }

    // Absorb partial damage with passive shield pool if present
    let rem = amt;
    if (this.shipShield[targetIdx] > 0) {
      const absorbed = Math.min(this.shipShield[targetIdx], rem * 0.65);
      this.shipShield[targetIdx] -= absorbed;
      this.shipShieldPulse[targetIdx] = 0.8;
      rem -= absorbed;
    }

    this.shipHull[targetIdx] -= rem;
    this.shipHitFlash[targetIdx] = 1.0;
    const ratio = Math.max(0, this.shipHull[targetIdx] / this.shipMaxHull[targetIdx]);
    this.shipCrew[targetIdx] = Math.max(0, Math.round(this.shipMaxCrew[targetIdx] * ratio));

    if (this.shipHull[targetIdx] <= 0) {
      // Pkunk 55% rebirth mechanic!
      const cid = CLASS_IDS[this.shipClassIdx[targetIdx]];
      if (cid === 'pkunk' && this.shipRebornUsed[targetIdx] === 0 && this._rand01() < 0.55) {
        this.shipRebornUsed[targetIdx] = 1;
        this.shipHull[targetIdx] = this.shipMaxHull[targetIdx] * 0.85;
        this.shipCrew[targetIdx] = Math.round(this.shipMaxCrew[targetIdx] * 0.85);
        this.shipEnergy[targetIdx] = this.shipMaxEnergy[targetIdx];
        this._spawnRing(this.shipX[targetIdx], this.shipY[targetIdx], 10, 125, 320, 0, 130, 245, 175, 0.95, 0, this.shipTeam[targetIdx], targetIdx);
        return;
      }

      this.shipAlive[targetIdx] = 0;
      this.shipHull[targetIdx] = 0;
      this.shipCrew[targetIdx] = 0;

      const x = this.shipX[targetIdx];
      const y = this.shipY[targetIdx];
      if (this.shipTeam[targetIdx] === 1) {
        this.enemyAlive = Math.max(0, this.enemyAlive - 1);
        this.kills++;
      } else {
        this.allyAlive = Math.max(0, this.allyAlive - 1);
        this.allyLosses++;
      }

      if (attackerIdx >= 0 && attackerIdx < this.shipCount && this.shipAlive[attackerIdx] === 1) {
        this.shipKillCount[attackerIdx]++;
        this.shipXp[attackerIdx] += 70;
      }

      this._spawnSparks(x, y, this.allyTotal + this.enemyTotal > 300 ? 6 : 16, 255, 165, 72);
      this._spawnRing(x, y, 8, this.shipRadius[targetIdx] * 2.5, 290, 0, 255, 142, 60, 0.85, 0, this.shipTeam[targetIdx], -1);
    }
  }

  _updateBoss(dt) {
    const b = this.boss;
    if (!b || b.hull <= 0) return;

    b.turretAngle += dt * (b.phase === 3 ? 0.95 : b.phase === 2 ? 0.72 : 0.52);
    b.flash = Math.max(0, b.flash - dt * 4);

    // Update orbiting pylon world positions in-place
    const orbitR = b.pylonOrbitRadius || b.radius * 1.24;
    let alivePylons = 0;
    for (let i = 0; i < b.pylonsList.length; i++) {
      const py = b.pylonsList[i];
      if (py.hp > 0) {
        alivePylons++;
        const pa = b.turretAngle + py.angle;
        py.x = b.x + Math.cos(pa) * orbitR;
        py.y = b.y + Math.sin(pa) * orbitR;
      }
    }
    b.pylons = alivePylons;

    // Pulse salvo + lethal shock ring
    b.pulseCd -= dt;
    if (b.pulseCd <= 0) {
      b.pulseCd = (this._bossSpec?.pulseInterval || 4.4) * (b.phase === 3 ? 0.72 : b.phase === 2 ? 0.86 : 1.0);
      const count = 8 + alivePylons + (b.phase - 1) * 2;
      const col = hexToRgb(b.primaryColor);
      for (let i = 0; i < count; i++) {
        const a = b.turretAngle + (i / count) * Math.PI * 2;
        this._spawnProj(
          PROJ_FUSION,
          b.x + Math.cos(a) * (b.radius + 10),
          b.y + Math.sin(a) * (b.radius + 10),
          Math.cos(a) * 335,
          Math.sin(a) * 335,
          335,
          18 + b.phase * 3,
          2.6,
          8,
          0,
          1,
          -1,
          col[0],
          col[1],
          col[2],
        );
      }
      this._spawnRing(b.x, b.y, b.radius * 0.85, 290, 295, 1, col[0], col[1], col[2], 0.85, 24, 1, -1);
    }

    // Architect / late-phase beam sweeps
    if (b.id === 'architect' || b.phase >= 2) {
      b.beamCd -= dt;
      if (b.beamCd <= 0) {
        b.beamCd = b.phase === 3 ? 1.8 : 2.8;
        const beamTarget = this.findNearestEnemy(-1, b.x, b.y, 0);
        if (beamTarget >= 0) {
          const tx = this.shipX[beamTarget];
          const ty = this.shipY[beamTarget];
          const d = Math.hypot(tx - b.x, ty - b.y);
          if (d < 620) {
            const bCol = hexToRgb(b.beamColor);
            this._spawnBeam(b.x, b.y, tx, ty, 0.25, 6.5, bCol[0], bCol[1], bCol[2]);
            this._damageShip(beamTarget, 22, tx, ty, -1);
          }
        }
      }
    }
  }

  _updateAsteroids(dt) {
    const asts = this.asteroids;
    const wr = this.worldRadius - 120;
    for (let i = 0; i < asts.length; i++) {
      const a = asts[i];
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.rot += a.rotSpeed * dt;
      const rSq = a.x * a.x + a.y * a.y;
      if (rSq > wr * wr) {
        const r = Math.sqrt(rSq);
        a.x = (a.x / r) * wr;
        a.y = (a.y / r) * wr;
        a.vx *= -0.8;
        a.vy *= -0.8;
      }
    }
  }

  _updateProjectiles(dt, planets, planetCount) {
    const boss = this.boss && this.boss.hull > 0 ? this.boss : null;
    const asts = this.asteroids;
    const starR = this.starRadius;

    for (let p = this.projCount - 1; p >= 0; p--) {
      const life = this.projLife[p] - dt;
      if (life <= 0) {
        if (this.projKind[p] === PROJ_SHARD) {
          this._detonateShard(p);
        } else {
          this._removeProj(p);
        }
        continue;
      }
      this.projLife[p] = life;

      let px = this.projX[p];
      let py = this.projY[p];
      let vx = this.projVx[p];
      let vy = this.projVy[p];
      const team = this.projTeam[p];
      const oppTeam = team ^ 1;
      const kind = this.projKind[p];
      const turnRate = this.projTurnRate[p];

      // Fast cached-target homing (re-acquires only when target dead/missing!)
      if (turnRate > 0) {
        let tIdx = this.projTargetIdx[p];
        let valid = false;
        let tx = 0;
        let ty = 0;
        if (tIdx === -2) {
          if (team === 0 && boss) { valid = true; tx = boss.x; ty = boss.y; }
        } else if (tIdx >= 0 && tIdx < this.shipCount && this.shipAlive[tIdx] === 1 && this.shipTeam[tIdx] === oppTeam && this.shipCloaked[tIdx] === 0) {
          valid = true;
          tx = this.shipX[tIdx];
          ty = this.shipY[tIdx];
        }
        if (!valid) {
          tIdx = this.findNearestEnemy(-1, px, py, oppTeam);
          this.projTargetIdx[p] = tIdx;
          if (tIdx === -2 && boss) { valid = true; tx = boss.x; ty = boss.y; }
          else if (tIdx >= 0) { valid = true; tx = this.shipX[tIdx]; ty = this.shipY[tIdx]; }
        }
        if (valid) {
          const curA = Math.atan2(vy, vx);
          const wantA = Math.atan2(ty - py, tx - px);
          const na = curA + clamp(wrapAngle(wantA - curA), -turnRate * dt, turnRate * dt);
          const spd = this.projSpeed[p] || Math.hypot(vx, vy) || 400;
          vx = Math.cos(na) * spd;
          vy = Math.sin(na) * spd;
          this.projVx[p] = vx;
          this.projVy[p] = vy;
        }
      }

      px += vx * dt;
      py += vy * dt;
      this.projX[p] = px;
      this.projY[p] = py;
      if (kind === PROJ_CHAKRAM) this.projAngle[p] += dt * 16;

      // Remove out-of-bounds or star-impacting shots
      if (px * px + py * py < starR * starR) {
        this._removeProj(p);
        continue;
      }

      // Check planet impact
      let hitSolid = false;
      for (let pl = 0; pl < planetCount; pl++) {
        const w = planets[pl];
        const dx = px - w.x;
        const dy = py - w.y;
        if (dx * dx + dy * dy < w.radius * w.radius) {
          hitSolid = true;
          break;
        }
      }
      if (hitSolid) {
        this._spawnSparks(px, py, 2, 220, 190, 150);
        this._removeProj(p);
        continue;
      }

      const pr = this.projRadius[p];

      // Boss & Pylon collision
      if (boss && team === 0) {
        let hitBoss = false;
        const pylons = boss.pylonsList;
        for (let pyi = 0; pyi < pylons.length; pyi++) {
          const pylon = pylons[pyi];
          if (pylon.hp <= 0) continue;
          const dx = px - pylon.x;
          const dy = py - pylon.y;
          const hr = pylon.radius + pr;
          if (dx * dx + dy * dy < hr * hr) {
            pylon.hp = Math.max(0, pylon.hp - this.projDamage[p]);
            this._spawnSparks(pylon.x, pylon.y, 4, 255, 175, 80);
            this._removeProj(p);
            hitBoss = true;
            break;
          }
        }
        if (hitBoss) continue;
        const dx = px - boss.x;
        const dy = py - boss.y;
        const br = boss.radius + pr;
        if (dx * dx + dy * dy < br * br) {
          this._damageBoss(this.projDamage[p], px, py);
          this._removeProj(p);
          continue;
        }
      }

      // Asteroid impact (skip fast-out when fleet huge)
      for (let a = asts.length - 1; a >= 0; a--) {
        const ast = asts[a];
        const dx = px - ast.x;
        const dy = py - ast.y;
        const hr = ast.r + pr;
        if (dx * dx + dy * dy < hr * hr) {
          ast.hp -= this.projDamage[p] || 10;
          if (ast.hp <= 0) {
            this._spawnSparks(ast.x, ast.y, 10, 220, 190, 150);
            asts.splice(a, 1);
          }
          this._removeProj(p);
          hitSolid = true;
          break;
        }
      }
      if (hitSolid) continue;

      // Fast Spatial Hash ship hit test (checks only opposing team cells overlapped by radius+42)
      const check = pr + 42;
      let x0 = Math.floor((px - check - GRID_ORIGIN) * INV_CELL_SIZE);
      let x1 = Math.floor((px + check - GRID_ORIGIN) * INV_CELL_SIZE);
      let y0 = Math.floor((py - check - GRID_ORIGIN) * INV_CELL_SIZE);
      let y1 = Math.floor((py + check - GRID_ORIGIN) * INV_CELL_SIZE);
      if (x0 < 0) x0 = 0; if (x1 >= GRID_DIM) x1 = GRID_DIM - 1;
      if (y0 < 0) y0 = 0; if (y1 >= GRID_DIM) y1 = GRID_DIM - 1;

      const oppHead = oppTeam === 0 ? this.allyGridHead : this.enemyGridHead;
      const oppNext = this.teamGridNext;
      let hitShip = false;

      hitLoop:
      for (let cy = y0; cy <= y1; cy++) {
        const row = cy * GRID_DIM;
        for (let cx = x0; cx <= x1; cx++) {
          let j = oppHead[row + cx];
          while (j !== -1) {
            if (this.shipAlive[j] === 1) {
              const dx = px - this.shipX[j];
              const dy = py - this.shipY[j];
              const hr = this.shipRadius[j] + pr;
              if (dx * dx + dy * dy <= hr * hr) {
                if (kind === PROJ_MISSILE && this.shipMissileDodge[j] > 0 && Math.sin(this.time * 9 + this.shipX[j]) > (1 - this.shipMissileDodge[j])) {
                  j = oppNext[j];
                  continue;
                }
                if (kind === PROJ_DOGI) {
                  this.shipEnergy[j] = Math.max(0, this.shipEnergy[j] - 34);
                  this.shipShieldPulse[j] = 0.85;
                } else {
                  this._damageShip(j, this.projDamage[p], px, py, this.projOwnerIdx[p]);
                }
                if (kind === PROJ_SHARD) this._detonateShard(p);
                else this._removeProj(p);
                hitShip = true;
                break hitLoop;
              }
            }
            j = oppNext[j];
          }
        }
      }

      if (!hitShip && kind === PROJ_SHARD && life < 1.15) {
        // Proximity shatter for shards near enemy
        const t = this.projTargetIdx[p];
        if (t >= 0 && t < this.shipCount && this.shipAlive[t] === 1) {
          const dx = px - this.shipX[t];
          const dy = py - this.shipY[t];
          if (dx * dx + dy * dy < 95 * 95) this._detonateShard(p);
        }
      }
    }
  }

  _updateFighters(dt) {
    for (let f = this.fighterCount - 1; f >= 0; f--) {
      const owner = this.fighterOwnerIdx[f];
      const ownerAlive = owner >= 0 && owner < this.shipCount && this.shipAlive[owner] === 1;
      if (this.fighterHp[f] <= 0 || !ownerAlive) {
        if (owner >= 0 && owner < this.shipCount && this.shipFighterCount[owner] > 0) this.shipFighterCount[owner]--;
        this._removeFighter(f);
        continue;
      }

      let fx = this.fighterX[f];
      let fy = this.fighterY[f];
      let fvx = this.fighterVx[f];
      let fvy = this.fighterVy[f];
      const team = this.fighterTeam[f];
      const oppTeam = team ^ 1;

      if (this.fighterAmmo[f] === 0) this.fighterReturning[f] = 1;

      let tx = this.shipX[owner];
      let ty = this.shipY[owner];
      let tIdx = -1;

      if (this.fighterReturning[f] === 0) {
        tIdx = this.fighterTargetIdx[f];
        if (tIdx < 0 || tIdx >= this.shipCount || this.shipAlive[tIdx] !== 1 || this.shipTeam[tIdx] !== oppTeam) {
          tIdx = this.findNearestEnemy(-1, fx, fy, oppTeam);
          this.fighterTargetIdx[f] = tIdx;
        }
        if (tIdx === -2 && this.boss && this.boss.hull > 0) {
          tx = this.boss.x; ty = this.boss.y;
        } else if (tIdx >= 0) {
          tx = this.shipX[tIdx]; ty = this.shipY[tIdx];
        } else {
          this.fighterReturning[f] = 1;
        }
      }

      const dx = tx - fx;
      const dy = ty - fy;
      const d = Math.hypot(dx, dy) || 1;
      const wantA = Math.atan2(dy, dx);
      const heading = this.fighterHeading[f] + clamp(wrapAngle(wantA - this.fighterHeading[f]), -5.5 * dt, 5.5 * dt);
      this.fighterHeading[f] = heading;

      fvx += Math.cos(heading) * 440 * dt;
      fvy += Math.sin(heading) * 440 * dt;
      const damp = Math.pow(0.45, dt);
      fvx *= damp;
      fvy *= damp;
      fx += fvx * dt;
      fy += fvy * dt;

      this.fighterX[f] = fx;
      this.fighterY[f] = fy;
      this.fighterVx[f] = fvx;
      this.fighterVy[f] = fvy;

      // Return & dock to carrier
      if (this.fighterReturning[f] === 1) {
        if (d < this.shipRadius[owner] + 18) {
          this.shipEnergy[owner] = Math.min(this.shipMaxEnergy[owner], this.shipEnergy[owner] + 6);
          if (this.shipFighterCount[owner] > 0) this.shipFighterCount[owner]--;
          this._removeFighter(f);
        }
        continue;
      }

      // Attack target
      this.fighterFireCd[f] -= dt;
      if (d < 175 && this.fighterFireCd[f] <= 0 && this.fighterAmmo[f] > 0) {
        this.fighterFireCd[f] = 0.42;
        this.fighterAmmo[f]--;
        this._spawnBeam(fx, fy, tx, ty, 0.08, 1.5, this.fighterR[f], this.fighterG[f], this.fighterB[f]);
        if (tIdx === -2) this._damageBoss(4, tx, ty);
        else if (tIdx >= 0) this._damageShip(tIdx, 4, tx, ty, owner);
      }
    }
  }

  _removeFighter(f) {
    const last = --this.fighterCount;
    if (f < last) {
      this.fighterX[f] = this.fighterX[last];
      this.fighterY[f] = this.fighterY[last];
      this.fighterVx[f] = this.fighterVx[last];
      this.fighterVy[f] = this.fighterVy[last];
      this.fighterHeading[f] = this.fighterHeading[last];
      this.fighterHp[f] = this.fighterHp[last];
      this.fighterFireCd[f] = this.fighterFireCd[last];
      this.fighterTeam[f] = this.fighterTeam[last];
      this.fighterAmmo[f] = this.fighterAmmo[last];
      this.fighterReturning[f] = this.fighterReturning[last];
      this.fighterR[f] = this.fighterR[last];
      this.fighterG[f] = this.fighterG[last];
      this.fighterB[f] = this.fighterB[last];
      this.fighterOwnerIdx[f] = this.fighterOwnerIdx[last];
      this.fighterTargetIdx[f] = this.fighterTargetIdx[last];
    }
  }

  _updateRings(dt) {
    for (let i = this.ringCount - 1; i >= 0; i--) {
      const prevR = this.ringRadius[i];
      const newR = prevR + this.ringSpeed[i] * dt;
      this.ringRadius[i] = newR;
      const maxR = this.ringMaxRadius[i];
      this.ringAlpha[i] = Math.max(0, 1 - newR / maxR);

      // Shell-crossing lethal / EMP damage (hits each ship EXACTLY ONCE with ZERO Set allocations!)
      if (this.ringLethal[i] === 1) {
        const rx = this.ringX[i];
        const ry = this.ringY[i];
        const team = this.ringTeam[i];
        const oppTeam = team ^ 1;
        const kind = this.ringKind[i];
        const dmg = this.ringDamage[i];
        const owner = this.ringOwnerIdx[i];

        const oppHead = oppTeam === 0 ? this.allyGridHead : this.enemyGridHead;
        const oppNext = this.teamGridNext;
        const range = newR + 40;
        let x0 = Math.floor((rx - range - GRID_ORIGIN) * INV_CELL_SIZE);
        let x1 = Math.floor((rx + range - GRID_ORIGIN) * INV_CELL_SIZE);
        let y0 = Math.floor((ry - range - GRID_ORIGIN) * INV_CELL_SIZE);
        let y1 = Math.floor((ry + range - GRID_ORIGIN) * INV_CELL_SIZE);
        if (x0 < 0) x0 = 0; if (x1 >= GRID_DIM) x1 = GRID_DIM - 1;
        if (y0 < 0) y0 = 0; if (y1 >= GRID_DIM) y1 = GRID_DIM - 1;

        for (let cy = y0; cy <= y1; cy++) {
          const row = cy * GRID_DIM;
          for (let cx = x0; cx <= x1; cx++) {
            let j = oppHead[row + cx];
            while (j !== -1) {
              if (this.shipAlive[j] === 1) {
                const dx = this.shipX[j] - rx;
                const dy = this.shipY[j] - ry;
                const d = Math.hypot(dx, dy);
                if (d >= prevR && d < newR) {
                  if (kind === 1) {
                    this._damageShip(j, dmg, this.shipX[j], this.shipY[j], owner);
                  } else if (kind === 2) {
                    this.shipConfused[j] = 2.6;
                    this.shipShieldActive[j] = 0;
                    this.shipEnergy[j] = Math.max(0, this.shipEnergy[j] - dmg);
                  }
                }
              }
              j = oppNext[j];
            }
          }
        }
      }

      if (newR >= maxR) {
        const last = --this.ringCount;
        if (i < last) {
          this.ringX[i] = this.ringX[last];
          this.ringY[i] = this.ringY[last];
          this.ringRadius[i] = this.ringRadius[last];
          this.ringMaxRadius[i] = this.ringMaxRadius[last];
          this.ringSpeed[i] = this.ringSpeed[last];
          this.ringDamage[i] = this.ringDamage[last];
          this.ringAlpha[i] = this.ringAlpha[last];
          this.ringTeam[i] = this.ringTeam[last];
          this.ringLethal[i] = this.ringLethal[last];
          this.ringKind[i] = this.ringKind[last];
          this.ringR[i] = this.ringR[last];
          this.ringG[i] = this.ringG[last];
          this.ringB[i] = this.ringB[last];
          this.ringOwnerIdx[i] = this.ringOwnerIdx[last];
        }
      }
    }
  }

  _updateBeams(dt) {
    for (let i = this.beamCount - 1; i >= 0; i--) {
      const life = this.beamLife[i] - dt;
      if (life <= 0) {
        const last = --this.beamCount;
        if (i < last) {
          this.beamX1[i] = this.beamX1[last];
          this.beamY1[i] = this.beamY1[last];
          this.beamX2[i] = this.beamX2[last];
          this.beamY2[i] = this.beamY2[last];
          this.beamLife[i] = this.beamLife[last];
          this.beamMaxLife[i] = this.beamMaxLife[last];
          this.beamWidth[i] = this.beamWidth[last];
          this.beamR[i] = this.beamR[last];
          this.beamG[i] = this.beamG[last];
          this.beamB[i] = this.beamB[last];
        }
      } else {
        this.beamLife[i] = life;
      }
    }
  }

  _updateParticles(dt) {
    const damp = Math.pow(0.18, dt);
    for (let i = this.partCount - 1; i >= 0; i--) {
      const life = this.partLife[i] - dt;
      if (life <= 0) {
        const last = --this.partCount;
        if (i < last) {
          this.partX[i] = this.partX[last];
          this.partY[i] = this.partY[last];
          this.partVx[i] = this.partVx[last];
          this.partVy[i] = this.partVy[last];
          this.partLife[i] = this.partLife[last];
          this.partMaxLife[i] = this.partMaxLife[last];
          this.partSize[i] = this.partSize[last];
          this.partR[i] = this.partR[last];
          this.partG[i] = this.partG[last];
          this.partB[i] = this.partB[last];
          this.partAdditive[i] = this.partAdditive[last];
        }
      } else {
        this.partLife[i] = life;
        this.partX[i] += this.partVx[i] * dt;
        this.partY[i] += this.partVy[i] * dt;
        this.partVx[i] *= damp;
        this.partVy[i] *= damp;
      }
    }
  }

  _endBattle(outcome) {
    if (this.finished) return;
    this.finished = true;
    this.outcome = outcome;
    this.finishTimer = outcome === 'retreat' ? 0.55 : 1.85;
  }

  _syncViews() {
    this._beamPoolView.count = this.beamCount;
    this._ringPoolView.count = this.ringCount;

    const rs = this._renderState;
    rs.active = this.active;
    rs.finished = this.finished;
    rs.paused = this.paused;
    rs.time = this.time;
    rs.worldRadius = this.worldRadius;
    rs.starRadius = this.starRadius;
    rs.playerIdx = this.playerIdx;
    rs.shipCount = this.shipCount;
    rs.allyAlive = this.allyAlive;
    rs.allyTotal = this.allyTotal;
    rs.enemyAlive = this.enemyAlive;
    rs.enemyTotal = this.enemyTotal;
    rs.kills = this.kills;
    rs.order = this.order;
    rs.retreatSpool = this.retreatSpool;
    rs.asteroids = this.asteroids;
    rs.boss = this.boss;
    rs.projCount = this.projCount;
    rs.partCount = this.partCount;
    rs.fighterCount = this.fighterCount;
  }

  getRenderState() {
    return this._renderState;
  }

  getHUD() {
    let player = null;
    const pi = this.playerIdx;
    if (pi >= 0 && pi < this.shipCount) {
      const m = this.shipMeta[pi];
      const spec = SHIP_CLASSES[m.classId] || SHIP_CLASSES.flagship;
      player = {
        idx: pi,
        uid: m.uid,
        name: m.name,
        classId: m.classId,
        hull: Math.round(this.shipHull[pi]),
        maxHull: Math.round(this.shipMaxHull[pi]),
        energy: Math.round(this.shipEnergy[pi]),
        maxEnergy: Math.round(this.shipMaxEnergy[pi]),
        crew: Math.round(this.shipCrew[pi]),
        maxCrew: Math.round(this.shipMaxCrew[pi]),
        shield: Math.round(this.shipShield[pi]),
        maxShield: Math.round(this.shipMaxShield[pi]),
        kills: this.shipKillCount[pi],
        rankCode: m.rankCode,
        alive: this.shipAlive[pi] === 1,
        weaponName: spec.primaryName,
        specialName: spec.specialName,
      };
    }

    // Build up to 6 squad cards (flagship first, then alive allies)
    const squad = this._hudSquadCache;
    squad.length = 0;
    for (let pass = 0; pass < 2 && squad.length < 6; pass++) {
      for (let i = 0; i < this.shipCount && squad.length < 6; i++) {
        if (this.shipAlive[i] !== 1 || this.shipTeam[i] !== 0) continue;
        const isFlag = this.shipIsFlagship[i] === 1;
        if ((pass === 0 && !isFlag) || (pass === 1 && isFlag)) continue;
        const m = this.shipMeta[i];
        squad.push({
          idx: i,
          uid: m.uid,
          name: m.name,
          classId: m.classId,
          hull: Math.round(this.shipHull[i]),
          maxHull: Math.round(this.shipMaxHull[i]),
          crew: Math.round(this.shipCrew[i]),
          maxCrew: Math.round(this.shipMaxCrew[i]),
          rankCode: m.rankCode,
          kills: this.shipKillCount[i],
          isPlayer: i === this.playerIdx,
          isFlagship: isFlag,
        });
      }
    }

    return {
      player,
      allyAlive: this.allyAlive,
      allyTotal: this.allyTotal,
      enemyAlive: this.enemyAlive,
      enemyTotal: this.enemyTotal,
      kills: this.kills,
      allyLosses: this.allyLosses,
      paused: this.paused,
      simSpeed: this.simSpeed,
      order: this.order,
      retreatSpool: this.retreatSpool,
      finished: this.finished,
      outcome: this.outcome,
      isSkirmish: this.isSkirmish,
      isFinalBoss: this.isFinalBoss,
      time: this.time,
      enemyLabel: this.enemyLabel,
      allyDoctrine: this.allyDoctrine,
      enemyDoctrine: this.enemyDoctrine,
      focusShipIdx: this.waypoint.focusShipIdx,
      waypointActive: this.waypoint.active,
      boss: this.boss ? {
        id: this.boss.id,
        name: this.boss.name,
        hull: Math.round(this.boss.hull),
        maxHull: Math.round(this.boss.maxHull),
        pylons: this.boss.pylons,
        maxPylons: this.boss.maxPylons,
        phase: this.boss.phase,
      } : null,
      squad,
    };
  }

  getMinimapData() {
    const mm = this._minimapObj;
    mm.allyTotal = this.allyTotal;
    mm.enemyTotal = this.enemyTotal;
    mm.allyAlive = this.allyAlive;
    mm.enemyAlive = this.enemyAlive;
    mm.worldRadius = this.worldRadius;
    mm.starRadius = this.starRadius;
    mm.boss = this.boss && this.boss.hull > 0 ? this.boss : null;
    mm.waypoint = this.waypoint;

    if (this.playerIdx >= 0 && this.shipAlive[this.playerIdx] === 1) {
      mm.playerX = this.shipX[this.playerIdx];
      mm.playerY = this.shipY[this.playerIdx];
      mm.playerAlive = true;
    } else {
      mm.playerAlive = false;
    }

    let d = 0;
    const half = MAX_MINIMAP_DOTS >> 1;
    const aStep = this.allyAlive > half ? Math.ceil(this.allyAlive / half) : 1;
    for (let i = 0; i < this.allyAlive && d < MAX_MINIMAP_DOTS; i += aStep) {
      const idx = this.allyList[i];
      this._minimapX[d] = this.shipX[idx];
      this._minimapY[d] = this.shipY[idx];
      this._minimapTeam[d] = 0;
      d++;
    }
    const eStep = this.enemyAlive > half ? Math.ceil(this.enemyAlive / half) : 1;
    for (let i = 0; i < this.enemyAlive && d < MAX_MINIMAP_DOTS; i += eStep) {
      const idx = this.enemyList[i];
      this._minimapX[d] = this.shipX[idx];
      this._minimapY[d] = this.shipY[idx];
      this._minimapTeam[d] = 1;
      d++;
    }
    mm.dotCount = d;
    return mm;
  }

  getResult() {
    const survivors = [];
    const destroyedUids = [];
    for (let i = 0; i < this.shipCount; i++) {
      if (this.shipTeam[i] !== 0) continue;
      const m = this.shipMeta[i];
      if (!m || m.uid.startsWith('coalition_')) continue;
      if (this.shipAlive[i] === 1) {
        survivors.push({
          uid: m.uid,
          classId: m.classId,
          name: m.name,
          hull: Math.max(12, Math.round(this.shipHull[i])),
          maxHull: Math.round(this.shipMaxHull[i]),
          crew: Math.max(1, Math.round(this.shipCrew[i])),
          maxCrew: Math.round(this.shipMaxCrew[i]),
          xp: Math.round(this.shipXp[i]) + (this.outcome === 'victory' ? 85 : 20),
          kills: this.shipKillCount[i],
          mod: m.mod,
          isFlagship: m.isFlagship,
          active: true,
        });
      } else {
        destroyedUids.push(m.uid);
      }
    }

    const salvageRU = this.outcome === 'victory'
      ? Math.min(2500, this.kills * 110 + (this.isFinalBoss ? 650 : 120))
      : this.kills * 40;

    return {
      outcome: this.outcome || (this.enemyAlive === 0 ? 'victory' : 'retreat'),
      survivors,
      destroyedUids,
      kills: this.kills,
      salvageRU,
      isSkirmish: this.isSkirmish,
      isFinalBoss: this.isFinalBoss,
      bossId: this.bossId,
      allyRemaining: this.allyAlive,
      enemyRemaining: this.enemyAlive,
    };
  }
}
