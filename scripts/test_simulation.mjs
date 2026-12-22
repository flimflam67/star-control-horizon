import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  SHIP_CLASSES,
  SHIP_ORDER,
  ESCORT_MODS,
  FACTIONS,
  BOSS_SPECS,
  FLAGSHIP_MODULES,
  getShipRank,
} from '../src/data/ships.js';
import {
  STAR_SYSTEMS,
  RELICS,
  PLANET_ARCHETYPES,
  QUASISPACE_LINKS,
  PORTAL_LINKS,
  TERRITORY_ZONES,
  getSystemsByDimension,
} from '../src/data/galaxy.js';
import { CHARACTERS, INITIAL_MISSIONS, CODEX_LORE, getDialogueTree } from '../src/data/story.js';
import {
  createInitialGameState,
  createFleetShip,
  computeFlagshipStats,
  calcJumpCost,
  evaluateMissions,
  migrateGameState,
  captureSystem,
  getAvailablePortals,
  advanceWarfront,
  getSystemById,
} from '../src/game/GameState.js';
import { CombatEngine } from '../src/game/CombatEngine.js';
import { StarmapEngine } from '../src/game/StarmapRenderer.js';
import { SystemEngine } from '../src/game/SystemEngine.js';
import { ArmadaSim, MAX_PER_SIDE, CLASS_IDS } from '../src/game/combat/ArmadaSim.js';

const ROOT = path.resolve(import.meta.dirname, '..');

function assertFiniteArray(arr, count, label) {
  for (let i = 0; i < count; i++) {
    assert.ok(Number.isFinite(arr[i]), `Non-finite value in ${label}[${i}]: ${arr[i]}`);
  }
}

function assertSimFinite(sim, label) {
  const rs = sim.getRenderState();
  assertFiniteArray(rs.shipX, rs.shipCount, `${label}.shipX`);
  assertFiniteArray(rs.shipY, rs.shipCount, `${label}.shipY`);
  assertFiniteArray(rs.shipVx, rs.shipCount, `${label}.shipVx`);
  assertFiniteArray(rs.shipVy, rs.shipCount, `${label}.shipVy`);
  assertFiniteArray(rs.shipHeading, rs.shipCount, `${label}.shipHeading`);
  assertFiniteArray(rs.shipHull, rs.shipCount, `${label}.shipHull`);
  assertFiniteArray(rs.shipEnergy, rs.shipCount, `${label}.shipEnergy`);
  assertFiniteArray(rs.projX, rs.projCount, `${label}.projX`);
  assertFiniteArray(rs.projY, rs.projCount, `${label}.projY`);
  assertFiniteArray(rs.partX, rs.partCount, `${label}.partX`);
  assertFiniteArray(rs.partY, rs.partCount, `${label}.partY`);
  assertFiniteArray(rs.fighterX, rs.fighterCount, `${label}.fighterX`);
  assertFiniteArray(rs.fighterY, rs.fighterCount, `${label}.fighterY`);
  if (rs.beamPool?.count > 0) {
    assertFiniteArray(rs.beamPool.x1, rs.beamPool.count, `${label}.beamPool.x1`);
    assertFiniteArray(rs.beamPool.y1, rs.beamPool.count, `${label}.beamPool.y1`);
    assertFiniteArray(rs.beamPool.x2, rs.beamPool.count, `${label}.beamPool.x2`);
    assertFiniteArray(rs.beamPool.y2, rs.beamPool.count, `${label}.beamPool.y2`);
  }
  if (rs.ringPool?.count > 0) {
    assertFiniteArray(rs.ringPool.x, rs.ringPool.count, `${label}.ringPool.x`);
    assertFiniteArray(rs.ringPool.y, rs.ringPool.count, `${label}.ringPool.y`);
    assertFiniteArray(rs.ringPool.radius, rs.ringPool.count, `${label}.ringPool.radius`);
  }
}

