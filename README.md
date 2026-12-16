# VIGYAN LENS

> **📱 Download the Android app:** [VIGYAN-LENS.apk](https://github.com/aravindh-bloop/VIGYAN_LENS_V2/releases/latest/download/VIGYAN-LENS.apk) (Android 8.0+, 12.6 MB).
> Open the link on your phone, allow "install unknown apps" if asked, and tap Install. [Release notes](https://github.com/aravindh-bloop/VIGYAN_LENS_V2/releases/latest)


**Learn science by doing it.** Point your phone at a textbook page. VIGYAN LENS reads it, asks you to predict what will
happen, then turns your phone into the lab instrument: it measures a real experiment with the phone's own sensors,
draws the physics over the camera view, and explains, in English or Tamil, why your prediction was right or wrong.

Built for the **iQOO Builders Cup, Round 1**. The Round 1 demo is one experiment done fully: the **simple pendulum**.

## The pendulum, end to end

1. **Scan** a page about the simple pendulum (or upload a PDF page, or type "pendulum"). Gemini reads it and the
   concept card appears in about two seconds: the concept, a one-line summary and **T = 2π√(L/g)**.
2. **Predict.** The tutor asks: if the string is longer, will it swing faster or slower? And: guess the period of a
   30 cm pendulum.
3. **Set up.** Tie the phone to a string, enter the length L, pull it a hand width to the side, let go.
4. **Measure.** For 12 seconds the phone records its own gyroscope and accelerometer, shows a live graph, and finds the
   period T with its uncertainty: a zero-phase filter, an autocorrelation, and a straight-line fit of the swing times.
5. **See it (AR).** Over the live camera: the pendulum swinging at the *measured* period, the gravity and tension
   arrows on the bob, and the **Prediction Ghost**, a translucent pendulum swinging at *your predicted* period, so you
   watch the two drift apart if the guess was wrong.
6. **Rediscover the law.** Two more trials (20 and 60 cm). The app plots T against √L, fits a line through the origin,
   and computes **g from the slope** with its % error against 9.8 m/s².
7. **Explain.** The tutor compares your prediction with your data and explains why (English, or Tamil at a tap), then
   a 4-question quiz.
8. **Lab record.** One tap: a CBSE-style practical record (aim, apparatus, theory, observation table, graph,
   calculation of g, result, sources of error) to share or save as a PDF.

Every number comes from the phone's own sensors and the app's own code. The AI models choose words and explain; they
never produce a measurement. See [REAL_VS_STUBBED.md](REAL_VS_STUBBED.md).

Any other page gets the concept card, an explanation, the quiz and an "experiment coming soon" card that names the
sensor it would use. Speed of Sound and Projectile Motion are on the home screen as "coming soon".

## How it is built

- **Android app**: the React + TypeScript app in `apps/web`, wrapped with **Capacitor 9** (`apps/web/android`).
  Camera and microphone through the WebView, motion sensors through `DeviceMotionEvent`, the AR view with **three.js**
  over the camera feed, the tutor's voice with the phone's own text-to-speech.
- **Server** (`apps/server`, Node + Hono): holds the only two keys and talks to the models.
  - **Gemini** (`gemini-3.1-flash-lite`, Gemini API key): reads the page photo into a JSON lesson plan, streamed.
  - **Groq** (`openai/gpt-oss-120b`): the tutor agent (function calling, one tool per experiment step), the
    explanations, the quiz. If Groq fails, Gemini takes over with the same tools.
  - **Gemini Live** (`gemini-3.8-live`): voice questions and answers about a page.
- **Shared** (`packages/shared`): the lesson types and the tutor's tool definitions, used by both.

Details and diagrams: [architecture.md](architecture.md). Decisions and why: [DECISIONS.md](DECISIONS.md).

## Run it

You need Node 24 or newer and pnpm 9, plus two API keys: a **Gemini API key** (Google AI Studio) and a **Groq API
key**. No Google Cloud project and no other accounts.

```bash
pnpm install
cat > apps/server/.env.local <<'KEYS'
GEMINI_API_KEY=...
GROQ_API_KEY=...
KEYS
pnpm --filter @vigyan/server check     # one real call to each key
```

**In a browser** (development, with a simulated sensor for computers that have none):

```bash
pnpm --filter @vigyan/server dev       # the server on :8080
pnpm --filter @vigyan/web dev          # the app on :5173
# open http://localhost:5173/?simsensor  (the simulated sensor exists only in dev builds and says so on screen)
```

**On an Android phone**:

```bash
pnpm demo:serve                        # the server + a free Cloudflare quick tunnel; prints an https address
JAVA_HOME=<a JDK 21> ANDROID_HOME=~/Android/Sdk pnpm apk
adb install -r apps/web/android/app/build/outputs/apk/debug/app-debug.apk
# in the app: Settings → Server address → paste the https address → Save and test
```

The full checklist for the phone is [PHONE_TEST.md](PHONE_TEST.md); the 2-minute video plan is
[DEMO_SCRIPT.md](DEMO_SCRIPT.md).

**Tests**: `pnpm --filter @vigyan/web test` runs the period-detection and fit tests on synthetic pendulums
(20/40/60 cm with noise: period within ±3%, g within ±5%; plus held still, too wide, too short, noisy, bumps).

## Repository

| Path | What |
|---|---|
| `apps/web/src/physics` | period detection, the law fit, the synthetic pendulum, their tests |
| `apps/web/src/sensors` | recording `DeviceMotionEvent` |
| `apps/web/src/ar` | the AR surface interface and the three.js camera overlay |
| `apps/web/src/views` | home, scan, lesson, the pendulum lab, the lab record, settings |
| `apps/web/android` | the Capacitor Android project |
| `apps/server/src` | lesson plans (`plan.ts`), the tutor agent (`tutor.ts`), Gemini, Groq, the quiz, the voice proxy |
| `packages/shared` | shared types and the tutor's tools |
| `scripts/demo-serve.mjs` | server + tunnel for phone testing |

## Credit and licence

Licensed under the Apache License, Version 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).

The pendulum page bundled for the demo (`apps/web/public/demo/pendulum-page.jpg`) is original, drawn by
`apps/server/scripts/make-demo-page.mjs`; no NCERT page is included, as NCERT books may not be republished.
