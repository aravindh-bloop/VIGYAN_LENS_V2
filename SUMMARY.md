# SUMMARY: where VIGYAN LENS stands (2026-12-15)

Branch `vigyan-lens`, the project history. **The full pendulum flow works end to end in a browser at
phone size against the real Gemini and Groq. It has not been run on a phone yet.** The debug APK is built:
`apps/web/android/app/build/outputs/apk/debug/app-debug.apk` (6.4 MB). It contains no API keys (checked).

## Done

| # | Item | State |
|---|---|---|
| 1 | Pendulum flow end to end | Scan → concept card → predict → measure (live graph) → result → Prediction Ghost (AR) → 3 trials → T vs √L, g → explanation (EN/தமிழ்) → quiz → lab record. Last run: concept card 1.8 s from a fresh read, agent turns 0.35–0.85 s, trials within 0.4% of the formula, g = 9.81 m/s² (0.1%), no page errors |
| 2 | Simulated sensor harness (dev only) | `physics/simulate.ts`; in the app only in dev builds (`?simsensor` / Settings), with a banner; none of it in a production bundle |
| 3 | Unit tests | 27 passing (`pnpm --filter @vigyan/web test`): 20/40/60 cm within ±3% (actual 0.1–0.3%), g within ±5% (actual 0.3%), accelerometer only, held still, too wide (35°, flagged), too short, no samples, noisy, bumps, pure noise, the phone twisting on the string |
| 4 | Speed | Streamed plan (concept first) with a hedged second request; streamed explanations; plans cached by image hash on the phone and the server (re-scan 0.02–0.1 s); the next trial's words prefetched while measuring; the quiz warmed in the background; stage timings in the console in dev builds |
| 5 | Failure handling | Offline and unreachable messages; a written tutor script for every step when no model answers; 429 retry → other Groq model → Gemini; Groq plans typed concepts if Gemini fails; camera/mic/motion permission messages; no-swing / too-few / uneven / too-wide; blurry/dark/not-a-page photos. Server paths tested with bad keys |
| 6 | Polish | VIGYAN LENS branding, new icon and splash (all sizes), dark theme including Android system bars, skeleton loaders, big touch targets, portrait only |
| 7 | Demo mode | Settings toggle: big text, the sample page read in advance (opens in 0.1 s). Sensors untouched |
| 8 | `pnpm demo:serve` | Server + Cloudflare quick tunnel, prints the https address. Tunnel verified (HTTP 200) |
| 9 | Submission docs | README (credit + licence), architecture.md (Mermaid), DEMO_SCRIPT.md, REAL_VS_STUBBED.md, DECISIONS.md, PHONE_TEST.md |
| 10 | Debug APK | Built, with the sample-page button for recording |

Also: Upload PDF (pdf.js page picker), Type a concept, the "coming soon" path for other pages, the Speed of Sound and
Projectile tiles, the `measure_sound` / `track_object` stubs (TODO, return `coming_soon`).

## Not tested on a real device

- Whether `devicemotion` (with `rotationRate`) fires in the app's WebView on your phone, and whether real periods
  match a stopwatch. **This is the one thing that decides the demo.**
- Camera and microphone permission prompts, the AR overlay on a real camera, Android text-to-speech (and whether a
  Tamil voice is installed), the share sheet, the tunnel from the phone.
- The voice Q&A tutor (Gemini Live) through the app (the API itself was tested).
- A real PDF through the page picker.

## What to do first when you're back

1. **Follow PHONE_TEST.md, sections 1–6** (about 15 minutes): install, connect, scan, and one 30 cm measurement
   checked against a stopwatch. If the period is off or nothing is detected, send me what the checklist's last
   section asks for (server log, `adb logcat`, the `chrome://inspect` console, the numbers).
2. If it works, finish the checklist, then **record per DEMO_SCRIPT.md**.
3. **Rotate the two API keys after the competition.** They were pasted into the chat. They are not in git or the APK,
   but treat them as exposed.
4. **Put the branch somewhere safe.** Push it to your own GitHub repository.

## Things to know

- **The experiment's step order is fixed by the app.** The agent words each step and calls its tool (forced). This is
  deliberate, for a reliable demo (DECISIONS.md #5); say "the tutor is an agent with guard-rails" in the pitch, not
  "the AI decides everything".
- **The AR is an overlay, not world-anchored.** It is turned against the phone's tilt. It animates the measured and
  predicted periods; it does not track the real bob (REAL_VS_STUBBED.md).
- **Rebuild the APK:** `JAVA_HOME=$(mise where java@temurin-21.0.13+9.0.LTS) ANDROID_HOME=~/Android/Sdk pnpm apk`
  (the system Java is a JRE only; a JDK 21 was installed with mise and is not your default).
- **Installed on this computer:** the Android SDK (`~/Android/Sdk`), Temurin JDK 21 (mise), pnpm 9.4.0 (npm -g),
  cloudflared (`~/.cache/vigyan-lens/`). `playwright-core` was used for browser tests from a scratch folder, not added
  to the repository.

## Chemistry: the Lime Water Lab (2026-12-17)

Built like the pendulum chapter: Chemistry shelf → "Chemical Reactions: The Lime Water Lab" → a chapter page with 12 stages
(learn, predict, make the lime water, set up, blow, zoom into the molecules, watch the cloud, keep going until it clears,
control test with vinegar + baking soda and plain air, explain + respiration, quiz, lab record). English and Tamil, all text
written in advance, works with no connection once the AR pack is cached. A virtual lab: your breath (microphone) is the
real input; hands (camera) or touch move the glassware; the chemistry is a scaled two-stage dose model.

- **Verified without a phone:** 118 unit tests (equations balance, dose model, breath detection on synthetic audio, hand maths,
  liquid conservation, the world rules, the demo hands running the real rules end to end, packs and offline fallback,
  recipes); typecheck clean. The prepare, set-up and blow steps were also seen once running in headless Chromium in demo mode.
- **NOT tested on a phone:** hand tracking, the microphone, the camera, orientation anchoring, performance, pack download on
  a real network, Tamil text rendering, anything visual beyond that one headless look.
- Docs: DECISIONS.md #32-40, REAL_DEVICE_TEST_CHECKLIST.md, JUDGES_NOTES.md, PERF.md (sizes).
- **APK:** release 12,705,183 bytes (v1.2.0: 12,649,859, so +55,324); debug 17,774,403. The AR packs are not in the APK
  (lime-lab 3,809 B raw / 927 B brotli; hand pack 11,310,851 B over the wire, once).