// ============================================================================
// 1. Data integrity: 13 ships, 36 systems (20 HS + 16 QS), 10 relics, 13 chars,
//    PORTAL_LINKS, QUASISPACE_LINKS, TERRITORY_ZONES, BOSS_SPECS, Mk I-VI
// ============================================================================
assert.equal(SHIP_ORDER.length, 13, 'Should have 13 playable ship classes');
assert.equal(CLASS_IDS.length, 13, 'ArmadaSim CLASS_IDS should cover all 13 ship classes');
for (const id of SHIP_ORDER) {
  assert.ok(CLASS_IDS.includes(id), `CLASS_IDS missing ${id}`);
  const s = SHIP_CLASSES[id];
  assert.ok(s && s.engineOffsets.length > 0 && s.muzzleOffsets.length > 0, `Invalid ship spec: ${id}`);
  assert.ok(FACTIONS[s.faction]?.shortName, `Missing FACTIONS entry for ship ${id} (${s.faction})`);
  assert.ok(['brawler', 'flanker', 'artillery', 'support', 'carrier'].includes(s.aiRole), `Invalid aiRole on ${id}: ${s.aiRole}`);
  assert.ok(Number.isFinite(s.preferredRange) && s.preferredRange > 0, `Invalid preferredRange on ${id}`);
  assert.ok(Number.isFinite(s.mass) && s.mass > 0, `Invalid mass on ${id}`);
}
assert.ok(FACTIONS.precursor && FACTIONS.neutral, 'FACTIONS must include precursor and neutral');

assert.equal(STAR_SYSTEMS.length, 36, 'Should have 36 star systems');
const hsSystems = getSystemsByDimension('hyperspace');
const qsSystems = getSystemsByDimension('quasispace');
assert.equal(hsSystems.length, 20, 'Should have 20 HyperSpace systems');
assert.equal(qsSystems.length, 16, 'Should have 16 QuasiSpace systems');
assert.ok(getSystemById('mu_cephei') && getSystemById('antares'), 'Missing mu_cephei / antares in HyperSpace');
assert.ok(getSystemById('architect_core')?.isAct2Boss, 'Missing architect_core Act II boss system');
assert.ok(getSystemById('rigel')?.isFinalBoss, 'Missing rigel Act I boss system');

assert.equal(Object.keys(RELICS).length, 10, 'Should have 10 relics (5 HS + 5 QS)');
for (const [rid, rel] of Object.entries(RELICS)) {
  const sys = getSystemById(rel.systemId);
  assert.ok(sys && sys.planets.some((p) => p.relicId === rid), `Unplaced relic: ${rid}`);
}

