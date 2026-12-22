// Branching alien diplomacy scripts (Act I + Act II QuasiSpace + Endless Conquest),
// missions, and Codex lore for STAR CONTROL: HORIZON.

export const CHARACTERS = {
  hayes: {
    id: 'hayes',
    name: 'Admiral R. Hayes',
    title: 'Earth Starbase Command — Sol',
    faction: 'human',
    portrait: 'assets/portrait_hayes.webp',
    accent: '#56b8d6',
  },
  urquan: {
    id: 'urquan',
    name: 'High Adjudicator Kzer-Za',
    title: 'Ur-Quan Hierarchy — Draconis',
    faction: 'urquan',
    portrait: 'assets/portrait_urquan.webp',
    accent: '#5eb892',
  },
  kohrah: {
    id: 'kohrah',
    name: 'Overseer of the Pyre',
    title: 'Kohr-Ah Eternal Doctrine — Rigel',
    faction: 'kohrah',
    portrait: 'assets/portrait_kohrah.webp',
    accent: '#e0673a',
  },
  chenjesu: {
    id: 'chenjesu',
    name: 'Brood-Mind Lattice',
    title: 'Chenjesu Conclave — Beta Aquarii',
    faction: 'chenjesu',
    portrait: 'assets/portrait_chenjesu.webp',
    accent: '#7cd4ff',
  },
  spathi: {
    id: 'spathi',
    name: 'Captain Fwiffo',
    title: 'Spathi Safe-Space — Proxima',
    faction: 'spathi',
    portrait: 'assets/portrait_spathi.webp',
    accent: '#d4a652',
  },
  yehat: {
    id: 'yehat',
    name: 'First-Claw Vekara',
    title: 'Yehat Honor Fleet — Gamma Crateris',
    faction: 'yehat',
    portrait: 'assets/portrait_yehat.webp',
    accent: '#c95050',
  },
  melnorme: {
    id: 'melnorme',
    name: 'Trader Captain M-9',
    title: 'Melnorme Bridge Cruiser — Deneb',
    faction: 'melnorme',
    portrait: 'assets/portrait_spathi.webp',
    accent: '#e6be64',
  },
  orz: {
    id: 'orz',
    name: 'Sub-Admiral *Frumple*',
    title: 'Orz Dimensional Accord — Procyon Rift',
    faction: 'orz',
    portrait: 'assets/portrait_chenjesu.webp',
    accent: '#d88248',
  },
  pkunk: {
    id: 'pkunk',
    name: 'Spirit-Speaker Avaran',
    title: 'Pkunk Free Spirits — Verdigris Bloom',
    faction: 'pkunk',
    portrait: 'assets/portrait_yehat.webp',
    accent: '#8bd19c',
  },
  mycon: {
    id: 'mycon',
    name: 'Deep Clade Voice',
    title: 'Mycon Spore Choir — Mu Cephei / Cinder Nexus',
    faction: 'mycon',
    portrait: 'assets/portrait_chenjesu.webp',
    accent: '#d9584f',
  },
  ilwrath: {
    id: 'ilwrath',
    name: 'High Zealot Sza-Thak',
    title: 'Ilwrath Faithful — Antares',
    faction: 'ilwrath',
    portrait: 'assets/portrait_kohrah.webp',
    accent: '#b84238',
  },
  chmmr: {
    id: 'chmmr',
    name: 'Convergence Mind',
    title: 'Chmmr Hybrid Coalition — Chmmr Forge',
    faction: 'chmmr',
    portrait: 'assets/portrait_chenjesu.webp',
    accent: '#9ee8ff',
  },
  architect: {
    id: 'architect',
    name: 'The Precursor Architect',
    title: 'Eternal Core Sovereign — QuasiSpace',
    faction: 'precursor',
    portrait: 'assets/portrait_urquan.webp',
    accent: '#7cf5e6',
  },
};

export const INITIAL_MISSIONS = [
  // ACT I — MAIN
  {
    id: 'mine_and_refit',
    title: 'Rebuild the INS Horizon',
    summary: 'Survey nearby planets (Alpha Centauri or Epsilon Eridani) to harvest Resource Units, then refit Flagship weapons, hull, or fuel at Sol Starbase.',
    category: 'MAIN',
  },
  {
    id: 'override_key',
    title: 'Recover the Sa-Matra Key',
    summary: 'Breach Kohr-Ah pickets in Orion Spur and recover the Precursor Override Key required to penetrate Rigel.',
    category: 'MAIN',
  },
  {
    id: 'assault_rigel',
    title: 'Assault Sa-Matra at Rigel',
    summary: 'Lead your assembled coalition fleet into Rigel and shatter the Sa-Matra battle-station before the Kohr-Ah Eternal Doctrine reaches Sol.',
    category: 'MAIN',
  },
  // ALLIANCE ARCS
  {
    id: 'spathi_contact',
    title: 'Investigate Proxima Beacon',
    summary: 'Investigate the repeating distress signal at Proxima. Secure Spathi intelligence or escort raiders for the Alliance fleet.',
    category: 'ALLIANCE',
  },
  {
    id: 'chenjesu_resonator',
    title: 'Free the Chenjesu Brood',
    summary: 'Recover the Precursor Harmonic Resonator in Tau Ceti, then deliver it to Beta Aquarii to weaken the Slave Shield and align the Chenjesu Brood.',
    category: 'ALLIANCE',
  },
  {
    id: 'yehat_rebellion',
    title: 'Break the Yehat Oath',
    summary: 'Recover the Yehat Matriarch Signet in the Altair wreck field and present it to First-Claw Vekara at Gamma Crateris to ignite the civil war rebellion.',
    category: 'ALLIANCE',
  },
  {
    id: 'mycon_arc',
    title: 'Expose the Deep Clade',
    summary: 'Confront the Mycon at Mu Cephei and recover the Deep Clade Sun-Spore in Cinder Nexus (QuasiSpace) to shatter their rigid Juffo-Wup programming.',
    category: 'ALLIANCE',
  },
  {
    id: 'ilwrath_deception',
    title: 'Voice of Dogar & Kazon',
    summary: 'Obtain encrypted nav-intel (Cipher or Melnorme pact) and broadcast a divine deception at Antares to turn the Ilwrath stealth fleet against the Kohr-Ah.',
    category: 'ALLIANCE',
  },
  {
    id: 'chmmr_integration',
    title: 'Awaken the Chmmr Forge',
    summary: 'Free the Chenjesu Brood and synchronize the Convergence Mind at Chmmr Forge in QuasiSpace to unlock Mk V–VI refits and Chmmr Avatar capitals.',
    category: 'ALLIANCE',
  },
  // ACT II — QUASISPACE & PRECURSOR ARCHITECT
  {
    id: 'unlock_quasispace',
    title: 'Breach the Dimensional Gate',
    summary: 'Defeat the Sa-Matra at Rigel — OR gather the Resonator alongside the Cipher or Override Key — to open HyperSpace ↔ QuasiSpace portals.',
    category: 'ACT II',
  },
  {
    id: 'pkunk_alliance',
    title: 'Rally the Pkunk Free Spirits',
    summary: 'Cross into QuasiSpace and visit Verdigris Bloom to commune with the Pkunk and recover the Astral Seed.',
    category: 'ACT II',
  },
  {
    id: 'eternal_seal_hunt',
    title: 'Claim the Eternal Core Seal',
    summary: 'Breach the tri-faction blockade above Precursor Vault in QuasiSpace and recover the Eternal Core Seal.',
    category: 'ACT II',
  },
  {
    id: 'defeat_architect',
    title: 'Confront the Precursor Architect',
    summary: 'Storm the Eternal Core in QuasiSpace, disable its six orbiting dimensional pylons, and end the Doctrinal Filter forever.',
    category: 'ACT II',
  },
  // ENDLESS CONQUEST
  {
    id: 'conquest_liberate_sectors',
    title: 'Liberate 12 Star Sectors',
    summary: 'Capture and hold 12 star systems across HyperSpace and QuasiSpace under the banner of the Second Alliance.',
    category: 'CONQUEST',
  },
  {
    id: 'conquest_warlord',
    title: 'Hold the Galactic Frontier',
    summary: 'Clear 5 escalating Conquest defense waves/bounties or achieve 8 fleet victories to secure permanent peace across the Spur.',
    category: 'CONQUEST',
  },
];

