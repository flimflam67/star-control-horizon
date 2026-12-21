// Weapon firing logic for all 13 ship classes + Flagship modular armaments.
// Handles beams, homing missiles, plasma rings, fighter carrier wings, cloak, rebirth,
// space marines, dorsal turrets, tractor beam, and EMP confusion pulses.

function distSq(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export function tryFirePrimary(engine, s) {
  if (s.primaryCd > 0 || s.energy < s.spec.primaryCost) return;
  s.primaryCd = s.spec.primaryCooldown / (s.dmgMult ? Math.sqrt(s.dmgMult) : 1);
  s.energy -= s.spec.primaryCost;
  s.cloaked = false; // firing breaks Ilwrath cloak
  const dmgScale = s.dmgMult || 1.0;

  const m = engine._muzzleWorldPos(s, s.muzzleToggle++);
  const fx = Math.cos(s.heading);
  const fy = Math.sin(s.heading);
  const pan = engine._panForX(s.x);

  if (s.isFlagship) {
    const k = s.spec.primaryKind || 'railgun';
    if (k === 'missiles') {
      engine._spawnProjectile({ kind: 'missile', x: m.x, y: m.y, vx: s.vx * 0.3 + fx * 280, vy: s.vy * 0.3 + fy * 280, speed: 460, damage: Math.round((s.spec.primaryDamage || 22) * dmgScale), team: s.team, ownerId: s.uid, life: 3.1, color: '#ffb866', radius: 6, turnRate: 3.4 });
      engine.audio.playWeapon('missile', pan);
    } else if (k === 'fusion') {
      engine._spawnProjectile({ kind: 'fusion', x: m.x, y: m.y, vx: fx * 660 + s.vx * 0.25, vy: fy * 660 + s.vy * 0.25, damage: Math.round((s.spec.primaryDamage || 34) * dmgScale), team: s.team, ownerId: s.uid, life: 1.45, color: '#58ffc8', radius: 9 });
      engine.audio.playWeapon('fusion', pan);
    } else if (k === 'hellbore') {
      engine._spawnProjectile({ kind: 'hellbore', x: m.x, y: m.y, vx: fx * 560, vy: fy * 560, speed: 580, damage: Math.round((s.spec.primaryDamage || 44) * dmgScale), team: s.team, ownerId: s.uid, life: 1.9, color: '#ffcf6e', radius: 10, turnRate: 2.3 });
      engine.audio.playWeapon('hellbore', pan);
    } else {
      engine._spawnProjectile({ kind: 'railgun', x: m.x, y: m.y, vx: fx * 820 + s.vx * 0.25, vy: fy * 820 + s.vy * 0.25, damage: Math.round((s.spec.primaryDamage || 14) * dmgScale), team: s.team, ownerId: s.uid, life: 1.05, color: '#b4ecff', radius: 4 });
      engine.audio.playWeapon('railgun', pan);
    }
    engine._recoil(s, 14);
    return;
  }

  switch (s.classId) {
    case 'earthling':
      engine._spawnProjectile({ kind: 'missile', x: m.x, y: m.y, vx: s.vx * 0.3 + fx * 260, vy: s.vy * 0.3 + fy * 260, speed: 440, damage: Math.round(22 * dmgScale), team: s.team, ownerId: s.uid, life: 3.3, color: '#ffbe6b', radius: 6, turnRate: 3.2 });
      engine.audio.playWeapon('missile', pan);
      engine._recoil(s, 16);
      break;
    case 'urquan':
      engine._spawnProjectile({ kind: 'fusion', x: m.x, y: m.y, vx: fx * 620 + s.vx * 0.2, vy: fy * 620 + s.vy * 0.2, damage: Math.round(34 * dmgScale), team: s.team, ownerId: s.uid, life: 1.4, color: '#58ffc8', radius: 10 });
      engine.audio.playWeapon('fusion', pan);
      engine._recoil(s, 36);
      break;
    case 'kohrah':
      engine._spawnProjectile({ kind: 'chakram', x: m.x, y: m.y, vx: fx * 420 + s.vx * 0.2, vy: fy * 420 + s.vy * 0.2, speed: 420, damage: Math.round(22 * dmgScale), team: s.team, ownerId: s.uid, life: 2.8, color: '#ff7e38', radius: 11, turnRate: 1.8, angle: 0 });
      engine.audio.playWeapon('chakram', pan);
      break;
    case 'chenjesu': {
      const id = engine._spawnProjectile({ kind: 'shard', x: m.x, y: m.y, vx: fx * 460 + s.vx * 0.2, vy: fy * 460 + s.vy * 0.2, speed: 460, damage: Math.round(20 * dmgScale), team: s.team, ownerId: s.uid, life: 2.4, color: '#8ae2ff', radius: 8, turnRate: 1.6 });
      s.activeShardId = id;
      engine.audio.playWeapon('shard', pan);
      break;
    }
    case 'chmmr': {
      // High-energy continuous focus laser beam hitting nearest target in forward arc
      const range = 360;
      const ex = s.x + fx * range;
      const ey = s.y + fy * range;
      let hitTarget = null;
      let hitPt = { x: ex, y: ey };
      let bestDist = range;
      for (const o of engine.ships) {
        if (!o.alive || o.team === s.team || o.cloaked) continue;
        const dx = o.x - s.x;
        const dy = o.y - s.y;
        const proj = dx * fx + dy * fy;
        if (proj < 0 || proj > bestDist) continue;
        const perp = Math.abs(dx * fy - dy * fx);
        if (perp < o.spec.radius + 14) {
          bestDist = proj;
          hitTarget = o;
          hitPt = { x: s.x + fx * proj, y: s.y + fy * proj };
        }
      }
      engine.beams.push({ x1: m.x, y1: m.y, x2: hitPt.x, y2: hitPt.y, life: 0.14, maxLife: 0.14, color: '#b8f2ff', width: 5.5 });
      if (hitTarget) engine._damageShip(hitTarget, Math.round(11 * dmgScale), hitPt.x, hitPt.y, s);
      else if (engine.boss && engine.boss.hull > 0) {
        const proj = -s.x * fx - s.y * fy;
        const perp = Math.abs(-s.x * fy + s.y * fx);
        if (proj > 0 && proj < range && perp < engine.boss.radius) {
          engine._damageBoss(Math.round(11 * dmgScale), s.x + fx * (proj - engine.boss.radius * 0.5), s.y + fy * (proj - engine.boss.radius * 0.5));
        }
      }
      engine.audio.playWeapon('pd', pan);
      break;
    }
    case 'spathi':
      engine._spawnProjectile({ kind: 'pulse', x: m.x, y: m.y, vx: fx * 680 + s.vx * 0.3, vy: fy * 680 + s.vy * 0.3, damage: Math.round(7 * dmgScale), team: s.team, ownerId: s.uid, life: 0.78, color: '#ffd066', radius: 3.5 });
      engine.audio.playWeapon('railgun', pan);
      break;
    case 'yehat':
      engine._spawnProjectile({ kind: 'pulse', x: m.x, y: m.y, vx: fx * 720 + s.vx * 0.25, vy: fy * 720 + s.vy * 0.25, damage: Math.round(10 * dmgScale), team: s.team, ownerId: s.uid, life: 0.88, color: '#ff7c6e', radius: 4 });
      engine.audio.playWeapon('pulse', pan);
      break;
    case 'pkunk':
      // Tri-directional emerald kinetic needles (forward, port 75°, starboard 75°)
      for (const off of [0, -1.25, 1.25]) {
        const a = s.heading + off;
        engine._spawnProjectile({ kind: 'pulse', x: s.x + Math.cos(a) * 18, y: s.y + Math.sin(a) * 18, vx: Math.cos(a) * 680, vy: Math.sin(a) * 680, damage: Math.round(8 * dmgScale), team: s.team, ownerId: s.uid, life: 0.65, color: '#8af5b2', radius: 3.5 });
      }
      engine.audio.playWeapon('pulse', pan);
      break;
    case 'orz': {
      // Auto-aiming 360° dorsal howitzer turret firing directly toward nearest hostile
      const t = engine._nearestEnemy(s);
      const a = t ? Math.atan2(t.y - s.y, t.x - s.x) : s.heading;
      s.turretAngle = a;
      engine._spawnProjectile({ kind: 'railgun', x: s.x + Math.cos(a) * 20, y: s.y + Math.sin(a) * 20, vx: Math.cos(a) * 640, vy: Math.sin(a) * 640, damage: Math.round(14 * dmgScale), team: s.team, ownerId: s.uid, life: 0.95, color: '#ffa65c', radius: 5 });
      engine.audio.playWeapon('railgun', pan);
      break;
    }
    case 'mycon':
      engine._spawnProjectile({ kind: 'hellbore', x: m.x, y: m.y, vx: fx * 270, vy: fy * 270, speed: 295, damage: Math.round(42 * dmgScale), team: s.team, ownerId: s.uid, life: 3.2, color: '#ff6e34', radius: 13, turnRate: 2.2 });
      engine.audio.playWeapon('fusion', pan);
      break;
    case 'ilwrath': {
      // Hellfire flamethrower cone
      for (let i = 0; i < 3; i++) {
        const spread = (Math.random() - 0.5) * 0.42;
        const a = s.heading + spread;
        engine._spawnProjectile({ kind: 'pulse', x: m.x, y: m.y, vx: Math.cos(a) * (360 + Math.random() * 140), vy: Math.sin(a) * (360 + Math.random() * 140), damage: Math.round(6 * dmgScale), team: s.team, ownerId: s.uid, life: 0.38, color: i === 0 ? '#ffd068' : '#ff5830', radius: 7.5 });
      }
      engine.audio.playHit(false, false, pan);
      break;
    }
    case 'melnorme':
      engine._spawnProjectile({ kind: 'fusion', x: m.x, y: m.y, vx: fx * 540, vy: fy * 540, damage: Math.round(24 * dmgScale), team: s.team, ownerId: s.uid, life: 1.5, color: '#ffdc70', radius: 9 });
      engine.audio.playWeapon('fusion', pan);
      break;
    default:
      break;
  }
}

export function tryFireSpecial(engine, s) {
  if (s.specialCd > 0 || s.energy < s.spec.specialCost) return;
  const pan = engine._panForX(s.x);

  const kind = s.isFlagship ? s.spec.specialKind : {
    earthling: 'pd',
    urquan: 'fighters',
    kohrah: 'ring',
    chenjesu: 'dogi',
    chmmr: 'tractor',
    spathi: 'butt',
    yehat: 'shield',
    pkunk: 'chant',
    orz: 'marines',
    mycon: 'regen',
    ilwrath: 'cloak',
    melnorme: 'emp',
  }[s.classId];

  if (kind === 'pd') {
    let best = null;
    let bestD = 280 * 280;
    let targetType = null;
    for (const p of engine.projectiles) {
      if (p.team !== s.team && (p.kind === 'missile' || p.kind === 'marine')) {
        const d = distSq(s.x, s.y, p.x, p.y);
        if (d < bestD) { bestD = d; best = p; targetType = 'proj'; }
      }
    }
    if (!best) {
      for (const f of engine.fighters) {
        if (f.team !== s.team) {
          const d = distSq(s.x, s.y, f.x, f.y);
          if (d < bestD) { bestD = d; best = f; targetType = 'fighter'; }
        }
      }
    }
    if (!best) {
      for (const o of engine.ships) {
        if (o.team !== s.team && o.alive && !o.cloaked) {
          const d = distSq(s.x, s.y, o.x, o.y);
          if (d < bestD) { bestD = d; best = o; targetType = 'ship'; }
        }
      }
    }
    if (!best) return;
    s.specialCd = s.spec.specialCooldown;
    s.energy -= s.spec.specialCost;
    engine.beams.push({ x1: s.x, y1: s.y, x2: best.x, y2: best.y, life: 0.12, maxLife: 0.12, color: '#86e2ff' });
    engine.audio.playWeapon('pd', pan);
    if (targetType === 'proj') { best.life = 0; engine._spawnSparks(best.x, best.y, 7, 255, 210, 120); }
    else if (targetType === 'fighter') { best.hp -= 12; engine._spawnSparks(best.x, best.y, 6, 120, 240, 200); }
    else engine._damageShip(best, 8 * (s.dmgMult || 1), best.x, best.y, s);
    return;
  }

  s.specialCd = s.spec.specialCooldown;
  s.energy -= s.spec.specialCost;

  if (kind === 'shield') {
    s.shieldActive = 0.58;
    s.shieldPulse = 1.0;
    engine.audio.playWeapon('shield', pan);
  } else if (kind === 'fighters') {
    const existing = engine.fighters.filter((f) => f.ownerId === s.uid).length;
    if (existing >= 6) return;
    for (const side of [-1, 1]) {
      engine.fighters.push({
        x: s.x + Math.cos(s.heading + side * 1.4) * 24,
        y: s.y + Math.sin(s.heading + side * 1.4) * 24,
        vx: s.vx * 0.5 + Math.cos(s.heading + side * 1.2) * 140,
        vy: s.vy * 0.5 + Math.sin(s.heading + side * 1.2) * 140,
        heading: s.heading,
        team: s.team,
        ownerId: s.uid,
        hp: 16,
        ammo: 5,
        returning: false,
        fireCd: 0.4,
        color: s.team === 'ally' ? '#68d2ff' : '#65f2b6',
      });
    }
    engine.audio.playUI('click');
  } else if (kind === 'ring') {
    engine.rings.push({ x: s.x, y: s.y, r: 28, maxR: 295, speed: 440, color: '255,112,38', alpha: 1.0, lethal: true, team: s.team, ownerId: s.uid, damage: Math.round(34 * (s.dmgMult || 1)), hitSet: new Set() });
    engine.audio.playWeapon('ring', pan);
    engine.shake = Math.max(engine.shake, 10);
  } else if (kind === 'dogi') {
    engine._spawnProjectile({ kind: 'dogi', x: s.x, y: s.y, vx: Math.cos(s.heading) * 320, vy: Math.sin(s.heading) * 320, speed: 420, damage: 0, drain: 36, team: s.team, ownerId: s.uid, life: 4.5, color: '#9cf0ff', radius: 9, turnRate: 4.6 });
    engine.audio.playWeapon('shard', pan);
  } else if (kind === 'butt') {
    const bx = -Math.cos(s.heading);
    const by = -Math.sin(s.heading);
    engine._spawnProjectile({ kind: 'missile', x: s.x + bx * 26, y: s.y + by * 26, vx: bx * 340, vy: by * 340, speed: 460, damage: Math.round(17 * (s.dmgMult || 1)), team: s.team, ownerId: s.uid, life: 3.1, color: '#e6b858', radius: 5.5, turnRate: 4.2 });
    engine.audio.playWeapon('missile', pan);
  } else if (kind === 'tractor') {
    const t = engine._nearestEnemy(s);
    if (t) {
      const dx = s.x - t.x;
      const dy = s.y - t.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      if (d < 460) {
        t.vx += (dx / d) * 190;
        t.vy += (dy / d) * 190;
        engine.beams.push({ x1: s.x, y1: s.y, x2: t.x, y2: t.y, life: 0.24, maxLife: 0.24, color: '#cfa8ff', width: 3.5 });
      }
    }
    engine.audio.playWeapon('shield', pan);
  } else if (kind === 'chant') {
    s.energy = Math.min(s.maxEnergy, s.energy + 34);
    engine.rings.push({ x: s.x, y: s.y, r: 10, maxR: 72, speed: 180, color: '130,242,165', alpha: 0.85, lethal: false });
    engine.audio.playWeapon('shard', pan);
  } else if (kind === 'marines') {
    const bx = Math.cos(s.heading);
    const by = Math.sin(s.heading);
    engine._spawnProjectile({ kind: 'marine', x: s.x + bx * 24, y: s.y + by * 24, vx: bx * 230, vy: by * 230, speed: 245, damage: Math.round(24 * (s.dmgMult || 1)), team: s.team, ownerId: s.uid, life: 5.2, color: '#ffad5e', radius: 5.5, turnRate: 5.5 });
    engine.audio.playUI('click');
  } else if (kind === 'regen') {
    s.hull = Math.min(s.maxHull, s.hull + 32);
    s.crew = Math.min(s.maxCrew, Math.round(s.maxCrew * (s.hull / s.maxHull)));
    engine._spawnSparks(s.x, s.y, 12, 255, 118, 66);
    engine.audio.playWeapon('shield', pan);
  } else if (kind === 'cloak') {
    s.cloaked = !s.cloaked;
    engine.audio.playWeapon('shield', pan);
  } else if (kind === 'emp') {
    engine.rings.push({ x: s.x, y: s.y, r: 18, maxR: 280, speed: 410, color: '255,214,96', alpha: 0.9, lethal: false });
    for (const o of engine.ships) {
      if (!o.alive || o.team === s.team) continue;
      if (Math.hypot(o.x - s.x, o.y - s.y) < 280) {
        o.confusedTimer = 2.6;
        o.shieldActive = 0;
        o.energy = Math.max(0, o.energy - 28);
        engine._spawnSparks(o.x, o.y, 12, 255, 224, 110);
      }
    }
    engine.audio.playWeapon('ring', pan);
  }
}
