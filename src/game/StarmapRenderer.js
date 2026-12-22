// Interactive dual-dimension Starmap (HyperSpace & QuasiSpace) with territorial envelopes,
// dimensional portal gateways, sector liberation rings, jump cost plotting, and patrol fleets.

import {
  STAR_SYSTEMS,
  TERRITORY_ZONES,
  QUASISPACE_LINKS,
  PORTAL_LINKS,
} from '../data/galaxy.js';
import { FACTIONS } from '../data/ships.js';
import { calcJumpCost, getSystemById } from './GameState.js';

const MAP_BOUNDS = (() => {
  const xs = STAR_SYSTEMS.map((s) => s.x);
  const ys = STAR_SYSTEMS.map((s) => s.y);
  const minX = Math.min(80, ...xs) - 45;
  const maxX = Math.max(920, ...xs) + 45;
  const minY = Math.min(50, ...ys) - 35;
  const maxY = Math.max(590, ...ys) + 35;
  return {
    minX,
    maxX,
    minY,
    maxY,
    spanX: Math.max(100, maxX - minX),
    spanY: Math.max(100, maxY - minY),
  };
})();

const PORTAL_BY_SYSTEM = (() => {
  const map = new Map();
  for (const link of (PORTAL_LINKS || [])) {
    if (!map.has(link.from)) map.set(link.from, []);
    if (!map.has(link.to)) map.set(link.to, []);
    map.get(link.from).push(link);
    map.get(link.to).push(link);
  }
  return map;
})();

function isPortalUnlocked(link, state) {
  if (!link) return false;
  if (!link.requiresRelic && !link.requiresFlag) return true;
  if (link.requiresRelic && state?.relics?.includes(link.requiresRelic)) return true;
  if (link.requiresFlag && state?.flags?.[link.requiresFlag]) return true;
  if (link.requiresFlag === 'quasi_unlocked' && state?.quasiUnlocked) return true;
  return false;
}

export class StarmapEngine {
  constructor(renderer, audio) {
    this.renderer = renderer;
    this.audio = audio;
    this.selectedSystemId = 'sol';
    this.hoveredSystemId = null;
    this.activeDimension = 'hyperspace';
    this.time = 0;
    this.warpAnim = 0;
    this.warpTarget = null;
    this.onJumpFinish = null;
  }

  setDimension(dim) {
    this.activeDimension = dim === 'quasispace' ? 'quasispace' : 'hyperspace';
  }

  _mapRect() {
    const w = this.renderer.width;
    const h = this.renderer.height;
    // Mathematically keeps every system in BOTH dimensions strictly inside [24..w-294, 72..h-32]
    const padLeft = 28;
    const padRight = 300;
    const padTop = 76;
    const padBot = 36;
    const availW = Math.max(120, w - padLeft - padRight);
    const availH = Math.max(120, h - padTop - padBot);
    const scale = Math.min(1.25, availW / MAP_BOUNDS.spanX, availH / MAP_BOUNDS.spanY);
    const ox = padLeft + (availW - MAP_BOUNDS.spanX * scale) * 0.5 - MAP_BOUNDS.minX * scale;
    const oy = padTop + (availH - MAP_BOUNDS.spanY * scale) * 0.5 - MAP_BOUNDS.minY * scale;
    return { ox, oy, scale, padLeft, padRight, padTop, padBot };
  }

  toScreen(x, y) {
    const m = this._mapRect();
    return { x: m.ox + x * m.scale, y: m.oy + y * m.scale, scale: m.scale };
  }

  pickSystem(mx, my, dimension = null) {
    const dim = dimension || this.activeDimension || 'hyperspace';
    let best = null;
    let bestD = 30;
    for (const s of STAR_SYSTEMS) {
      if ((s.dimension || 'hyperspace') !== dim) continue;
      const p = this.toScreen(s.x, s.y);
      const d = Math.hypot(mx - p.x, my - p.y);
      if (d < bestD) { bestD = d; best = s; }
    }
    return best;
  }