// Dialogue trees evaluated dynamically against game state (flags, relics, RU, allies, act, bosses).
export function getDialogueTree(characterId, state = {}) {
  const f = state.flags || {};
  const relics = state.relics || [];
  const allies = state.allies || [];
  const ru = state.ru ?? 0;
  const bioData = state.bioData ?? 0;
  const fuel = state.fuel ?? 0;
  const maxFuel = state.maxFuel ?? 120;
  const battlesWon = state.battlesWon ?? 0;
  const defeatedBosses = state.defeatedBosses || {};
  const capturedHuman = Object.values(state.capturedSystems || {}).filter((o) => o === 'human').length;
  const hasRelic = (id) => relics.includes(id);
  const act1Done = !!(f.samatra_destroyed || defeatedBosses.samatra);
  const act2Done = !!(f.architect_defeated || defeatedBosses.architect);
  const quasiOpen = !!(state.quasiUnlocked || f.quasi_unlocked || act1Done);
  const canOpenQuasi = !quasiOpen && (act1Done || (hasRelic('resonator') && (hasRelic('cipher') || hasRelic('override_key'))));

  if (characterId === 'hayes') {
    const startNode = f.hayes_briefed ? 'hub' : 'intro';
    const hubText = act2Done
      ? `Endless Conquest active, Captain. The Precursor Architect lies shattered and ${capturedHuman} sectors fly the Earth Alliance pennant. Keep pushing the frontier, clearing defense waves, and safeguarding the Second Alliance.`
      : act1Done
        ? `The Sa-Matra is dust — yet deep-space telemetry reads a vast dimensional chamber pulsing beyond Rigel. QuasiSpace portals are open! Cross the rift, integrate Chmmr Forge, and stop whatever awakened inside the Eternal Core.`
        : allies.length >= 2
          ? `Dockyard telemetry confirms ${allies.length} allied species have broken Ur-Quan control and joined our fleet net. Earth holds steady, Captain. Refuel, repair, and strike Rigel when ready.`
          : 'INS Horizon docking clamps locked. Orbital fabrication bays are standing by for RU conversion. What are your orders, Captain?';

    return {
      start: startNode,
      nodes: {
        intro: {
          text: 'Captain. Twenty years we held breath inside this orbital steel coffin beneath the Ur-Quan Slave Shield. Seeing the Horizon slip back through Sol gate is the first real sunrise I’ve had since the war ended.\n\nThe Hierarchy is tearing itself apart. A darker breed — the Kohr-Ah — has crossed the rim executing everything that breathes. You command our only Precursor-frame warship. Gather resources, forge allies, and break their hold before the Doctrine reaches Earth.',
          choices: [
            {
              label: 'What are our immediate tactical priorities?',
              next: 'briefing',
              effects: { flag: 'hayes_briefed' },
            },
            {
              label: 'Tell me about the Ur-Quan civil war.',
              next: 'war_lore',
              effects: { flag: 'hayes_briefed' },
            },
            {
              label: 'Transfer me to Starbase Drydock right now.',
              action: 'open_starbase',
              effects: { flag: 'hayes_briefed' },
            },
          ],
        },
        hub: {
          text: hubText,
          choices: [
            { label: 'Review strategic objectives & Kohr-Ah threat.', next: 'briefing' },
            { label: 'Initialize QuasiSpace Portal Key (Resonator + Cipher/Override).', next: 'quasi_unlock', condition: () => canOpenQuasi },
            { label: 'Briefing: QuasiSpace & the Precursor Architect.', next: 'act2_briefing', condition: () => quasiOpen && !act2Done },
            { label: 'Briefing: Endless Conquest & Frontier Bounties.', next: 'conquest_briefing', condition: () => act2Done },
            { label: 'Report on our Precursor relics.', next: 'relic_report', condition: () => relics.length > 0 },
            { label: 'Request emergency fuel & cruiser requisition (once).', next: 'supply_grant', condition: () => !f.hayes_supply },
            { label: 'Claim Second Alliance Conquest Reserve (once).', next: 'conquest_grant', condition: () => act2Done && !f.hayes_conquest_grant },
            { label: 'Open Starbase Drydock & Fleet Management.', action: 'open_starbase' },
            { label: 'Undock and return to orbit.', action: 'close' },
          ],
        },
        briefing: {
          text: 'Priority one: Mine heavy metals in Alpha Centauri or Epsilon Eridani to upgrade the Horizon’s weapons and fuel tanks. Priority two: Contact the Spathi in Proxima, retrieve the Precursor Resonator in Tau Ceti to weaken the Chenjesu Slave Shield at Beta Aquarii, and uncover the royal Signet at Altair to spark the Yehat civil war.\n\nKeep an eye on the crimson supergiants too — Mu Cephei (Mycon Deep Clade) and Antares (Ilwrath zealots) threaten our flanks. Once you recover the Sa-Matra Override Key from Orion Spur, lead the combined fleet into Rigel.',
          choices: [
            { label: 'Understood. Open Starbase Drydock.', action: 'open_starbase' },
            { label: 'Return to channel.', next: 'hub' },
          ],
        },
        war_lore: {
          text: 'Two decades ago, the Ur-Quan Kzer-Za shattered the Alliance of Free Stars and locked Earth inside a red Slave Shield. Brutal — but survivable.\n\nTheir cousins, the Kohr-Ah, believe survival demands cleansing every sentient species from the galaxy. They’re locked in a Doctrinal Conflict near Rigel. When one side wins, they turn on us. We cannot let that happen.',
          choices: [
            { label: 'We will unite the sector before then.', next: 'hub' },
            { label: 'Open Starbase Drydock.', action: 'open_starbase' },
          ],
        },
        quasi_unlock: {
          text: 'Lab teams cross-linked your harmonic relics with Sol’s subspace telemetry! Resonator frequencies match the rift eddies above Procyon Rift, Vega, and Orion Spur. Dimensional Gate transponders are now locked and armed — QuasiSpace is open to the Horizon!',
          choices: [
            {
              label: 'Broadcast gate unlock codes to the fleet.',
              next: 'act2_briefing',
              effects: { flag: 'quasi_unlocked', fuel: 40, ru: 250 },
            },
          ],
        },
        act2_briefing: {
          text: 'Four Dimensional Gateways tie HyperSpace to QuasiSpace: Procyon Rift ↔ Void Gate, Vega ↔ Shimmer Maw, Orion Spur ↔ Null Rift, and Rigel ↔ Singularity Threshold.\n\nInside the rift, seek Chmmr Forge for Mk V–VI flagship refits, rally the Pkunk at Verdigris Bloom, claim the Mycon Sun-Spore at Cinder Nexus, and breach Precursor Vault for the Eternal Core Seal. Only then strike Eternal Core.',
          choices: [
            { label: 'Open Starbase Drydock.', action: 'open_starbase' },
            { label: 'Return to channel.', next: 'hub' },
          ],
        },
        conquest_briefing: {
          text: 'With both Sa-Matra and the Architect neutralized, the galaxy enters an era of reclamation. Remnant fleets raid outer sectors and issue escalating bounties across both dimensions. Liberate 12 star systems and crush 5 Conquest defense waves to cement permanent peace!',
          choices: [
            { label: 'We will hold the frontier.', next: 'hub' },
            { label: 'Open Starbase Drydock.', action: 'open_starbase' },
          ],
        },
        relic_report: {
          text: `Science teams are cataloging ${relics.length}/10 Precursor artifact(s) aboard your vault. HyperSpace holds the Resonator (Tau Ceti), Signet (Altair), Cipher (Cygnus Rift), Zero-Point Coil (Kepler-442), and Override Key (Orion Spur). QuasiSpace conceals the Prism Lens, Drift Compass, Astral Seed, Deep Clade Sun-Spore, and Eternal Core Seal.`,
          choices: [{ label: 'Acknowledged. Back to hub.', next: 'hub' }],
        },
        supply_grant: {
          text: 'I squeezed every dark reserve tank beneath the lunar shelf. Transferred 500 RU, 60 tons of deuterium fuel, and cleared crew replenishment protocols. Make every ton count, Captain.',
          choices: [
            {
              label: 'Accept transfer & open Drydock.',
              action: 'open_starbase',
              effects: { flag: 'hayes_supply', ru: 500, fuel: 60 },
            },
            {
              label: 'Accept transfer & return to orbit.',
              action: 'close',
              effects: { flag: 'hayes_supply', ru: 500, fuel: 60 },
            },
          ],
        },
        conquest_grant: {
          text: 'The restored Solar Council authorizes a Victory Reconstruction stipend: 1,500 RU, 120 tons of deuterium, and full drydock authorization for frontier fleets.',
          choices: [
            {
              label: 'Accept reconstruction stipend.',
              next: 'hub',
              effects: { flag: 'hayes_conquest_grant', ru: 1500, fuel: 120 },
            },
          ],
        },
      },
    };
  }

  if (characterId === 'spathi') {
    if (f.spathi_allied) {
      return {
        start: 'allied',
        nodes: {
          allied: {
            text: act1Done
              ? 'YOU ACTUALLY BLEW UP THE SA-MATRA?! Oh my shells! My knees are trembling in pure administrative ecstasy! Wait... now you want to fly *inside* QuasiSpace? Well, our Eluder bays remain open behind your giant hull!'
              : 'Oh! Oh great and terrifyingly bold human Captain! Please tell me you didn’t bring any Kohr-Ah behind you on your thruster trail! Our Eluder bays are open — we’ll happily hide behind your enormous dreadnought whenever you commission more ships.',
            choices: [
              { label: 'Reassign an extra Spathi Eluder to our wing (400 RU).', next: 'buy_ship', condition: () => ru >= 400 },
              { label: 'Share your hidden fuel coordinates.', next: 'fuel_tip', condition: () => !f.spathi_fuel_gift },
              { label: 'Ask about Spathi sightings beyond the rift.', next: 'prism_tip', condition: () => quasiOpen && !f.spathi_prism_intel },
              { label: 'Close comms. Stay vigilant.', action: 'close' },
            ],
          },
          buy_ship: {
            text: 'Crewman Pwiffo has already locked his escape hatch from the inside, which means he’s practically volunteer-ready! Adding one Spathi Eluder to your escort fleet!',
            choices: [{ label: 'Welcome aboard the fleet.', action: 'close', effects: { ru: -400, addShip: 'spathi' } }],
          },
          fuel_tip: {
            text: 'Yes, yes, take our emergency retreat barrels — 55 fuel units! Just please don’t mention our star coordinates to anyone holding a giant glowing fire ring!',
            choices: [{ label: 'Transfer fuel and end transmission.', action: 'close', effects: { flag: 'spathi_fuel_gift', fuel: 55 } }],
          },
          prism_tip: {
            text: 'Our cousin-squadron panicked so hard during the war they accidentally slipped through Vega into Prism Drift inside QuasiSpace! They’ve been hiding under crystalline glaciers ever since. If you clear them out, there’s rich salvage ice.',
            choices: [{ label: 'Noted. Stay behind our shields, Fwiffo.', next: 'allied', effects: { flag: 'spathi_prism_intel', ru: 120 } }],
          },
        },
      };
    }

    return {
      start: 'intro',
      nodes: {
        intro: {
          text: 'HOLD EVERYTHING! Don’t shoot! We are entirely non-nutritious and our hull plating tastes terribly of oxidized copper! Wait... that silhouette... a human warship? Outside the Sol Shield?!\n\nI am Captain Fwiffo of the Spathi Safe-Space. Please state whether you are here to annex us, vaporize us, or politely trade safety advice.',
          choices: [
            { label: 'We’re building a coalition to stop the Kohr-Ah purge.', next: 'coalition' },
            { label: 'Present the Sovereign Nav-Cipher to prove our route.', next: 'cipher_win', condition: () => hasRelic('cipher') },
            { label: 'Offer 250 RU tribute for safe-conduct & escort aid.', next: 'bribe_win', condition: () => ru >= 250 },
            { label: 'Submit to us or we seize your ship now.', next: 'threat' },
          ],
        },
        coalition: {
          text: 'The Kohr-Ah?! *Shudder.* We saw their sawblades carve through Sirius last cycle! If we join your Alliance, we’d be fighting... wait. Fighting behind an armored Precursor flagship? Statistically, that is 41.3% safer than hiding alone in a basalt crater!',
          choices: [
            { label: 'Join our fleet. We protect our allies.', next: 'allied_join' },
            { label: 'Where can we find Precursor tech?', next: 'intel' },
          ],
        },
        intel: {
          text: 'Sensors picked up ghostly chimes over Tau Ceti II — probably ancient Chenjesu quartz hardware — and encrypted nav-pings out past Cygnus Rift. Now, about that "flying directly behind your shields" arrangement...',
          choices: [{ label: 'Seal the pact. Welcome, Captain Fwiffo.', next: 'allied_join' }],
        },
        cipher_win: {
          text: 'By the Great Shell! A Precursor Nav-Cipher?! That bypasses every Kzer-Za patrol lane in the spur — AND opens the Shimmer Maw aperture past Vega! We’re yours — completely, nervously, loyally yours! Take two Spathi Eluders and our reserve deuterium!',
          choices: [
            {
              label: 'Accept Spathi Alliance & escort ships.',
              action: 'close',
              effects: { flag: 'spathi_allied', ally: 'spathi', addShip: 'spathi', addShip2: 'spathi', fuel: 45, ru: 200, attitude: { spathi: 30 } },
            },
          ],
        },
        bribe_win: {
          text: 'Two hundred and fifty gleaming industrial Resource Units? That’s enough titanium sealant to reinforce our panic bunker for a decade! Deal! Our Eluder squadron is at your rear flank — literally!',
          choices: [
            {
              label: 'Finalize alliance (-250 RU, +Spathi Eluder).',
              action: 'close',
              effects: { flag: 'spathi_allied', ally: 'spathi', addShip: 'spathi', ru: -250, attitude: { spathi: 20 } },
            },
          ],
        },
        allied_join: {
          text: 'Very well! I am officially declaring Operation Hide-Behind-The-Flagship in effect! One Spathi Eluder is docking to your wing right now, and our shipyard schematics are uploaded to Earth Starbase.',
          choices: [
            {
              label: 'Dismiss comms.',
              action: 'close',
              effects: { flag: 'spathi_allied', ally: 'spathi', addShip: 'spathi', attitude: { spathi: 25 } },
            },
          ],
        },
        threat: {
          text: 'Eek! Hostile posture detected! Deploying rearward countermeasures! Prepare to chase us extremely unsuccessfully!',
          choices: [
            { label: 'Engage the Spathi raider!', action: 'combat', enemyFleet: ['spathi', 'spathi'], effects: { attitude: { spathi: -20 } } },
          ],
        },
      },
    };
  }

  if (characterId === 'chenjesu') {
    if (f.chenjesu_allied) {
      return {
        start: 'allied',
        nodes: {
          allied: {
            text: f.chmmr_integrated
              ? 'Our silicon mind now sings in harmony with human engineering across Chmmr Forge. The second dawn burns brightly, Captain.'
              : 'Resonance remains harmonious, Human Vessel. The Brood-Mind watches the red lattice weaken above Chenjesu Prime. Visit Chmmr Forge beyond the Dimensional Gate to complete our synthesis.',
            choices: [
              { label: 'Commission a Chenjesu Broodhome (750 RU).', next: 'buy_ship', condition: () => ru >= 750 },
              { label: 'Ask about weakening the Sa-Matra shield.', next: 'samatra' },
              { label: 'Ask about the Chmmr integration in QuasiSpace.', next: 'chmmr_merge' },
              { label: 'Part in harmony.', action: 'close' },
            ],
          },
          buy_ship: {
            text: 'A crystal lattice grows, awakens, and aligns to your Horizon flagship. Fly with silence and clear frequency.',
            choices: [{ label: 'Integrate frigate into fleet.', action: 'close', effects: { ru: -750, addShip: 'chenjesu' } }],
          },
          samatra: {
            text: 'The Precursor war-citadel at Rigel resonates at the same sub-quantum octave as the Slave Shields. Bring the Sa-Matra Override Key from Orion Spur — and destroy its four outer Shield Pylons to shatter its mitigation matrix.',
            choices: [{ label: 'Understood.', next: 'allied' }],
          },
          chmmr_merge: {
            text: 'Inside QuasiSpace stands Chmmr Forge — a hybrid foundry born from human drydock schematics and our Brood-Mind lattices. Bring the Architect Prism Lens from Lumen Spire to unlock the full fury of the Chmmr Avatar.',
            choices: [{ label: 'We will seek Chmmr Forge.', action: 'close' }],
          },
        },
      };
    }

    return {
      start: 'intro',
      nodes: {
        intro: {
          text: 'Halt your thrust vectors, organic craft. Your metallic harmonic echoes strangely against our Shield lattice.\n\nWe are the Chenjesu Brood-Mind, entombed behind Ur-Quan crimson glass. Speak quickly before the harmonic window fades.',
          choices: [
            { label: 'Transmit the Tau Ceti Harmonic Resonator waveform!', next: 'resonator_tune', condition: () => hasRelic('resonator') && !f.chenjesu_shield_weakened },
            { label: 'Collapse the weakened Shield aperture and align fleets!', next: 'resonator_win', condition: () => !!f.chenjesu_shield_weakened },
            { label: 'How can we weaken the Slave Shield?', next: 'hint' },
            { label: 'Transmit peace greetings from Sol.', next: 'greet' },
          ],
        },
        hint: {
          text: 'Ur-Quan shields oscillate at an ancient Precursor base frequency. Our quartz choir remembers a Harmonic Resonator buried on Tau Ceti II. Bring that relic back into orbit around Beta Aquarii, and we will tune our lattice to fracture the barrier from within.',
          choices: [
            { label: 'We will retrieve it from Tau Ceti.', action: 'close' },
          ],
        },
        greet: {
          text: 'We remember Earth’s warmth before the shadow fell. Yet remembrance does not shatter steel fields. Seek Tau Ceti II, Captain — recover the Resonator.',
          choices: [
            { label: 'End transmission.', action: 'close' },
          ],
        },
        resonator_tune: {
          text: 'Harmonic pulse synchronized... the crimson lattice shudders and fractures by 38%! Our Brood-Mind can now pour power into the crack. Give the final pulse command to tear an exit corridor above Chenjesu Prime!',
          choices: [
            {
              label: 'Overload the Shield lattice harmonic!',
              next: 'resonator_win',
              effects: { flag: 'chenjesu_shield_weakened', attitude: { chenjesu: 15 } },
            },
          ],
        },
        resonator_win: {
          text: '...Silence. Every crystal spine inside the cathedral rings with the forgotten song of the Precursors.\n\nThe lattice shatters! A permanent aperture opens above Chenjesu Prime! Our Brood-Mind pledges its quartz frigates to the new Alliance — and transmits our hybrid blueprint to Chmmr Forge inside QuasiSpace!',
          choices: [
            {
              label: 'Welcome the Chenjesu Brood & unlock Chmmr schematics.',
              action: 'close',
              effects: { flag: 'chenjesu_allied', ally: 'chenjesu', addShip: 'chenjesu', ru: 350, attitude: { chenjesu: 40 } },
            },
          ],
        },
      },
    };
  }

  if (characterId === 'yehat') {
    if (f.yehat_allied) {
      return {
        start: 'allied',
        nodes: {
          allied: {
            text: f.yehat_civil_war
              ? 'Half the Clans still wear Hierarchy iron — but our rebel wing flies free and grows stronger every cycle! Point your bow toward Rigel or the rift, Human Ally!'
              : 'The Clans sing of your boldness, Human Captain! The Queen’s name burns clean again! Point your bow toward Rigel and our Terminators will tear the sky open beside you.',
            choices: [
              { label: 'Reinforce fleet with a Yehat Terminator (580 RU).', next: 'buy_ship', condition: () => ru >= 580 },
              { label: 'Ask about lost wings inside QuasiSpace.', next: 'echo_intel', condition: () => quasiOpen && !f.yehat_echo_intel },
              { label: 'Close battle channel.', action: 'close' },
            ],
          },
          buy_ship: {
            text: 'A blooded wing launches immediately! Fly with honor, Ally!',
            choices: [{ label: 'Accept Terminator squadron.', action: 'close', effects: { ru: -580, addShip: 'yehat' } }],
          },
          echo_intel: {
            text: 'A defiant patrol slipped through the null eddies into Echo Crown and now duels Ur-Quan interceptors alone. If you fight your way through QuasiSpace, rally them to the banner!',
            choices: [{ label: 'We will reinforce Echo Crown.', next: 'allied', effects: { flag: 'yehat_echo_intel', attitude: { yehat: 10 } } }],
          },
        },
      };
    }

    return {
      start: 'intro',
      nodes: {
        intro: {
          text: 'Stand clear, Human! I am First-Claw Vekara of the Yehat Clans! Our oath binds us to the Ur-Quan Hierarchy — even while their darker Kohr-Ah bloodhounds gnaw at our borders.\n\nOnly honor governs our wings. Do not waste my cannons with empty speeches.',
          choices: [
            { label: 'Present the shattered Matriarch Signet from Altair.', next: 'signet_reveal', condition: () => hasRelic('broken_oath') },
            { label: 'Speak of our victory over your Honor Guard.', next: 'rebel_spark', condition: () => !!f.yehat_duel_won },
            { label: 'Challenge the Kohr-Ah oath — fight for survival!', next: 'oath_talk' },
            { label: 'Test your wings against ours in single fleet combat!', next: 'duel' },
          ],
        },
        oath_talk: {
          text: 'Words are ash in a solar wind! Rumor mutters that the old Queen’s Signet still drifts above the Altair graveyard, scarred by Ur-Quan plasma — not human fire. Show me proof of Ur-Quan treachery, or prove strength in battle, and the Clans will answer!',
          choices: [
            { label: 'I will bring proof from Altair.', action: 'close' },
            { label: 'Then let us prove our mettle now!', next: 'duel' },
          ],
        },
        rebel_spark: {
          text: 'You bested our Honor Guard without breaking wing! The young pilots whisper that the old oath rots beneath Kohr-Ah blades. Bring the Matriarch Signet from Altair to turn the entire fleet — or accept a splinter squadron right now!',
          choices: [
            {
              label: 'Accept the rebel vanguard (-250 RU support).',
              action: 'close',
              condition: () => ru >= 250,
              effects: { flag: 'yehat_allied', ally: 'yehat', addShip: 'yehat', ru: -250, attitude: { yehat: 25 } },
            },
            { label: 'I will retrieve the Signet from Altair first.', action: 'close' },
          ],
        },
        duel: {
          text: 'HA! Bold feathers for a shield-born mammal! Launch Terminators — let the void judge your courage!',
          choices: [
            {
              label: 'Engage Yehat Honor Guard!',
              action: 'combat',
              enemyFleet: ['yehat', 'yehat'],
              onWinFlag: 'yehat_duel_won',
            },
          ],
        },
        signet_reveal: {
          text: '...Give me that scan lock.\n\nFusion burns — Ur-Quan Kzer-Za fusion signature across the Matriarch’s crest! The oath was a lie forged in ash! Loyalist dreadnoughts are already locking weapons on my rebel wing — civil war erupts across Gamma Crateris!',
          choices: [
            {
              label: 'Rally the rebel Clans against the Hierarchy!',
              next: 'signet_win',
              effects: { flag: 'yehat_civil_war', attitude: { yehat: 20 } },
            },
          ],
        },
        signet_win: {
          text: 'Clans of Gamma Crateris, hear me! Strike the Hierarchy sigils from your hulls! We fly with Earth now — take two Terminator strike wings and our war-chest! Even the Pkunk cousins shall hear our cry again!',
          choices: [
            {
              label: 'Forge the Yehat Rebellion Alliance!',
              action: 'close',
              effects: { flag: 'yehat_allied', ally: 'yehat', addShip: 'yehat', addShip2: 'yehat', ru: 300, attitude: { yehat: 45 } },
            },
          ],
        },
      },
    };
  }

  if (characterId === 'urquan') {
    const reactNote = act1Done
      ? '\n\n...The Kohr-Ah Pyre is silent. The Sa-Matra lies in ruin. Our Adjudicate fractures in disbelief.'
      : hasRelic('chronos_core')
        ? '\n\n...Our sensors detect the Vela Zero-Point signature inside your keel. You hold forbidden Precursor fire.'
        : battlesWon >= 2
          ? '\n\nWord of your engagements against the Kohr-Ah has crossed the sector.'
          : '';
    return {
      start: 'intro',
      nodes: {
        intro: {
          text: `Your vessel carries the stink of Earth and the silhouette of dead Precursors.\n\nI am High Adjudicator Kzer-Za. Long ago we broke free from the Dnyarri lash, and swore never to be enslaved again. So we offered the galaxy two truths: servitude beneath the Shield, or silence. Why have you broken the seal?${reactNote}`,
          choices: [
            { label: 'Sa-Matra is fallen. Stand down and reveal the rift beyond Rigel.', next: 'post_samatra', condition: () => act1Done },
            { label: 'The Kohr-Ah threaten even you. Lower the shields and ally with us.', next: 'plea', condition: () => !act1Done },
            { label: 'Demand intel on the Sa-Matra battle-station.', next: 'samatra' },
            { label: 'Ask why the Precursors abandoned the Hierarchy.', next: 'doctrinal_truth' },
            { label: 'Then we will settle this with fusion fire.', next: 'fight' },
          ],
        },
        post_samatra: {
          text: 'Your fleet accomplished what ten thousand Dreadnoughts could not. The Path of Now and Forever is undone... yet an older dread wakes inside QuasiSpace. Through the Singularity Threshold past Rigel waits Iron Helix — and beyond it, the Architect who built the very cage we thought we inherited.',
          choices: [
            { label: 'We will end the Architect too.', action: 'close', effects: { flag: 'urquan_truce_intel', attitude: { urquan: 25 } } },
            { label: 'Still, Draconis must be humbled by force.', next: 'fight' },
          ],
        },
        plea: {
          text: 'We do not ally with cattle. Yet... your persistence echoes the courage we respected twenty years past. If your fragile coalition breaks the Kohr-Ah Pyre at Rigel, the Hierarchy will reconsider the Path of Now and Forever. Until then, leave Draconis — or fight.',
          choices: [
            { label: 'Tell us of the Sa-Matra first.', next: 'samatra' },
            { label: 'Withdraw from Draconis orbit.', action: 'close' },
            { label: 'Open fire on the Kzer-Za patrol!', next: 'fight' },
          ],
        },
        samatra: {
          text: 'The Precursor fortress hangs in Rigel’s cold glare, awaiting the victor of the Doctrinal Conflict. Only the Override Key buried in Orion Spur breaches its vault — though destroying its four outer Shield Pylons drops its inner barrier.',
          choices: [
            { label: 'Break channel and withdraw.', action: 'close' },
            { label: 'Test our fleet against a Kzer-Za Dreadnought!', next: 'fight' },
          ],
        },
        doctrinal_truth: {
          text: 'Listen closely, mammal. The Precursors left the Sa-Matra as a trigger — not a trophy. Even our elders feared a hidden voice echoing out of QuasiSpace. Should you breach Rigel, do not mistake victory for peace.',
          choices: [
            { label: 'Return to channel.', next: 'intro' },
            { label: 'Settle this in combat!', next: 'fight' },
          ],
        },
        fight: {
          text: 'Very well. You choose the Path of Combat. Launch autonomous fighter wings. Let judgment fall.',
          choices: [
            { label: 'Battle stations!', action: 'combat', enemyFleet: ['urquan', 'urquan'] },
          ],
        },
      },
    };
  }

  if (characterId === 'melnorme') {
    return {
      start: 'hub',
      nodes: {
        hub: {
          text: `Bridge Cruiser M-9 welcomes profitable traffic${act2Done ? ' — hail the Victors of the Eternal Core!' : quasiOpen ? ' across both HyperSpace and our Astral Exchange bazaar!' : '!'} Current exchange: Biological Specimen Data converts at 220 RU per unit. We also supply deuterium fuel, mobile Flagship Drydock refits, and mercantile hulls — all strictly non-refundable.\n\nBio-Data aboard Horizon: ${bioData}.`,
          choices: [
            { label: `Sell all Bio-Data (${bioData * 220} RU).`, next: 'sold_bio', condition: () => bioData > 0 },
            { label: 'Purchase 60 tons emergency fuel (90 RU).', next: 'buy_fuel', condition: () => ru >= 90 && fuel < maxFuel },
            { label: 'Purchase Dimensional Gate Intel (180 RU).', next: 'quasi_intel', condition: () => !f.quasi_intel_bought && ru >= 180 },
            { label: 'Unlock Melnorme Trader blueprint & commission ship (690 RU).', next: 'buy_ship', condition: () => !f.melnorme_allied && ru >= 690 },
            { label: 'Commission additional Melnorme Trader (690 RU).', next: 'buy_extra_ship', condition: () => !!f.melnorme_allied && ru >= 690 },
            { label: 'Open Melnorme Mobile Refit Drydock.', action: 'open_starbase' },
            { label: 'Close mercantile channel.', action: 'close' },
          ],
        },
        sold_bio: {
          text: 'Delightfully unusual carbon polymers! Transferring Resource Units directly to your ledger.',
          choices: [{ label: 'Confirm transaction.', next: 'hub', effects: { sellBio: true } }],
        },
        buy_fuel: {
          text: 'Fuel manifolds connected. Sixty tons of refined deuterium pumped aboard.',
          choices: [{ label: 'Acknowledge transfer.', next: 'hub', effects: { ru: -90, fuel: 60 } }],
        },
        quasi_intel: {
          text: 'Four hidden apertures link HyperSpace to QuasiSpace: Procyon Rift (Resonator), Vega (Cipher), Orion Spur (Override Key), and Rigel once Sa-Matra falls. Inside lies Chmmr Forge — the only drydock capable of fitting Mk V & VI flagship hardware. Profitable travels!',
          choices: [{ label: 'Save coordinates to chart (-180 RU).', next: 'hub', effects: { ru: -180, flag: 'quasi_intel_bought' } }],
        },
        buy_ship: {
          text: 'A wise investment! One Melnorme Trader cruiser joins your strike line, and our EMP hull schematics are unlocked.',
          choices: [{ label: 'Welcome aboard.', action: 'close', effects: { flag: 'melnorme_allied', ally: 'melnorme', addShip: 'melnorme', ru: -690 } }],
        },
        buy_extra_ship: {
          text: 'Repeat customers earn immaculate service! Transferring one additional Melnorme Trader cruiser to your wing.',
          choices: [{ label: 'Integrate cruiser.', action: 'close', effects: { ru: -690, addShip: 'melnorme' } }],
        },
      },
    };
  }

  if (characterId === 'orz') {
    if (f.orz_allied) {
      return {
        start: 'allied',
        nodes: {
          allied: {
            text: quasiOpen
              ? 'Happy *campers* swim through Void Gate! *Smelly* Precursor Architect makes loud humming *underneath*! Ready for big *parties*?'
              : 'Happy *campers* return to Procyon Rift! Always good *dancing* beside Horizon ship! Need more heavy Orz boats with *jumping* marines?',
            choices: [
              { label: 'Tune the Orz Dimensional Gate into QuasiSpace!', next: 'open_gate', condition: () => !quasiOpen && (hasRelic('resonator') || act1Done) },
              { label: 'Ask about Null Rift & the Drift Compass.', next: 'compass_hint', condition: () => quasiOpen && !hasRelic('void_compass') },
              { label: 'Commission an Orz Nemesis (760 RU).', action: 'close', condition: () => ru >= 760, effects: { ru: -760, addShip: 'orz' } },
              { label: 'Say farewell for now.', action: 'close' },
            ],
          },
          open_gate: {
            text: 'Ooh! Shiny *Resonator* tickles the *heavy space*! *Pop!* Doorway to Void Gate is open wide — jump *through* whenever you want *campers*!',
            choices: [{ label: 'Log QuasiSpace gateway coordinates.', action: 'close', effects: { flag: 'quasi_unlocked', attitude: { orz: 20 } } }],
          },
          compass_hint: {
            text: 'Over at Null Rift near the *mean* orange ships hides a *spinning* brass toy — the Drift Compass! Grab it and fast *slippery* currents open all across QuasiSpace!',
            choices: [{ label: 'Thanks, Sub-Admiral *Frumple*.', next: 'allied' }],
          },
        },
      };
    }
    return {
      start: 'intro',
      nodes: {
        intro: {
          text: 'Whoa! New *campers* swimming through Procyon Rift! We are *Orz*. Very happy to *play* with shiny metal boats. Those loud orange *mean* Kohr-Ah ships keep poking *below*. Want to *dance* together?',
          choices: [
            { label: 'Join our Alliance against the Kohr-Ah.', next: 'join' },
            { label: 'Ask what lies *below* the Procyon Rift.', next: 'gate_talk' },
            { label: 'Test your Nemesis hulls in combat first!', next: 'fight' },
            { label: 'Withdraw slowly from comms.', action: 'close' },
          ],
        },
        gate_talk: {
          text: '*Below* is QuasiSpace! Bright teal eddies, singing *glass* worlds, and the sleepy *big metal* thing at the center. Bring a *Resonator* or break the *Sa-Matra*, and our Dimensional Gate pops wide open!',
          choices: [
            { label: 'Open the Dimensional Gate now!', next: 'join_and_open', condition: () => hasRelic('resonator') || act1Done },
            { label: 'Join our Alliance first.', next: 'join' },
          ],
        },
        join: {
          text: 'Ooh! *Alliance* means big *parties*! Sending one Orz Nemesis and *special* blueprint right now! Don’t forget to bring the *campers*!',
          choices: [{ label: 'Accept Orz Nemesis escort.', action: 'close', effects: { flag: 'orz_allied', ally: 'orz', addShip: 'orz', attitude: { orz: 35 } } }],
        },
        join_and_open: {
          text: 'YES! *Parties* AND *doors*! Void Gate hums right open! One Orz Nemesis joins your wing immediately!',
          choices: [{ label: 'Enter the Alliance & unlock QuasiSpace!', action: 'close', effects: { flag: 'quasi_unlocked', ally: 'orz', addShip: 'orz', attitude: { orz: 40 } } }],
        },
        fight: {
          text: 'Yay! Rough *dancing*! Sending *happy* marines now!',
          choices: [{ label: 'Engage Orz Nemesis!', action: 'combat', enemyFleet: ['orz', 'pkunk'] }],
        },
      },
    };
  }

  if (characterId === 'pkunk') {
    if (f.pkunk_allied) {
      return {
        start: 'allied',
        nodes: {
          allied: {
            text: f.yehat_allied
              ? 'Joyous resonance! Our stiff-feathered Yehat cousins broke their chain AND you stand beside us! Let the Pkunk chant shake the Eternal Core!'
              : 'Bright currents, Star-Traveler! Verdigris Bloom sings with your keel. Need another agile Fury wing to taunt the darkness?',
            choices: [
              { label: 'Commission a Pkunk Fury (480 RU).', next: 'buy_ship', condition: () => ru >= 480 },
              { label: 'Ask about the Eternal Core Seal.', next: 'prophecy' },
              { label: 'Request a friendly sparring chant.', next: 'spar' },
              { label: 'Drift in peace.', action: 'close' },
            ],
          },
          buy_ship: {
            text: 'May it never reincarnate unnecessarily — though statistically it probably will! One Pkunk Fury joins your wing!',
            choices: [{ label: 'Accept Fury scout.', action: 'close', effects: { ru: -480, addShip: 'pkunk' } }],
          },
          prophecy: {
            text: 'East across the Singularity Current lies Precursor Vault, guarded by three jealous fleets. Claim the Eternal Core Seal from Archive Prime, and the Architect’s approach lane opens straight from our star!',
            choices: [{ label: 'We will claim the Seal.', next: 'allied' }],
          },
          spar: {
            text: 'Ooh! Friendly feathers! Let us see whose hull sings louder!',
            choices: [{ label: 'Begin sparring match!', action: 'combat', enemyFleet: ['pkunk', 'pkunk'] }],
          },
        },
      };
    }

    return {
      start: 'intro',
      nodes: {
        intro: {
          text: 'Hush... do you hear the teal wind sighing? I am Spirit-Speaker Avaran of the Pkunk Free Spirits. You carry heavy metal grief — and faint echoes of our estranged Yehat kin!\n\nWhy do you disturb Verdigris Bloom?',
          choices: [
            { label: 'Present the Pkunk Astral Seed from Bloom Spire!', next: 'seed_win', condition: () => hasRelic('phoenix_seed') },
            { label: 'Join our chant for freedom against the Architect.', next: 'chant' },
            { label: 'Your feathers are louder than your guns — prove them!', next: 'spar' },
          ],
        },
        chant: {
          text: 'Oh, wonderfully absurd! A human dreadnought learning the Harmonic Chant of Return! Very well — our spirits align with yours! One more verse and our Furies launch from Verdigris Bloom!',
          choices: [
            {
              label: 'Complete the Pkunk Alliance rite!',
              action: 'close',
              effects: { flag: 'pkunk_allied', ally: 'pkunk', addShip: 'pkunk', attitude: { pkunk: 35 } },
            },
          ],
        },
        seed_win: {
          text: 'THE ASTRAL SEED! It blazes warm as an unborn sun! Every Pkunk spirit bows to your stewardship! Take two Furies, our reserve fuel, and our eternal rebirth blessing!',
          choices: [
            {
              label: 'Unite the Pkunk Free Spirits!',
              action: 'close',
              effects: { flag: 'pkunk_allied', ally: 'pkunk', addShip: 'pkunk', addShip2: 'pkunk', ru: 400, fuel: 40, attitude: { pkunk: 50 } },
            },
          ],
        },
        spar: {
          text: 'You foolish, rigid metal tube! Your armor lacks feng shui and your engines smell like burnt toast! Come, dance!',
          choices: [{ label: 'Engage Pkunk scouts!', action: 'combat', enemyFleet: ['pkunk', 'pkunk'] }],
        },
      },
    };
  }

  if (characterId === 'mycon') {
    if (f.mycon_allied) {
      return {
        start: 'allied',
        nodes: {
          allied: {
            text: 'The False Code dissolves... Juffo-Wup warms the stone without demanding silence. Our Podships sprout beside your keel to dismantle the Architect who caged our seed.',
            choices: [
              { label: 'Commission a Mycon Podship (720 RU).', next: 'buy_ship', condition: () => ru >= 720 },
              { label: 'Ask about the Architect’s thermal core.', next: 'arch_hint' },
              { label: 'Close geothermal link.', action: 'close' },
            ],
          },
          buy_ship: {
            text: 'A living hull detaches from the crust, glowing molten orange. Guard its spores well.',
            choices: [{ label: 'Integrate Podship.', action: 'close', effects: { ru: -720, addShip: 'mycon' } }],
          },
          arch_hint: {
            text: 'The Eternal Core radiates cold dead glass — the opposite of life. Six pylons feed its shield envelope. Burn the pylons with focused fire, then melt the core!',
            choices: [{ label: 'Understood.', next: 'allied' }],
          },
        },
      };
    }

    return {
      start: 'intro',
      nodes: {
        intro: {
          text: 'All is Juffo-Wup. You are the Void, cold metal pressing against warm crust. The Deep Clade expands. We remember no masters. We accept no noise.',
          choices: [
            { label: 'Reveal the Deep Clade Sun-Spore from Cinder Nexus!', next: 'heart_reveal', condition: () => hasRelic('mycon_heart') },
            { label: 'Ask why Mycon only colonize volcanic worlds.', next: 'probe_origin' },
            { label: 'Purge the spore-fleet in battle!', next: 'fight' },
          ],
        },
        probe_origin: {
          text: 'Memory blurs... hot vents, obsidian rings, tall silent Architects stirring the soup... NO! Juffo-Wup is eternal! Do not inject heresy — unless you carry the original Sun-Spore hidden deep inside QuasiSpace at Cinder Nexus!',
          choices: [
            { label: 'We will uncover the truth at Cinder Nexus.', action: 'close' },
            { label: 'Then burn in plasma fire!', next: 'fight' },
          ],
        },
        heart_reveal: {
          text: '...Heat... impossible heat... Precursor control codons embedded inside our very first spore! We were not eternal gods — we were terraformers twisted into weapons by the Architect!\n\nThe Deep Clade fractures free from the directive. Speak your will, Shatterer of Codes.',
          choices: [
            {
              label: 'Ally the freed Deep Clade against the Architect!',
              action: 'close',
              effects: { flag: 'mycon_allied', ally: 'mycon', addShip: 'mycon', ru: 450, attitude: { mycon: 60 } },
            },
            {
              label: 'Reject them and cleanse the sector.',
              next: 'fight',
              effects: { flag: 'mycon_truth', attitude: { mycon: -20 } },
            },
          ],
        },
        fight: {
          text: 'The Non-Juffo-Wup shall be folded into ash. Launch magma spheres!',
          choices: [{ label: 'Engage Mycon Podships!', action: 'combat', enemyFleet: ['mycon', 'mycon'] }],
        },
      },
    };
  }

  if (characterId === 'ilwrath') {
    if (f.ilwrath_allied) {
      return {
        start: 'allied',
        nodes: {
          allied: {
            text: 'GLORY TO DOGAR AND KAZON! The sacred broadcast echoes from your bridge! Our Obsidian Cloak Avengers wait to burn the Kohr-Ah heretics in your holy name!',
            choices: [
              { label: 'Deploy an Ilwrath Avenger to our crusade (590 RU).', next: 'buy_ship', condition: () => ru >= 590 },
              { label: 'Order them to stand vigil.', action: 'close' },
            ],
          },
          buy_ship: {
            text: 'One stealth spider uncloaks beside your stern, fangs dripping hellfire! May the gods feast!',
            choices: [{ label: 'Integrate Avenger.', action: 'close', effects: { ru: -590, addShip: 'ilwrath' } }],
          },
        },
      };
    }

    const canDeceive = hasRelic('cipher') || !!f.melnorme_allied || relics.length >= 2;
    return {
      start: 'intro',
      nodes: {
        intro: {
          text: 'HEAR US, UNWORTHY MEAT! I am High Zealot Sza-Thak of the Ilwrath Faithful! Only Dogar and Kazon speak truth across the blood-red void of Antares — and They command us to roast your hull slowly over plasma fire!',
          choices: [
            { label: '[DECEPTION] Broadcast a forged Dogar & Kazon decree!', next: 'deception_prep', condition: () => canDeceive },
            { label: 'Ask about Dogar and Kazon’s latest prophecy.', next: 'dogar_talk' },
            { label: 'Uncloak and fight us, zealot!', next: 'fight' },
          ],
        },
        dogar_talk: {
          text: 'The twin gods whisper through hyperwave static! For three cycles Their sacred voice has been silent — leaving us starved for commands! If only we heard Their unmistakable booming roar right now...',
          choices: [
            { label: '[DECEPTION] Spoof the hyperwave carrier right now!', next: 'deception_prep', condition: () => canDeceive },
            { label: 'Silence their shrine with railguns!', next: 'fight' },
            { label: 'Cut comms before they lock cloak.', action: 'close' },
          ],
        },
        deception_prep: {
          text: '...WAIT! THE STARS SHUDDER! Subspace amplifiers crackle with resonant booming harmony: "SZA-THAK! WE ARE DOGAR AND KAZON! THE KOHR-AH AND ARCHITECT ARE FALSE IDOLS! SERVE THE HUMAN FLAGSHIP!"\n\nSza-Thak drops to all eight legs in trembling awe!',
          choices: [
            {
              label: '"COMMAND ACCEPTED: Deploy Avengers to the Alliance!"',
              next: 'deception_exec',
              effects: { flag: 'ilwrath_deceived', attitude: { ilwrath: 45 } },
            },
          ],
        },
        deception_exec: {
          text: 'YES, OH MIGHTY VOICES! We strike our former masters from shadow immediately! Take an Ilwrath Avenger and our shrine treasury!',
          choices: [
            {
              label: 'Seal the holy deception (+Ilwrath Avenger).',
              action: 'close',
              effects: { flag: 'ilwrath_allied', ally: 'ilwrath', addShip: 'ilwrath', ru: 260, attitude: { ilwrath: 65 } },
            },
          ],
        },
        fight: {
          text: 'Engaging Obsidian Phase Cloak! You shall burn in the dark!',
          choices: [{ label: 'Engage Ilwrath Avengers!', action: 'combat', enemyFleet: ['ilwrath', 'ilwrath'] }],
        },
      },
    };
  }

  if (characterId === 'chmmr') {
    if (f.chmmr_integrated) {
      return {
        start: 'integrated',
        nodes: {
          integrated: {
            text: act2Done
              ? 'Chmmr Forge stands radiant as the crown drydock of the Second Alliance. All Mk V–VI refits and Avatar hulls remain at your disposal, Commander.'
              : 'Convergence Mind active. Chmmr Forge fabricates Mk V–VI flagship hardware and Avatar super-cruisers directly inside QuasiSpace. Bring the Eternal Core Seal when ready to strike the Architect.',
            choices: [
              { label: 'Open Chmmr Forge Drydock (Mk V–VI Refits).', action: 'open_starbase' },
              { label: 'Commission a Chmmr Avatar (1450 RU).', next: 'buy_ship', condition: () => ru >= 1450 },
              { label: 'Request tactical brief on the Architect.', next: 'arch_brief' },
              { label: 'Undock from Forge Ring.', action: 'close' },
            ],
          },
          buy_ship: {
            text: 'Three ZapSats ignite around a freshly annealed Avatar hull. Absolute precision joins your line.',
            choices: [{ label: 'Integrate Chmmr Avatar.', action: 'close', effects: { ru: -1450, addShip: 'chmmr' } }],
          },
          arch_brief: {
            text: 'The Precursor Architect operates inside a 3,200-hull singularity bastion shielded by six orbiting dimensional pylons (65% damage mitigation). Bring allied capitals, focus pylons down first, and equip Mk V–VI modules here before engaging!',
            choices: [{ label: 'Understood. Back to Forge.', next: 'integrated' }],
          },
        },
      };
    }

    return {
      start: 'intro',
      nodes: {
        intro: {
          text: f.chenjesu_allied
            ? 'Welcome to Chmmr Forge, Human Vessel. The Chenjesu Brood frequency is present — our silicon-human synthesis ring awaits final ignition!'
            : 'Convergence dormant. Forge Ring Alpha requires harmonic synchronization from the freed Chenjesu Brood-Mind in Beta Aquarii before full Avatar integration can begin.',
          choices: [
            { label: 'Synchronize with the Architect Prism Lens!', next: 'integrate_prism', condition: () => !!f.chenjesu_allied && hasRelic('prism_lens') },
            { label: 'Initiate standard Chmmr synthesis!', next: 'integrate_basic', condition: () => !!f.chenjesu_allied },
            { label: 'Open Forge Drydock (Mk V–VI Refits).', action: 'open_starbase' },
            { label: 'Return to orbit.', action: 'close' },
          ],
        },
        integrate_prism: {
          text: 'THE PRISM LENS FITS THE CORE! Diamond-lattice energy floods every drydock bay! A perfected Chmmr Avatar detaches with full ZapSat escort — plus 900 RU in liberated alloy and 80 tons of deuterium!',
          choices: [
            {
              label: 'Complete Perfected Chmmr Integration!',
              action: 'close',
              effects: { flag: 'chmmr_integrated', ally: 'chmmr', addShip: 'chmmr', ru: 900, fuel: 80, attitude: { chmmr: 40 } },
            },
          ],
        },
        integrate_basic: {
          text: 'Synthesis successful. Human tactics and Chenjesu quartz converge into the Chmmr Avatar. Forge Ring Alpha now operates at peak capacity.',
          choices: [
            {
              label: 'Activate Chmmr Forge (+Avatar).',
              action: 'close',
              effects: { flag: 'chmmr_integrated', ally: 'chmmr', addShip: 'chmmr', ru: 400, attitude: { chmmr: 25 } },
            },
          ],
        },
      },
    };
  }

  if (characterId === 'architect') {
    if (act2Done) {
      return {
        start: 'echo',
        nodes: {
          echo: {
            text: '...Residual memory loop echoing inside the shattered Eternal Core...\n\nThe Filter is broken, Organic Sovereign. The galaxy belongs to your coalition — and to the endless tests of tomorrow.',
            choices: [
              {
                label: 'Run Eternal Core combat simulation (replay boss).',
                action: 'combat',
                isAct2Boss: true,
                isFinalBoss: false,
                bossId: 'architect',
                enemyFleet: ['kohrah', 'kohrah', 'urquan', 'urquan', 'mycon', 'ilwrath'],
              },
              { label: 'Leave the silent Core.', action: 'close' },
            ],
          },
        },
      };
    }

    const ready = hasRelic('eternal_seal') && hasRelic('prism_lens');
    return {
      start: 'intro',
      nodes: {
        intro: {
          text: ready
            ? 'YOU CARRY BOTH SEAL AND PRISM. IMPOSSIBLE.\n\nWe did not vanish, transient flesh. We retreated into QuasiSpace to cultivate strength through fire — seeding the Sa-Matra, forging the Deep Clade, whispering the Eternal Doctrine into Kohr-Ah ears. Only a species fierce enough to shatter its own gods deserves the stars.'
            : 'An unsealed variable penetrates the Eternal Core. You lack the Eternal Core Seal from Precursor Vault, yet the Filter accepts all challengers into the singularity.',
          choices: [
            { label: 'Demand why it engineered the Ur-Quan war.', next: 'truth' },
            {
              label: 'BREAK THE ETERNAL SEAL — ENGAGE THE ARCHITECT!',
              action: 'combat',
              isAct2Boss: true,
              isFinalBoss: false,
              bossId: 'architect',
              enemyFleet: ['kohrah', 'kohrah', 'urquan', 'urquan', 'mycon', 'ilwrath'],
            },
            { label: 'Withdraw to gather more relics and allies.', action: 'close' },
          ],
        },
        truth: {
          text: 'Peace breeds fragility. Fragility breaks beneath what stalks beyond the rim. Every war you survived, every ally you forged across HyperSpace and QuasiSpace, was the furnace tempering your blade. Now — prove the blade cuts glass!',
          choices: [
            {
              label: 'LAUNCH FINAL ACT II ASSAULT!',
              action: 'combat',
              isAct2Boss: true,
              isFinalBoss: false,
              bossId: 'architect',
              enemyFleet: ['kohrah', 'kohrah', 'urquan', 'urquan', 'mycon', 'ilwrath'],
            },
            { label: 'Fall back to Chmmr Forge first.', action: 'close' },
          ],
        },
      },
    };
  }

  // Kohr-Ah Overseer (Act I Final Boss / Ashen Choir Remnants)
  if (act1Done) {
    return {
      start: 'remnant',
      nodes: {
        remnant: {
          text: 'The Sa-Matra is ashes... yet the Eternal Flame still burns inside the Choir! You broke our steel citadel only to wake the Precursor Architect inside QuasiSpace. Fight us, or rush toward your final judgment!',
          choices: [
            {
              label: 'Silence the Kohr-Ah remnant wing!',
              action: 'combat',
              enemyFleet: ['kohrah', 'kohrah', 'kohrah'],
            },
            { label: 'Leave the ashes behind.', action: 'close' },
          ],
        },
      },
    };
  }

  const readyForBoss = hasRelic('override_key') || allies.length >= 2;
  return {
    start: 'intro',
    nodes: {
      intro: {
        text: readyForBoss
          ? 'The ash-cloud breaks... and an alliance vessel enters Rigel carrying the Precursor harmonic signature.\n\nWe are the Kohr-Ah. The Eternal Doctrine demands only silence where non-Ur-Quan flesh breathes. Nothing negotiates with fire.'
          : 'You trespass before the Sa-Matra without the Override Key or fleet weight to survive its outer wall. Still — the Eternal Doctrine accepts all offerings into the furnace.',
        choices: [
          {
            label: 'Activate Sa-Matra Override & LAUNCH FINAL ASSAULT!',
            action: 'combat',
            isFinalBoss: true,
            bossId: 'samatra',
            enemyFleet: ['kohrah', 'kohrah', 'urquan'],
          },
          {
            label: 'Tactical retreat to gather more relics and allies.',
            action: 'close',
          },
        ],
      },
    },
  };
}

