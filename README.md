# AetherVectra 3D

![The quadcopter on the mountain airfield launch pad](docs/cover.png)

**Version 3.1.0** · TypeScript · Three.js · 240 Hz physics · Offline playback

**Start here** — Extract the ZIP. Open [index.html](index.html) for the simulator or [README.html](README.html) for the illustrated manual. Keep the `docs` folder beside the manual. Windows users can right-click the archive, choose **Extract All**, then open the extracted folder. On macOS, double-click the archive first. A modern browser is all you need to fly.

Fly a quadcopter, a utility helicopter, a recoverable two-stage rocket, a fixed-wing airplane, a helium airship, a twin-turboprop cargo transport and a Starship orbital stack over a detailed procedural mountain airfield. A fixed-step TypeScript simulation drives a Three.js scene (with WebGL 2 PBR lighting and Software 3D fallback), virtual sticks, instruments, audio and the flight recorder. A matching zero-dependency Python 6-DOF engine (`physics_sim.py`) is included and callable from **Flight log** or the command line (`python3 physics_sim.py --all`).

**First flight** — Open `index.html` in a desktop browser, select **Quadcopter**, and press **T**. Wait for **Hover** near 5 m. Drag the scene to rotate the camera. Press **T** again to land, then open **Flight log**.

These are fictional aircraft with simplified, tunable engineering models. Use this project for learning, visualization and controller experiments. It has no interface to real flight hardware. The parameters and flight envelopes have no certification or experimental validation.

## Get the code

If you have the standalone HTML file, open it and select **Code**. Choose **Save project** if your browser offers it and select an empty folder. This exports the 11 files required to build the simulator and regenerate the manual. Run `npm ci` and `npm run verify` in this folder to recreate the HTML and illustrations. The full ZIP already includes them. Otherwise, choose each filename in the list and use **Save file**. Keep the names and extensions unchanged. You can also save the individual source files directly into one directory.

| File | What to change |
| --- | --- |
| `flight.ts` | Forces, moments, environment, vehicle parameters, control laws and contact detection |
| `instruments.ts` | Cockpit attitude indicator, pitch scale and bank angles |
| `illustrate.mjs` | Reproducible aircraft renders, altitude chart, numerical data and offline manual |
| `scene.ts` | Aircraft geometry, world, moving parts, shadows and camera modes |
| `renderer.ts` | Procedural sky, WebGL 2 setup and software triangle renderer |
| `simulator.ts` | Page layout, CSS, controls, sound, gauges, recorder and source viewer |
| `checks.ts` | Repeatable numerical checks and complete vehicle flights |
| `build.mjs` | Bundle generation, source embedding and test runner |
| `package.json` | npm commands and direct dependencies |
| `package-lock.json` | Exact dependency tree for npm ci |
| `README.md` | This guide |

### Additional files in the archive

- `START-HERE.txt` is a short startup checklist. `README.html` is an offline reading copy of this manual.
- `docs/` contains eight PNG illustrations, the [flight samples](docs/rocket-flight.csv), [event log](docs/rocket-events.json) and [test transcript](docs/tests.txt).
- `THREE-LICENSE.txt` preserves the notice for the library distributed inside the application. `.gitignore` excludes installed modules, duplicate build output and local environment files.

The generated `index.html` includes the compiled app, the 11 readable project files and the Three.js license. You can keep it alongside the source for GitHub Pages. Rebuilding replaces it. Edit the TypeScript files and rebuild whenever you change the code or this document.

## Build and run locally

