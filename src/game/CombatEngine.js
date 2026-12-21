// Refactored modular CombatEngine for STAR CONTROL: HORIZON.
// Integrates WebGL2 under-hull plasma plumes, ship-to-ship & asteroid collisions,
// carrier fighter docking, all 13 ship classes, tactical pause, focus-fire clicking,
// formations, scroll-wheel zoom, diegetic retreat spooling, hull-split deaths, radar minimap,
// Chmmr ZapSats, Pkunk rebirth, Sa-Matra Shield Pylons, and veterancy bonuses.

import { SHIP_CLASSES, FACTIONS, ESCORT_MODS, getShipRank } from '../data/ships.js';
import { computeFlagshipStats } from './GameState.js';
import { makeAsteroidVerts, bakeAsteroidSprite, spawnShipHalves, drawHullHalves, drawMinimap } from './combat/CombatVFX.js';
import { tryFirePrimary, tryFireSpecial } from './combat/WeaponSystems.js';
import { updateAIControls } from './combat/CombatAI.js';

const ARENA_HALF_W = 1150;
const ARENA_HALF_H = 820;
const MAX_ACTIVE_PER_SIDE = 4;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
function distSq(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export class CombatEngine {
  constructor(renderer, audio, input) {
    this.renderer = renderer;
    this.audio = audio;
    this.input = input;

    this.active = false;
    this.finished = false;
    this.finishTimer = 0;
    this.outcome = null;
    this.onComplete = null;

    this.mode = 'fleet';
    this.isSkirmish = false;
    this.isFinalBoss = false;
    this.order = 'ENGAGE'; // ENGAGE | ESCORT | WEDGE | FLANK
    this.paused = false;
    this.focusTargetId = null;

    this.ships = [];
    this.allyReserves = [];
    this.enemyReserves = [];
    this.playerShipId = null;

    this.projectiles = [];
    this.fighters = [];
    this.particles = [];
    this.rings = [];
    this.beams = [];
    this.asteroids = [];
    this.debris = [];
    this.hullHalves = [];
    this.callouts = [];

    this.planet = null;
    this.boss = null;
    this.starTint = [0.95, 1.0, 1.08];

    this.camX = 0;
    this.camY = 0;
    this.zoom = 0.72;
    this.userZoomBias = 1.0;
    this.shake = 0;
    this.hitStop = 0;
    this.time = 0;
    this.slowMo = 1.0;

    this.retreatSpool = 0;
    this.totalKills = 0;
    this.enemyFactionName = 'HOSTILE FLEET';
    this.onHudUpdate = null;
    this._hudTimer = 0;
    this.settings = { shake: true, mouseAim: true, dmgNumbers: true, difficulty: 'tactical' };
    this.coalitionSpawned = false;
    this.coalitionAllies = [];
  }

  start({
    allyFleet,
    enemyFleet,
    flagshipModules = null,
    mode = 'fleet',
    isSkirmish = false,
    isFinalBoss = false,
    planetConfig = null,
    starTint = null,
    coalitionAllies = [],
    enemyLabel = 'HOSTILE FLEET',
    settings = null,
    onComplete = null,
  }) {
    if (settings) this.settings = { ...this.settings, ...settings };
    this.active = true;
    this.finished = false;
    this.finishTimer = 0;
    this.outcome = null;
    this.onComplete = onComplete;
    this.mode = mode;
    this.isSkirmish = isSkirmish;
    this.isFinalBoss = isFinalBoss;
    this.order = 'ENGAGE';
    this.paused = false;
    this.focusTargetId = null;
    this.retreatSpool = 0;
    this.userZoomBias = 1.0;
    this.enemyFactionName = enemyLabel;
    this.coalitionAllies = coalitionAllies || [];
    this.coalitionSpawned = false;
    this.starTint = starTint || (isFinalBoss ? [1.12, 0.80, 0.72] : [0.95, 1.0, 1.08]);

    this.ships = [];
    this.projectiles = [];
    this.fighters = [];
    this.particles = [];
    this.rings = [];
    this.beams = [];
    this.asteroids = [];
    this.debris = [];
    this.hullHalves = [];
    this.callouts = [];
    this.totalKills = 0;
    this.slowMo = 1.0;
    this.hitStop = 0;
    this.shake = 0;
    this.time = 0;

    this.planet = planetConfig || {
      x: 0, y: 0, radius: 138, gravity: 220000,
      kind: isFinalBoss ? 5 : 0,
      baseColor: [0.18, 0.36, 0.56],
      landColor: [0.22, 0.38, 0.25],
      atmoColor: [0.40, 0.72, 1.0],
      rings: !isFinalBoss && Math.random() > 0.5,
    };

    this.boss = null;
    if (isFinalBoss) {
      this.boss = {
        x: 0, y: 0, radius: 98, hull: 920, maxHull: 920,
        pulseCd: 4.5, turretAngle: 0, flash: 0,
        pylons: [0, 1, 2, 3].map((i) => ({ id: i, angle: (i / 4) * Math.PI * 2, hp: 140, maxHp: 140 })),
      };
    }

    const astCount = isFinalBoss ? 8 : 11;
    for (let i = 0; i < astCount; i++) {
      const ang = (i / astCount) * Math.PI * 2 + Math.random() * 0.4;
      const dist = 350 + Math.random() * 520;
      const r = 18 + Math.random() * 20;
      const ast = {
        x: Math.cos(ang) * dist,
        y: Math.sin(ang) * dist,
        vx: (Math.random() - 0.5) * 26,
        vy: (Math.random() - 0.5) * 26,
        r, hp: r * 2.6,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.65,
        verts: makeAsteroidVerts(r),
      };
      ast.sprite = bakeAsteroidSprite(ast);
      this.asteroids.push(ast);
    }

    this.allyReserves = allyFleet.map((entry) => ({
      ...entry,
      spec: entry.classId === 'flagship' && flagshipModules
        ? computeFlagshipStats(flagshipModules)
        : SHIP_CLASSES[entry.classId],
    }));

    const diffMult = this.settings.difficulty === 'story' ? 0.78 : this.settings.difficulty === 'admiral' ? 1.24 : 1.0;
    this.enemyReserves = enemyFleet.map((classId, idx) => ({
      uid: `enemy_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      classId,
      name: `${(FACTIONS[SHIP_CLASSES[classId]?.faction] || FACTIONS.neutral).shortName} ${idx + 1}`,
      hull: Math.round(SHIP_CLASSES[classId].maxHull * diffMult),
      maxHull: Math.round(SHIP_CLASSES[classId].maxHull * diffMult),
      crew: SHIP_CLASSES[classId].maxCrew,
      maxCrew: SHIP_CLASSES[classId].maxCrew,
      spec: SHIP_CLASSES[classId],
      mod: 'none',
      xp: 0,
    }));

    const maxSpawn = mode === 'duel' ? 1 : MAX_ACTIVE_PER_SIDE;
    let sa = 0;
    while (sa < maxSpawn && this.allyReserves.length > 0) this._spawnShip(this.allyReserves.shift(), 'ally', sa++, maxSpawn);
    let se = 0;
    while (se < maxSpawn && this.enemyReserves.length > 0) this._spawnShip(this.enemyReserves.shift(), 'enemy', se++, maxSpawn);

    const playerShip = this.ships.find((s) => s.team === 'ally' && s.isFlagship) || this.ships.find((s) => s.team === 'ally');
    this.playerShipId = playerShip ? playerShip.uid : null;
    this.camX = 0; this.camY = 0;
    this.zoom = mode === 'duel' ? 0.78 : 0.62;
    this.audio.setMood('combat');
  }

  _spawnShip(record, team, slotIdx, maxSlots) {
    const spec = record.spec || SHIP_CLASSES[record.classId];
    const mod = ESCORT_MODS[record.mod || 'none'] || ESCORT_MODS.none;
    const rank = getShipRank(record.xp || 0);
    const maxHull = Math.round((record.maxHull ?? spec.maxHull) * mod.hullMult);
    const spreadY = maxSlots === 1 ? 0 : (slotIdx - (Math.min(maxSlots, 4) - 1) / 2) * 145;
    const x = team === 'ally' ? -540 : 540;
    const y = spreadY + (team === 'ally' ? -30 : 30);
    const heading = team === 'ally' ? 0 : Math.PI;
    const ship = {
      uid: record.uid,
      classId: record.classId,
      name: record.name,
      team,
      isFlagship: !!record.isFlagship,
      spec,
      x, y,
      vx: team === 'ally' ? 35 : -35,
      vy: 0,
      heading,
      turretAngle: heading,
      hull: Math.max(12, Math.min(maxHull, record.hull ?? maxHull)),
      maxHull,
      crew: Math.max(1, record.crew ?? spec.maxCrew),
      maxCrew: record.maxCrew ?? spec.maxCrew,
      energy: Math.round(spec.maxEnergy * mod.energyMult),
      maxEnergy: Math.round(spec.maxEnergy * mod.energyMult),
      energyRegen: spec.energyRegen * mod.energyMult * rank.regenMult,
      dmgMult: rank.dmgMult,
      speedMult: rank.speedMult,
      missileDodge: mod.missileDodge,
      rankCode: rank.code,
      xp: record.xp || 0,
      kills: record.kills || 0,
      primaryCd: 0, specialCd: 0,
      shieldActive: 0, shieldPulse: 0, damageFlash: 0,
      confusedTimer: 0,
      cloaked: false,
      rebornUsed: false,
      thrusting: 0, braking: 0, turnDir: 0,
      aiTimer: 0, aiTargetId: null, aiStrafeDir: Math.random() > 0.5 ? 1 : -1,
      warpAlpha: 0.15, alive: true, muzzleToggle: 0, activeShardId: null,
      zapsatAngle: 0, zapsatCd: 0.6,
    };
    this.ships.push(ship);
    this.rings.push({ x, y, r: 8, maxR: 112, speed: 320, color: team === 'ally' ? '100,205,255' : '255,115,65', alpha: 0.9, lethal: false });
    return ship;
  }

  _panForX(wx) {
    return clamp((wx - this.camX) / 680, -0.9, 0.9);
  }

  _nearestEnemy(s) {
    let best = null;
    let bd = Infinity;
    for (const o of this.ships) {
      if (o.alive && o.team !== s.team && !o.cloaked) {
        const d = distSq(s.x, s.y, o.x, o.y);
        if (d < bd) { bd = d; best = o; }
      }
    }
    return best;
  }

  _muzzleWorldPos(s, idx = 0) {
    const off = s.spec.muzzleOffsets[idx % s.spec.muzzleOffsets.length] || { x: 0, y: -32 };
    const a = s.heading + Math.PI / 2;
    return { x: s.x + off.x * Math.cos(a) - off.y * Math.sin(a), y: s.y + off.x * Math.sin(a) + off.y * Math.cos(a) };
  }

  _recoil(s, amt) {
    s.vx -= Math.cos(s.heading) * amt;
    s.vy -= Math.sin(s.heading) * amt;
  }

  _spawnProjectile(cfg) {
    const id = Math.random().toString(36).slice(2);
    this.projectiles.push({ id, ...cfg });
    return id;
  }

  _detonateShard(id) {
    const idx = this.projectiles.findIndex((p) => p.id === id);
    if (idx === -1) return;
    const p = this.projectiles[idx];
    this.projectiles.splice(idx, 1);
    this._spawnSparks(p.x, p.y, 16, 130, 228, 255);
    this.rings.push({ x: p.x, y: p.y, r: 6, maxR: 64, speed: 240, color: '130,228,255', alpha: 0.9, lethal: false });
    this.audio.playHit(true, false, this._panForX(p.x));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      this._spawnProjectile({ kind: 'pulse', x: p.x, y: p.y, vx: Math.cos(a) * 520, vy: Math.sin(a) * 520, damage: 9, team: p.team, ownerId: p.ownerId, life: 0.42, color: '#a8f0ff', radius: 3.5 });
    }
  }

  setOrder(order) {
    this.order = order;
    this.audio.playUI('confirm');
  }

  togglePause() {
    this.paused = !this.paused;
    this.audio.playUI('click');
  }

  cyclePlayerShip(dir = 1) {
    const alive = this.ships.filter((s) => s.team === 'ally' && s.alive);
    if (alive.length <= 1) return;
    const idx = alive.findIndex((s) => s.uid === this.playerShipId);
    const next = alive[(idx + dir + alive.length) % alive.length];
    if (next) { this.playerShipId = next.uid; this.audio.playUI('click'); }
  }

  selectShipByIndex(idx) {
    const alive = this.ships.filter((s) => s.team === 'ally' && s.alive);
    if (alive[idx]) { this.playerShipId = alive[idx].uid; this.audio.playUI('click'); }
  }

  handleCanvasClick(mx, my) {
    if (!this.active || this.finished) return;
    const wx = this.camX + (mx - this.renderer.width / 2) / this.zoom;
    const wy = this.camY + (my - this.renderer.height / 2) / this.zoom;
    for (const s of this.ships) {
      if (s.alive && s.team === 'enemy' && !s.cloaked) {
        if (Math.hypot(wx - s.x, wy - s.y) < s.spec.radius + 20) {
          this.focusTargetId = this.focusTargetId === s.uid ? null : s.uid;
          this.audio.playUI('confirm');
          return true;
        }
      }
    }
    return false;
  }

  adjustZoom(deltaY) {
    if (!this.active) return;
    this.userZoomBias = clamp(this.userZoomBias + (deltaY > 0 ? -0.1 : 0.1), 0.65, 1.55);
  }

  requestRetreat() {
    if (this.finished || this.retreatSpool > 0) return;
    this.order = 'RETREAT';
    this.retreatSpool = 2.8;
    this.audio.playWarp();
  }

  update(rawDt) {
    if (!this.active) return;
    const clampedDt = Math.min(rawDt, 0.05);

    if (this.input.consume('KeyP')) this.togglePause();
    if (!this.finished) {
      if (this.input.consume('Tab')) this.cyclePlayerShip(1);
      if (this.input.consume('Digit1')) this.selectShipByIndex(0);
      if (this.input.consume('Digit2')) this.selectShipByIndex(1);
      if (this.input.consume('Digit3')) this.selectShipByIndex(2);
      if (this.input.consume('Digit4')) this.selectShipByIndex(3);
      if (this.input.consume('F1')) this.setOrder('ENGAGE');
      if (this.input.consume('F2')) this.setOrder('ESCORT');
      if (this.input.consume('F3')) this.setOrder('FLANK');
      if (this.input.consume('KeyV')) this.setOrder(this.order === 'WEDGE' ? 'ENGAGE' : 'WEDGE');
      if (this.input.consume('F4')) this.requestRetreat();
    }

    if (this.paused && !this.finished) {
      if (this.onHudUpdate) this.onHudUpdate(this.getHUDState());
      return;
    }

    if (this.hitStop > 0) { this.hitStop -= clampedDt; return; }
    const dt = clampedDt * this.slowMo;
    this.time += dt;
    this.shake = this.settings.shake ? Math.max(0, this.shake - clampedDt * 24) : 0;

    // Diegetic Retreat hyperdrive spool-up!
    if (this.retreatSpool > 0 && !this.finished) {
      this.retreatSpool -= clampedDt;
      if (this.retreatSpool <= 0) this._endBattle('retreat');
    }

    for (const s of this.ships) {
      if (!s.alive) continue;
      s.warpAlpha = Math.min(1, s.warpAlpha + dt * 2.2);
      s.primaryCd = Math.max(0, s.primaryCd - dt);
      s.specialCd = Math.max(0, s.specialCd - dt);
      s.shieldActive = Math.max(0, s.shieldActive - dt);
      s.shieldPulse = Math.max(0, s.shieldPulse - dt * 2.6);
      s.damageFlash = Math.max(0, s.damageFlash - dt * 4.5);
      s.confusedTimer = Math.max(0, s.confusedTimer - dt);
      s.energy = Math.min(s.maxEnergy, s.energy + s.energyRegen * dt);

      if (s.cloaked) {
        s.energy -= dt * 4.5;
        if (s.energy <= 2) s.cloaked = false;
      }

      // Chmmr permanent ZapSat defense satellites
      if (s.classId === 'chmmr') {
        s.zapsatAngle += dt * 1.9;
        s.zapsatCd -= dt;
        if (s.zapsatCd <= 0) {
          const near = this._nearestEnemy(s);
          if (near && distSq(s.x, s.y, near.x, near.y) < 220 * 220) {
            s.zapsatCd = 0.72;
            const sx = s.x + Math.cos(s.zapsatAngle) * 52;
            const sy = s.y + Math.sin(s.zapsatAngle) * 52;
            this.beams.push({ x1: sx, y1: sy, x2: near.x, y2: near.y, life: 0.1, maxLife: 0.1, color: '#9ee8ff' });
            this._damageShip(near, 6 * (s.dmgMult || 1), near.x, near.y, s);
          }
        }
      }

      if (s.uid === this.playerShipId && !this.finished) this._updatePlayerControls(s, dt);
      else updateAIControls(this, s, dt);
      this._integrateShip(s, dt);
    }

    this._resolveShipAndAsteroidCollisions();
    this._updateBoss(dt);
    this._updateProjectiles(dt);
    this._updateFighters(dt);
    this._updateAsteroids(dt);
    this._updateRings(dt);
    this._updateBeams(dt);
    this._updateParticles(dt);
    this._updateDebris(dt);
    this._updateHalvesAndCallouts(dt);

    // Coalition reinforcements warp into the Rigel Sa-Matra battle!
    if (this.isFinalBoss && !this.coalitionSpawned && this.boss && this.boss.hull < this.boss.maxHull * 0.72 && this.coalitionAllies.length > 0) {
      this.coalitionSpawned = true;
      this.coalitionAllies.slice(0, 2).forEach((cid, i) => {
        this._spawnShip({ uid: `coalition_${i}`, classId: cid, name: `ALLY ${SHIP_CLASSES[cid].name.split(' ')[0]}`, spec: SHIP_CLASSES[cid] }, 'ally', i, 2);
      });
      this.audio.playWarp();
    }

    const maxSpawn = this.mode === 'duel' ? 1 : MAX_ACTIVE_PER_SIDE;
    const aliveAllies = this.ships.filter((s) => s.team === 'ally' && s.alive);
    const aliveEnemies = this.ships.filter((s) => s.team === 'enemy' && s.alive);

    if (!this.finished) {
      if (aliveAllies.length < maxSpawn && this.allyReserves.length > 0) {
        const ns = this._spawnShip(this.allyReserves.shift(), 'ally', aliveAllies.length, maxSpawn);
        if (!this.ships.find((x) => x.uid === this.playerShipId && x.alive)) this.playerShipId = ns.uid;
        this.audio.playWarp();
      }
      if (aliveEnemies.length < maxSpawn && this.enemyReserves.length > 0) {
        this._spawnShip(this.enemyReserves.shift(), 'enemy', aliveEnemies.length, maxSpawn);
        this.audio.playWarp();
      }
      if (!this.ships.find((x) => x.uid === this.playerShipId && x.alive) && aliveAllies.length > 0) {
        this.playerShipId = aliveAllies[0].uid;
      }

      const bossAlive = this.boss && this.boss.hull > 0;
      if (aliveAllies.length === 0 && this.allyReserves.length === 0) this._endBattle('defeat');
      else if (this.isFinalBoss && !bossAlive && aliveEnemies.length === 0 && this.enemyReserves.length === 0) this._endBattle('victory');
      else if (!this.isFinalBoss && aliveEnemies.length === 0 && this.enemyReserves.length === 0) this._endBattle('victory');
    } else {
      this.finishTimer -= clampedDt;
      if (this.finishTimer <= 0 && this.onComplete) {
        const cb = this.onComplete;
        this.onComplete = null;
        this.active = false;
        cb(this._buildResult());
      }
    }

    this._updateCamera(clampedDt);
    this._hudTimer -= clampedDt;
    if (this._hudTimer <= 0 && this.onHudUpdate) {
      this._hudTimer = 0.08;
      this.onHudUpdate(this.getHUDState());
    }
  }

  _updatePlayerControls(s, dt) {
    const up = this.input.isDown('KeyW', 'ArrowUp');
    const down = this.input.isDown('KeyS', 'ArrowDown');
    const left = this.input.isDown('KeyA', 'ArrowLeft');
    const right = this.input.isDown('KeyD', 'ArrowRight');
    const fire1 = this.input.isDown('Space', 'KeyJ') || this.input.mouseDownLeft;
    const fire2 = this.input.isDown('ShiftLeft', 'ShiftRight', 'KeyK') || this.input.mouseDownRight;

    s.thrusting = up ? 1 : 0;
    s.braking = down ? 1 : 0;
    s.turnDir = (right ? 1 : 0) - (left ? 1 : 0);

    if (this.settings.mouseAim && !left && !right && this.input.mouseDownLeft && !this._isMouseOverUI()) {
      const worldMx = this.camX + (this.input.mouseX - this.renderer.width / 2) / this.zoom;
      const worldMy = this.camY + (this.input.mouseY - this.renderer.height / 2) / this.zoom;
      const diff = wrapAngle(Math.atan2(worldMy - s.y, worldMx - s.x) - s.heading);
      if (Math.abs(diff) > 0.08) s.turnDir = clamp(diff * 3.0, -1, 1);
    }

    if (fire1) tryFirePrimary(this, s);
    else if (s.activeShardId) { this._detonateShard(s.activeShardId); s.activeShardId = null; }
    if (fire2) tryFireSpecial(this, s);
  }

  _isMouseOverUI() {
    if (typeof document === 'undefined') return false;
    const el = document.elementFromPoint(this.input.mouseX, this.input.mouseY);
    return el && el.closest('button, .hud-panel, .order-bar');
  }

  _integrateShip(s, dt) {
    s.heading = wrapAngle(s.heading + s.turnDir * s.spec.turnRate * dt);
    const fx = Math.cos(s.heading);
    const fy = Math.sin(s.heading);

    if (s.thrusting > 0) {
      s.vx += fx * s.spec.thrust * s.thrusting * dt;
      s.vy += fy * s.spec.thrust * s.thrusting * dt;
    }

    // Lateral RCS reaction-control puff jets when turning or braking!
    if ((Math.abs(s.turnDir) > 0.25 || s.braking > 0) && Math.random() < 0.35) {
      const perp = s.heading + (s.turnDir >= 0 ? -Math.PI / 2 : Math.PI / 2);
      this.particles.push({
        x: s.x + fx * (s.spec.radius * 0.65),
        y: s.y + fy * (s.spec.radius * 0.65),
        vx: Math.cos(perp) * 110 + (Math.random() - 0.5) * 20,
        vy: Math.sin(perp) * 110 + (Math.random() - 0.5) * 20,
        life: 0.16, maxLife: 0.16, size: 3.4, r: 215, g: 235, b: 255, additive: true,
      });
    }

    if (s.braking > 0) { s.vx *= Math.pow(0.18, dt); s.vy *= Math.pow(0.18, dt); }
    s.vx *= Math.pow(0.84, dt);
    s.vy *= Math.pow(0.84, dt);

    if (this.planet && !this.isFinalBoss) {
      const gx = this.planet.x - s.x;
      const gy = this.planet.y - s.y;
      const gd = Math.hypot(gx, gy);
      if (gd > 85) {
        const pull = this.planet.gravity / (gd * gd + 2500);
        s.vx += (gx / gd) * pull * dt;
        s.vy += (gy / gd) * pull * dt;
      }
    }

    const maxSpd = s.spec.maxSpeed * (s.speedMult || 1);
    const spd = Math.hypot(s.vx, s.vy);
    if (spd > maxSpd) { s.vx = (s.vx / spd) * maxSpd; s.vy = (s.vy / spd) * maxSpd; }

    s.x += s.vx * dt;
    s.y += s.vy * dt;

    if (Math.abs(s.x) > ARENA_HALF_W) { s.x = Math.sign(s.x) * ARENA_HALF_W; s.vx *= -0.5; }
    if (Math.abs(s.y) > ARENA_HALF_H) { s.y = Math.sign(s.y) * ARENA_HALF_H; s.vy *= -0.5; }

    const cRad = this.boss ? this.boss.radius : (this.planet?.radius * 0.78 || 0);
    if (cRad > 0) {
      const cd = Math.hypot(s.x, s.y);
      const minD = cRad + s.spec.radius;
      if (cd < minD && cd > 0.01) {
        const nx = s.x / cd; const ny = s.y / cd;
        s.x = nx * minD; s.y = ny * minD;
        const vn = s.vx * nx + s.vy * ny;
        if (vn < 0) { s.vx -= 1.6 * vn * nx; s.vy -= 1.6 * vn * ny; }
        if (this.boss) this._damageShip(s, 14 * dt + 2, s.x, s.y, null);
      }
    }

    if (s.hull < s.maxHull * 0.4 && Math.random() < dt * 11) {
      this.particles.push({
        x: s.x + (Math.random() - 0.5) * s.spec.radius,
        y: s.y + (Math.random() - 0.5) * s.spec.radius,
        vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40,
        life: 0.48, maxLife: 0.48, size: 7 + Math.random() * 5,
        r: Math.random() > 0.45 ? 245 : 95, g: Math.random() > 0.45 ? 115 : 95, b: 48, additive: false,
      });
    }
  }

  _resolveShipAndAsteroidCollisions() {
    // Ship-to-ship impulse collisions with ramming scrape sparks
    for (let i = 0; i < this.ships.length; i++) {
      const a = this.ships[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < this.ships.length; j++) {
        const b = this.ships[j];
        if (!b.alive) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minD = a.spec.radius + b.spec.radius;
        const dSq = dx * dx + dy * dy;
        if (dSq > 0.01 && dSq < minD * minD) {
          const d = Math.sqrt(dSq);
          const nx = dx / d;
          const ny = dy / d;
          const overlap = minD - d;
          const totalM = a.spec.mass + b.spec.mass;
          a.x -= nx * overlap * (b.spec.mass / totalM);
          a.y -= ny * overlap * (b.spec.mass / totalM);
          b.x += nx * overlap * (a.spec.mass / totalM);
          b.y += ny * overlap * (a.spec.mass / totalM);
          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const velAlongN = rvx * nx + rvy * ny;
          if (velAlongN < 0) {
            const jImp = -(1 + 0.55) * velAlongN / (1 / a.spec.mass + 1 / b.spec.mass);
            a.vx -= (jImp / a.spec.mass) * nx;
            a.vy -= (jImp / a.spec.mass) * ny;
            b.vx += (jImp / b.spec.mass) * nx;
            b.vy += (jImp / b.spec.mass) * ny;
            const ramSpd = Math.abs(velAlongN);
            if (ramSpd > 75 && a.team !== b.team) {
              const cx = (a.x + b.x) / 2;
              const cy = (a.y + b.y) / 2;
              this._spawnSparks(cx, cy, 8, 255, 195, 110);
              this._damageShip(a, Math.min(18, ramSpd * 0.05 * (b.spec.mass / a.spec.mass)), cx, cy, b);
              this._damageShip(b, Math.min(18, ramSpd * 0.05 * (a.spec.mass / b.spec.mass)), cx, cy, a);
            }
          }
        }
      }
      // Ship-to-asteroid bounce
      for (const ast of this.asteroids) {
        const dx = a.x - ast.x;
        const dy = a.y - ast.y;
        const minD = a.spec.radius + ast.r;
        const dSq = dx * dx + dy * dy;
        if (dSq > 0.01 && dSq < minD * minD) {
          const d = Math.sqrt(dSq);
          const nx = dx / d; const ny = dy / d;
          const overlap = minD - d;
          a.x += nx * overlap * 0.7; a.y += ny * overlap * 0.7;
          ast.x -= nx * overlap * 0.3; ast.y -= ny * overlap * 0.3;
          const relV = (a.vx - ast.vx) * nx + (a.vy - ast.vy) * ny;
          if (relV < 0) {
            a.vx -= 1.45 * relV * nx; a.vy -= 1.45 * relV * ny;
            ast.vx += 0.55 * relV * nx; ast.vy += 0.55 * relV * ny;
            if (Math.abs(relV) > 100) this._damageShip(a, 5, ast.x + nx * ast.r, ast.y + ny * ast.r, null);
          }
        }
      }
    }
  }

  _updateBoss(dt) {
    if (!this.boss || this.boss.hull <= 0) return;
    this.boss.turretAngle += dt * 0.52;
    this.boss.flash = Math.max(0, this.boss.flash - dt * 4);
    this.boss.pulseCd -= dt;
    if (this.boss.pulseCd <= 0) {
      this.boss.pulseCd = 4.6;
      const count = 8 + this.boss.pylons.filter((p) => p.hp > 0).length;
      for (let i = 0; i < count; i++) {
        const a = this.boss.turretAngle + (i / count) * Math.PI * 2;
        this._spawnProjectile({ kind: 'fusion', x: Math.cos(a) * (this.boss.radius + 8), y: Math.sin(a) * (this.boss.radius + 8), vx: Math.cos(a) * 320, vy: Math.sin(a) * 320, damage: 18, team: 'enemy', ownerId: 'boss', life: 2.3, color: '#ff6e38', radius: 8 });
      }
      this.rings.push({ x: 0, y: 0, r: 80, maxR: 260, speed: 290, color: '255,100,46', alpha: 0.85, lethal: true, team: 'enemy', ownerId: 'boss', damage: 22, hitSet: new Set() });
      this.audio.playWeapon('ring', 0);
    }
  }

  _damageBoss(amt, hx, hy) {
    if (!this.boss || this.boss.hull <= 0) return;
    const activePylons = this.boss.pylons.filter((p) => p.hp > 0);
    const dmgScale = activePylons.length > 0 ? 0.5 : 1.0; // destroying pylons drops inner shield mitigation!
    this.boss.hull = Math.max(0, this.boss.hull - amt * dmgScale);
    this.boss.flash = 1.0;
    this._spawnSparks(hx, hy, 10, 255, 160, 70);
    this.audio.playHit(activePylons.length > 0, amt >= 20, 0);
    if (this.boss.hull <= 0) {
      this.audio.playExplosion(2.2, 0);
      this.shake = 22; this.hitStop = 0.08;
      this.rings.push({ x: 0, y: 0, r: 20, maxR: 540, speed: 460, color: '255,155,68', alpha: 1, lethal: false });
      this._spawnSparks(0, 0, 95, 255, 180, 90);
    }
  }

  _updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.life <= 0) {
        if (p.kind === 'shard') this._detonateShard(p.id);
        else this.projectiles.splice(i, 1);
        continue;
      }

      if (p.turnRate) {
        let best = null; let bd = Infinity;
        for (const s of this.ships) {
          if (s.team !== p.team && s.alive && !s.cloaked) {
            if (s.missileDodge > 0 && p.kind === 'missile' && Math.sin(this.time * 9 + s.x) > (1 - s.missileDodge)) continue;
            const d = distSq(p.x, p.y, s.x, s.y);
            if (d < bd) { bd = d; best = s; }
          }
        }
        if (p.team === 'ally' && this.boss && this.boss.hull > 0) {
          const d = distSq(p.x, p.y, 0, 0);
          if (d < bd) best = { x: 0, y: 0 };
        }
        if (best) {
          const curA = Math.atan2(p.vy, p.vx);
          const wantA = Math.atan2(best.y - p.y, best.x - p.x);
          const na = curA + clamp(wrapAngle(wantA - curA), -p.turnRate * dt, p.turnRate * dt);
          const spd = p.speed || Math.hypot(p.vx, p.vy);
          p.vx = Math.cos(na) * spd; p.vy = Math.sin(na) * spd;
        }
      }

      if (this.planet && !this.isFinalBoss) {
        const gd = Math.hypot(p.x, p.y);
        if (gd > 90 && gd < 650) {
          const pull = (this.planet.gravity * 0.45) / (gd * gd + 4000);
          p.vx -= (p.x / gd) * pull * dt; p.vy -= (p.y / gd) * pull * dt;
        }
      }

      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.kind === 'chakram') p.angle += dt * 16;

      if (p.kind === 'missile' && Math.random() < 0.72) {
        this.particles.push({ x: p.x, y: p.y, vx: (Math.random() - 0.5) * 20, vy: (Math.random() - 0.5) * 20, life: 0.36, maxLife: 0.36, size: 4.5, r: 225, g: 205, b: 175, additive: false });
      } else if ((p.kind === 'fusion' || p.kind === 'hellbore') && Math.random() < 0.65) {
        this.particles.push({ x: p.x, y: p.y, vx: (Math.random() - 0.5) * 25, vy: (Math.random() - 0.5) * 25, life: 0.22, maxLife: 0.22, size: 5.5, r: p.kind === 'hellbore' ? 255 : 90, g: p.kind === 'hellbore' ? 205 : 255, b: p.kind === 'hellbore' ? 110 : 200, additive: true });
      }

      if (this.boss && this.boss.hull > 0 && p.team === 'ally') {
        let hitPylon = false;
        for (const py of this.boss.pylons) {
          if (py.hp <= 0) continue;
          const pa = this.boss.turretAngle + py.angle;
          const px = Math.cos(pa) * (this.boss.radius * 1.18);
          const pyy = Math.sin(pa) * (this.boss.radius * 1.18);
          if (distSq(p.x, p.y, px, pyy) < (18 + p.radius) ** 2) {
            py.hp -= p.damage;
            this._spawnSparks(px, pyy, 12, 255, 175, 80);
            if (py.hp <= 0) this.audio.playExplosion(1.1, 0);
            this.projectiles.splice(i, 1);
            hitPylon = true;
            break;
          }
        }
        if (hitPylon) continue;
        if (distSq(p.x, p.y, 0, 0) < (this.boss.radius + p.radius) ** 2) {
          this._damageBoss(p.damage, p.x, p.y);
          this.projectiles.splice(i, 1);
          continue;
        }
      } else if (this.planet && !this.isFinalBoss && Math.hypot(p.x, p.y) < this.planet.radius * 0.78) {
        this._spawnSparks(p.x, p.y, 6, 220, 190, 150);
        this.projectiles.splice(i, 1);
        continue;
      }

      let hit = false;
      for (let aIdx = this.asteroids.length - 1; aIdx >= 0; aIdx--) {
        const a = this.asteroids[aIdx];
        if (distSq(p.x, p.y, a.x, a.y) < (a.r + p.radius) ** 2) {
          a.hp -= p.damage || 10;
          this._spawnSparks(p.x, p.y, 7, 190, 180, 165);
          if (a.hp <= 0) {
            this._spawnSparks(a.x, a.y, 18, 220, 190, 150);
            this.audio.playExplosion(0.6, this._panForX(a.x));
            this.asteroids.splice(aIdx, 1);
          }
          this.projectiles.splice(i, 1);
          hit = true;
          break;
        }
      }
      if (hit) continue;

      for (let fIdx = this.fighters.length - 1; fIdx >= 0; fIdx--) {
        const f = this.fighters[fIdx];
        if (f.team !== p.team && distSq(p.x, p.y, f.x, f.y) < (12 + p.radius) ** 2) {
          f.hp -= p.damage || 10;
          this._spawnSparks(f.x, f.y, 6, 120, 240, 200);
          this.projectiles.splice(i, 1);
          hit = true;
          break;
        }
      }
      if (hit) continue;

      for (const s of this.ships) {
        if (!s.alive || s.team === p.team) continue;
        if (distSq(p.x, p.y, s.x, s.y) < (s.spec.radius + p.radius) ** 2) {
          const attacker = this.ships.find((x) => x.uid === p.ownerId) || null;
          if (p.kind === 'dogi') {
            s.energy = Math.max(0, s.energy - p.drain);
            s.shieldPulse = 0.85;
            this._spawnSparks(p.x, p.y, 10, 140, 235, 255);
            this.audio.playHit(true, false, this._panForX(p.x));
          } else {
            this._damageShip(s, p.damage, p.x, p.y, attacker);
          }
          this.projectiles.splice(i, 1);
          break;
        }
      }
    }
  }

  _updateFighters(dt) {
    for (let i = this.fighters.length - 1; i >= 0; i--) {
      const f = this.fighters[i];
      if (f.hp <= 0) {
        this._spawnSparks(f.x, f.y, 8, 120, 255, 195);
        this.fighters.splice(i, 1);
        continue;
      }
      const carrier = this.ships.find((s) => s.uid === f.ownerId && s.alive);
      if (f.ammo <= 0 || !carrier) f.returning = true;
      if (f.returning && carrier) {
        // Physically fly back & dock inside carrier bay to rearm!
        const wantA = Math.atan2(carrier.y - f.y, carrier.x - f.x);
        f.heading += clamp(wrapAngle(wantA - f.heading), -5.6 * dt, 5.6 * dt);
        f.vx += Math.cos(f.heading) * 480 * dt;
        f.vy += Math.sin(f.heading) * 480 * dt;
        if (distSq(f.x, f.y, carrier.x, carrier.y) < (carrier.spec.radius + 14) ** 2) {
          carrier.energy = Math.min(carrier.maxEnergy, carrier.energy + 10);
          this.fighters.splice(i, 1);
          continue;
        }
      } else {
        const target = this._nearestEnemy({ team: f.team, x: f.x, y: f.y });
        if (target) {
          const wantA = Math.atan2(target.y - f.y, target.x - f.x);
          f.heading += clamp(wrapAngle(wantA - f.heading), -5.2 * dt, 5.2 * dt);
          f.vx += Math.cos(f.heading) * 440 * dt;
          f.vy += Math.sin(f.heading) * 440 * dt;
          f.fireCd -= dt;
          if (f.fireCd <= 0 && distSq(f.x, f.y, target.x, target.y) < 210 * 210) {
            f.fireCd = 0.65;
            f.ammo--;
            this.beams.push({ x1: f.x, y1: f.y, x2: target.x, y2: target.y, life: 0.08, maxLife: 0.08, color: f.color });
            this._damageShip(target, 3.5, target.x, target.y, carrier || null);
          }
        }
      }
      const spd = Math.hypot(f.vx, f.vy);
      if (spd > 350) { f.vx = (f.vx / spd) * 350; f.vy = (f.vy / spd) * 350; }
      f.x += f.vx * dt; f.y += f.vy * dt;
    }
  }

  _updateAsteroids(dt) {
    for (const a of this.asteroids) {
      a.x += a.vx * dt; a.y += a.vy * dt; a.rot += a.rotSpeed * dt;
      if (Math.abs(a.x) > ARENA_HALF_W - 60) a.vx *= -1;
      if (Math.abs(a.y) > ARENA_HALF_H - 60) a.vy *= -1;
    }
  }

  _updateRings(dt) {
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.r += r.speed * dt;
      r.alpha = Math.max(0, 1 - r.r / r.maxR);
      if (r.lethal) {
        for (const s of this.ships) {
          if (!s.alive || s.team === r.team || r.hitSet.has(s.uid)) continue;
          if (Math.abs(Math.hypot(s.x - r.x, s.y - r.y) - r.r) < s.spec.radius + 16) {
            r.hitSet.add(s.uid);
            this._damageShip(s, r.damage, s.x, s.y, this.ships.find((x) => x.uid === r.ownerId) || null);
          }
        }
        for (let p = this.projectiles.length - 1; p >= 0; p--) {
          const pr = this.projectiles[p];
          if (pr.team !== r.team && Math.hypot(pr.x - r.x, pr.y - r.y) < r.r + 12) this.projectiles.splice(p, 1);
        }
      }
      if (r.r >= r.maxR) this.rings.splice(i, 1);
    }
  }

  _updateBeams(dt) {
    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].life -= dt;
      if (this.beams[i].life <= 0) this.beams.splice(i, 1);
    }
  }

  _updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.96; p.vy *= 0.96;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  _updateDebris(dt) {
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.life -= dt;
      d.x += d.vx * dt; d.y += d.vy * dt; d.rot += d.vRot * dt;
      if (d.life <= 0) this.debris.splice(i, 1);
    }
  }

  _updateHalvesAndCallouts(dt) {
    for (let i = this.hullHalves.length - 1; i >= 0; i--) {
      const h = this.hullHalves[i];
      h.life -= dt;
      h.x += h.vx * dt; h.y += h.vy * dt; h.rot += h.vRot * dt;
      if (h.life <= 0) this.hullHalves.splice(i, 1);
    }
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.life -= dt; c.y -= 32 * dt;
      if (c.life <= 0) this.callouts.splice(i, 1);
    }
  }

  _damageShip(s, amt, hx, hy, attacker) {
    if (!s.alive) return;
    const pan = this._panForX(hx);
    if (s.shieldActive > 0) {
      s.shieldPulse = 1.0;
      this._spawnSparks(hx, hy, 8, 120, 220, 255);
      this.audio.playHit(true, false, pan);
      return;
    }
    const rounded = Math.max(1, Math.round(amt));
    s.hull -= amt;
    s.crew = Math.max(0, Math.round(s.maxCrew * Math.max(0, s.hull / s.maxHull)));
    s.damageFlash = 0.85;
    if (this.settings.dmgNumbers && amt >= 5) {
      this.callouts.push({ x: hx + (Math.random() - 0.5) * 14, y: hy - 12, text: `-${rounded}`, color: s.team === 'ally' ? '#ff9c86' : '#f4d18c', life: 0.65 });
    }
    this._spawnSparks(hx, hy, amt >= 18 ? 14 : 6, 255, 165, 78);
    this.audio.playHit(false, amt >= 18, pan);
    if (s.uid === this.playerShipId && this.settings.shake) this.shake = Math.max(this.shake, Math.min(8, amt * 0.25));

    if (s.hull <= 0) {
      // Pkunk Spiritual Rebirth chance!
      if (s.classId === 'pkunk' && !s.rebornUsed && Math.random() < 0.55) {
        s.rebornUsed = true;
        s.hull = Math.round(s.maxHull * 0.55);
        s.crew = Math.round(s.maxCrew * 0.55);
        this.rings.push({ x: s.x, y: s.y, r: 8, maxR: 130, speed: 300, color: '115,255,165', alpha: 1, lethal: false });
        this.callouts.push({ x: s.x, y: s.y - 26, text: 'REBORN!', color: '#8af5b2', life: 1.1 });
        this.audio.playWarp();
        return;
      }

      s.hull = 0; s.alive = false;
      spawnShipHalves(this, s);
      if (s.team === 'enemy') {
        this.totalKills++;
        if (attacker) { attacker.kills++; attacker.xp += 120; }
      }
      this.audio.playExplosion(s.spec.radius / 26, pan);
      this.hitStop = 0.055;
      if (this.settings.shake) this.shake = Math.max(this.shake, 16);
      this.rings.push({ x: s.x, y: s.y, r: 10, maxR: s.spec.radius * 5.2, speed: 390, color: '255,148,58', alpha: 1.0, lethal: false });
      this._spawnSparks(s.x, s.y, 44, 255, 175, 80);
      for (let i = 0; i < 10; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 40 + Math.random() * 140;
        this.debris.push({ x: s.x, y: s.y, vx: s.vx * 0.3 + Math.cos(a) * spd, vy: s.vy * 0.3 + Math.sin(a) * spd, rot: Math.random() * Math.PI * 2, vRot: (Math.random() - 0.5) * 6, size: 5 + Math.random() * 10, life: 2.2 + Math.random() * 1.4 });
      }
    }
  }

  _spawnSparks(x, y, count, r, g, b) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 50 + Math.random() * 240;
      this.particles.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, life: 0.25 + Math.random() * 0.38, maxLife: 0.65, size: 2.2 + Math.random() * 3.8, r, g, b, additive: true });
    }
  }

  _endBattle(outcome) {
    this.finished = true; this.outcome = outcome;
    this.finishTimer = outcome === 'retreat' ? 0.45 : 1.7;
    if (outcome === 'victory') { this.slowMo = 0.42; this.audio.setMood('victory'); }
    else if (outcome === 'defeat') { this.slowMo = 0.45; this.audio.setMood('gameover'); }
  }

  _buildResult() {
    const aliveAllies = this.ships.filter((s) => s.team === 'ally' && s.alive);
    const survivors = [
      ...aliveAllies.map((s) => ({ uid: s.uid, hull: Math.round(s.hull), crew: s.crew, xp: s.xp, kills: s.kills })),
      ...this.allyReserves.map((r) => ({ uid: r.uid, hull: r.hull, crew: r.crew, xp: r.xp || 0, kills: r.kills || 0 })),
    ];
    const destroyedUids = this.ships.filter((s) => s.team === 'ally' && !s.alive).map((s) => s.uid);
    const salvageRU = this.outcome === 'victory' ? 180 + this.totalKills * 165 : this.outcome === 'retreat' ? this.totalKills * 80 : 0;
    return { outcome: this.outcome, survivors, destroyedUids, kills: this.totalKills, salvageRU, isSkirmish: this.isSkirmish, isFinalBoss: this.isFinalBoss };
  }

  _updateCamera(dt) {
    const p = this.ships.find((s) => s.uid === this.playerShipId && s.alive);
    const foes = this.ships.filter((s) => s.team === 'enemy' && s.alive);
    let tx = 0; let ty = 0;
    let targetZoom = this.mode === 'duel' ? 0.85 : 0.72;
    if (p) {
      let nearest = foes[0] || (this.boss && this.boss.hull > 0 ? this.boss : null);
      let bd = Infinity;
      for (const f of foes) { const d = distSq(p.x, p.y, f.x, f.y); if (d < bd) { bd = d; nearest = f; } }
      if (nearest) {
        tx = p.x * 0.65 + nearest.x * 0.35 + p.vx * 0.22;
        ty = p.y * 0.65 + nearest.y * 0.35 + p.vy * 0.22;
        targetZoom = clamp(980 / (Math.hypot(p.x - nearest.x, p.y - nearest.y) + 520), 0.44, 0.96);
      } else { tx = p.x + p.vx * 0.25; ty = p.y + p.vy * 0.25; }
    }
    this.camX += (tx - this.camX) * Math.min(1, dt * 4.5);
    this.camY += (ty - this.camY) * Math.min(1, dt * 4.5);
    this.zoom += (clamp(targetZoom * this.userZoomBias, 0.36, 1.35) - this.zoom) * Math.min(1, dt * 2.5);
  }

  getHUDState() {
    const p = this.ships.find((s) => s.uid === this.playerShipId);
    const allies = this.ships.filter((s) => s.team === 'ally');
    const enemies = this.ships.filter((s) => s.team === 'enemy' && s.alive);
    return {
      player: p ? { uid: p.uid, name: `${p.name} [${p.rankCode}]`, className: p.spec.name, hull: Math.round(p.hull), maxHull: p.maxHull, energy: Math.round(p.energy), maxEnergy: p.maxEnergy, crew: p.crew, maxCrew: p.maxCrew, primaryName: p.spec.primaryName, specialName: p.spec.specialName } : null,
      allies: allies.map((s) => ({ uid: s.uid, name: s.name, classId: s.classId, hullPct: Math.round((s.hull / s.maxHull) * 100), alive: s.alive, active: s.uid === this.playerShipId })),
      enemyAlive: enemies.length + this.enemyReserves.length,
      allyReserves: this.allyReserves.length,
      order: this.order,
      paused: this.paused,
      retreatSpool: this.retreatSpool,
      boss: this.boss ? { hull: Math.round(this.boss.hull), maxHull: this.boss.maxHull, pylons: this.boss.pylons.filter((x) => x.hp > 0).length } : null,
      enemyLabel: this.enemyFactionName,
      outcome: this.outcome,
    };
  }

  render() {
    if (!this.active) return;
    const r = this.renderer;
    const w = r.width;
    const h = r.height;
    const sxOff = (Math.random() - 0.5) * this.shake;
    const syOff = (Math.random() - 0.5) * this.shake;
    const toScreen = (wx, wy) => ({ x: (wx - this.camX) * this.zoom + w / 2 + sxOff, y: (wy - this.camY) * this.zoom + h / 2 + syOff });

    r.drawBackground(this.camX * 0.4, this.camY * 0.4, this.time, 0, this.starTint);
    r.clearFX();
    const ctx = r.fx;

    if (this.planet && !this.isFinalBoss) {
      const pc = toScreen(this.planet.x, this.planet.y);
      r.drawCelestial({ x: pc.x, y: pc.y, radius: this.planet.radius * this.zoom, kind: this.planet.kind, baseColor: this.planet.baseColor, landColor: this.planet.landColor, atmoColor: this.planet.atmoColor, lightDir: [0.68, 0.42, 0.56], time: this.time, rings: this.planet.rings });
    }

    const lights = [];
    for (const p of this.projectiles) {
      if (lights.length >= 6) break;
      if (['fusion', 'hellbore', 'missile', 'chakram'].includes(p.kind)) {
        lights.push({ x: p.x, y: p.y, radius: p.kind === 'fusion' ? 320 : 220, intensity: p.kind === 'fusion' ? 1.8 : 1.25, r: p.kind === 'fusion' ? 0.36 : 1.0, g: p.kind === 'fusion' ? 1.0 : 0.62, b: p.kind === 'fusion' ? 0.78 : 0.28 });
      }
    }
    for (const rg of this.rings) {
      if (lights.length >= 8) break;
      if (rg.lethal || rg.maxR > 100) lights.push({ x: rg.x, y: rg.y, radius: rg.maxR * 1.4, intensity: rg.alpha * 2.2, r: 1.0, g: 0.56, b: 0.24 });
    }

    // 1. Draw WebGL2 volumetric plasma thruster cones STRICTLY UNDERNEATH ship hulls!
    for (const s of this.ships) {
      if (!s.alive || s.cloaked) continue;
      const sc = toScreen(s.x, s.y);
      const isBurn = s.thrusting > 0;
      const baseLen = (isBurn ? 50 : 18) * (s.spec.renderSize / 108) * this.zoom;
      const a = s.heading + Math.PI / 2;
      const ca = Math.cos(a); const sa = Math.sin(a);
      const scHull = (s.spec.renderSize / 108) * this.zoom;
      for (const eo of s.spec.engineOffsets) {
        const nx = sc.x + (eo.x * scHull) * ca - (eo.y * scHull) * sa;
        const ny = sc.y + (eo.x * scHull) * sa + (eo.y * scHull) * ca;
        r.drawPlume({ sx: nx, sy: ny, angle: s.heading + Math.PI, length: baseLen, width: eo.size * 2.2 * this.zoom, color: eo.color, intensity: isBurn ? 1.0 : 0.45, time: this.time });
      }
    }

    // 2. Bespoke normal-mapped Sa-Matra Citadel boss + destructible outer Shield Pylons
    if (this.boss && this.boss.hull > 0) {
      const bc = toScreen(0, 0);
      r.drawShip({ classId: 'samatra', sx: bc.x, sy: bc.y, worldX: 0, worldY: 0, size: this.boss.radius * 2.4 * this.zoom, heading: this.boss.turretAngle * 0.25, sunDir: [0.72, -0.45], damageFlash: this.boss.flash, shieldPulse: this.boss.pylons.some((p) => p.hp > 0) ? 0.5 : 0, shieldColor: [1.0, 0.45, 0.25], lights, time: this.time });
      for (const py of this.boss.pylons) {
        if (py.hp <= 0) continue;
        const pa = this.boss.turretAngle + py.angle;
        const pc = toScreen(Math.cos(pa) * (this.boss.radius * 1.18), Math.sin(pa) * (this.boss.radius * 1.18));
        ctx.fillStyle = '#332928'; ctx.strokeStyle = '#ff9852'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(pc.x, pc.y, 13 * this.zoom, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }

    // 3. Normal-mapped ships via WebGL2
    for (const s of this.ships) {
      if (!s.alive) continue;
      const sc = toScreen(s.x, s.y);
      r.drawShip({
        classId: s.classId, sx: sc.x, sy: sc.y, worldX: s.x, worldY: s.y,
        size: s.spec.renderSize * this.zoom, heading: s.heading,
        sunDir: [0.72, -0.48], damageFlash: s.damageFlash,
        shieldPulse: s.shieldActive > 0 ? 0.95 : s.shieldPulse,
        shieldColor: s.team === 'ally' ? [0.42, 0.85, 1.0] : [1.0, 0.45, 0.28],
        alpha: s.cloaked ? (s.team === 'ally' ? 0.28 : 0.08) : s.warpAlpha,
        lights, time: this.time,
      });
    }

    // FX Overlay Layer
    const tl = toScreen(-ARENA_HALF_W, -ARENA_HALF_H);
    ctx.strokeStyle = 'rgba(130,175,210,0.12)'; ctx.lineWidth = 1.5;
    ctx.strokeRect(tl.x, tl.y, ARENA_HALF_W * 2 * this.zoom, ARENA_HALF_H * 2 * this.zoom);

    // Baked cratered asteroids
    for (const a of this.asteroids) {
      const sc = toScreen(a.x, a.y);
      ctx.save(); ctx.translate(sc.x, sc.y); ctx.rotate(a.rot);
      if (a.sprite) { const sz = a.sprite.width * this.zoom; ctx.drawImage(a.sprite, -sz / 2, -sz / 2, sz, sz); }
      ctx.restore();
    }

    // Hull-split breakup halves & jagged debris
    drawHullHalves(ctx, this, toScreen);
    for (const d of this.debris) {
      const sc = toScreen(d.x, d.y);
      ctx.save(); ctx.globalAlpha = Math.min(1, d.life * 0.72); ctx.translate(sc.x, sc.y); ctx.rotate(d.rot);
      const sz = d.size * this.zoom;
      ctx.fillStyle = '#484d54'; ctx.strokeStyle = d.life > 1.8 ? 'rgba(255,148,58,0.85)' : 'rgba(195,205,218,0.35)';
      ctx.beginPath(); ctx.moveTo(-sz * 0.6, -sz * 0.25); ctx.lineTo(sz * 0.45, -sz * 0.35); ctx.lineTo(sz * 0.6, sz * 0.2); ctx.lineTo(-sz * 0.2, sz * 0.38); ctx.closePath();
      ctx.fill(); ctx.stroke(); ctx.restore();
    }

    // Diegetic ship rings, Orz turret, Chmmr ZapSats, retreat spool ring & overhead micro-bars
    for (const s of this.ships) {
      if (!s.alive || (s.cloaked && s.team === 'enemy')) continue;
      const sc = toScreen(s.x, s.y);
      const rad = s.spec.radius * this.zoom + 9;
      ctx.save();
      if (s.uid === this.playerShipId) {
        ctx.strokeStyle = 'rgba(86, 184, 214, 0.58)'; ctx.lineWidth = 1.6; ctx.setLineDash([7, 5]);
        ctx.beginPath(); ctx.arc(sc.x, sc.y, rad, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
        if (this.retreatSpool > 0) {
          ctx.strokeStyle = '#e5a13b'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(sc.x, sc.y, rad + 12, -Math.PI / 2, -Math.PI / 2 + (1 - this.retreatSpool / 2.8) * Math.PI * 2); ctx.stroke();
        }
      }
      if (s.uid === this.focusTargetId) {
        ctx.strokeStyle = '#e5a13b'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(sc.x, sc.y, rad + 8, 0, Math.PI * 2); ctx.stroke();
      }
      if (s.classId === 'chmmr') {
        for (let k = 0; k < 3; k++) {
          const za = s.zapsatAngle + (k / 3) * Math.PI * 2;
          ctx.fillStyle = '#9ee8ff';
          ctx.beginPath(); ctx.arc(sc.x + Math.cos(za) * 52 * this.zoom, sc.y + Math.sin(za) * 52 * this.zoom, 4 * this.zoom, 0, Math.PI * 2); ctx.fill();
        }
      }
      if (s.classId === 'orz') {
        ctx.strokeStyle = '#ffad5e'; ctx.lineWidth = 3 * this.zoom;
        ctx.beginPath(); ctx.moveTo(sc.x, sc.y); ctx.lineTo(sc.x + Math.cos(s.turretAngle) * 20 * this.zoom, sc.y + Math.sin(s.turretAngle) * 20 * this.zoom); ctx.stroke();
      }
      if (s.shieldActive > 0) {
        ctx.strokeStyle = 'rgba(130, 224, 255, 0.85)'; ctx.fillStyle = 'rgba(86, 184, 214, 0.14)'; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.arc(sc.x, sc.y, rad + 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      const bw = 38; const by = sc.y - rad - 11;
      ctx.fillStyle = 'rgba(6, 10, 16, 0.72)'; ctx.fillRect(sc.x - bw / 2, by, bw, 4);
      ctx.fillStyle = s.team === 'ally' ? '#56b8d6' : '#d95542';
      ctx.fillRect(sc.x - bw / 2, by, bw * Math.max(0, s.hull / s.maxHull), 4);
      ctx.restore();
    }

    // Autonomous fighters
    for (const f of this.fighters) {
      const sc = toScreen(f.x, f.y);
      ctx.save(); ctx.translate(sc.x, sc.y); ctx.rotate(f.heading + Math.PI / 2);
      const sz = 22 * this.zoom;
      if (r.fighterImg) ctx.drawImage(r.fighterImg, -sz / 2, -sz / 2, sz, sz);
      ctx.restore();
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const b of this.beams) {
      const a = toScreen(b.x1, b.y1); const c = toScreen(b.x2, b.y2);
      ctx.strokeStyle = b.color; ctx.globalAlpha = b.life / b.maxLife; ctx.lineWidth = Math.max(1.5, (b.width || 3.2) * this.zoom);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.stroke();
    }
    for (const p of this.projectiles) {
      const sc = toScreen(p.x, p.y); ctx.globalAlpha = 1;
      const rad = Math.max(2.5, p.radius * this.zoom);
      if (p.kind === 'railgun' || p.kind === 'pulse') {
        const ang = Math.atan2(p.vy, p.vx);
        ctx.strokeStyle = p.color; ctx.lineWidth = rad * 1.15; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(sc.x, sc.y); ctx.lineTo(sc.x - Math.cos(ang) * 22 * this.zoom, sc.y - Math.sin(ang) * 22 * this.zoom); ctx.stroke();
      } else if (p.kind === 'chakram') {
        ctx.save(); ctx.translate(sc.x, sc.y); ctx.rotate(p.angle); ctx.strokeStyle = '#ff9848'; ctx.lineWidth = 3 * this.zoom;
        ctx.beginPath(); ctx.arc(0, 0, rad * 1.35, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-rad * 1.7, 0); ctx.lineTo(rad * 1.7, 0); ctx.moveTo(0, -rad * 1.7); ctx.lineTo(0, rad * 1.7); ctx.stroke();
        ctx.restore();
      } else {
        const gr = ctx.createRadialGradient(sc.x, sc.y, 0.5, sc.x, sc.y, rad * 2.8);
        gr.addColorStop(0, '#fffdf5'); gr.addColorStop(0.32, p.color); gr.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(sc.x, sc.y, rad * 2.8, 0, Math.PI * 2); ctx.fill();
      }
    }
    for (const rg of this.rings) {
      const sc = toScreen(rg.x, rg.y); ctx.globalAlpha = rg.alpha;
      ctx.strokeStyle = `rgba(${rg.color}, ${rg.alpha})`;
      ctx.lineWidth = rg.lethal ? Math.max(4, 18 * this.zoom) : Math.max(2, 6 * this.zoom);
      ctx.beginPath(); ctx.arc(sc.x, sc.y, rg.r * this.zoom, 0, Math.PI * 2); ctx.stroke();
    }
    for (const p of this.particles) {
      const sc = toScreen(p.x, p.y); const t = clamp(p.life / p.maxLife, 0, 1);
      ctx.globalCompositeOperation = p.additive ? 'lighter' : 'source-over'; ctx.globalAlpha = 1;
      const rad = Math.max(2.0, p.size * (p.additive ? (1.9 - t * 0.5) : 1.7) * this.zoom);
      const gr = ctx.createRadialGradient(sc.x, sc.y, 0, sc.x, sc.y, rad);
      if (p.additive) { gr.addColorStop(0, `rgba(255,255,248,${t * 0.92})`); gr.addColorStop(0.35, `rgba(${p.r},${p.g},${p.b},${t * 0.72})`); gr.addColorStop(1, `rgba(${p.r},${p.g},${p.b},0)`); }
      else { gr.addColorStop(0, `rgba(${p.r},${p.g},${p.b},${t * 0.36})`); gr.addColorStop(1, `rgba(${p.r},${p.g},${p.b},0)`); }
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(sc.x, sc.y, rad, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // Floating damage callouts
    ctx.font = '600 11px "IBM Plex Mono", monospace'; ctx.textAlign = 'center';
    for (const c of this.callouts) {
      const sc = toScreen(c.x, c.y);
      ctx.globalAlpha = clamp(c.life * 1.6, 0, 1);
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, sc.x, sc.y);
    }
    ctx.globalAlpha = 1;

    // Tactical Pause banner
    if (this.paused) {
      ctx.fillStyle = 'rgba(4, 7, 12, 0.45)'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#e5a13b'; ctx.font = '700 28px "Rajdhani", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('TACTICAL PAUSE — [P] RESUME · CLICK ENEMY TO FOCUS FIRE', w / 2, h / 2 - 20);
    }

    // Corner radar minimap
    drawMinimap(ctx, this, w, ARENA_HALF_W, ARENA_HALF_H);
  }
}
