// Campaign persistent game state, fleet roster, flagship modules, missions, and patrol fleets.

import { SHIP_CLASSES, FLAGSHIP_MODULES, CALLSIGN_POOL } from '../data/ships.js';
import { STAR_SYSTEMS, RELICS } from '../data/galaxy.js';
import { INITIAL_MISSIONS } from '../data/story.js';

let _uid = 1;
export function nextShipUid() {
  return `ship_${Date.now().toString(36)}_${(_uid++).toString(36)}`;
}

export function createFleetShip(classId, options = {}) {
  const spec = SHIP_CLASSES[classId];
  const callsign = options.callsign || `${CALLSIGN_POOL[Math.floor(Math.random() * CALLSIGN_POOL.length)]}`;
  return {
    uid: options.uid || nextShipUid(),
    classId,
    name: options.name || (classId === 'flagship' ? 'INS Horizon' : `${callsign}`),
    hull: options.hull ?? spec.maxHull,
    maxHull: options.maxHull ?? spec.maxHull,
    crew: options.crew ?? spec.maxCrew,
    maxCrew: options.maxCrew ?? spec.maxCrew,
    xp: options.xp || 0,
    kills: options.kills || 0,
    mod: options.mod || 'none',
    active: options.active ?? true,
    isFlagship: classId === 'flagship',
  };
}

export function computeFlagshipStats(modules) {
  const base = SHIP_CLASSES.flagship;
  const p = FLAGSHIP_MODULES.primary.find((m) => m.id === modules.primary) || FLAGSHIP_MODULES.primary[0];
  const s = FLAGSHIP_MODULES.secondary.find((m) => m.id === modules.secondary) || FLAGSHIP_MODULES.secondary[0];
  const h = FLAGSHIP_MODULES.hull.find((m) => m.id === modules.hull) || FLAGSHIP_MODULES.hull[0];
  const d = FLAGSHIP_MODULES.drive.find((m) => m.id === modules.drive) || FLAGSHIP_MODULES.drive[0];
  const r = FLAGSHIP_MODULES.reactor.find((m) => m.id === modules.reactor) || FLAGSHIP_MODULES.reactor[0];
  const f = FLAGSHIP_MODULES.fuel.find((m) => m.id === modules.fuel) || FLAGSHIP_MODULES.fuel[0];

  return {
    ...base,
    maxHull: h.maxHull,
    maxCrew: h.maxCrew,
    maxEnergy: r.maxEnergy,
    energyRegen: r.energyRegen,
    thrust: d.thrust,
    maxSpeed: d.maxSpeed,
    turnRate: d.turnRate,
    fuelEfficiency: d.fuelEfficiency,
    maxFuel: f.maxFuel,
    primaryName: p.name,
    primaryCost: p.energyCost,
    primaryCooldown: p.cooldown,
    primaryDamage: p.damage,
    primarySpeed: p.speed,
    primaryKind: p.kind,
    specialName: s.name,
    specialCost: s.energyCost,
    specialCooldown: s.cooldown,
    specialKind: s.kind,
  };
}

export function createInitialGameState() {
  const modules = {
    primary: 'railgun_mk1',
    secondary: 'pd_array',
    hull: 'hull_mk1',
    drive: 'drive_mk1',
    reactor: 'reactor_mk1',
    fuel: 'fuel_mk1',
  };

  const fsStats = computeFlagshipStats(modules);

  return {
    dayCount: 1,
    dateString: '2155.02.14',
    ru: 650,
    bioData: 0,
    fuel: 105,
    maxFuel: fsStats.maxFuel,
    currentSystemId: 'sol',
    currentSystemName: 'Sol',
    flagshipModules: modules,
    unlockedShipClasses: ['earthling'],
    fleet: [
      createFleetShip('flagship', { uid: 'flagship', name: 'INS Horizon', maxHull: fsStats.maxHull, hull: fsStats.maxHull, maxCrew: fsStats.maxCrew, crew: fsStats.maxCrew, active: true }),
      createFleetShip('earthling', { name: 'UNS Vindicator', active: true }),
      createFleetShip('earthling', { name: 'UNS Aegis', active: true }),
    ],
    relics: [],
    allies: [],
    flags: {},
    attitudes: {
      human: 100, spathi: 0, chenjesu: 10, yehat: -10,
      urquan: -60, kohrah: -100, melnorme: 25, orz: 10,
      pkunk: 20, chmmr: 60, mycon: -50, ilwrath: -85,
    },
    planetMined: {},
    planetBioCollected: {},
    salvagedWrecks: {},
    clearedGarrisons: {},
    completedMissions: {},
    missions: INITIAL_MISSIONS.map((m) => ({ ...m })),
    kohrahThreat: 8,
    battlesWon: 0,
    shipsDestroyed: 0,
    activeOrder: 'ENGAGE',
    patrols: [
      { id: 'patrol_1', faction: 'urquan', fleet: ['urquan'], x: 520, y: 315, homeX: 520, homeY: 315, angle: 0, radius: 70, speed: 0.22 },
      { id: 'patrol_2', faction: 'kohrah', fleet: ['kohrah'], x: 745, y: 235, homeX: 745, homeY: 235, angle: 1.5, radius: 85, speed: 0.28 },
      { id: 'patrol_3', faction: 'yehat', fleet: ['yehat', 'yehat'], x: 600, y: 360, homeX: 600, homeY: 360, angle: 3.1, radius: 55, speed: 0.34 },
      { id: 'patrol_4', faction: 'spathi', fleet: ['spathi'], x: 350, y: 390, homeX: 350, homeY: 390, angle: 0.8, radius: 50, speed: 0.42 },
      { id: 'patrol_5', faction: 'ilwrath', fleet: ['ilwrath', 'ilwrath'], x: 690, y: 470, homeX: 690, homeY: 470, angle: 2.1, radius: 60, speed: 0.3 },
    ],
    log: [
      { date: '2155.02.14', text: 'INS Horizon arrived in Sol orbit. Report to Admiral Hayes at Earth Starbase.' },
    ],
  };
}