Install [Node.js](https://nodejs.org/) with npm. Node 24 was used for the verification build. The first dependency installation needs internet access. In a terminal, open the folder containing `package.json` and run the following commands.

```sh
node --version
npm --version
npm ci
npm run verify
```

- `npm ci` installs the locked versions of Three.js, the type declarations, TypeScript, esbuild, Marked and the native Canvas package used to generate illustrations.
- `npm run check` runs the TypeScript compiler in strict mode with no emitted files.
- `npm test` type-checks the app and runs the flight checks in Node without a browser.
- `npm run build` type-checks and writes identical copies to `index.html` and `dist/index.html`. The second directory is ready for static hosting.

- `npm run docs` simulates new flights and produces the illustrated HTML manual and its local assets. It requires the platform-specific Canvas dependency installed by npm. It does not need a browser or a GPU.
- `npm run verify` runs the tests, build and documentation pipeline in order. The included test transcript records this release. To replace it after code changes, run `npm test > docs/tests.txt` after generating the folder. Keep npm optional dependencies enabled so the platform binaries are available.

Double-click the generated HTML file or serve the output locally with Python 3 if you prefer an HTTP origin.

```sh
python -m http.server 8080 --bind 127.0.0.1 --directory dist
```

On Windows, `py -m http.server 8080 --bind 127.0.0.1 --directory dist` also works with the Python launcher. Visit [localhost](http://127.0.0.1:8080/) and stop the server with Ctrl+C. No backend, API keys, asset downloads or login are needed to fly.

## Push to your own GitHub repository

1. Install [Git](https://git-scm.com/). Sign in to [GitHub](https://github.com/) and create an empty repository named `AetherVectra`. Leave the initial README, license and ignore file unselected for this procedure.
2. Open a terminal in the local folder. Run the checks and build above. For a new local repository, run the following commands. If the directory already has a Git history, keep it and skip initialization. Inspect the current branch and remotes first.
3. Substitute your account or organization for `YOUR-USERNAME`. Review the staged files before committing. Set your Git user name and email if Git requests them.

```sh
git init -b main
git add README.md package.json package-lock.json build.mjs
git add flight.ts renderer.ts scene.ts simulator.ts instruments.ts checks.ts index.html
git add .gitignore illustrate.mjs README.html START-HERE.txt THREE-LICENSE.txt docs
git status --short
git diff --cached --stat
git commit -m "Build AetherVectra 3D flight simulator"
git remote add origin https://github.com/YOUR-USERNAME/AetherVectra.git
git remote -v
git push -u origin main
```

Use your own authenticated Git client. Keep credentials outside the repository. The explicit file list leaves `node_modules/` and the duplicate `dist/` output untracked. The included `.gitignore` also excludes them. If an origin already exists, review it with `git remote -v`. If the remote contains work, clone it first and integrate your files without force-pushing.

For subsequent changes, run the following commands from the same folder. Review `git status` for any new files that should be added explicitly.

```sh
npm run verify
git add -u
git status
git commit -m "Update flight simulation and rebuild site"
git push
```

### Optional GitHub Pages deployment

1. Confirm that the repository's `main` branch has **index.html** at its root.
2. In the repository, open **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**, then select **main** and **/(root)**. Save the setting.
3. Check the Pages deployment in **Actions** and use the site URL shown in **Settings → Pages**. For a normal project repository the URL usually follows `https://YOUR-USERNAME.github.io/AetherVectra/`.
4. Test a hard reload, aircraft switching and assisted takeoff at that URL. Pages serves the committed build. Each change needs a fresh build and a commit of `index.html`.

Choose hosting visibility deliberately. Anyone with access to the page can read the embedded source and README. Check the repository's Pages eligibility and organizational policy before enabling it. No deployment is performed by the build scripts.

GitHub documentation covers [adding an existing project](https://docs.github.com/en/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github) and [configuring the Pages publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

## Pilot controls

Choose a vehicle with the top tabs. Switching aircraft and Reset both start a new run and clear that run's recorder. Save a CSV first if you want to keep your data. The wind setting carries over. The time multiplier resets to 1×.

| Function | Keyboard or mouse | Standard gamepad |
| --- | --- | --- |
| Select drone, helicopter or rocket | 1, 2, 3 | Use the tabs |
| Raise or lower throttle or collective | W / S | Left stick up / down |
| Yaw left / right | Q / E | Left stick left / right |
| Pitch forward / back | ↑ / ↓ | Right stick up / down |
| Roll left / right | A / D or ← / → | Right stick left / right |
| Primary assistance or new flight | T | A / bottom |
| Secondary action | Space | X / left |
| Cut thrust or lower collective | X | B / right |
| Request parachute | P | X after separation |
| Cycle cameras | V | Y / top |
| Orbit or zoom | Drag / pinch / wheel / + or − | Use the scene |
| Toggle gusts | G | Left bumper |
| Toggle force arrows | F | Right bumper |
| Pause or resume | K | Start |
| Reset selected aircraft | R | Back / Select |
| Sound | M | Use the speaker icon |
| Flight log, source, guide | L, C, ? | Use the toolbar |

Touch and mouse sticks accept both axes. Use two fingers on separate sticks for simultaneous control. The vertical left axis changes the power setting over time. Releasing it leaves power at the new value. The other axes spring to neutral. The number beside the right stick is the combined steering deflection, capped at 100%.

For a physical gamepad, connect it and press a button with the browser focused. The app reads the first controller with the standard browser mapping. There is a 14% stick dead zone. Some browsers require a secure origin such as localhost or HTTPS. A disconnect pauses an airborne flight. Physical controller behavior depends on the device mapping.

Select **Orbit** for free rotation, **Chase** for a heading-aligned camera, **Pilot** for an onboard view, or **Tower** for a fixed ground camera with tracking zoom. The rocket's onboard camera looks toward the ground. The force overlay is available in external views. Orange indicates thrust, pink indicates weight and cyan indicates drag. Lengths are relative to weight and capped for readability.

The flight guide, log and code dialogs suspend integration while open. Time acceleration from ¼× to 32× increases the number of fixed physics steps per frame. Use 1× or slower for manual control. Low frame rates can slow simulated time because catch-up is capped at 0.38 seconds of wall time per frame.

### Read the pilot display

![Helicopter pitch ladder with a right bank](docs/pilot.png)

Press **V** twice from Orbit. The orange marker is fixed to the aircraft. White lines move with the attitude. The zero line represents level flight, dashed marks show negative pitch, and the instrument shows body pitch and bank in degrees. This is a compact attitude indicator. The rocket camera points down while the indicator continues to measure the vehicle body frame. At high pitch angles yaw and bank become ambiguous.

- **Altitude AGL** measures clearance above the surface. **Vertical** is signed climb speed. **Ground** measures horizontal speed over the terrain.
- **Heading** is measured clockwise from north. **Tilt** is the total deviation from upright. A craft can have nonzero tilt with zero bank if it is pitched forward.
- **Wind** shows the gust speed. Airspeed is the magnitude of velocity relative to the wind. The CSV contains both wind components and airspeed.
- The right panel switches between battery and thrust, fuel and rotor speed, or active-stage fuel and thrust. The rocket's **q** is dynamic pressure in kilopascals.

## Fly each vehicle

### Quadcopter

![Virtual quadcopter holding five metres at about 19.6 newtons](docs/quadcopter.png)

- Press **T** on the pad for an assisted climb to 5 m. Assistance holds horizontal position as well as altitude. Press **T** during Hover to descend. A manual stick command cancels the position controller.
- In stabilized mode, increase throttle beyond 54% for manual liftoff. Return to 46–54% to capture height. Below the band the controller requests descent. Zero commands a motor shutdown.
- Press **Space** for Acro. This mode commands body rates. Releasing the stick damps the rate while the craft retains its tilt. Use small inputs. Ideal level hover in still sea-level air requires about 43% direct thrust.
- **T** in manual flight captures the current position and height with stabilization. Once Hover appears, press **T** to land.

### Helicopter

![Helicopter hover above the airfield with the main rotor at 382 rpm](docs/helicopter.png)

- The governor starts at reset. **T** waits for 95% nominal rotor speed, then requests a climb toward 12 m. Press it again in Hover to land.
- W and S change collective. The governor tries to maintain approximately 382 rpm while the collective changes blade loading. Cyclic tilts the rotor disc. Yaw is controlled by tail-rotor torque.
- **X** lowers collective. **Space** toggles the engine. The rotor retains angular momentum when the engine stops. Start with assisted flight to see how much collective near-level hover requires at different heights.

### Two-stage rocket

![Booster in powered ascent above the airfield](docs/rocket.png)

- **T** on the pad starts the automatic sequence. The booster drops at burnout, the upper stage ignites and the craft coasts after propellant runs out. Use 16× or 32× for the long coast and descent.
- **Space** on the pad ignites in manual mode. Use W and S for throttle, pitch and roll for steering, and Q and E for axial rotation. The attitude controller requests an upright orientation when tilt commands return to neutral. Control authority depends on available thrust and gas.
- **T** while airborne toggles automatic sequencing until recovery. An early manual separation above 20 m discards the remaining booster propellant. **Space** with the booster attached requests separation. After separation, **Space** or **P** requests recovery.
- The drogue requires descent, 100–8,000 m above ground and dynamic pressure at most 16 kPa. The main canopy opens automatically after drogue inflation, at or below 850 m and below 1.8 kPa. Allow enough height for inflation. During recovery **T** switches between normal and accelerated descent.

![Upper stage above the atmospheric horizon](docs/upper-stage.png)

### Reproduce the recovery flight

![Upper stage under its fully inflated main canopy](docs/recovery.png)

Start the rocket with no wind and press **T** immediately after Reset. The reference run below uses zero pilot input. Your T+ time is counted from liftoff, so the last decimal can differ from a log timestamp. Use 32× during the long coast and return to 1× near the ground.

![Altitude versus elapsed time with separation, burnout and both recovery events marked](docs/trajectory.png)

| Event | Approximate simulation time | What to observe |
| --- | ---: | --- |
| Booster release | 49.72 s | The mass falls as the upper motor starts. |
| Upper burnout | 108.50 s | Thrust reaches zero. Upward velocity carries the stage higher. |
| Peak | About 269.5 s | At 173.60 km the vertical speed passes through zero. |
| Drogue deployment | 490.79 s | Pressure is within limits and height crosses below 8 km. |
| Main deployment | 644.60 s | Height falls below 850 m. Drag grows as the canopy inflates. |
| Ground contact | 784.28 s | Normal speed is about 5.66 m/s. |

The documentation uses actual software-rendered 3D frames with captions added by the illustration script. The interactive app adds buttons and instruments. The plot uses the provided CSV, with samples every half second and an additional touchdown sample. The JSON event list records each transition and the landing result. The live recorder has a higher sampling rate.

## Model and units

Distances are metres, time is seconds, mass is kilograms and angles inside the equations use radians. The world uses positive X east, positive Y up and negative Z north. The body-to-world quaternion rotates local thrust into world coordinates. The velocity is measured in the world frame and angular rates are body-local. AGL means height above the terrain or water directly beneath the vehicle. Peak height uses the fixed launch datum.

The solver runs at 240 Hz. For each substep it samples wind, updates actuator states, computes force and torque, integrates angular rates, applies a normalized quaternion increment, and updates velocity before position. These are the principal equations in `flight.ts`.

```text
relative air velocity     u = velocity − wind
air density               ρ = 1.225 exp(−max(h, 0) / 8500)
gravity                   g = 9.80665 (6371000 / (6371000 + max(h, 0)))²
dynamic pressure          q = ½ ρ |u|²
drag                      D = −½ ρ CdA |u| u
world acceleration        a = (R T + D) / mean_mass − g up
body angular acceleration α = I⁻¹ (τ − ω × (I ω))
rotor moment              τ = r × F + reaction torque
rocket mass flow          consumed mass / step = thrust × step time / exhaust speed
```

| Vehicle | Model choices |
| --- | --- |
| Quadcopter | 2 kg, 28 Wh, four independently lagged motors, 11.5 N each at sea level, 0.18 m X and Z offsets. Squared motor speed generates thrust and cubic speed estimates shaft power. Differential thrust and counter-rotation generate moments. |
| Helicopter | 1,150 kg dry plus 50 kg fuel. An 80 m² effective disc, shaft inertia, torque-limited governor, induced power, axial inflow, ground effect and cyclic lag drive the rotor model. A trimmed tail rotor counters engine torque. |
| Rocket | Booster dry and propellant masses are 4,200 and 12,000 kg. Upper stage starts with 1,188 kg dry, 3,600 kg propellant and 12 kg control gas. Thrust is capped at 350 and 98 kN respectively. Mass decreases as fuel burns. The bounded gimbal and gas jets supply moments. |

At separation, spring impulses conserve linear momentum and give a 3 m/s relative speed along the craft axis. The contact reference advances 14 m from the booster nozzle to the upper nozzle. Expect a corresponding change in recorded position. The debris object follows its own gravity and drag trajectory. Dropping the booster changes the mass and approximate inertia. The drogue and main increase effective drag area progressively over two and four seconds.

### How attitude changes drag

The helicopter and rocket interpolate between axial and broadside effective drag areas. For air-relative velocity **u** and the rotated body-up unit vector **n**, the axial weight is `w = (n · u)² / |u|²`. The effective area is `CdA = w × axial + (1 − w) × broadside`. With zero airspeed, drag vanishes and the solver avoids division by zero. The helicopter uses 2.3 and 1.65 m². The full rocket uses 4.2 and 42 m², and the upper stage uses 2.1 and 20 m². Parachutes contribute an additional effective area. The quadcopter uses a constant 0.11 m².

The rotor model uses thrust normal to the rotor disc. A small motor lag separates pilot commands from actual rotor speed. The helicopter governor has both torque and power limits. After separation, the rocket simulator tracks the booster centre and upper nozzle separately. The illustration positions each part relative to its own orientation.

### Touchdown

The solver evaluates contact at a single reference point against a continuous height field. Velocity is decomposed into components normal and tangent to the surface. Tilt is relative to its normal. A water contact or any exceeded limit ends the run as an impact. These are game thresholds.

| Vehicle | Normal descent | Tangential speed | Tilt | Angular speed |
| --- | ---: | ---: | ---: | ---: |
| Quadcopter | 2.0 m/s | 2.5 m/s | 16° | 65°/s |
| Helicopter | 2.2 m/s | 3.0 m/s | 12° | 35°/s |
| Rocket | 7.0 m/s | 9.0 m/s | 23° | 40°/s |

The landing card reports contact speeds before the state is stopped. The last CSV row records the stopped state and retains the four measured contact values in dedicated columns. Open **Flight log** to see altitude history, peak speed, maximum dynamic pressure and events. The log samples at 10 Hz, keeping approximately the latest hour. Event times start at reset. The T+ instrument starts at liftoff. The CSV includes position, velocity, orientation, body rates, controls, forces, mass, pressure, wind, remaining resource fraction and active stage. The quaternion order is x, y, z, w. Angular rates are rad/s.

### Flight recorder reference

| CSV columns | Meaning |
| --- | --- |
| `time_s`, `altitude_agl_m`, `east_m`, `up_m`, `south_m` | Elapsed time from reset, terrain clearance and world position |
| `vx_ms`, `vy_ms`, `vz_ms`, `airspeed_ms` | World velocity components and wind-relative speed in m/s |
| `heading_deg`, `tilt_deg`, `pitch_deg`, `bank_deg` | Angles in degrees, with heading in the range 0 to less than 360 |
| `omega_x` through `omega_z`, `quat_x` through `quat_w` | Body angular rate in radians per second and unit quaternion |
| `throttle`, `pitch`, `roll`, `yaw` | Normalized control requests, including assistance when active |
| `thrust_N`, `drag_N`, `mass_kg`, `dynamic_Pa` | Force magnitudes in newtons, current mass and pressure |
| `resource_fraction`, `wind_x`, `wind_z`, `stage` | Remaining active resource from 0 to 1, wind in m/s and stage number, zero for rotorcraft |
| `contact_down_ms`, `contact_lateral_ms`, `contact_tilt_deg`, `contact_spin_dps` | Final contact measurements. Earlier samples contain zero in these columns. |

### Accuracy and scope

This simulator uses a local flat reference frame with altitude-dependent gravity and a single exponential atmosphere. Wind is deterministic. Drag areas, diagonal inertias, actuator response and available power are approximations. It omits blade-element aerodynamics, vortex-ring modeling, airframe deformation, compressible-flow drag curves, thermal loads, orbital motion and detailed variable-inertia effects. The rocket's control gas and parachute restoring torques are simplified. The camera and high-altitude horizon are visual approximations.

The terrain mesh is sampled for rendering. The collision function evaluates the continuous terrain separately, so small differences can appear on steep slopes. Trees, buildings, tower, flags and detached debris are scenery. The finite scenery covers the launch area. A long horizontal flight may leave the visible terrain. Touchdown freezes the run. The code does not simulate skid suspension, ground roll or structural damage.

For background reading see [MIT flight control notes](https://vnav.mit.edu/material/06-Control1-notes.pdf), the [FAA Helicopter Flying Handbook](https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/helicopter_flying_handbook), and NASA Glenn on [drag](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/drag-equation/) and [rocket control](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/rocket-control/). The aircraft parameters and landing limits are project choices.

## Verification and maintenance

The 33 checks cover gravity and atmosphere, drag, ground contact, battery loss, rotor response, pitch, roll and yaw for each craft, staging momentum, recovery locks, unsafe touchdowns and six full assisted flights. The last six runs start assistance immediately at reset. Each rotorcraft receives its landing command at simulation time 18 s. All use the default integration step.

| Reproducible calm-air run | Peak above launch datum | Touchdown normal speed |
| --- | ---: | ---: |
| Quadcopter | 5.05 m | 0.48 m/s |
| Helicopter | 12.48 m | 0.47 m/s |
| Rocket | 173.60 km | 5.66 m/s |

These numbers are regression references for the implemented model. Real aircraft can behave differently. For controller changes, start with one parameter, run `npm test`, rebuild the site and compare a new CSV with the previous flight.

### Changes in this release

- Helicopter camera framing follows the airframe when it turns. Tower location stays fixed during rocket staging.
- The booster tumbles about its own centre. The upper stage and canopy attachment follow the vehicle axis.
- Empty rocket tanks reject throttle, canopy recovery suppresses pilot thrust and contact clears stale drag and torque.
- Two-finger zoom and pointer tracking support touch screens. Pilot mode adds an angular reference.
- Ten additional tests cover attitude signs, broadside drag, staging geometry, lockouts, gust repeatability and other controller behavior.

### How to test changes

A browser smoke test should include all aircraft, manual override, pause, reset, gusts, camera switching, force arrows, source display and CSV export. When changing rendering code, confirm that a calm 2 kg drone hovering at 5 m displays about 19.6 N even with arrows enabled. Renderer code must clone state vectors before normalizing them.

## Troubleshooting

- **Blank preview** — Save the HTML locally and open it with JavaScript enabled in a full browser. A file preview may block scripts. The browser must support modern JavaScript and Canvas 2D.
- **Slow graphics** — Check the renderer at the bottom of **Guide**. WebGL 2 uses hardware rendering when available. Software 3D shares the meshes and uses a CPU depth buffer with simpler shadows, fewer trees and limited resolution. A smaller window can help.
- **Missing source files** — Check that the 11 project filenames match the table and are together. On Windows, enable visible filename extensions to catch accidental names such as `flight.ts.txt`.
- **Old changes on Pages** — Rebuild, check that the new root HTML was committed, confirm the deployment completed, then reload without cache.
- **No sound** — Select the speaker with a click or tap. Audio starts after a user interaction and fades with air density.
- **Controller drift** — Disconnect the gamepad to isolate it. Adjust the dead zone in `inputs()` if necessary and rebuild.

The app uses [Three.js](https://threejs.org/) under the MIT license. Its notice is included in the generated HTML. No external textures, music or model files are needed. Choose an appropriate license for your own project before inviting redistribution.
