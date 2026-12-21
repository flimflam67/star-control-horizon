// Visual effects helpers for CombatEngine:
// baked cratered sunlit asteroids, ship-split breakup halves, RCS puffs, floating callouts, and minimap radar.

export function makeAsteroidVerts(r) {
  const pts = [];
  const n = 11;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rad = r * (0.76 + Math.random() * 0.3);
    pts.push([Math.cos(a) * rad, Math.sin(a) * rad]);
  }
  return pts;
}

export function bakeAsteroidSprite(a) {
  if (typeof document === 'undefined') return null;
  const pad = 8;
  const sz = Math.ceil((a.r * 1.15 + pad) * 2);
  const c = document.createElement('canvas');
  c.width = sz;
  c.height = sz;
  const ctx = c.getContext('2d');
  const cx = sz / 2;
  const cy = sz / 2;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  a.verts.forEach(([vx, vy], idx) => (idx === 0 ? ctx.moveTo(vx, vy) : ctx.lineTo(vx, vy)));
  ctx.closePath();
  ctx.clip();

  const g = ctx.createRadialGradient(-a.r * 0.34, -a.r * 0.32, a.r * 0.1, 0, 0, a.r * 1.25);
  g.addColorStop(0, '#8d8882');
  g.addColorStop(0.45, '#524e4b');
  g.addColorStop(0.85, '#262321');
  g.addColorStop(1, '#12100f');
  ctx.fillStyle = g;
  ctx.fillRect(-sz / 2, -sz / 2, sz, sz);

  for (let i = 0; i < 42; i++) {
    const rx = (Math.random() - 0.5) * a.r * 1.9;
    const ry = (Math.random() - 0.5) * a.r * 1.9;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,245,232,0.08)' : 'rgba(0,0,0,0.22)';
    ctx.fillRect(rx, ry, 2 + Math.random() * 2, 2 + Math.random() * 2);
  }

  const craterCount = 3 + Math.floor(Math.random() * 3);
  for (let i = 0; i < craterCount; i++) {
    const cr = a.r * (0.14 + Math.random() * 0.18);
    const px = (Math.random() - 0.5) * a.r * 1.05;
    const py = (Math.random() - 0.5) * a.r * 1.05;
    ctx.fillStyle = 'rgba(14,12,11,0.48)';
    ctx.beginPath();
    ctx.arc(px, py, cr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(210,198,184,0.28)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(px + cr * 0.12, py + cr * 0.12, cr, 0.2, Math.PI * 1.15);
    ctx.stroke();
  }
  ctx.restore();

  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  a.verts.forEach(([vx, vy], idx) => (idx === 0 ? ctx.moveTo(vx, vy) : ctx.lineTo(vx, vy)));
  ctx.closePath();
  ctx.strokeStyle = 'rgba(210,200,188,0.24)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();
  return c;
}

export function spawnShipHalves(engine, ship) {
  const img = engine.renderer.shipImages[ship.classId];
  if (!img || typeof document === 'undefined') return;
  const heading = ship.heading;
  const perpX = -Math.sin(heading);
  const perpY = Math.cos(heading);
  for (const side of [-1, 1]) {
    engine.hullHalves.push({
      img,
      side,
      x: ship.x + perpX * side * 8,
      y: ship.y + perpY * side * 8,
      vx: ship.vx * 0.45 + perpX * side * (45 + Math.random() * 28),
      vy: ship.vy * 0.45 + perpY * side * (45 + Math.random() * 28),
      rot: heading + Math.PI / 2,
      vRot: side * (0.45 + Math.random() * 0.55),
      size: ship.spec.renderSize,
      life: 3.4,
      maxLife: 3.4,
    });
  }
}

export function drawHullHalves(ctx, engine, toScreen) {
  for (const h of engine.hullHalves) {
    const sc = toScreen(h.x, h.y);
    const t = Math.max(0, h.life / h.maxLife);
    const sz = h.size * engine.zoom;
    ctx.save();
    ctx.globalAlpha = Math.min(1, t * 1.4);
    ctx.translate(sc.x, sc.y);
    ctx.rotate(h.rot);
    ctx.beginPath();
    if (h.side < 0) ctx.rect(-sz / 2, -sz / 2, sz / 2, sz);
    else ctx.rect(0, -sz / 2, sz / 2, sz);
    ctx.clip();
    ctx.drawImage(h.img, -sz / 2, -sz / 2, sz, sz);
    // Darken char overlay & hot orange fracture seam
    ctx.fillStyle = `rgba(10,8,6,${0.55 * (1 - t)})`;
    ctx.fillRect(-sz / 2, -sz / 2, sz, sz);
    if (t > 0.35) {
      ctx.strokeStyle = `rgba(255,140,48,${t * 0.9})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, -sz * 0.42);
      ctx.lineTo(0, sz * 0.42);
      ctx.stroke();
    }
    ctx.restore();
  }
}

export function drawMinimap(ctx, engine, w, arenaHW, arenaHH) {
  const mw = 152;
  const mh = 108;
  const mx = w - mw - 18;
  const my = 18;
  ctx.save();
  ctx.fillStyle = 'rgba(6, 10, 18, 0.78)';
  ctx.strokeStyle = 'rgba(206, 224, 246, 0.24)';
  ctx.lineWidth = 1;
  ctx.fillRect(mx, my, mw, mh);
  ctx.strokeRect(mx, my, mw, mh);

  const sx = (wx) => mx + ((wx + arenaHW) / (arenaHW * 2)) * mw;
  const sy = (wy) => my + ((wy + arenaHH) / (arenaHH * 2)) * mh;

  // Planet or boss
  const cx = sx(0);
  const cy = sy(0);
  ctx.fillStyle = engine.boss ? 'rgba(224, 103, 58, 0.75)' : 'rgba(86, 184, 214, 0.35)';
  ctx.beginPath();
  ctx.arc(cx, cy, engine.boss ? 7 : 6, 0, Math.PI * 2);
  ctx.fill();

  // Asteroids
  ctx.fillStyle = 'rgba(155, 160, 170, 0.35)';
  for (const a of engine.asteroids) {
    ctx.fillRect(sx(a.x) - 1, sy(a.y) - 1, 2, 2);
  }

  // Ships
  for (const s of engine.ships) {
    if (!s.alive) continue;
    if (s.cloaked && s.team === 'enemy') continue;
    const px = sx(s.x);
    const py = sy(s.y);
    ctx.fillStyle = s.uid === engine.playerShipId ? '#ffffff' : s.team === 'ally' ? '#56b8d6' : '#e05842';
    const r = s.uid === engine.playerShipId ? 3.2 : 2.5;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
    if (s.uid === engine.focusTargetId) {
      ctx.strokeStyle = '#e5a13b';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(px, py, 5.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  ctx.fillStyle = 'rgba(160, 182, 206, 0.58)';
  ctx.font = '600 9px "IBM Plex Mono", monospace';
  ctx.fillText('RADAR', mx + 5, my + 10);
  ctx.restore();
}
