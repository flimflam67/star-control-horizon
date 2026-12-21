import assert from 'node:assert/strict';
import { SHIP_CLASSES, SHIP_ORDER, ESCORT_MODS, FACTIONS, getShipRank } from '../src/data/ships.js';
import { STAR_SYSTEMS, RELICS, PLANET_ARCHETYPES, QUASISPACE_LINKS } from '../src/data/galaxy.js';
import { CHARACTERS, getDialogueTree } from '../src/data/story.js';
import { createInitialGameState, createFleetShip, computeFlagshipStats, calcJumpCost, evaluateMissions } from '../src/game/GameState.js';
import { CombatEngine } from '../src/game/CombatEngine.js';
import { StarmapEngine } from '../src/game/StarmapRenderer.js';
import { SystemEngine } from '../src/game/SystemEngine.js';

// 1. Validate data integrity across 13 ships, 18 systems, 5 relics, 8 characters
assert.equal(SHIP_ORDER.length, 13, 'Should have 13 playable ship classes');
assert.equal(STAR_SYSTEMS.length, 18, 'Should have 18 star systems');
assert.equal(Object.keys(CHARACTERS).length, 8, 'Should have 8 characters');
assert.ok(QUASISPACE_LINKS.length >= 2, 'Should have QuasiSpace/trade lane shortcuts');

for (const id of SHIP_ORDER) {
  const s = SHIP_CLASSES[id];
  assert.ok(s && s.engineOffsets.length > 0 && s.muzzleOffsets.length > 0, `Invalid ship spec: ${id}`);
}
for (const [rid, rel] of Object.entries(RELICS)) {
  const sys = STAR_SYSTEMS.find((x) => x.id === rel.systemId);
  assert.ok(sys && sys.planets.some((p) => p.relicId === rid), `Unplaced relic: ${rid}`);
}
for (const sys of STAR_SYSTEMS) {
  const sysFaction = FACTIONS[sys.faction];
  assert.ok(sysFaction && sysFaction.shortName && sysFaction.name, `Missing FACTIONS entry for system ${sys.id} (${sys.faction})`);
  if (sys.garrison) {
    assert.ok(sys.garrison.length > 0, `Empty garrison on ${sys.id}`);
    for (const gid of sys.garrison) {
      const ship = SHIP_CLASSES[gid];
      assert.ok(ship, `Unknown garrison ship class ${gid} on ${sys.id}`);
      assert.ok(FACTIONS[ship.faction]?.shortName, `Missing FACTIONS entry for garrison ship ${gid} (${ship.faction}) on ${sys.id}`);
    }
  }
  for (const p of sys.planets) {
    assert.ok(PLANET_ARCHETYPES[p.type], `Bad planet archetype on ${p.id}`);
    if (p.contactId) assert.ok(CHARACTERS[p.contactId], `Bad contactId on ${p.id}`);
  }
}

// 2. Dialogue integrity across fresh & endgame states
const state = createInitialGameState();
const endState = {
  ...state,
  relics: Object.keys(RELICS),
  allies: ['spathi', 'chenjesu', 'chmmr', 'yehat', 'melnorme', 'orz'],
  flags: { hayes_briefed: true, spathi_allied: true, chenjesu_allied: true, yehat_allied: true, melnorme_allied: true, orz_allied: true },
  bioData: 4,
  battlesWon: 3,
  ru: 5000,
};
for (const cid of Object.keys(CHARACTERS)) {
  for (const st of [state, endState]) {
    const t = getDialogueTree(cid, st);
    assert.ok(t.nodes[t.start], `Missing start node for ${cid}`);
    for (const [nid, n] of Object.entries(t.nodes)) {
      for (const ch of n.choices || []) {
        if (ch.next) assert.ok(t.nodes[ch.next], `Broken dialogue link ${cid}:${nid} -> ${ch.next}`);
      }
    }
  }
}

// 3. Veterancy ranks & QuasiSpace shortcut & Chmmr unlock
assert.equal(getShipRank(0).code, 'ENS');
assert.equal(getShipRank(160).code, 'LT');
assert.equal(getShipRank(420).code, 'CDR');
assert.equal(getShipRank(820).code, 'ACE');
assert.ok(getShipRank(820).dmgMult > 1.2);
const sol = STAR_SYSTEMS.find((x) => x.id === 'sol');
const deneb = STAR_SYSTEMS.find((x) => x.id === 'deneb');
assert.equal(calcJumpCost(sol, deneb, state).isQuasiSpace, true);
const vega = STAR_SYSTEMS.find((x) => x.id === 'vega');
const orion = STAR_SYSTEMS.find((x) => x.id === 'orion_spur');
assert.equal(calcJumpCost(vega, orion, endState).isQuasiSpace, true);
evaluateMissions(endState);
assert.ok(endState.allies.includes('chmmr'), 'Chmmr should unlock when Chenjesu allied');
const fsMax = computeFlagshipStats({ primary: 'hellbore', secondary: 'nova_pulse', hull: 'hull_mk4', drive: 'drive_mk4', reactor: 'reactor_mk4', fuel: 'fuel_mk4' });
assert.equal(fsMax.maxHull, 600);
assert.equal(fsMax.maxFuel, 480);

