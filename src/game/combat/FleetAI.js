// Zero-allocation tactical Fleet AI for ArmadaSim (1v1 up to 1000v1000).
// Supports role-based doctrines, doctrine overrides, live fleet orders,
// boid separation + formation cohesion, predictive lead aiming, target hysteresis,
// star & planet obstacle avoidance, energy discipline, and all 13 ship classes.

export const ROLE_BRAWLER = 0;
export const ROLE_FLANKER = 1;
export const ROLE_ARTILLERY = 2;
export const ROLE_SUPPORT = 3;
export const ROLE_CARRIER = 4;

export const ROLE_NAME_TO_ID = {
  brawler: ROLE_BRAWLER,
  flanker: ROLE_FLANKER,
  artillery: ROLE_ARTILLERY,
  support: ROLE_SUPPORT,
  carrier: ROLE_CARRIER,
};

export const AI_ROLES = ['brawler', 'flanker', 'artillery', 'support', 'carrier'];
export const DOCTRINES = ['balanced', 'aggressive', 'flanking', 'defensive', 'artillery'];
export const TACTICAL_ORDERS = ['ENGAGE', 'LINE', 'WEDGE', 'FLANK', 'SCREEN', 'FOCUS', 'KITE', 'REGROUP', 'RETREAT'];

export const AI_STATE_ADVANCE = 0;
export const AI_STATE_ENGAGE = 1;
export const AI_STATE_KITE = 2;
export const AI_STATE_FLANK = 3;
export const AI_STATE_SCREEN = 4;
export const AI_STATE_REGROUP = 5;
export const AI_STATE_RETREAT = 6;
export const AI_STATE_CONFUSED = 7;

// Default tactical profiles (used if SHIP_CLASSES[id] lacks aiRole / preferredRange).
const DEFAULT_PROFILES = {
  flagship: { role: ROLE_BRAWLER, preferredRange: 300, weaponRange: 760, projSpeed: 760, isTurret: false },
  earthling: { role: ROLE_ARTILLERY, preferredRange: 440, weaponRange: 760, projSpeed: 460, isTurret: false },
  urquan: { role: ROLE_CARRIER, preferredRange: 340, weaponRange: 640, projSpeed: 620, isTurret: false },
  kohrah: { role: ROLE_BRAWLER, preferredRange: 165, weaponRange: 540, projSpeed: 440, isTurret: false },
  chenjesu: { role: ROLE_ARTILLERY, preferredRange: 370, weaponRange: 640, projSpeed: 460, isTurret: false },
  chmmr: { role: ROLE_SUPPORT, preferredRange: 290, weaponRange: 420, projSpeed: 1800, isTurret: false },
  spathi: { role: ROLE_FLANKER, preferredRange: 350, weaponRange: 540, projSpeed: 680, isTurret: false },
  yehat: { role: ROLE_FLANKER, preferredRange: 225, weaponRange: 560, projSpeed: 720, isTurret: false },
  pkunk: { role: ROLE_FLANKER, preferredRange: 215, weaponRange: 490, projSpeed: 680, isTurret: true },
  orz: { role: ROLE_BRAWLER, preferredRange: 260, weaponRange: 560, projSpeed: 640, isTurret: true },
  mycon: { role: ROLE_BRAWLER, preferredRange: 290, weaponRange: 600, projSpeed: 310, isTurret: false },
  ilwrath: { role: ROLE_BRAWLER, preferredRange: 135, weaponRange: 260, projSpeed: 420, isTurret: false },
  melnorme: { role: ROLE_SUPPORT, preferredRange: 310, weaponRange: 580, projSpeed: 540, isTurret: false },
};

export function getClassAIProfile(classId, spec = null) {
  const base = DEFAULT_PROFILES[classId] || DEFAULT_PROFILES.earthling;
  const specRoleId = spec && spec.aiRole && ROLE_NAME_TO_ID[spec.aiRole] !== undefined
    ? ROLE_NAME_TO_ID[spec.aiRole]
    : base.role;
  const pref = spec && Number.isFinite(spec.preferredRange) && spec.preferredRange > 0
    ? spec.preferredRange
    : base.preferredRange;
  return {
    role: specRoleId,
    preferredRange: pref,
    weaponRange: base.weaponRange,
    projSpeed: base.projSpeed,
    isTurret: base.isTurret,
  };
}

