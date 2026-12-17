# PERF: what is measured, and the table to fill

**Rule: only measured numbers go here.** Anything not run on a phone is marked "untested on device".

## Budgets

| Budget | Target | Status |
|---|---|---|
| APK growth over v1.2.0 | ≤ ~1.5 MB | **Measured: +78,916 bytes** (12,649,859 → 12,728,775, signed release) |
| Cold start to interactive | as low as possible | untested on device |
| Experiment opens from the bundle | < 300 ms | untested on device |
| Built-in tutor step | instant (pre-baked, no network) | by construction: the text is in the spec; untested on device |
| AI planning call | < 2 s with a skeleton UI | untested against the live models (no keys here) |
| AR frame rate | stable 30 fps | capped at 30 in `Stage`; untested on device |
| Per-frame allocations | none | scenes reuse vectors/matrices; checked by reading, not by a profiler |
| Idle GPU | ~0% | the render loop stops when nothing moves (`Stage`); untested on device |

## Measured on this computer (2026-12-17)

| What | Value |
|---|---|
| New lazy code, per experiment (module + scene + maths), minified | pendulum 10.3 kB, magnet 8.3, pH 8.8, pulse 8.2, dice 7.7, clinometer 6.2 (gzip 2.7–4.5 kB each) |
| Each experiment's spec (English + Tamil, 9 phases, quiz), minified chunk | 8.5–10.1 kB (gzip 2.7–3.1 kB); the JSON source is 10–11 kB |
| Runner screen (loaded with the first experiment) | 26.5 kB (gzip 9.5 kB) + 3.7 kB CSS |
| Shared AR kit pieces (plot, particles, trail) and signal helpers | 2.1 + 1.8 + 1.2 + 1.9 kB |
| Main bundle | 264 kB (gzip 83 kB); three.js is a separate chunk that was already there |
| Unit tests | 130 passing (27 existing pendulum tests + 103 new), about 0.3 s |

## Sensor and render caps (in code)

Motion 50 Hz · compass 20 Hz · microphone 20 frames/s with FFT 2048 · camera frames 64×48 at most 30/s · AR 30 fps ·
pixel ratio ≤ 1.5 · wake lock only while an experiment is open · all sensors stop on backgrounding and on exit.

## To fill on a phone (5-minute sessions)

Open the experiment, start measuring, then on the laptop: `scripts/perf-report.sh <id> 5`
(`pendulum`, `magnet`, `ph`, `pulse`, `clinometer`, `dice`, `sound`). The script saves the raw `dumpsys` output under `perf/`
(git-ignored) and prints the summary to paste here. For fps / frame ms / JS heap, add `?hud` to the address in a browser, or in the app tap the experiment's title five times quickly (tap five times
again to hide it); the readout appears on the AR stage.

| Experiment | Janky frames % (gfxinfo) | 95th percentile frame ms | App CPU % mean / max | PSS MB start → end | Battery % used / 5 min | Battery temp rise °C | HUD fps | Opens in (ms) |
|---|---|---|---|---|---|---|---|---|
| pendulum | | | | | | | | |
| magnet | | | | | | | | |
| ph | | | | | | | | |
| pulse | | | | | | | | |
| clinometer | | | | | | | | |
| dice | | | | | | | | |
| sound | | | | | | | | |

Device: ________  Android: ____  Build: ________  Screen brightness: ____  Date: ______

## Desktop proxy (4x CPU throttle) - NOT a phone measurement

`scripts/browser/perf-proxy.mjs`: production build, headless Chromium, 390x800, fake camera/mic, **software WebGL**, 4x CPU
slowdown, demo mode. Frame times are therefore JavaScript submission cost, not GPU cost.

