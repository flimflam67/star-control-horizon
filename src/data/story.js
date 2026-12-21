// Branching alien diplomacy scripts, missions, and Codex lore for STAR CONTROL: HORIZON.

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
};

export const INITIAL_MISSIONS = [
  {
    id: 'mine_and_refit',
    title: 'Rebuild the INS Horizon',
    summary: 'Survey nearby planets (Alpha Centauri or Epsilon Eridani) to harvest Resource Units, then refit Flagship weapons and fuel at Sol Starbase.',
    category: 'MAIN',
  },
  {
    id: 'spathi_contact',
    title: 'Investigate Proxima Beacon',
    summary: 'Investigate the repeating distress signal at Proxima. Secure Spathi intelligence or escort raiders for the Alliance fleet.',
    category: 'ALLIANCE',
  },
  {
    id: 'chenjesu_resonator',
    title: 'Free the Chenjesu Brood',
    summary: 'Recover the Precursor Harmonic Resonator in Tau Ceti, then deliver it to Beta Aquarii to align the Chenjesu Broodhome fleet.',
    category: 'ALLIANCE',
  },
  {
    id: 'yehat_rebellion',
    title: 'Break the Yehat Oath',
    summary: 'Recover the Yehat Matriarch Signet in the Altair wreck field and present it to First-Claw Vekara at Gamma Crateris.',
    category: 'ALLIANCE',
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
    summary: 'Lead your assembled coalition fleet into Rigel before the Kohr-Ah Eternal Doctrine reaches Sol.',
    category: 'MAIN',
  },
];

