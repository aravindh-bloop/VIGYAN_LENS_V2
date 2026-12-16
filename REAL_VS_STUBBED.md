# What is real, what is stubbed, what is untested

An honest list for the judges and for us. "Tested" means tested on a computer (unit tests, the real server with the
real models, and the app in Chromium at phone size). **Nothing has yet been run on a real Android phone.**

## Real

| Feature | How it works | Tested |
|---|---|---|
| Reading a page | Gemini `gemini-3.1-flash-lite` reads the photo into a lesson plan, streamed | Yes: concept card in 0.9–1.8 s on the bundled page (Gemini's own latency varies, up to ~4 s) |
| PDF upload | pdf.js draws the chosen page on the phone; it is sent like a photo | Build only; not clicked through with a real PDF |
| Typed concept | Gemini plans it as if it were the textbook page (Groq if Gemini fails) | Yes ("speed of sound", "simple pendulum") |
| Re-scan is instant | Plans kept by the image's sha-256, on the phone and on the server | Yes (0.02–0.1 s) |
| The tutor agent | Groq `openai/gpt-oss-120b`, function calling, one forced tool per step, streamed; Gemini with the same tools if Groq fails | Yes: 0.35–0.73 s per turn; the Gemini fallback with a bad Groq key |
| Order of the steps | **Fixed by the app**, not chosen by the model (see DECISIONS.md #5) | — |
| `ask_prediction` | Choice buttons and a number field, worded by the agent | Yes |
| `measure_motion` | `DeviceMotionEvent` (gyroscope first, accelerometer fallback) for 12 s → `physics/period.ts` → T ± uncertainty | **Algorithm**: 27 unit tests on synthetic data. **On a phone: not yet** |
| Live graph | The main motion axis, drawn as it arrives; swings marked after | In the browser with the simulated sensor |
| `fit_law` | T = k√L through the origin, g = 4π²/k², % error, r² — TypeScript on the phone | Yes (tests + browser) |
| `show_ar` | three.js over the live camera: the pendulum at the measured period, the Prediction Ghost at the predicted period, the arc, gravity and tension arrows; turned against the phone's roll | In the browser with a fake camera. Not on a phone |
| Prediction Ghost | The student's guess (for 30 cm, scaled by √L if the trial length differs) drives the ghost; it drifts out of step | Yes (browser) |
| Whether the prediction was right | Computed by the app from the numbers, then explained by the model | Yes (the model once called a 27% miss "right" before this) |
| `explain` | Groq, streamed; English or Tamil; Gemini if Groq fails | Yes, both languages |
| Quiz | 4 questions by Groq, written in the background when the lesson is made | Yes |
| Lab record | A CBSE-style template filled with the trials (no model); share or print to PDF | Yes (browser); Android share sheet not tested |
| Tutor's voice | The phone's own text-to-speech (Capacitor plugin on Android, Web Speech in a browser) | Not on a phone. Tamil needs a Tamil voice installed |
| Voice Q&A (non-pendulum pages) | Gemini Live `gemini-3.8-live` over the API key, page questions only | A direct API test (first audio 1.7 s); not through the app |
| Failure handling | Offline messages and a written tutor script per step, retry + model fallbacks, permission messages, no-swing / too-few / irregular / too-wide | Server paths tested with bad keys; sensor paths by unit tests |

## Stubbed (clearly marked, interface ready)

| Feature | State |
|---|---|
| `measure_sound(mode)` — speed of sound by echo, frequency by FFT | Tool defined in `packages/shared/src/tools.ts`, marked TODO; returns `coming_soon`. Not offered to the agent |
| `track_object(duration_s)` — projectile by camera tracking | Same |
| Speed of Sound, Projectile tiles on the home screen | "Coming soon", not tappable |
| "Experiment coming soon" card on any non-pendulum page | Names the experiment and sensor Gemini suggests |
| A native ARCore surface | Not built. `ArSurface` (ar/types.ts) is the interface it would implement |
| Voice tutor tools ("measure it again" by voice) | Not built; Gemini Live answers questions only |

## Dev only (never a real measurement)

- **Simulated sensor**: a synthetic swinging phone (`physics/simulate.ts`) used by the unit tests and, in development
  builds only, by the app (`?simsensor` or Settings). It shows a "SIMULATED SENSOR" banner and marks the lab record.
  A production build contains none of this code (checked by searching the built bundle).
- **Sample pendulum page**: an original page drawn by a script (no NCERT page is bundled). Its *reading* by Gemini is
  real; it is there so a slow camera scan cannot spoil the video. The button exists in dev builds and in the debug
  APK (built with `VITE_DEMO=1`), not in a plain production build.

## Not tested on a real device (do these first)

1. Does `devicemotion` fire inside the Capacitor WebView on your phone, with `rotationRate`? (Expected: yes.)
2. Is the measured period close to a stopwatch (10 swings)? Real phones twist, bounce and are not point masses.
3. Camera and microphone permission prompts in the app.
4. The AR overlay on the real camera; how much the tilt compensation helps.
5. Android text-to-speech, especially Tamil.
6. The Share sheet for the lab record.
7. The Cloudflare tunnel from the phone (this computer's DNS was slow to see new tunnel names).