| | result |
|---|---|
| Home screen | visible 323 ms, first paint 660 ms, 357 KB JS+CSS, 2 long tasks (longest 74 ms) while loading |
| Open an experiment (press card → AR canvas) | 465-675 ms |
| AR stage, every experiment | 30 fps (cap), mean frame 0.8-1.7 ms, p95 <= 2.5 ms |
| Long tasks > 50 ms while measuring | 0 in all 13 |
| JS heap | 6.5 → 9.1 MB peak |
| Per-experiment chunk (raw / gzip) | 6.4-10.4 KB / 2.8-4.5 KB; Runner 24 KB / 8 KB; all 13 specs 122 KB / 38 KB gz |

Known proxy artefacts: `dice` reports ~13 fps (it only redraws while the die moves: render on demand); `leaf` reports 0 fps
(static scene until a photo is taken). Scene self-check (13/13): update <= 0.4 ms mean, disposal returns every object,
geometry and texture to zero. Leak test, 30 open/close cycles per experiment: stages, render loops and sensors return to 0 in
all 13; JS heap grows 1.9-4.9 MB over 30 cycles (7 of 13 exceed our 3 MB allowance; the 40-cycle heap-snapshot diff earlier
showed compiled code and timing entries, not app objects, but this is NOT proven flat and is flagged honestly).

## Real phone (Xiaomi/Redmi 23027RAD4I, Adreno 610), over USB - debug build, demo mode (simulated sensors), 8 s each

`scripts/browser/device-perf.mjs` reads Android's own `dumpsys gfxinfo` and the WebView over DevTools. Phone was on USB power and warm (38 → 40 °C); only 8 s per experiment, so no sustained-heat or battery claim.

| experiment | janky frames % | gfx frame ms p50/p90/p99 | AR frame ms mean/p95 | fps | long tasks |
|---|---|---|---|---|---|
| pendulum | 0.2 | 13/14/18 | 0.96/1.30 | 30.3 | 0 |
| magnet | 0.2 | 14/18/19 | 0.73/1.00 | 30.5 | 0 |
| ph | 6.4 | 13/16/25 | 1.52/2.00 | 30.4 | 0 |
| pulse | 0.2 | 13/14/17 | 0.79/1.00 | 30.3 | 0 |
| clinometer | 0.2 | 14/18/21 | 0.90/1.20 | 30.4 | 0 |
| dice | 0.2 | 13/14/17 | 0.73/1.00 | 14.2 (on demand) | 0 |
| sound | 0.1 | 13/17/20 | 0.54/0.70 | 30.5 | 0 |
| speedtrap | **8.7** | 14/26/42 | 0.60/0.80 | 29.9 | 0 |
| fizz | 0.3 | 13/15/19 | 1.02/1.30 | 30.4 | 0 |
| breathing | 0.1 | 13/14/17 | 0.59/0.70 | 30.4 | 0 |
| reactions | 1.7 | 13/15/18 | 0.53/0.70 | 30.4 | 0 |
| leaf | 0.2 | 17/19/29 | static | 0 | 0 |
| anglesum | 4.9 | 13/15/18 | 0.74/1.00 | 30.4 | 0 |

Scene self-check on the phone: 13/13 clean disposal, update <= 0.39 ms mean. **Honest reading:** 30 fps holds; JS cost is
under 2 ms a frame. Speed Trap (8.7% janky, p99 42 ms), pH (6.4%) and Triangle (4.9%) show occasional slow frames in this
short run; likely the camera pipeline / DOM text updates, not yet investigated. The "janky" count is Android's, measured
against a 60 Hz budget while we draw at 30 fps.

Real-phone sensor facts found while testing: the WebView's `devicemotion` rounds acceleration to 0.1 m/s² and rotation to
0.1 deg/s (a resting phone gave 17 distinct values in 40 s), which hides breathing; the app now reads motion natively at
full precision (resting phone: gyro noise 0.03 deg/s, accel stdev 0.004-0.017 m/s²). Camera reports 30 fps, torch
supported, `captureTime` provided, mic 48 kHz. Resting-phone breathing analysis correctly rejects (amplitude 0.003, quality 0.44).
