// Real-time Solar System exploration + integrated in-system Armada battle engine.
// Supports normal planetary navigation (star, orbiting planets & moons, derelict salvage,
// ambient courier, click-to-orbit, WASD flight) AND live 1v1 to 1000v1000 fleet battles
// directly inside the active star system coordinate space via ArmadaSim + WebGL2 instancing.

import { PLANET_ARCHETYPES } from '../data/galaxy.js';
import { getSystemById } from './GameState.js';
import { ArmadaSim } from './combat/ArmadaSim.js';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function countFleetSpec(counts, fleetArr) {
  if (counts && typeof counts === 'object') {
    let total = 0;
    for (const v of Object.values(counts)) total += Math.max(0, Number(v) || 0);
    return total;
  }
  return Array.isArray(fleetArr) ? fleetArr.length : 0;
}

function defaultZoomForScale(maxSide) {
  if (maxSide <= 1) return 0.88;
  if (maxSide <= 6) return 0.62;
  if (maxSide <= 50) return 0.44;
  if (maxSide <= 200) return 0.36;
  if (maxSide <= 500) return 0.28;
  return 0.22;
}

function rgbCss(c, alpha = 1) {
  if (!c) return `rgba(180,210,240,${alpha})`;
  const r = Math.round(clamp(c[0], 0, 1) * 255);
  const g = Math.round(clamp(c[1], 0, 1) * 255);
  const b = Math.round(clamp(c[2], 0, 1) * 255);
  return `rgba(${r},${g},${b},${alpha})`;
}

export class SystemEngine {
  constructor(renderer, audio, input) {
    this.renderer = renderer;
    this.audio = audio;
    this.input = input;

    this.time = 0;
    this.shipX = 160;
    this.shipY = 180;
    this.shipVx = 0;
    this.shipVy = 0;
    this.shipHeading = -Math.PI / 4;
    this.autoTargetPlanetId = null;
    this.hoveredPlanetId = null;
    this.planetPositions = [];
    this.wreckPos = null;
    this.onOrbitPlanet = null;
    this.onEncounter = null;
    this.onSalvageWreck = null;
    this.system = null;

    // Embedded in-system Armada simulation (1v1 up to 1000v1000)
    this.battle = new ArmadaSim();
    this.sandboxSkirmish = false;
    this.suppressAmbush = false;
    this.onBattleHudUpdate = null;
    this._battleHudTimer = 0;
    this._battleSystemScale = 1.0;
    this._battleBodyScale = 1.0;
    this._battlePlanetObstacles = [];

    // Smooth Tactical Camera (active during in-system battle)
    this.camX = 0;
    this.camY = 0;
    this.zoom = 1.0;
    this.targetZoom = 1.0;
    this.freeCam = false;
    this.shake = 0;

    // Pointer drag / tap / minimap state
    this._pointerDown = false;
    this._pointerButton = -1;
    this._pointerStartX = 0;
    this._pointerStartY = 0;
    this._pointerLastX = 0;
    this._pointerLastY = 0;
    this._pointerDragged = false;
    this._draggingMinimap = false;
    this._lastPointerCommandAt = 0;
    this._minimapRect = { x: 0, y: 0, w: 188, h: 136 };
  }

  enter(systemId, onOrbitPlanet, onEncounter, onSalvageWreck = null, opts = {}) {
    if (this.battle?.active && !opts?.preserveBattle) {
      this.endInSystemBattle();
    }
    this.system = getSystemById(systemId);
    this.onOrbitPlanet = onOrbitPlanet;
    this.onEncounter = onEncounter;
    this.onSalvageWreck = onSalvageWreck;
    this.shipX = 240;
    this.shipY = 195;
    this.shipVx = 0;
    this.shipVy = 0;
    this.shipHeading = Math.PI;
    this.autoTargetPlanetId = null;
    this.hoveredPlanetId = null;
    this.sandboxSkirmish = false;
    this.suppressAmbush = !!opts?.suppressAmbush;
    this.camX = 0;
    this.camY = 0;
    this.zoom = 1.0;
    this.targetZoom = 1.0;
    this.freeCam = false;
    this.shake = 0;
    this._draggingMinimap = false;
    this._pointerDown = false;
    this.wreckPos = {
      angle: systemId === 'sol' ? 0.35 : ((String(systemId).length * 1.9) % (Math.PI * 2)),
      r: 355,
    };
    this._computePlanetPositions(1.0);
    this.audio?.setMood?.('system');
  }

  hasActiveBattle() {
    return !!this.battle?.active;
  }

  startInSystemBattle(opts = {}) {
    if (opts.system) this.system = opts.system;
    else if (opts.systemId) this.system = getSystemById(opts.systemId);
    if (!this.system) this.system = getSystemById('sol');

    this.sandboxSkirmish = !!opts.isSkirmish;
    if (this.sandboxSkirmish) {
      this.suppressAmbush = true;
      this.autoTargetPlanetId = null;
    }

    const allyCount = countFleetSpec(opts.allyCounts, opts.allyFleet);
    const enemyCount = countFleetSpec(opts.enemyCounts, opts.enemyFleet);
    const maxSide = Math.max(allyCount, enemyCount, 1);

    const estWorldR = opts.worldRadius || (
      maxSide <= 1 ? 1150 :
      maxSide <= 6 ? 1350 :
      maxSide <= 50 ? 2250 :
      maxSide <= 200 ? 3350 :
      maxSide <= 500 ? 4500 : 5600
    );

    this._updateBattleScales(estWorldR);
    this._computePlanetPositions(this._battleSystemScale);

    const userOnComplete = opts.onComplete || null;
    const wrappedOnComplete = (res) => {
      if (this.sandboxSkirmish) this.suppressAmbush = true;
      if (this.onBattleHudUpdate) {
        const hud = this.getBattleHUD();
        if (hud) this.onBattleHudUpdate(hud);
      }
      if (userOnComplete) userOnComplete(res);
    };

    this.battle.start({
      ...opts,
      system: this.system,
      worldRadius: opts.worldRadius,
      planetPositions: this._battlePlanetObstacles,
    });
    this.battle.onComplete = wrappedOnComplete;

    // Recompute planetary scales against the simulation's authoritative worldRadius
    const worldR = this.battle.worldRadius || estWorldR;
    this._updateBattleScales(worldR);
    this._computePlanetPositions(this._battleSystemScale);

    const startZoom = defaultZoomForScale(maxSide);
    this.zoom = startZoom;
    this.targetZoom = startZoom;
    this.camX = 0;
    this.camY = 0;
    this.freeCam = false;
    this.shake = 0;
    this._battleHudTimer = 0;
    this._draggingMinimap = false;
    this._pointerDown = false;

    this.audio?.setMood?.('combat');
    if (this.onBattleHudUpdate) {
      const hud = this.getBattleHUD();
      if (hud) this.onBattleHudUpdate(hud);
    }
    return this.battle;
  }

