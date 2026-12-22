// Campaign persistent game state, save migration, fleet roster, flagship modules,
// dual-dimension portals/jumps, warfront simulation, missions, and patrol fleets.

import { SHIP_CLASSES, FLAGSHIP_MODULES, CALLSIGN_POOL } from '../data/ships.js';
import { STAR_SYSTEMS, RELICS, PORTAL_LINKS, QUASISPACE_LINKS } from '../data/galaxy.js';
import { INITIAL_MISSIONS } from '../data/story.js';

let _uid = 1;
export function nextShipUid() {
  return `ship_${Date.now().toString(36)}_${(_uid++).toString(36)}`;
}

export function createFleetShip(classId, options = {}) {
  const spec = SHIP_CLASSES[classId] || SHIP_CLASSES.earthling;
  const resolvedClass = SHIP_CLASSES[classId] ? classId : 'earthling';
  const callsign = options.callsign || `${CALLSIGN_POOL[Math.floor(Math.random() * CALLSIGN_POOL.length)]}`;
  return {
    uid: options.uid || nextShipUid(),
    classId: resolvedClass,
    name: options.name || (resolvedClass === 'flagship' ? 'INS Horizon' : `${callsign}`),
    hull: options.hull ?? spec.maxHull,
    maxHull: options.maxHull ?? spec.maxHull,
    crew: options.crew ?? spec.maxCrew,
    maxCrew: options.maxCrew ?? spec.maxCrew,
    xp: options.xp || 0,
    kills: options.kills || 0,
    mod: options.mod || 'none',
    active: options.active ?? true,
    isFlagship: resolvedClass === 'flagship',
  };
}

export function computeFlagshipStats(modules = {}) {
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

function _buildDefaultPatrols() {
  return [
    // HyperSpace wandering patrols
    { id: 'patrol_1', dimension: 'hyperspace', faction: 'urquan', fleet: ['urquan'], x: 520, y: 315, homeX: 520, homeY: 315, angle: 0, radius: 70, speed: 0.22 },
    { id: 'patrol_2', dimension: 'hyperspace', faction: 'kohrah', fleet: ['kohrah'], x: 745, y: 235, homeX: 745, homeY: 235, angle: 1.5, radius: 85, speed: 0.28 },
    { id: 'patrol_3', dimension: 'hyperspace', faction: 'yehat', fleet: ['yehat', 'yehat'], x: 600, y: 360, homeX: 600, homeY: 360, angle: 3.1, radius: 55, speed: 0.34 },
    { id: 'patrol_4', dimension: 'hyperspace', faction: 'spathi', fleet: ['spathi'], x: 350, y: 390, homeX: 350, homeY: 390, angle: 0.8, radius: 50, speed: 0.42 },
    { id: 'patrol_5', dimension: 'hyperspace', faction: 'ilwrath', fleet: ['ilwrath', 'ilwrath'], x: 690, y: 470, homeX: 690, homeY: 470, angle: 2.1, radius: 60, speed: 0.3 },
    { id: 'patrol_6', dimension: 'hyperspace', faction: 'mycon', fleet: ['mycon', 'mycon'], x: 645, y: 130, homeX: 645, homeY: 130, angle: 0.4, radius: 55, speed: 0.26 },
    // QuasiSpace wandering patrols
    { id: 'qs_patrol_1', dimension: 'quasispace', faction: 'kohrah', fleet: ['kohrah', 'kohrah'], x: 705, y: 365, homeX: 705, homeY: 365, angle: 0.5, radius: 65, speed: 0.32 },
    { id: 'qs_patrol_2', dimension: 'quasispace', faction: 'urquan', fleet: ['urquan', 'kohrah'], x: 630, y: 215, homeX: 630, homeY: 215, angle: 2.0, radius: 60, speed: 0.25 },
    { id: 'qs_patrol_3', dimension: 'quasispace', faction: 'mycon', fleet: ['mycon', 'mycon'], x: 495, y: 515, homeX: 495, homeY: 515, angle: 3.7, radius: 55, speed: 0.24 },
    { id: 'qs_patrol_4', dimension: 'quasispace', faction: 'ilwrath', fleet: ['ilwrath', 'ilwrath'], x: 640, y: 500, homeX: 640, homeY: 500, angle: 1.1, radius: 60, speed: 0.35 },
    { id: 'qs_patrol_5', dimension: 'quasispace', faction: 'orz', fleet: ['orz'], x: 245, y: 420, homeX: 245, homeY: 420, angle: 4.4, radius: 50, speed: 0.36 },
    { id: 'qs_patrol_6', dimension: 'quasispace', faction: 'precursor', fleet: ['kohrah', 'urquan', 'mycon'], x: 825, y: 260, homeX: 825, homeY: 260, angle: 2.7, radius: 58, speed: 0.29 },
  ];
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
    warfrontDay: 1,
    dateString: '2155.02.14',
    ru: 650,
    bioData: 0,
    fuel: 105,
    maxFuel: fsStats.maxFuel,
    currentSystemId: 'sol',
    currentSystemName: 'Sol',
    dimension: 'hyperspace',
    act: 1,
    quasiUnlocked: false,
    conquestMode: false,
    capturedSystems: {
      sol: 'human',
      alpha_centauri: 'human',
      epsilon_eridani: 'human',
    },
    defeatedBosses: {},
    bounties: [],
    skirmishWins: 0,
    conquestWavesCleared: 0,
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
      precursor: -100,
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
    patrols: _buildDefaultPatrols(),
    log: [
      { date: '2155.02.14', text: 'INS Horizon arrived in Sol orbit. Report to Admiral Hayes at Earth Starbase.' },
    ],
  };
}

