# Neon Rush — endless sky-highway time-attack (CrazyGames build)

Original game built with Three.js + Vite. Every model, texture, music track and sound effect
is generated in code, so there are no asset files to license.

## Run locally
```bash
npm install
npm run dev          # http://localhost:5173
```
Add `?debug` to the URL to expose `window.__dbg` (game, Save, Input) for testing.

## Build & upload to CrazyGames
```bash
npm run build
cd dist && zip -r ../neon-rush-crazygames.zip . && cd ..
```
Upload `neon-rush-crazygames.zip` (or the `dist/` folder) in the CrazyGames developer portal
as an **HTML5** game. Test it in their **QA tool / preview** — ads and login only work there.

## CrazyGames SDK v3 integration (src/sdk.js)
| Feature | Where |
|---|---|
| `SDK.init()`, `loadingStart/Stop` | boot in `src/main.js` |
| `gameplayStart/Stop` | race start, pause, crash, quit |
| `happytime()` | gate passed, power-up, new best, bike unlocked |
| Rewarded ads | Revive (+full repair, +10s), Energy Doubler, Free Energy (+500, 3 min cooldown) |
| Midgame ads | "Again" and "Back" on the results screen |
| Audio muted during ads | `adStarted` / `adFinished` callbacks |
| User login + avatar | profile badge top-left → `showAuthPrompt()` |
| Cloud save | `SDK.data` (falls back to localStorage when the SDK is unavailable) |

When the SDK can't load (offline), the game runs standalone and rewarded ads grant the reward
immediately so everything is testable.

## Controls
- Change lane: tap `A`/`D` or `←`/`→` (one lane per tap), or point the mouse at a lane (toggle in Settings). Touch: tap the arrows or drag
- Nitro: `W` / `↑` / `Space` / hold left click
- Brake: `S` / `↓`
- Pause: `P` / `Esc`

## Track (src/track.js, src/theme.js)
- **Spline:** centreline integrated every 2 m from curvature, pitch and bank, so samples are arc-length spaced. Positions between samples are Catmull-Rom interpolated.
- **Streaming:** 60 m chunks, 420 m ahead (fades into haze), recycled 60 m behind.
- **Query API:** `getPointAt(d)`, `getTangentAt(d)`, `getUpAndBankAt(d)`, `laneToWorldPosition(d, lane, height)`, `Track.laneOffset(lane)`, `getAnchor(segmentIndex, t, laneOffset)`.
- **Per chunk:** merged ribbons (half-pipe road with steep walls and continuous lane lines, hazard curbs, service shoulder, energy rails) plus InstancedMeshes for posts, light pylons, thruster pods, billboards (single atlas) and distant towers. The only rings are the zone gates.
- **Zone themes:** `ZONE_THEMES` in `src/theme.js`. Colours blend over 2.5 s when you pass a gate.
- **Optional GLB props:** put files in `public/models/`, then call e.g. `game.track.loadGLBProp('pod', 'models/pod.glb')` (see `src/main.js`). Author models in metres, +Y up, facing -Z.

## Code map
- `src/game.js` — race logic: physics, traffic, near-miss, pickups, gates, timer, camera
- `src/track.js` — procedural curving/banking highway + city scenery (chunked meshes)
- `src/models.js` — procedural bikes, rider, traffic, rings, orbs, gates, garage
- `src/audio.js` — Web Audio synthwave sequencer, engine and SFX
- `src/data.js` — bikes, upgrade prices, shop items, save format
- `src/hud.js`, `index.html`, `src/style.css` — UI