// Doctrine parameter lookup (flat constants, zero allocations).
const DOCTRINE_PARAMS = {
  balanced: { rangeMult: 1.0, cohesion: 0.55, flankBias: 0.15, retreatHp: 0.0, energyReserve: 0.18 },
  aggressive: { rangeMult: 0.72, cohesion: 0.35, flankBias: 0.05, retreatHp: 0.0, energyReserve: 0.06 },
  flanking: { rangeMult: 0.96, cohesion: 0.32, flankBias: 0.85, retreatHp: 0.0, energyReserve: 0.16 },
  defensive: { rangeMult: 1.18, cohesion: 0.85, flankBias: 0.08, retreatHp: 0.12, energyReserve: 0.25 },
  artillery: { rangeMult: 1.32, cohesion: 0.68, flankBias: 0.12, retreatHp: 0.18, energyReserve: 0.22 },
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

// Reusable scratch object to keep computeFormationOffset allocation-free.
const _formOut = { x: 0, y: 0 };

// Precomputed formation slot offset relative to team anchor (in local +X forward coords).
export function computeFormationOffset(order, role, slotIdx, totalInTeam, spacing = 92, out = _formOut) {
  const n = Math.max(1, totalInTeam);
  if (n === 1) {
    out.x = 0;
    out.y = 0;
    return out;
  }

  // Role depth layer bias: flankers/brawlers forward, artillery/carriers rear.
  const roleLayer =
    role === ROLE_FLANKER ? 0.55 :
      role === ROLE_BRAWLER ? 0.25 :
        role === ROLE_SUPPORT ? -0.25 :
          role === ROLE_ARTILLERY ? -0.65 : -0.85;

  if (order === 'WEDGE') {
    const rank = Math.floor(Math.sqrt(slotIdx));
    const idxInRank = slotIdx - rank * rank;
    const rankSize = rank * 2 + 1;
    const lateral = (idxInRank - rank) * spacing * 0.92;
    out.x = -rank * spacing * 0.78 + roleLayer * spacing * 0.35;
    out.y = lateral * (rankSize > 1 ? 1 : 0);
    return out;
  }

  if (order === 'FLANK') {
    const wing = (slotIdx & 1) === 0 ? -1 : 1;
    const wingIdx = slotIdx >> 1;
    const cols = Math.max(2, Math.ceil(Math.sqrt(n * 0.5) * 1.4));
    const row = Math.floor(wingIdx / cols);
    const col = wingIdx % cols;
    const baseSpread = Math.min(2200, Math.max(320, Math.sqrt(n) * spacing * 0.75));
    out.x = (col - cols * 0.3) * spacing * 0.95 + roleLayer * spacing * 0.5;
    out.y = wing * (baseSpread + row * spacing * 0.95);
    return out;
  }

  if (order === 'SCREEN') {
    const ring = Math.floor(Math.sqrt(slotIdx * 0.65)) + 1;
    const ringCap = Math.max(6, ring * 8);
    const localIdx = slotIdx % ringCap;
    const ang = (localIdx / ringCap) * Math.PI * 2 + ring * 0.35;
    const rad = ring * spacing * 1.12;
    out.x = Math.cos(ang) * rad;
    out.y = Math.sin(ang) * rad;
    return out;
  }

  // Default: broad layered LINE / ENGAGE / FOCUS / KITE / REGROUP battle line
  const cols = Math.max(1, Math.min(48, Math.ceil(Math.sqrt(n * 3.1))));
  const rows = Math.max(1, Math.ceil(n / cols));
  const col = slotIdx % cols;
  const row = Math.floor(slotIdx / cols);
  const halfH = (cols - 1) * 0.5;
  const halfD = (rows - 1) * 0.5;
  // Gentle concave/convex battle-line bow for sweeping visual spectacle
  const bow = -Math.abs((col - halfH) / Math.max(1, halfH)) * Math.min(420, cols * 12);
  out.x = (halfD - row) * spacing * 1.18 + roleLayer * spacing * 1.1 + bow;
  out.y = (col - halfH) * spacing * 1.02;
  return out;
}

// Fast obstacle avoidance vector accumulator for star + live orbiting planets.
function addObstacleAvoidance(sim, i, starRadius, planets, planetCount, steerOut) {
  const sx = sim.shipX[i];
  const sy = sim.shipY[i];
  const sr = sim.shipRadius[i];
  let ax = 0;
  let ay = 0;

  // 1) Central star exclusion + tangent curve-around
  if (starRadius > 0) {
    const safeStar = starRadius + sr + 175;
    const dSq = sx * sx + sy * sy;
    if (dSq < safeStar * safeStar && dSq > 0.01) {
      const d = Math.sqrt(dSq);
      const nx = sx / d;
      const ny = sy / d;
      const strength = clamp((safeStar - d) / 145, 0, 2.2);
      // Tangent steer based on ship's strafe preference so fleets flow cleanly around the star
      const dir = sim.shipStrafeDir[i] || 1;
      const tx = -ny * dir;
      const ty = nx * dir;
      ax += (nx * 1.45 + tx * 0.95) * strength * 2.4;
      ay += (ny * 1.45 + ty * 0.95) * strength * 2.4;
    }
  }

  // 2) Live orbiting planet exclusion + tangent curve-around
  if (planets && planetCount > 0) {
    for (let p = 0; p < planetCount; p++) {
      const pl = planets[p];
      const dx = sx - pl.x;
      const dy = sy - pl.y;
      const safeR = pl.radius + sr + 125;
      const dSq = dx * dx + dy * dy;
      if (dSq < safeR * safeR && dSq > 0.01) {
        const d = Math.sqrt(dSq);
        const nx = dx / d;
        const ny = dy / d;
        const strength = clamp((safeR - d) / 115, 0, 2.0);
        const dir = sim.shipStrafeDir[i] || 1;
        const tx = -ny * dir;
        const ty = nx * dir;
        ax += (nx * 1.35 + tx * 0.9) * strength * 2.1;
        ay += (ny * 1.35 + ty * 0.9) * strength * 2.1;
      }
    }
  }

  // 3) Soft world boundary turn-in
  const wr = sim.worldRadius - 220;
  const rSq = sx * sx + sy * sy;
  if (rSq > wr * wr && rSq > 1) {
    const r = Math.sqrt(rSq);
    const push = clamp((r - wr) / 220, 0, 1.8) * 2.0;
    ax -= (sx / r) * push;
    ay -= (sy / r) * push;
  }

  steerOut[0] += ax;
  steerOut[1] += ay;
}

// Reusable scratch vector to keep FleetAI 100% allocation-free.
const _steer = new Float32Array(2);

export function evaluateFleetAI(sim, i, dt, planets, planetCount, starRadius) {
  // EMP Confusion scrambles steering briefly
  if (sim.shipConfused[i] > 0) {
    sim.shipAiState[i] = AI_STATE_CONFUSED;
    sim.shipTurnCmd[i] = Math.sin(sim.time * 11 + sim.shipX[i] * 0.02) >= 0 ? 1 : -1;
    sim.shipThrustCmd[i] = 0.85;
    sim.shipBrakeCmd[i] = 0;
    sim.shipFire1Cmd[i] = 0;
    sim.shipFire2Cmd[i] = 0;
    return;
  }

  const team = sim.shipTeam[i];
  const oppTeam = team ^ 1;
  const sx = sim.shipX[i];
  const sy = sim.shipY[i];
  const heading = sim.shipHeading[i];
  const classId = sim.classIds[sim.shipClassIdx[i]];
  const role = sim.shipRole[i];
  const isAlly = team === 0;
  const order = isAlly ? sim.order : 'ENGAGE';
  const docName = isAlly ? sim.allyDoctrine : sim.enemyDoctrine;
  const doc = DOCTRINE_PARAMS[docName] || DOCTRINE_PARAMS.balanced;

  // 1) Target Hysteresis (sticks to current target for 0.6–1.4s unless dead/cloaked/too far)
  let tIdx = sim.shipTargetIdx[i];
  let aiTimer = sim.shipAiTimer[i] - dt;

  // Check manual player FOCUS order for allies
  const wp = sim.waypoint;
  const focusIdx = isAlly && wp && wp.focusShipIdx >= 0 ? wp.focusShipIdx : -1;
  if (focusIdx >= 0 && focusIdx < sim.shipCount && sim.shipAlive[focusIdx] && sim.shipTeam[focusIdx] === oppTeam && !sim.shipCloaked[focusIdx]) {
    tIdx = focusIdx;
    sim.shipTargetIdx[i] = tIdx;
  } else {
    let valid = false;
    if (tIdx === -2) {
      valid = isAlly && sim.boss !== null && sim.boss.hull > 0;
    } else if (tIdx >= 0 && tIdx < sim.shipCount) {
      valid = sim.shipAlive[tIdx] === 1 && sim.shipTeam[tIdx] === oppTeam && sim.shipCloaked[tIdx] === 0;
    }

    if (!valid || aiTimer <= 0) {
      // Deterministic fast pseudo-jitter between 0.6s and 1.4s (zero Math.random pressure? cheap LCG is even better)
      sim.shipAiTimer[i] = 0.6 + ((sim._nextRand() & 1023) / 1024) * 0.8;
      if ((sim._nextRand() & 7) === 0) sim.shipStrafeDir[i] = (sim._nextRand() & 1) === 0 ? 1 : -1;
      tIdx = sim.findNearestEnemy(i, sx, sy, oppTeam);
      sim.shipTargetIdx[i] = tIdx;
    } else {
      sim.shipAiTimer[i] = aiTimer;
    }
  }

  // Extract target kinematics
  let tx = 0;
  let ty = 0;
  let tvx = 0;
  let tvy = 0;
  let hasTarget = false;
  let isBossTarget = false;

  if (tIdx === -2 && sim.boss && sim.boss.hull > 0) {
    tx = sim.boss.x;
    ty = sim.boss.y;
    hasTarget = true;
    isBossTarget = true;
  } else if (tIdx >= 0) {
    tx = sim.shipX[tIdx];
    ty = sim.shipY[tIdx];
    tvx = sim.shipVx[tIdx];
    tvy = sim.shipVy[tIdx];
    hasTarget = true;
  } else if (isAlly && wp && wp.active) {
    tx = wp.x;
    ty = wp.y;
  } else {
    tx = isAlly ? sim.enemyCx : sim.allyCx;
    ty = isAlly ? sim.enemyCy : sim.allyCy;
  }

  const dxT = tx - sx;
  const dyT = ty - sy;
  const dSqT = dxT * dxT + dyT * dyT;
  const dT = Math.sqrt(dSqT) || 1;
  const nxT = dxT / dT;
  const nyT = dyT / dT;

  // 2) Retreat order (flies away from enemy centroid toward outer rim)
  if (isAlly && order === 'RETREAT') {
    sim.shipAiState[i] = AI_STATE_RETREAT;
    const escX = sx - sim.enemyCx;
    const escY = sy - sim.enemyCy;
    const eLen = Math.sqrt(escX * escX + escY * escY) || 1;
    _steer[0] = escX / eLen;
    _steer[1] = escY / eLen;
    addObstacleAvoidance(sim, i, starRadius, planets, planetCount, _steer);
    const wantA = Math.atan2(_steer[1], _steer[0]);
    sim.shipTurnCmd[i] = clamp(wrapAngle(wantA - heading) * 2.8, -1, 1);
    sim.shipThrustCmd[i] = 1.0;
    sim.shipBrakeCmd[i] = 0;
    sim.shipFire1Cmd[i] = 0;
    sim.shipFire2Cmd[i] = (classId === 'spathi' && hasTarget && dT < 560) ? 1 : 0;
    return;
  }

  // 3) Preferred range adjusted by doctrine & order
  const basePref = sim.shipPreferredRange[i];
  let prefRange = basePref * doc.rangeMult;
  if (isAlly && order === 'KITE') prefRange = Math.max(prefRange * 1.38, 430);
  else if (isAlly && order === 'FOCUS') prefRange *= 0.85;
  else if (isAlly && order === 'WEDGE') prefRange *= 0.82;

  // 4) Boid Separation from nearby ships (O(1) capped neighbor walk in uniform grid)
  let sepX = 0;
  let sepY = 0;
  let sepCount = 0;
  const gx = Math.floor((sx - sim.gridOrigin) * sim.invCellSize);
  const gy = Math.floor((sy - sim.gridOrigin) * sim.invCellSize);
  const dim = sim.gridDim;
  const gridHead = sim.gridHead;
  const gridNext = sim.gridNext;
  const shipX = sim.shipX;
  const shipY = sim.shipY;
  const shipTeam = sim.shipTeam;
  const desiredSep = sim.shipRadius[i] * 2.75 + 28;
  const desiredSepSq = desiredSep * desiredSep;

  if (gx >= 0 && gx < dim && gy >= 0 && gy < dim) {
    const minX = gx > 0 ? gx - 1 : 0;
    const maxX = gx < dim - 1 ? gx + 1 : dim - 1;
    const minY = gy > 0 ? gy - 1 : 0;
    const maxY = gy < dim - 1 ? gy + 1 : dim - 1;
    outer:
    for (let cy = minY; cy <= maxY; cy++) {
      const rowOff = cy * dim;
      for (let cx = minX; cx <= maxX; cx++) {
        let j = gridHead[rowOff + cx];
        while (j !== -1) {
          if (j !== i) {
            const ox = sx - shipX[j];
            const oy = sy - shipY[j];
            const dSq = ox * ox + oy * oy;
            if (dSq > 0.01 && dSq < desiredSepSq) {
              const weight = shipTeam[j] === team ? 1.0 : 0.45;
              const inv = weight / (Math.sqrt(dSq) + 8);
              sepX += ox * inv * 32;
              sepY += oy * inv * 32;
              sepCount++;
              if (sepCount >= 14) break outer;
            }
          }
          j = gridNext[j];
        }
      }
    }
  }
  if (sepCount > 0) {
    const sSq = sepX * sepX + sepY * sepY;
    if (sSq > 3.24) {
      const sInv = 1.8 / Math.sqrt(sSq);
      sepX *= sInv;
      sepY *= sInv;
    }
  }

  // 5) Formation Anchor & Cohesion
  let anchorX = isAlly ? sim.allyCx : sim.enemyCx;
  let anchorY = isAlly ? sim.allyCy : sim.enemyCy;
  let fwdAngle = isAlly ? sim.allyForwardAngle : sim.enemyForwardAngle;

  if (isAlly) {
    if (order === 'SCREEN' && sim.playerIdx >= 0 && sim.shipAlive[sim.playerIdx]) {
      anchorX = shipX[sim.playerIdx];
      anchorY = shipY[sim.playerIdx];
      fwdAngle = sim.shipHeading[sim.playerIdx];
    } else if (wp && wp.active && (order === 'REGROUP' || order === 'LINE' || order === 'WEDGE' || order === 'FLANK')) {
      anchorX = wp.x;
      anchorY = wp.y;
    } else if (order === 'WEDGE' && sim.playerIdx >= 0 && sim.shipAlive[sim.playerIdx]) {
      anchorX = shipX[sim.playerIdx];
      anchorY = shipY[sim.playerIdx];
    }
  }

  const cf = Math.cos(fwdAngle);
  const sf = Math.sin(fwdAngle);
  const fxOff = sim.shipFormX[i];
  const fyOff = sim.shipFormY[i];
  const slotX = anchorX + fxOff * cf - fyOff * sf;
  const slotY = anchorY + fxOff * sf + fyOff * cf;
  const dxSlot = slotX - sx;
  const dySlot = slotY - sy;
  const dSlot = Math.sqrt(dxSlot * dxSlot + dySlot * dySlot) || 1;
  const cohStrength =
    (isAlly && (order === 'REGROUP' || order === 'SCREEN')) ? 1.45 :
      (isAlly && (order === 'LINE' || order === 'WEDGE')) ? (dT > prefRange + 260 ? 1.2 : 0.42) :
        (dT > prefRange + 320 ? doc.cohesion * 1.1 : doc.cohesion * 0.25);

  // 6) Primary Combat Steering Vector
  const strafe = sim.shipStrafeDir[i] || 1;
  const isSpathiRun = classId === 'spathi' && hasTarget && dT < 360;
  const isKiting = hasTarget && (
    isSpathiRun ||
    (isAlly && order === 'KITE' && dT < prefRange * 0.92) ||
    (role === ROLE_ARTILLERY && dT < prefRange * 0.62) ||
    (doc.retreatHp > 0 && sim.shipHull[i] < sim.shipMaxHull[i] * doc.retreatHp && dT < 420)
  );

  // Predictive lead aiming point for target intercept
  const projSpeed = sim.shipPrimarySpeed[i] > 120 ? sim.shipPrimarySpeed[i] : 600;
  const leadT = clamp(dT / projSpeed, 0, 0.85);
  const leadX = tx + tvx * leadT;
  const leadY = ty + tvy * leadT;

  let combatX = 0;
  let combatY = 0;
  let stateId = AI_STATE_ENGAGE;

  if (isAlly && order === 'REGROUP') {
    stateId = AI_STATE_REGROUP;
    combatX = dxSlot / dSlot;
    combatY = dySlot / dSlot;
  } else if (isAlly && order === 'SCREEN' && dT > 460) {
    stateId = AI_STATE_SCREEN;
    combatX = dxSlot / dSlot;
    combatY = dySlot / dSlot;
  } else if (isKiting) {
    stateId = AI_STATE_KITE;
    combatX = -nxT * 1.0 - nyT * strafe * 0.35;
    combatY = -nyT * 1.0 + nxT * strafe * 0.35;
  } else if (hasTarget && ((isAlly && order === 'FLANK') || (role === ROLE_FLANKER && doc.flankBias > 0.3 && dT > 260) || doc.flankBias > 0.5)) {
    stateId = AI_STATE_FLANK;
    const flankScale = dT > prefRange * 1.35 ? 0.88 : 0.65;
    const radial = dT > prefRange ? 0.55 : dT < prefRange * 0.6 ? -0.45 : 0.05;
    combatX = nxT * radial - nyT * strafe * flankScale;
    combatY = nyT * radial + nxT * strafe * flankScale;
  } else if (hasTarget) {
    stateId = dT > prefRange + 190 ? AI_STATE_ADVANCE : AI_STATE_ENGAGE;
    if (dT > prefRange + 110) {
      const ldX = leadX - sx;
      const ldY = leadY - sy;
      const ldLen = Math.sqrt(ldX * ldX + ldY * ldY) || 1;
      combatX = ldX / ldLen;
      combatY = ldY / ldLen;
    } else if (dT < prefRange * 0.55 && role !== ROLE_BRAWLER) {
      combatX = -nxT * 0.65 - nyT * strafe * 0.55;
      combatY = -nyT * 0.65 + nxT * strafe * 0.55;
    } else {
      // Face lead point with light lateral weave
      const ldX = leadX - sx;
      const ldY = leadY - sy;
      const ldLen = Math.sqrt(ldX * ldX + ldY * ldY) || 1;
      combatX = (ldX / ldLen) * 0.85 - nyT * strafe * 0.35;
      combatY = (ldY / ldLen) * 0.85 + nxT * strafe * 0.35;
    }
  } else {
    stateId = AI_STATE_ADVANCE;
    combatX = nxT;
    combatY = nyT;
  }

  sim.shipAiState[i] = stateId;

  _steer[0] = combatX + sepX * 0.92 + (dxSlot / dSlot) * cohStrength;
  _steer[1] = combatY + sepY * 0.92 + (dySlot / dSlot) * cohStrength;

  // 7) Star, Planet & Boundary avoidance (highest priority so ships curve around worlds!)
  addObstacleAvoidance(sim, i, starRadius, planets, planetCount, _steer);

  const steerSq = _steer[0] * _steer[0] + _steer[1] * _steer[1];
  const moveAng = steerSq > 0.0001 ? Math.atan2(_steer[1], _steer[0]) : heading;
  const angDiff = wrapAngle(moveAng - heading);

  sim.shipTurnCmd[i] = clamp(angDiff * 2.8, -1, 1);

  if (stateId === AI_STATE_REGROUP && dSlot < 110) {
    sim.shipThrustCmd[i] = 0.25;
    sim.shipBrakeCmd[i] = 0.6;
  } else if (isKiting || dT > prefRange || Math.abs(angDiff) > 1.1 || stateId === AI_STATE_FLANK) {
    sim.shipThrustCmd[i] = 1.0;
    sim.shipBrakeCmd[i] = 0;
  } else if (dT < prefRange * 0.52 && role !== ROLE_BRAWLER) {
    sim.shipThrustCmd[i] = 0.15;
    sim.shipBrakeCmd[i] = 0.65;
  } else {
    sim.shipThrustCmd[i] = 0.42;
    sim.shipBrakeCmd[i] = 0;
  }

  // 8) Energy Discipline & Firing Decisions (using predictive lead angle!)
  sim.shipFire1Cmd[i] = 0;
  sim.shipFire2Cmd[i] = 0;

  if (!hasTarget) return;

  const energy = sim.shipEnergy[i];
  const maxEnergy = sim.shipMaxEnergy[i];
  const reserve = maxEnergy * doc.energyReserve;
  const aimLeadAng = Math.atan2(leadY - sy, leadX - sx);
  const aimDiff = Math.abs(wrapAngle(aimLeadAng - heading));

  // Weapon ranges by class
  const wRange =
    classId === 'ilwrath' ? 260 :
      classId === 'chmmr' ? 420 :
        classId === 'earthling' ? 780 :
          classId === 'flagship' ? 740 :
            classId === 'urquan' ? 660 :
              classId === 'chenjesu' ? 660 :
                classId === 'mycon' ? 620 : 560;

  const canTurret = classId === 'orz' || classId === 'pkunk';
  if (!isSpathiRun && dT < wRange && (canTurret || aimDiff < 0.42 || isBossTarget && aimDiff < 0.55)) {
    if (energy >= sim.shipPrimaryCost[i] && (energy > reserve || dT < 260 || sim.shipHull[i] < sim.shipMaxHull[i] * 0.35)) {
      sim.shipFire1Cmd[i] = 1;
    }
  }

  // Specials (disciplined per-class triggers)
  if (sim.shipSpecCd[i] > 0) return;

  if (classId === 'spathi') {
    if (dT < 540 && (isSpathiRun || aimDiff > 1.8) && energy >= sim.shipSpecialCost[i]) sim.shipFire2Cmd[i] = 1;
  } else if (classId === 'kohrah') {
    if (dT < 235 && energy >= sim.shipSpecialCost[i]) sim.shipFire2Cmd[i] = 1;
  } else if (classId === 'urquan') {
    if (sim.shipFighterCount[i] < 6 && dT < 920 && energy >= sim.shipSpecialCost[i]) sim.shipFire2Cmd[i] = 1;
  } else if (classId === 'yehat') {
    if (dT < 265 && energy > Math.max(28, sim.shipSpecialCost[i])) sim.shipFire2Cmd[i] = 1;
  } else if (classId === 'earthling' || classId === 'flagship') {
    if (dT < 320 || sim.hasNearbyThreatProj(sx, sy, team, 290)) sim.shipFire2Cmd[i] = 1;
  } else if (classId === 'chenjesu') {
    if (dT < 560 && energy > maxEnergy * 0.48) sim.shipFire2Cmd[i] = 1;
  } else if (classId === 'chmmr') {
    if (dT < 440 && energy > maxEnergy * 0.28) sim.shipFire2Cmd[i] = 1;
  } else if (classId === 'mycon') {
    if (sim.shipHull[i] < sim.shipMaxHull[i] * 0.76 && energy >= sim.shipSpecialCost[i]) sim.shipFire2Cmd[i] = 1;
  } else if (classId === 'ilwrath') {
    if (dT > 390 && !sim.shipCloaked[i] && energy > 30) sim.shipFire2Cmd[i] = 1;
    else if (dT < 185 && sim.shipCloaked[i]) sim.shipCloaked[i] = 0;
  } else if (classId === 'pkunk') {
    if (energy < maxEnergy * 0.34) sim.shipFire2Cmd[i] = 1;
  } else if (classId === 'orz') {
    if (dT < 410 && energy > 30) sim.shipFire2Cmd[i] = 1;
  } else if (classId === 'melnorme') {
    if (dT < 265 && energy > 35) sim.shipFire2Cmd[i] = 1;
  }
}