// Upgrade older campaign saves (e.g. from commit efb78bb) to full Act I / Act II / Conquest schema.
export function migrateGameState(saved) {
  if (!saved || typeof saved !== 'object') {
    return createInitialGameState();
  }
  const base = createInitialGameState();
  const flags = { ...(saved.flags || {}) };
  const relics = Array.isArray(saved.relics) ? [...saved.relics] : [];
  const allies = Array.isArray(saved.allies) ? [...saved.allies] : [];
  const defeatedBosses = { ...(saved.defeatedBosses || {}) };
  if (flags.samatra_destroyed) defeatedBosses.samatra = true;
  if (flags.architect_defeated) defeatedBosses.architect = true;

  const curSys = getSystemById(saved.currentSystemId || 'sol');
  const dimension = saved.dimension || curSys?.dimension || 'hyperspace';
  const quasiUnlocked = Boolean(
    saved.quasiUnlocked
    || flags.quasi_unlocked
    || flags.samatra_destroyed
    || defeatedBosses.samatra
  );
  const conquestMode = Boolean(
    saved.conquestMode
    || flags.conquest_mode
    || flags.architect_defeated
    || defeatedBosses.architect
  );
  const act = saved.act ?? (conquestMode ? 3 : quasiUnlocked ? 2 : 1);

  const capturedSystems = {
    ...base.capturedSystems,
    ...(saved.capturedSystems || {}),
  };
  if (defeatedBosses.samatra && !capturedSystems.rigel) capturedSystems.rigel = 'human';
  if (defeatedBosses.architect && !capturedSystems.architect_core) capturedSystems.architect_core = 'human';

  // Ensure every existing patrol has dimension, and append missing QuasiSpace/Mycon patrols
  const existingPatrols = Array.isArray(saved.patrols)
    ? saved.patrols.map((p) => ({
      ...p,
      dimension: p.dimension || 'hyperspace',
      homeX: p.homeX ?? p.x ?? 500,
      homeY: p.homeY ?? p.y ?? 320,
      angle: p.angle ?? 0,
      radius: p.radius ?? 60,
      speed: p.speed ?? 0.28,
    }))
    : [];
  const seenIds = new Set(existingPatrols.map((p) => p.id));
  for (const dp of _buildDefaultPatrols()) {
    if (!seenIds.has(dp.id) && (dp.dimension === 'quasispace' || dp.id === 'patrol_6')) {
      existingPatrols.push({ ...dp });
    }
  }

  const flagshipModules = {
    ...base.flagshipModules,
    ...(saved.flagshipModules || {}),
  };
  const fsStats = computeFlagshipStats(flagshipModules);

  const migrated = {
    ...base,
    ...saved,
    dimension,
    act,
    quasiUnlocked,
    conquestMode,
    capturedSystems,
    defeatedBosses,
    salvagedWrecks: { ...(saved.salvagedWrecks || {}) },
    planetBioCollected: { ...(saved.planetBioCollected || {}) },
    planetMined: { ...(saved.planetMined || {}) },
    clearedGarrisons: { ...(saved.clearedGarrisons || {}) },
    completedMissions: { ...(saved.completedMissions || {}) },
    bounties: Array.isArray(saved.bounties) ? saved.bounties : [],
    skirmishWins: saved.skirmishWins ?? 0,
    conquestWavesCleared: saved.conquestWavesCleared ?? 0,
    warfrontDay: saved.warfrontDay ?? saved.dayCount ?? 1,
    flagshipModules,
    maxFuel: saved.maxFuel ?? fsStats.maxFuel,
    relics,
    allies,
    flags,
    attitudes: { ...base.attitudes, ...(saved.attitudes || {}) },
    missions: INITIAL_MISSIONS.map((m) => ({ ...m })),
    patrols: existingPatrols,
    fleet: Array.isArray(saved.fleet) && saved.fleet.length > 0
      ? saved.fleet.map((sh) => ({ ...sh }))
      : base.fleet,
    log: Array.isArray(saved.log) ? [...saved.log] : base.log,
  };

  evaluateMissions(migrated);
  return migrated;
}