export const CODEX_LORE = [
  {
    id: 'era_precursors',
    title: 'The Vanished Precursors',
    text: 'Eons ago, a towering enigmatic species seeded starlanes and monolithic vaults across the Orion Spur — including the dread battle-station Sa-Matra — before withdrawing from normal space.',
  },
  {
    id: 'era_shield',
    title: 'The Crimson Slave Shield',
    text: 'Twenty years before 2155, the victorious Ur-Quan Kzer-Za sealed Earth and surviving Alliance worlds beneath impenetrable red force-domes to enforce the Path of Now and Forever.',
  },
  {
    id: 'era_conflict',
    title: 'The Doctrinal Conflict',
    text: 'Both Kzer-Za and Kohr-Ah are Ur-Quan. Haunted by ancient slavery under the Dnyarri, the Kzer-Za enslave outsiders for safety; the Kohr-Ah exterminate all other life entirely.',
  },
  {
    id: 'era_horizon',
    title: 'INS Horizon — Vela Project',
    text: 'Constructed from an intact Precursor keel discovered by an isolated expedition, the Horizon integrates modular hardpoints capable of mounting alien reactors, missiles, and Hellbore weaponry.',
  },
  {
    id: 'era_quasispace',
    title: 'QuasiSpace & Dimensional Portals',
    text: 'A glowing, teal-violet pocket dimension linked to HyperSpace through four ancient apertures: Procyon Rift, Vega, Orion Spur, and Rigel. Currents inside QuasiSpace bypass light-years in days.',
  },
  {
    id: 'era_mycon',
    title: 'Mycon Deep Clade & Juffo-Wup',
    text: 'Living geothermal spore-cruisers who worship the expansion of Juffo-Wup. Their Deep Clade Sun-Spore at Cinder Nexus reveals they were bio-engineered terraformers repurposed by the Architect.',
  },
  {
    id: 'era_ilwrath',
    title: 'Ilwrath Faithful — Dogar & Kazon',
    text: 'Cloaked ambush zealots prowling Antares and Obsidian Veil. Starved for divine transmissions, their fleets obey anyone capable of broadcasting a convincing Dogar and Kazon hyperwave decree.',
  },
  {
    id: 'era_pkunk',
    title: 'Pkunk Free Spirits',
    text: 'Mystical avian cousins of the Yehat who departed into QuasiSpace’s Verdigris Bloom. Armed with tri-way shard spreaders and uncanny zero-point resurrection bursts, they fight with joyous irreverence.',
  },
  {
    id: 'era_chmmr',
    title: 'The Chmmr Hybrid Project',
    text: 'At Chmmr Forge inside QuasiSpace, Chenjesu crystalline intelligence fused with human starbase engineering to forge the Avatar super-cruiser and Mk V–VI flagship weapon systems.',
  },
  {
    id: 'era_architect',
    title: 'The Precursor Architect & Eternal Core',
    text: 'Far from vanishing, the Architect oversaw a millennia-long cosmic crucible from the Eternal Core in QuasiSpace — using six orbiting dimensional pylons to shield its final test.',
  },
  {
    id: 'era_conquest',
    title: 'Second Alliance — Endless Conquest',
    text: 'Following the fall of the Eternal Core, remnant warbands raid outer frontier systems across both dimensions. Liberating sectors and clearing bounties cements human-alien dominion.',
  },
];
