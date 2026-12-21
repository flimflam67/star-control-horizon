// Interactive astronomical HyperSpace Starmap with territorial envelopes,
// jump cost plotting, wandering patrol fleets, and cinematic hyperspace jump effect.

import { STAR_SYSTEMS, TERRITORY_ZONES, QUASISPACE_LINKS } from '../data/galaxy.js';
import { FACTIONS } from '../data/ships.js';
import { calcJumpCost, getSystemById } from './GameState.js';

export class StarmapEngine {
  constructor(renderer, audio) {
    this.renderer = renderer;
    this.audio = audio;
    this.selectedSystemId = 'sol';
    this.hoveredSystemId = null;
    this.time = 0;
    this.warpAnim = 0;
    this.warpTarget = null;
    this.onJumpFinish = null;
  }

  _mapRect() {
    const w = this.renderer.width;
    const h = this.renderer.height;
    const padX = Math.max(24, w * 0.04);
    const padTop = 78;
    const padBot = 46;
    const availW = Math.max(260, w - padX * 2 - 290);
    const availH = Math.max(240, h - padTop - padBot);
    const scale = Math.max(0.32, Math.min(1.25, availW / 990, availH / 640));
    const ox = padX + (availW - 990 * scale) * 0.5;
    const oy = padTop + (availH - 640 * scale) * 0.5;
    return { ox, oy, scale };
  }

  toScreen(x, y) {
    const m = this._mapRect();
    return { x: m.ox + x * m.scale, y: m.oy + y * m.scale, scale: m.scale };
  }

  pickSystem(mx, my) {
    let best = null;
    let bestD = 32;
    for (const s of STAR_SYSTEMS) {
      const p = this.toScreen(s.x, s.y);
      const d = Math.hypot(mx - p.x, my - p.y);
      if (d < bestD) { bestD = d; best = s; }
    }
    return best;
  }