  endInSystemBattle() {
    const wasSandbox = this.sandboxSkirmish;
    if (this.battle) {
      this.battle.active = false;
      this.battle.finished = false;
      this.battle.paused = false;
      this.battle.boss = null;
      this.battle.onComplete = null;
      this.battle.retreatSpool = 0;
    }
    if (wasSandbox) this.suppressAmbush = true;
    this.sandboxSkirmish = false;
    this.camX = 0;
    this.camY = 0;
    this.zoom = 1.0;
    this.targetZoom = 1.0;
    this.freeCam = false;
    this.shake = 0;
    this._battleSystemScale = 1.0;
    this._battleBodyScale = 1.0;
    this._draggingMinimap = false;
    this._pointerDown = false;
    this._computePlanetPositions(1.0);
    this.audio?.setMood?.('system');
  }

  _updateBattleScales(worldR) {
    // Keep planetary system grand in theater view while remaining safely inside ArmadaSim's spawn ring
    this._battleSystemScale = clamp((worldR * 0.28) / 400, 1.0, 2.6);
    this._battleBodyScale = clamp(0.85 + this._battleSystemScale * 0.24, 1.0, 1.55);
  }

  _computePlanetPositions(orbitScale = 1.0) {
    if (!this.system?.planets) {
      this.planetPositions = [];
      this._battlePlanetObstacles = [];
      return;
    }
    const list = this.system.planets;
    if (this.planetPositions.length !== list.length) {
      this.planetPositions = list.map((p) => ({ planet: p, x: 0, y: 0, ang: p.angle }));
    }
    // ArmadaSim handles the central star internally via this.starRadius, so pass planets only
    if (this._battlePlanetObstacles.length !== list.length) {
      this._battlePlanetObstacles = Array.from({ length: list.length }, () => ({ x: 0, y: 0, radius: 30 }));
    }

    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const ang = (p.angle || 0) + this.time * (0.045 / (1 + i * 0.45));
      const x = Math.cos(ang) * p.orbitR * orbitScale;
      const y = Math.sin(ang) * p.orbitR * 0.72 * orbitScale;
      const pp = this.planetPositions[i];
      pp.planet = p;
      pp.x = x;
      pp.y = y;
      pp.ang = ang;

      const obs = this._battlePlanetObstacles[i];
      obs.x = x;
      obs.y = y;
      obs.radius = (p.size || 24) * 1.3 * this._battleBodyScale;
    }
  }

  _scale() {
    const minSide = Math.min(this.renderer.width, this.renderer.height);
    return Math.min(1.0, Math.max(0.56, minSide / 860));
  }

  screenToWorld(sx, sy) {
    const w = this.renderer.width;
    const h = this.renderer.height;
    const z = Math.max(0.05, this.zoom);
    return {
      x: this.camX + (sx - w / 2) / z,
      y: this.camY + (sy - h / 2) / z,
    };
  }

  worldToScreen(wx, wy, shakeX = 0, shakeY = 0) {
    const w = this.renderer.width;
    const h = this.renderer.height;
    return {
      x: (wx - this.camX) * this.zoom + w / 2 + shakeX,
      y: (wy - this.camY) * this.zoom + h / 2 + shakeY,
    };
  }

  _updateMinimapRect() {
    const w = this.renderer.width || 1280;
    const h = this.renderer.height || 720;
    const mw = Math.min(188, Math.max(132, Math.round(w * 0.155)));
    const mh = Math.min(136, Math.max(98, Math.round(mw * 0.72)));
    this._minimapRect.w = mw;
    this._minimapRect.h = mh;
    this._minimapRect.x = w - mw - 18;
    this._minimapRect.y = h - mh - 18;
    return this._minimapRect;
  }

  _isInMinimap(mx, my) {
    const mr = this._updateMinimapRect();
    return mx >= mr.x && mx <= mr.x + mr.w && my >= mr.y && my <= mr.y + mr.h;
  }

  _panFromMinimap(mx, my) {
    const mr = this._updateMinimapRect();
    const worldR = this.battle?.worldRadius || 1200;
    const nx = clamp((mx - mr.x) / Math.max(1, mr.w), 0, 1);
    const ny = clamp((my - mr.y) / Math.max(1, mr.h), 0, 1);
    this.camX = (nx * 2 - 1) * worldR;
    this.camY = (ny * 2 - 1) * worldR;
    this.freeCam = true;
  }

  // Convenience HUD / command forwarding helpers
  recenterCamera() {
    this.freeCam = false;
  }

  adjustZoom(deltaY, mx, my) {
    return this.handleWheel(deltaY, mx, my);
  }

  setBattleOrder(order) {
    if (!this.hasActiveBattle()) return;
    if (order === 'RETREAT') this.battle.requestRetreat?.();
    else this.battle.setOrder?.(order);
    this.audio?.playUI?.(order === 'RETREAT' ? 'click' : 'confirm');
  }

  toggleBattlePause() {
    if (!this.hasActiveBattle()) return;
    this.battle.togglePause?.();
    this.audio?.playUI?.('click');
  }

  setBattleSimSpeed(speed) {
    if (!this.hasActiveBattle()) return;
    this.battle.setSimSpeed?.(speed);
    this.audio?.playUI?.('click');
  }

  requestBattleRetreat() {
    if (!this.hasActiveBattle()) return;
    this.battle.requestRetreat?.();
    this.audio?.playWarp?.();
  }

  selectBattleShip(idx) {
    if (!this.hasActiveBattle()) return;
    this.battle.selectShipByIndex?.(idx);
    this.audio?.playUI?.('click');
  }

  cycleBattleShip(dir = 1) {
    if (!this.hasActiveBattle()) return;
    const rs = this.battle.getRenderState?.();
    if (!rs || !rs.shipAlive || !rs.shipTeam) {
      this.battle.selectShipByIndex?.(0);
      return;
    }
    const n = rs.shipCount ?? 0;
    const aliveAllies = [];
    for (let i = 0; i < n; i++) {
      if (rs.shipAlive[i] === 1 && rs.shipTeam[i] === 0) aliveAllies.push(i);
    }
    if (aliveAllies.length <= 1) return;
    const curPos = aliveAllies.indexOf(this.battle.playerIdx);
    const nextIdx = aliveAllies[(curPos + dir + aliveAllies.length) % aliveAllies.length];
    this.battle.playerIdx = nextIdx;
    this.freeCam = false;
    this.audio?.playUI?.('click');
  }

  getBattleHUD() {
    if (!this.battle?.getHUD) return null;
    const hud = this.battle.getHUD();
    return hud ? { ...hud, zoom: this.zoom, freeCam: this.freeCam, isSkirmish: this.sandboxSkirmish } : null;
  }

  handleWheel(deltaY, mx, my) {
    if (!this.hasActiveBattle()) return false;
    const factor = deltaY > 0 ? 0.86 : 1.16;
    const prevTarget = this.targetZoom;
    const nextTarget = clamp(prevTarget * factor, 0.12, 1.6);
    if (typeof mx === 'number' && typeof my === 'number' && this.freeCam) {
      const w = this.renderer.width;
      const h = this.renderer.height;
      const wx = this.camX + (mx - w / 2) / Math.max(0.05, this.zoom);
      const wy = this.camY + (my - h / 2) / Math.max(0.05, this.zoom);
      const ratio = 1 - prevTarget / nextTarget;
      this.camX += (wx - this.camX) * ratio * 0.55;
      this.camY += (wy - this.camY) * ratio * 0.55;
      const worldR = (this.battle?.worldRadius || 1200) * 1.15;
      this.camX = clamp(this.camX, -worldR, worldR);
      this.camY = clamp(this.camY, -worldR, worldR);
    }
    this.targetZoom = nextTarget;
    return true;
  }

  handlePointerDown(e) {
    if (!this.hasActiveBattle()) return false;
    const mx = e?.clientX ?? e?.x ?? 0;
    const my = e?.clientY ?? e?.y ?? 0;
    const btn = e?.button ?? 0;

    if (btn === 0 && this._isInMinimap(mx, my)) {
      this._draggingMinimap = true;
      this._panFromMinimap(mx, my);
      return true;
    }

    this._pointerDown = true;
    this._pointerButton = btn;
    this._pointerStartX = mx;
    this._pointerStartY = my;
    this._pointerLastX = mx;
    this._pointerLastY = my;
    this._pointerDragged = false;
    return btn === 1 || btn === 2;
  }

  handlePointerMove(e) {
    if (!this.hasActiveBattle()) return false;
    const mx = e?.clientX ?? e?.x ?? 0;
    const my = e?.clientY ?? e?.y ?? 0;

    if (this._draggingMinimap) {
      this._panFromMinimap(mx, my);
      return true;
    }

    if (this._pointerDown && (this._pointerButton === 1 || this._pointerButton === 2)) {
      const dx = mx - this._pointerLastX;
      const dy = my - this._pointerLastY;
      this._pointerLastX = mx;
      this._pointerLastY = my;
      if (Math.hypot(mx - this._pointerStartX, my - this._pointerStartY) > 5) {
        this._pointerDragged = true;
        this.freeCam = true;
      }
      const z = Math.max(0.05, this.zoom);
      const worldR = (this.battle?.worldRadius || 1200) * 1.15;
      this.camX = clamp(this.camX - dx / z, -worldR, worldR);
      this.camY = clamp(this.camY - dy / z, -worldR, worldR);
      return true;
    }
    return false;
  }

  handlePointerUp(e) {
    if (!this.hasActiveBattle()) return false;
    const mx = e?.clientX ?? e?.x ?? 0;
    const my = e?.clientY ?? e?.y ?? 0;
    const btn = e?.button ?? this._pointerButton;

    if (this._draggingMinimap) {
      this._draggingMinimap = false;
      this._lastPointerCommandAt = Date.now();
      return true;
    }

    if (!this._pointerDown) return false;
    const wasDragged = this._pointerDragged;
    this._pointerDown = false;
    this._pointerButton = -1;
    this._pointerDragged = false;

    if (wasDragged) {
      this._lastPointerCommandAt = Date.now();
      return true;
    }

    // Right-click tap without drag: issue fleet Move/Engage waypoint (or focus enemy under cursor)
    if (btn === 2) {
      const wp = this.screenToWorld(mx, my);
      const enemyIdx = this._pickShipSafe(wp.x, wp.y, 1);
      this.battle.setFleetWaypoint?.(wp.x, wp.y, enemyIdx);
      if (enemyIdx >= 0) this.battle.setOrder?.('FOCUS');
      this.audio?.playUI?.('confirm');
      this._lastPointerCommandAt = Date.now();
      return true;
    }

    // Left-click tap: delegate to battle command handler and guard against immediate duplicate `click`
    if (btn === 0) {
      const handled = this._handleBattleCommandClick(mx, my, !!e?.shiftKey);
      this._lastPointerCommandAt = Date.now();
      return handled;
    }
    return false;
  }

  _pickShipSafe(wx, wy, teamFilter = -1) {
    if (typeof this.battle?.pickShip === 'function') {
      const idx = this.battle.pickShip(wx, wy, teamFilter);
      if (typeof idx === 'number' && idx >= 0) return idx;
    }
    // Generous screen-space fallback for zoomed-out armada view
    const rs = this.battle?.getRenderState?.();
    if (!rs || !rs.shipX || !rs.shipY || !rs.shipAlive) return -1;
    const count = rs.shipCount ?? 0;
    const hitR = Math.max(28, 22 / Math.max(0.12, this.zoom));
    let best = -1;
    let bestD2 = hitR * hitR;
    for (let i = 0; i < count; i++) {
      if (rs.shipAlive[i] !== 1) continue;
      if (teamFilter >= 0 && rs.shipTeam && rs.shipTeam[i] !== teamFilter) continue;
      if (teamFilter === 1 && rs.shipCloaked?.[i] === 1) continue;
      const dx = rs.shipX[i] - wx;
      const dy = rs.shipY[i] - wy;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    return best;
  }

  _handleBattleCommandClick(mx, my, shiftKey = false) {
    if (this._isInMinimap(mx, my)) {
      this._panFromMinimap(mx, my);
      return true;
    }
    const wp = this.screenToWorld(mx, my);

    if (shiftKey) {
      const enemyIdx = this._pickShipSafe(wp.x, wp.y, 1);
      this.battle.setFleetWaypoint?.(wp.x, wp.y, enemyIdx);
      this.audio?.playUI?.('confirm');
      return true;
    }

    const idx = this._pickShipSafe(wp.x, wp.y, -1);
    if (idx >= 0) {
      const rs = this.battle.getRenderState?.();
      const team = rs?.shipTeam ? rs.shipTeam[idx] : -1;
      if (team === 1) {
        const tx = rs.shipX[idx];
        const ty = rs.shipY[idx];
        this.battle.setFleetWaypoint?.(tx, ty, idx);
        this.battle.setOrder?.('FOCUS');
        this.audio?.playUI?.('confirm');
        return true;
      }
      if (team === 0) {
        if (typeof this.battle.selectShipAt === 'function') {
          this.battle.selectShipAt(wp.x, wp.y);
        }
        this.battle.playerIdx = idx;
        this.freeCam = false;
        this.audio?.playUI?.('click');
        return true;
      }
    }
    return false;
  }

  handleClick(mx, my, state, shiftKey = false) {
    if (this.hasActiveBattle()) {
      // Avoid double-executing if pointerup just processed this exact tap
      if (Date.now() - this._lastPointerCommandAt < 120) return true;
      return this._handleBattleCommandClick(mx, my, shiftKey);
    }

    const scale = this._scale();
    const cx = this.renderer.width / 2 - 40;
    const cy = this.renderer.height / 2 + 10;
    // Clickable derelict salvage wreck!
    if (this.wreckPos && state && !state.salvagedWrecks?.[this.system.id]) {
      const wx = cx + Math.cos(this.wreckPos.angle) * this.wreckPos.r * scale;
      const wy = cy + Math.sin(this.wreckPos.angle) * this.wreckPos.r * 0.72 * scale;
      if (Math.hypot(mx - wx, my - wy) < 26) {
        this.audio?.playUI?.('confirm');
        if (this.onSalvageWreck) this.onSalvageWreck(this.system);
        return true;
      }
    }
    for (const pp of this.planetPositions) {
      const sx = cx + pp.x * scale;
      const sy = cy + pp.y * scale;
      if (Math.hypot(mx - sx, my - sy) < Math.max(26, pp.planet.size * scale * 1.45)) {
        this.autoTargetPlanetId = pp.planet.id;
        this.audio?.playUI?.('confirm');
        return true;
      }
    }
    return false;
  }

  handleHover(mx, my) {
    if (this.hasActiveBattle()) {
      if (this._isInMinimap(mx, my)) return true;
      const wp = this.screenToWorld(mx, my);
      return this._pickShipSafe(wp.x, wp.y, -1) >= 0;
    }

    const scale = this._scale();
    const cx = this.renderer.width / 2 - 40;
    const cy = this.renderer.height / 2 + 10;
    let found = null;
    for (const pp of this.planetPositions) {
      const sx = cx + pp.x * scale;
      const sy = cy + pp.y * scale;
      if (Math.hypot(mx - sx, my - sy) < Math.max(28, pp.planet.size * scale * 1.45)) {
        found = pp.planet.id;
        break;
      }
    }
    this.hoveredPlanetId = found;
    return !!found;
  }

  update(rawDt, state) {
    if (!this.system) return;
    const dt = Math.min(rawDt, 0.05);
    this.time += dt;

    if (this.hasActiveBattle()) {
      this._computePlanetPositions(this._battleSystemScale);

      // Camera & tactical shortcuts (edge-triggered safely for headless mocks)
      const inp = this.input;
      if (inp?.consume) {
        if (inp.consume('KeyP')) this.toggleBattlePause();
        if (inp.consume('KeyC')) this.recenterCamera();
        if (inp.consume('Tab')) this.cycleBattleShip(1);
        for (let k = 0; k < 6; k++) {
          if (inp.consume(`Digit${k + 1}`)) this.selectBattleShip(k);
        }
      }
      if (inp?.isDown) {
        if (inp.isDown('KeyZ')) this.targetZoom = clamp(this.targetZoom * Math.pow(2.15, dt), 0.12, 1.6);
        if (inp.isDown('KeyX')) this.targetZoom = clamp(this.targetZoom * Math.pow(0.465, dt), 0.12, 1.6);
      }

      this.zoom += (this.targetZoom - this.zoom) * Math.min(1, dt * 8.5);
      this.shake = Math.max(0, this.shake - dt * 22);

      this.battle.update(dt, this.input, this._battlePlanetObstacles);

      // Smoothly track player ship unless user panned into free camera
      if (!this.freeCam) {
        const rs = this.battle.getRenderState?.();
        const pIdx = this.battle.playerIdx ?? -1;
        let tx = 0;
        let ty = 0;
        if (rs && pIdx >= 0 && rs.shipAlive?.[pIdx] === 1) {
          const px = rs.shipX[pIdx];
          const py = rs.shipY[pIdx];
          // Blend toward theater center when zoomed way out so massive armadas stay framed
          const centerBlend = clamp((0.36 - this.zoom) / 0.2, 0, 0.85);
          tx = px * (1 - centerBlend);
          ty = py * (1 - centerBlend);
        }
        const followRate = Math.min(1, dt * 4.5);
        this.camX += (tx - this.camX) * followRate;
        this.camY += (ty - this.camY) * followRate;
      }

      const worldR = (this.battle?.worldRadius || 1200) * 1.15;
      this.camX = clamp(this.camX, -worldR, worldR);
      this.camY = clamp(this.camY, -worldR, worldR);

      this._battleHudTimer -= dt;
      if (this._battleHudTimer <= 0 && this.onBattleHudUpdate) {
        this._battleHudTimer = 0.08;
        const hud = this.getBattleHUD();
        if (hud) this.onBattleHudUpdate(hud);
      }
      return;
    }

    // Normal solar system exploration update
    this._computePlanetPositions(1.0);

    const left = this.input?.isDown?.('KeyA', 'ArrowLeft');
    const right = this.input?.isDown?.('KeyD', 'ArrowRight');
    const up = this.input?.isDown?.('KeyW', 'ArrowUp');
    const down = this.input?.isDown?.('KeyS', 'ArrowDown');

    if (left || right || up || down) {
      this.autoTargetPlanetId = null;
      this.shipHeading += ((right ? 1 : 0) - (left ? 1 : 0)) * 3.1 * dt;
      if (up) {
        this.shipVx += Math.cos(this.shipHeading) * 360 * dt;
        this.shipVy += Math.sin(this.shipHeading) * 360 * dt;
      }
      if (down) {
        this.shipVx *= Math.pow(0.1, dt);
        this.shipVy *= Math.pow(0.1, dt);
      }
    } else if (this.autoTargetPlanetId) {
      const pp = this.planetPositions.find((x) => x.planet.id === this.autoTargetPlanetId);
      if (pp) {
        const dx = pp.x - this.shipX;
        const dy = pp.y - this.shipY;
        const d = Math.hypot(dx, dy);
        this.shipHeading = Math.atan2(dy, dx);
        this.shipVx += (dx / Math.max(1, d)) * 460 * dt;
        this.shipVy += (dy / Math.max(1, d)) * 460 * dt;
        if (d < pp.planet.size + 18) {
          const targetPlanet = pp.planet;
          this.autoTargetPlanetId = null;
          this.shipVx = 0;
          this.shipVy = 0;
          if (this.onOrbitPlanet) this.onOrbitPlanet(targetPlanet);
        }
      }
    }

    this.shipVx *= Math.pow(0.45, dt);
    this.shipVy *= Math.pow(0.45, dt);
    this.shipX += this.shipVx * dt;
    this.shipY += this.shipVy * dt;
    const dist = Math.hypot(this.shipX, this.shipY);
    if (dist > 450) {
      this.shipX = (this.shipX / dist) * 450;
      this.shipY = (this.shipY / dist) * 450;
    }

    // Do NOT auto-trigger garrison ambush during/right after sandbox skirmish or on boss systems
    if (
      !this.sandboxSkirmish &&
      !this.suppressAmbush &&
      this.system.garrison &&
      !state?.clearedGarrisons?.[this.system.id] &&
      !this.system.isFinalBoss &&
      !this.system.isAct2Boss &&
      this.onEncounter
    ) {
      const cb = this.onEncounter;
      this.onEncounter = null;
      cb(this.system);
    }
  }

  render(state) {
    if (!this.system) return;
    if (this.hasActiveBattle()) {
      this._renderBattle(state);
      return;
    }

    const r = this.renderer;
    const scale = this._scale();
    const cx = r.width / 2 - 40;
    const cy = r.height / 2 + 10;

    r.drawBackground(this.shipX * 0.2, this.shipY * 0.2, this.time, 0, this.system.starColor);
    r.clearFX();
    const ctx = r.fx;

    ctx.strokeStyle = 'rgba(175, 200, 228, 0.14)';
    ctx.lineWidth = 1;
    for (const p of this.system.planets) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, p.orbitR * scale, p.orbitR * 0.72 * scale, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Drifting derelict salvage wreck (once per system!)
    if (this.wreckPos && !state?.salvagedWrecks?.[this.system.id]) {
      const wx = cx + Math.cos(this.wreckPos.angle) * this.wreckPos.r * scale;
      const wy = cy + Math.sin(this.wreckPos.angle) * this.wreckPos.r * 0.72 * scale;
      const pulse = 0.65 + 0.35 * Math.sin(this.time * 4.5);
      ctx.strokeStyle = `rgba(229,161,59,${pulse})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(wx, wy, 13 * pulse + 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#e5a13b';
      ctx.fillRect(wx - 4, wy - 4, 8, 8);
      ctx.font = '600 9px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('DERELICT SALVAGE', wx, wy + 22);
    }

    // Ambient patrolling courier ship cruising outer system ring
    const ambA = this.time * 0.22;
    const ax = cx + Math.cos(ambA) * 380 * scale;
    const ay = cy + Math.sin(ambA) * 265 * scale;
    ctx.fillStyle = 'rgba(140,195,225,0.65)';
    ctx.beginPath();
    ctx.arc(ax, ay, 2.5, 0, Math.PI * 2);
    ctx.fill();

    r.drawCelestial({
      x: cx,
      y: cy,
      radius: this.system.starRadius * scale * 1.4,
      kind: 6,
      baseColor: this.system.starColor,
      landColor: this.system.starColor,
      atmoColor: this.system.starColor,
      lightDir: [0, 0, 1],
      time: this.time,
    });

    for (const pp of this.planetPositions) {
      const p = pp.planet;
      const arch = PLANET_ARCHETYPES[p.type] || PLANET_ARCHETYPES.barren;
      const sx = cx + pp.x * scale;
      const sy = cy + pp.y * scale;
      const lLen = Math.max(1, Math.hypot(pp.x, pp.y));
      r.drawCelestial({
        x: sx,
        y: sy,
        radius: p.size * scale * 1.25,
        kind: arch.planetKind,
        baseColor: arch.baseColor,
        landColor: arch.landColor,
        atmoColor: arch.atmoColor,
        lightDir: [-pp.x / lLen, pp.y / lLen, 0.45],
        time: this.time,
        rings: p.rings,
      });

      // Orbiting moon on larger non-barren worlds
      if (p.size >= 26) {
        const ma = this.time * 0.6 + p.angle;
        const mx = sx + Math.cos(ma) * (p.size + 14) * scale;
        const my = sy + Math.sin(ma) * (p.size + 10) * scale * 0.72;
        ctx.fillStyle = '#aeb6bf';
        ctx.beginPath();
        ctx.arc(mx, my, 3.2 * scale, 0, Math.PI * 2);
        ctx.fill();
      }

      const isHov = p.id === this.hoveredPlanetId || p.id === this.autoTargetPlanetId;
      const hasRelic = p.relicId && !state?.relics?.includes(p.relicId);
      const pr = p.size * scale;
      if (isHov || p.hasStarbase || p.contactId || hasRelic) {
        ctx.strokeStyle = isHov ? '#f0be6a' : p.hasStarbase ? '#56b8d6' : hasRelic ? '#7cd4ff' : 'rgba(229,161,59,0.55)';
        ctx.lineWidth = isHov ? 1.8 : 1.1;
        ctx.beginPath();
        ctx.arc(sx, sy, pr + 9, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.font = `${isHov ? '700' : '600'} 11px "Rajdhani", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = isHov ? '#f8d284' : 'rgba(222,232,246,0.9)';
      ctx.fillText(p.name.toUpperCase(), sx, sy + pr + 20);
      if (p.hasStarbase) {
        ctx.font = '600 9px "IBM Plex Mono", monospace';
        ctx.fillStyle = '#6ad4f2';
        ctx.fillText('STARBASE', sx, sy + pr + 32);
      } else if (hasRelic) {
        ctx.font = '600 9px "IBM Plex Mono", monospace';
        ctx.fillStyle = '#8fe2ff';
        ctx.fillText('ANOMALY', sx, sy + pr + 32);
      } else if (p.contactId) {
        ctx.font = '600 9px "IBM Plex Mono", monospace';
        ctx.fillStyle = '#f0b860';
        ctx.fillText('CONTACT', sx, sy + pr + 32);
      }
    }

    const fx = cx + this.shipX * scale;
    const fy = cy + this.shipY * scale;
    const sLen = Math.max(1, Math.hypot(this.shipX, this.shipY));
    r.drawShip({
      classId: 'flagship',
      sx: fx,
      sy: fy,
      size: 56 * scale,
      heading: this.shipHeading,
      sunDir: [-this.shipX / sLen, -this.shipY / sLen],
      time: this.time,
    });
  }

  _renderBattle() {
    const r = this.renderer;
    const w = r.width;
    const h = r.height;
    const sxOff = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    const syOff = this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0;
    const toScreen = (wx, wy) => this.worldToScreen(wx, wy, sxOff, syOff);

    const simState = this.battle.getRenderState();
    const worldR = simState?.worldRadius || this.battle.worldRadius || 1200;

    r.drawBackground(this.camX * 0.25, this.camY * 0.25, this.time, 0, this.system.starColor);
    r.clearFX();
    const ctx = r.fx;

    // Subtle system orbit rings & theater perimeter inside world coordinate space
    const starSc = toScreen(0, 0);
    ctx.save();
    ctx.strokeStyle = 'rgba(165, 200, 232, 0.11)';
    ctx.lineWidth = 1;
    for (const p of this.system.planets) {
      const rx = p.orbitR * this._battleSystemScale * this.zoom;
      const ry = rx * 0.72;
      if (rx < 6) continue;
      ctx.beginPath();
      ctx.ellipse(starSc.x, starSc.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(110, 175, 220, 0.16)';
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.arc(starSc.x, starSc.y, worldR * this.zoom, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Live Central Star & Orbiting Planets right underneath the fleet battle
    // PLANET_FS draws star photosphere at 0.56*radius and planet disc at 0.78*radius
    const starPhysR = this.battle.starRadius || (this.system.starRadius || 60) * 1.15;
    const starVisualR = (starPhysR / 0.56) * this.zoom;
    r.drawCelestial({
      x: starSc.x,
      y: starSc.y,
      radius: Math.max(8, starVisualR),
      kind: 6,
      baseColor: this.system.starColor,
      landColor: this.system.starColor,
      atmoColor: this.system.starColor,
      lightDir: [0, 0, 1],
      time: this.time,
    });

    for (let i = 0; i < this.planetPositions.length; i++) {
      const pp = this.planetPositions[i];
      const p = pp.planet;
      const arch = PLANET_ARCHETYPES[p.type] || PLANET_ARCHETYPES.barren;
      const sc = toScreen(pp.x, pp.y);
      const planetPhysR = (p.size || 24) * 1.3 * this._battleBodyScale;
      const pr = Math.max(4, (planetPhysR / 0.78) * this.zoom);
      if (sc.x < -pr * 2.5 || sc.x > w + pr * 2.5 || sc.y < -pr * 2.5 || sc.y > h + pr * 2.5) continue;
      const lLen = Math.max(1, Math.hypot(pp.x, pp.y));
      r.drawCelestial({
        x: sc.x,
        y: sc.y,
        radius: pr,
        kind: arch.planetKind,
        baseColor: arch.baseColor,
        landColor: arch.landColor,
        atmoColor: arch.atmoColor,
        lightDir: [-pp.x / lLen, pp.y / lLen, 0.45],
        time: this.time,
        rings: p.rings,
      });

      // Subtle planet name tag (visible cleanly when zoomed in)
      if (this.zoom > 0.24) {
        ctx.save();
        ctx.globalAlpha = clamp((this.zoom - 0.22) * 1.9, 0.18, 0.65);
        ctx.font = '600 10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#c8dff4';
        ctx.fillText(p.name.toUpperCase(), sc.x, sc.y + pr * 0.88 + 14);
        ctx.restore();
      }
    }

    // High-performance WebGL2 instanced armada rendering (ships, projectiles, beams, fighters, particles, asteroids)
    if (typeof r.drawArmadaBatch === 'function') {
      r.drawArmadaBatch(simState, this.camX, this.camY, this.zoom, {
        time: this.time,
        starColor: this.system.starColor,
        shakeX: sxOff,
        shakeY: syOff,
        drawAsteroids: true,
        drawBoss: false,
      });
    } else {
      const asteroids = simState?.asteroids;
      if (asteroids && asteroids.length > 0) {
        ctx.save();
        ctx.fillStyle = '#534e4a';
        ctx.strokeStyle = 'rgba(205, 196, 182, 0.32)';
        ctx.lineWidth = 1;
        for (let i = 0; i < asteroids.length; i++) {
          const a = asteroids[i];
          const sc = toScreen(a.x, a.y);
          const rad = Math.max(1.5, (a.r || a.radius || 18) * this.zoom);
          if (sc.x < -rad || sc.x > w + rad || sc.y < -rad || sc.y > h + rad) continue;
          ctx.beginPath();
          ctx.arc(sc.x, sc.y, rad, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
      if (simState?.shipX && simState?.shipAlive) {
        this._drawFallbackArmada(ctx, simState, toScreen, w, h);
      }
    }

    // Boss Citadel (Sa-Matra) / Precursor Architect Core + Shield Pylons
    const boss = simState?.boss || this.battle.boss;
    if (boss && boss.hull > 0) {
      this._drawBossOverlay(ctx, r, boss, toScreen);
    }

    // Active Fleet Waypoint / Focus Marker
    const wp = simState?.waypoint || this.battle.waypoint;
    if (wp?.active) {
      this._drawWaypointMarker(ctx, wp, simState, toScreen);
    }

    // Player Selection Reticle & Retreat Spool Ring
    const pIdx = simState?.playerIdx ?? this.battle.playerIdx ?? -1;
    if (simState?.shipX && pIdx >= 0 && simState.shipAlive?.[pIdx] === 1) {
      const px = simState.shipX[pIdx];
      const py = simState.shipY[pIdx];
      const ps = toScreen(px, py);
      const rad = Math.max(12, ((simState.shipRadius?.[pIdx] || 28) * this.zoom) + 9);
      ctx.save();
      ctx.strokeStyle = 'rgba(86, 204, 242, 0.78)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(ps.x, ps.y, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Reticle corner ticks
      const tk = 5;
      ctx.beginPath();
      ctx.moveTo(ps.x - rad - tk, ps.y); ctx.lineTo(ps.x - rad + 2, ps.y);
      ctx.moveTo(ps.x + rad - 2, ps.y); ctx.lineTo(ps.x + rad + tk, ps.y);
      ctx.moveTo(ps.x, ps.y - rad - tk); ctx.lineTo(ps.x, ps.y - rad + 2);
      ctx.moveTo(ps.x, ps.y + rad - 2); ctx.lineTo(ps.x, ps.y + rad + tk);
      ctx.stroke();

      const spool = simState.retreatSpool ?? this.battle.retreatSpool ?? 0;
      if (spool > 0) {
        const pct = clamp(1 - spool / 2.8, 0, 1);
        ctx.strokeStyle = '#e5a13b';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ps.x, ps.y, rad + 10, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Tactical Pause / Retreat Spool banners
    const spool = simState?.retreatSpool ?? this.battle.retreatSpool ?? 0;
    if (spool > 0 && !this.battle.finished) {
      ctx.save();
      ctx.fillStyle = 'rgba(18, 12, 4, 0.72)';
      ctx.fillRect(w / 2 - 190, 96, 380, 32);
      ctx.strokeStyle = '#e5a13b';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(w / 2 - 190, 96, 380, 32);
      ctx.fillStyle = '#f8c870';
      ctx.font = '700 13px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`HYPERDRIVE SPOOLING · ${spool.toFixed(1)}s TO EXTRACT`, w / 2, 117);
      ctx.restore();
    }

    if (simState?.paused || this.battle.paused) {
      ctx.save();
      ctx.fillStyle = 'rgba(4, 7, 12, 0.36)';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#e5a13b';
      ctx.font = '700 26px "Rajdhani", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('TACTICAL PAUSE — [P] RESUME · CLICK ENEMY: FOCUS · SHIFT+CLICK: WAYPOINT', w / 2, h / 2 - 18);
      ctx.restore();
    }

    // Bottom-right Tactical Minimap
    this._drawBattleMinimap(ctx, simState, worldR);
  }

  _drawFallbackArmada(ctx, simState, toScreen, w, h) {
    const n = simState.shipCount ?? 0;
    ctx.save();
    for (let i = 0; i < n; i++) {
      if (simState.shipAlive[i] !== 1) continue;
      const sc = toScreen(simState.shipX[i], simState.shipY[i]);
      if (sc.x < -8 || sc.x > w + 8 || sc.y < -8 || sc.y > h + 8) continue;
      const isAlly = simState.shipTeam ? simState.shipTeam[i] === 0 : true;
      ctx.fillStyle = isAlly ? '#56b8d6' : '#e05842';
      const sz = Math.max(2, (simState.shipRadius?.[i] || 18) * 0.65 * this.zoom);
      ctx.beginPath();
      ctx.arc(sc.x, sc.y, sz, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawBossOverlay(ctx, r, boss, toScreen) {
    const bc = toScreen(boss.x ?? 0, boss.y ?? 0);
    const bossR = (boss.radius || 98) * this.zoom;
    const bossId = boss.id === 'architect' ? 'architect' : 'samatra';
    const isArchitect = bossId === 'architect';
    const primaryCol = boss.primaryColor || (isArchitect ? '#72f0ff' : '#ff7a3c');
    const accentCol = boss.accentColor || (isArchitect ? '#c47dff' : '#ffd070');

    if (r.shipTextures?.[bossId] || r.shipImages?.[bossId]) {
      r.drawShip({
        classId: bossId,
        sx: bc.x,
        sy: bc.y,
        worldX: boss.x ?? 0,
        worldY: boss.y ?? 0,
        size: bossR * 2.4,
        heading: (boss.turretAngle || 0) * 0.25,
        sunDir: [0.72, -0.45],
        damageFlash: boss.flash || 0,
        shieldPulse: (boss.pylons || 0) > 0 ? 0.55 : 0,
        shieldColor: isArchitect ? [0.48, 0.92, 1.0] : [1.0, 0.45, 0.25],
        time: this.time,
      });
    } else {
      // High-contrast procedural Precursor Architect / Citadel geometry
      ctx.save();
      ctx.translate(bc.x, bc.y);
      const grad = ctx.createRadialGradient(0, 0, bossR * 0.1, 0, 0, bossR * 1.45);
      grad.addColorStop(0, isArchitect ? 'rgba(130, 244, 255, 0.9)' : 'rgba(255, 130, 62, 0.9)');
      grad.addColorStop(0.45, isArchitect ? 'rgba(148, 92, 255, 0.35)' : 'rgba(220, 68, 36, 0.35)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, bossR * 1.45, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate((boss.turretAngle || 0) * 0.25);
      const sides = isArchitect ? 8 : 6;
      ctx.strokeStyle = primaryCol;
      ctx.lineWidth = Math.max(1.5, 3 * this.zoom);
      ctx.beginPath();
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        const rr = bossR * (i % 2 === 0 ? 1.05 : 0.78);
        if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fillStyle = isArchitect ? 'rgba(22, 28, 48, 0.92)' : 'rgba(42, 22, 18, 0.92)';
      ctx.fill();
      ctx.stroke();

      ctx.rotate(-this.time * 0.5);
      ctx.strokeStyle = accentCol;
      ctx.lineWidth = Math.max(1, 2 * this.zoom);
      ctx.beginPath();
      ctx.arc(0, 0, bossR * 0.48, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Orbiting Shield Pylons & energy tether lines
    const pylons = boss.pylonsList || [];
    if (pylons.length > 0) {
      ctx.save();
      for (let i = 0; i < pylons.length; i++) {
        const py = pylons[i];
        if ((py.hp ?? 0) <= 0) continue;
        const ps = toScreen(py.x, py.y);
        ctx.strokeStyle = isArchitect ? 'rgba(122, 240, 255, 0.48)' : 'rgba(255, 138, 68, 0.48)';
        ctx.lineWidth = Math.max(1, 2 * this.zoom);
        ctx.beginPath();
        ctx.moveTo(bc.x, bc.y);
        ctx.lineTo(ps.x, ps.y);
        ctx.stroke();

        const pr = Math.max(4, (py.radius || 16) * 0.85 * this.zoom);
        ctx.fillStyle = isArchitect ? '#1b283c' : '#33221e';
        ctx.strokeStyle = accentCol;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(ps.x, ps.y, pr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // Compact world-space shield barrier ring while pylons are active
    if ((boss.pylons || 0) > 0) {
      const shieldR = (boss.pylonOrbitRadius || (boss.radius || 98) * 1.24) * this.zoom;
      ctx.save();
      ctx.strokeStyle = isArchitect ? 'rgba(114, 240, 255, 0.30)' : 'rgba(255, 122, 60, 0.30)';
      ctx.lineWidth = Math.max(1.5, 3.5 * this.zoom);
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.arc(bc.x, bc.y, shieldR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  _drawWaypointMarker(ctx, wp, simState, toScreen) {
    let wx = wp.x;
    let wy = wp.y;
    const isFocus = typeof wp.focusShipIdx === 'number' && wp.focusShipIdx >= 0;
    if (isFocus && simState?.shipX && simState.shipAlive?.[wp.focusShipIdx] === 1) {
      wx = simState.shipX[wp.focusShipIdx];
      wy = simState.shipY[wp.focusShipIdx];
    }
    const sc = toScreen(wx, wy);
    const pulse = 0.72 + 0.28 * Math.sin(this.time * 6.5);
    const color = isFocus ? '#f0a83e' : '#56d2f2';

    ctx.save();
    // Subtle dotted command vector from player ship
    const pIdx = simState?.playerIdx ?? this.battle.playerIdx ?? -1;
    if (simState?.shipX && pIdx >= 0 && simState.shipAlive?.[pIdx] === 1) {
      const ps = toScreen(simState.shipX[pIdx], simState.shipY[pIdx]);
      ctx.strokeStyle = isFocus ? 'rgba(240,168,62,0.34)' : 'rgba(86,210,242,0.30)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([5, 7]);
      ctx.beginPath();
      ctx.moveTo(ps.x, ps.y);
      ctx.lineTo(sc.x, sc.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const r = (isFocus ? 20 : 14) * pulse + 4;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(sc.x, sc.y, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.font = '700 9px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.fillText(isFocus ? 'FOCUS' : 'WAYPOINT', sc.x, sc.y - r - 6);
    ctx.restore();
  }

  _drawBattleMinimap(ctx, simState, worldR) {
    const mr = this._updateMinimapRect();
    const { x: mx, y: my, w: mw, h: mh } = mr;
    const toMiniX = (wx) => mx + ((wx + worldR) / (worldR * 2)) * mw;
    const toMiniY = (wy) => my + ((wy + worldR) / (worldR * 2)) * mh;

    ctx.save();
    ctx.fillStyle = 'rgba(5, 9, 16, 0.84)';
    ctx.fillRect(mx, my, mw, mh);

    // Clip contents strictly inside minimap frame
    ctx.beginPath();
    ctx.rect(mx + 1, my + 1, mw - 2, mh - 2);
    ctx.clip();

    // Subtle orbit rings & center crosshair
    const starMx = toMiniX(0);
    const starMy = toMiniY(0);
    ctx.strokeStyle = 'rgba(140, 175, 210, 0.14)';
    ctx.lineWidth = 0.8;
    for (const p of this.system.planets) {
      const rx = (p.orbitR * this._battleSystemScale / (worldR * 2)) * mw;
      ctx.beginPath();
      ctx.ellipse(starMx, starMy, rx, rx * 0.72, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Star & planets
    ctx.fillStyle = rgbCss(this.system.starColor, 0.92);
    ctx.beginPath();
    ctx.arc(starMx, starMy, 3.6, 0, Math.PI * 2);
    ctx.fill();

    for (const pp of this.planetPositions) {
      const arch = PLANET_ARCHETYPES[pp.planet.type] || PLANET_ARCHETYPES.barren;
      ctx.fillStyle = rgbCss(arch.atmoColor, 0.65);
      ctx.beginPath();
      ctx.arc(toMiniX(pp.x), toMiniY(pp.y), 2.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fleet dots from ArmadaSim.getMinimapData() (zero-GC TypedArrays: dotCount, dotX, dotY, dotTeam)
    const mini = this.battle.getMinimapData?.();
    if (mini && mini.dotCount > 0 && mini.dotX && mini.dotY) {
      const dc = mini.dotCount;
      ctx.fillStyle = 'rgba(86, 204, 242, 0.88)';
      for (let i = 0; i < dc; i++) {
        if (mini.dotTeam[i] === 0) {
          ctx.fillRect(toMiniX(mini.dotX[i]) - 1, toMiniY(mini.dotY[i]) - 1, 2, 2);
        }
      }
      ctx.fillStyle = 'rgba(232, 92, 66, 0.88)';
      for (let i = 0; i < dc; i++) {
        if (mini.dotTeam[i] !== 0) {
          ctx.fillRect(toMiniX(mini.dotX[i]) - 1, toMiniY(mini.dotY[i]) - 1, 2, 2);
        }
      }
    } else if (simState?.shipX && simState?.shipAlive) {
      const n = simState.shipCount ?? 0;
      const stride = Math.max(1, Math.floor(n / 420));
      for (let i = 0; i < n; i += stride) {
        if (simState.shipAlive[i] !== 1) continue;
        ctx.fillStyle = simState.shipTeam?.[i] === 0 ? 'rgba(86, 204, 242, 0.88)' : 'rgba(232, 92, 66, 0.88)';
        ctx.fillRect(toMiniX(simState.shipX[i]) - 1, toMiniY(simState.shipY[i]) - 1, 2, 2);
      }
    }

    // Player dot highlight
    if (mini?.playerAlive) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(toMiniX(mini.playerX), toMiniY(mini.playerY), 2.8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const pIdx = simState?.playerIdx ?? this.battle.playerIdx ?? -1;
      if (simState?.shipX && pIdx >= 0 && simState.shipAlive?.[pIdx] === 1) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(toMiniX(simState.shipX[pIdx]), toMiniY(simState.shipY[pIdx]), 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Boss dot
    const boss = simState?.boss || this.battle.boss;
    if (boss && boss.hull > 0) {
      ctx.fillStyle = boss.id === 'architect' ? '#72f0ff' : '#ff9842';
      ctx.beginPath();
      ctx.arc(toMiniX(boss.x ?? 0), toMiniY(boss.y ?? 0), 4.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Waypoint dot
    const wp = simState?.waypoint || this.battle.waypoint;
    if (wp?.active) {
      ctx.strokeStyle = wp.focusShipIdx >= 0 ? '#f0a83e' : '#56d2f2';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(toMiniX(wp.x), toMiniY(wp.y), 4, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Camera viewport box
    const halfVw = (this.renderer.width / 2) / Math.max(0.05, this.zoom);
    const halfVh = (this.renderer.height / 2) / Math.max(0.05, this.zoom);
    const vx1 = toMiniX(this.camX - halfVw);
    const vy1 = toMiniY(this.camY - halfVh);
    const vx2 = toMiniX(this.camX + halfVw);
    const vy2 = toMiniY(this.camY + halfVh);
    ctx.strokeStyle = 'rgba(248, 224, 152, 0.85)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(vx1, vy1, Math.max(4, vx2 - vx1), Math.max(4, vy2 - vy1));

    ctx.restore();

    // Crisp outer frame & labels
    ctx.save();
    ctx.strokeStyle = 'rgba(155, 198, 232, 0.34)';
    ctx.lineWidth = 1;
    ctx.strokeRect(mx, my, mw, mh);

    ctx.font = '600 9px "IBM Plex Mono", monospace';
    ctx.fillStyle = 'rgba(182, 206, 228, 0.72)';
    ctx.textAlign = 'left';
    ctx.fillText('TACTICAL', mx + 6, my + 12);
    ctx.textAlign = 'right';
    ctx.fillText(`${this.zoom.toFixed(2)}×`, mx + mw - 6, my + 12);
    ctx.restore();
  }
}