export function captureSystem(state, systemId, owner = 'human') {
  if (!state) return null;
  state.capturedSystems = state.capturedSystems || {};
  const sys = STAR_SYSTEMS.find((s) => s.id === systemId);
  if (!sys) return null;

  state.capturedSystems[systemId] = owner;
  if (owner === 'human') {
    state.clearedGarrisons = state.clearedGarrisons || {};
    state.clearedGarrisons[systemId] = true;
    if (Array.isArray(state.bounties)) {
      const idx = state.bounties.findIndex((b) => b.systemId === systemId);
      if (idx !== -1) {
        state.bounties.splice(idx, 1);
        state.conquestWavesCleared = (state.conquestWavesCleared || 0) + 1;
      }
    }
    addLogEntry(state, `Sector liberated: ${sys.name} now flies the Earth Alliance pennant.`);
  } else {
    addLogEntry(state, `Sector lost: ${sys.name} fell to ${owner.toUpperCase()} raiders.`);
  }
  evaluateMissions(state);
  const totalCaptured = Object.values(state.capturedSystems).filter((o) => o === 'human').length;
  return { systemId, owner, totalCaptured };
}

function _isPortalUnlocked(link, state) {
  if (!link) return false;
  if (!link.requiresFlag && !link.requiresRelic) return true;
  if (link.requiresFlag && state?.flags?.[link.requiresFlag]) return true;
  if (link.requiresFlag === 'quasi_unlocked' && state?.quasiUnlocked) return true;
  if (link.requiresFlag === 'samatra_destroyed' && (state?.defeatedBosses?.samatra || state?.flags?.samatra_destroyed)) return true;
  if (link.requiresRelic && state?.relics?.includes(link.requiresRelic)) return true;
  return false;
}

export function getAvailablePortals(systemId, state = {}) {
  const portals = [];
  for (const link of PORTAL_LINKS) {
    if (link.from === systemId || link.to === systemId) {
      const isFrom = link.from === systemId;
      const targetId = isFrom ? link.to : link.from;
      const targetSystem = STAR_SYSTEMS.find((s) => s.id === targetId) || null;
      portals.push({
        id: link.id,
        from: systemId,
        to: targetId,
        targetSystemId: targetId,
        targetDimension: isFrom ? link.toDim : link.fromDim,
        targetSystem,
        label: link.label,
        fuelCost: link.fuelCost,
        unlocked: _isPortalUnlocked(link, state),
        requiresRelic: link.requiresRelic,
        requiresFlag: link.requiresFlag,
      });
    }
  }
  return portals;
}

const _RESPAWN_TEMPLATES = {
  hyperspace: [
    { faction: 'kohrah', fleet: ['kohrah', 'kohrah'], x: 775, y: 295 },
    { faction: 'urquan', fleet: ['urquan'], x: 560, y: 310 },
    { faction: 'ilwrath', fleet: ['ilwrath', 'ilwrath'], x: 315, y: 525 },
    { faction: 'mycon', fleet: ['mycon', 'mycon'], x: 645, y: 155 },
  ],
  quasispace: [
    { faction: 'kohrah', fleet: ['kohrah', 'kohrah'], x: 715, y: 400 },
    { faction: 'urquan', fleet: ['urquan', 'kohrah'], x: 660, y: 235 },
    { faction: 'mycon', fleet: ['mycon', 'mycon'], x: 485, y: 520 },
    { faction: 'ilwrath', fleet: ['ilwrath', 'ilwrath'], x: 665, y: 520 },
  ],
};