assert.ok(Object.keys(CHARACTERS).length >= 13, 'Should have at least 13 characters');
for (const [cid, ch] of Object.entries(CHARACTERS)) {
  assert.ok(FACTIONS[ch.faction], `Missing FACTIONS entry for character ${cid} (${ch.faction})`);
  assert.ok(ch.portrait, `Missing portrait for character ${cid}`);
  const portraitDisk = path.join(ROOT, 'public', ch.portrait.replace(/^\.?\//, ''));
  assert.ok(fs.existsSync(portraitDisk), `Missing portrait asset on disk for ${cid}: ${portraitDisk}`);
}

for (const sys of STAR_SYSTEMS) {
  assert.ok(['hyperspace', 'quasispace'].includes(sys.dimension), `Invalid dimension on ${sys.id}: ${sys.dimension}`);
  const sysFaction = FACTIONS[sys.faction];
  assert.ok(sysFaction && sysFaction.shortName && sysFaction.name, `Missing FACTIONS entry for system ${sys.id} (${sys.faction})`);
  assert.ok(sys.sectorOwner && FACTIONS[sys.sectorOwner], `Invalid sectorOwner on ${sys.id}: ${sys.sectorOwner}`);
  assert.ok(Number.isFinite(sys.strategicValue) && sys.strategicValue > 0, `Invalid strategicValue on ${sys.id}`);
  if (sys.garrison) {
    assert.ok(sys.garrison.length > 0, `Empty garrison on ${sys.id}`);
    for (const gid of sys.garrison) {
      const ship = SHIP_CLASSES[gid];
      assert.ok(ship, `Unknown garrison ship class ${gid} on ${sys.id}`);
      assert.ok(FACTIONS[ship.faction]?.shortName, `Missing FACTIONS entry for garrison ship ${gid} (${ship.faction}) on ${sys.id}`);
    }
  }
  for (const p of sys.planets) {
    assert.ok(PLANET_ARCHETYPES[p.type], `Bad planet archetype ${p.type} on ${p.id}`);
    if (p.contactId) assert.ok(CHARACTERS[p.contactId], `Bad contactId ${p.contactId} on ${p.id}`);
    if (p.relicId) assert.ok(RELICS[p.relicId], `Bad relicId ${p.relicId} on ${p.id}`);
    if (p.bossId) assert.ok(BOSS_SPECS[p.bossId], `Bad bossId ${p.bossId} on ${p.id}`);
  }
}

for (const [archKey, expectedKind] of [['crystal', 7], ['void_nexus', 8], ['precursor_ring', 9]]) {
  assert.ok(PLANET_ARCHETYPES[archKey], `Missing PLANET_ARCHETYPES.${archKey}`);
  assert.equal(PLANET_ARCHETYPES[archKey].planetKind, expectedKind, `${archKey}.planetKind must match PLANET_FS uKind == ${expectedKind}`);
}
for (const [ak, arch] of Object.entries(PLANET_ARCHETYPES)) {
  assert.ok(Number.isInteger(arch.planetKind) && arch.planetKind >= 0 && arch.planetKind <= 9, `Invalid planetKind on ${ak}`);
}

assert.ok(PORTAL_LINKS.length >= 4, 'Should have at least 4 PORTAL_LINKS');
for (const link of PORTAL_LINKS) {
  const a = getSystemById(link.from);
  const b = getSystemById(link.to);
  assert.ok(a && b, `Portal link endpoints missing: ${link.from} <-> ${link.to}`);
  assert.notEqual(a.dimension, b.dimension, `Portal link ${link.id} must cross dimensions`);
  if (link.requiresRelic) assert.ok(RELICS[link.requiresRelic], `Portal ${link.id} bad requiresRelic: ${link.requiresRelic}`);
}

assert.ok(QUASISPACE_LINKS.length >= 6, 'Should have HS + QS fast-travel links');
for (const ql of QUASISPACE_LINKS) {
  const a = getSystemById(ql.from);
  const b = getSystemById(ql.to);
  assert.ok(a && b, `QuasiSpace link endpoints missing: ${ql.from} <-> ${ql.to}`);
  assert.equal(a.dimension, ql.dimension, `Link ${ql.from} dimension mismatch`);
  assert.equal(b.dimension, ql.dimension, `Link ${ql.to} dimension mismatch`);
  if (ql.requiresRelic) assert.ok(RELICS[ql.requiresRelic], `Link bad requiresRelic: ${ql.requiresRelic}`);
}

assert.ok(TERRITORY_ZONES.length >= 12, 'Should have expanded TERRITORY_ZONES');
for (const tz of TERRITORY_ZONES) {
  assert.ok(['hyperspace', 'quasispace'].includes(tz.dimension), `Invalid territory dimension: ${tz.label}`);
  assert.ok(FACTIONS[tz.faction], `Invalid territory faction: ${tz.label} (${tz.faction})`);
}

for (const bid of ['samatra', 'architect']) {
  const b = BOSS_SPECS[bid];
  assert.ok(b && b.hull > 0 && b.pylons >= 4 && b.radius > 50, `Invalid BOSS_SPECS.${bid}`);
  assert.ok(FACTIONS[b.faction], `Invalid faction on BOSS_SPECS.${bid}`);
  assert.ok(b.pylonDamageMitigation > 0 && b.pylonDamageMitigation < 1, `Invalid pylonDamageMitigation on ${bid}`);
}

assert.ok(INITIAL_MISSIONS.length >= 12, 'Should have 12+ missions');
assert.ok(CODEX_LORE.length >= 10, 'Should have expanded CODEX_LORE');
const missionCategories = new Set(INITIAL_MISSIONS.map((m) => m.category));
for (const cat of ['MAIN', 'ALLIANCE', 'ACT II', 'CONQUEST']) {
  assert.ok(missionCategories.has(cat), `Missing mission category: ${cat}`);
}

for (const [cat, mods] of Object.entries(FLAGSHIP_MODULES)) {
  assert.ok(mods.length >= 6, `FLAGSHIP_MODULES.${cat} should include Mk I-VI (6 tiers)`);
  for (const m of mods) {
    assert.ok(m.id && m.name && Number.isFinite(m.cost), `Invalid module entry in ${cat}`);
  }
}

// ============================================================================
// 2. Dialogue integrity across fresh, mid-game, Act I cleared, Act II endgame
// ============================================================================
const freshState = createInitialGameState();
const midState = {
  ...createInitialGameState(),
  relics: ['resonator', 'cipher'],
  allies: ['spathi', 'melnorme'],
  flags: {
    hayes_briefed: true,
    spathi_allied: true,
    melnorme_allied: true,
    chenjesu_shield_weakened: true,
    yehat_duel_won: true,
    quasi_intel_bought: true,
  },
  bioData: 2,
  battlesWon: 2,
  ru: 1200,
};
const act1ClearedState = {
  ...createInitialGameState(),
  act: 2,
  dimension: 'quasispace',
  quasiUnlocked: true,
  relics: ['resonator', 'cipher', 'override_key', 'prism_lens', 'phoenix_seed'],
  allies: ['spathi', 'chenjesu', 'chmmr', 'yehat', 'melnorme', 'orz'],
  flags: {
    hayes_briefed: true,
    spathi_allied: true,
    chenjesu_shield_weakened: true,
    chenjesu_allied: true,
    yehat_duel_won: true,
    yehat_civil_war: true,
    yehat_allied: true,
    melnorme_allied: true,
    orz_allied: true,
    quasi_unlocked: true,
    samatra_destroyed: true,
  },
  defeatedBosses: { samatra: true },
  bioData: 4,
  battlesWon: 6,
  ru: 3500,
};
const endState = {
  ...createInitialGameState(),
  act: 3,
  dimension: 'quasispace',
  quasiUnlocked: true,
  conquestMode: true,
  relics: Object.keys(RELICS),
  allies: ['spathi', 'chenjesu', 'chmmr', 'yehat', 'pkunk', 'mycon', 'ilwrath', 'melnorme', 'orz'],
  flags: {
    hayes_briefed: true,
    spathi_allied: true,
    chenjesu_shield_weakened: true,
    chenjesu_allied: true,
    yehat_duel_won: true,
    yehat_civil_war: true,
    yehat_allied: true,
    melnorme_allied: true,
    orz_allied: true,
    mycon_allied: true,
    ilwrath_deceived: true,
    ilwrath_allied: true,
    pkunk_allied: true,
    chmmr_integrated: true,
    quasi_unlocked: true,
    samatra_destroyed: true,
    architect_defeated: true,
    conquest_mode: true,
  },
  defeatedBosses: { samatra: true, architect: true },
  bioData: 6,
  battlesWon: 12,
  ru: 9000,
};

for (const cid of Object.keys(CHARACTERS)) {
  for (const [label, st] of [['fresh', freshState], ['mid', midState], ['act1', act1ClearedState], ['end', endState]]) {
    const t = getDialogueTree(cid, st);
    assert.ok(t && t.nodes && t.nodes[t.start], `Missing start node for ${cid} (${label})`);
    for (const [nid, n] of Object.entries(t.nodes)) {
      for (const ch of n.choices || []) {
        if (ch.next) assert.ok(t.nodes[ch.next], `Broken dialogue link ${cid}:${nid} -> ${ch.next} (${label})`);
      }
    }
  }
}

// ============================================================================
// 3. GameState: veterancy, Mk I-VI stats, migration, portals, warfront, missions
// ============================================================================
assert.equal(getShipRank(0).code, 'ENS');
assert.equal(getShipRank(160).code, 'LT');
assert.equal(getShipRank(420).code, 'CDR');
assert.equal(getShipRank(820).code, 'ACE');
assert.ok(getShipRank(820).dmgMult > 1.2);

const fsMk4 = computeFlagshipStats({
  primary: 'hellbore', secondary: 'nova_pulse', hull: 'hull_mk4', drive: 'drive_mk4', reactor: 'reactor_mk4', fuel: 'fuel_mk4',
});
assert.equal(fsMk4.maxHull, 600);
assert.equal(fsMk4.maxFuel, 480);

const fsMk6 = computeFlagshipStats({
  primary: 'architect_prism', secondary: 'phase_nova', hull: 'hull_mk6', drive: 'drive_mk6', reactor: 'reactor_mk6', fuel: 'fuel_mk6',
});
assert.equal(fsMk6.maxHull, 1120);
assert.equal(fsMk6.maxFuel, 1050);
assert.equal(fsMk6.maxEnergy, 520);
assert.equal(fsMk6.primaryDamage, 88);

// Portal & fast-travel jump costs
const sol = getSystemById('sol');
const deneb = getSystemById('deneb');
const vega = getSystemById('vega');
const orion = getSystemById('orion_spur');
const rigel = getSystemById('rigel');
const singThresh = getSystemById('singularity_threshold');
assert.equal(calcJumpCost(sol, deneb, freshState).isQuasiSpace, true);
assert.equal(calcJumpCost(vega, orion, act1ClearedState).isQuasiSpace, true);
const lockedPortalCost = calcJumpCost(rigel, singThresh, freshState);
assert.equal(lockedPortalCost.isPortal, true);
assert.equal(lockedPortalCost.locked, true);
const openPortalCost = calcJumpCost(rigel, singThresh, act1ClearedState);
assert.equal(openPortalCost.isPortal, true);
assert.equal(openPortalCost.locked, false);
assert.ok(openPortalCost.fuel < lockedPortalCost.fuel, 'Unlocked portal should use lower fuel cost');

const rigelPortals = getAvailablePortals('rigel', act1ClearedState);
assert.ok(rigelPortals.some((p) => p.targetSystemId === 'singularity_threshold' && p.unlocked), 'Rigel portal should unlock after Sa-Matra');

// evaluateMissions checks
evaluateMissions(act1ClearedState);
assert.ok(act1ClearedState.allies.includes('chmmr'), 'Chmmr should unlock when Chenjesu allied');
assert.equal(act1ClearedState.quasiUnlocked, true, 'Act I cleared should keep quasiUnlocked');
evaluateMissions(endState);
assert.equal(endState.conquestMode, true, 'Endgame should keep conquestMode active');

// migrateGameState upgrading a minimal legacy v1 save cleanly
const legacyV1 = {
  currentSystemId: 'vega',
  currentSystemName: 'Vega',
  fuel: 95,
  ru: 420,
  dayCount: 18,
  relics: ['resonator'],
  allies: ['spathi'],
  flags: { hayes_briefed: true },
  fleet: [createFleetShip('flagship', { uid: 'legacy_fs' })],
  patrols: [{ id: 'patrol_1', faction: 'kohrah', fleet: ['kohrah'], x: 750, y: 310 }],
};
const migrated = migrateGameState(legacyV1);
assert.equal(migrated.dimension, 'hyperspace');
assert.equal(migrated.act, 1);
assert.equal(migrated.quasiUnlocked, false);
assert.equal(migrated.conquestMode, false);
assert.ok(migrated.capturedSystems && migrated.defeatedBosses && Array.isArray(migrated.bounties));
assert.equal(migrated.skirmishWins, 0);
assert.equal(migrated.patrols.find((p) => p.id === 'patrol_1')?.dimension, 'hyperspace');
assert.ok(migrated.patrols.some((p) => p.dimension === 'quasispace'), 'Migration should append QuasiSpace patrols');
assert.equal(migrated.missions.length, INITIAL_MISSIONS.length, 'Migration should merge full INITIAL_MISSIONS');

const legacyPostAct1 = migrateGameState({ ...legacyV1, flags: { samatra_destroyed: true } });
assert.equal(legacyPostAct1.quasiUnlocked, true);
assert.equal(legacyPostAct1.act, 2);
assert.equal(legacyPostAct1.capturedSystems.rigel, 'human');

const legacyPostAct2 = migrateGameState({ ...legacyV1, flags: { architect_defeated: true } });
assert.equal(legacyPostAct2.conquestMode, true);
assert.equal(legacyPostAct2.act, 3);
assert.equal(legacyPostAct2.capturedSystems.architect_core, 'human');

// captureSystem & advanceWarfront
const warState = createInitialGameState();
warState.conquestMode = true;
warState.defeatedBosses.architect = true;
warState.patrols = warState.patrols.filter((p) => p.dimension === 'hyperspace').slice(0, 1);
advanceWarfront(warState, 30);
assert.ok(warState.patrols.length > 1, 'advanceWarfront should respawn patrols');
assert.ok(warState.bounties.length > 0, 'advanceWarfront in conquest mode should generate bounties');
const bountyTarget = warState.bounties[0].systemId;
const cap = captureSystem(warState, bountyTarget, 'human');
assert.equal(cap.owner, 'human');
assert.equal(warState.capturedSystems[bountyTarget], 'human');
assert.ok(warState.conquestWavesCleared >= 1, 'Clearing bounty system should increment conquestWavesCleared');

// ============================================================================
// 4. StarmapEngine viewport bounds + pickSystem across BOTH dimensions
// ============================================================================
const noop = () => {};
const mockRenderer = {
  width: 1280,
  height: 720,
  shipImages: {},
  useGL: false,
  drawBackground: noop,
  clearFX: noop,
  drawCelestial: noop,
  drawShip: noop,
  drawPlume: noop,
};
const mockAudio = { setMood: noop, playUI: noop, playWeapon: noop, playHit: noop, playExplosion: noop, playWarp: noop };
const mockInput = { isDown: () => false, consume: () => false, mouseDownLeft: false, mouseDownRight: false, mouseX: 0, mouseY: 0 };

for (const [vw, vh] of [[1280, 720], [1024, 640], [900, 640], [800, 600]]) {
  const sm = new StarmapEngine({ width: vw, height: vh }, mockAudio);
  for (const dim of ['hyperspace', 'quasispace']) {
    sm.setDimension(dim);
    const list = getSystemsByDimension(dim);
    for (const sys of list) {
      const pt = sm.toScreen(sys.x, sys.y);
      assert.ok(pt.x >= 20 && pt.x <= vw - 294, `${dim}:${sys.id} clipped horizontally at ${vw}x${vh} (x=${pt.x})`);
      assert.ok(pt.y >= 64 && pt.y <= vh - 20, `${dim}:${sys.id} clipped vertically at ${vw}x${vh} (y=${pt.y})`);
      const picked = sm.pickSystem(pt.x, pt.y, dim);
      assert.equal(picked?.id, sys.id, `${dim}:${sys.id} should pick cleanly at ${vw}x${vh}`);
    }
  }
  // Cross-dimension isolation check
  const solPt = sm.toScreen(sol.x, sol.y);
  const crossPick = sm.pickSystem(solPt.x, solPt.y, 'quasispace');
  assert.ok(!crossPick || crossPick.dimension === 'quasispace', 'QuasiSpace pickSystem must never return HyperSpace system');
}

// ============================================================================
// 5. Existing CombatEngine headless tests (backward compatibility)
// ============================================================================
const combat = new CombatEngine(mockRenderer, mockAudio, mockInput);
combat.start({
  allyFleet: [
    createFleetShip('flagship', { uid: 'a1', xp: 850 }),
    createFleetShip('chmmr', { uid: 'a2', mod: 'armor' }),
    createFleetShip('pkunk', { uid: 'a3' }),
    createFleetShip('orz', { uid: 'a4' }),
  ],
  enemyFleet: ['urquan', 'ilwrath', 'mycon', 'melnorme'],
  isFinalBoss: true,
  isSkirmish: true,
});

const a1 = combat.ships.find((s) => s.uid === 'a1');
const a2 = combat.ships.find((s) => s.uid === 'a2');
assert.equal(a1.rankCode, 'ACE');
assert.equal(a2.maxHull, Math.round(SHIP_CLASSES.chmmr.maxHull * ESCORT_MODS.armor.hullMult));

const t0 = combat.time;
combat.togglePause();
combat.update(0.05);
assert.equal(combat.time, t0, 'CombatEngine paused sim must not advance time');
combat.togglePause();

const e0 = combat.ships.find((s) => s.team === 'enemy');
a1.x = 0; a1.y = 200; a1.vx = 180; a1.vy = 0;
e0.x = 40; e0.y = 200; e0.vx = -180; e0.vy = 0;
const preHull = e0.hull;
combat._resolveShipAndAsteroidCollisions();
assert.ok(e0.x - a1.x >= a1.spec.radius + e0.spec.radius - 0.1, 'Overlapping ships must separate');
assert.ok(e0.hull < preHull, 'High-speed opposing ramming must damage ship');

const h0 = combat.boss.hull;
combat._damageBoss(40, 0, 0);
assert.equal(h0 - combat.boss.hull, 20, 'Active shield pylons should halve core damage');
combat.boss.pylons.forEach((p) => { p.hp = 0; });
const h1 = combat.boss.hull;
combat._damageBoss(40, 0, 0);
assert.equal(h1 - combat.boss.hull, 40, 'Dropping all pylons should allow full core damage');

combat.fighters.push({ x: a1.x, y: a1.y, vx: 0, vy: 0, heading: 0, team: 'ally', ownerId: a1.uid, hp: 16, ammo: 0, returning: true, fireCd: 0.4, color: '#fff' });
combat._updateFighters(0.016);
assert.equal(combat.fighters.length, 0, 'Empty fighter should dock into carrier');

let resultObj = null;
combat.onComplete = (r) => { resultObj = r; };
combat.requestRetreat();
assert.ok(combat.retreatSpool > 0 && !combat.finished, 'Retreat should spool rather than end instantaneously');
for (let i = 0; i < 90; i++) combat.update(0.05);
assert.equal(resultObj?.outcome, 'retreat', 'Retreat should complete after spool timer finishes');

// ============================================================================
// 6. ArmadaSim headless tests: 1v1, 50v50 + planets, orders, bosses, docking,
//    retreat spool, render/HUD/minimap contracts, and 1000v1000 smoke check
// ============================================================================

// 6a. 1v1 duel
const sim = new ArmadaSim();
sim.start({
  allyCounts: { flagship: 1 },
  enemyCounts: { urquan: 1 },
  system: sol,
  isSkirmish: true,
});
assert.equal(sim.allyTotal, 1);
assert.equal(sim.enemyTotal, 1);
const dt0 = sim.time;
sim.togglePause();
sim.update(0.05);
assert.equal(sim.time, dt0, 'ArmadaSim paused sim must not advance time');
sim.togglePause();
for (let i = 0; i < 60; i++) sim.update(0.033);
assertSimFinite(sim, '1v1');
assert.ok(sim.time > 1.5, '1v1 sim should advance time');

// 6b. 50v50 battle with planet obstacles + all tactical orders
const planets50 = [
  { x: -320, y: 0, radius: 68 },
  { x: 320, y: 120, radius: 72 },
  { x: 0, y: -380, radius: 56 },
];
sim.start({
  allyCounts: { flagship: 1, earthling: 15, chenjesu: 10, yehat: 12, spathi: 6, chmmr: 6 },
  enemyCounts: { urquan: 12, kohrah: 14, mycon: 10, ilwrath: 10, melnorme: 4 },
  system: getSystemById('vega'),
  isSkirmish: true,
  allyDoctrine: 'balanced',
  enemyDoctrine: 'aggressive',
});
assert.equal(sim.allyTotal, 50);
assert.equal(sim.enemyTotal, 50);
for (const order of ['LINE', 'WEDGE', 'FLANK', 'SCREEN', 'FOCUS', 'KITE', 'ENGAGE', 'REGROUP']) {
  sim.setOrder(order);
  assert.equal(sim.order, order, `setOrder(${order}) should stick`);
  for (let i = 0; i < 12; i++) sim.update(0.033, null, planets50);
}
assertSimFinite(sim, '50v50');
for (let i = 0; i < sim.shipCount; i++) {
  if (sim.shipAlive[i] !== 1) continue;
  for (const pl of planets50) {
    const d = Math.hypot(sim.shipX[i] - pl.x, sim.shipY[i] - pl.y);
    assert.ok(d >= pl.radius * 0.85, `Ship ${i} embedded deep inside planet obstacle (d=${d.toFixed(1)}, r=${pl.radius})`);
  }
}

// 6c. Boss pylon mitigation: BOTH samatra AND architect
for (const [bid, expectedWithPylons] of [['samatra', 50], ['architect', 35]]) {
  sim.start({
    allyCounts: { flagship: 1, chmmr: 1 },
    enemyCounts: { kohrah: 1 },
    bossId: bid,
    isFinalBoss: true,
    isSkirmish: true,
  });
  assert.equal(sim.boss?.id, bid, `Expected boss ${bid}`);
  assert.equal(sim.boss.maxPylons, BOSS_SPECS[bid].pylons);
  const bh0 = sim.boss.hull;
  sim._damageBoss(100, sim.boss.x, sim.boss.y);
  assert.equal(Math.round(bh0 - sim.boss.hull), expectedWithPylons, `${bid} active pylons must mitigate core damage`);
  for (const py of sim.boss.pylonsList) py.hp = 0;
  sim.boss.pylons = 0;
  const bh1 = sim.boss.hull;
  sim._damageBoss(100, sim.boss.x, sim.boss.y);
  assert.equal(Math.round(bh1 - sim.boss.hull), 100, `${bid} with 0 pylons must take full core damage`);
}

// 6d. Fighter docking in ArmadaSim
sim.start({ allyCounts: { urquan: 1 }, enemyCounts: { earthling: 1 }, isSkirmish: true });
const carrierIdx = 0;
const preEnergy = sim.shipEnergy[carrierIdx];
sim.fighterCount = 1;
sim.fighterX[0] = sim.shipX[carrierIdx];
sim.fighterY[0] = sim.shipY[carrierIdx];
sim.fighterVx[0] = 0;
sim.fighterVy[0] = 0;
sim.fighterHeading[0] = 0;
sim.fighterTeam[0] = 0;
sim.fighterOwnerIdx[0] = carrierIdx;
sim.fighterHp[0] = 12;
sim.fighterAmmo[0] = 0;
sim.fighterReturning[0] = 1;
sim.fighterFireCd[0] = 0;
sim.shipFighterCount[carrierIdx] = 1;
sim.shipEnergy[carrierIdx] = Math.max(0, preEnergy - 10);
sim._updateFighters(0.016);
assert.equal(sim.fighterCount, 0, 'ArmadaSim empty fighter should dock into carrier');
assert.equal(sim.shipFighterCount[carrierIdx], 0, 'Carrier fighterCount should decrement on dock');

// 6e. Retreat spool in ArmadaSim
let armadaRes = null;
sim.onComplete = (r) => { armadaRes = r; };
sim.requestRetreat();
assert.ok(sim.retreatSpool > 0 && !sim.finished, 'ArmadaSim retreat must spool');
for (let i = 0; i < 90; i++) sim.update(0.05);
assert.equal(armadaRes?.outcome, 'retreat', 'ArmadaSim retreat should finish after spool');
assert.equal(sim.getResult().outcome, 'retreat');

// 6f. 1000 v 1000 smoke check (all 13 classes, Spatial Hash, zero NaNs, kills accumulate, HUD capped)
const ally1000 = { flagship: 1, earthling: 180, chenjesu: 100, chmmr: 60, spathi: 90, yehat: 110, pkunk: 80, orz: 80, urquan: 80, kohrah: 79, mycon: 60, ilwrath: 50, melnorme: 30 };
const enemy1000 = { urquan: 160, kohrah: 180, mycon: 120, ilwrath: 120, spathi: 80, yehat: 80, pkunk: 60, orz: 60, earthling: 50, chenjesu: 40, chmmr: 20, melnorme: 20, flagship: 10 };
assert.equal(Object.values(ally1000).reduce((a, b) => a + b, 0), MAX_PER_SIDE);
assert.equal(Object.values(enemy1000).reduce((a, b) => a + b, 0), MAX_PER_SIDE);

sim.start({
  allyCounts: ally1000,
  enemyCounts: enemy1000,
  system: getSystemById('architect_core'),
  isSkirmish: true,
});
assert.equal(sim.allyTotal, 1000);
assert.equal(sim.enemyTotal, 1000);
assert.equal(sim.shipCount, 2000);
for (let i = 0; i < 240; i++) sim.update(0.033, null, planets50);
assertSimFinite(sim, '1000v1000');
const rs1k = sim.getRenderState();
for (const key of ['shipX', 'shipY', 'shipHeading', 'shipAlive', 'shipTeam', 'shipClassIdx', 'shipColorR', 'shipColorG', 'shipColorB', 'projX', 'partX', 'fighterX', 'beamPool', 'ringPool']) {
  assert.ok(rs1k[key] !== undefined, `getRenderState() missing ${key}`);
}
assert.ok(sim.kills > 0 && sim.allyAlive + sim.enemyAlive < 2000, `Expected real kills during 1000v1000 combat smoke check (got kills=${sim.kills})`);
const hud1k = sim.getHUD();
assert.ok(hud1k.squad.length <= 6, `getHUD().squad must be capped at 6 (got ${hud1k.squad.length})`);
const mm1k = sim.getMinimapData();
assert.ok(mm1k.dotCount > 0 && mm1k.dotX && mm1k.dotY && mm1k.dotTeam, 'getMinimapData() must return populated dot arrays');

// ============================================================================
// 7. SystemEngine integration: ambush + 1000v1000 sandbox suppression + camera
// ============================================================================
for (const sysId of ['arcturus', 'cygnus']) {
  const se = new SystemEngine(mockRenderer, mockAudio, mockInput);
  let encountered = null;
  se.enter(sysId, noop, (ambushSys) => { encountered = ambushSys; });
  se.update(0.016, freshState);
  assert.equal(encountered?.id, sysId, `Expected garrison ambush callback when entering ${sysId}`);
  const leadClass = encountered.garrison[0];
  const f = FACTIONS[SHIP_CLASSES[leadClass]?.faction] || FACTIONS[encountered.faction] || FACTIONS.neutral;
  assert.ok(f.shortName, `Resolved encounter faction missing shortName for ${sysId}`);
}

const seBattle = new SystemEngine(mockRenderer, mockAudio, mockInput);
let ambushFired = false;
seBattle.enter('arcturus', noop, () => { ambushFired = true; }, noop, { suppressAmbush: true });
seBattle.startInSystemBattle({
  allyCounts: { flagship: 1, earthling: 19 },
  enemyCounts: { kohrah: 10, urquan: 10 },
  isSkirmish: true,
});
assert.equal(seBattle.hasActiveBattle(), true);
seBattle.handleWheel(-120, 640, 360);
seBattle.handlePointerDown({ button: 2, clientX: 640, clientY: 360 });
seBattle.handlePointerMove({ clientX: 580, clientY: 340 });
seBattle.handlePointerUp({ button: 2, clientX: 580, clientY: 340 });
assert.equal(seBattle.freeCam, true, 'Right-drag should engage freeCam');
seBattle.recenterCamera();
assert.equal(seBattle.freeCam, false, 'recenterCamera should reset freeCam');
seBattle.update(0.033, freshState);
assert.equal(ambushFired, false, 'Sandbox skirmish must suppress garrison ambush');
seBattle.endInSystemBattle();
assert.equal(seBattle.hasActiveBattle(), false);
seBattle.update(0.033, freshState);
assert.equal(ambushFired, false, 'Post-skirmish must continue suppressing garrison ambush');

console.log(`ALL TESTS PASSED! (36 systems, 13 chars, 10 relics, Mk I-VI, 4 viewports x 2 dims, CombatEngine, SystemEngine, ArmadaSim 1v1/50v50/bosses/1000v1000 kills=${sim.kills})`);
