import '@fontsource/rajdhani/latin-500.css';
import '@fontsource/rajdhani/latin-600.css';
import '@fontsource/rajdhani/latin-700.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import '@fontsource/ibm-plex-mono/latin-600.css';
import './styles/tokens.css';
import './styles/main.css';

import { AudioEngine } from './audio/AudioEngine.js';
import { InputManager } from './engine/InputManager.js';
import { WebGLRenderer } from './engine/WebGLRenderer.js';
import { SaveManager } from './engine/SaveManager.js';
import { SHIP_CLASSES, SHIP_ORDER, FACTIONS } from './data/ships.js';
import { STAR_SYSTEMS, PLANET_ARCHETYPES, RELICS, getSystemsByDimension } from './data/galaxy.js';
import { CODEX_LORE, CHARACTERS } from './data/story.js';
import {
  createInitialGameState,
  createFleetShip,
  migrateGameState,
  advanceCampaignDays,
  addLogEntry,
  evaluateMissions,
  getSystemById,
  calcJumpCost,
  captureSystem,
  getAvailablePortals,
} from './game/GameState.js';
import { StarmapEngine } from './game/StarmapRenderer.js';
import { SystemEngine } from './game/SystemEngine.js';
import { LanderEngine } from './game/LanderEngine.js';
import { OrbitPlanetPreview } from './ui/OrbitPlanetPreview.js';
import { DialogueUI } from './ui/DialogueUI.js';
import { FleetDockUI } from './ui/FleetDockUI.js';

const SETTINGS_KEY = 'schorizon_settings_v1';
const MAX_PER_SIDE = 1000;
const DOCTRINES = ['balanced', 'aggressive', 'flanking', 'defensive', 'artillery'];

const PRESET_COMPOSITIONS = {
  1: {
    ally: { flagship: 1 },
    enemy: { urquan: 1 },
  },
  6: {
    ally: { flagship: 1, earthling: 2, chenjesu: 1, chmmr: 1, yehat: 1 },
    enemy: { urquan: 2, kohrah: 2, mycon: 1, ilwrath: 1 },
  },
  50: {
    ally: { flagship: 1, earthling: 14, spathi: 9, yehat: 8, pkunk: 6, chenjesu: 5, chmmr: 3, orz: 2, melnorme: 2 },
    enemy: { urquan: 10, kohrah: 14, mycon: 10, ilwrath: 12, spathi: 4 },
  },
  200: {
    ally: { flagship: 1, earthling: 56, spathi: 34, yehat: 30, pkunk: 25, chenjesu: 22, chmmr: 12, orz: 12, melnorme: 8 },
    enemy: { urquan: 42, kohrah: 58, mycon: 42, ilwrath: 48, spathi: 10 },
  },
  500: {
    ally: { flagship: 1, earthling: 140, spathi: 85, yehat: 75, pkunk: 60, chenjesu: 55, chmmr: 30, orz: 34, melnorme: 20 },
    enemy: { urquan: 105, kohrah: 145, mycon: 105, ilwrath: 120, spathi: 25 },
  },
  1000: {
    ally: { flagship: 1, earthling: 280, spathi: 170, yehat: 150, pkunk: 120, chenjesu: 110, chmmr: 60, orz: 69, melnorme: 40 },
    enemy: { urquan: 210, kohrah: 290, mycon: 210, ilwrath: 240, spathi: 50 },
  },
};

function sumCounts(counts) {
  let total = 0;
  for (const id of SHIP_ORDER) total += Math.max(0, Math.floor(Number(counts[id]) || 0));
  return total;
}

function makeEmptyCounts() {
  const obj = {};
  for (const id of SHIP_ORDER) obj[id] = 0;
  return obj;
}

function makeCountsFromPreset(map) {
  const obj = makeEmptyCounts();
  for (const [k, v] of Object.entries(map || {})) {
    if (SHIP_CLASSES[k]) obj[k] = v;
  }
  return obj;
}

function randomizeCounts(targetTotal) {
  const n = Math.max(1, Math.min(MAX_PER_SIDE, Math.floor(targetTotal || 50)));
  const obj = makeEmptyCounts();
  let remaining = n;
  const pool = [...SHIP_ORDER];
  if (n >= 10 && Math.random() < 0.7) {
    obj.flagship = 1;
    remaining -= 1;
  }
  while (remaining > 0) {
    const cid = pool[Math.floor(Math.random() * pool.length)];
    const chunk = remaining > 20 ? Math.max(1, Math.floor(Math.random() * Math.min(remaining, Math.ceil(n * 0.22)))) : 1;
    obj[cid] = (obj[cid] || 0) + chunk;
    remaining -= chunk;
  }
  return obj;
}

class GameApp {
  constructor() {
    this.glCanvas = document.getElementById('gl-canvas');
    this.fxCanvas = document.getElementById('fx-canvas');
    this.audio = new AudioEngine();
    this.input = new InputManager();
    this.renderer = new WebGLRenderer(this.glCanvas, this.fxCanvas);

    this.settings = this._loadSettings();
    this.audio.setVolume(this.settings.master, this.settings.music, this.settings.sfx);

    this.starmap = new StarmapEngine(this.renderer, this.audio);
    this.system = new SystemEngine(this.renderer, this.audio, this.input);
    this.lander = new LanderEngine(this.renderer, this.audio, this.input);
    this.orbitPreview = new OrbitPlanetPreview(document.getElementById('orbit-planet-canvas'));

    this.state = null;
    this._previewState = {
      dimension: 'hyperspace',
      clearedGarrisons: {},
      relics: [],
      salvagedWrecks: {},
      capturedSystems: {},
      allies: [],
      bounties: [],
    };
    this.mode = 'title';
    this.prevMode = 'starmap';
    this.starmapViewDim = 'hyperspace';
    this.activePlanet = null;
    this.resultCallback = null;

    // Skirmish builder state (supports 1v1 up to 1000v1000 live inside real star systems!)
    this.skirmishReturnMode = 'title';
    this.skirmishSystemId = 'sol';
    this.skirmishPreset = 6;
    this.skirmishBossId = '';
    this.skirmishAllyDoctrine = 'balanced';
    this.skirmishEnemyDoctrine = 'balanced';
    this.skAllyCounts = makeCountsFromPreset(PRESET_COMPOSITIONS[6].ally);
    this.skEnemyCounts = makeCountsFromPreset(PRESET_COMPOSITIONS[6].enemy);

    this.dialogue = new DialogueUI(
      this.audio,
      (fx) => this._applyDialogueEffects(fx),
      (choice) => this._handleDialogueAction(choice)
    );
    this.dock = new FleetDockUI(this.renderer, this.audio, (closed) => {
      this._updateTopbar();
      if (closed) this._enterMode(this.prevMode === 'fleet' ? 'system' : this.prevMode);
    });

    this.system.onBattleHudUpdate = (hud) => this._renderCombatHUD(hud);
    this.lander.onHudUpdate = (hud) => this._renderLanderHUD(hud);

    const heroBg = document.getElementById('title-hero-bg');
    if (heroBg) heroBg.style.backgroundImage = "url('./assets/hero_title_bg.webp')";
    this._lastTime = performance.now();
    this._populateSkirmishSystemSelect();
    this._bindEvents();
    this._syncSettingsUI();
    this._checkContinueButton();
    this._loop(this._lastTime);

    this.renderer.loadShipAssets().then(() => {
      if (this.mode === 'skirmish') this._renderSkirmishBuilder();
    });
    ['hayes', 'urquan', 'kohrah', 'chenjesu', 'spathi', 'yehat'].forEach((id) => {
      const img = new Image();
      img.src = `./assets/portrait_${id}.webp`;
    });
  }

  _activeState() {
    return this.state || this._previewState;
  }

  _isAtStarbase(sysId = null) {
    const id = sysId || this.state?.currentSystemId || 'sol';
    if (['sol', 'deneb', 'chmmr_forge', 'astral_exchange'].includes(id)) return true;
    const sys = getSystemById(id);
    return !!sys?.hasStarbase || !!sys?.planets?.some((p) => p.hasStarbase);
  }