let _patrolSeq = 100;
let _bountySeq = 1;

export function advanceWarfront(state, days = 0) {
  if (!state || days <= 0) return;
  state.warfrontDay = (state.warfrontDay ?? state.dayCount ?? 0) + days;
  state.patrols = Array.isArray(state.patrols) ? state.patrols : [];
  state.bounties = Array.isArray(state.bounties) ? state.bounties : [];
  state.capturedSystems = state.capturedSystems || {};

  // Drift wandering patrols gently inside their dimension bounds
  for (const p of state.patrols) {
    p.dimension = p.dimension || 'hyperspace';
    p.angle = (p.angle || 0) + (p.speed || 0.28) * days * 0.45;
    const drift = Math.sin(state.warfrontDay * 0.08 + p.angle) * 6;
    p.homeX = Math.max(130, Math.min(895, (p.homeX ?? p.x ?? 500) + drift * 0.15));
    p.homeY = Math.max(85, Math.min(565, (p.homeY ?? p.y ?? 320) + Math.cos(p.angle) * 1.4));
    p.x = Math.max(115, Math.min(915, p.homeX + Math.cos(p.angle) * (p.radius || 55)));
    p.y = Math.max(70, Math.min(580, p.homeY + Math.sin(p.angle) * (p.radius || 55) * 0.72));
  }

  // Periodically respawn depleted hostile patrols in both dimensions (prefer non-allied factions)
  const allies = state.allies || [];
  for (const dim of ['hyperspace', 'quasispace']) {
    const minActive = dim === 'hyperspace' ? 4 : 3;
    const dimPatrols = state.patrols.filter((p) => (p.dimension || 'hyperspace') === dim);
    const activeHostile = dimPatrols.filter((p) => !allies.includes(p.faction));
    if (activeHostile.length < minActive && dimPatrols.length < 9) {
      const fullPool = _RESPAWN_TEMPLATES[dim];
      const hostilePool = fullPool.filter((t) => !allies.includes(t.faction));
      const pool = hostilePool.length > 0 ? hostilePool : fullPool;
      const toSpawn = Math.min(
        minActive - activeHostile.length,
        9 - dimPatrols.length,
        Math.max(1, Math.floor(days / 3))
      );
      for (let i = 0; i < toSpawn; i++) {
        const tpl = pool[Math.floor((state.warfrontDay + activeHostile.length + i) % pool.length)];
        const escal = state.conquestMode ? 1 : 0;
        const fleet = escal && tpl.fleet.length < 3
          ? [...tpl.fleet, tpl.faction === 'precursor' ? 'kohrah' : tpl.faction]
          : [...tpl.fleet];
        state.patrols.push({
          id: `wf_${dim}_${_patrolSeq++}`,
          dimension: dim,
          faction: tpl.faction,
          fleet,
          x: tpl.x,
          y: tpl.y,
          homeX: tpl.x,
          homeY: tpl.y,
          angle: Math.random() * Math.PI * 2,
          radius: 58,
          speed: 0.28 + Math.random() * 0.12,
        });
      }
    }
  }

  // In Conquest Mode, spawn escalating defense waves & frontier bounties
  if (state.conquestMode && state.bounties.length < 4 && state.warfrontDay >= 6) {
    const waveTier = 1 + Math.floor((state.conquestWavesCleared || 0) / 2);
    const shouldSpawn = state.bounties.length === 0 || (days >= 2 && (state.warfrontDay % 9) < days);
    if (shouldSpawn) {
      const candidates = STAR_SYSTEMS.filter((s) =>
        s.id !== 'sol'
        && s.id !== 'chmmr_forge'
        && !state.bounties.some((b) => b.systemId === s.id)
      );
      if (candidates.length > 0) {
        const target = candidates[Math.floor((state.warfrontDay * 7 + state.bounties.length) % candidates.length)];
        const poolClasses = ['kohrah', 'urquan', 'mycon', 'ilwrath'];
        const waveSize = Math.min(8, 2 + waveTier);
        const fleet = [];
        for (let i = 0; i < waveSize; i++) {
          fleet.push(poolClasses[(i + waveTier + target.strategicValue) % poolClasses.length]);
        }
        const rewardRU = 650 + waveTier * 320 + (target.strategicValue || 2) * 110;
        const leadFaction = fleet[0];
        state.bounties.push({
          id: `bounty_${_bountySeq++}`,
          systemId: target.id,
          systemName: target.name,
          dimension: target.dimension || 'hyperspace',
          faction: leadFaction,
          fleet,
          rewardRU,
          threat: Math.min(5, waveTier),
          label: `WAVE ${waveTier} · ${target.name.split('—')[0].trim().toUpperCase()}`,
        });
        addLogEntry(state, `Conquest Alert: Wave ${waveTier} raiders sighted near ${target.name} (+${rewardRU} RU bounty).`);
      }
    }
  }
}

