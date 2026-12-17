# Dead Grid

A top-down 3D extraction shooter set in a dark, post-apocalyptic sci-fi city. Drop in, loot gutted buildings, fight maintenance robots that never stopped patrolling, and reach the exfil flare before the grid seals.

**Play it in your browser: https://dead-grid.extraction-shooter.workers.dev**

![A firefight beside the Signal Bridge exfil point in the Outskirts: the scavenger's rail carbine tracer strikes a Sentinel across a sodium-lit rail yard, while a Scuttler skitters in and a tracked Warden rolls up behind a wreck](docs/screenshot.jpg)

Built with **three.js**, **Rapier** (WASM physics) and **Vite**. Everything is generated in code: every model, texture, map and sound. There are no external assets.

## Running

```powershell
npm install
npm run dev
```

Open http://localhost:5173. For a production build:

```powershell
npm run build
npm run preview
```

### Deploying

The live site is a Cloudflare Worker named `dead-grid` that serves the production build as static files (see `wrangler.jsonc`). Sign in to Cloudflare once, then build and deploy in one step:

```powershell
npx wrangler login
npm run deploy
```

## How to play

![The controls in action: moving with W A S D, sprinting with Shift, aiming and firing at a Sentinel, switching weapons with 1 2 3, reloading with R, holding E to search a crate and pressing Q to use a medkit](docs/controls.gif)

| Key | Action |
|---|---|
| W A S D | Move |
| Shift | Sprint (uses stamina) |
| Mouse / Left click | Aim / fire |
| R | Reload |
| 1 2 3 / mouse wheel | Switch weapon |
| E | Pick up; hold to search containers |
| Q | Use a medkit |
| Tab | Show backpack |
| Esc | Pause |
| M | Mute |
| F3 | Frame counter |

![Switching weapons with 1, 2 and 3: the scavenger holding the Scrap Pistol (12 / ∞), the Breacher Shotgun (6 / 48) and the Rail Carbine (30 / 180), each above its weapon panel with that slot lit](docs/weapons.jpg)

![Reloading with R: the Breacher Shotgun down to 2 / 48 after four shots, RELOADING while the shells go in, then a full 6 / 44](docs/reload.jpg)

![The title screen: DEAD GRID in amber over a dim, sodium-lit street, with Enter the hideout and Wipe progress buttons and a legend of the controls](docs/title.jpg)

**The loop:** from the title screen, enter the hideout. There, sell salvage, buy weapons and supplies, then deploy. Each raid has one active exfil point, marked on screen. Stand in the zone for 8 seconds to extract; the flare draws nearby robots. If you extract, everything you carried goes into your stash. If you die, abandon the raid or run out of time, you lose your carried kit. Progress is saved in the browser's localStorage.

![The hideout: a stash of salvage with sell buttons, the armoury offering the Rail Carbine for 900 credits, the trader's ammunition and supplies, the raid record, and map selection with the Deploy button](docs/hideout.jpg)

![The loading screen after pressing Deploy: Dropping in… over the dimmed, sodium-lit street while the raid map is built](docs/loading.jpg)

![The backpack, held open with Tab mid-raid: 16 of 20 kg carried, a rare Data Core highlighted among the salvage, and the spare shotgun shells and power cells](docs/backpack.jpg)

![Searching a container: the scavenger crouched over a crate inside a gutted building, holding E, with the Search crate bar most of the way full](docs/search.jpg)

![Fitting an armour plate: a crate in a rail-yard shed has just been searched, the Armour plate fitted toast shows top left, and the armour bar is back above half](docs/armour.jpg)

![Picking up loose salvage: the scavenger beside a rusted wreck on a sodium-lit street, the [E] Pick up Copper Wiring prompt showing for the small glowing bundle at their feet, and a Sentinel close by](docs/pickup.jpg)

![Robot salvage: the wreck of a scrapped Warden, slumped beside a rusted car with its eye gone dark, its salvage scattered glowing on the street, and the [E] Pick up Sensor Optics prompt](docs/salvage.jpg)

![Using a medkit with Q: Patching up… with its progress bar nearly full, the condition bar down to about a third, and one medkit left](docs/medkit.jpg)

![The results screen after a successful extraction: EXTRACTED, the raid's time, robots scrapped and containers searched, and 1120 credits of secured loot including a Data Core](docs/results.jpg)

![The results screen after dying: KILLED IN ACTION in red, the raid's stats, and 640 credits of carried kit lost, including medkits, Sensor Optics and a Fusion Cell](docs/death.jpg)

![The results screen when the raid clock runs out: MISSING IN ACTION in red after the full 15 minutes, and the same 640 credits of carried kit lost](docs/mia.jpg)

![The pause menu over a dimmed raid: PAUSED, with Resume and Abandon raid buttons and a legend of the controls](docs/pause.jpg)

![The results screen after abandoning a raid from the pause menu: ABANDONED in red at 4:12, and 640 credits of carried kit lost](docs/abandoned.jpg)

### Weapons
- **Scrap Pistol**: semi-automatic, never runs out of ammo. Starter weapon.
- **Breacher Shotgun**: eight-pellet spread, devastating up close. Uses shells.
- **Rail Carbine**: accurate automatic fire, with spread that builds up during sustained bursts. Uses power cells.

### Robots
- **Scuttler**: a fast spider drone that rushes you and detonates. Shoot it before it arms.
- **Sentinel**: a bipedal rifle unit that keeps its distance, strafes and fires bursts.
- **Warden**: a slow, heavily armoured tracked unit with a telegraphed cannon shot. The armour is weak at the rear reactor core.

### Maps
- **The Outskirts**: rail yards, warehouses and scavenger camps. Lighter patrols.

![The Outskirts rail yard: the scavenger blasts a charging Scuttler with the Breacher Shotgun beside a burning barrel, while a second Scuttler runs along the tracks and a Sentinel waits by the signal hut](docs/outskirts.jpg)
- **Downtown**: towers, apartment blocks and plazas. Wardens on the boulevards and richer loot.

![Downtown: the scavenger's carbine tracer strikes a Sentinel at the foot of a gutted tower, while a Scuttler crosses the forecourt and a Warden swings its cannon round from the street](docs/downtown.jpg)

## Project layout

```
src/
  main.js            state machine: title → hideout → raid → result
  core/              loop (fixed 60 Hz step), physics wrapper, input, events, seeded RNG
  render/            renderer and camera, procedural materials, geometry batching,
                     lamp light pool, particle FX, models (player, robots, weapons, containers)
  world/             map generator, building kit with cutaway, props, map definitions
  game/              raid, player, weapons, enemies + AI, A* navigation, loot, items,
                     extraction, stash/save
  audio/             Web Audio synthesis: ambience and all sound effects
  ui/                HUD and menus
```

## Notes

- Lighting is a fixed pool of point lights reassigned to the lamps nearest the player each frame, so the shader light count never changes. Static geometry is merged per material and split into spatial chunks for frustum culling. Resolution scales dynamically to hold the frame rate on integrated GPUs.
- Development shortcut: `?dev=outskirts` or `?dev=downtown` drops straight into a raid with full kit and doesn't touch the save.
