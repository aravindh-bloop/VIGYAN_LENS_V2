# SUMMARY: where VIGYAN LENS stands (2026-12-17, Round 2)

Round 1 was one finished experiment, the pendulum chapter. Round 2 turns the app into an **experiment engine** and adds
the rest of the P0 experiments. All of it typechecks, builds, and passes **130 unit tests**. **None of the Round 2
sensors, AR scenes or planner calls has been run on a phone or against the live models yet.**

## What is built

| Area | State |
|---|---|
| Phase skeleton | The pendulum's flow as nine reusable phases (architecture.md) |
| Experiment spec | TypeScript types + a runtime validator in `packages/shared`; English and Tamil content; quality gates; offline flag |
| Registry and runner | Specs, measurement modules and AR scenes are lazy chunks; one `Runner` screen walks any experiment; route `/lab/<id>`; library entries |
| Planner (new chapters) | Typed words and scanned-page concepts: built-in match by tags (offline, no model) → kept plan → one server call (Groq for words, Gemini for pages, each the other's backup) → validated spec → scripted fallback; cached by hash; tutor questions and a personal note fetched while the student analyses |
| Sensor service | Motion (50 Hz), compass (native plugin), microphone (FFT 2048, parabolic peak), camera (64×48 frames, torch); start/stop by listener, claimed per phase, stops on background and on exit; Simulated Demo Mode |
| AR kit | Stage (30 fps cap, render on demand, hidden = stopped, disposal), glow trail, vector arrow, live plot, beaker, instanced particles, angle arc, ruler, labels |
| **P0 experiments** | **Pendulum** (length vs period, energy bars, phase space, prediction ghost, g) · **Magnet Hunt** · **pH Indicator Lab** · **Pulse Lab** · **Clinometer** · **Dice Probability Lab** · P1 **Sound Lab** (microphone: pitch, note, spectrum bars, wave) |
| Offline | Built-in experiments, sensors, AR, quiz, lab record, voice: no network. An "Offline" note shows; new chapters and questions say they need the internet |
| Performance | Budgets and the measured size change in PERF.md; `scripts/perf-report.sh`; a hidden readout (five taps on the title) |
| Debug APK | Built (`apps/web/android/app/build/outputs/apk/debug/app-debug.apk`, 17.7 MB, debug) |

## Verified by tests (simulated signals)

Pendulum period/length fit and g, twist rejection · magnet: calibration, turning is not a magnet, sweep peak position,
1/d³ exponent · pH hue ↔ pH table, warm-light correction, patch reading · BPM from synthetic PPG at 55–160 bpm with noise
and drift, finger detection · tan height, pitch from gravity, angle-error bound · shake detection (still, tilt, bump,
weak, one and two shakes), fair dice, chi-squared, law of large numbers · FFT peak, note names, steady-pitch tracker, spectrum bars · spec validation, tag
routing, draft→spec, clamping, fallback · AR kit (particles, trail, beaker, arrow, arc) · sensor lifecycle. Tests found two
real bugs (the pulse peak resolution at high rates; the trail ring buffer being overwritten while read); both fixed.

## Not tested on a device (do these first: REAL_DEVICE_TEST_CHECKLIST.md)

- Everything Round 2 on a phone: sensor data, the native compass plugin and torch fallback, camera permission in the
  WebView, the AR scenes' look and speed, text-to-speech in Tamil, `requestVideoFrameCallback` frame rates.
- The planner against the live Gemini and Groq (no keys on the machine used for this round): the response schema, Tamil
  quality, the planning time. The assembly, validation and fallback are tested with mocked drafts.
- Measured performance on a phone (PERF.md has the empty table).

## Known limits

- **AR is an overlay, not world-anchored**: dark scenes drawn on screen, not pinned to the room. The camera is used as a
  sensor (pH, pulse), not as a see-through background.
- **pH is approximate (±1)**: red-cabbage colour table from published charts, not calibrated by us; the phone's auto
  white-balance limits it. **Magnet poles** (N/S) assume the phone lies screen-up over the magnet. **Clinometer**
  accuracy is set by a steady hand (1° ≈ 0.5 m at 15 m).
- A planned (non built-in) experiment is a generic model (graph, vectors, motion path, shape) with a slider: there is no sensor.
- **Not built:** P1 Speed Trap and Fizz Rate Lab; P2 Reaction Builder, Breathing Lab, Leaf Lab, Triangle Angle Sum
  (DECISIONS.md #47). The microphone and camera-frame channels they need already exist in the sensor service.
- The original pendulum chapter and Show & Learn are unchanged.

## Rebuild

`JAVA_HOME=$(mise where java@temurin-21.0.13+9.0.LTS) ANDROID_HOME=~/Android/Sdk pnpm apk` (debug) or `pnpm apk:release`
(signed, key outside the repo). Tests: `pnpm --filter @vigyan/web test`. Perf: `scripts/perf-report.sh <id> 5`.


## Update: second half of Round 2 (2026-12-17)

- **13 experiments** now exist (added Speed Trap, Fizz Rate, Breathing, Reaction Builder, Leaf Lab, Triangle Angle Sum),
  a home screen with four subject tiles, Guided Demo Mode (`?auto=1`, dev-flagged), per-experiment error boundaries.
- **Verified:** 202 unit tests; typecheck clean; headless Chromium: all 13 play 9/9 phases in demo mode, scene self-check
  clean, robustness suite (refused permission, missing sensor, camera taken away, background, rotation, back, rapid taps,
  crash, offline) all pass; 4x-throttle desktop proxy; **real phone over USB**: scene self-check, sensor availability
  (motion 50-60 Hz, camera 30 fps + torch, mic 48 kHz, compass plugin delivering), gfxinfo frame stats (PERF.md).
- **Found on the real phone and fixed:** WebView rounds motion data to 0.1 units; now native full-precision motion.
- **Not yet verified by hand on the phone:** real Speed Trap / Pulse / Magnet Hunt / Fizz / Leaf / Triangle measurements.
- **APK:** release 12,783,037 bytes (v1.2.0 12,649,859: +133,178); debug 17,803,982.
