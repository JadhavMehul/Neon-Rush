# Game Design & Technical Specification: Cyber Rush 32 

## 1. Project Overview
* **Genre:** Endless 3D Sci-Fi Highway Bike Runner / Time-Attack
* **Target Platform:** Web Browser (Desktop & Mobile responsive) via **CrazyGames**
* **Visual Style:** Cyberpunk / Retro-futuristic Neon. High-contrast glowing blue/cyan tracks, vibrant orange/red traffic highlights, reflective metallic surfaces, bloom/glow post-processing effects.
* **Core Loop:** Ride a futuristic hover-bike down an endless, curving sky-highway. Pass through checkpoints ("Gates") before the 32-second countdown timer hits zero. Dodge traffic, hit speed pads, collect glowing blue Energy rings, and trigger power-ups. Spend Energy in the Garage to upgrade bike stats, power-ups, and unlock new bikes.

---

## 2. Technical Stack Recommendations
To ensure smooth 60 FPS performance in a web browser and seamless CrazyGames SDK integration, build this project using:
* **Engine/Renderer:** **Three.js** (preferred for lightweight WebGL builds) or **Babylon.js** / **Unity WebGL**.
* **UI Framework:** HTML5/CSS3 overlay (or React/Tailwind) floating over the WebGL `<canvas>` for crisp neon HUD elements, menus, and shop modals.
* **Build Tool:** Vite (if using Three.js/TypeScript).
* **SDK:** CrazyGames HTML5 SDK v3 (`https://sdk.crazygames.com/crazygames-sdk-v3.js`).

---

## 3. CrazyGames SDK Integration & Requirements
All platform features, authentication, monetization, and data persistence must use the **CrazyGames SDK v3**.

### A. Initialization & Authentication (Login System)
* Initialize the SDK on page load: `await window.CrazyGames.SDK.init();`
* **CrazyGames User Login:**
  * Check if the user is logged in via `window.CrazyGames.SDK.user.getUser()`.
  * Provide a "Sign In / Profile" button in the top-left HUD (matching the "1 Me" badge in the reference video) that calls `window.CrazyGames.SDK.user.showAuthPrompt()`.
  * Display the player's CrazyGames username and avatar in the HUD when logged in.
* **Cloud Data Persistence:**
  * Replace all `localStorage` primary saves with `window.CrazyGames.SDK.data.setItem(key, value)` and `getItem(key)` so logged-in players sync their progress (Energy, unlocked bikes, upgrade levels, high score) across devices. Fall back to `localStorage` if the SDK is unavailable during local testing.

### B. Ads & Monetization (Replacing Google Play IAP)
* **No Real-Money IAP / INR Purchases:** Since the reference video uses Google Play INR purchases, replace all "Buy with INR" buttons in the Bank/Shop/Garage with **Rewarded Video Ads** or high-cost Energy purchases.
* **Rewarded Ads (`ad.requestAd("rewarded", callbacks)`):**
  1. **Revive on Crash:** On the Game Over overlay, show a **"Revive (Watch Video)"** button (as seen in Video 2 at `01:57`). Grant 1 revive per run, restoring 100% Structure and +10 seconds.
  2. **Energy Doubler:** On the Results screen (`02:02`), show an **"Energy Doubler"** button that watches a rewarded ad to double the Energy collected during that run.
  3. **Free Energy (Bank):** Replace the INR Energy packs with a **"Watch Ad for +500 Energy"** button with a cooldown timer.
* **Midgame Ads (`ad.requestAd("midgame", callbacks)`):** Trigger between runs (when clicking "Again" or "Back") with audio muted and game paused during ad playback.
* **Gameplay Events:** Call `game.gameplayStart()` when a race begins, and `game.gameplayStop()` on pause, crash, or menu return. Call `game.happytime()` when passing a Gate or beating a high score.

---

## 4. Controls Specification
Support simultaneous Keyboard and Mouse controls as requested (plus optional Touch controls for mobile web):

| Action | Keyboard | Mouse | Behavior |
| :--- | :--- | :--- | :--- |
| **Steer Left** | `A` or `Left Arrow` | Move mouse left (or drag left) | Smooth lateral movement left across the track with bike roll/tilt animation. |
| **Steer Right** | `D` or `Right Arrow` | Move mouse right (or drag right) | Smooth lateral movement right across the track with bike roll/tilt animation. |
| **Activate Nitro** | `W`, `Up Arrow`, or `Spacebar` | Hold Left Click (optional) | Consumes Nitro bar to boost speed (`150 MPH` → `220+ MPH`), widens camera FOV, adds screen-shake & purple/blue exhaust trails. |
| **Pause** | `P` or `Esc` | Click Pause icon (top-left) | Pauses timer, physics, and audio. |

* **Mouse Steering Logic:** Map horizontal cursor position relative to the canvas center (normalized `-1` to `+1`) to target track lane position, or use pointer movement delta with smooth damping so the bike feels responsive without snapping unnaturally. Allow toggling between "Mouse Follow" and "Keyboard Only" in Settings if needed.

---

## 5. Core Gameplay Mechanics (From Video 2)