export function advanceCampaignDays(state, days) {
  state.dayCount += days;
  const base = new Date(Date.UTC(2155, 1, 14));
  base.setUTCDate(base.getUTCDate() + state.dayCount);
  const y = base.getUTCFullYear();
  const m = String(base.getUTCMonth() + 1).padStart(2, '0');
  const d = String(base.getUTCDate()).padStart(2, '0');
  state.dateString = `${y}.${m}.${d}`;
  state.kohrahThreat = Math.min(100, state.kohrahThreat + days * 0.14);
}

export function addLogEntry(state, text) {
  state.log.unshift({ date: state.dateString, text });
  if (state.log.length > 24) state.log.pop();
}

export function applyFlagshipModulesToShip(state) {
  const stats = computeFlagshipStats(state.flagshipModules);
  const fs = state.fleet.find((s) => s.isFlagship);
  if (fs) {
    const hullDelta = stats.maxHull - fs.maxHull;
    fs.maxHull = stats.maxHull;
    if (hullDelta > 0) fs.hull = Math.min(fs.maxHull, fs.hull + hullDelta);
    else fs.hull = Math.min(fs.hull, fs.maxHull);
    const crewDelta = stats.maxCrew - fs.maxCrew;
    fs.maxCrew = stats.maxCrew;
    if (crewDelta > 0) fs.crew = Math.min(fs.maxCrew, fs.crew + crewDelta);
    else fs.crew = Math.min(fs.crew, fs.maxCrew);
  }
  state.maxFuel = stats.maxFuel;
  state.fuel = Math.min(state.fuel, state.maxFuel);
}

export function evaluateMissions(state) {
  if (state.flagshipModules.primary !== 'railgun_mk1' || state.flagshipModules.fuel !== 'fuel_mk1' || state.flagshipModules.hull !== 'hull_mk1') {
    state.completedMissions.mine_and_refit = true;
  }
  if (state.flags.spathi_allied) state.completedMissions.spathi_contact = true;
  if (state.flags.chenjesu_allied) {
    state.completedMissions.chenjesu_resonator = true;
    // Freeing the Chenjesu automatically unlocks the Chmmr Avatar hybrid super-cruiser!
    if (!state.allies.includes('chmmr')) state.allies.push('chmmr');
  }
  if (state.flags.yehat_allied) state.completedMissions.yehat_rebellion = true;
  if (state.relics.includes('override_key')) state.completedMissions.override_key = true;
  if (state.flags.samatra_destroyed) state.completedMissions.assault_rigel = true;
}

export function getSystemById(id) {
  return STAR_SYSTEMS.find((s) => s.id === id) || STAR_SYSTEMS[0];
}

export function getRelicInfo(id) {
  return RELICS[id] || null;
}

export function calcJumpCost(fromSys, toSys, state) {
  const dist = Math.hypot(toSys.x - fromSys.x, toSys.y - fromSys.y);
  const stats = computeFlagshipStats(state.flagshipModules);
  // Check QuasiSpace / Trade Lane shortcuts!
  const pair = (a, b) => (fromSys.id === a && toSys.id === b) || (fromSys.id === b && toSys.id === a);
  if (pair('vega', 'orion_spur') && state.relics?.includes('cipher')) {
    return { dist, fuel: 8, days: 2, isQuasiSpace: true };
  }
  if (pair('sol', 'deneb')) {
    return { dist, fuel: 6, days: 2, isQuasiSpace: true };
  }
  const fuel = Math.max(4, Math.round(dist * 0.095 * stats.fuelEfficiency));
  const days = Math.max(2, Math.round(dist * 0.045));
  return { dist, fuel, days, isQuasiSpace: false };
}

export function getFleetPower(state) {
  let pts = 0;
  for (const s of state.fleet) {
    if (!s.active) continue;
    const spec = SHIP_CLASSES[s.classId];
    pts += Math.round((spec.pointValue * (0.4 + 0.6 * (s.hull / s.maxHull))));
  }
  return pts;
}
