// Real-time Solar System inner-orbit navigation with WebGL2 ray-shaded star,
// orbiting planets, moons, clickable derelict salvage wrecks, and ambient patrol traffic.

import { PLANET_ARCHETYPES } from '../data/galaxy.js';
import { getSystemById } from './GameState.js';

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
  }

  enter(systemId, onOrbitPlanet, onEncounter, onSalvageWreck = null) {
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
    this.wreckPos = { angle: systemId === 'sol' ? 0.35 : ((systemId.length * 1.9) % (Math.PI * 2)), r: 355 };
    this.audio.setMood('system');
  }

  _scale() {
    const minSide = Math.min(this.renderer.width, this.renderer.height);
    return Math.min(1.0, Math.max(0.56, minSide / 860));
  }

  handleClick(mx, my, state) {
    const scale = this._scale();
    const cx = this.renderer.width / 2 - 40;
    const cy = this.renderer.height / 2 + 10;
    // Clickable derelict salvage wreck!
    if (this.wreckPos && state && !state.salvagedWrecks?.[this.system.id]) {
      const wx = cx + Math.cos(this.wreckPos.angle) * this.wreckPos.r * scale;
      const wy = cy + Math.sin(this.wreckPos.angle) * this.wreckPos.r * 0.72 * scale;
      if (Math.hypot(mx - wx, my - wy) < 26) {
        this.audio.playUI('confirm');
        if (this.onSalvageWreck) this.onSalvageWreck(this.system);
        return true;
      }
    }
    for (const pp of this.planetPositions) {
      const sx = cx + pp.x * scale;
      const sy = cy + pp.y * scale;
      if (Math.hypot(mx - sx, my - sy) < Math.max(26, pp.planet.size * scale * 1.45)) {
        this.autoTargetPlanetId = pp.planet.id;
        this.audio.playUI('confirm');
        return true;
      }
    }
    return false;
  }

  handleHover(mx, my) {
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

  update(dt, state) {
    if (!this.system) return;
    this.time += dt;
    this.planetPositions = this.system.planets.map((p, i) => {
      const ang = p.angle + this.time * (0.045 / (1 + i * 0.45));
      return { planet: p, x: Math.cos(ang) * p.orbitR, y: Math.sin(ang) * p.orbitR * 0.72, ang };
    });

    const left = this.input.isDown('KeyA', 'ArrowLeft');
    const right = this.input.isDown('KeyD', 'ArrowRight');
    const up = this.input.isDown('KeyW', 'ArrowUp');
    const down = this.input.isDown('KeyS', 'ArrowDown');

    if (left || right || up || down) {
      this.autoTargetPlanetId = null;
      this.shipHeading += ((right ? 1 : 0) - (left ? 1 : 0)) * 3.1 * dt;
      if (up) { this.shipVx += Math.cos(this.shipHeading) * 360 * dt; this.shipVy += Math.sin(this.shipHeading) * 360 * dt; }
      if (down) { this.shipVx *= Math.pow(0.1, dt); this.shipVy *= Math.pow(0.1, dt); }
    } else if (this.autoTargetPlanetId) {
      const pp = this.planetPositions.find((x) => x.planet.id === this.autoTargetPlanetId);
      if (pp) {
        const dx = pp.x - this.shipX; const dy = pp.y - this.shipY;
        const d = Math.hypot(dx, dy);
        this.shipHeading = Math.atan2(dy, dx);
        this.shipVx += (dx / Math.max(1, d)) * 460 * dt;
        this.shipVy += (dy / Math.max(1, d)) * 460 * dt;
        if (d < pp.planet.size + 18) {
          const targetPlanet = pp.planet;
          this.autoTargetPlanetId = null; this.shipVx = 0; this.shipVy = 0;
          if (this.onOrbitPlanet) this.onOrbitPlanet(targetPlanet);
        }
      }
    }

    this.shipVx *= Math.pow(0.45, dt); this.shipVy *= Math.pow(0.45, dt);
    this.shipX += this.shipVx * dt; this.shipY += this.shipVy * dt;
    const dist = Math.hypot(this.shipX, this.shipY);
    if (dist > 450) { this.shipX = (this.shipX / dist) * 450; this.shipY = (this.shipY / dist) * 450; }

    if (this.system.garrison && !state.clearedGarrisons[this.system.id] && !this.system.isFinalBoss && this.onEncounter) {
      const cb = this.onEncounter; this.onEncounter = null; cb(this.system);
    }
  }

  render(state) {
    if (!this.system) return;
    const r = this.renderer;
    const scale = this._scale();
    const cx = r.width / 2 - 40;
    const cy = r.height / 2 + 10;

    r.drawBackground(this.shipX * 0.2, this.shipY * 0.2, this.time, 0, this.system.starColor);
    r.clearFX();
    const ctx = r.fx;

    ctx.strokeStyle = 'rgba(175, 200, 228, 0.14)'; ctx.lineWidth = 1;
    for (const p of this.system.planets) {
      ctx.beginPath(); ctx.ellipse(cx, cy, p.orbitR * scale, p.orbitR * 0.72 * scale, 0, 0, Math.PI * 2); ctx.stroke();
    }

    // Drifting derelict salvage wreck (once per system!)
    if (this.wreckPos && !state.salvagedWrecks?.[this.system.id]) {
      const wx = cx + Math.cos(this.wreckPos.angle) * this.wreckPos.r * scale;
      const wy = cy + Math.sin(this.wreckPos.angle) * this.wreckPos.r * 0.72 * scale;
      const pulse = 0.65 + 0.35 * Math.sin(this.time * 4.5);
      ctx.strokeStyle = `rgba(229,161,59,${pulse})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(wx, wy, 13 * pulse + 4, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#e5a13b'; ctx.fillRect(wx - 4, wy - 4, 8, 8);
      ctx.font = '600 9px "IBM Plex Mono", monospace'; ctx.textAlign = 'center';
      ctx.fillText('DERELICT SALVAGE', wx, wy + 22);
    }

    // Ambient patrolling courier ship cruising outer system ring
    const ambA = this.time * 0.22;
    const ax = cx + Math.cos(ambA) * 380 * scale;
    const ay = cy + Math.sin(ambA) * 265 * scale;
    ctx.fillStyle = 'rgba(140,195,225,0.65)';
    ctx.beginPath(); ctx.arc(ax, ay, 2.5, 0, Math.PI * 2); ctx.fill();

    r.drawCelestial({ x: cx, y: cy, radius: this.system.starRadius * scale * 1.4, kind: 6, baseColor: this.system.starColor, landColor: this.system.starColor, atmoColor: this.system.starColor, lightDir: [0, 0, 1], time: this.time });

    for (const pp of this.planetPositions) {
      const p = pp.planet;
      const arch = PLANET_ARCHETYPES[p.type] || PLANET_ARCHETYPES.barren;
      const sx = cx + pp.x * scale;
      const sy = cy + pp.y * scale;
      const lLen = Math.max(1, Math.hypot(pp.x, pp.y));
      r.drawCelestial({ x: sx, y: sy, radius: p.size * scale * 1.25, kind: arch.planetKind, baseColor: arch.baseColor, landColor: arch.landColor, atmoColor: arch.atmoColor, lightDir: [-pp.x / lLen, pp.y / lLen, 0.45], time: this.time, rings: p.rings });

      // Orbiting moon on larger non-barren worlds
      if (p.size >= 26) {
        const ma = this.time * 0.6 + p.angle;
        const mx = sx + Math.cos(ma) * (p.size + 14) * scale;
        const my = sy + Math.sin(ma) * (p.size + 10) * scale * 0.72;
        ctx.fillStyle = '#aeb6bf';
        ctx.beginPath(); ctx.arc(mx, my, 3.2 * scale, 0, Math.PI * 2); ctx.fill();
      }

      const isHov = p.id === this.hoveredPlanetId || p.id === this.autoTargetPlanetId;
      const hasRelic = p.relicId && !state.relics.includes(p.relicId);
      const pr = p.size * scale;
      if (isHov || p.hasStarbase || p.contactId || hasRelic) {
        ctx.strokeStyle = isHov ? '#f0be6a' : p.hasStarbase ? '#56b8d6' : hasRelic ? '#7cd4ff' : 'rgba(229,161,59,0.55)';
        ctx.lineWidth = isHov ? 1.8 : 1.1;
        ctx.beginPath(); ctx.arc(sx, sy, pr + 9, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.font = `${isHov ? '700' : '600'} 11px "Rajdhani", sans-serif`; ctx.textAlign = 'center';
      ctx.fillStyle = isHov ? '#f8d284' : 'rgba(222,232,246,0.9)';
      ctx.fillText(p.name.toUpperCase(), sx, sy + pr + 20);
      if (p.hasStarbase) { ctx.font = '600 9px "IBM Plex Mono", monospace'; ctx.fillStyle = '#6ad4f2'; ctx.fillText('STARBASE', sx, sy + pr + 32); }
      else if (hasRelic) { ctx.font = '600 9px "IBM Plex Mono", monospace'; ctx.fillStyle = '#8fe2ff'; ctx.fillText('ANOMALY', sx, sy + pr + 32); }
      else if (p.contactId) { ctx.font = '600 9px "IBM Plex Mono", monospace'; ctx.fillStyle = '#f0b860'; ctx.fillText('CONTACT', sx, sy + pr + 32); }
    }

    const fx = cx + this.shipX * scale;
    const fy = cy + this.shipY * scale;
    const sLen = Math.max(1, Math.hypot(this.shipX, this.shipY));
    r.drawShip({ classId: 'flagship', sx: fx, sy: fy, size: 56 * scale, heading: this.shipHeading, sunDir: [-this.shipX / sLen, -this.shipY / sLen], time: this.time });
  }
}