// Dialogue trees evaluated dynamically against game state (flags, relics, RU, allies, kohrahProgress).
export function getDialogueTree(characterId, state) {
  const f = state.flags;
  const hasRelic = (id) => state.relics.includes(id);

  if (characterId === 'hayes') {
    const startNode = f.hayes_briefed ? 'hub' : 'intro';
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
          text: state.allies.length >= 2
            ? `Dockyard telemetry confirms ${state.allies.length} allied species have broken Ur-Quan control and joined our fleet net. Earth holds steady, Captain. Refuel, repair, and strike Rigel when ready.`
            : 'INS Horizon docking clamps locked. Orbital fabrication bays are standing by for RU conversion. What are your orders, Captain?',
          choices: [
            { label: 'Review strategic objectives & Kohr-Ah threat.', next: 'briefing' },
            { label: 'Report on our Precursor relics.', next: 'relic_report', condition: () => state.relics.length > 0 },
            { label: 'Request emergency fuel & cruiser requisition (once).', next: 'supply_grant', condition: () => !f.hayes_supply },
            { label: 'Open Starbase Drydock & Fleet Management.', action: 'open_starbase' },
            { label: 'Undock and return to orbit.', action: 'close' },
          ],
        },
        briefing: {
          text: 'Priority one: Mine heavy metals in Alpha Centauri or Epsilon Eridani to upgrade the Horizon’s weapons and fuel tanks. Priority two: Make contact with the Spathi in Proxima, locate the Precursor Resonator in Tau Ceti to aid the Chenjesu in Beta Aquarii, and retrieve the royal Signet from Altair to turn the Yehat Clans.\n\nOnce you recover the Sa-Matra Override Key from Orion Spur, lead the combined fleet into Rigel.',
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
        relic_report: {
          text: `Science teams are cataloging ${state.relics.length} Precursor artifact(s) aboard your vault. Keep hunting the anomalies in Tau Ceti, Altair, Cygnus Rift, Kepler-442, and Orion Spur — every piece unlocks an ally or weapon against the Sa-Matra.`,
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
      },
    };
  }

  if (characterId === 'spathi') {
    if (f.spathi_allied) {
      return {
        start: 'allied',
        nodes: {
          allied: {
            text: 'Oh! Oh great and terrifyingly bold human Captain! Please tell me you didn’t bring any Kohr-Ah behind you on your thruster trail! Our Eluder bays are open — we’ll happily hide behind your enormous dreadnought whenever you commission more ships.',
            choices: [
              { label: 'Reassign an extra Spathi Eluder to our wing (400 RU).', next: 'buy_ship', condition: () => state.ru >= 400 },
              { label: 'Share your hidden fuel coordinates.', next: 'fuel_tip', condition: () => !f.spathi_fuel_gift },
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
            { label: 'Offer 250 RU tribute for safe-conduct & escort aid.', next: 'bribe_win', condition: () => state.ru >= 250 },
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
          text: 'By the Great Shell! A Precursor Nav-Cipher?! That bypasses every Kzer-Za patrol lane in the spur! We’re yours — completely, nervously, loyally yours! Take two Spathi Eluders and our reserve deuterium!',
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
            text: 'Resonance remains harmonious, Human Vessel. The Brood-Mind watches the red lattice thin across our sky. Should you require another Crystalline Broodhome frigate, our deep vaults await your signal.',
            choices: [
              { label: 'Commission a Chenjesu Broodhome (750 RU).', next: 'buy_ship', condition: () => state.ru >= 750 },
              { label: 'Ask about the Sa-Matra shield.', next: 'samatra' },
              { label: 'Part in harmony.', action: 'close' },
            ],
          },
          buy_ship: {
            text: 'A crystal lattice grows, awakens, and aligns to your Horizon flagship. Fly with silence and clear frequency.',
            choices: [{ label: 'Integrate frigate into fleet.', action: 'close', effects: { ru: -750, addShip: 'chenjesu' } }],
          },
          samatra: {
            text: 'The Precursor war-citadel at Rigel resonates at the same sub-quantum octave as the Slave Shields. Bring the Sa-Matra Override Key from Orion Spur — and bring capital firepower.',
            choices: [{ label: 'Understood.', action: 'close' }],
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
            { label: 'We recovered the Precursor Resonator from Tau Ceti!', next: 'resonator_win', condition: () => hasRelic('resonator') },
            { label: 'How can we break the Slave Shield?', next: 'hint' },
            { label: 'Transmit peace greetings from Sol.', next: 'greet' },
          ],
        },
        hint: {
          text: 'Our quartz choir remembers an ancient Precursor Resonator buried on Tau Ceti II. Bring that harmonic relic back into orbit around Beta Aquarii, and our Broodhomes will slice an aperture through the lattice and join your fleet.',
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
        resonator_win: {
          text: '...Silence. Every crystal spine inside the cathedral rings with the forgotten song of the Precursors.\n\nThe lattice fractures! A corridor opens above Chenjesu Prime! Our Brood-Mind pledges its quartz frigates to the new Alliance — one Broodhome exits dock now to fly beside the Horizon, and our designs are unlocked at Earth Starbase.',
          choices: [
            {
              label: 'Welcome the Chenjesu Brood to the Alliance.',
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
            text: 'The Clans sing of your boldness, Human Captain! The Queen’s name burns clean again! Point your bow toward Rigel and our Terminators will tear the sky open beside you.',
            choices: [
              { label: 'Reinforce fleet with a Yehat Terminator (580 RU).', next: 'buy_ship', condition: () => state.ru >= 580 },
              { label: 'Close battle channel.', action: 'close' },
            ],
          },
          buy_ship: {
            text: 'A blooded wing launches immediately! Fly with honor, Ally!',
            choices: [{ label: 'Accept Terminator squadron.', action: 'close', effects: { ru: -580, addShip: 'yehat' } }],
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
            { label: 'Present the shattered Matriarch Signet from Altair.', next: 'signet_win', condition: () => hasRelic('broken_oath') },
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
        signet_win: {
          text: '...Give me that scan lock.\n\nFusion burns — Ur-Quan Kzer-Za fusion signature across the Matriarch’s crest! The oath was a lie forged in ash!\n\nClans of Gamma Crateris, hear me! Strike the Hierarchy sigils from your hulls! We fly with Earth now — take two Terminator strike wings and our war-chest!',
          choices: [
            {
              label: 'Forging the Yehat Rebellion Alliance!',
              action: 'close',
              effects: { flag: 'yehat_allied', ally: 'yehat', addShip: 'yehat', addShip2: 'yehat', ru: 300, attitude: { yehat: 45 } },
            },
          ],
        },
      },
    };
  }

  if (characterId === 'urquan') {
    const reactNote = hasRelic('chronos_core')
      ? '\n\n...Our sensors detect the Vela Zero-Point signature inside your keel. You hold forbidden Precursor fire.'
      : state.battlesWon >= 2
        ? '\n\nWord of your engagements against the Kohr-Ah has crossed the sector.'
        : '';
    return {
      start: 'intro',
      nodes: {
        intro: {
          text: `Your vessel carries the stink of Earth and the silhouette of dead Precursors.\n\nI am High Adjudicator Kzer-Za. Long ago we broke free from the Dnyarri lash, and swore never to be enslaved again. So we offered the galaxy two truths: servitude beneath the Shield, or silence. Why have you broken the seal?${reactNote}`,
          choices: [
            { label: 'The Kohr-Ah threaten even you. Lower the shields and ally with us.', next: 'plea' },
            { label: 'Demand intel on the Sa-Matra battle-station.', next: 'samatra' },
            { label: 'Then we will settle this with fusion fire.', next: 'fight' },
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
          text: `Bridge Cruiser M-9 welcomes profitable traffic! Current exchange: Biological Specimen Data converts at 220 RU per unit. We also supply deuterium fuel, mobile Flagship Drydock refits, and mercantile hulls — all strictly non-refundable.\n\nBio-Data aboard Horizon: ${state.bioData || 0}.`,
          choices: [
            { label: `Sell all Bio-Data (${(state.bioData || 0) * 220} RU).`, next: 'sold_bio', condition: () => (state.bioData || 0) > 0 },
            { label: 'Purchase 60 tons emergency fuel (90 RU).', next: 'buy_fuel', condition: () => state.ru >= 90 && state.fuel < state.maxFuel },
            { label: 'Unlock Melnorme Trader blueprint & commission ship (690 RU).', next: 'buy_ship', condition: () => !f.melnorme_allied && state.ru >= 690 },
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
        buy_ship: {
          text: 'A wise investment! One Melnorme Trader cruiser joins your strike line, and our EMP hull schematics are unlocked.',
          choices: [{ label: 'Welcome aboard.', action: 'close', effects: { flag: 'melnorme_allied', ally: 'melnorme', addShip: 'melnorme', ru: -690 } }],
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
            text: 'Happy *campers* return to Procyon Rift! Always good *dancing* beside Horizon ship! Need more heavy Orz boats with *jumping* marines?',
            choices: [
              { label: 'Commission an Orz Nemesis (760 RU).', action: 'close', condition: () => state.ru >= 760, effects: { ru: -760, addShip: 'orz' } },
              { label: 'Say farewell for now.', action: 'close' },
            ],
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
            { label: 'Test your Nemesis hulls in combat first!', next: 'fight' },
            { label: 'Withdraw slowly from comms.', action: 'close' },
          ],
        },
        join: {
          text: 'Ooh! *Alliance* means big *parties*! Sending one Orz Nemesis and *special* blueprint right now! Don’t forget to bring the *campers*!',
          choices: [{ label: 'Accept Orz Nemesis escort.', action: 'close', effects: { flag: 'orz_allied', ally: 'orz', addShip: 'orz', attitude: { orz: 35 } } }],
        },
        fight: {
          text: 'Yay! Rough *dancing*! Sending *happy* marines now!',
          choices: [{ label: 'Engage Orz Nemesis!', action: 'combat', enemyFleet: ['orz', 'pkunk'] }],
        },
      },
    };
  }

  // Kohr-Ah Overseer (Final Boss / Deep Patrols)
  const readyForBoss = hasRelic('override_key') || state.allies.length >= 2;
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
    text: 'Eons ago, a towering enigmatic species seeded starlanes and monolithic vaults across the Orion Spur — including the dread battle-station Sa-Matra — before vanishing without a trace.',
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
];
