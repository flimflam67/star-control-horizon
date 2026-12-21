# STAR CONTROL: HORIZON

A realistic WebGL2 browser reimagining of *Star Control II: The Ur-Quan Masters* featuring normal-mapped dynamic ship lighting, 3D ray-shaded planets and stars, multi-ship fleet battles, fleet management, flagship modular refits, an 18-system HyperSpace starmap, planetary mining & bio-surveying, branching alien diplomacy, and a procedural Web Audio soundtrack.

## Features
- **WebGL2 PBR-Style Rendering**: Milky Way nebula backdrop, ray-shaded planets & stars with atmospheric glow, rings, and hexagonal Slave Shields, normal-mapped ship hulls illuminated by dynamic weapon/explosion point lights, and under-hull plasma thruster plumes.
- **13 Playable Ship Classes + Sa-Matra Boss**: *INS Horizon*, *Earthling Cruiser*, *Chenjesu Broodhome*, *Chmmr Avatar*, *Spathi Eluder*, *Yehat Terminator*, *Pkunk Fury*, *Orz Nemesis*, *Mycon Podship*, *Ilwrath Avenger*, *Melnorme Trader*, *Ur-Quan Dreadnought*, and *Kohr-Ah Marauder*, plus the multi-pylon **Sa-Matra Citadel**.
- **Fleet Battles & Tactics**: Up to 4v4 active with reserve reinforcements, Newtonian physics, gravity wells, ship/asteroid collisions, carrier fighter docking, tactical pause (`P`), focus-fire clicking, `F1–F4` orders, `V` wedge formation, radar minimap, and retreat hyperdrive spooling.
- **Fleet Management & Diplomacy**: Veterancy ranks (`ENS` → `ACE`), ship renaming, reserve queue ordering, escort retrofit mods, modular Flagship refits at Sol/Deneb, 18 star systems, wandering patrol interceptions, derelict salvage wrecks, QuasiSpace lanes, biological surveying, Melnorme trading, 8 distinct faction contacts, and 3 manual save slots + autosave.

## Play Locally

```bash
npm install
npm run dev
```

Or build and serve the static production bundle:

```bash
npm run build
npx serve dist
```

## Controls
- **WASD / Arrow Keys**: Pilot ship / lander
- **Space / LMB**: Primary weapon (or hold to aim with mouse)
- **Shift / RMB**: Special weapon / defense system
- **Tab / 1–4**: Switch active ship in battle
- **P**: Tactical pause & click an enemy to focus fire
- **F1 / F2 / V / F3 / F4**: Engage / Escort / Wedge / Flank / Retreat spool
- **Mouse Wheel**: Combat camera zoom
- **E**: Extract lander to orbit

## Verification
```bash
npm run build
node scripts/test_simulation.mjs
```
