// Fleet Management & Starbase Drydock UI with Veterancy Rank badges, ship renaming,
// queue reordering, individual escort mods, visual Flagship hardpoint overlays,
// Starbase/Melnorme refit authorization, and emergency fuel purchase.

import { SHIP_CLASSES, FLAGSHIP_MODULES, FACTIONS, ESCORT_MODS, getShipRank } from '../data/ships.js';
import {
  createFleetShip,
  computeFlagshipStats,
  applyFlagshipModulesToShip,
  addLogEntry,
} from '../game/GameState.js';

export class FleetDockUI {
  constructor(renderer, audio, onStateChange) {
    this.renderer = renderer;
    this.audio = audio;
    this.onStateChange = onStateChange;
    this.root = document.getElementById('view-fleet');
    this.body = document.getElementById('dock-body');
    this.ruEl = document.getElementById('dock-ru');
    this.fuelEl = document.getElementById('dock-fuel');
    this.locEl = document.getElementById('dock-location');
    this.tab = 'roster';
    this.isAtStarbase = false;
    this.state = null;

    document.querySelectorAll('[data-docktab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.tab = btn.dataset.docktab;
        this.audio.playUI('click');
        this.render();
      });
    });
    document.getElementById('btn-dock-close').addEventListener('click', () => {
      this.audio.playUI('click');
      this.close();
    });
  }

  open(state, isAtStarbase = false, startTab = 'roster') {
    this.state = state;
    this.isAtStarbase = isAtStarbase;
    this.tab = startTab;
    this.locEl.textContent = isAtStarbase
      ? 'SOL / MELNORME MOBILE DRYDOCK — FULL REFITS AUTHORIZED'
      : 'FIELD FLEET COMMAND (RETURN TO SOL OR DENEB FOR MAJOR REFITS)';
    this.root.classList.remove('hidden');
    if (isAtStarbase) this.audio.setMood('starbase');
    this.render();
  }

  close() {
    this.root.classList.add('hidden');
    if (this.onStateChange) this.onStateChange(true);
  }

  render() {
    if (!this.state) return;
    const s = this.state;
    this.ruEl.textContent = s.ru;
    this.fuelEl.textContent = `${Math.round(s.fuel)}/${s.maxFuel}`;
    document.querySelectorAll('[data-docktab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.docktab === this.tab);
    });
    if (this.tab === 'roster') this._renderRoster();
    else if (this.tab === 'refit') this._renderRefit();
    else this._renderBuild();
  }

  _shipThumb(classId) {
    const url = this.renderer.getShipPreviewUrl(classId);
    return url ? `<img src="${url}" class="ship-thumb" alt="${classId}" />` : '';
  }

  _renderRoster() {
    const s = this.state;
    const damagedCost = s.fleet.reduce((acc, sh) => {
      const rank = getShipRank(sh.xp || 0);
      return acc + Math.max(0, Math.round((sh.maxHull - sh.hull) * 1.4 * rank.repairMult));
    }, 0);
    const fuelCost = Math.max(0, Math.round((s.maxFuel - s.fuel) * 1.5));

    let html = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; flex-wrap:wrap; gap:10px;">
        <div class="mono-val">${s.fleet.filter((x) => x.active).length} ACTIVE · ${s.fleet.length}/12 SHIPS · BIO-DATA: <strong class="emerald">${s.bioData || 0}</strong></div>
        <div style="display:flex; gap:8px;">
          <button id="dock-repair-all" class="btn btn-secondary btn-sm" ${damagedCost === 0 || s.ru < 10 ? 'disabled' : ''}>REPAIR ALL (${damagedCost} RU)</button>
          <button id="dock-refuel-all" class="btn btn-primary btn-sm" ${fuelCost === 0 || s.ru < 10 ? 'disabled' : ''}>REFUEL (${fuelCost} RU)</button>
        </div>
      </div>
      <div class="roster-grid">
    `;

    s.fleet.forEach((sh, idx) => {
      const spec = SHIP_CLASSES[sh.classId];
      const rank = getShipRank(sh.xp || 0);
      const pct = Math.round((sh.hull / sh.maxHull) * 100);
      const repCost = Math.max(0, Math.round((sh.maxHull - sh.hull) * 1.4 * rank.repairMult));
      const modOpts = Object.values(ESCORT_MODS).map((m) => `<option value="${m.id}" ${(sh.mod || 'none') === m.id ? 'selected' : ''}>${m.name}${m.cost > 0 && sh.mod !== m.id ? ` (${m.cost})` : ''}</option>`).join('');
      html += `
        <div class="ship-card">
          <div class="ship-card-top">
            ${this._shipThumb(sh.classId)}
            <div style="flex:1; min-width:0;">
              <div style="display:flex; justify-content:space-between; align-items:baseline; gap:6px;">
                <strong style="font-size:16px; letter-spacing:0.05em; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${sh.name}</strong>
                <span class="mono-dim" style="color:${rank.code === 'ACE' ? '#e5a13b' : '#56b8d6'};">[${rank.code}]</span>
              </div>
              <div class="mono-dim">${spec.name} · ${sh.isFlagship ? 'FLAGSHIP' : sh.active ? 'ACTIVE' : 'RESERVE'}</div>
              <div class="mono-dim" style="margin-top:2px;">XP: ${sh.xp || 0} · KILLS: ${sh.kills || 0} · CREW: ${sh.crew}/${sh.maxCrew}</div>
            </div>
          </div>
          <div class="bar-row"><span>HULL</span><div class="bar-track"><div class="bar-fill ${pct < 45 ? 'crimson' : 'cyan'}" style="width:${pct}%"></div></div><span class="mono-num">${pct}%</span></div>
          ${!sh.isFlagship ? `
            <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
              <span class="mono-dim">MOD</span>
              <select data-escmod="${sh.uid}" class="dock-select">${modOpts}</select>
            </div>` : ''}
          <div class="ship-card-actions">
            ${!sh.isFlagship ? `<button data-toggle="${sh.uid}" class="btn btn-ghost btn-sm">${sh.active ? 'RESERVE' : 'ACTIVE'}</button>` : ''}
            <button data-rename="${sh.uid}" class="btn btn-ghost btn-sm">RENAME</button>
            ${idx > 1 ? `<button data-up="${idx}" class="btn btn-ghost btn-sm" title="Move up deployment queue">▲</button>` : ''}
            ${!sh.isFlagship && idx < s.fleet.length - 1 ? `<button data-dn="${idx}" class="btn btn-ghost btn-sm" title="Move down deployment queue">▼</button>` : ''}
            ${repCost > 0 ? `<button data-repair="${sh.uid}" class="btn btn-secondary btn-sm" ${s.ru < repCost ? 'disabled' : ''}>FIX (${repCost})</button>` : ''}
            ${!sh.isFlagship ? `<button data-scrap="${sh.uid}" class="btn btn-danger btn-sm">SCRAP</button>` : ''}
          </div>
        </div>
      `;
    });
    html += `</div>`;
    this.body.innerHTML = html;

    document.getElementById('dock-repair-all')?.addEventListener('click', () => {
      const spend = Math.min(s.ru, damagedCost);
      const ratio = damagedCost > 0 ? spend / damagedCost : 1;
      s.ru -= spend;
      s.fleet.forEach((sh) => {
        sh.hull = Math.min(sh.maxHull, sh.hull + (sh.maxHull - sh.hull) * ratio);
        sh.crew = Math.min(sh.maxCrew, Math.round(sh.maxCrew * (sh.hull / sh.maxHull)));
      });
      this.audio.playUI('confirm'); this.onStateChange(false); this.render();
    });
    document.getElementById('dock-refuel-all')?.addEventListener('click', () => {
      const canBuy = Math.min(s.maxFuel - s.fuel, s.ru / 1.5);
      s.ru -= Math.round(canBuy * 1.5);
      s.fuel = Math.min(s.maxFuel, s.fuel + canBuy);
      this.audio.playUI('confirm'); this.onStateChange(false); this.render();
    });
    this.body.querySelectorAll('[data-toggle]').forEach((b) => b.addEventListener('click', () => {
      const sh = s.fleet.find((x) => x.uid === b.dataset.toggle);
      if (sh) { sh.active = !sh.active; this.audio.playUI('click'); this.render(); }
    }));
    this.body.querySelectorAll('[data-rename]').forEach((b) => b.addEventListener('click', () => {
      const sh = s.fleet.find((x) => x.uid === b.dataset.rename);
      if (!sh) return;
      const next = window.prompt('Enter new vessel callsign:', sh.name);
      if (next && next.trim()) { sh.name = next.trim().slice(0, 22); this.audio.playUI('confirm'); this.render(); }
    }));
    this.body.querySelectorAll('[data-up]').forEach((b) => b.addEventListener('click', () => {
      const i = Number(b.dataset.up);
      if (i > 1) { [s.fleet[i - 1], s.fleet[i]] = [s.fleet[i], s.fleet[i - 1]]; this.audio.playUI('click'); this.render(); }
    }));
    this.body.querySelectorAll('[data-dn]').forEach((b) => b.addEventListener('click', () => {
      const i = Number(b.dataset.dn);
      if (i < s.fleet.length - 1) { [s.fleet[i + 1], s.fleet[i]] = [s.fleet[i], s.fleet[i + 1]]; this.audio.playUI('click'); this.render(); }
    }));
    this.body.querySelectorAll('[data-escmod]').forEach((sel) => sel.addEventListener('change', () => {
      const sh = s.fleet.find((x) => x.uid === sel.dataset.escmod);
      if (!sh) return;
      const mod = ESCORT_MODS[sel.value];
      if (!mod || sh.mod === sel.value) return;
      if (s.ru < mod.cost) { this.audio.playUI('alert'); sel.value = sh.mod || 'none'; return; }
      s.ru -= mod.cost;
      sh.mod = mod.id;
      const base = SHIP_CLASSES[sh.classId];
      sh.maxHull = Math.round(base.maxHull * mod.hullMult);
      sh.hull = Math.min(sh.maxHull, sh.hull + 30);
      addLogEntry(s, `Mounted ${mod.name} on ${sh.name}.`);
      this.audio.playUI('confirm'); this.onStateChange(false); this.render();
    }));
    this.body.querySelectorAll('[data-repair]').forEach((b) => b.addEventListener('click', () => {
      const sh = s.fleet.find((x) => x.uid === b.dataset.repair);
      if (!sh) return;
      const c = Math.max(0, Math.round((sh.maxHull - sh.hull) * 1.4 * getShipRank(sh.xp || 0).repairMult));
      if (s.ru >= c) { s.ru -= c; sh.hull = sh.maxHull; sh.crew = sh.maxCrew; this.audio.playUI('confirm'); this.onStateChange(false); this.render(); }
    }));
    this.body.querySelectorAll('[data-scrap]').forEach((b) => b.addEventListener('click', () => {
      const idx = s.fleet.findIndex((x) => x.uid === b.dataset.scrap);
      if (idx === -1) return;
      s.ru += Math.round(SHIP_CLASSES[s.fleet[idx].classId].costRU * 0.45);
      s.fleet.splice(idx, 1); this.audio.playUI('click'); this.onStateChange(false); this.render();
    }));
  }

  _renderRefit() {
    const s = this.state;
    const fsStats = computeFlagshipStats(s.flagshipModules);
    const fsUrl = this.renderer.getShipPreviewUrl('flagship');
    const cats = [
      { key: 'primary', label: 'PRIMARY ARMAMENT' },
      { key: 'secondary', label: 'SECONDARY SYSTEM' },
      { key: 'hull', label: 'ARMOR & BERTHS' },
      { key: 'drive', label: 'PROPULSION DRIVE' },
      { key: 'reactor', label: 'REACTOR CORE' },
      { key: 'fuel', label: 'HYPERSPACE TANKS' },
    ];
    const pCol = fsStats.primaryKind === 'hellbore' ? '#ffcf6e' : fsStats.primaryKind === 'fusion' ? '#58ffc8' : fsStats.primaryKind === 'missiles' ? '#ff9852' : '#56b8d6';
    const sCol = fsStats.specialKind === 'ring' ? '#ff6a38' : fsStats.specialKind === 'fighters' ? '#5eb892' : '#86e2ff';

    let modHtml = '';
    for (const c of cats) {
      modHtml += `<div class="mod-group"><h4>${c.label}</h4>`;
      for (const m of FLAGSHIP_MODULES[c.key]) {
        const eq = s.flagshipModules[c.key] === m.id;
        const canBuy = !eq && this.isAtStarbase && s.ru >= m.cost;
        modHtml += `
          <button class="mod-item ${eq ? 'equipped' : ''}" data-cat="${c.key}" data-mod="${m.id}" ${!eq && !canBuy ? 'disabled' : ''}>
            <div class="mod-item-top"><span>${m.name}</span><span class="${eq ? 'cyan' : 'amber'}">${eq ? 'INSTALLED' : `${m.cost} RU`}</span></div>
            <div class="mod-item-desc">${m.desc}</div>
          </button>`;
      }
      modHtml += `</div>`;
    }

    this.body.innerHTML = `
      <div class="refit-layout">
        <div class="refit-preview">
          <div style="position:relative; width:126px; height:126px; margin-bottom:8px;">
            ${fsUrl ? `<img src="${fsUrl}" alt="INS Horizon Flagship" style="width:126px; height:126px; margin:0;" />` : ''}
            <span title="Primary Hardpoint" style="position:absolute; top:14px; left:58px; width:10px; height:10px; border-radius:50%; background:${pCol}; box-shadow:0 0 12px ${pCol};"></span>
            <span title="Secondary Hardpoint" style="position:absolute; top:58px; left:58px; width:10px; height:10px; border-radius:50%; background:${sCol}; box-shadow:0 0 12px ${sCol};"></span>
          </div>
          <strong style="font-size:19px; letter-spacing:0.12em;">INS HORIZON</strong>
          <div class="mono-dim" style="margin-bottom:8px;">${this.isAtStarbase ? 'DRYDOCK CLAMPS LOCKED' : 'REFITS LOCKED — VISIT SOL OR DENEB'}</div>
          <div class="stat-list" style="width:100%;">
            <div class="stat-row"><span>HULL</span><strong>${fsStats.maxHull}</strong></div>
            <div class="stat-row"><span>CREW</span><strong>${fsStats.maxCrew}</strong></div>
            <div class="stat-row"><span>ENERGY</span><strong>${fsStats.maxEnergy} (+${fsStats.energyRegen}/s)</strong></div>
            <div class="stat-row"><span>SPEED</span><strong>${fsStats.maxSpeed} m/s</strong></div>
            <div class="stat-row"><span>FUEL CAP</span><strong>${fsStats.maxFuel} t</strong></div>
            <div class="stat-row"><span>PRIMARY</span><strong>${fsStats.primaryName}</strong></div>
          </div>
        </div>
        <div class="module-groups">${modHtml}</div>
      </div>`;

    this.body.querySelectorAll('[data-mod]').forEach((btn) => btn.addEventListener('click', () => {
      if (!this.isAtStarbase) return;
      const cat = btn.dataset.cat; const modId = btn.dataset.mod;
      if (s.flagshipModules[cat] === modId) return;
      const mod = FLAGSHIP_MODULES[cat].find((x) => x.id === modId);
      if (!mod || s.ru < mod.cost) return;
      s.ru -= mod.cost; s.flagshipModules[cat] = modId;
      applyFlagshipModulesToShip(s);
      addLogEntry(s, `Flagship refitted with ${mod.name}.`);
      this.audio.playUI('confirm'); this.onStateChange(false); this.render();
    }));
  }

  _renderBuild() {
    const s = this.state;
    const allBuildable = ['earthling', 'spathi', 'chenjesu', 'chmmr', 'yehat', 'pkunk', 'orz', 'melnorme'];
    const available = ['earthling', ...s.allies.filter((id) => SHIP_CLASSES[id])];
    const unique = [...new Set(available)];
    const locked = allBuildable.filter((id) => !unique.includes(id));

    let html = `<div class="mono-val" style="margin-bottom:14px;">COMMISSION NEW ESCORTS (${s.fleet.length}/12 SLOTS)</div><div class="roster-grid">`;
    for (const id of unique) {
      const spec = SHIP_CLASSES[id]; const f = FACTIONS[spec.faction];
      const canBuy = this.isAtStarbase && s.ru >= spec.costRU && s.fleet.length < 12;
      html += `
        <div class="ship-card">
          <div class="ship-card-top">${this._shipThumb(id)}<div><strong style="font-size:17px;">${spec.name}</strong><div class="mono-dim" style="color:${f.color}">${f.name.toUpperCase()} · ${spec.role}</div></div></div>
          <p class="panel-copy" style="margin:0; font-size:12.5px;">${spec.lore}</p>
          <div class="mono-dim">HULL ${spec.maxHull} · CREW ${spec.maxCrew} · SPD ${spec.maxSpeed}</div>
          <button data-buy="${id}" class="btn btn-primary btn-sm" ${!canBuy ? 'disabled' : ''}>${this.isAtStarbase ? `COMMISSION (${spec.costRU} RU)` : 'DOCK AT SOL / DENEB'}</button>
        </div>`;
    }
    for (const id of locked) {
      const spec = SHIP_CLASSES[id];
      html += `
        <div class="ship-card" style="opacity:0.46;">
          <div class="ship-card-top">${this._shipThumb(id)}<div><strong style="font-size:17px;">${spec.name}</strong><div class="mono-dim">LOCKED — ALLIANCE REQUIRED</div></div></div>
          <div class="mono-dim">Forge alliance via Starmap comms to unlock blueprints.</div>
        </div>`;
    }
    html += `</div>`;
    this.body.innerHTML = html;

    this.body.querySelectorAll('[data-buy]').forEach((b) => b.addEventListener('click', () => {
      if (!this.isAtStarbase) return;
      const id = b.dataset.buy; const spec = SHIP_CLASSES[id];
      if (s.ru < spec.costRU || s.fleet.length >= 12) return;
      s.ru -= spec.costRU;
      const ship = createFleetShip(id, { active: s.fleet.filter((x) => x.active).length < 6 });
      s.fleet.push(ship);
      addLogEntry(s, `Commissioned ${ship.name} (${spec.name}) into fleet.`);
      this.audio.playUI('confirm'); this.onStateChange(false); this.render();
    }));
  }
}
