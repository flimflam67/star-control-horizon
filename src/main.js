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
import { PLANET_ARCHETYPES, RELICS } from './data/galaxy.js';
import { CODEX_LORE } from './data/story.js';
import {
  createInitialGameState,
  createFleetShip,
  advanceCampaignDays,
  addLogEntry,
  evaluateMissions,
  getSystemById,
  calcJumpCost,
} from './game/GameState.js';
import { CombatEngine } from './game/CombatEngine.js';
import { StarmapEngine } from './game/StarmapRenderer.js';
import { SystemEngine } from './game/SystemEngine.js';
import { LanderEngine } from './game/LanderEngine.js';
import { OrbitPlanetPreview } from './ui/OrbitPlanetPreview.js';
import { DialogueUI } from './ui/DialogueUI.js';
import { FleetDockUI } from './ui/FleetDockUI.js';

const SETTINGS_KEY = 'schorizon_settings_v1';

class GameApp {
  constructor() {
    this.glCanvas = document.getElementById('gl-canvas');
    this.fxCanvas = document.getElementById('fx-canvas');
    this.audio = new AudioEngine();
    this.input = new InputManager();
    this.renderer = new WebGLRenderer(this.glCanvas, this.fxCanvas);

    this.settings = this._loadSettings();
    this.audio.setVolume(this.settings.master, this.settings.music, this.settings.sfx);

    this.combat = new CombatEngine(this.renderer, this.audio, this.input);
    this.starmap = new StarmapEngine(this.renderer, this.audio);
    this.system = new SystemEngine(this.renderer, this.audio, this.input);
    this.lander = new LanderEngine(this.renderer, this.audio, this.input);
    this.orbitPreview = new OrbitPlanetPreview(document.getElementById('orbit-planet-canvas'));

    this.state = null;
    this.mode = 'title';
    this.prevMode = 'starmap';
    this.activePlanet = null;
    this.resultCallback = null;

    this.skirmishMode = 'fleet';
    this.skAllies = ['flagship', 'earthling', 'chmmr'];
    this.skEnemies = ['urquan', 'kohrah'];

    this.dialogue = new DialogueUI(
      this.audio,
      (fx) => this._applyDialogueEffects(fx),
      (choice) => this._handleDialogueAction(choice)
    );
    this.dock = new FleetDockUI(this.renderer, this.audio, (closed) => {
      this._updateTopbar();
      if (closed) this._enterMode(this.prevMode === 'fleet' ? 'system' : this.prevMode);
    });

    this.combat.onHudUpdate = (hud) => this._renderCombatHUD(hud);
    this.lander.onHudUpdate = (hud) => this._renderLanderHUD(hud);

    const heroBg = document.getElementById('title-hero-bg');
    if (heroBg) heroBg.style.backgroundImage = "url('./assets/hero_title_bg.webp')";
    this._lastTime = performance.now();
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

  _loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) return { master: 0.65, music: 0.34, sfx: 0.72, difficulty: 'tactical', shake: true, mouseAim: true, dmgNumbers: true, ...JSON.parse(raw) };
    } catch { /* ignore */ }
    return { master: 0.65, music: 0.34, sfx: 0.72, difficulty: 'tactical', shake: true, mouseAim: true, dmgNumbers: true };
  }

  _saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings)); } catch { /* ignore */ }
    this.audio.setVolume(this.settings.master, this.settings.music, this.settings.sfx);
    this.combat.settings = { ...this.settings };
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

  _bindEvents() {
    window.addEventListener('resize', () => this.renderer.resize());
    window.addEventListener('contextmenu', (e) => { if (this.mode === 'combat') e.preventDefault(); });
    window.addEventListener('wheel', (e) => { if (this.mode === 'combat') this.combat.adjustZoom(e.deltaY); }, { passive: true });

    const unlockOnce = () => {
      this.audio.unlock();
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce);
    window.addEventListener('keydown', unlockOnce);

    document.getElementById('btn-new-campaign').addEventListener('click', () => { this.audio.unlock(); this.audio.playUI('confirm'); this.startNewCampaign(); });
    document.getElementById('btn-continue').addEventListener('click', () => { this.audio.unlock(); this.audio.playUI('confirm'); this.continueCampaign(); });
    document.getElementById('btn-open-skirmish').addEventListener('click', () => { this.audio.unlock(); this.audio.playUI('confirm'); this.openSkirmish(); });

    const openOpts = () => { this.audio.unlock(); this.audio.playUI('click'); this._syncSettingsUI(); document.getElementById('view-settings').classList.remove('hidden'); };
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
      if (!this.state || this.mode === 'combat') return;
      this.audio.playUI('click'); this.starmap.selectedSystemId = this.state.currentSystemId; this._enterMode('starmap');
    });
    document.getElementById('nav-system').addEventListener('click', () => {
      if (!this.state || this.mode === 'combat') return;
      this.audio.playUI('click'); this._enterSystem(this.state.currentSystemId);
    });
    document.getElementById('nav-fleet').addEventListener('click', () => {
      if (!this.state || this.mode === 'combat') return;
      this.audio.playUI('click'); this.prevMode = this.mode; this._enterMode('fleet');
      this.dock.open(this.state, this.state.currentSystemId === 'sol' || this.state.currentSystemId === 'deneb', 'roster');
    });
    document.getElementById('nav-codex').addEventListener('click', () => {
      if (!this.state || this.mode === 'combat') return;
      this.audio.playUI('click'); this.prevMode = this.mode; this._openCodex();
    });

    document.getElementById('btn-jump-system').addEventListener('click', () => {
      const targetId = this.starmap.selectedSystemId;
      const res = this.starmap.startJump(this.state, targetId, (toSys, cost, interceptPatrol) => {
        this.state.fuel -= cost.fuel;
        advanceCampaignDays(this.state, cost.days);
        this.state.currentSystemId = toSys.id;
        this.state.currentSystemName = toSys.name;
        addLogEntry(this.state, `Jumped to ${toSys.name}${cost.isQuasiSpace ? ' via QuasiSpace' : ''} (${cost.fuel} fuel, ${cost.days}d).`);
        SaveManager.save('auto', this.state);

        if (this.state.kohrahThreat >= 100) {
          this._showResult({
            eyebrow: 'GALACTIC EXTINCTION', title: 'THE ETERNAL DOCTRINE FALLS',
            copy: 'The Kohr-Ah purge swept past Rigel and consumed Sol before the coalition could unite. Humanity’s signal has gone dark.',
            stats: [{ label: 'DATE', value: this.state.dateString }, { label: 'ALLIES', value: this.state.allies.length }, { label: 'KILLS', value: this.state.shipsDestroyed }],
            buttonLabel: 'RETURN TO TITLE', onClose: () => this._enterMode('title'),
          });
          return;
        }
        if (interceptPatrol) {
          this._handlePatrolIntercept(interceptPatrol, toSys);
          return;
        }
        this._toast(`ARRIVED IN ${toSys.name.toUpperCase()}`);
        this._enterSystem(toSys.id);
      });
      if (res?.error) this._toast(res.error);
    });

    document.getElementById('btn-emergency-tow').addEventListener('click', () => {
      if (!this.state) return;
      advanceCampaignDays(this.state, 7);
      this.state.ru = Math.max(0, this.state.ru - 120);
      this.state.fuel = Math.max(this.state.fuel, 45);
      this.state.currentSystemId = 'sol';
      this.state.currentSystemName = 'Sol';
      this.starmap.selectedSystemId = 'sol';
      SaveManager.save('auto', this.state);
      this._toast('EMERGENCY TOW COMPLETE · ARRIVED IN SOL');
      this._enterSystem('sol');
    });

    document.getElementById('btn-enter-current').addEventListener('click', () => { this.audio.playUI('confirm'); this._enterSystem(this.state.currentSystemId); });

    this.fxCanvas.addEventListener('mousemove', (e) => {
      if (this.mode === 'starmap') {
        const hit = this.starmap.pickSystem(e.clientX, e.clientY);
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
        const hit = this.starmap.pickSystem(e.clientX, e.clientY);
        if (hit) { this.starmap.selectedSystemId = hit.id; this.audio.playUI('click'); this._renderStarmapInspector(); }
      } else if (this.mode === 'system') {
        this.system.handleClick(e.clientX, e.clientY, this.state);
      } else if (this.mode === 'combat') {
        this.combat.handleCanvasClick(e.clientX, e.clientY);
      }
    });

    document.getElementById('btn-orbit-back').addEventListener('click', () => { this.audio.playUI('click'); this._enterMode('system'); });
    document.getElementById('btn-lander-extract').addEventListener('click', () => this.lander.extractNow());
    document.getElementById('btn-cb-pause').addEventListener('click', () => this.combat.togglePause());

    document.querySelectorAll('.order-btn[data-order]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const order = btn.dataset.order;
        if (order === 'RETREAT') this.combat.requestRetreat();
        else this.combat.setOrder(order);
        this._syncOrderBtns(order);
      });
    });

    document.getElementById('btn-codex-close').addEventListener('click', () => { this.audio.playUI('click'); this._enterMode(this.prevMode === 'codex' ? 'starmap' : this.prevMode); });

    document.getElementById('btn-sk-close').addEventListener('click', () => { this.audio.playUI('click'); this._enterMode('title'); });
    document.getElementById('sk-mode-fleet').addEventListener('click', () => { this.skirmishMode = 'fleet'; this.audio.playUI('click'); this._renderSkirmishBuilder(); });
    document.getElementById('sk-mode-duel').addEventListener('click', () => {
      this.skirmishMode = 'duel';
      if (this.skAllies.length > 1) this.skAllies = [this.skAllies[0]];
      if (this.skEnemies.length > 1) this.skEnemies = [this.skEnemies[0]];
      this.audio.playUI('click'); this._renderSkirmishBuilder();
    });
    document.getElementById('btn-launch-skirmish').addEventListener('click', () => {
      this.audio.playUI('confirm');
      const allies = this.skAllies.map((cid, i) => createFleetShip(cid, { uid: `sk_a_${i}`, name: cid === 'flagship' ? 'INS Horizon' : `${SHIP_CLASSES[cid].name} ${i + 1}` }));
      this._launchCombat({ allyFleet: allies, enemyFleet: [...this.skEnemies], mode: this.skirmishMode, isSkirmish: true, enemyLabel: 'SKIRMISH HOSTILES' });
    });

    document.getElementById('btn-res-continue').addEventListener('click', () => {
      this.audio.playUI('confirm');
      document.getElementById('view-result').classList.add('hidden');
      document.getElementById('res-extra-actions').innerHTML = '';
      if (this.resultCallback) { const cb = this.resultCallback; this.resultCallback = null; cb(); }
    });
  }

  _handlePatrolIntercept(patrol, toSys) {
    const f = FACTIONS[patrol.faction] || FACTIONS.urquan;
    const extra = document.getElementById('res-extra-actions');
    extra.innerHTML = '';
    const bEvade = document.createElement('button');
    bEvade.className = 'btn btn-secondary btn-sm';
    bEvade.textContent = 'EVADE (-12 FUEL)';
    bEvade.disabled = this.state.fuel < 12;
    bEvade.onclick = () => {
      this.state.fuel -= 12;
      document.getElementById('view-result').classList.add('hidden'); extra.innerHTML = '';
      this._toast('EVADED PATROL IN HYPERSPACE');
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
      eyebrow: 'HYPERSPACE INTERCEPTION',
      title: `${f.shortName} PATROL`,
      copy: `A wandering ${f.name} picket locked onto your warp wake en route to ${toSys.name}. Evade, bribe, or engage immediately.`,
      stats: [{ label: 'HOSTILES', value: patrol.fleet.length }, { label: 'FUEL', value: Math.round(this.state.fuel) }, { label: 'RU', value: this.state.ru }],
      buttonLabel: 'ENGAGE FLEET',
      onClose: () => {
        this._launchCampaignCombat(patrol.fleet, `${f.shortName} PATROL`, false, () => this._enterSystem(toSys.id));
      },
    });
  }

  _checkContinueButton() {
    document.getElementById('btn-continue').classList.toggle('hidden', !SaveManager.load('auto'));
  }

  startNewCampaign() {
    this.state = createInitialGameState();
    SaveManager.save('auto', this.state);
    this._enterSystem('sol');
    this._openDialogue('hayes');
  }

  continueCampaign() {
    const saved = SaveManager.load('auto');
    if (!saved) { this.startNewCampaign(); return; }
    this.state = saved;
    this.starmap.selectedSystemId = this.state.currentSystemId;
    this._enterMode('starmap');
    this._toast(`LOADED ${this.state.currentSystemName.toUpperCase()} · ${this.state.dateString}`);
  }

  openSkirmish() { this._enterMode('skirmish'); this._renderSkirmishBuilder(); }

  _enterMode(mode) {
    this.mode = mode;
    const hide = (id, cond) => document.getElementById(id).classList.toggle('hidden', cond);
    document.getElementById('view-title').classList.toggle('active', mode === 'title');
    hide('view-title', mode !== 'title');
    hide('campaign-topbar', !['starmap', 'system', 'orbit', 'lander', 'fleet', 'codex'].includes(mode));
    hide('starmap-inspector', mode !== 'starmap');
    hide('system-footer', mode !== 'system');
    hide('view-orbit', mode !== 'orbit');
    hide('lander-hud', mode !== 'lander');
    hide('combat-hud', mode !== 'combat');
    hide('view-fleet', mode !== 'fleet');
    hide('view-codex', mode !== 'codex');
    hide('view-skirmish', mode !== 'skirmish');
    if (mode !== 'dialogue') this.dialogue.close();

    document.getElementById('nav-starmap').classList.toggle('active', mode === 'starmap');
    document.getElementById('nav-system').classList.toggle('active', ['system', 'orbit', 'lander'].includes(mode));
    document.getElementById('nav-fleet').classList.toggle('active', mode === 'fleet');
    document.getElementById('nav-codex').classList.toggle('active', mode === 'codex');

    if (mode === 'title') { this.audio.setMood('title'); this._checkContinueButton(); }
    else if (mode === 'starmap') { this.audio.setMood('starmap'); this._updateTopbar(); this._renderStarmapInspector(); }
    else if (mode === 'system') { this.audio.setMood('system'); this._updateTopbar(); this._renderSystemFooter(); }
    else if (mode === 'combat') this._syncOrderBtns('ENGAGE');
  }

  _enterSystem(sysId) {
    this._enterMode('system');
    this.system.enter(
      sysId,
      (planet) => this._openOrbit(planet),
      (ambushSys) => {
        const leadClass = ambushSys.garrison?.[0];
        const leadFactionId = leadClass ? SHIP_CLASSES[leadClass]?.faction : ambushSys.faction;
        const f = FACTIONS[leadFactionId] || FACTIONS[ambushSys.faction] || FACTIONS.neutral;
        this._toast(`HOSTILE ${f.shortName} PICKET INTERCEPTING!`);
        setTimeout(() => {
          if (this.mode !== 'system') return;
          this._launchCampaignCombat(ambushSys.garrison, `${f.shortName} GARRISON`, false, () => {
            this.state.clearedGarrisons[ambushSys.id] = true; SaveManager.save('auto', this.state); this._enterMode('system');
          });
        }, 420);
      },
      (wreckSys) => {
        this.state.salvagedWrecks = this.state.salvagedWrecks || {};
        this.state.salvagedWrecks[wreckSys.id] = true;
        const ruGain = 140 + wreckSys.planets.length * 45;
        this.state.ru += ruGain;
        this.state.fuel = Math.min(this.state.maxFuel, this.state.fuel + 18);
        addLogEntry(this.state, `Salvaged derelict wreck in ${wreckSys.name}: +${ruGain} RU, +18 Fuel.`);
        SaveManager.save('auto', this.state);
        this._updateTopbar();
        this._toast(`SALVAGED DERELICT: +${ruGain} RU · +18 FUEL`);
      }
    );
    this._renderSystemFooter();
  }

  _renderSystemFooter() {
    const sys = getSystemById(this.state.currentSystemId);
    document.getElementById('sys-footer-label').textContent = `${sys.name.toUpperCase()} · ${sys.spectral} · Click a world or derelict to interact`;
    const wrap = document.getElementById('sys-quick-btns'); wrap.innerHTML = '';
    for (const p of sys.planets) {
      const btn = document.createElement('button'); btn.className = 'btn btn-ghost btn-sm';
      const hasRelic = p.relicId && !this.state.relics.includes(p.relicId);
      btn.textContent = p.hasStarbase ? `STARBASE (${p.name})` : hasRelic ? `★ ${p.name}` : p.name;
      btn.addEventListener('click', () => { this.audio.playUI('click'); this._openOrbit(p); });
      wrap.appendChild(btn);
    }
  }

  _openOrbit(planet) {
    this.activePlanet = planet; this.orbitPreview.setPlanet(planet); this._enterMode('orbit');
    const arch = PLANET_ARCHETYPES[planet.type] || PLANET_ARCHETYPES.barren;
    const remaining = Math.max(0, (planet.ruValue || 0) - (this.state.planetMined[planet.id] || 0));
    const hasRelic = planet.relicId && !this.state.relics.includes(planet.relicId);

    document.getElementById('orbit-type-badge').textContent = `${arch.label.toUpperCase()} · ${arch.gravity}`;
    document.getElementById('orbit-name').textContent = planet.name.toUpperCase();
    document.getElementById('orbit-summary').textContent = hasRelic ? `Precursor energy spike locked on ${planet.name}. Deploy lander to retrieve artifact.` : planet.minerals;
    document.getElementById('orbit-grid').innerHTML = `
      <div class="tel-cell"><span>TEMP</span><strong>${arch.tempK} K</strong></div>
      <div class="tel-cell"><span>HAZARD</span><strong>${arch.hazard}</strong></div>
      <div class="tel-cell"><span>REMAINING RU</span><strong class="amber">${remaining} RU</strong></div>
      <div class="tel-cell"><span>RELIC SCAN</span><strong class="${hasRelic ? 'cyan' : ''}">${hasRelic ? 'DETECTED' : 'NONE'}</strong></div>`;

    const acts = document.getElementById('orbit-actions'); acts.innerHTML = '';
    if (planet.hasStarbase) {
      const b1 = document.createElement('button'); b1.className = 'btn btn-primary btn-block'; b1.textContent = 'DOCK AT EARTH DRYDOCK & REFIT';
      b1.onclick = () => { this.audio.playUI('confirm'); this.prevMode = 'orbit'; this._enterMode('fleet'); this.dock.open(this.state, true, 'roster'); };
      const b2 = document.createElement('button'); b2.className = 'btn btn-secondary btn-block'; b2.textContent = 'HAIL ADMIRAL HAYES';
      b2.onclick = () => { this.audio.playUI('confirm'); this._openDialogue('hayes'); };
      acts.append(b1, b2);
    }
    if (planet.contactId) {
      const bc = document.createElement('button'); bc.className = planet.isBoss ? 'btn btn-danger btn-block' : 'btn btn-primary btn-block';
      bc.textContent = planet.isBoss ? 'APPROACH SA-MATRA CITADEL' : `OPEN COMMS: ${planet.contactId.toUpperCase()}`;
      bc.onclick = () => { this.audio.playUI('confirm'); this._openDialogue(planet.contactId); };
      acts.appendChild(bc);
    }
    if (!arch.unlandable && (remaining > 0 || hasRelic || ['terran', 'ice', 'volcanic'].includes(planet.type))) {
      const bl = document.createElement('button'); bl.className = 'btn btn-primary btn-block';
      bl.textContent = hasRelic ? 'DEPLOY LANDER (RELIC + BIO + ORE)' : `DEPLOY MINING & BIO LANDER (${remaining} RU)`;
      bl.onclick = () => { this.audio.playUI('confirm'); this._enterMode('lander'); this.lander.start(planet, this.state, (res) => this._onLanderExtract(res)); };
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
      extra = ` Recovered Precursor artifact: ${RELICS[res.relicId].name}!`;
      addLogEntry(this.state, `Recovered relic: ${RELICS[res.relicId].name}.`);
    }
    evaluateMissions(this.state); SaveManager.save('auto', this.state); this._updateTopbar();
    this._showResult({
      eyebrow: 'SURFACE EXTRACTION COMPLETE',
      title: res.relicId ? 'ARTIFACT RECOVERED' : 'CARGO SECURED',
      copy: `Lander returned to orbit.${extra}${res.bio > 0 ? ' Sell bio-specimens to the Melnorme Trader at Deneb!' : ''}`,
      stats: [{ label: 'ORE', value: `+${res.ru} RU` }, { label: 'BIO-DATA', value: `+${res.bio || 0}` }, { label: 'HULL', value: `${Math.max(0, 100 - res.hullLost)}%` }],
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
    if (hud.relicFound) { rel.textContent = `RELIC: ${hud.relicFound}`; rel.classList.remove('hidden'); } else rel.classList.add('hidden');
  }

  _openDialogue(characterId) { this._enterMode('dialogue'); this.dialogue.open(characterId, this.state); }

  _applyDialogueEffects(fx) {
    const s = this.state;
    if (fx.flag) s.flags[fx.flag] = true;
    if (fx.ru) s.ru = Math.max(0, s.ru + fx.ru);
    if (fx.fuel) s.fuel = Math.min(s.maxFuel, s.fuel + fx.fuel);
    if (fx.sellBio && s.bioData > 0) {
      s.ru += s.bioData * 220;
      this._toast(`SOLD ${s.bioData} BIO-DATA FOR ${s.bioData * 220} RU`);
      s.bioData = 0;
    }
    if (fx.ally && !s.allies.includes(fx.ally)) {
      s.allies.push(fx.ally); addLogEntry(s, `${FACTIONS[fx.ally].name} pledged forces to the Alliance!`);
      this._toast(`${FACTIONS[fx.ally].name.toUpperCase()} ALLIED!`);
    }
    if (fx.addShip && s.fleet.length < 12) s.fleet.push(createFleetShip(fx.addShip, { active: s.fleet.filter((x) => x.active).length < 6 }));
    if (fx.addShip2 && s.fleet.length < 12) s.fleet.push(createFleetShip(fx.addShip2, { active: s.fleet.filter((x) => x.active).length < 6 }));
    if (fx.attitude) for (const [k, v] of Object.entries(fx.attitude)) s.attitudes[k] = (s.attitudes[k] || 0) + v;
    evaluateMissions(s); SaveManager.save('auto', s); this._updateTopbar();
  }

  _handleDialogueAction(choice) {
    if (choice.action === 'open_starbase') {
      this.prevMode = 'system'; this._enterMode('fleet');
      this.dock.open(this.state, true, 'roster');
    } else if (choice.action === 'combat') {
      this._launchCampaignCombat(choice.enemyFleet || ['urquan'], choice.isFinalBoss ? 'KOHR-AH SA-MATRA' : 'HOSTILE SQUADRON', !!choice.isFinalBoss, (res) => {
        if (res.outcome === 'victory' && choice.onWinFlag) this.state.flags[choice.onWinFlag] = true;
        this._enterMode('system');
      });
    } else this._enterMode('system');
  }

  _launchCampaignCombat(enemyFleet, enemyLabel, isFinalBoss, afterCb) {
    let activeAllies = this.state.fleet.filter((x) => x.active);
    if (activeAllies.length === 0) activeAllies = [this.state.fleet[0]];
    const sys = getSystemById(this.state.currentSystemId);
    const p0 = sys.planets[0];
    const arch = p0 ? PLANET_ARCHETYPES[p0.type] : PLANET_ARCHETYPES.terran;

    this._launchCombat({
      allyFleet: activeAllies,
      enemyFleet,
      flagshipModules: this.state.flagshipModules,
      mode: 'fleet',
      isSkirmish: false,
      isFinalBoss,
      starTint: sys.starColor,
      coalitionAllies: this.state.allies.filter((id) => SHIP_CLASSES[id]),
      planetConfig: {
        x: 0, y: 0, radius: 138, gravity: 220000, kind: arch.planetKind,
        baseColor: arch.baseColor, landColor: arch.landColor, atmoColor: arch.atmoColor, rings: !!p0?.rings,
      },
      enemyLabel,
      onDone: (res) => {
        if (res.outcome === 'defeat') {
          this._showResult({
            eyebrow: 'FLEET LOST', title: 'DEFEAT IN ORBIT', copy: 'Your strike squadron was destroyed. Reload your autosave or return to title.',
            stats: [{ label: 'ENEMIES LOST', value: res.kills }, { label: 'DATE', value: this.state.dateString }, { label: 'ALLIES', value: this.state.allies.length }],
            buttonLabel: 'RELOAD AUTOSAVE', onClose: () => this.continueCampaign(),
          });
          return;
        }
        const survMap = new Map(res.survivors.map((x) => [x.uid, x]));
        this.state.fleet = this.state.fleet.filter((sh) => {
          if (res.destroyedUids.includes(sh.uid) && !sh.isFlagship) return false;
          const up = survMap.get(sh.uid);
          if (up) { sh.hull = Math.max(12, up.hull); sh.crew = Math.max(1, up.crew); sh.xp = up.xp; sh.kills = up.kills; }
          else if (sh.isFlagship && res.destroyedUids.includes(sh.uid)) sh.hull = Math.round(sh.maxHull * 0.25);
          return true;
        });
        this.state.ru += res.salvageRU; this.state.shipsDestroyed += res.kills;
        if (res.outcome === 'victory') this.state.battlesWon++;
        if (isFinalBoss && res.outcome === 'victory') {
          this.state.flags.samatra_destroyed = true; evaluateMissions(this.state); SaveManager.save('auto', this.state);
          this._showVictoryEpilogue();
          return;
        }
        SaveManager.save('auto', this.state); this._updateTopbar();
        this._showResult({
          eyebrow: res.outcome === 'victory' ? 'ENGAGEMENT VICTORY' : 'TACTICAL DISENGAGEMENT',
          title: res.outcome === 'victory' ? 'SECTOR CLEARED' : 'RETREATED TO SAFE SPACE',
          copy: res.outcome === 'victory' ? 'Hostile squadron neutralized. Salvage crews recovered hull alloys.' : 'Remaining ships jumped clear of weapon range.',
          stats: [{ label: 'DESTROYED', value: res.kills }, { label: 'SALVAGE RU', value: `+${res.salvageRU}` }, { label: 'FLEET LEFT', value: this.state.fleet.length }],
          buttonLabel: 'CONTINUE', onClose: () => afterCb(res),
        });
      },
    });
  }

  _showVictoryEpilogue() {
    const slides = [
      {
        eyebrow: 'CAMPAIGN VICTORY · 1 / 3',
        title: 'SA-MATRA SHATTERED',
        copy: 'With the Precursor battle-station reduced to glowing iron dust above Rigel, Earth’s crimson Slave Shield collapses in a silent veil of blue-white sparks. For the first time in twenty years, humanity looks up into open stars.',
      },
      {
        eyebrow: 'COALITION FATE · 2 / 3',
        title: `${this.state.allies.length} FREE SPECIES RISING`,
        copy: this.state.allies.length > 0
          ? `Allied fleets of the ${this.state.allies.map((a) => FACTIONS[a]?.name || a).join(', ')} stand shoulder-to-shoulder across Sol and Chenjesu Prime, establishing the Second Alliance of Free Stars.`
          : 'Humanity stood alone against the Eternal Doctrine — and prevailed. Alien enclaves across the Spur now transmit cautious offers of trade and alliance.',
      },
      {
        eyebrow: 'EPILOGUE · 3 / 3',
        title: 'INS HORIZON',
        copy: `Returned home to Earth Orbital Drydock on ${this.state.dateString}. Precursor mysteries still wait beyond Orion Spur — yet tonight, Sol sleeps free.`,
      },
    ];
    const showSlide = (i) => {
      const sl = slides[i];
      this._showResult({
        eyebrow: sl.eyebrow, title: sl.title, copy: sl.copy,
        stats: [{ label: 'ALLIES', value: this.state.allies.length }, { label: 'BATTLES', value: this.state.battlesWon }, { label: 'RELICS', value: `${this.state.relics.length}/5` }],
        buttonLabel: i < slides.length - 1 ? 'NEXT CHAPTER' : 'RETURN TO TITLE',
        onClose: () => { if (i < slides.length - 1) showSlide(i + 1); else this._enterMode('title'); },
      });
    };
    showSlide(0);
  }

  _launchCombat({ allyFleet, enemyFleet, flagshipModules, mode, isSkirmish, isFinalBoss = false, starTint = null, planetConfig = null, coalitionAllies = [], enemyLabel, onDone }) {
    this._enterMode('combat');
    this.combat.start({
      allyFleet, enemyFleet, flagshipModules, mode, isSkirmish, isFinalBoss, starTint, planetConfig, coalitionAllies, enemyLabel, settings: this.settings,
      onComplete: (res) => {
        if (isSkirmish) {
          this._showResult({
            eyebrow: 'SIMULATION COMPLETE', title: res.outcome === 'victory' ? 'VICTORY' : res.outcome === 'retreat' ? 'WITHDRAWN' : 'DEFEAT',
            copy: `Skirmish simulation concluded. Enemy ships neutralized: ${res.kills}.`,
            stats: [{ label: 'MODE', value: mode.toUpperCase() }, { label: 'KILLS', value: res.kills }, { label: 'SURVIVORS', value: res.survivors.length }],
            buttonLabel: 'BACK TO BUILDER', onClose: () => this.openSkirmish(),
          });
        } else if (onDone) onDone(res);
      },
    });
  }

  _syncOrderBtns(order) {
    document.querySelectorAll('.order-btn[data-order]').forEach((b) => b.classList.toggle('active', b.dataset.order === order));
  }

  _renderCombatHUD(hud) {
    document.getElementById('cb-enemy-label').textContent = hud.enemyLabel;
    document.getElementById('cb-enemy-count').textContent = hud.enemyAlive;
    document.getElementById('cb-ally-res').textContent = hud.allyReserves;
    document.getElementById('btn-cb-pause').textContent = hud.paused ? 'P RESUME' : 'P PAUSE';
    this._syncOrderBtns(hud.order);

    const bw = document.getElementById('cb-boss-wrap');
    if (hud.boss) {
      bw.classList.remove('hidden');
      document.getElementById('cb-boss-title').textContent = hud.boss.pylons > 0
        ? `SA-MATRA CITADEL (${hud.boss.pylons} PYLONS SHIELDING)`
        : 'SA-MATRA CITADEL — SHIELDS DROPPED';
      document.getElementById('cb-boss-fill').style.width = `${(hud.boss.hull / hud.boss.maxHull) * 100}%`;
    } else bw.classList.add('hidden');

    if (hud.player) {
      document.getElementById('cb-ship-name').textContent = hud.player.name.toUpperCase();
      document.getElementById('cb-ship-class').textContent = hud.player.className;
      document.getElementById('cb-hull-fill').style.width = `${Math.max(0, (hud.player.hull / hud.player.maxHull) * 100)}%`;
      document.getElementById('cb-hull-val').textContent = hud.player.hull;
      document.getElementById('cb-en-fill').style.width = `${Math.max(0, (hud.player.energy / hud.player.maxEnergy) * 100)}%`;
      document.getElementById('cb-en-val').textContent = hud.player.energy;
      document.getElementById('cb-wpn-1').textContent = hud.player.primaryName;
      document.getElementById('cb-wpn-2').textContent = hud.player.specialName;
    }

    const strip = document.getElementById('cb-squad-strip');
    const wantedIds = hud.allies.map((a) => a.uid).join('|');
    if (strip.dataset.ids !== wantedIds) {
      strip.innerHTML = ''; strip.dataset.ids = wantedIds;
      hud.allies.forEach((a, idx) => {
        const card = document.createElement('button'); card.type = 'button'; card.dataset.uid = a.uid; card.className = 'sq-card';
        const url = this.renderer.getShipPreviewUrl(a.classId);
        const shortName = a.name.replace('Earthling Cruiser', 'Cruiser').replace('Yehat Terminator', 'Yehat').replace('Chenjesu Broodhome', 'Broodhome').replace('Spathi Eluder', 'Eluder').replace('Chmmr Avatar', 'Chmmr').replace('Melnorme Trader', 'Melnorme');
        card.innerHTML = `${url ? `<img src="${url}" alt="${a.classId}" />` : ''}<div class="sq-nm">[${idx + 1}] ${shortName}</div><div class="bar-track"><div class="bar-fill cyan" style="width:${a.hullPct}%"></div></div>`;
        card.addEventListener('click', () => this.combat.selectShipByIndex(idx));
        strip.appendChild(card);
      });
    }
    hud.allies.forEach((a) => {
      const card = strip.querySelector(`[data-uid="${a.uid}"]`);
      if (!card) return;
      card.classList.toggle('active', a.active); card.classList.toggle('dead', !a.alive);
      const fill = card.querySelector('.bar-fill');
      if (fill) { fill.style.width = `${a.hullPct}%`; fill.className = `bar-fill ${a.hullPct < 40 ? 'crimson' : 'cyan'}`; }
    });
  }

  _renderStarmapInspector() {
    if (!this.state) return;
    const cur = getSystemById(this.state.currentSystemId);
    const sel = getSystemById(this.starmap.selectedSystemId);
    const f = FACTIONS[sel.faction] || FACTIONS.human;
    const cost = calcJumpCost(cur, sel, this.state);

    document.getElementById('sm-spectral').textContent = `${sel.spectral} STAR SYSTEM`;
    document.getElementById('sm-name').textContent = sel.name.toUpperCase();
    const ft = document.getElementById('sm-faction'); ft.textContent = f.name.toUpperCase(); ft.style.color = f.color;
    document.getElementById('sm-desc').textContent = sel.desc;

    const relicNames = sel.planets.filter((p) => p.relicId && !this.state.relics.includes(p.relicId)).map((p) => RELICS[p.relicId].shortName);
    const hasGarr = sel.garrison && !this.state.clearedGarrisons[sel.id];
    document.getElementById('sm-details').innerHTML = `
      <div class="stat-row"><span>PLANETS</span><strong>${sel.planets.length}</strong></div>
      <div class="stat-row"><span>DISTANCE</span><strong>${sel.id === cur.id ? 'CURRENT' : `${Math.round(cost.dist)} LY`}</strong></div>
      <div class="stat-row"><span>JUMP FUEL</span><strong class="${this.state.fuel >= cost.fuel ? 'cyan' : 'crimson'}">${sel.id === cur.id ? '0 t' : `${cost.fuel} t${cost.isQuasiSpace ? ' (LANE)' : ''}`}</strong></div>
      <div class="stat-row"><span>TRANSIT</span><strong>${sel.id === cur.id ? '—' : `${cost.days} days`}</strong></div>
      <div class="stat-row"><span>ANOMALY</span><strong class="${relicNames.length ? 'cyan' : ''}">${relicNames.length ? relicNames.join(', ') : 'NONE'}</strong></div>
      <div class="stat-row"><span>THREAT</span><strong class="${hasGarr ? 'crimson' : 'emerald'}">${hasGarr ? `${sel.garrison.length} HOSTILES` : 'CLEAR'}</strong></div>`;

    const jb = document.getElementById('btn-jump-system');
    const eb = document.getElementById('btn-enter-current');
    const tow = document.getElementById('btn-emergency-tow');
    tow.classList.toggle('hidden', cur.id === 'sol' || this.state.fuel > 20);
    if (sel.id === cur.id) { jb.classList.add('hidden'); eb.classList.remove('hidden'); }
    else {
      jb.classList.remove('hidden'); eb.classList.add('hidden');
      jb.disabled = this.state.fuel < cost.fuel;
      jb.textContent = this.state.fuel >= cost.fuel ? `ENGAGE HYPERDRIVE (-${cost.fuel} FUEL)` : 'INSUFFICIENT FUEL';
    }
  }

  _updateTopbar() {
    if (!this.state) return;
    document.getElementById('hud-date').textContent = this.state.dateString;
    document.getElementById('hud-system').textContent = this.state.currentSystemName.split('—')[0].trim().toUpperCase();
    document.getElementById('hud-ru').textContent = this.state.ru;
    document.getElementById('hud-fuel').textContent = `${Math.round(this.state.fuel)}/${this.state.maxFuel}`;
    document.getElementById('hud-fleet').textContent = this.state.fleet.length;
    document.getElementById('hud-threat-fill').style.width = `${Math.min(100, this.state.kohrahThreat)}%`;
  }

  _openCodex() {
    this._enterMode('codex'); const s = this.state; evaluateMissions(s);
    const body = document.getElementById('codex-body');
    const missionsHtml = s.missions.map((m) => `<div class="mission-item ${s.completedMissions[m.id] ? 'done' : ''}"><div style="display:flex; justify-content:space-between; font-size:15px; font-weight:700;"><span>${s.completedMissions[m.id] ? '✓ ' : ''}${m.title}</span><span class="mono-dim">${m.category}</span></div><div class="panel-copy" style="margin:3px 0 0; font-size:13px;">${m.summary}</div></div>`).join('');
    const relicsHtml = Object.values(RELICS).map((r) => { const got = s.relics.includes(r.id); return `<div class="tel-cell" style="opacity:${got ? 1 : 0.45}"><span class="${got ? 'cyan' : ''}">${got ? 'RECOVERED' : 'UNDISCOVERED'}</span><strong>${r.name}</strong><div class="mono-dim" style="margin-top:4px;">${r.desc}</div></div>`; }).join('');
    const loreHtml = CODEX_LORE.map((l) => `<div style="margin-bottom:12px;"><strong>${l.title}</strong><p class="panel-copy" style="margin:2px 0 0; font-size:13px;">${l.text}</p></div>`).join('');
    const slotsHtml = SaveManager.listSlots().map((sl) => `<div class="tel-cell" style="display:flex; justify-content:space-between; align-items:center;"><div><span>${sl.label}</span><strong>${sl.empty ? 'EMPTY' : `${sl.systemName} · ${sl.date}`}</strong></div><div style="display:flex; gap:6px;">${sl.id !== 'auto' ? `<button class="btn btn-primary btn-sm" data-save="${sl.id}">SAVE</button>` : ''}${!sl.empty ? `<button class="btn btn-secondary btn-sm" data-load="${sl.id}">LOAD</button>` : ''}</div></div>`).join('');
    body.innerHTML = `<div class="skirmish-grid"><div><h4 class="amber" style="margin:0 0 10px; font-family:var(--font-mono); font-size:11px; letter-spacing:0.14em;">ACTIVE DIRECTIVES</h4>${missionsHtml}<h4 class="amber" style="margin:18px 0 10px; font-family:var(--font-mono); font-size:11px; letter-spacing:0.14em;">SAVE SLOTS</h4><div style="display:flex; flex-direction:column; gap:8px;">${slotsHtml}</div></div><div><h4 class="amber" style="margin:0 0 10px; font-family:var(--font-mono); font-size:11px; letter-spacing:0.14em;">PRECURSOR RELICS (${s.relics.length}/5)</h4><div style="display:flex; flex-direction:column; gap:8px; margin-bottom:18px;">${relicsHtml}</div><h4 class="amber" style="margin:0 0 10px; font-family:var(--font-mono); font-size:11px; letter-spacing:0.14em;">GALACTIC CODEX</h4>${loreHtml}</div></div>`;
    body.querySelectorAll('[data-save]').forEach((btn) => btn.addEventListener('click', () => { SaveManager.save(btn.dataset.save, this.state); this.audio.playUI('confirm'); this._toast(`SAVED TO ${btn.dataset.save.toUpperCase()}`); this._openCodex(); }));
    body.querySelectorAll('[data-load]').forEach((btn) => btn.addEventListener('click', () => { const data = SaveManager.load(btn.dataset.load); if (data) { this.state = data; this.audio.playUI('confirm'); this._toast(`LOADED ${this.state.currentSystemName.toUpperCase()}`); this._enterMode('starmap'); } }));
  }

  _renderSkirmishBuilder() {
    document.getElementById('sk-mode-fleet').classList.toggle('active', this.skirmishMode === 'fleet');
    document.getElementById('sk-mode-duel').classList.toggle('active', this.skirmishMode === 'duel');
    const maxLen = this.skirmishMode === 'duel' ? 1 : 6;
    const tiles = (side) => SHIP_ORDER.map((id) => {
      const s = SHIP_CLASSES[id]; const url = this.renderer.getShipPreviewUrl(id);
      return `<button class="sk-ship-tile" data-addside="${side}" data-addclass="${id}">${url ? `<img src="${url}" alt="${s.name}" />` : ''}<div style="font-size:11.5px; font-weight:700;">${s.name}</div><div class="mono-dim">${s.pointValue} PT</div></button>`;
    }).join('');
    const chips = (arr, side) => arr.map((id, i) => `<button class="sk-chip" data-remside="${side}" data-remidx="${i}">${SHIP_CLASSES[id].name} ×</button>`).join('');
    document.getElementById('skirmish-body').innerHTML = `<div class="skirmish-grid"><div><strong class="cyan">ALLIED SQUADRON (${this.skAllies.length}/${maxLen})</strong><div class="sk-queue">${chips(this.skAllies, 'ally')}</div><div class="sk-pick-grid">${tiles('ally')}</div></div><div><strong class="crimson">HOSTILE SQUADRON (${this.skEnemies.length}/${maxLen})</strong><div class="sk-queue">${chips(this.skEnemies, 'enemy')}</div><div class="sk-pick-grid">${tiles('enemy')}</div></div></div>`;
    document.getElementById('sk-summary').textContent = `ALLIES: ${this.skAllies.length} vs HOSTILES: ${this.skEnemies.length} · ${this.skirmishMode.toUpperCase()} · 13 SHIP CLASSES`;
    const body = document.getElementById('skirmish-body');
    body.querySelectorAll('[data-addside]').forEach((btn) => btn.addEventListener('click', () => {
      const arr = btn.dataset.addside === 'ally' ? this.skAllies : this.skEnemies;
      if (this.skirmishMode === 'duel') arr[0] = btn.dataset.addclass;
      else if (arr.length < maxLen) arr.push(btn.dataset.addclass);
      this.audio.playUI('click'); this._renderSkirmishBuilder();
    }));
    body.querySelectorAll('[data-remside]').forEach((btn) => btn.addEventListener('click', () => {
      const arr = btn.dataset.remside === 'ally' ? this.skAllies : this.skEnemies;
      if (arr.length > 1) arr.splice(Number(btn.dataset.remidx), 1);
      this.audio.playUI('click'); this._renderSkirmishBuilder();
    }));
  }

  _showResult({ eyebrow, title, copy, stats, buttonLabel, onClose }) {
    document.getElementById('res-eyebrow').textContent = eyebrow;
    document.getElementById('res-title').textContent = title;
    document.getElementById('res-copy').textContent = copy;
    document.getElementById('res-stats').innerHTML = (stats || []).map((st) => `<div class="tel-cell"><span>${st.label}</span><strong>${st.value}</strong></div>`).join('');
    document.getElementById('btn-res-continue').textContent = buttonLabel || 'CONTINUE';
    this.resultCallback = onClose || null;
    document.getElementById('view-result').classList.remove('hidden');
  }

  _toast(msg) {
    const area = document.getElementById('toast-area'); const el = document.createElement('div');
    el.className = 'toast'; el.textContent = msg; area.appendChild(el); setTimeout(() => el.remove(), 3400);
  }

  _loop(now) {
    const dt = Math.min(0.05, (now - this._lastTime) / 1000); this._lastTime = now;
    try {
      if (this.mode === 'starmap' && this.state) { this.starmap.update(dt, this.state); this.starmap.render(this.state); }
      else if (this.mode === 'system' && this.state) { this.system.update(dt, this.state); this.system.render(this.state); }
      else if (this.mode === 'orbit' && this.state) { this.system.render(this.state); this.orbitPreview.render(dt); }
      else if (this.mode === 'lander') { this.lander.update(dt); this.lander.render(); }
      else if (this.mode === 'combat') { this.combat.update(dt); this.combat.render(); }
      else if (['fleet', 'codex', 'skirmish'].includes(this.mode)) { this.renderer.drawBackground(0, 0, now * 0.001, 0, [0.85, 0.94, 1.05]); this.renderer.clearFX(); }
    } catch (err) {
      console.error('Frame error:', err);
    }
    this.input.endFrame();
    requestAnimationFrame((t) => this._loop(t));
  }
}

window.__game = new GameApp();
