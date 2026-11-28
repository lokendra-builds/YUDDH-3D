# YUDDH 3D

**Free 3D fighting game that runs in your browser.** Four original fighters, four special powers, one stormy volcanic arena. No download, no sign-up, no build step: plain JavaScript and [three.js](https://threejs.org).

**▶ Play now:** https://lokendra-builds.github.io/YUDDH-3D/

![Agni Mukka special](docs/screenshots/veer-agni-mukka.jpg)

## Features

- **Player vs CPU** with Easy / Normal / Hard AI, best of 3 rounds, 60-second timer
- **Four fighters**, each with a unique special power
- **Combat system**: combos, high / mid / low attacks, blocking, sidestep, launchers, knockdowns and throws
- **Motion-captured martial arts**: CMU mocap for kicks, punches, sweeps and specials
- **Physics**: ragdoll knockdowns, swinging ponytail, cloth and flesh jiggle
- **Wardrobe**: three outfits per fighter with custom colours, saved in your browser
- **Two arenas**: Volcano Storm (rain, lightning, lava) and Sunset Temple, switchable from the menu or the pause menu
- **Pause menu** (`Esc` / `P`): resume, restart, change fighter, change location, difficulty
- **Mobile ready**: on-screen joystick and buttons on touch devices, installable as an app (PWA)
- **Cinematic graphics**: bloom, ambient occlusion, film grade
- **Graphics presets**: High / Medium / Low (press `G`) for slower machines

## Fighters

| Fighter | Style | Special power (`U`) |
|---|---|---|
| **VEER** | Agni Yoddha, balanced striker | **Agni Mukka**: flaming dash punch that launches the enemy |
| **KAAL** | Chhaya Shikari, fast shadow fighter | **Chhaya Vaar**: vanishes and reappears behind you (unblockable) |
| **BIJLI** | Toofani Rani, agile zoner | **Vajra Baan**: lightning orb thrown from range |
| **GAJRAJ** | Parvat Pehalwan, heavy wrestler | **Bhookamp**: earthquake ground slam shockwave |

## Gameplay

| | |
|---|---|
| ![VEER roundhouse kick](docs/screenshots/gameplay-veer-kick.jpg) | ![KAAL kick](docs/screenshots/gameplay-kaal-kick.jpg) |
| VEER lands a roundhouse kick on BIJLI | KAAL front kick connects |
| ![BIJLI high kick](docs/screenshots/gameplay-bijli-kick.jpg) | ![GAJRAJ kick](docs/screenshots/gameplay-gajraj-kick.jpg) |
| BIJLI high kick on GAJRAJ | GAJRAJ heavy kick vs VEER |
| ![Knockdown](docs/screenshots/gameplay-knockdown.jpg) | ![Get up](docs/screenshots/gameplay-getup.jpg) |
| Ragdoll knockdown | Getting up under a lightning flash |

## Screenshots

| | |
|---|---|
| ![Character select](docs/screenshots/menu.jpg) | ![Wardrobe](docs/screenshots/wardrobe.jpg) |
| Character select | Wardrobe: outfits and colours |
| ![Chhaya Vaar](docs/screenshots/kaal-chhaya-vaar.jpg) | ![Vajra Baan](docs/screenshots/bijli-vajra-baan.jpg) |
| KAAL: Chhaya Vaar | BIJLI: Vajra Baan |
| ![Bhookamp](docs/screenshots/gajraj-bhookamp.jpg) | ![Fight](docs/screenshots/fight.jpg) |
| GAJRAJ: Bhookamp | KAAL vs GAJRAJ (Volcano Storm) |
| ![Sunset Temple arena](docs/screenshots/temple-arena.jpg) | ![Pause menu](docs/screenshots/pause-menu.jpg) |
| Sunset Temple arena | Pause menu: change fighter, location, difficulty |
| ![Mobile touch controls](docs/screenshots/mobile-touch.jpg) | |
| Mobile touch controls (landscape) | |

**Throw (J + K)**, frame by frame:

![Throw sequence](docs/screenshots/throw.jpg)

## Controls

| Key | Action |
|---|---|
| `W A S D` / arrows | Move (`W` jump, `S` crouch) |
| `J` | Punch (`J J J` = jab, cross, uppercut) |
| `K` | Kick (`K K` = front kick, spin kick) |
| `S + J` / `S + K` | Low punch / sweep |
| `W` then `K` | Jump kick |
| `J + K` | Throw (press `J + K` to escape) |
| `U` | Special power (needs half the power bar) |
| `L` or hold back | Block (hold `S` too for low block) |
| `Q` / `E` | Sidestep |
| `Esc` / `P` | Pause menu |
| `M` / `G` | Mute / graphics quality |

Works on desktop (keyboard) and on phones/tablets in landscape (touch controls). It needs a WebGL2-capable browser (Chrome, Edge, Firefox, Safari).

## Run locally

Browsers block ES modules from `file://`, so serve the folder:

```bash
./start.sh            # opens http://localhost:8000
# or
python3 -m http.server 8000
```

Use `?quality=low` in the URL on slow machines.

## Deploy to GitHub Pages

The game is static files with no build step, so GitHub Pages can serve the repo as-is: **Settings → Pages → Deploy from a branch → `main` / (root)**.

To get a smaller, minified copy (for example, for itch.io or another host), run `./build.sh [site-url]`. It writes `dist/`, which includes only the files the game uses, minified JS and CSS, and every licence file.

## Project structure

```
index.html, style.css   UI, HUD, menu, wardrobe
js/boot.js              lightweight entry: paints menu, lazy-loads the game
js/main.js              game loop, camera, rounds, input, pause menu
js/touch.js             on-screen touch controls
tools/trace-imports.mjs lists the modules build.sh ships
js/fighter.js           fighter state machine, hits, animation layers
js/moves.js             move frame data and specials
js/ai.js                CPU opponent
js/realistic.js         avatar retargeting, skin/face/muscle shading
js/mocap.js             CMU BVH motion-capture retargeting
js/physics.js           ponytail, cloth jiggle, ragdoll
js/garments.js          procedural outfit geometry
js/costume.js           outfit definitions and texture repaint
js/arena.js, post.js    storm arena and post-processing
assets/                 models, avatars, mocap (see licences below)
vendor/                 three.js r170
```

## Credits and licences

All assets are free and open-licensed:

- **Character models:** [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox), MIT. See `assets/avatars/LICENSE-Rocketbox-MIT.txt`.
- **Mannequin and animations:** [Quaternius](https://quaternius.com) Universal Animation Library, CC0. See `assets/models/`.
- **Motion capture:** the data used in this project was obtained from [mocap.cs.cmu.edu](http://mocap.cs.cmu.edu). The database was created with funding from NSF EIA-0196217. See `assets/mocap/LICENSE.txt`.
- **Engine:** [three.js](https://threejs.org), MIT.

YUDDH 3D is an original game. Its characters, names and setting are not affiliated with any existing fighting-game franchise.