### A. The Highway & Procedural Generation
* **Curving 3D Track:** The road must dynamically curve smoothly up, down, left, and right over a sky-city backdrop (white clouds, floating holographic rings, neon billboards on the sides).
* **Visual Lanes:** 4–5 distinct glowing cyan lanes bordered by glowing orange/yellow safety rails.
* **Zones & Gates:**
  * Every ~1500m, spawn a massive neon arch labeled **ZONE 01**, **ZONE 02**, **ZONE 03**, etc.
  * Passing through a Gate resets the **32.00s countdown timer** back to `32.00` (+ bonus from upgrades), plays a "Zone Complete" audio cue, and bursts blue hologram particles across the screen.

### B. Timer, Speed & Traffic
* **Countdown Timer:** Prominent neon green timer centered at the top (`31.14`, turning red & pulsing with a "WARNING" cue below `7.00s`).
* **Traffic Vehicles:** Spawn futuristic hovering cars, trucks, and rival bikes traveling slower than the player.
  * **Near Miss Mechanic:** Passing within a close threshold of traffic without colliding awards bonus Score and a `"NEAR MISS"` floating text popup + subtle FOV punch.
  * **Collisions:**
    * Glancing/light hits reduce **Structure %** (shown as a green/red bar) and bounce the bike.
    * Hitting a vehicle head-on at high speed or dropping Structure to `0%` triggers **DESTRUCTION** (blue lightning/emp crash effect) and opens the Revive screen.

### C. Track Pickups & Interactive Elements
* **Speed Pads (Turbo Zones):** Orange/yellow chevron arrows embedded in the road that briefly catapult speed to `220+ MPH`.
* **Energy Rings:** Floating glowing blue concentric circles arranged in curved lines across lanes (currency for upgrades).
* **Floating Power-Up Orbs:**
  * `EXTRA TIME` (+5 to +10 seconds)
  * `MOBILITY` (enhanced steering responsiveness)
  * `RECONSTRUCTION` (restores Structure % / repairs bike)
  * `SUPERB NITRO` (instant nitro refill & enhanced boost)
  * `ABSOLUTE NITRO` (infinite nitro for a short duration)
  * `ENERGY MAGNET` (pulls nearby Energy rings toward the bike)
  * `BIKE SHIELD` (absorbs one collision)

---

## 6. UI, Menus & Progression (From Video 1 & 2)

### A. Main Lobby (3D Rotating Hologram Hub)
* **Background:** Futuristic blue garage bay with the player's currently selected 3D bike on a reflective floor, glowing traffic cones, and the rider standing beside it.
* **Central Carousel UI:** A rotating translucent blue holographic cylinder featuring 4 main icons:
  1. **Play (`▶`):** Starts the race immediately.
  2. **Garage / Bikes (Bike Icon):** Opens bike selection & stat upgrades.
  3. **Shop (Cart Icon):** Opens power-up upgrades, boosters, and free energy ads.
  4. **Settings (Gear Icon):** Music/SFX volume sliders, control mode toggle, Credits.
* **Top Bar (Persistent):** Player Level & CrazyGames Username (`1 Me`) on left, Energy balance icon (`43`) on right.

### B. Bike Garage & Roster
Include upgradable stats (**POWER**, **HANDLING**, **BRAKING**, **STRUCTURE**) priced in Energy. Implement a bike roster matching the video's progression:
1. **Cyborg R32** (Starter Bike — Unlocked)
2. **Razor Turbo** (Unlocked / Low cost)
3. **N4 Rock** (`3,000` Energy)
4. **Shark V900** (`5,000` Energy)
5. **K1 Ram** (`10,000` Energy)
6. **M5 Energon** (`20,000` Energy)
7. **Hawk CX7** (`30,000` Energy)
8. **CRB Viper** (`45,000` Energy)
9. **Atom GL** (`60,000` Energy)
10. **Titan I7** (`75,000` Energy)

### C. In-Game HUD
* **Top Left:** Pause button (`||`).
* **Top Center:** Zone progress bar + big countdown timer (`32.00`).
* **Top Right:** Current Zone badge (`ZONE 1`) + Energy collected counter.
* **Mid-Upper:** Distance traveled (`4475m`).
* **Bottom Left:** Speedometer (`160 MPH`) + Near Miss counter.
* **Bottom Right:** Nitro bar (blue glowing) + Structure/Health percentage (`100%`).
* **Bottom Corners (Mobile/Visual indicators):** Semi-transparent Left/Right arrows, Brake icon, and Nitro icon that light up when pressed via keyboard or mouse.

### D. Post-Run Results Overlay
Display:
* Player Level & Username
* **Gates Passed** (e.g., `3 GATES`)
* **Playtime** (e.g., `75s`)
* **Distance** (e.g., `4475m`)
* **Energy Earned** + **Energy Doubler (Ad)** button
* **Action Buttons:** `AGAIN`, `BACK`, `SHOP`

---

## 7. Audio Requirements
* **Procedural or Web Audio API Synthwave Soundtrack:** Fast-paced cyberpunk electronic beat (`130-140 BPM`).
* **SFX:**
  * Hover-bike engine hum (pitch-scaled dynamically with current MPH speed).
  * Nitro ignition whoosh.
  * Energy ring collection chime (ascending pitch on combos).
  * Zone Gate pass futuristic chord.
  * Traffic Near Miss whoosh.
  * Countdown Warning beep (< 7s).
  * Crash/Destruction electric shatter.