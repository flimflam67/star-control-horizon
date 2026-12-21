// Tactical AI controller for fleet battles supporting formations, focus-fire targets,
// cloak avoidance, EMP confusion, class-specific combat ranges, and planet/boss clearance.

import { tryFirePrimary, tryFireSpecial } from './WeaponSystems.js';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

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

export function updateAIControls(engine, s, dt) {
  // EMP Confusion scrambles steering briefly
  if (s.confusedTimer > 0) {
    s.turnDir = Math.sin(engine.time * 11 + s.x) > 0 ? 1 : -1;
    s.thrusting = 0.8;
    s.braking = 0;
    return;
  }

  s.aiTimer -= dt;
  const opponents = engine.ships.filter((o) => o.team !== s.team && o.alive && !o.cloaked);
  const hasBossTarget = s.team === 'ally' && engine.boss && engine.boss.hull > 0;

  let target = null;
  if (s.team === 'ally' && engine.focusTargetId) {
    target = opponents.find((o) => o.uid === engine.focusTargetId) || null;
  }
  if (!target) target = opponents.find((o) => o.uid === s.aiTargetId) || null;

  if (!target || s.aiTimer <= 0) {
    s.aiTimer = 0.65 + Math.random() * 0.55;
    s.aiStrafeDir = Math.random() > 0.5 ? 1 : -1;
    let bestDist = Infinity;
    for (const o of opponents) {
      const d = distSq(s.x, s.y, o.x, o.y);
      if (d < bestDist) { bestDist = d; target = o; }
    }
    if (hasBossTarget && (!target || distSq(s.x, s.y, engine.boss.x, engine.boss.y) < bestDist * 0.85)) {
      target = { x: engine.boss.x, y: engine.boss.y, vx: 0, vy: 0, radius: engine.boss.radius, isBoss: true };
    }
    s.aiTargetId = target?.uid || null;
  }

  if (!target) {
    s.thrusting = 0;
    s.turnDir = 0;
    return;
  }

  const playerShip = engine.ships.find((x) => x.uid === engine.playerShipId && x.alive);
  let desiredX = target.x;
  let desiredY = target.y;

  if (s.team === 'ally' && playerShip && s.uid !== playerShip.uid) {
    if (engine.order === 'ESCORT') {
      const escAng = playerShip.heading + Math.PI * 0.72 * s.aiStrafeDir;
      desiredX = playerShip.x + Math.cos(escAng) * 145;
      desiredY = playerShip.y + Math.sin(escAng) * 145;
    } else if (engine.order === 'WEDGE') {
      const idx = engine.ships.filter((x) => x.team === 'ally' && x.alive).indexOf(s);
      const side = idx % 2 === 0 ? 1 : -1;
      const rank = Math.ceil(idx / 2);
      const backA = playerShip.heading + Math.PI + side * 0.65;
      desiredX = playerShip.x + Math.cos(backA) * (120 * rank);
      desiredY = playerShip.y + Math.sin(backA) * (120 * rank);
    } else if (engine.order === 'FLANK') {
      const ang = Math.atan2(s.y - target.y, s.x - target.x) + s.aiStrafeDir * 1.15;
      desiredX = target.x + Math.cos(ang) * 320;
      desiredY = target.y + Math.sin(ang) * 320;
    }
  }

  // Avoid planet / boss collision
  const pr = engine.boss ? engine.boss.radius : (engine.planet?.radius * 0.78 || 100);
  const pDist = Math.hypot(s.x, s.y);
  if (pDist < pr + 150) {
    desiredX = (s.x / Math.max(1, pDist)) * (pr + 340);
    desiredY = (s.y / Math.max(1, pDist)) * (pr + 340);
  }

  const dx = target.x - s.x;
  const dy = target.y - s.y;
  const d = Math.hypot(dx, dy);

  const isSpathiRun = s.classId === 'spathi' && d < 320;
  const aimX = isSpathiRun ? s.x - dx : (target.x + (target.vx || 0) * Math.min(0.65, d / 750));
  const aimY = isSpathiRun ? s.y - dy : (target.y + (target.vy || 0) * Math.min(0.65, d / 750));

  const useFormation = s.team === 'ally' && playerShip && s.uid !== playerShip.uid && (engine.order === 'ESCORT' || engine.order === 'WEDGE') && d > 360;
  const moveAng = useFormation ? Math.atan2(desiredY - s.y, desiredX - s.x) : Math.atan2(aimY - s.y, aimX - s.x);

  const angDiff = wrapAngle(moveAng - s.heading);
  s.turnDir = clamp(angDiff * 2.8, -1, 1);

  const preferredRange = s.classId === 'kohrah' || s.classId === 'ilwrath' ? 150 : s.classId === 'earthling' ? 390 : s.classId === 'spathi' ? 360 : 275;
  if (isSpathiRun || d > preferredRange || Math.abs(angDiff) > 1.2) {
    s.thrusting = 1;
    s.braking = 0;
  } else if (d < preferredRange * 0.55) {
    s.thrusting = 0;
    s.braking = 0.7;
  } else {
    s.thrusting = 0.35;
    s.braking = 0;
  }

  // Class-specific weapon firing logic
  const aimToEnemy = wrapAngle(Math.atan2(target.y - s.y, target.x - s.x) - s.heading);
  if (!isSpathiRun && (s.classId === 'orz' || Math.abs(aimToEnemy) < 0.38) && d < (s.classId === 'earthling' ? 680 : s.classId === 'ilwrath' ? 240 : 540)) {
    tryFirePrimary(engine, s);
  }
  if (s.classId === 'spathi' && d < 520 && isSpathiRun) tryFireSpecial(engine, s);
  else if (s.classId === 'kohrah' && d < 220) tryFireSpecial(engine, s);
  else if (s.classId === 'urquan' && engine.fighters.filter((f) => f.ownerId === s.uid).length < 4 && d < 780) tryFireSpecial(engine, s);
  else if (s.classId === 'yehat' && d < 260 && s.energy > 28) tryFireSpecial(engine, s);
  else if ((s.classId === 'earthling' || s.classId === 'flagship') && d < 290) tryFireSpecial(engine, s);
  else if (s.classId === 'chenjesu' && d < 520 && s.energy > 50) tryFireSpecial(engine, s);
  else if (s.classId === 'chmmr' && d < 420 && s.energy > 35) tryFireSpecial(engine, s);
  else if (s.classId === 'mycon' && s.hull < s.maxHull * 0.72 && s.energy > 35) tryFireSpecial(engine, s);
  else if (s.classId === 'ilwrath' && d > 360 && !s.cloaked && s.energy > 30) tryFireSpecial(engine, s);
  else if (s.classId === 'ilwrath' && d < 180 && s.cloaked) s.cloaked = false;
  else if (s.classId === 'pkunk' && s.energy < 25) tryFireSpecial(engine, s);
  else if (s.classId === 'orz' && d < 390 && s.energy > 30) tryFireSpecial(engine, s);
  else if (s.classId === 'melnorme' && d < 250 && s.energy > 35) tryFireSpecial(engine, s);
}