export function advanceCampaignDays(state, days) {
  state.dayCount += days;
  const base = new Date(Date.UTC(2155, 1, 14));
  base.setUTCDate(base.getUTCDate() + state.dayCount);
  const y = base.getUTCFullYear();
  const m = String(base.getUTCMonth() + 1).padStart(2, '0');
  const d = String(base.getUTCDate()).padStart(2, '0');
  state.dateString = `${y}.${m}.${d}`;
  if (state.flags?.samatra_destroyed || state.defeatedBosses?.samatra || state.conquestMode) {
    state.kohrahThreat = Math.min(85, Math.max(0, state.kohrahThreat + days * 0.05));
  } else {
    state.kohrahThreat = Math.min(100, state.kohrahThreat + days * 0.14);
  }
  advanceWarfront(state, days);
}

export function addLogEntry(state, text) {
  state.log = Array.isArray(state.log) ? state.log : [];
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
  if (!state) return;
  state.flags = state.flags || {};
  state.relics = Array.isArray(state.relics) ? state.relics : [];
  state.allies = Array.isArray(state.allies) ? state.allies : [];
  state.completedMissions = state.completedMissions || {};
  state.defeatedBosses = state.defeatedBosses || {};
  state.capturedSystems = state.capturedSystems || {};
  const fm = state.flagshipModules || {};

  // Act I — Main & Alliance
  if (fm.primary !== 'railgun_mk1' || fm.fuel !== 'fuel_mk1' || fm.hull !== 'hull_mk1') {
    state.completedMissions.mine_and_refit = true;
  }
  if (state.flags.spathi_allied) state.completedMissions.spathi_contact = true;
  if (state.flags.chenjesu_allied) {
    state.completedMissions.chenjesu_resonator = true;
    // Freeing the Chenjesu automatically unlocks the Chmmr Avatar hybrid super-cruiser!
    if (!state.allies.includes('chmmr')) state.allies.push('chmmr');
  }
  if (state.flags.yehat_allied) state.completedMissions.yehat_rebellion = true;
  if (state.flags.mycon_allied) state.completedMissions.mycon_arc = true;
  if (state.flags.ilwrath_allied) state.completedMissions.ilwrath_deception = true;
  if (state.relics.includes('override_key')) state.completedMissions.override_key = true;
  if (state.flags.samatra_destroyed || state.defeatedBosses.samatra) {
    state.defeatedBosses.samatra = true;
    state.flags.samatra_destroyed = true;
    state.completedMissions.assault_rigel = true;
  }

  // Unlock QuasiSpace once Sa-Matra defeated OR key gate relics gathered OR explicitly opened
  const hasGateRelics = state.relics.includes('resonator')
    && (state.relics.includes('cipher') || state.relics.includes('override_key'));
  if (state.flags.samatra_destroyed || state.defeatedBosses.samatra || hasGateRelics || state.flags.quasi_unlocked) {
    state.quasiUnlocked = true;
    state.flags.quasi_unlocked = true;
    state.act = Math.max(state.act || 1, 2);
  }

  // Act II — QuasiSpace & Precursor Architect
  if (state.quasiUnlocked) state.completedMissions.unlock_quasispace = true;
  if (state.flags.chmmr_integrated) {
    state.completedMissions.chmmr_integration = true;
    if (!state.allies.includes('chmmr')) state.allies.push('chmmr');
  }
  if (state.flags.pkunk_allied) state.completedMissions.pkunk_alliance = true;
  if (state.relics.includes('eternal_seal')) state.completedMissions.eternal_seal_hunt = true;
  if (state.flags.architect_defeated || state.defeatedBosses.architect) {
    state.defeatedBosses.architect = true;
    state.flags.architect_defeated = true;
    state.completedMissions.defeat_architect = true;
    state.conquestMode = true;
    state.flags.conquest_mode = true;
    state.act = 3;
  }

  // Endless Conquest
  const capturedCount = Object.values(state.capturedSystems).filter((o) => o === 'human').length;
  if (capturedCount >= 12) state.completedMissions.conquest_liberate_sectors = true;
  if ((state.conquestWavesCleared || 0) >= 5 || (state.battlesWon || 0) >= 8) {
    state.completedMissions.conquest_warlord = true;
  }

  // Ensure mission list stays up to date across migrated saves
  if (!Array.isArray(state.missions) || state.missions.length < INITIAL_MISSIONS.length) {
    state.missions = INITIAL_MISSIONS.map((m) => ({ ...m }));
  }
}

