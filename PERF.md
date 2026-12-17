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
