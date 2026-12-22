import assert from 'node:assert/strict';
import { SHIP_ORDER } from '../src/data/ships.js';
import { getSystemById } from '../src/game/GameState.js';
import { ArmadaSim, MAX_PER_SIDE } from '../src/game/combat/ArmadaSim.js';

// Real 1000 v 1000 mixed-fleet distribution covering ALL 13 ship classes on each side
const ALLY_COUNTS = {
  flagship: 1,
  earthling: 180,
  chenjesu: 100,
  chmmr: 65,
  spathi: 90,
  yehat: 110,
  pkunk: 80,
  orz: 80,
  urquan: 75,
  kohrah: 74,
  mycon: 60,
  ilwrath: 55,
  melnorme: 30,
};

const ENEMY_COUNTS = {
  flagship: 10,
  earthling: 60,
  chenjesu: 40,
  chmmr: 30,
  spathi: 75,
  yehat: 70,
  pkunk: 60,
  orz: 65,
  urquan: 160,
  kohrah: 180,
  mycon: 110,
  ilwrath: 110,
  melnorme: 30,
};

for (const id of SHIP_ORDER) {
  assert.ok(ALLY_COUNTS[id] > 0, `Ally fleet missing class ${id}`);
  assert.ok(ENEMY_COUNTS[id] > 0, `Enemy fleet missing class ${id}`);
}
const allySum = Object.values(ALLY_COUNTS).reduce((a, b) => a + b, 0);
const enemySum = Object.values(ENEMY_COUNTS).reduce((a, b) => a + b, 0);
assert.equal(allySum, MAX_PER_SIDE, `Ally sum must be ${MAX_PER_SIDE}, got ${allySum}`);
assert.equal(enemySum, MAX_PER_SIDE, `Enemy sum must be ${MAX_PER_SIDE}, got ${enemySum}`);

const system = getSystemById('architect_core');
assert.ok(system, 'Target benchmark system architect_core must exist');

const DT = 0.033;
const PHASE_TICKS = 120;
const sim = new ArmadaSim();

const memBefore = process.memoryUsage().heapUsed;
sim.start({
  allyCounts: ALLY_COUNTS,
  enemyCounts: ENEMY_COUNTS,
  system,
  isSkirmish: true,
  allyDoctrine: 'aggressive',
  enemyDoctrine: 'aggressive',
});
const memAfterStart = process.memoryUsage().heapUsed;

// Orbiting planet obstacles scaled like SystemEngine does for a 1000v1000 theater
const battleSystemScale = Math.min(2.6, Math.max(1.0, ((sim.worldRadius * 0.28) / 400)));
const bodyScale = Math.min(1.55, Math.max(1.0, 0.85 + battleSystemScale * 0.24));
const obstacles = system.planets.map((p) => ({
  x: 0,
  y: 0,
  radius: (p.size || 24) * 1.3 * bodyScale,
}));

function updateObstacles(time) {
  for (let i = 0; i < system.planets.length; i++) {
    const p = system.planets[i];
    const ang = (p.angle || 0) + time * (0.045 / (1 + i * 0.45));
    obstacles[i].x = Math.cos(ang) * p.orbitR * battleSystemScale;
    obstacles[i].y = Math.sin(ang) * p.orbitR * 0.72 * battleSystemScale;
  }
}

function countNonFinite(arr, n) {
  let bad = 0;
  for (let i = 0; i < n; i++) {
    if (!Number.isFinite(arr[i])) bad++;
  }
  return bad;
}

function runPhase(label, ticks) {
  const tickMs = new Float64Array(ticks);
  let maxProj = 0;
  let maxPart = 0;
  let maxBeams = 0;
  let maxFighters = 0;
  let maxRings = 0;
  const heapStart = process.memoryUsage().heapUsed;
  const tAllStart = performance.now();
  for (let i = 0; i < ticks; i++) {
    updateObstacles(sim.time);
    const t0 = performance.now();
    sim.update(DT, null, obstacles);
    tickMs[i] = performance.now() - t0;

    if (sim.projCount > maxProj) maxProj = sim.projCount;
    if (sim.partCount > maxPart) maxPart = sim.partCount;
    if (sim.beamCount > maxBeams) maxBeams = sim.beamCount;
    if (sim.fighterCount > maxFighters) maxFighters = sim.fighterCount;
    if (sim.ringCount > maxRings) maxRings = sim.ringCount;
  }
  const totalMs = performance.now() - tAllStart;
  const heapEnd = process.memoryUsage().heapUsed;
  const sorted = Array.from(tickMs).sort((a, b) => a - b);
  const avgMs = sorted.reduce((a, b) => a + b, 0) / sorted.length;
  const p50 = sorted[Math.floor(sorted.length * 0.5)];
  const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
  const maxMs = sorted[sorted.length - 1];
  const heapDeltaMB = (heapEnd - heapStart) / (1024 * 1024);

  console.log(`[${label}] ${ticks} ticks (${totalMs.toFixed(1)} ms wall) | avg=${avgMs.toFixed(2)} ms | p50=${p50.toFixed(2)} ms | p95=${p95.toFixed(2)} ms | max=${maxMs.toFixed(2)} ms | heap=${heapDeltaMB >= 0 ? '+' : ''}${heapDeltaMB.toFixed(2)} MB`);
  console.log(`  alive=${sim.allyAlive}/${sim.allyTotal} vs ${sim.enemyAlive}/${sim.enemyTotal} | kills=${sim.kills} | losses=${sim.allyLosses} | peak proj=${maxProj} part=${maxPart} beams=${maxBeams} fighters=${maxFighters} rings=${maxRings}`);
}