  _loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) {
        return {
          master: 0.65,
          music: 0.34,
          sfx: 0.72,
          difficulty: 'tactical',
          shake: true,
          mouseAim: true,
          dmgNumbers: true,
          ...JSON.parse(raw),
        };
      }
    } catch { /* ignore */ }
    return {
      master: 0.65,
      music: 0.34,
      sfx: 0.72,
      difficulty: 'tactical',
      shake: true,
      mouseAim: true,
      dmgNumbers: true,
    };
  }

  _saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings)); } catch { /* ignore */ }
    this.audio.setVolume(this.settings.master, this.settings.music, this.settings.sfx);
  }

  _syncSettingsUI() {
    document.getElementById('opt-master').value = this.settings.master;
    document.getElementById('opt-music').value = this.settings.music;
    document.getElementById('opt-sfx').value = this.settings.sfx;
    document.getElementById('opt-diff').value = this.settings.difficulty;
    document.getElementById('opt-shake').checked = this.settings.shake;
    document.getElementById('opt-mouse').checked = this.settings.mouseAim;
    document.getElementById('opt-dmg').checked = this.settings.dmgNumbers;
  }

  _populateSkirmishSystemSelect() {
    const sel = document.getElementById('sk-system-select');
    if (!sel) return;
    sel.innerHTML = '';
    for (const [dim, label] of [['hyperspace', 'HYPERSPACE'], ['quasispace', 'QUASISPACE']]) {
      const grp = document.createElement('optgroup');
      grp.label = label;
      const list = typeof getSystemsByDimension === 'function'
        ? getSystemsByDimension(dim)
        : STAR_SYSTEMS.filter((s) => (s.dimension || 'hyperspace') === dim);
      for (const sys of list) {
        const opt = document.createElement('option');
        opt.value = sys.id;
        opt.textContent = sys.name.split('—')[0].trim();
        grp.appendChild(opt);
      }
      sel.appendChild(grp);
    }
    sel.value = this.skirmishSystemId;
  }

  _bindEvents() {
    window.addEventListener('resize', () => this.renderer.resize());

    window.addEventListener('contextmenu', (e) => {
      if (this.mode === 'system' && this.system.hasActiveBattle()) {
        e.preventDefault();
      }
    });

    window.addEventListener('wheel', (e) => {
      if (this.mode === 'system' && this.system.hasActiveBattle()) {
        this.system.handleWheel(e.deltaY, e.clientX, e.clientY);
      }
    }, { passive: true });

    // Note: Do NOT duplicate KeyP, KeyC, Tab, Digit1-6, KeyZ, KeyX here —
    // SystemEngine.update() consumes those directly while hasActiveBattle().
    window.addEventListener('keydown', (e) => {
      if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'SELECT' || document.activeElement?.tagName === 'TEXTAREA') {
        return;
      }
      if (this.dialogue.isOpen()) {
        this.dialogue.handleKey(e.code);
        return;
      }
      if (e.code === 'KeyQ' && this.mode === 'starmap' && this.state) {
        this._toggleStarmapDimension();
      }
    });

    const unlockOnce = () => {
      this.audio.unlock();
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce);
    window.addEventListener('keydown', unlockOnce);

    document.getElementById('btn-new-campaign').addEventListener('click', () => {
      this.audio.unlock(); this.audio.playUI('confirm'); this.startNewCampaign();
    });
    document.getElementById('btn-continue').addEventListener('click', () => {
      this.audio.unlock(); this.audio.playUI('confirm'); this.continueCampaign();
    });
    document.getElementById('btn-open-skirmish').addEventListener('click', () => {
      this.audio.unlock(); this.audio.playUI('confirm'); this.openSkirmish(this.skirmishSystemId);
    });

    const openOpts = () => {
      this.audio.unlock(); this.audio.playUI('click'); this._syncSettingsUI();
      document.getElementById('view-settings').classList.remove('hidden');
    };
    document.getElementById('btn-open-settings').addEventListener('click', openOpts);
    document.getElementById('nav-options').addEventListener('click', openOpts);
    document.getElementById('btn-settings-close').addEventListener('click', () => {
      this.settings.master = Number(document.getElementById('opt-master').value);
      this.settings.music = Number(document.getElementById('opt-music').value);
      this.settings.sfx = Number(document.getElementById('opt-sfx').value);
      this.settings.difficulty = document.getElementById('opt-diff').value;
      this.settings.shake = document.getElementById('opt-shake').checked;
      this.settings.mouseAim = document.getElementById('opt-mouse').checked;
      this.settings.dmgNumbers = document.getElementById('opt-dmg').checked;
      this._saveSettings();
      this.audio.playUI('confirm');
      document.getElementById('view-settings').classList.add('hidden');
    });

    const toggleMute = () => {
      this.audio.unlock();
      const next = !this.audio.muted;
      this.audio.setMuted(next);
      document.getElementById('btn-title-mute').textContent = next ? 'AUDIO: OFF' : 'AUDIO: ON';
      document.getElementById('btn-global-mute').textContent = next ? 'MUTED' : 'SFX';
    };
    document.getElementById('btn-title-mute').addEventListener('click', toggleMute);
    document.getElementById('btn-global-mute').addEventListener('click', toggleMute);

    document.getElementById('nav-starmap').addEventListener('click', () => {
      if (!this.state || this.system.hasActiveBattle()) return;
      this.audio.playUI('click');
      const cur = getSystemById(this.state.currentSystemId);
      this.starmapViewDim = this.state.dimension || cur?.dimension || 'hyperspace';
      this.starmap.setDimension(this.starmapViewDim);
      this.starmap.selectedSystemId = this.state.currentSystemId;
      this._enterMode('starmap');
    });
    document.getElementById('nav-system').addEventListener('click', () => {
      if (!this.state || this.system.hasActiveBattle()) return;
      this.audio.playUI('click'); this._enterSystem(this.state.currentSystemId);
    });
    document.getElementById('nav-fleet').addEventListener('click', () => {
      if (!this.state || this.system.hasActiveBattle()) return;
      this.audio.playUI('click'); this.prevMode = this.mode; this._enterMode('fleet');
      this.dock.open(this.state, this._isAtStarbase(), 'roster');
    });
    document.getElementById('nav-codex').addEventListener('click', () => {
      if (!this.state || this.system.hasActiveBattle()) return;
      this.audio.playUI('click'); this.prevMode = this.mode; this._openCodex();
    });

    // Starmap dimension switcher
    document.getElementById('btn-dim-hyper').addEventListener('click', () => this._setStarmapDimension('hyperspace'));
    document.getElementById('btn-dim-quasi').addEventListener('click', () => this._setStarmapDimension('quasispace'));

    document.getElementById('btn-jump-system').addEventListener('click', () => {
      this._performStarmapJump(this.starmap.selectedSystemId);
    });
    document.getElementById('btn-portal-jump').addEventListener('click', () => {
      const targetId = document.getElementById('btn-portal-jump').dataset.targetId;
      if (targetId) this._performStarmapJump(targetId);
    });
    document.getElementById('btn-skirmish-here').addEventListener('click', () => {
      this.audio.playUI('confirm');
      const targetId = this.starmap.selectedSystemId || this.state?.currentSystemId || 'sol';
      this.openSkirmish(targetId);
    });
    document.getElementById('btn-emergency-tow').addEventListener('click', () => {
      if (!this.state) return;
      advanceCampaignDays(this.state, 7);
      this.state.ru = Math.max(0, this.state.ru - 120);
      this.state.fuel = Math.max(this.state.fuel, 45);
      this.state.currentSystemId = 'sol';
      this.state.currentSystemName = 'Sol';
      this.state.dimension = 'hyperspace';
      this.starmapViewDim = 'hyperspace';
      this.starmap.setDimension('hyperspace');
      this.starmap.selectedSystemId = 'sol';
      SaveManager.save('auto', this.state);
      this._toast('EMERGENCY TOW COMPLETE · ARRIVED IN SOL');
      this._enterSystem('sol');
    });
    document.getElementById('btn-enter-current').addEventListener('click', () => {
      this.audio.playUI('confirm'); this._enterSystem(this.state.currentSystemId);
    });

    // Canvas pointer interactions (starmap + system exploration + live in-system battle!)
    this.fxCanvas.addEventListener('pointerdown', (e) => {
      if (this.mode === 'system' && this.system.hasActiveBattle()) {
        this.system.handlePointerDown(e);
      }
    });
    window.addEventListener('pointermove', (e) => {
      if (this.mode === 'system' && this.system.hasActiveBattle()) {
        this.system.handlePointerMove(e);
      }
    });
    window.addEventListener('pointerup', (e) => {
      if (this.mode === 'system' && this.system.hasActiveBattle()) {
        this.system.handlePointerUp(e);
      }
    });
    this.fxCanvas.addEventListener('mousemove', (e) => {
      if (this.mode === 'starmap') {
        const hit = this.starmap.pickSystem(e.clientX, e.clientY, this.starmapViewDim);
        this.starmap.hoveredSystemId = hit ? hit.id : null;
        this.fxCanvas.style.cursor = hit ? 'pointer' : 'default';
      } else if (this.mode === 'system') {
        this.fxCanvas.style.cursor = this.system.handleHover(e.clientX, e.clientY) ? 'pointer' : 'default';
      } else {
        this.fxCanvas.style.cursor = 'default';
      }
    });
    this.fxCanvas.addEventListener('click', (e) => {
      if (this.mode === 'starmap') {
        const hit = this.starmap.pickSystem(e.clientX, e.clientY, this.starmapViewDim);
        if (hit) {
          this.starmap.selectedSystemId = hit.id;
          this.audio.playUI('click');
          this._renderStarmapInspector();
        }
      } else if (this.mode === 'system') {
        this.system.handleClick(e.clientX, e.clientY, this._activeState(), e.shiftKey);
      }
    });

    document.getElementById('btn-orbit-back').addEventListener('click', () => {
      this.audio.playUI('click'); this._enterMode('system');
    });
    document.getElementById('btn-lander-extract').addEventListener('click', () => this.lander.extractNow());

    // Unified Battle HUD controls (blur on click so P/C/Space hotkeys remain instant)
    document.getElementById('btn-cb-pause').addEventListener('click', (e) => {
      e.currentTarget.blur();
      if (this.system.hasActiveBattle()) this.system.toggleBattlePause();
    });
    document.getElementById('btn-cb-recenter').addEventListener('click', (e) => {
      e.currentTarget.blur();
      if (this.system.hasActiveBattle()) this.system.recenterCamera();
    });
    document.getElementById('btn-cb-exit').addEventListener('click', (e) => {
      e.currentTarget.blur();
      if (!this.system.hasActiveBattle()) return;
      this.audio.playUI('click');
      this.system.endInSystemBattle();
      this._syncBattleHUDChrome();
      this.openSkirmish(this.skirmishSystemId);
    });
    document.querySelectorAll('.speed-btn[data-speed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        btn.blur();
        const spd = Number(btn.dataset.speed);
        if (this.system.hasActiveBattle()) {
          this.system.setBattleSimSpeed(spd);
          this._syncSpeedBtns(spd);
          this.audio.playUI('click');
        }
      });
    });
    document.querySelectorAll('.order-btn[data-order]').forEach((btn) => {
      btn.addEventListener('click', () => {
        btn.blur();
        const order = btn.dataset.order;
        if (!this.system.hasActiveBattle()) return;
        if (order === 'RETREAT') this.system.requestBattleRetreat();
        else this.system.setBattleOrder(order);
        this._syncOrderBtns(order);
      });
    });

    document.getElementById('btn-codex-close').addEventListener('click', () => {
      this.audio.playUI('click');
      this._enterMode(this.prevMode === 'codex' ? 'starmap' : this.prevMode);
    });

    // Skirmish Builder controls
    document.getElementById('btn-sk-close').addEventListener('click', () => {
      this.audio.playUI('click');
      const ret = this.skirmishReturnMode;
      if (ret === 'system' && this.state) this._enterSystem(this.state.currentSystemId);
      else if (ret === 'starmap' && this.state) this._enterMode('starmap');
      else this._enterMode('title');
    });
    document.getElementById('sk-system-select').addEventListener('change', (e) => {
      this.skirmishSystemId = e.target.value;
      this.audio.playUI('click');
      this._previewSkirmishSystem(this.skirmishSystemId);
      this._renderSkirmishBuilder();
    });
    document.getElementById('sk-boss-select').addEventListener('change', (e) => {
      this.skirmishBossId = e.target.value;
      this.audio.playUI('click');
      this._updateSkirmishSummary();
    });
    document.querySelectorAll('#sk-presets [data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = Number(btn.dataset.preset);
        this._applySkirmishPreset(p);
        this.audio.playUI('click');
        this._renderSkirmishBuilder();
      });
    });
    document.getElementById('btn-sk-rand-all').addEventListener('click', () => {
      const target = Math.max(1, Math.min(MAX_PER_SIDE, this.skirmishPreset || 50));
      this.skAllyCounts = randomizeCounts(target);
      this.skEnemyCounts = randomizeCounts(target);
      this.audio.playUI('confirm');
      this._renderSkirmishBuilder();
    });
    document.getElementById('btn-sk-clear-all').addEventListener('click', () => {
      this.skAllyCounts = makeEmptyCounts();
      this.skEnemyCounts = makeEmptyCounts();
      this.audio.playUI('click');
      this._renderSkirmishBuilder();
    });
    document.getElementById('btn-launch-skirmish').addEventListener('click', () => {
      this._launchSkirmishBattle();
    });

    document.getElementById('btn-res-continue').addEventListener('click', () => {
      this.audio.playUI('confirm');
      document.getElementById('view-result').classList.add('hidden');
      document.getElementById('res-extra-actions').innerHTML = '';
      if (this.resultCallback) {
        const cb = this.resultCallback;
        this.resultCallback = null;
        cb();
      }
    });
  }

  _setStarmapDimension(dim) {
    if (!this.state) return;
    const target = dim === 'quasispace' ? 'quasispace' : 'hyperspace';
    if (target === 'quasispace' && !this.state.quasiUnlocked) {
      this.audio.playUI('alert');
      this._toast('QUASISPACE LOCKED · Defeat Sa-Matra OR recover Resonator + Cipher/Override Key');
      return;
    }
    this.starmapViewDim = target;
    this.starmap.setDimension(target);
    const curSel = getSystemById(this.starmap.selectedSystemId);
    if (!curSel || (curSel.dimension || 'hyperspace') !== target) {
      const fallback = (getSystemsByDimension?.(target) || STAR_SYSTEMS.filter((s) => (s.dimension || 'hyperspace') === target))[0];
      if (fallback) this.starmap.selectedSystemId = fallback.id;
    }
    this.audio.playUI('click');
    this._syncDimensionSwitcher();
    this._renderStarmapInspector();
  }

  _toggleStarmapDimension() {
    this._setStarmapDimension(this.starmapViewDim === 'hyperspace' ? 'quasispace' : 'hyperspace');
  }

  _syncDimensionSwitcher() {
    if (!this.state) return;
    const bHyper = document.getElementById('btn-dim-hyper');
    const bQuasi = document.getElementById('btn-dim-quasi');
    const tag = document.getElementById('dim-quasi-tag');
    const unlocked = !!this.state.quasiUnlocked;
    bHyper.classList.toggle('active', this.starmapViewDim === 'hyperspace');
    bQuasi.classList.toggle('active', this.starmapViewDim === 'quasispace');
    bQuasi.classList.toggle('unlocked', unlocked);
    bQuasi.classList.toggle('locked', !unlocked);
    tag.textContent = unlocked ? 'OPEN' : 'LOCKED';
  }

  _performStarmapJump(targetId) {
    if (!this.state || !targetId) return;
    const res = this.starmap.startJump(this.state, targetId, (toSys, cost, interceptPatrol) => {
      this.state.fuel = Math.max(0, this.state.fuel - cost.fuel);
      advanceCampaignDays(this.state, cost.days);
      this.state.currentSystemId = toSys.id;
      this.state.currentSystemName = toSys.name;
      this.state.dimension = toSys.dimension || 'hyperspace';
      this.starmapViewDim = this.state.dimension;
      this.starmap.setDimension(this.state.dimension);
      this.starmap.selectedSystemId = toSys.id;
      addLogEntry(
        this.state,
        `Jumped to ${toSys.name}${cost.isPortal ? ' via Dimensional Portal' : cost.isQuasiSpace ? ' via Conduit' : ''} (${cost.fuel} fuel, ${cost.days}d).`
      );
      SaveManager.save('auto', this.state);

      if (this.state.kohrahThreat >= 100 && !this.state.conquestMode && !this.state.defeatedBosses?.samatra) {
        this._showResult({
          eyebrow: 'GALACTIC EXTINCTION',
          title: 'THE ETERNAL DOCTRINE FALLS',
          copy: 'The Kohr-Ah purge swept past Rigel and consumed Sol before the coalition could unite. Humanity’s signal has gone dark.',
          stats: [
            { label: 'DATE', value: this.state.dateString },
            { label: 'ALLIES', value: this.state.allies.length },
            { label: 'KILLS', value: this.state.shipsDestroyed },
          ],
          buttonLabel: 'RETURN TO TITLE',
          onClose: () => this._enterMode('title'),
        });
        return;
      }
      if (interceptPatrol) {
        this._handlePatrolIntercept(interceptPatrol, toSys);
        return;
      }
      this._toast(cost.isPortal ? `PORTAL TRANSIT · ${toSys.name.toUpperCase()}` : `ARRIVED IN ${toSys.name.toUpperCase()}`);
      this._enterSystem(toSys.id);
    });
    if (res?.error) this._toast(res.error);
  }

  _handlePatrolIntercept(patrol, toSys) {
    const f = FACTIONS[patrol.faction] || FACTIONS.urquan || FACTIONS.neutral;
    const extra = document.getElementById('res-extra-actions');
    extra.innerHTML = '';
    const bEvade = document.createElement('button');
    bEvade.className = 'btn btn-secondary btn-sm';
    bEvade.textContent = 'EVADE (-12 FUEL)';
    bEvade.disabled = this.state.fuel < 12;
    bEvade.onclick = () => {
      this.state.fuel -= 12;
      document.getElementById('view-result').classList.add('hidden'); extra.innerHTML = '';
      this._toast('EVADED PATROL IN TRANSIT');
      this._enterSystem(toSys.id);
    };
    const bBribe = document.createElement('button');
    bBribe.className = 'btn btn-ghost btn-sm';
    bBribe.textContent = 'TRANSMIT BRIBE (-150 RU)';
    bBribe.disabled = this.state.ru < 150;
    bBribe.onclick = () => {
      this.state.ru -= 150;
      document.getElementById('view-result').classList.add('hidden'); extra.innerHTML = '';
      this._toast('PATROL CLEARED TRANSIT VECTOR');
      this._enterSystem(toSys.id);
    };
    extra.append(bEvade, bBribe);
    this._showResult({
      eyebrow: `${(toSys.dimension || 'hyperspace').toUpperCase()} INTERCEPTION`,
      title: `${f.shortName || f.name.toUpperCase()} PATROL`,
      copy: `A wandering ${f.name} picket locked onto your wake en route to ${toSys.name}. Evade, bribe, or engage live in-system.`,
      stats: [
        { label: 'HOSTILES', value: patrol.fleet.length },
        { label: 'FUEL', value: Math.round(this.state.fuel) },
        { label: 'RU', value: Math.round(this.state.ru) },
      ],
      buttonLabel: 'ENGAGE FLEET',
      onClose: () => {
        this._enterSystem(toSys.id, true);
        this._launchCampaignCombat({
          enemyFleet: patrol.fleet,
          enemyLabel: `${f.shortName || f.name.toUpperCase()} PATROL`,
          onAfter: () => {
            if (Array.isArray(this.state.patrols)) {
              const idx = this.state.patrols.findIndex((p) => p.id === patrol.id);
              if (idx !== -1) this.state.patrols.splice(idx, 1);
            }
            SaveManager.save('auto', this.state);
            this._enterMode('system');
            this._renderSystemFooter();
          },
        });
      },
    });
  }

  _checkContinueButton() {
    document.getElementById('btn-continue').classList.toggle('hidden', !SaveManager.load('auto'));
  }

  startNewCampaign() {
    this.state = createInitialGameState();
    this.starmapViewDim = 'hyperspace';
    this.starmap.setDimension('hyperspace');
    SaveManager.save('auto', this.state);
    this._enterSystem('sol');
    this._openDialogue('hayes');
  }

  continueCampaign() {
    const raw = SaveManager.load('auto');
    if (!raw) { this.startNewCampaign(); return; }
    this.state = migrateGameState(raw);
    const curSys = getSystemById(this.state.currentSystemId);
    this.starmapViewDim = this.state.dimension || curSys?.dimension || 'hyperspace';
    this.starmap.setDimension(this.starmapViewDim);
    this.starmap.selectedSystemId = this.state.currentSystemId;
    this._enterMode('starmap');
    this._toast(`LOADED ${this.state.currentSystemName.toUpperCase()} · ${this.state.dateString}`);
  }

  openSkirmish(systemId = null) {
    if (this.mode !== 'skirmish') {
      this.skirmishReturnMode = (this.state && ['starmap', 'system', 'orbit'].includes(this.mode)) ? this.mode : 'title';
    }
    this.skirmishSystemId = systemId || this.skirmishSystemId || this.state?.currentSystemId || 'sol';
    if (!getSystemById(this.skirmishSystemId)) this.skirmishSystemId = 'sol';
    this._populateSkirmishSystemSelect();
    document.getElementById('sk-system-select').value = this.skirmishSystemId;
    document.getElementById('sk-boss-select').value = this.skirmishBossId;
    this._previewSkirmishSystem(this.skirmishSystemId);
    this._enterMode('skirmish');
    this._renderSkirmishBuilder();
  }

  _previewSkirmishSystem(sysId) {
    this.system.enter(sysId, () => {}, () => {}, () => {}, { suppressAmbush: true });
    this.audio.setMood('system');
  }

  _applySkirmishPreset(presetSize) {
    this.skirmishPreset = presetSize;
    const preset = PRESET_COMPOSITIONS[presetSize] || PRESET_COMPOSITIONS[6];
    this.skAllyCounts = makeCountsFromPreset(preset.ally);
    this.skEnemyCounts = makeCountsFromPreset(preset.enemy);
  }

  _syncBattleHUDChrome() {
    const active = this.mode === 'system' && this.system.hasActiveBattle();
    document.getElementById('combat-hud').classList.toggle('hidden', !active);
    document.getElementById('campaign-topbar').classList.toggle('hidden', active || !['starmap', 'system', 'orbit', 'lander', 'fleet', 'codex'].includes(this.mode));
    document.getElementById('system-footer').classList.toggle('hidden', active || this.mode !== 'system' || !this.state);
    document.getElementById('btn-cb-exit').classList.toggle('hidden', !active || !this.system.sandboxSkirmish);
  }

  _enterMode(mode) {
    this.mode = mode;
    const hide = (id, cond) => document.getElementById(id).classList.toggle('hidden', cond);
    const battleActive = mode === 'system' && this.system.hasActiveBattle();

    document.getElementById('view-title').classList.toggle('active', mode === 'title');
    hide('view-title', mode !== 'title');
    hide('campaign-topbar', battleActive || !['starmap', 'system', 'orbit', 'lander', 'fleet', 'codex'].includes(mode));
    hide('starmap-dim-bar', mode !== 'starmap');
    hide('starmap-inspector', mode !== 'starmap');
    hide('system-footer', battleActive || mode !== 'system' || !this.state);
    hide('view-orbit', mode !== 'orbit');
    hide('lander-hud', mode !== 'lander');
    hide('combat-hud', !battleActive);
    hide('view-fleet', mode !== 'fleet');
    hide('view-codex', mode !== 'codex');
    hide('view-skirmish', mode !== 'skirmish');
    if (mode !== 'dialogue') this.dialogue.close();

    document.getElementById('nav-starmap').classList.toggle('active', mode === 'starmap');
    document.getElementById('nav-system').classList.toggle('active', ['system', 'orbit', 'lander'].includes(mode));
    document.getElementById('nav-fleet').classList.toggle('active', mode === 'fleet');
    document.getElementById('nav-codex').classList.toggle('active', mode === 'codex');

    if (mode === 'title') {
      if (this.system.hasActiveBattle()) this.system.endInSystemBattle();
      this.audio.setMood('title');
      this._checkContinueButton();
    } else if (mode === 'starmap') {
      this.audio.setMood('starmap');
      this._syncDimensionSwitcher();
      this._updateTopbar();
      this._renderStarmapInspector();
    } else if (mode === 'system') {
      if (battleActive) {
        this._syncOrderBtns(this.system.battle?.order || 'ENGAGE');
        this._syncSpeedBtns(this.system.battle?.simSpeed || 1);
      } else {
        this.audio.setMood('system');
        this._updateTopbar();
        this._renderSystemFooter();
      }
    }
  }

  _enterSystem(sysId, suppressAmbush = false) {
    this._enterMode('system');
    this.system.enter(
      sysId,
      (planet) => this._openOrbit(planet),
      (ambushSys) => {
        if (!this.state || this.system.hasActiveBattle()) return;
        const leadClass = ambushSys.garrison?.[0];
        const leadFactionId = leadClass ? SHIP_CLASSES[leadClass]?.faction : ambushSys.faction;
        const f = FACTIONS[leadFactionId] || FACTIONS[ambushSys.faction] || FACTIONS.neutral;
        this._toast(`HOSTILE ${f.shortName || f.name.toUpperCase()} PICKET INTERCEPTING!`);
        setTimeout(() => {
          if (this.mode !== 'system' || this.system.hasActiveBattle()) return;
          this._launchCampaignCombat({
            enemyFleet: ambushSys.garrison,
            enemyLabel: `${f.shortName || f.name.toUpperCase()} GARRISON`,
            onAfter: (res) => {
              if (res.outcome === 'victory') {
                this.state.clearedGarrisons[ambushSys.id] = true;
                captureSystem(this.state, ambushSys.id, 'human');
                SaveManager.save('auto', this.state);
                this._toast(`SECTOR LIBERATED: ${ambushSys.name.toUpperCase()}`);
              }
              this._enterMode('system');
              this._renderSystemFooter();
            },
          });
        }, 420);
      },
      (wreckSys) => {
        if (!this.state) return;
        this.state.salvagedWrecks = this.state.salvagedWrecks || {};
        this.state.salvagedWrecks[wreckSys.id] = true;
        const ruGain = 140 + (wreckSys.planets?.length || 1) * 45;
        this.state.ru += ruGain;
        this.state.fuel = Math.min(this.state.maxFuel, this.state.fuel + 18);
        addLogEntry(this.state, `Salvaged derelict wreck in ${wreckSys.name}: +${ruGain} RU, +18 Fuel.`);
        SaveManager.save('auto', this.state);
        this._updateTopbar();
        this._toast(`SALVAGED DERELICT: +${ruGain} RU · +18 FUEL`);
      },
      { suppressAmbush }
    );
    this._renderSystemFooter();
  }

  _renderSystemFooter() {
    if (!this.state) return;
    const sys = getSystemById(this.state.currentSystemId);
    if (!sys) return;
    const isLib = this.state.capturedSystems?.[sys.id] === 'human';
    document.getElementById('sys-footer-label').textContent =
      `${sys.name.toUpperCase()} · ${sys.spectral}${isLib ? ' · LIBERATED' : ''} · Click a world or derelict`;
    const wrap = document.getElementById('sys-quick-btns');
    wrap.innerHTML = '';

    const activeBounty = (this.state.bounties || []).find((b) => b.systemId === sys.id);
    if (activeBounty) {
      const bb = document.createElement('button');
      bb.className = 'btn btn-primary btn-sm';
      bb.textContent = `ENGAGE BOUNTY (+${activeBounty.rewardRU} RU)`;
      bb.addEventListener('click', () => {
        this.audio.playUI('confirm');
        this._launchBountyBattle(activeBounty);
      });
      wrap.appendChild(bb);
    }

    for (const p of (sys.planets || [])) {
      const btn = document.createElement('button');
      btn.className = 'btn btn-ghost btn-sm';
      const hasRelic = p.relicId && !this.state.relics.includes(p.relicId);
      btn.textContent = p.hasStarbase ? `STARBASE (${p.name})` : hasRelic ? `★ ${p.name}` : p.name;
      btn.addEventListener('click', () => { this.audio.playUI('click'); this._openOrbit(p); });
      wrap.appendChild(btn);
    }
  }

  _launchBountyBattle(bounty) {
    if (!bounty || !this.state) return;
    const f = FACTIONS[bounty.faction] || FACTIONS.kohrah || FACTIONS.neutral;
    this._launchCampaignCombat({
      enemyFleet: bounty.fleet || ['kohrah', 'urquan'],
      enemyLabel: bounty.label || `${f.shortName} RAIDERS`,
      onAfter: (res) => {
        if (res.outcome === 'victory') {
          this.state.ru += bounty.rewardRU || 600;
          captureSystem(this.state, bounty.systemId, 'human');
          addLogEntry(this.state, `Claimed Conquest bounty ${bounty.label} (+${bounty.rewardRU} RU).`);
          SaveManager.save('auto', this.state);
          this._toast(`BOUNTY CLEARED · +${bounty.rewardRU} RU`);
        }
        this._enterMode('system');
        this._renderSystemFooter();
      },
    });
  }

  _openOrbit(planet) {
    this.activePlanet = planet;
    this.orbitPreview.setPlanet(planet);
    this._enterMode('orbit');
    const arch = PLANET_ARCHETYPES[planet.type] || PLANET_ARCHETYPES.barren;
    const remaining = Math.max(0, (planet.ruValue || 0) - (this.state.planetMined[planet.id] || 0));
    const hasRelic = planet.relicId && !this.state.relics.includes(planet.relicId);

    document.getElementById('orbit-type-badge').textContent = `${arch.label.toUpperCase()} · ${arch.gravity}`;
    document.getElementById('orbit-name').textContent = planet.name.toUpperCase();
    document.getElementById('orbit-summary').textContent = hasRelic
      ? `Precursor energy spike locked on ${planet.name}. Deploy lander to retrieve artifact.`
      : planet.minerals;
    document.getElementById('orbit-grid').innerHTML = `
      <div class="tel-cell"><span>TEMP</span><strong>${arch.tempK} K</strong></div>
      <div class="tel-cell"><span>HAZARD</span><strong>${arch.hazard}</strong></div>
      <div class="tel-cell"><span>REMAINING RU</span><strong class="amber">${remaining} RU</strong></div>
      <div class="tel-cell"><span>RELIC SCAN</span><strong class="${hasRelic ? 'cyan' : ''}">${hasRelic ? 'DETECTED' : 'NONE'}</strong></div>`;

    const acts = document.getElementById('orbit-actions');
    acts.innerHTML = '';
    if (planet.hasStarbase) {
      const b1 = document.createElement('button');
      b1.className = 'btn btn-primary btn-block';
      b1.textContent = 'DOCK AT DRYDOCK & REFIT (MK I–VI)';
      b1.onclick = () => {
        this.audio.playUI('confirm');
        this.prevMode = 'orbit';
        this._enterMode('fleet');
        this.dock.open(this.state, true, 'roster');
      };
      acts.appendChild(b1);
      if (!planet.contactId && this.state.currentSystemId === 'sol') {
        const b2 = document.createElement('button');
        b2.className = 'btn btn-secondary btn-block';
        b2.textContent = 'HAIL ADMIRAL HAYES';
        b2.onclick = () => { this.audio.playUI('confirm'); this._openDialogue('hayes'); };
        acts.appendChild(b2);
      }
    }
    if (planet.contactId) {
      const ch = CHARACTERS[planet.contactId];
      const bc = document.createElement('button');
      bc.className = planet.isBoss ? 'btn btn-danger btn-block' : 'btn btn-primary btn-block';
      bc.textContent = planet.isBoss
        ? (planet.bossId === 'architect' ? 'APPROACH PRECURSOR ARCHITECT CORE' : 'APPROACH SA-MATRA CITADEL')
        : `OPEN COMMS: ${(ch?.name || planet.contactId).toUpperCase()}`;
      bc.onclick = () => { this.audio.playUI('confirm'); this._openDialogue(planet.contactId); };
      acts.appendChild(bc);
    }
    if (!arch.unlandable && (remaining > 0 || hasRelic || ['terran', 'ice', 'volcanic', 'crystal', 'void_nexus', 'precursor_ring'].includes(planet.type))) {
      const bl = document.createElement('button');
      bl.className = 'btn btn-primary btn-block';
      bl.textContent = hasRelic ? 'DEPLOY LANDER (RELIC + BIO + ORE)' : `DEPLOY MINING & BIO LANDER (${remaining} RU)`;
      bl.onclick = () => {
        this.audio.playUI('confirm');
        this._enterMode('lander');
        this.lander.start(planet, this.state, (res) => this._onLanderExtract(res));
      };
      acts.appendChild(bl);
    }
  }

  _onLanderExtract(res) {
    this.state.ru += res.ru;
    this.state.bioData = (this.state.bioData || 0) + (res.bio || 0);
    this.state.planetMined[res.planetId] = (this.state.planetMined[res.planetId] || 0) + res.ru;
    if (res.bio > 0) {
      this.state.planetBioCollected = this.state.planetBioCollected || {};
      this.state.planetBioCollected[res.planetId] = (this.state.planetBioCollected[res.planetId] || 0) + res.bio;
    }
    let extra = '';
    if (res.relicId && !this.state.relics.includes(res.relicId)) {
      this.state.relics.push(res.relicId);
      const rName = RELICS[res.relicId]?.name || res.relicId;
      extra = ` Recovered Precursor artifact: ${rName}!`;
      addLogEntry(this.state, `Recovered relic: ${rName}.`);
    }
    evaluateMissions(this.state);
    SaveManager.save('auto', this.state);
    this._updateTopbar();
    this._showResult({
      eyebrow: 'SURFACE EXTRACTION COMPLETE',
      title: res.relicId ? 'ARTIFACT RECOVERED' : 'CARGO SECURED',
      copy: `Lander returned to orbit.${extra}${res.bio > 0 ? ' Sell bio-specimens to the Melnorme Trader at Deneb or Astral Exchange!' : ''}`,
      stats: [
        { label: 'ORE', value: `+${res.ru} RU` },
        { label: 'BIO-DATA', value: `+${res.bio || 0}` },
        { label: 'HULL', value: `${Math.max(0, 100 - res.hullLost)}%` },
      ],
      buttonLabel: 'RETURN TO ORBIT',
      onClose: () => { if (this.activePlanet) this._openOrbit(this.activePlanet); else this._enterMode('system'); },
    });
  }

  _renderLanderHUD(hud) {
    document.getElementById('ln-planet').textContent = hud.planetName.toUpperCase();
    document.getElementById('ln-hull').textContent = `${hud.hull}%`;
    document.getElementById('ln-fuel').textContent = `${hud.fuel ?? 100}%`;
    document.getElementById('ln-ru').textContent = `${hud.ru} RU`;
    document.getElementById('ln-bio').textContent = hud.bio || 0;
    document.getElementById('ln-nodes').textContent = hud.remainingNodes;
    const rel = document.getElementById('ln-relic');
    if (hud.relicFound) { rel.textContent = `RELIC: ${hud.relicFound}`; rel.classList.remove('hidden'); }
    else rel.classList.add('hidden');
  }

  _openDialogue(characterId) {
    this._enterMode('dialogue');
    this.dialogue.open(characterId, this.state);
  }

  _applyDialogueEffects(fx) {
    const s = this.state;
    if (fx.flag) s.flags[fx.flag] = true;
    if (fx.ru) s.ru = Math.max(0, s.ru + fx.ru);
    if (fx.fuel) s.fuel = Math.min(s.maxFuel, s.fuel + fx.fuel);
    if (fx.sellBio && s.bioData > 0) {
      const gained = s.bioData * 220;
      s.ru += gained;
      this._toast(`SOLD ${s.bioData} BIO-DATA FOR ${gained} RU`);
      s.bioData = 0;
    }
    if (fx.ally && !s.allies.includes(fx.ally)) {
      s.allies.push(fx.ally);
      const fname = FACTIONS[fx.ally]?.name || fx.ally;
      addLogEntry(s, `${fname} pledged forces to the Alliance!`);
      this._toast(`${fname.toUpperCase()} ALLIED!`);
    }
    if (fx.addShip && s.fleet.length < 12 && SHIP_CLASSES[fx.addShip]) {
      s.fleet.push(createFleetShip(fx.addShip, { active: s.fleet.filter((x) => x.active).length < 6 }));
    }
    if (fx.addShip2 && s.fleet.length < 12 && SHIP_CLASSES[fx.addShip2]) {
      s.fleet.push(createFleetShip(fx.addShip2, { active: s.fleet.filter((x) => x.active).length < 6 }));
    }
    if (fx.attitude) {
      for (const [k, v] of Object.entries(fx.attitude)) s.attitudes[k] = (s.attitudes[k] || 0) + v;
    }
    if (fx.unlockQuasi) s.quasiUnlocked = true;
    evaluateMissions(s);
    SaveManager.save('auto', s);
    this._updateTopbar();
  }

  _handleDialogueAction(choice) {
    if (choice.action === 'open_starbase') {
      this.prevMode = 'system';
      this._enterMode('fleet');
      this.dock.open(this.state, true, 'roster');
    } else if (choice.action === 'combat') {
      const bossId = choice.bossId || (choice.isAct2Boss ? 'architect' : choice.isFinalBoss ? 'samatra' : null);
      const isAct2Boss = !!(choice.isAct2Boss || bossId === 'architect');
      const isAct1Boss = !!(choice.isFinalBoss || bossId === 'samatra');
      this._launchCampaignCombat({
        enemyFleet: choice.enemyFleet || ['urquan'],
        enemyLabel: isAct2Boss ? 'PRECURSOR ARCHITECT' : isAct1Boss ? 'KOHR-AH SA-MATRA' : 'HOSTILE SQUADRON',
        isFinalBoss: isAct1Boss || isAct2Boss,
        bossId,
        onAfter: (res) => {
          if (res.outcome === 'victory' && choice.onWinFlag) {
            this.state.flags[choice.onWinFlag] = true;
          }
          evaluateMissions(this.state);
          SaveManager.save('auto', this.state);
          this._enterMode('system');
          this._renderSystemFooter();
        },
      });
    } else {
      this._enterMode('system');
    }
  }

  _launchCampaignCombat({ enemyFleet, enemyLabel, isFinalBoss = false, bossId = null, onAfter }) {
    if (!this.state) return;
    let activeAllies = this.state.fleet.filter((x) => x.active);
    if (activeAllies.length === 0 && this.state.fleet.length > 0) activeAllies = [this.state.fleet[0]];
    const sys = getSystemById(this.state.currentSystemId);

    this._enterMode('system');
    this.system.startInSystemBattle({
      allyFleet: activeAllies,
      enemyFleet,
      flagshipModules: this.state.flagshipModules,
      system: sys,
      mode: 'fleet',
      isSkirmish: false,
      isFinalBoss,
      bossId,
      enemyLabel,
      coalitionAllies: this.state.allies.filter((id) => SHIP_CLASSES[id]),
      settings: this.settings,
      onComplete: (res) => {
        this.system.endInSystemBattle();
        this._syncBattleHUDChrome();

        if (res.outcome === 'defeat') {
          this._showResult({
            eyebrow: 'FLEET LOST',
            title: 'DEFEAT IN ORBIT',
            copy: 'Your strike squadron was destroyed. Reload your autosave or return to title.',
            stats: [
              { label: 'ENEMIES LOST', value: res.kills },
              { label: 'DATE', value: this.state.dateString },
              { label: 'ALLIES', value: this.state.allies.length },
            ],
            buttonLabel: 'RELOAD AUTOSAVE',
            onClose: () => this.continueCampaign(),
          });
          return;
        }

        const survMap = new Map((res.survivors || []).map((x) => [x.uid, x]));
        this.state.fleet = this.state.fleet.filter((sh) => {
          if ((res.destroyedUids || []).includes(sh.uid) && !sh.isFlagship) return false;
          const up = survMap.get(sh.uid);
          if (up) {
            sh.hull = Math.max(12, up.hull);
            sh.crew = Math.max(1, up.crew);
            sh.xp = up.xp ?? sh.xp;
            sh.kills = up.kills ?? sh.kills;
          } else if (sh.isFlagship && (res.destroyedUids || []).includes(sh.uid)) {
            sh.hull = Math.round(sh.maxHull * 0.25);
          }
          return true;
        });

        this.state.ru += res.salvageRU || 0;
        this.state.shipsDestroyed = (this.state.shipsDestroyed || 0) + (res.kills || 0);
        if (res.outcome === 'victory') this.state.battlesWon = (this.state.battlesWon || 0) + 1;

        const defeatedId = res.bossId || bossId;
        if (res.outcome === 'victory' && defeatedId === 'architect') {
          this.state.flags.architect_defeated = true;
          this.state.defeatedBosses = this.state.defeatedBosses || {};
          this.state.defeatedBosses.architect = true;
          this.state.conquestMode = true;
          this.state.act = 3;
          captureSystem(this.state, 'architect_core', 'human');
          evaluateMissions(this.state);
          SaveManager.save('auto', this.state);
          this._showAct2Epilogue();
          return;
        }
        if (res.outcome === 'victory' && (defeatedId === 'samatra' || (isFinalBoss && !defeatedId))) {
          this.state.flags.samatra_destroyed = true;
          this.state.flags.quasi_unlocked = true;
          this.state.defeatedBosses = this.state.defeatedBosses || {};
          this.state.defeatedBosses.samatra = true;
          this.state.quasiUnlocked = true;
          this.state.act = Math.max(2, this.state.act || 1);
          captureSystem(this.state, 'rigel', 'human');
          evaluateMissions(this.state);
          SaveManager.save('auto', this.state);
          this._showAct1Epilogue();
          return;
        }

        if (res.outcome === 'victory' && sys && sys.garrison && !this.state.clearedGarrisons[sys.id]) {
          this.state.clearedGarrisons[sys.id] = true;
          captureSystem(this.state, sys.id, 'human');
        }
        evaluateMissions(this.state);
        SaveManager.save('auto', this.state);
        this._updateTopbar();

        this._showResult({
          eyebrow: res.outcome === 'victory' ? 'ENGAGEMENT VICTORY' : 'TACTICAL DISENGAGEMENT',
          title: res.outcome === 'victory' ? 'SECTOR CLEARED' : 'RETREATED TO SAFE SPACE',
          copy: res.outcome === 'victory'
            ? 'Hostile squadron neutralized right in orbit. Salvage crews recovered hull alloys.'
            : 'Remaining ships broke engagement range and stabilized.',
          stats: [
            { label: 'DESTROYED', value: res.kills || 0 },
            { label: 'SALVAGE RU', value: `+${res.salvageRU || 0}` },
            { label: 'FLEET LEFT', value: this.state.fleet.length },
          ],
          buttonLabel: 'CONTINUE',
          onClose: () => { if (onAfter) onAfter(res); else this._enterMode('system'); },
        });
      },
    });
    this._syncBattleHUDChrome();
  }

  _launchSkirmishBattle() {
    const allyTotal = sumCounts(this.skAllyCounts);
    const enemyTotal = sumCounts(this.skEnemyCounts);
    if (allyTotal === 0 || enemyTotal === 0) {
      this.audio.playUI('alert');
      this._toast('ADD AT LEAST 1 SHIP TO EACH SIDE');
      return;
    }
    this.audio.playUI('confirm');
    const sys = getSystemById(this.skirmishSystemId);
    const bossId = this.skirmishBossId || null;

    this.system.enter(this.skirmishSystemId, () => {}, () => {}, () => {}, { suppressAmbush: true });
    this._enterMode('system');
    this.system.startInSystemBattle({
      allyCounts: { ...this.skAllyCounts },
      enemyCounts: { ...this.skEnemyCounts },
      allyDoctrine: this.skirmishAllyDoctrine,
      enemyDoctrine: this.skirmishEnemyDoctrine,
      system: sys,
      isSkirmish: true,
      isFinalBoss: !!bossId,
      bossId,
      enemyLabel: bossId === 'architect' ? 'ARCHITECT ARMADA' : bossId === 'samatra' ? 'SA-MATRA ARMADA' : 'SKIRMISH HOSTILES',
      settings: this.settings,
      onComplete: (res) => {
        if (this.state && res.outcome === 'victory') {
          this.state.skirmishWins = (this.state.skirmishWins || 0) + 1;
        }
        const extra = document.getElementById('res-extra-actions');
        extra.innerHTML = '';
        if (this.skirmishReturnMode !== 'title' && this.state) {
          const bMap = document.createElement('button');
          bMap.className = 'btn btn-secondary btn-sm';
          bMap.textContent = 'RETURN TO STARMAP';
          bMap.onclick = () => {
            document.getElementById('view-result').classList.add('hidden');
            extra.innerHTML = '';
            this.system.endInSystemBattle();
            this._enterMode('starmap');
          };
          extra.appendChild(bMap);
        }
        this.system.endInSystemBattle();
        this._syncBattleHUDChrome();
        this._showResult({
          eyebrow: `SIMULATION COMPLETE · ${sys.name.split('—')[0].trim().toUpperCase()}`,
          title: res.outcome === 'victory' ? 'VICTORY' : res.outcome === 'retreat' ? 'WITHDRAWN' : 'DEFEAT',
          copy: `Live in-system fleet battle concluded (${allyTotal} vs ${enemyTotal}). Hostiles destroyed: ${res.kills || 0}.`,
          stats: [
            { label: 'SCALE', value: `${allyTotal}v${enemyTotal}` },
            { label: 'KILLS', value: res.kills || 0 },
            { label: 'ALLIES LEFT', value: res.allyRemaining ?? res.survivors?.length ?? 0 },
          ],
          buttonLabel: 'BACK TO BUILDER',
          onClose: () => this.openSkirmish(this.skirmishSystemId),
        });
      },
    });
    this._syncBattleHUDChrome();
  }

  _showAct1Epilogue() {
    const relicCount = this.state.relics.length;
    const totalRelics = Object.keys(RELICS).length;
    const slides = [
      {
        eyebrow: 'ACT I VICTORY · 1 / 2',
        title: 'SA-MATRA SHATTERED',
        copy: 'With the Precursor citadel reduced to incandescent dust above Rigel, Earth’s crimson Slave Shield collapses. Yet beneath the wreckage, the Singularity Threshold awakens — pulsing with coordinates beyond normal space.',
      },
      {
        eyebrow: 'ACT II UNLOCKED · 2 / 2',
        title: 'QUASISPACE GATEWAYS OPEN',
        copy: `${this.state.allies.length} allied species stand with humanity. Use the Starmap dimension switcher [Q] or jump through the Rigel portal to enter QuasiSpace, unlock Mk V–VI refits, and confront the Precursor Architect.`,
      },
    ];
    const showSlide = (i) => {
      const sl = slides[i];
      const extra = document.getElementById('res-extra-actions');
      extra.innerHTML = '';
      if (i === slides.length - 1) {
        const bTitle = document.createElement('button');
        bTitle.className = 'btn btn-ghost btn-sm';
        bTitle.textContent = 'RETURN TO TITLE';
        bTitle.onclick = () => {
          document.getElementById('view-result').classList.add('hidden'); extra.innerHTML = '';
          this._enterMode('title');
        };
        extra.appendChild(bTitle);
      }
      this._showResult({
        eyebrow: sl.eyebrow,
        title: sl.title,
        copy: sl.copy,
        stats: [
          { label: 'ALLIES', value: this.state.allies.length },
          { label: 'BATTLES', value: this.state.battlesWon },
          { label: 'RELICS', value: `${relicCount}/${totalRelics}` },
        ],
        buttonLabel: i < slides.length - 1 ? 'NEXT CHAPTER' : 'CONTINUE TO ACT II: QUASISPACE',
        onClose: () => {
          if (i < slides.length - 1) showSlide(i + 1);
          else {
            this.starmapViewDim = 'quasispace';
            this.starmap.setDimension('quasispace');
            this.starmap.selectedSystemId = 'singularity_threshold';
            this._enterMode('starmap');
            this._toast('ACT II: QUASISPACE UNLOCKED');
          }
        },
      });
    };
    showSlide(0);
  }

  _showAct2Epilogue() {
    const relicCount = this.state.relics.length;
    const totalRelics = Object.keys(RELICS).length;
    const liberated = Object.values(this.state.capturedSystems || {}).filter((v) => v === 'human').length;
    const extra = document.getElementById('res-extra-actions');
    extra.innerHTML = '';
    const bTitle = document.createElement('button');
    bTitle.className = 'btn btn-ghost btn-sm';
    bTitle.textContent = 'RETURN TO TITLE';
    bTitle.onclick = () => {
      document.getElementById('view-result').classList.add('hidden'); extra.innerHTML = '';
      this._enterMode('title');
    };
    extra.appendChild(bTitle);

    this._showResult({
      eyebrow: 'ACT II COMPLETE · ETERNAL CORE SILENCED',
      title: 'THE ARCHITECT FALLS',
      copy: 'The Precursor Architect’s dimensional lattice fractures across QuasiSpace, freeing both galaxies from the harvest cycle. Endless Conquest is now active — liberate remaining sectors and defend against escalating frontier waves.',
      stats: [
        { label: 'LIBERATED', value: `${liberated}/${STAR_SYSTEMS.length}` },
        { label: 'RELICS', value: `${relicCount}/${totalRelics}` },
        { label: 'KILLS', value: this.state.shipsDestroyed },
      ],
      buttonLabel: 'ENTER ENDLESS CONQUEST',
      onClose: () => {
        advanceCampaignDays(this.state, 6);
        SaveManager.save('auto', this.state);
        this.starmapViewDim = this.state.dimension || 'quasispace';
        this.starmap.setDimension(this.starmapViewDim);
        this._enterMode('starmap');
        this._toast('ENDLESS CONQUEST ACTIVE · NEW BOUNTIES DETECTED');
      },
    });
  }

  _syncOrderBtns(order) {
    document.querySelectorAll('.order-btn[data-order]').forEach((b) => b.classList.toggle('active', b.dataset.order === order));
  }

  _syncSpeedBtns(speed) {
    document.querySelectorAll('.speed-btn[data-speed]').forEach((b) => {
      b.classList.toggle('active', Math.abs(Number(b.dataset.speed) - Number(speed)) < 0.05);
    });
  }

  _renderCombatHUD(hud) {
    if (!hud) return;
    document.getElementById('cb-ally-count').textContent = `${hud.allyAlive}/${hud.allyTotal}`;
    document.getElementById('cb-enemy-label').textContent = hud.enemyLabel || 'HOSTILES';
    document.getElementById('cb-enemy-count').textContent = `${hud.enemyAlive}/${hud.enemyTotal}`;
    document.getElementById('cb-kills').textContent = hud.kills || 0;
    document.getElementById('cb-zoom').textContent = `${(hud.zoom ?? 1).toFixed(2)}×`;
    document.getElementById('btn-cb-pause').textContent = hud.paused ? 'P RESUME' : 'P PAUSE';
    document.getElementById('btn-cb-exit').classList.toggle('hidden', !hud.isSkirmish);
    this._syncOrderBtns(hud.order || 'ENGAGE');
    this._syncSpeedBtns(hud.simSpeed ?? 1);

    const bw = document.getElementById('cb-boss-wrap');
    if (hud.boss) {
      bw.classList.remove('hidden');
      const isArch = hud.boss.id === 'architect';
      bw.classList.toggle('architect', isArch);
      const bossName = (hud.boss.name || (isArch ? 'PRECURSOR ARCHITECT' : 'SA-MATRA CITADEL')).toUpperCase();
      document.getElementById('cb-boss-title').textContent = hud.boss.pylons > 0
        ? `${bossName} (${hud.boss.pylons}/${hud.boss.maxPylons || hud.boss.pylons} PYLONS)`
        : `${bossName} — SHIELDS DOWN`;
      const fill = document.getElementById('cb-boss-fill');
      fill.style.width = `${Math.max(0, (hud.boss.hull / Math.max(1, hud.boss.maxHull)) * 100)}%`;
      fill.className = `bar-fill ${isArch ? 'violet' : 'crimson'}`;
    } else {
      bw.classList.add('hidden');
    }

    if (hud.player) {
      const spec = SHIP_CLASSES[hud.player.classId];
      const pName = hud.player.name || 'FLAGSHIP';
      const classLabel = (spec?.name && spec.name.toLowerCase() !== pName.toLowerCase())
        ? spec.name
        : (spec?.role || spec?.designation || hud.player.classId);
      document.getElementById('cb-ship-name').textContent = pName.toUpperCase();
      document.getElementById('cb-ship-class').textContent = classLabel;
      document.getElementById('cb-hull-fill').style.width = `${Math.max(0, (hud.player.hull / Math.max(1, hud.player.maxHull)) * 100)}%`;
      document.getElementById('cb-hull-val').textContent = hud.player.hull;
      document.getElementById('cb-en-fill').style.width = `${Math.max(0, (hud.player.energy / Math.max(1, hud.player.maxEnergy)) * 100)}%`;
      document.getElementById('cb-en-val').textContent = hud.player.energy;
      document.getElementById('cb-wpn-1').textContent = hud.player.weaponName || spec?.primaryName || 'Primary';
      document.getElementById('cb-wpn-2').textContent = hud.player.specialName || spec?.specialName || 'Special';
    }

    // Cap visible squad cards strictly at 6 so 1000v1000 never floods the DOM!
    const strip = document.getElementById('cb-squad-strip');
    const squad = (hud.squad || []).slice(0, 6);
    const wantedIds = squad.map((a) => `${a.uid}:${a.idx}`).join('|');
    if (strip.dataset.ids !== wantedIds) {
      strip.innerHTML = '';
      strip.dataset.ids = wantedIds;
      squad.forEach((a, pos) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.dataset.idx = String(a.idx);
        card.className = 'sq-card';
        const url = this.renderer.getShipPreviewUrl(a.classId);
        const shortName = (a.name || a.classId)
          .replace(/^INS\s+Horizon$/i, 'Horizon')
          .replace(/^INS\s+/i, '')
          .replace('Earthling Cruiser', 'Cruiser')
          .replace('Yehat Terminator', 'Yehat')
          .replace('Chenjesu Broodhome', 'Broodhome')
          .replace('Spathi Eluder', 'Eluder')
          .replace('Chmmr Avatar', 'Chmmr')
          .replace('Melnorme Trader', 'Melnorme')
          .replace('Mycon Podship', 'Mycon')
          .replace('Ilwrath Avenger', 'Ilwrath')
          .replace('Pkunk Fury', 'Pkunk')
          .replace('Orz Nemesis', 'Orz')
          .replace('Ur-Quan Dreadnought', 'Ur-Quan')
          .replace('Kohr-Ah Marauder', 'Kohr-Ah');
        const hullPct = Math.max(0, Math.min(100, Math.round((a.hull / Math.max(1, a.maxHull)) * 100)));
        card.innerHTML = `${url ? `<img src="${url}" alt="${a.classId}" />` : ''}<div class="sq-nm">[${pos + 1}] ${shortName}</div><div class="bar-track"><div class="bar-fill ${hullPct < 40 ? 'crimson' : 'cyan'}" style="width:${hullPct}%"></div></div>`;
        card.addEventListener('click', () => {
          card.blur();
          this.system.selectBattleShip(a.idx);
        });
        strip.appendChild(card);
      });
    }
    squad.forEach((a) => {
      const card = strip.querySelector(`[data-idx="${a.idx}"]`);
      if (!card) return;
      const hullPct = Math.max(0, Math.min(100, Math.round((a.hull / Math.max(1, a.maxHull)) * 100)));
      card.classList.toggle('active', !!a.isPlayer);
      card.classList.toggle('dead', a.hull <= 0);
      const fill = card.querySelector('.bar-fill');
      if (fill) {
        fill.style.width = `${hullPct}%`;
        fill.className = `bar-fill ${hullPct < 40 ? 'crimson' : 'cyan'}`;
      }
    });
  }

  _renderStarmapInspector() {
    if (!this.state) return;
    const cur = getSystemById(this.state.currentSystemId);
    const sel = getSystemById(this.starmap.selectedSystemId);
    if (!cur || !sel) return;
    const f = FACTIONS[sel.faction] || FACTIONS.neutral || FACTIONS.human;
    const cost = calcJumpCost(cur, sel, this.state);

    document.getElementById('sm-spectral').textContent = `${sel.spectral} · ${(sel.dimension || 'hyperspace').toUpperCase()}`;
    document.getElementById('sm-name').textContent = sel.name.toUpperCase();
    const ft = document.getElementById('sm-faction');
    ft.textContent = f.name.toUpperCase();
    ft.style.color = f.color;
    ft.style.borderColor = `${f.color}66`;

    const liberated = this.state.capturedSystems?.[sel.id] === 'human';
    document.getElementById('sm-ownership').classList.toggle('hidden', !liberated);

    const activeBounty = (this.state.bounties || []).find((b) => b.systemId === sel.id);
    const cqEl = document.getElementById('sm-conquest-info');
    if (activeBounty) {
      cqEl.classList.remove('hidden');
      cqEl.textContent = `CONQUEST BOUNTY: ${activeBounty.label} · ${activeBounty.fleet.length} ships · +${activeBounty.rewardRU} RU`;
    } else if (this.state.conquestMode) {
      cqEl.classList.remove('hidden');
      cqEl.textContent = liberated ? 'CONQUEST: Sector held by Earth Alliance.' : 'CONQUEST: Hostile stronghold ready to claim.';
    } else {
      cqEl.classList.add('hidden');
    }

    document.getElementById('sm-desc').textContent = sel.desc;

    // Dimensional portal info
    const selPortals = getAvailablePortals(sel.id, this.state);
    const directPortal = selPortals.find((p) => p.targetSystemId === cur.id) || (sel.id === cur.id ? selPortals[0] : null);
    const portalInfo = document.getElementById('sm-portal-info');
    const portalBtn = document.getElementById('btn-portal-jump');
    if (selPortals.length > 0) {
      const p0 = directPortal || selPortals[0];
      const targetName = (p0.targetSystem?.name || p0.targetSystemId).split('—')[0].trim().toUpperCase();
      portalInfo.classList.remove('hidden');
      portalInfo.textContent = p0.unlocked
        ? `PORTAL GATEWAY → ${targetName} (${p0.targetDimension.toUpperCase()} · ${p0.fuelCost} t)`
        : `PORTAL LOCKED → ${targetName} (${p0.requiresRelic ? `Needs ${RELICS[p0.requiresRelic]?.shortName || p0.requiresRelic}` : `Needs ${p0.requiresFlag === 'samatra_destroyed' ? 'Sa-Matra defeat' : 'Dimensional Gate'}`})`;

      if (directPortal) {
        portalBtn.classList.remove('hidden');
        portalBtn.dataset.targetId = directPortal.targetSystemId === cur.id ? sel.id : directPortal.targetSystemId;
        portalBtn.disabled = !directPortal.unlocked || this.state.fuel < directPortal.fuelCost;
        portalBtn.textContent = directPortal.unlocked
          ? `JUMP THROUGH PORTAL (-${directPortal.fuelCost} FUEL)`
          : 'PORTAL LOCKED';
      } else {
        portalBtn.classList.add('hidden');
      }
    } else {
      portalInfo.classList.add('hidden');
      portalBtn.classList.add('hidden');
    }

    const relicNames = (sel.planets || [])
      .filter((p) => p.relicId && !this.state.relics.includes(p.relicId))
      .map((p) => RELICS[p.relicId]?.shortName || p.relicId);
    const hasGarr = sel.garrison && sel.garrison.length > 0 && !this.state.clearedGarrisons?.[sel.id];
    const crossDimBlocked = (sel.dimension || 'hyperspace') !== (cur.dimension || 'hyperspace') && !cost.isPortal;
    document.getElementById('sm-details').innerHTML = `
      <div class="stat-row"><span>PLANETS</span><strong>${(sel.planets || []).length}</strong></div>
      <div class="stat-row"><span>DISTANCE</span><strong>${sel.id === cur.id ? 'CURRENT' : cost.isPortal ? 'PORTAL' : `${Math.round(cost.dist)} LY`}</strong></div>
      <div class="stat-row"><span>JUMP FUEL</span><strong class="${this.state.fuel >= cost.fuel ? 'cyan' : 'crimson'}">${sel.id === cur.id ? '0 t' : `${cost.fuel} t${cost.isPortal ? ' (RIFT)' : cost.isQuasiSpace ? ' (LANE)' : ''}`}</strong></div>
      <div class="stat-row"><span>TRANSIT</span><strong>${sel.id === cur.id ? '—' : `${cost.days} days`}</strong></div>
      <div class="stat-row"><span>ANOMALY</span><strong class="${relicNames.length ? 'cyan' : ''}">${relicNames.length ? relicNames.join(', ') : 'NONE'}</strong></div>
      <div class="stat-row"><span>THREAT</span><strong class="${hasGarr ? 'crimson' : 'emerald'}">${hasGarr ? `${sel.garrison.length} HOSTILES` : 'CLEAR'}</strong></div>`;

    const jb = document.getElementById('btn-jump-system');
    const eb = document.getElementById('btn-enter-current');
    const tow = document.getElementById('btn-emergency-tow');
    tow.classList.toggle('hidden', cur.id === 'sol' || this.state.fuel > 20);
    if (sel.id === cur.id) {
      jb.classList.add('hidden');
      eb.classList.remove('hidden');
      eb.textContent = activeBounty ? 'ENTER ORBIT · DEFEND BOUNTY' : 'ENTER SYSTEM ORBIT';
    } else if (directPortal) {
      jb.classList.add('hidden');
      eb.classList.add('hidden');
    } else {
      jb.classList.remove('hidden');
      eb.classList.add('hidden');
      jb.disabled = crossDimBlocked || this.state.fuel < cost.fuel;
      jb.textContent = crossDimBlocked
        ? 'USE PORTAL TO CROSS DIMENSION'
        : this.state.fuel >= cost.fuel
          ? `ENGAGE HYPERDRIVE (-${cost.fuel} FUEL)`
          : 'INSUFFICIENT FUEL';
    }
  }

  _updateTopbar() {
    if (!this.state) return;
    document.getElementById('hud-date').textContent = this.state.dateString;
    document.getElementById('hud-system').textContent = this.state.currentSystemName.split('—')[0].trim().toUpperCase();
    document.getElementById('hud-ru').textContent = Math.round(this.state.ru);
    document.getElementById('hud-fuel').textContent = `${Math.round(this.state.fuel)}/${Math.round(this.state.maxFuel)}`;
    document.getElementById('hud-fleet').textContent = this.state.fleet.length;
    const actEl = document.getElementById('hud-act');
    if (actEl) {
      actEl.textContent = this.state.conquestMode ? 'CONQUEST' : this.state.act === 2 || this.state.quasiUnlocked ? 'ACT II' : 'ACT I';
      actEl.className = this.state.conquestMode ? 'amber' : this.state.quasiUnlocked ? 'violet' : 'cyan';
    }
    document.getElementById('hud-threat-fill').style.width = `${Math.min(100, this.state.kohrahThreat)}%`;
  }

  _openCodex() {
    this._enterMode('codex');
    const s = this.state;
    evaluateMissions(s);
    const totalRelics = Object.keys(RELICS).length;
    const liberated = Object.values(s.capturedSystems || {}).filter((v) => v === 'human').length;
    const body = document.getElementById('codex-body');

    const missionsHtml = (s.missions || []).map((m) => `
      <div class="mission-item ${s.completedMissions?.[m.id] ? 'done' : ''}">
        <div style="display:flex; justify-content:space-between; font-size:14.5px; font-weight:700;">
          <span>${s.completedMissions?.[m.id] ? '✓ ' : ''}${m.title}</span>
          <span class="mono-dim">${m.category}</span>
        </div>
        <div class="panel-copy" style="margin:3px 0 0; font-size:12.5px;">${m.summary}</div>
      </div>`).join('');

    const bountiesHtml = (s.bounties || []).length > 0
      ? `<h4 class="amber" style="margin:16px 0 8px; font-family:var(--font-mono); font-size:11px; letter-spacing:0.14em;">CONQUEST BOUNTIES (${s.bounties.length})</h4>
         <div style="display:flex; flex-direction:column; gap:7px;">${s.bounties.map((b) => `
           <div class="tel-cell" style="display:flex; justify-content:space-between; align-items:center;">
             <div><span>${(b.dimension || 'hyperspace').toUpperCase()} · ${b.fleet.length} SHIPS</span><strong>${b.label} (+${b.rewardRU} RU)</strong></div>
             <button class="btn btn-primary btn-sm" data-bounty-sys="${b.systemId}" data-bounty-dim="${b.dimension || 'hyperspace'}">LOCATE</button>
           </div>`).join('')}</div>`
      : '';

    const relicsHtml = Object.values(RELICS).map((r) => {
      const got = s.relics.includes(r.id);
      return `<div class="tel-cell" style="opacity:${got ? 1 : 0.45}">
        <span class="${got ? 'cyan' : ''}">${got ? 'RECOVERED' : 'UNDISCOVERED'}</span>
        <strong>${r.name}</strong>
        <div class="mono-dim" style="margin-top:3px;">${r.desc}</div>
      </div>`;
    }).join('');

    const loreHtml = CODEX_LORE.map((l) => `
      <div style="margin-bottom:11px;">
        <strong>${l.title}</strong>
        <p class="panel-copy" style="margin:2px 0 0; font-size:12.5px;">${l.text}</p>
      </div>`).join('');

    const slotsHtml = SaveManager.listSlots().map((sl) => `
      <div class="tel-cell" style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
        <div><span>${sl.label}</span><strong>${sl.empty ? 'EMPTY' : `${sl.systemName} · ${sl.date}`}</strong></div>
        <div style="display:flex; gap:6px;">
          ${sl.id !== 'auto' ? `<button class="btn btn-primary btn-sm" data-save="${sl.id}">SAVE</button>` : ''}
          ${!sl.empty ? `<button class="btn btn-secondary btn-sm" data-load="${sl.id}">LOAD</button>` : ''}
        </div>
      </div>`).join('');

    body.innerHTML = `
      <div class="dock-campaign-strip">
        <span class="dock-pill cyan">LIBERATED: <strong class="emerald">${liberated}/${STAR_SYSTEMS.length}</strong></span>
        <span class="dock-pill">RELICS: <strong class="cyan">${s.relics.length}/${totalRelics}</strong></span>
        <span class="dock-pill">ALLIES: <strong class="emerald">${s.allies.length}</strong></span>
        <span class="dock-pill ${s.quasiUnlocked ? 'emerald' : ''}">${s.quasiUnlocked ? 'QUASISPACE OPEN' : 'QUASISPACE SEALED'}</span>
        ${s.conquestMode ? `<span class="dock-pill amber">CONQUEST ACTIVE</span>` : ''}
      </div>
      <div class="skirmish-grid">
        <div>
          <h4 class="amber" style="margin:0 0 10px; font-family:var(--font-mono); font-size:11px; letter-spacing:0.14em;">ACTIVE DIRECTIVES (${(s.missions || []).length})</h4>
          ${missionsHtml}
          ${bountiesHtml}
          <h4 class="amber" style="margin:18px 0 10px; font-family:var(--font-mono); font-size:11px; letter-spacing:0.14em;">SAVE SLOTS</h4>
          <div style="display:flex; flex-direction:column; gap:8px;">${slotsHtml}</div>
        </div>
        <div>
          <h4 class="amber" style="margin:0 0 10px; font-family:var(--font-mono); font-size:11px; letter-spacing:0.14em;">PRECURSOR RELICS (${s.relics.length}/${totalRelics})</h4>
          <div style="display:flex; flex-direction:column; gap:7px; margin-bottom:18px;">${relicsHtml}</div>
          <h4 class="amber" style="margin:0 0 10px; font-family:var(--font-mono); font-size:11px; letter-spacing:0.14em;">GALACTIC CODEX</h4>
          ${loreHtml}
        </div>
      </div>`;

    body.querySelectorAll('[data-save]').forEach((btn) => btn.addEventListener('click', () => {
      SaveManager.save(btn.dataset.save, this.state);
      this.audio.playUI('confirm');
      this._toast(`SAVED TO ${btn.dataset.save.toUpperCase()}`);
      this._openCodex();
    }));
    body.querySelectorAll('[data-load]').forEach((btn) => btn.addEventListener('click', () => {
      const raw = SaveManager.load(btn.dataset.load);
      if (raw) {
        this.state = migrateGameState(raw);
        this.starmapViewDim = this.state.dimension || 'hyperspace';
        this.starmap.setDimension(this.starmapViewDim);
        this.starmap.selectedSystemId = this.state.currentSystemId;
        this.audio.playUI('confirm');
        this._toast(`LOADED ${this.state.currentSystemName.toUpperCase()}`);
        this._enterMode('starmap');
      }
    }));
    body.querySelectorAll('[data-bounty-sys]').forEach((btn) => btn.addEventListener('click', () => {
      const dim = btn.dataset.bountyDim;
      this.starmapViewDim = dim === 'quasispace' ? 'quasispace' : 'hyperspace';
      this.starmap.setDimension(this.starmapViewDim);
      this.starmap.selectedSystemId = btn.dataset.bountySys;
      this.audio.playUI('click');
      this._enterMode('starmap');
    }));
  }

  _updateSkirmishSummary() {
    const aTotal = sumCounts(this.skAllyCounts);
    const eTotal = sumCounts(this.skEnemyCounts);
    const sys = getSystemById(this.skirmishSystemId);
    const sysName = (sys?.name || 'Sol').split('—')[0].trim().toUpperCase();
    const bossTag = this.skirmishBossId ? ` · +${this.skirmishBossId.toUpperCase()}` : '';
    document.getElementById('sk-summary').textContent = `ALLIES ${aTotal} / ${MAX_PER_SIDE} vs HOSTILES ${eTotal} / ${MAX_PER_SIDE} · ${sysName}${bossTag}`;
    document.getElementById('btn-launch-skirmish').disabled = aTotal === 0 || eTotal === 0;
    document.querySelectorAll('#sk-presets [data-preset]').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.preset) === this.skirmishPreset);
    });
  }

  _setClassCount(side, classId, nextVal) {
    const map = side === 'ally' ? this.skAllyCounts : this.skEnemyCounts;
    const clamped = Math.max(0, Math.floor(Number(nextVal) || 0));
    const currentOther = sumCounts(map) - (map[classId] || 0);
    map[classId] = Math.min(Math.max(0, MAX_PER_SIDE - currentOther), clamped);
    this._renderSkirmishBuilder();
  }

  _renderSkirmishBuilder() {
    const renderSide = (side, counts, doctrine, label, colorClass) => {
      const total = sumCounts(counts);
      const docOpts = DOCTRINES.map((d) => `<option value="${d}" ${doctrine === d ? 'selected' : ''}>AI: ${d.toUpperCase()}</option>`).join('');
      const rows = SHIP_ORDER.map((id) => {
        const spec = SHIP_CLASSES[id];
        if (!spec) return '';
        const count = counts[id] || 0;
        const url = this.renderer.getShipPreviewUrl(id);
        return `
          <div class="sk-class-row ${side} ${count > 0 ? 'nonzero' : ''}">
            ${url ? `<img src="${url}" alt="${spec.name}" class="sk-row-img" />` : `<span class="sk-row-img"></span>`}
            <div class="sk-row-meta">
              <div class="sk-row-name">${spec.name}</div>
              <div class="sk-row-role">${spec.aiRole || spec.role || 'ship'}</div>
            </div>
            <div class="sk-row-ctrls">
              <button type="button" class="sk-step-btn" data-side="${side}" data-cls="${id}" data-delta="-100">-100</button>
              <button type="button" class="sk-step-btn" data-side="${side}" data-cls="${id}" data-delta="-10">-10</button>
              <input type="number" min="0" max="${MAX_PER_SIDE}" value="${count}" class="sk-count-input" data-inpside="${side}" data-inpcls="${id}" aria-label="${label} ${spec.name} count" />
              <button type="button" class="sk-step-btn" data-side="${side}" data-cls="${id}" data-delta="10">+10</button>
              <button type="button" class="sk-step-btn" data-side="${side}" data-cls="${id}" data-delta="100">+100</button>
            </div>
          </div>`;
      }).join('');
      return `
        <div class="sk-side-col">
          <div class="sk-side-head">
            <strong class="${colorClass}">${label} (${total} / ${MAX_PER_SIDE})</strong>
            <div style="display:flex; gap:4px;">
              <button type="button" class="sk-step-btn" data-randside="${side}">RAND</button>
              <button type="button" class="sk-step-btn" data-clrside="${side}">CLR</button>
            </div>
          </div>
          <div class="sk-side-tools">
            <select class="sk-doc-select" data-docside="${side}" aria-label="${label} AI doctrine">${docOpts}</select>
          </div>
          <div class="sk-class-list">${rows}</div>
        </div>`;
    };

    const body = document.getElementById('skirmish-body');
    body.innerHTML = `<div class="sk-sides-grid">
      ${renderSide('ally', this.skAllyCounts, this.skirmishAllyDoctrine, 'ALLIES', 'cyan')}
      ${renderSide('enemy', this.skEnemyCounts, this.skirmishEnemyDoctrine, 'HOSTILES', 'crimson')}
    </div>`;

    this._updateSkirmishSummary();

    body.querySelectorAll('[data-delta]').forEach((btn) => btn.addEventListener('click', () => {
      const side = btn.dataset.side;
      const cls = btn.dataset.cls;
      const map = side === 'ally' ? this.skAllyCounts : this.skEnemyCounts;
      this.skirmishPreset = 0;
      this._setClassCount(side, cls, (map[cls] || 0) + Number(btn.dataset.delta));
      this.audio.playUI('click');
    }));
    body.querySelectorAll('[data-inpside]').forEach((inp) => inp.addEventListener('change', () => {
      this.skirmishPreset = 0;
      this._setClassCount(inp.dataset.inpside, inp.dataset.inpcls, inp.value);
    }));
    body.querySelectorAll('[data-docside]').forEach((sel) => sel.addEventListener('change', () => {
      if (sel.dataset.docside === 'ally') this.skirmishAllyDoctrine = sel.value;
      else this.skirmishEnemyDoctrine = sel.value;
      this.audio.playUI('click');
    }));
    body.querySelectorAll('[data-randside]').forEach((btn) => btn.addEventListener('click', () => {
      const side = btn.dataset.randside;
      const curTotal = sumCounts(side === 'ally' ? this.skAllyCounts : this.skEnemyCounts);
      const target = Math.max(6, Math.min(MAX_PER_SIDE, curTotal || this.skirmishPreset || 50));
      if (side === 'ally') this.skAllyCounts = randomizeCounts(target);
      else this.skEnemyCounts = randomizeCounts(target);
      this.audio.playUI('confirm');
      this._renderSkirmishBuilder();
    }));
    body.querySelectorAll('[data-clrside]').forEach((btn) => btn.addEventListener('click', () => {
      if (btn.dataset.clrside === 'ally') this.skAllyCounts = makeEmptyCounts();
      else this.skEnemyCounts = makeEmptyCounts();
      this.audio.playUI('click');
      this._renderSkirmishBuilder();
    }));
  }

  _showResult({ eyebrow, title, copy, stats, buttonLabel, onClose }) {
    document.getElementById('res-eyebrow').textContent = eyebrow;
    document.getElementById('res-title').textContent = title;
    document.getElementById('res-copy').textContent = copy;
    document.getElementById('res-stats').innerHTML = (stats || [])
      .map((st) => `<div class="tel-cell"><span>${st.label}</span><strong>${st.value}</strong></div>`)
      .join('');
    document.getElementById('btn-res-continue').textContent = buttonLabel || 'CONTINUE';
    this.resultCallback = onClose || null;
    document.getElementById('view-result').classList.remove('hidden');
  }

  _toast(msg) {
    const area = document.getElementById('toast-area');
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    area.appendChild(el);
    setTimeout(() => el.remove(), 3400);
  }

  _loop(now) {
    const dt = Math.min(0.05, (now - this._lastTime) / 1000);
    this._lastTime = now;
    try {
      const st = this._activeState();
      if (this.mode === 'starmap' && this.state) {
        this.starmap.update(dt, this.state);
        this.starmap.render(this.state, { dimension: this.starmapViewDim });
      } else if (this.mode === 'system') {
        this.system.update(dt, st);
        this.system.render(st);
      } else if (this.mode === 'skirmish') {
        this.system.update(dt, st);
        this.system.render(st);
      } else if (this.mode === 'orbit' && this.state) {
        this.system.render(this.state);
        this.orbitPreview.render(dt);
      } else if (this.mode === 'lander') {
        this.lander.update(dt);
        this.lander.render();
      } else if (['fleet', 'codex'].includes(this.mode)) {
        this.renderer.drawBackground(0, 0, now * 0.001, 0, [0.85, 0.94, 1.05]);
        this.renderer.clearFX();
      }
    } catch (err) {
      console.error('Frame error:', err);
    }
    this.input.endFrame();
    requestAnimationFrame((t) => this._loop(t));
  }
}

window.__game = new GameApp();