// 4. Headless CombatEngine physics & mechanics tests
const noop = () => {};
const mockRenderer = { width: 1280, height: 720, shipImages: {}, useGL: false, drawBackground: noop, clearFX: noop, drawCelestial: noop, drawShip: noop, drawPlume: noop };
const mockAudio = { setMood: noop, playUI: noop, playWeapon: noop, playHit: noop, playExplosion: noop, playWarp: noop };
const mockInput = { isDown: () => false, consume: () => false, mouseDownLeft: false, mouseDownRight: false, mouseX: 0, mouseY: 0 };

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

// Verify veterancy + escort mod applied
const a1 = combat.ships.find((s) => s.uid === 'a1');
const a2 = combat.ships.find((s) => s.uid === 'a2');
assert.equal(a1.rankCode, 'ACE');
assert.equal(a2.maxHull, Math.round(SHIP_CLASSES.chmmr.maxHull * ESCORT_MODS.armor.hullMult));

// Tactical pause freezes time
const t0 = combat.time;
combat.togglePause();
combat.update(0.05);
assert.equal(combat.time, t0, 'Paused simulation must not advance time');
combat.togglePause();

// Ship-to-ship impulse collision transfers momentum & separates overlap
const e0 = combat.ships.find((s) => s.team === 'enemy');
a1.x = 0; a1.y = 200; a1.vx = 180; a1.vy = 0;
e0.x = 40; e0.y = 200; e0.vx = -180; e0.vy = 0;
const preHull = e0.hull;
combat._resolveShipAndAsteroidCollisions();
assert.ok(e0.x - a1.x >= a1.spec.radius + e0.spec.radius - 0.1, 'Overlapping ships must separate');
assert.ok(e0.hull < preHull, 'High-speed opposing ramming must damage ship');

// Sa-Matra boss shield pylons mitigate damage until destroyed
const h0 = combat.boss.hull;
combat._damageBoss(40, 0, 0);
assert.equal(h0 - combat.boss.hull, 20, 'Active shield pylons should halve core damage');
combat.boss.pylons.forEach((p) => { p.hp = 0; });
const h1 = combat.boss.hull;
combat._damageBoss(40, 0, 0);
assert.equal(h1 - combat.boss.hull, 40, 'Dropping all pylons should allow full core damage');

// Carrier fighter docking test
combat.fighters.push({ x: a1.x, y: a1.y, vx: 0, vy: 0, heading: 0, team: 'ally', ownerId: a1.uid, hp: 16, ammo: 0, returning: true, fireCd: 0.4, color: '#fff' });
combat._updateFighters(0.016);
assert.equal(combat.fighters.length, 0, 'Empty fighter should dock into carrier');

// Retreat hyperdrive spool completes after 2.8s
let resultObj = null;
combat.onComplete = (r) => { resultObj = r; };
combat.requestRetreat();
assert.ok(combat.retreatSpool > 0 && !combat.finished, 'Retreat should spool rather than end instantaneously');
for (let i = 0; i < 90; i++) combat.update(0.05);
assert.equal(resultObj?.outcome, 'retreat', 'Retreat should complete after spool timer finishes');

// 5. Starmap viewport bounds & Arcturus/Cygnus neutral-system encounter safety
for (const [vw, vh] of [[1280, 720], [1024, 640], [900, 640], [800, 600]]) {
  const sm = new StarmapEngine({ width: vw, height: vh }, mockAudio);
  for (const sys of STAR_SYSTEMS) {
    const pt = sm.toScreen(sys.x, sys.y);
    assert.ok(pt.x >= 20 && pt.x <= vw - 294, `System ${sys.id} clipped horizontally at ${vw}x${vh} (x=${pt.x})`);
    assert.ok(pt.y >= 64 && pt.y <= vh - 20, `System ${sys.id} clipped vertically at ${vw}x${vh} (y=${pt.y})`);
    const picked = sm.pickSystem(pt.x, pt.y);
    assert.equal(picked?.id, sys.id, `System ${sys.id} should be clickable at its projected screen position (${vw}x${vh})`);
  }
}

for (const sysId of ['arcturus', 'cygnus']) {
  const se = new SystemEngine(mockRenderer, mockAudio, mockInput);
  let encountered = null;
  se.enter(sysId, noop, (ambushSys) => { encountered = ambushSys; });
  se.update(0.016, state);
  assert.equal(encountered?.id, sysId, `Expected garrison ambush callback when entering ${sysId}`);
  const leadClass = encountered.garrison[0];
  const f = FACTIONS[SHIP_CLASSES[leadClass]?.faction] || FACTIONS[encountered.faction] || FACTIONS.neutral;
  assert.ok(f.shortName, `Resolved encounter faction missing shortName for ${sysId}`);
}

console.log('ALL HEADLESS DATA, PHYSICS, COLLISION, DOCKING, BOSS, STARMAP & RETREAT TESTS PASSED!');