  _checkPatrolIntercept(from, to, state) {
    if (to.id === 'sol') return null;
    for (const p of (state.patrols || [])) {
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
    if (!to || from.id === to.id) return false;
    const cost = calcJumpCost(from, to, state);
    if (state.fuel < cost.fuel) {
      this.audio.playUI('alert');
      return { error: `INSUFFICIENT FUEL (${cost.fuel} needed, ${state.fuel} available). Use Emergency Tow or mine ore.` };
    }
    const interceptPatrol = cost.isQuasiSpace ? null : this._checkPatrolIntercept(from, to, state);
    this.warpAnim = 1.0;
    this.warpTarget = { to, cost, interceptPatrol };
    this.onJumpFinish = onFinish;
    this.audio.playWarp();
    return { ok: true };
  }

  update(dt, state) {
    this.time += dt;
    for (const p of (state.patrols || [])) {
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

  render(state) {
    const r = this.renderer;
    r.drawBackground(state.currentSystemId.length * 100, this.time * 4, this.time, this.warpAnim * 1.4, [0.85, 0.96, 1.12]);
    r.clearFX();
    const ctx = r.fx;
    const m = this._mapRect();
    const cur = getSystemById(state.currentSystemId);
    const sel = getSystemById(this.selectedSystemId);

    const solP = this.toScreen(225, 350);
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 180, 212, 0.08)';
    ctx.lineWidth = 1;
    for (const rad of [180, 360, 540, 720]) {
      ctx.beginPath(); ctx.arc(solP.x, solP.y, rad * m.scale, 0, Math.PI * 2); ctx.stroke();
    }

    for (const z of TERRITORY_ZONES) {
      const f = FACTIONS[z.faction] || FACTIONS.neutral;
      const p = this.toScreen(z.x, z.y);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.fillStyle = z.faction === 'kohrah' ? 'rgba(224,103,58,0.075)'
        : z.faction === 'urquan' ? 'rgba(94,184,146,0.07)'
          : z.faction === 'human' ? 'rgba(86,184,214,0.075)'
            : z.faction === 'chenjesu' ? 'rgba(124,212,255,0.07)'
              : z.faction === 'yehat' ? 'rgba(201,80,80,0.07)'
                : 'rgba(212,166,82,0.06)';
      ctx.strokeStyle = `${f.color}33`;
      ctx.lineWidth = 1; ctx.setLineDash([5, 6]);
      const growth = z.faction === 'kohrah' ? 1 + (state.kohrahThreat / 100) * 0.28 : 1;
      ctx.beginPath(); ctx.ellipse(0, 0, z.rx * m.scale * growth, z.ry * m.scale * growth, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = `${f.color}99`;
      ctx.font = `600 ${Math.max(10, Math.round(10.5 * m.scale))}px "IBM Plex Mono", monospace`;
      ctx.textAlign = 'center';
      const lblY = (z.faction === 'chenjesu' || z.faction === 'urquan') ? z.ry * m.scale * growth - 8 : -z.ry * m.scale * growth + 14;
      ctx.fillText(z.label, 0, lblY);
      ctx.restore();
    }

    // Navigation constellation links
    ctx.strokeStyle = 'rgba(145, 178, 210, 0.12)';
    ctx.lineWidth = 1;
    for (let i = 0; i < STAR_SYSTEMS.length; i++) {
      for (let j = i + 1; j < STAR_SYSTEMS.length; j++) {
        const a = STAR_SYSTEMS[i]; const b = STAR_SYSTEMS[j];
        if (Math.hypot(a.x - b.x, a.y - b.y) < 190) {
          const pa = this.toScreen(a.x, a.y); const pb = this.toScreen(b.x, b.y);
          ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
        }
      }
    }

    // QuasiSpace / Trade Lane conduits
    for (const q of QUASISPACE_LINKS) {
      const unlocked = !q.requiresRelic || state.relics?.includes(q.requiresRelic);
      if (!unlocked) continue;
      const a = this.toScreen(getSystemById(q.from).x, getSystemById(q.from).y);
      const b = this.toScreen(getSystemById(q.to).x, getSystemById(q.to).y);
      ctx.strokeStyle = 'rgba(124, 212, 255, 0.45)';
      ctx.lineWidth = 2; ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.setLineDash([]);
    }

    // Plotted jump trajectory arc
    if (sel && sel.id !== cur.id) {
      const a = this.toScreen(cur.x, cur.y);
      const b = this.toScreen(sel.x, sel.y);
      const cost = calcJumpCost(cur, sel, state);
      const canAfford = state.fuel >= cost.fuel;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dLen = Math.max(1, Math.hypot(dx, dy));
      // Offset curve perpendicular to path so text pill never sits atop Sol or destination star
      const nx = -dy / dLen;
      const ny = dx / dLen;
      const curveAmt = Math.min(68, Math.max(38, dLen * 0.24));
      const mx = (a.x + b.x) / 2 + nx * curveAmt;
      const my = (a.y + b.y) / 2 + ny * curveAmt;
      ctx.strokeStyle = canAfford ? 'rgba(229, 161, 59, 0.88)' : 'rgba(217, 79, 61, 0.82)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(mx, my, b.x, b.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // True quadratic midpoint (t = 0.5)
      const lx = 0.25 * a.x + 0.5 * mx + 0.25 * b.x;
      const ly = 0.25 * a.y + 0.5 * my + 0.25 * b.y;
      const pillText = `-${cost.fuel} FUEL · +${cost.days}d`;
      ctx.font = '600 11px "IBM Plex Mono", monospace';
      const tw = ctx.measureText(pillText).width + 14;
      ctx.fillStyle = 'rgba(6, 10, 18, 0.90)';
      ctx.strokeStyle = canAfford ? 'rgba(229, 161, 59, 0.72)' : 'rgba(217, 79, 61, 0.72)';
      ctx.lineWidth = 1;
      ctx.fillRect(lx - tw / 2, ly - 10, tw, 20);
      ctx.strokeRect(lx - tw / 2, ly - 10, tw, 20);
      ctx.fillStyle = canAfford ? '#f6cb7e' : '#f28270';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pillText, lx, ly + 0.5);
      ctx.textBaseline = 'alphabetic';
    }

    // Wandering alien patrol fleet icons
    for (const p of (state.patrols || [])) {
      const pos = this.toScreen(p.x, p.y);
      const f = FACTIONS[p.faction] || FACTIONS.neutral;
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.fillStyle = f.color;
      ctx.strokeStyle = 'rgba(0,0,0,0.75)';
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

    // Draw star systems
    for (const s of STAR_SYSTEMS) {
      const p = this.toScreen(s.x, s.y);
      const isCur = s.id === cur.id;
      const isSel = s.id === sel.id;
      const isHov = s.id === this.hoveredSystemId;
      const [cr, cg, cb] = s.starColor.map((v) => Math.round(v * 255));
      const baseR = (s.isFinalBoss ? 10 : s.hasStarbase ? 8.5 : 6.5) * Math.max(0.8, m.scale);

      // Glow corona
      const g = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, baseR * 3.8);
      g.addColorStop(0, `rgba(${cr},${cg},${cb},0.9)`);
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

      // Current position pulsing diamond ring
      if (isCur) {
        const pulse = 1 + Math.sin(this.time * 4) * 0.14;
        ctx.strokeStyle = '#56b8d6';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(p.x, p.y, baseR * 2.2 * pulse, 0, Math.PI * 2);
        ctx.stroke();
      } else if (isSel || isHov) {
        ctx.strokeStyle = isSel ? '#e5a13b' : 'rgba(220,235,248,0.55)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, baseR * 2.0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Relic/contact/garrison micro pip
      const hasUnclaimedRelic = s.planets.some((pl) => pl.relicId && !state.relics.includes(pl.relicId));
      const hasGarrison = s.garrison && !state.clearedGarrisons[s.id];
      if (hasUnclaimedRelic) {
        ctx.strokeStyle = '#7cd4ff';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(p.x + baseR + 4, p.y - baseR - 5, 6, 6);
      } else if (hasGarrison && !s.isFinalBoss) {
        ctx.fillStyle = '#d94f3d';
        ctx.beginPath();
        ctx.arc(p.x + baseR + 6, p.y - baseR - 2, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Name label
      ctx.font = `${isCur || isSel ? '700' : '500'} ${Math.max(11, Math.round(12 * Math.max(0.9, m.scale)))}px "Rajdhani", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = isCur ? '#86e2ff' : isSel ? '#f4c56e' : 'rgba(220, 230, 244, 0.88)';
      ctx.fillText(s.name.toUpperCase(), p.x, p.y + baseR + 14);
    }

    ctx.restore();
  }
}