export function getSystemById(id) {
  return STAR_SYSTEMS.find((s) => s.id === id) || STAR_SYSTEMS[0];
}

export function getRelicInfo(id) {
  return RELICS[id] || null;
}

export function calcJumpCost(fromSys, toSys, state = {}) {
  const fromDim = fromSys.dimension || 'hyperspace';
  const toDim = toSys.dimension || 'hyperspace';
  const dist = Math.hypot(toSys.x - fromSys.x, toSys.y - fromSys.y);
  const stats = computeFlagshipStats(state?.flagshipModules || {});
  const pair = (a, b) => (fromSys.id === a && toSys.id === b) || (fromSys.id === b && toSys.id === a);

  // Cross-dimension PORTAL_LINKS jumps
  const portal = PORTAL_LINKS.find((p) => pair(p.from, p.to));
  if (portal) {
    const unlocked = _isPortalUnlocked(portal, state);
    const fuel = unlocked
      ? Math.max(4, Math.round(portal.fuelCost * stats.fuelEfficiency))
      : Math.max(18, portal.fuelCost * 3);
    return {
      dist: 0,
      fuel,
      days: unlocked ? 1 : 4,
      isQuasiSpace: true,
      isPortal: true,
      portalId: portal.id,
      label: portal.label,
      locked: !unlocked,
      requiresRelic: portal.requiresRelic,
      requiresFlag: portal.requiresFlag,
    };
  }

  // Cross-dimension jump without a direct portal gateway (high rift-shear penalty & locked flag)
  if (fromDim !== toDim) {
    return {
      dist,
      fuel: Math.max(40, Math.round(dist * 0.25 * stats.fuelEfficiency) + 28),
      days: Math.max(6, Math.round(dist * 0.06) + 3),
      isQuasiSpace: true,
      isPortal: true,
      locked: true,
      label: 'NO DIRECT PORTAL',
    };
  }

  // Same-dimension QUASISPACE_LINKS / Trade Lane shortcuts
  const lane = QUASISPACE_LINKS.find(
    (q) => pair(q.from, q.to) && (!q.requiresRelic || state?.relics?.includes(q.requiresRelic))
  );
  if (lane) {
    return {
      dist,
      fuel: lane.fuelCost,
      days: 2,
      isQuasiSpace: true,
      isPortal: false,
      label: lane.label,
    };
  }

  const fuelMult = fromDim === 'quasispace' ? 0.082 : 0.095;
  const fuel = Math.max(4, Math.round(dist * fuelMult * stats.fuelEfficiency));
  const days = Math.max(2, Math.round(dist * (fromDim === 'quasispace' ? 0.038 : 0.045)));
  return { dist, fuel, days, isQuasiSpace: fromDim === 'quasispace', isPortal: false };
}

export function getFleetPower(state) {
  let pts = 0;
  for (const s of (state?.fleet || [])) {
    if (!s.active) continue;
    const spec = SHIP_CLASSES[s.classId] || SHIP_CLASSES.earthling;
    pts += Math.round((spec.pointValue * (0.4 + 0.6 * (s.hull / s.maxHull))));
  }
  return pts;
}