  _checkPatrolIntercept(from, to, state) {
    if (!from || !to || to.id === 'sol') return null;
    const dim = from.dimension || 'hyperspace';
    if ((to.dimension || 'hyperspace') !== dim) return null;
    for (const p of (state?.patrols || [])) {
      if ((p.dimension || 'hyperspace') !== dim) continue;
      if (state.allies?.includes(p.faction)) continue;
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const lenSq = Math.max(1, dx * dx + dy * dy);
      const t = Math.max(0.15, Math.min(0.85, ((p.x - from.x) * dx + (p.y - from.y) * dy) / lenSq));
      const cx = from.x + t * dx;
      const cy = from.y + t * dy;
      if (Math.hypot(p.x - cx, p.y - cy) < 58) return p;
    }
    return null;
  }

  startJump(state, targetSystemId, onFinish) {
    if (this.warpAnim > 0) return false;
    const from = getSystemById(state.currentSystemId);
    const to = getSystemById(targetSystemId);
    if (!from || !to || from.id === to.id) return false;
    const cost = calcJumpCost(from, to, state);
    if (state.fuel < cost.fuel) {
      this.audio?.playUI?.('alert');
      return { error: `INSUFFICIENT FUEL (${cost.fuel} needed, ${state.fuel} available). Use Emergency Tow or mine ore.` };
    }
    const interceptPatrol = (cost.isQuasiSpace || cost.isPortal) ? null : this._checkPatrolIntercept(from, to, state);
    this.warpAnim = 1.0;
    this.warpTarget = { to, cost, interceptPatrol };
    this.onJumpFinish = onFinish;
    this.audio?.playWarp?.();
    return { ok: true };
  }

  update(dt, state) {
    this.time += dt;
    for (const p of (state?.patrols || [])) {
      p.angle += p.speed * dt;
      p.x = p.homeX + Math.cos(p.angle) * p.radius;
      p.y = p.homeY + Math.sin(p.angle) * p.radius * 0.72;
    }
    if (this.warpAnim > 0) {
      this.warpAnim = Math.max(0, this.warpAnim - dt * 1.15);
      if (this.warpAnim === 0 && this.onJumpFinish && this.warpTarget) {
        const cb = this.onJumpFinish;
        const t = this.warpTarget;
        this.onJumpFinish = null;
        this.warpTarget = null;
        cb(t.to, t.cost, t.interceptPatrol);
      }
    }
  }