console.log(`=== 1000v1000 MIXED-FLEET BENCHMARK (${system.id}, 13 classes/side, ${obstacles.length} planets + star r=${sim.starRadius.toFixed(0)}, worldR=${sim.worldRadius.toFixed(0)}) ===`);
// Phase 1: Initial 120 ticks (approach + first contact)
runPhase('Phase 1: Approach 1-120', PHASE_TICKS);
// Phase 2: Next 120 ticks (full active multi-weapon brawl + kills)
runPhase('Phase 2: Active Brawl 121-240', PHASE_TICKS);

const memAfterRun = process.memoryUsage().heapUsed;

// Check for NaNs across ALL live TypedArray buffers
const rs = sim.getRenderState();
let nanCount = 0;
nanCount += countNonFinite(rs.shipX, rs.shipCount);
nanCount += countNonFinite(rs.shipY, rs.shipCount);
nanCount += countNonFinite(rs.shipVx, rs.shipCount);
nanCount += countNonFinite(rs.shipVy, rs.shipCount);
nanCount += countNonFinite(rs.shipHeading, rs.shipCount);
nanCount += countNonFinite(rs.shipHull, rs.shipCount);
nanCount += countNonFinite(rs.shipEnergy, rs.shipCount);
nanCount += countNonFinite(rs.projX, rs.projCount);
nanCount += countNonFinite(rs.projY, rs.projCount);
nanCount += countNonFinite(rs.partX, rs.partCount);
nanCount += countNonFinite(rs.partY, rs.partCount);
nanCount += countNonFinite(rs.fighterX, rs.fighterCount);
nanCount += countNonFinite(rs.fighterY, rs.fighterCount);
if (rs.beamPool?.count > 0) {
  nanCount += countNonFinite(rs.beamPool.x1, rs.beamPool.count);
  nanCount += countNonFinite(rs.beamPool.y1, rs.beamPool.count);
  nanCount += countNonFinite(rs.beamPool.x2, rs.beamPool.count);
  nanCount += countNonFinite(rs.beamPool.y2, rs.beamPool.count);
}
if (rs.ringPool?.count > 0) {
  nanCount += countNonFinite(rs.ringPool.x, rs.ringPool.count);
  nanCount += countNonFinite(rs.ringPool.y, rs.ringPool.count);
  nanCount += countNonFinite(rs.ringPool.radius, rs.ringPool.count);
}

let aliveCheck = 0;
for (let i = 0; i < rs.shipCount; i++) {
  if (rs.shipAlive[i] === 1) aliveCheck++;
}

const heapRunMB = (memAfterRun - memAfterStart) / (1024 * 1024);
const heapTotalMB = (memAfterRun - memBefore) / (1024 * 1024);
console.log(`Total heap delta: ${heapRunMB >= 0 ? '+' : ''}${heapRunMB.toFixed(2)} MB over 240 ticks (${heapTotalMB >= 0 ? '+' : ''}${heapTotalMB.toFixed(2)} MB incl. init)`);
console.log(`Alive scan=${aliveCheck} (tracked=${sim.allyAlive + sim.enemyAlive}) | NaN count: ${nanCount}`);

assert.equal(nanCount, 0, `Detected ${nanCount} NaN/Infinite values in simulation buffers`);
assert.equal(aliveCheck, sim.allyAlive + sim.enemyAlive, 'Alive flag scan mismatch with tracked allyAlive+enemyAlive');
assert.ok(sim.kills > 0, `Expected kills during active brawl phase, got ${sim.kills}`);
