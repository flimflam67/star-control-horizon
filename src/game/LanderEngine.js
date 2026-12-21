// Playable orbital-drop Planetary Surface Mining Lander mini-game.
// Fly across parallax geological terrain, harvest RU mineral deposits & Precursor relics
// with a thermal extraction beam, dodge magma/storm hazards, and extract to orbit!

import { PLANET_ARCHETYPES, RELICS } from '../data/galaxy.js';

export class LanderEngine {
  constructor(renderer, audio, input) {
    this.renderer = renderer;
    this.audio = audio;
    this.input = input;
    this.active = false;
    this.planet = null;
    this.arch = null;
    this.time = 0;

    this.x = 0;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.hull = 100;
    this.maxHull = 100;
    this.cargo = 0;
    this.maxCargo = 100;
    this.ruCollected = 0;
    this.relicFound = null;

    this.nodes = [];
    this.hazards = [];
    this.sparks = [];
    this.terrainPts = [];
    this.miningTarget = null;
    this.onExtract = null;
    this.onHudUpdate = null;
    this._hudTimer = 0;
  }

  start(planet, state, onExtract) {
    this.active = true;
    this.planet = planet;
    this.arch = PLANET_ARCHETYPES[planet.type] || PLANET_ARCHETYPES.barren;
    this.onExtract = onExtract;
    this.time = 0;
    this.hull = 100;
    this.maxHull = 100;
    this.fuel = 100;
    this.cargo = 0;
    this.maxCargo = 100;
    this.ruCollected = 0;
    this.bioCollected = 0;
    this.relicFound = null;
    this.sparks = [];
    this.hazards = [];
    this.bioNodes = [];
    this.lightningTimer = 4.0;
    this.lightningBolt = null;
    this.miningTarget = null;

    const w = this.renderer.width;
    const h = this.renderer.height;
    this.x = w * 0.18;
    this.y = h * 0.25;
    this.vx = 0;
    this.vy = 0;

    this.terrainPts = [];
    const segs = 36;
    for (let i = 0; i <= segs; i++) {
      const px = (i / segs) * w;
      const base = h * 0.72 + Math.sin(i * 0.55) * 28 + Math.cos(i * 1.15) * 18 + (Math.random() - 0.5) * 12;
      this.terrainPts.push({ x: px, y: Math.min(h - 68, Math.max(h * 0.54, base)) });
    }

    const alreadyMined = state.planetMined[planet.id] || 0;
    const remainingRU = Math.max(0, (planet.ruValue || 0) - alreadyMined);
    const count = remainingRU > 0 ? Math.max(2, Math.min(8, planet.deposits || 4)) : 0;
    const perNode = count > 0 ? Math.round(remainingRU / count) : 0;

    this.nodes = [];
    for (let i = 0; i < count; i++) {
      const t = (i + 1) / (count + 1);
      const px = w * (0.1 + t * 0.8);
      this.nodes.push({ x: px, y: this._terrainYAt(px), ru: perNode, hp: 1.0, collected: false, isRelic: false });
    }

    // Roaming biological lifeform specimens on habitable / cryo / volcanic worlds
    const bioDone = state.planetBioCollected?.[planet.id] || 0;
    if ((planet.type === 'terran' || planet.type === 'ice' || planet.type === 'volcanic') && bioDone < 3) {
      for (let i = 0; i < 3 - bioDone; i++) {
        const bx = w * (0.2 + Math.random() * 0.65);
        this.bioNodes.push({ x: bx, y: this._terrainYAt(bx) - 10, vx: (Math.random() > 0.5 ? 1 : -1) * 42, bio: 1, hp: 0.7, collected: false });
      }
    }

    if (planet.relicId && !state.relics.includes(planet.relicId)) {
      const rx = w * 0.62;
      this.nodes.push({ x: rx, y: this._terrainYAt(rx), ru: 150, hp: 1.0, collected: false, isRelic: true, relicId: planet.relicId });
    }

    const hazCount = this.arch.hazardType === 'magma' ? 4 : this.arch.hazardType === 'storm' ? 3 : 2;
    for (let i = 0; i < hazCount; i++) {
      this.hazards.push({
        x: w * (0.18 + Math.random() * 0.68),
        y: h * (0.34 + Math.random() * 0.34),
        vx: (Math.random() - 0.5) * 90,
        vy: this.arch.hazardType === 'magma' ? -70 - Math.random() * 50 : (Math.random() - 0.5) * 55,
        r: this.arch.hazardType === 'magma' ? 14 : 26,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  _terrainYAt(px) {
    if (this.terrainPts.length < 2) return this.renderer.height * 0.72;
    const w = this.renderer.width;
    const f = Math.max(0, Math.min(1, px / w)) * (this.terrainPts.length - 1);
    const i0 = Math.floor(f);
    const i1 = Math.min(this.terrainPts.length - 1, i0 + 1);
    const t = f - i0;
    return this.terrainPts[i0].y * (1 - t) + this.terrainPts[i1].y * t;
  }

  extractNow() {
    if (!this.active) return;
    this.active = false;
    this.audio.playUI('confirm');
    if (this.onExtract) {
      this.onExtract({
        planetId: this.planet.id,
        ru: this.ruCollected,
        bio: this.bioCollected,
        relicId: this.relicFound,
        hullLost: Math.round(this.maxHull - this.hull),
      });
    }
  }

  update(dt) {
    if (!this.active) return;
    this.time += dt;
    const w = this.renderer.width;
    const h = this.renderer.height;

    const ax = (this.input.isDown('KeyD', 'ArrowRight') ? 1 : 0) - (this.input.isDown('KeyA', 'ArrowLeft') ? 1 : 0);
    const ay = (this.input.isDown('KeyS', 'ArrowDown') ? 1 : 0) - (this.input.isDown('KeyW', 'ArrowUp') ? 1 : 0);

    let tx = ax; let ty = ay;
    if (tx === 0 && ty === 0 && this.input.mouseDownLeft) {
      const dx = this.input.mouseX - this.x; const dy = this.input.mouseY - this.y;
      const d = Math.hypot(dx, dy);
      if (d > 14) { tx = dx / d; ty = dy / d; }
    }

    if (this.fuel > 0) {
      this.vx += tx * 520 * dt;
      this.vy += (ty * 520 + 68) * dt;
      if (Math.abs(tx) > 0 || Math.abs(ty) > 0) this.fuel = Math.max(0, this.fuel - dt * 1.45);
    } else {
      this.vy += 120 * dt;
    }
    this.vx *= Math.pow(0.18, dt); this.vy *= Math.pow(0.18, dt);
    this.x = Math.max(36, Math.min(w - 36, this.x + this.vx * dt));
    this.y = Math.max(124, Math.min(h - 70, this.y + this.vy * dt));

    const groundY = this._terrainYAt(this.x) - 18;
    if (this.y > groundY) {
      this.y = groundY;
      if (this.vy > 190) { this.hull -= 8; this.audio.playHit(false, false); }
      this.vy = Math.min(0, this.vy * -0.2);
    }

    // Roaming biological specimen creatures
    for (const b of this.bioNodes) {
      if (b.collected) continue;
      b.x += b.vx * dt;
      if (b.x < 60 || b.x > w - 60) b.vx *= -1;
      b.y = this._terrainYAt(b.x) - 10 - Math.abs(Math.sin(this.time * 5 + b.x * 0.04)) * 6;
    }

    // Auto-beam mines mineral veins, relics, OR dart-stuns bio specimens!
    this.miningTarget = null;
    for (const n of this.nodes) {
      if (n.collected) continue;
      if (Math.hypot(n.x - this.x, n.y - this.y) < 108) {
        this.miningTarget = n;
        n.hp -= dt * 1.15;
        if (Math.random() < 0.55) {
          this.sparks.push({ x: n.x + (Math.random() - 0.5) * 16, y: n.y, vx: (this.x - n.x) * 2.2, vy: (this.y - n.y) * 2.2, life: 0.35, color: n.isRelic ? '#86ecff' : this.arch.oreColor });
        }
        if (n.hp <= 0) {
          n.collected = true; this.ruCollected += n.ru; this.cargo = Math.min(this.maxCargo, this.cargo + 16);
          if (n.isRelic) this.relicFound = n.relicId;
          this.audio.playMineTick();
        }
        break;
      }
    }
    if (!this.miningTarget) {
      for (const b of this.bioNodes) {
        if (b.collected) continue;
        if (Math.hypot(b.x - this.x, b.y - this.y) < 112) {
          this.miningTarget = { ...b, isBio: true };
          b.hp -= dt * 1.3;
          if (b.hp <= 0) { b.collected = true; this.bioCollected += b.bio; this.audio.playMineTick(); }
          break;
        }
      }
    }

    // Storm lightning telegraph + strike
    if (this.arch.hazardType === 'storm') {
      this.lightningTimer -= dt;
      if (this.lightningBolt) {
        this.lightningBolt.life -= dt;
        if (this.lightningBolt.life <= 0) this.lightningBolt = null;
      }
      if (this.lightningTimer <= 0) {
        this.lightningTimer = 4.5 + Math.random() * 2.5;
        const lx = 80 + Math.random() * (w - 160);
        this.lightningBolt = { x: lx, life: 0.35 };
        if (Math.abs(this.x - lx) < 42) { this.hull -= 14; this.audio.playHit(false, true); }
      }
    }

    for (const hz of this.hazards) {
      hz.phase += dt * 2.4;
      hz.x += hz.vx * dt; hz.y += hz.vy * dt;
      if (this.arch.hazardType === 'magma') {
        if (hz.y < h * 0.24) { hz.y = this._terrainYAt(hz.x) - 10; hz.x = w * (0.14 + Math.random() * 0.72); }
      } else {
        if (hz.x < 40 || hz.x > w - 40) hz.vx *= -1;
        if (hz.y < 100 || hz.y > h * 0.68) hz.vy *= -1;
      }
      if (Math.hypot(hz.x - this.x, hz.y - this.y) < hz.r + 14) {
        this.hull -= 22 * dt;
        if (Math.random() < dt * 6) this.audio.playHit(false, false);
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i]; s.life -= dt; s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.life <= 0) this.sparks.splice(i, 1);
    }

    if (this.hull <= 0 || this.fuel <= 0) {
      if (this.hull <= 0) this.ruCollected = Math.round(this.ruCollected * 0.45);
      this.extractNow();
    }
    if (this.input.consume('KeyE', 'Enter')) this.extractNow();

    this._hudTimer -= dt;
    if (this._hudTimer <= 0 && this.onHudUpdate) {
      this._hudTimer = 0.08;
      this.onHudUpdate({
        planetName: this.planet.name,
        hull: Math.round(this.hull),
        fuel: Math.round(this.fuel),
        ru: this.ruCollected,
        bio: this.bioCollected,
        remainingNodes: this.nodes.filter((n) => !n.collected).length + this.bioNodes.filter((b) => !b.collected).length,
        relicFound: this.relicFound ? RELICS[this.relicFound]?.name : null,
      });
    }
  }

  render() {
    if (!this.active) return;
    const r = this.renderer;
    const w = r.width;
    const h = r.height;
    r.clearFX();
    const ctx = r.fx;

    // Atmospheric gradient sky
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#04070f');
    sky.addColorStop(0.52, this.arch.terrainLow);
    sky.addColorStop(1, '#08080a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Faint starfield peeking through upper thin atmosphere
    ctx.fillStyle = 'rgba(220,235,252,0.55)';
    for (let i = 0; i < 65; i++) {
      const sx = ((i * 193.7) % w);
      const sy = ((i * 97.3) % (h * 0.45));
      const a = 0.25 + ((i * 31) % 60) / 100;
      ctx.globalAlpha = a;
      ctx.fillRect(sx, sy, i % 7 === 0 ? 2 : 1.2, i % 7 === 0 ? 2 : 1.2);
    }
    ctx.globalAlpha = 1;

    // Warm orbital sun halo & atmospheric scattering shafts
    const hg = ctx.createRadialGradient(w * 0.72, h * 0.26, 12, w * 0.72, h * 0.26, w * 0.65);
    hg.addColorStop(0, `rgba(${Math.round(this.arch.atmoColor[0] * 255)},${Math.round(this.arch.atmoColor[1] * 255)},${Math.round(this.arch.atmoColor[2] * 255)},0.32)`);
    hg.addColorStop(0.45, `rgba(${Math.round(this.arch.atmoColor[0] * 255)},${Math.round(this.arch.atmoColor[1] * 255)},${Math.round(this.arch.atmoColor[2] * 255)},0.08)`);
    hg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = hg;
    ctx.fillRect(0, 0, w, h);

    // Distant ridge range with aerial perspective haze
    const farG = ctx.createLinearGradient(0, h * 0.48, 0, h * 0.78);
    farG.addColorStop(0, 'rgba(255,255,255,0.08)');
    farG.addColorStop(1, this.arch.terrainLow);
    ctx.fillStyle = farG;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w + 32; x += 28) {
      ctx.lineTo(x, h * 0.56 + Math.sin(x * 0.007 + 1.2) * 44 + Math.cos(x * 0.019) * 18 + Math.sin(x * 0.05) * 6);
    }
    ctx.lineTo(w + 32, h);
    ctx.closePath();
    ctx.fill();

    // Mid parallax basalt cliff ridge
    ctx.fillStyle = this.arch.terrainMid;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w + 32; x += 24) {
      ctx.lineTo(x, h * 0.64 + Math.sin(x * 0.009 + 3.1) * 32 + Math.cos(x * 0.025) * 14);
    }
    ctx.lineTo(w + 32, h);
    ctx.closePath();
    ctx.fill();

    // Subtle ground mist separating mid cliffs from playable foreground
    const mist = ctx.createLinearGradient(0, h * 0.58, 0, h * 0.76);
    mist.addColorStop(0, 'rgba(0,0,0,0)');
    mist.addColorStop(1, `rgba(${Math.round(this.arch.atmoColor[0] * 255)},${Math.round(this.arch.atmoColor[1] * 255)},${Math.round(this.arch.atmoColor[2] * 255)},0.11)`);
    ctx.fillStyle = mist;
    ctx.fillRect(0, h * 0.58, w, h * 0.22);

    // Foreground walkable/mineable terrain crust with geological strata bands
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (const pt of this.terrainPts) ctx.lineTo(pt.x, pt.y);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.clip();

    const tg = ctx.createLinearGradient(0, h * 0.55, 0, h);
    tg.addColorStop(0, this.arch.terrainTop);
    tg.addColorStop(0.35, this.arch.terrainMid);
    tg.addColorStop(1, '#09090b');
    ctx.fillStyle = tg;
    ctx.fillRect(0, h * 0.5, w, h * 0.5);

    // Layered sedimentary rock strata & pebble texture
    for (let band = 0; band < 7; band++) {
      ctx.strokeStyle = band % 2 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.28)';
      ctx.lineWidth = 6 + (band % 3) * 4;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 36) {
        const y = this._terrainYAt(x) + 18 + band * 24 + Math.sin(x * 0.014 + band) * 7;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    for (let i = 0; i < 120; i++) {
      const rx = (i * 89.3) % w;
      const ry = this._terrainYAt(rx) + 8 + ((i * 53.7) % 160);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255,245,230,0.06)' : 'rgba(0,0,0,0.22)';
      ctx.fillRect(rx, ry, 3 + (i % 4), 2);
    }
    ctx.restore();

    // Sunlit specular rim edge along crust surface
    ctx.strokeStyle = `rgba(${Math.round(this.arch.atmoColor[0] * 255)},${Math.round(this.arch.atmoColor[1] * 255)},${Math.round(this.arch.atmoColor[2] * 255)},0.48)`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    this.terrainPts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.stroke();

    // Mineral deposits & Precursor relics
    for (const n of this.nodes) {
      if (n.collected) continue;
      const pulse = 0.8 + 0.2 * Math.sin(this.time * 4 + n.x);
      const col = n.isRelic ? '#86ecff' : this.arch.oreColor;
      const glow = ctx.createRadialGradient(n.x, n.y - 6, 2, n.x, n.y - 6, n.isRelic ? 54 : 32);
      glow.addColorStop(0, col);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(n.x, n.y - 6, n.isRelic ? 54 : 32, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = col;
      ctx.beginPath();
      if (n.isRelic) {
        ctx.moveTo(n.x, n.y - 28 * pulse);
        ctx.lineTo(n.x + 12, n.y - 8);
        ctx.lineTo(n.x, n.y + 4);
        ctx.lineTo(n.x - 12, n.y - 8);
      } else {
        ctx.moveTo(n.x, n.y - 16);
        ctx.lineTo(n.x + 10, n.y + 2);
        ctx.lineTo(n.x - 10, n.y + 2);
      }
      ctx.closePath();
      ctx.fill();

      ctx.font = '600 10px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#e8f4ff';
      ctx.fillText(n.isRelic ? 'PRECURSOR RELIC' : `${n.ru} RU`, n.x, n.y - 32);
    }

    // Hazards (magma plumes / atmospheric plasma storms)
    for (const hz of this.hazards) {
      const hg2 = ctx.createRadialGradient(hz.x, hz.y, 2, hz.x, hz.y, hz.r * 1.55);
      if (this.arch.hazardType === 'magma') {
        hg2.addColorStop(0, '#fff2c2');
        hg2.addColorStop(0.38, 'rgba(255,96,32,0.88)');
        hg2.addColorStop(1, 'rgba(255,64,20,0)');
      } else {
        hg2.addColorStop(0, 'rgba(210,242,255,0.72)');
        hg2.addColorStop(0.48, 'rgba(95,155,215,0.34)');
        hg2.addColorStop(1, 'rgba(60,100,160,0)');
      }
      ctx.fillStyle = hg2;
      ctx.beginPath();
      ctx.arc(hz.x, hz.y, hz.r * 1.55, 0, Math.PI * 2);
      ctx.fill();
    }

    // Roaming bio-specimen creatures
    for (const b of this.bioNodes) {
      if (b.collected) continue;
      ctx.save();
      const glow = ctx.createRadialGradient(b.x, b.y, 1, b.x, b.y, 18);
      glow.addColorStop(0, '#96ffbe');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(b.x, b.y, 18, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#62e89a';
      ctx.beginPath(); ctx.ellipse(b.x, b.y, 9, 6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.font = '600 9px "IBM Plex Mono", monospace'; ctx.textAlign = 'center';
      ctx.fillStyle = '#b4ffd0'; ctx.fillText('BIO', b.x, b.y - 12);
      ctx.restore();
    }

    // Storm lightning discharge
    if (this.lightningBolt) {
      ctx.save();
      ctx.strokeStyle = `rgba(215, 240, 255, ${this.lightningBolt.life * 2.8})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      const lx = this.lightningBolt.x;
      ctx.moveTo(lx, 0);
      ctx.lineTo(lx - 18, h * 0.25);
      ctx.lineTo(lx + 16, h * 0.5);
      ctx.lineTo(lx, this._terrainYAt(lx));
      ctx.stroke();
      ctx.restore();
    }

    // Drifting surface dust motes
    ctx.fillStyle = 'rgba(240,228,210,0.22)';
    for (let i = 0; i < 24; i++) {
      const dx = ((i * 117 + this.time * (18 + (i % 5) * 6)) % w);
      const dy = h * 0.42 + Math.sin(this.time * 0.7 + i) * 32 + ((i * 41) % (h * 0.35));
      ctx.beginPath();
      ctx.arc(dx, dy, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Active mining extraction beam (multi-ribbon thermal glow)
    if (this.miningTarget) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = this.miningTarget.isRelic ? '#86ecff' : this.arch.oreColor;
      ctx.globalAlpha = 0.32;
      ctx.lineWidth = 14 + Math.sin(this.time * 28) * 3;
      ctx.beginPath();
      ctx.moveTo(this.x, this.y + 8);
      ctx.lineTo(this.miningTarget.x, this.miningTarget.y - 6);
      ctx.stroke();
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(this.x, this.y + 8);
      ctx.lineTo(this.miningTarget.x, this.miningTarget.y - 6);
      ctx.stroke();
      ctx.restore();
    }

    // Soft lander shadow projected straight down onto terrain
    const groundY = this._terrainYAt(this.x);
    const alt = Math.max(0, groundY - this.y);
    const shAlpha = Math.max(0.08, 0.55 - alt / 420);
    ctx.fillStyle = `rgba(0,0,0,${shAlpha})`;
    ctx.beginPath();
    ctx.ellipse(this.x, groundY + 1, Math.max(10, 26 - alt * 0.04), 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sparks
    for (const s of this.sparks) {
      ctx.globalAlpha = Math.max(0, s.life * 2.5);
      ctx.fillStyle = s.color;
      ctx.fillRect(s.x - 2, s.y - 2, 4, 4);
    }
    ctx.globalAlpha = 1;

    // Industrial realistic mining lander craft
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(Math.max(-0.28, Math.min(0.28, this.vx * 0.0012)));
    // Landing struts
    ctx.strokeStyle = '#9aa6b4';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-10, 6); ctx.lineTo(-18, 17);
    ctx.moveTo(10, 6); ctx.lineTo(18, 17);
    ctx.stroke();
    // Hull capsule
    ctx.fillStyle = '#c8d2dc';
    ctx.strokeStyle = '#1f262e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-12, -10); ctx.lineTo(12, -10); ctx.lineTo(16, 8); ctx.lineTo(-16, 8);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // Gold foil core band & visor
    ctx.fillStyle = '#d4a04a';
    ctx.fillRect(-13, 2, 26, 5);
    ctx.fillStyle = '#38a4d4';
    ctx.fillRect(-7, -6, 14, 5);
    // Thruster glow
    if (this.input.isDown('KeyW', 'ArrowUp') || this.vy < -25) {
      ctx.fillStyle = 'rgba(130,210,255,0.85)';
      ctx.beginPath();
      ctx.moveTo(-7, 10); ctx.lineTo(7, 10); ctx.lineTo(0, 26 + Math.random() * 8);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}