  _drawQuasiBackdrop(ctx, m, w, h) {
    const cx = m.ox + 510 * m.scale;
    const cy = m.oy + 320 * m.scale;
    const rMain = Math.max(w, h) * 0.56;

    // Iridescent teal-violet nebula clouds
    const n1 = ctx.createRadialGradient(cx - 120 * m.scale, cy - 80 * m.scale, 18, cx - 120 * m.scale, cy - 80 * m.scale, rMain * 0.78);
    n1.addColorStop(0, 'rgba(64, 218, 224, 0.14)');
    n1.addColorStop(0.45, 'rgba(98, 72, 198, 0.09)');
    n1.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = n1;
    ctx.fillRect(0, 0, w, h);

    const n2 = ctx.createRadialGradient(cx + 150 * m.scale, cy + 70 * m.scale, 16, cx + 150 * m.scale, cy + 70 * m.scale, rMain * 0.68);
    n2.addColorStop(0, 'rgba(182, 102, 255, 0.13)');
    n2.addColorStop(0.5, 'rgba(42, 156, 178, 0.06)');
    n2.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = n2;
    ctx.fillRect(0, 0, w, h);

    // Subtle hexagonal rift coordinate grid
    const hexR = Math.max(28, 48 * m.scale);
    const dx = hexR * 1.5;
    const dy = hexR * Math.sqrt(3);
    ctx.strokeStyle = 'rgba(124, 222, 238, 0.065)';
    ctx.lineWidth = 1;
    const rightBound = w - m.padRight + 24;
    ctx.save();
    ctx.beginPath();
    ctx.rect(m.padLeft - 12, m.padTop - 16, Math.max(100, rightBound - m.padLeft), h - m.padTop - m.padBot + 28);
    ctx.clip();
    let col = 0;
    for (let x = m.padLeft - hexR; x < rightBound + hexR; x += dx) {
      const yOff = (col % 2) * (dy * 0.5);
      for (let y = m.padTop - dy; y < h - m.padBot + dy; y += dy) {
        const hy = y + yOff;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          const px = x + Math.cos(a) * hexR;
          const py = hy + Math.sin(a) * hexR;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }
      col++;
    }
    ctx.restore();

    // Pulsing rift coordinate rings centered on Architect Core / singularity nexus
    const coreP = this.toScreen(535, 295);
    for (let i = 0; i < 4; i++) {
      const rad = (135 + i * 145) * m.scale;
      const pulse = 0.08 + 0.03 * Math.sin(this.time * 1.4 - i * 0.9);
      ctx.strokeStyle = i % 2 === 0 ? `rgba(94, 240, 232, ${pulse})` : `rgba(176, 118, 255, ${pulse})`;
      ctx.lineWidth = 1.1;
      ctx.setLineDash([8, 12]);
      ctx.beginPath();
      ctx.arc(coreP.x, coreP.y, rad, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  _drawZoneFill(z) {
    const f = z.faction;
    if (f === 'kohrah') return 'rgba(224,103,58,0.075)';
    if (f === 'urquan') return 'rgba(94,184,146,0.07)';
    if (f === 'human') return 'rgba(86,184,214,0.075)';
    if (f === 'chenjesu') return 'rgba(124,212,255,0.075)';
    if (f === 'chmmr') return 'rgba(158,232,255,0.085)';
    if (f === 'precursor') return 'rgba(124,245,230,0.085)';
    if (f === 'yehat') return 'rgba(201,80,80,0.07)';
    if (f === 'pkunk') return 'rgba(139,209,156,0.075)';
    if (f === 'orz') return 'rgba(216,130,72,0.075)';
    if (f === 'mycon') return 'rgba(217,88,79,0.07)';
    if (f === 'ilwrath') return 'rgba(184,66,56,0.075)';
    return 'rgba(212,166,82,0.06)';
  }

  render(state, opts = {}) {
    const r = this.renderer;
    const dim = (opts.dimension || state?.dimension || 'hyperspace') === 'quasispace' ? 'quasispace' : 'hyperspace';
    const isQuasi = dim === 'quasispace';
    this.activeDimension = dim;

    const bgTint = isQuasi ? [0.64, 0.96, 1.50] : [0.84, 0.96, 1.14];
    const camSeed = (state?.currentSystemId?.length || 4) * 100 + (isQuasi ? 777 : 0);
    r.drawBackground(camSeed, this.time * (isQuasi ? 6.5 : 4), this.time, this.warpAnim * 1.4, bgTint);
    r.clearFX();

    const ctx = r.fx;
    const m = this._mapRect();
    const cur = getSystemById(state?.currentSystemId || 'sol');
    const sel = getSystemById(this.selectedSystemId || state?.currentSystemId || 'sol');

    const visibleSystems = STAR_SYSTEMS.filter((s) => (s.dimension || 'hyperspace') === dim);
    const visibleZones = TERRITORY_ZONES.filter((z) => (z.dimension || 'hyperspace') === dim);
    const visibleLinks = (QUASISPACE_LINKS || []).filter((q) => (q.dimension || 'hyperspace') === dim);
    const visiblePatrols = (state?.patrols || []).filter((p) => (p.dimension || 'hyperspace') === dim);

    ctx.save();

    if (isQuasi) {
      this._drawQuasiBackdrop(ctx, m, r.width, r.height);
    } else {
      // HyperSpace deep slate/amber-blue radial grid centered on Sol
      const solP = this.toScreen(225, 350);
      ctx.strokeStyle = 'rgba(148, 180, 212, 0.085)';
      ctx.lineWidth = 1;
      for (const rad of [180, 360, 540, 720]) {
        ctx.beginPath();
        ctx.arc(solP.x, solP.y, rad * m.scale, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Subtle amber-blue depth tint near outer purge sector
      const amb = ctx.createRadialGradient(r.width * 0.52, r.height * 0.48, 60, r.width * 0.52, r.height * 0.48, Math.max(r.width, r.height) * 0.6);
      amb.addColorStop(0, 'rgba(54, 92, 138, 0.05)');
      amb.addColorStop(0.6, 'rgba(196, 132, 64, 0.035)');
      amb.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = amb;
      ctx.fillRect(0, 0, r.width, r.height);
    }

    // Territory envelopes scoped to active dimension
    for (const z of visibleZones) {
      const f = FACTIONS[z.faction] || FACTIONS.neutral;
      const p = this.toScreen(z.x, z.y);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.fillStyle = this._drawZoneFill(z);
      ctx.strokeStyle = `${f.color}${isQuasi ? '44' : '33'}`;
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 6]);
      const growth = z.faction === 'kohrah' ? 1 + ((state?.kohrahThreat || 0) / 100) * 0.24 : 1;
      ctx.beginPath();
      ctx.ellipse(0, 0, z.rx * m.scale * growth, z.ry * m.scale * growth, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = `${f.color}aa`;
      ctx.font = `600 ${Math.max(9.5, Math.round(10.5 * Math.max(0.82, m.scale)))}px "IBM Plex Mono", monospace`;
      ctx.textAlign = 'center';
      const lblY = (z.faction === 'urquan' || z.faction === 'mycon' || z.faction === 'chmmr')
        ? -z.ry * m.scale * growth + 13
        : z.ry * m.scale * growth - (z.faction === 'chenjesu' ? 12 : 8);
      ctx.fillText(z.label, 0, lblY);
      ctx.restore();
    }

    // Navigation constellation links (within active dimension only)
    ctx.strokeStyle = isQuasi ? 'rgba(130, 212, 240, 0.16)' : 'rgba(145, 178, 210, 0.12)';
    ctx.lineWidth = 1;
    for (let i = 0; i < visibleSystems.length; i++) {
      for (let j = i + 1; j < visibleSystems.length; j++) {
        const a = visibleSystems[i];
        const b = visibleSystems[j];
        if (Math.hypot(a.x - b.x, a.y - b.y) < 195) {
          const pa = this.toScreen(a.x, a.y);
          const pb = this.toScreen(b.x, b.y);
          ctx.beginPath();
          ctx.moveTo(pa.x, pa.y);
          ctx.lineTo(pb.x, pb.y);
          ctx.stroke();
        }
      }
    }

    // Fast-travel conduits & trade lanes within active dimension
    for (const q of visibleLinks) {
      const unlocked = !q.requiresRelic || state?.relics?.includes(q.requiresRelic);
      if (!unlocked) continue;
      const fromSys = getSystemById(q.from);
      const toSys = getSystemById(q.to);
      if (!fromSys || !toSys) continue;
      if ((fromSys.dimension || 'hyperspace') !== dim || (toSys.dimension || 'hyperspace') !== dim) continue;
      const a = this.toScreen(fromSys.x, fromSys.y);
      const b = this.toScreen(toSys.x, toSys.y);
      ctx.strokeStyle = isQuasi ? 'rgba(154, 126, 255, 0.52)' : 'rgba(124, 212, 255, 0.45)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Plotted jump trajectory arc (same-dimension preview)
    const curInDim = cur && (cur.dimension || 'hyperspace') === dim;
    const selInDim = sel && (sel.dimension || 'hyperspace') === dim;
    if (sel && cur && sel.id !== cur.id && curInDim && selInDim) {
      const a = this.toScreen(cur.x, cur.y);
      const b = this.toScreen(sel.x, sel.y);
      const cost = calcJumpCost(cur, sel, state);
      const canAfford = (state?.fuel ?? 0) >= cost.fuel;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dLen = Math.max(1, Math.hypot(dx, dy));
      const nx = -dy / dLen;
      const ny = dx / dLen;
      const curveAmt = Math.min(68, Math.max(36, dLen * 0.24));
      const mx = (a.x + b.x) / 2 + nx * curveAmt;
      const my = (a.y + b.y) / 2 + ny * curveAmt;
      ctx.strokeStyle = canAfford
        ? (isQuasi ? 'rgba(116, 240, 232, 0.88)' : 'rgba(229, 161, 59, 0.88)')
        : 'rgba(217, 79, 61, 0.82)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(mx, my, b.x, b.y);
      ctx.stroke();
      ctx.setLineDash([]);

      const lx = 0.25 * a.x + 0.5 * mx + 0.25 * b.x;
      const ly = 0.25 * a.y + 0.5 * my + 0.25 * b.y;
      const pillText = `${cost.isQuasiSpace ? 'LANE ' : ''}-${cost.fuel} FUEL · +${cost.days}d`;
      ctx.font = '600 11px "IBM Plex Mono", monospace';
      const tw = ctx.measureText(pillText).width + 14;
      ctx.fillStyle = 'rgba(6, 10, 18, 0.90)';
      ctx.strokeStyle = canAfford
        ? (isQuasi ? 'rgba(116, 240, 232, 0.72)' : 'rgba(229, 161, 59, 0.72)')
        : 'rgba(217, 79, 61, 0.72)';
      ctx.lineWidth = 1;
      ctx.fillRect(lx - tw / 2, ly - 10, tw, 20);
      ctx.strokeRect(lx - tw / 2, ly - 10, tw, 20);
      ctx.fillStyle = canAfford ? (isQuasi ? '#8df7f0' : '#f6cb7e') : '#f28270';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pillText, lx, ly + 0.5);
      ctx.textBaseline = 'alphabetic';
    }

    // Wandering patrol fleet chevrons (scoped to active dimension)
    for (const p of visiblePatrols) {
      const pos = this.toScreen(p.x, p.y);
      const f = FACTIONS[p.faction] || FACTIONS.neutral;
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.fillStyle = f.color;
      ctx.strokeStyle = 'rgba(0,0,0,0.78)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(5, 5);
      ctx.lineTo(0, 2);
      ctx.lineTo(-5, 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Render Star Systems (scoped to active dimension)
    for (const s of visibleSystems) {
      const p = this.toScreen(s.x, s.y);
      const isCur = cur && s.id === cur.id;
      const isSel = sel && s.id === sel.id;
      const isHov = s.id === this.hoveredSystemId;
      const isBoss = !!(s.isFinalBoss || s.isAct2Boss);
      const isCaptured = state?.capturedSystems?.[s.id] === 'human';
      const portalLinks = PORTAL_BY_SYSTEM.get(s.id) || null;
      const hasPortal = !!(portalLinks && portalLinks.length);
      const portalOpen = hasPortal && portalLinks.some((lnk) => isPortalUnlocked(lnk, state));

      const [cr, cg, cb] = (s.starColor || [0.9, 0.94, 1.0]).map((v) => Math.round(v * 255));
      const baseR = (isBoss ? 10 : s.hasStarbase ? 8.5 : 6.5) * Math.max(0.76, m.scale);

      // Captured / liberated emerald-cyan sector ring
      if (isCaptured) {
        ctx.save();
        ctx.strokeStyle = 'rgba(54, 232, 184, 0.78)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(p.x, p.y, baseR * 2.55, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(86, 224, 214, 0.25)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, baseR * 2.55, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Dimensional Portal dual cyan/violet pulsing rings
      if (hasPortal) {
        const pulse = 0.94 + 0.08 * Math.sin(this.time * 3.8 + s.x * 0.05);
        const outerR = baseR * 2.95 * pulse;
        const innerR = baseR * 2.35;
        ctx.save();
        if (portalOpen) {
          ctx.strokeStyle = 'rgba(94, 240, 236, 0.85)';
          ctx.lineWidth = 1.7;
          ctx.setLineDash([7, 5]);
          ctx.beginPath();
          ctx.arc(p.x, p.y, outerR, this.time * 0.9, this.time * 0.9 + Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(182, 114, 255, 0.85)';
          ctx.lineWidth = 1.4;
          ctx.setLineDash([5, 6]);
          ctx.beginPath();
          ctx.arc(p.x, p.y, innerR, -this.time * 1.25, -this.time * 1.25 + Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);

          // Tiny crisp PORTAL pill tag
          const tagY = p.y - baseR * 3.0 - 7;
          ctx.font = '700 8.5px "IBM Plex Mono", monospace';
          const tw = 40;
          ctx.fillStyle = 'rgba(14, 18, 34, 0.86)';
          ctx.strokeStyle = 'rgba(116, 234, 255, 0.72)';
          ctx.lineWidth = 1;
          ctx.fillRect(p.x - tw * 0.5, tagY - 6, tw, 12);
          ctx.strokeRect(p.x - tw * 0.5, tagY - 6, tw, 12);
          ctx.fillStyle = '#8af7f2';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('PORTAL', p.x, tagY + 0.5);
          ctx.textBaseline = 'alphabetic';
        } else {
          ctx.strokeStyle = 'rgba(146, 130, 198, 0.45)';
          ctx.lineWidth = 1.2;
          ctx.setLineDash([3, 5]);
          ctx.beginPath();
          ctx.arc(p.x, p.y, baseR * 2.55, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          // Tiny locked diamond glyph above star
          const gy = p.y - baseR * 2.55 - 6;
          ctx.strokeStyle = 'rgba(168, 152, 214, 0.72)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(p.x, gy - 4);
          ctx.lineTo(p.x + 4, gy);
          ctx.lineTo(p.x, gy + 4);
          ctx.lineTo(p.x - 4, gy);
          ctx.closePath();
          ctx.stroke();
        }
        ctx.restore();
      }

      // Boss citadel threat halo
      if (isBoss) {
        const bCol = s.isAct2Boss ? '138, 240, 255' : '240, 102, 58';
        ctx.save();
        ctx.strokeStyle = `rgba(${bCol}, 0.58)`;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, baseR * 2.25, this.time * 0.7, this.time * 0.7 + Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // Glow corona
      const g = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, baseR * 3.8);
      g.addColorStop(0, `rgba(${cr},${cg},${cb},0.92)`);
      g.addColorStop(0.32, `rgba(${cr},${cg},${cb},0.32)`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, baseR * 3.8, 0, Math.PI * 2);
      ctx.fill();

      // Core star
      ctx.fillStyle = '#fffdf8';
      ctx.beginPath();
      ctx.arc(p.x, p.y, baseR * 0.62, 0, Math.PI * 2);
      ctx.fill();

      // Current position / selected / hover rings
      if (isCur) {
        const pulse = 1 + Math.sin(this.time * 4) * 0.14;
        ctx.strokeStyle = isQuasi ? '#7ef6ee' : '#56b8d6';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(p.x, p.y, baseR * 2.15 * pulse, 0, Math.PI * 2);
        ctx.stroke();
      } else if (isSel || isHov) {
        ctx.strokeStyle = isSel ? (isQuasi ? '#d6a4ff' : '#e5a13b') : 'rgba(220,235,248,0.55)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, baseR * 1.95, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Relic / garrison micro pip
      const hasUnclaimedRelic = (s.planets || []).some((pl) => pl.relicId && !state?.relics?.includes(pl.relicId));
      const hasGarrison = s.garrison && !state?.clearedGarrisons?.[s.id];
      if (hasUnclaimedRelic) {
        ctx.strokeStyle = isQuasi ? '#c49aff' : '#7cd4ff';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(p.x + baseR + 4, p.y - baseR - 5, 6, 6);
      } else if (hasGarrison && !isBoss) {
        ctx.fillStyle = '#d94f3d';
        ctx.beginPath();
        ctx.arc(p.x + baseR + 6, p.y - baseR - 2, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Name label (clean crisp spacing)
      const labelFontSz = Math.max(10.5, Math.round(12 * Math.max(0.84, m.scale)));
      ctx.font = `${isCur || isSel ? '700' : '500'} ${labelFontSz}px "Rajdhani", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = isCur
        ? (isQuasi ? '#8cfcf2' : '#86e2ff')
        : isSel
          ? (isQuasi ? '#dfbaff' : '#f4c56e')
          : isCaptured
            ? '#7cf0cc'
            : 'rgba(220, 232, 246, 0.90)';
      ctx.fillText(s.name.toUpperCase(), p.x, p.y + baseR + 14);
    }

    ctx.restore();
  }
}
