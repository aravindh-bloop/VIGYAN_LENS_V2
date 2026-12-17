# Decisions

Made while building VIGYAN LENS. The newest instructions win: one perfect pendulum demo,
only the Gemini API key and the Groq key, keys only on the server.

## Models and keys

1. **Only two keys, both on the server** (`apps/server/.env.local`, git-ignored): `GEMINI_API_KEY` (Google AI Studio)
   and `GROQ_API_KEY`. Vertex AI, gcloud and `GCP_PROJECT` are gone. The keys are read once and removed from the
   environment. The APK and the web bundle contain no keys (they only know the server's address).
2. **Gemini `gemini-3.1-flash-lite` reads pages** (fallback `gemini-3.5-flash-lite`). Measured on the bundled page
   (2026-12-15): a full plan in 3.0 s, against 4.4 s for 3.5 Flash-Lite and 20 s for 3.6 Flash (which also invented a
   "metallic ball"). `gemini-2.5-flash-lite` is not available to new keys. The model gets a 1024 px copy at low media
   resolution (about a second faster than 1600 px, formula still read correctly).
3. **Hedged plan requests.** Gemini's time to the first word varied from 0.9 s to 6.5 s for the same page. If nothing
   has been written after 1.2 s, a second identical request starts; whichever writes first is used. This doubles the
   cost of the slow cases only.
4. **Groq `openai/gpt-oss-120b` for the agent and explanations**, `openai/gpt-oss-20b` for the quiz and the
   child-safe check, each the other's fallback. Both do streamed tool calls (0.5–0.8 s). `qwen/qwen3.8-27b` broke the
   stream and is not used. Groq is called with plain `fetch` (OpenAI-compatible), so there is no SDK to keep up with.
5. **The app is the director; the model is the voice.** Each experiment step allows exactly one tool, and the app
   forces it (`tool_choice`). The model writes what the tutor says, the questions and the options, and explains; it
   does not choose the order of steps. Reason: a flawless 2-minute demo. A free-choosing agent sometimes skips or
   repeats steps; for the pendulum the right order is known. The tools and the loop are real and shared, so freeing
   the order later is a small change in `LabView.tsx`.
6. **Every tool call carries a `say` argument.** With a forced tool call, `gpt-oss` writes no text before it, so the
   tutor would be silent. The words go in the call, and the server streams them out as the call arrives.
7. **Groq → Gemini fallback** for agent turns and explanations (same tools via `parametersJsonSchema`); a typed
   concept falls back to Groq when Gemini fails. A photo cannot (the Groq models here have no vision). A 429 is retried
   once on the same model, then the other Groq model, then Gemini.
8. **Gemini Live is kept** (it works with the API key: first audio 1.7 s) as voice Q&A on non-pendulum pages. It was not
   given the experiment tools; the pendulum lab uses the text tutor plus the phone's own text-to-speech, which is
   free, offline-capable and has Tamil voices.
9. **The verdict is computed, not judged.** Whether the direction guess was right and how far off the period guess
   was are computed in `LabView.tsx` and passed to the explanation as fact. Before this, the model once told a student
   whose guess was 27% too high that it "matched".

## Sensors and physics

10. **The gyroscope is the main signal.** The phone is the bob. An accelerometer on a pendulum reads almost nothing
    along the arc (gravity's pull along the arc is exactly what accelerates the bob); the rotation rate swings at the
    pendulum's own frequency. Without a gyroscope, the acceleration along the string is used; it repeats twice per
    swing, so the period is doubled.
11. **Twisting is removed.** A phone on a string twists about the string (vertical). The rotation about gravity's
    direction (the accelerometer's mean) is subtracted before choosing the main axis. The setup tells students to use a
    pouch or two tie points.
12. **The period is a straight-line fit of the zero-crossing times**, numbered by where they should fall, so one missed
    crossing does not break it; the fit's standard error is the uncertainty. A wide swing (over 20°) is measured but
    flagged (it really is slower, about 2% at 35°).
13. **`@capacitor/motion` is not used.** Version 9.0.2 has no Android code; it wraps the same `devicemotion` event.
    Android needs no permission for it; iOS's `requestPermission` is handled anyway.
14. **12 s recording, 5 s countdown, first 0.8 s skipped.** Enough for 6–11 swings at 20–60 cm, short enough for a
    video.
15. **Trial lengths 30, 20, 60 cm.** The period guess is for 30 cm, so the first trial is 30 cm and the Prediction
    Ghost compares like with like (if the student changes the length, the guess is scaled by √L). 20 and 60 cm spread
    √L well. All are editable.
16. **Unit tests use synthetic data** that model a real phone (large-angle period, damping, gyro bias and leakage,
    noise, jitter, dropped frames, bumps, twist). They prove the algorithm, not the phone: see REAL_VS_STUBBED.md.

## AR

17. **No WebXR.** `immersive-ar` does not run in Android's WebView. `OverlayAr` draws with three.js over the camera
    and turns against the phone's roll and pitch; it is not world-anchored and does not track the real bob (that is
    `track_object`'s job, not built). It animates the measured and predicted periods. `ArSurface` is the seam for a
    native ARCore plugin.
18. **Thick lines are meshes.** WebGL lines are 1 px on phones, so strings and arrows are stretched planes.

## App

19. **No sign-in.** Each phone has an anonymous id; the server allows 60 lessons a day per network address so a public
    tunnel cannot be run up.
20. **Plans are cached twice**: on the server by image hash, and on the phone (localStorage) so a re-scan opens with no
    network at all.
21. **Prefetch**: the next trial's words are fetched while the phone measures (they depend only on the length); the
    quiz is warmed when the lab opens. Turns that depend on the result cannot be fetched early.
22. **The lab record is a template, not generated.** Every number is the phone's; the fixed text is the standard
    practical's. No hallucination, works offline, instant.
23. **PDF pages are drawn on the phone** (pdf.js) and sent as images: one path for photos and PDFs, the user picks the
    page, no upload of whole books.
24. **The bundled demo page is original** (drawn by `scripts/make-demo-page.mjs`), because NCERT books may not be
    republished.
25. **The "sample page" button** is in dev builds and the debug APK (`VITE_DEMO=1`), not in a plain production build.
    The simulated sensor exists only in dev builds (compile-time checks; a production bundle has none of it).
26. **Demo mode** (Settings): bigger text and the sample page read in advance. It never touches measurements.
27. **The `explain` step** is shown with its own streamed endpoint (`/api/explain`) rather than as an agent turn; the
    tool exists in the shared definitions for the voice tutor and a future free-order agent.

## Tooling and repository

28. **`pnpm demo:serve`** uses an account-less Cloudflare quick tunnel. cloudflared is not installed on this machine
    and installing it needs sudo, so the script downloads Cloudflare's official binary once into
    `~/.cache/vigyan-lens/`. The tunnel was verified (HTTP 200 over IPv4); this computer's resolver returned only IPv6
    for new tunnel names, which it cannot reach, so the script's self-check reports that instead of failing.
29. **Android build**: the system Java here is a JRE only (no `javac`), so a Temurin JDK 21 was installed with `mise`
    (not made the default). The Android SDK is in `~/Android/Sdk`. Capacitor 9.2.0, debug builds allow plain http
    (for a laptop server); release builds are https only.
30. **Licence.** LICENSE (Apache-2.0) and NOTICE are kept.
31. **Not done, on purpose** (pendulum first): Speed of Sound, Projectile, voice tutor tools, ARCore, a release
    (signed) APK.

## Round 2: the experiment engine (2026-12-17)

32. **One runner, many specs.** Every experiment is a spec (JSON: nine phases, English and Tamil text, gates, quiz) plus a
    measurement module and an AR scene. `engine/Runner.tsx` walks the nine phases (learn, predict, setup, measure,
    compare, analyse, explore, explain, quiz, then the lab record). The phase names are the pendulum chapter's
    (architecture.md). The original pendulum chapter (`views/LabView.tsx`) is untouched; the engine's pendulum is a second,
    multi-length version beside it, reusing `physics/period.ts` and `physics/fit.ts`.
33. **Content is pre-baked, so a built-in experiment makes zero model calls.** The tutor's words, the prediction question,
    the explanation and the quiz are in the spec. The models are used for three things only: planning a new chapter,
    open-ended questions, and a personal note on the student's results.
34. **The validator lives in `packages/shared`** (hand-written, no schema library) and runs on both sides: the server
    validates what a model plans, the app validates what it loads.
35. **A model never writes a full spec.** It writes a compact draft (`ExperimentDraft`: texts, a few numbers, the choice of
    generic AR model). `draftToSpec` builds the nine phases in code, so the structure is always valid, and the output is
    short (faster). An invalid draft is sent back once with the problems listed; if that fails too, a scripted
    fallback spec is returned (and not cached). All arithmetic (graph points, paths) is `evalFn` in code.
36. **Routing to a built-in is by tags and needs two shared words** (`BUILT_IN_TAGS`), on the phone first (typed words
    and the words of a scanned page), so those cases are instant and offline. The same table is used by the server.
37. **Scanned pages reach the planner as text.** The lesson call already read the page with Gemini vision; reading it
    again would double the cost. The server route also accepts an image (`/api/experiments/plan`, Gemini vision) but the
    app does not use it today. It is **untested against the live models**: no API keys are on the machine used for this
    round, so only the assembly, validation and fallback are tested (with mocked drafts).
38. **The sensor service owns every sensor.** A channel starts with its first listener and stops with its last; an
    experiment may only use the channels of its current phase (`claim`), so camera + mic + fast sensors never run
    together by accident; everything stops when the app is hidden and when the experiment closes. Motion is capped at
    50 Hz, the compass at 20 Hz, the microphone at 20 frames/s, camera frames are 64×48 and at most 30/s.
39. **Simulated Demo Mode is explicit.** The student switches it on (or accepts it when a sensor does not answer); each
    experiment registers its own simulator, which feeds the same listeners. The runner shows it as "Demo mode".
40. **The compass uses a native plugin** (`VigyanSensorsPlugin`, `TYPE_MAGNETIC_FIELD`), because the Generic Sensor API is
    not reliable in WebViews; the plugin registers its sensor only between start and stop and unregisters on pause. The
    same plugin has a torch fallback for when the camera track refuses the torch constraint. **Both are untested on a device.**
41. **Magnet Hunt uses the change in field magnitude, not the vector.** Turning the phone turns the Earth's field in the
    phone's axes, which a vector difference would show as a magnet. |B| − |B₀| does not change when the phone only
    turns. The arrow uses the vector difference and is only trusted while the phone is slid flat without turning
    (the hint says so). The pole shown (field into or out of the screen) assumes the phone lies screen-up over the magnet.
42. **pH is an estimate and says so.** A white-paper reference corrects the light's tint; the hue of the liquid goes
    through a red-cabbage table (published colours, not calibrated by us) to a pH with ±1. The phone's own auto
    white-balance is the main remaining error.
43. **Pulse peaks use sub-sample positions.** At 30 fps and 160 bpm a beat is ~11 samples, so whole-sample peaks gave
    a 3.6 bpm error (a unit test found it); a parabola through each peak's top three samples fixes it.
44. **The dice are virtual.** A shake (or a tap) rolls a die whose face comes from `crypto.getRandomValues` (no modulo
    bias); the shake only triggers it. "Fast roll ×50" is labelled virtual.
45. **AR rules are in the stage, not in each scene**: 30 fps cap, render only when something moves or changes, loop
    stopped while the page is hidden, everything disposed on exit, pixel ratio ≤ 1.5, low-power GPU hint, no lights
    (flat neon materials). Particles, bars and pips are instanced meshes.
46. **APK growth is measured, not estimated**: release APK 12,728,775 bytes against 12,649,859 for v1.2.0 (+78,916 bytes,
    0.62%). The "6.4 MB" in the brief is the old debug APK of Round 1, not the baseline.
47. **Built beyond P0: Sound Lab (P1)**, because it exercises the microphone path and FFT that nothing else does. The rest of
    P1 and P2 followed in the next round (#48–#51).

## Round 2, part 2: all thirteen experiments, the home screen, demo mode, robustness (2026-12-17)

48. **Speed Trap times from the frames' own clocks.** The camera service now stamps each frame with
    `requestVideoFrameCallback`'s `captureTime` (falling back to the display time), not the time the app got round to it. A
    crossing is the activity-weighted time of a burst in a gate strip, and a burst ends only after a 250 ms pause, so an
    object longer than the strip (which lights it at its front and back edges) is ONE crossing whose centre is the middle of
    the two. Whole-picture brightness drift is subtracted before the strips are compared, so a cloud or auto-exposure is not
    a crossing. The uncertainty shown is one frame at each gate.
49. **Fizz Rate measures sound, and says so.** The 2–8 kHz band power above the room's own level is a proxy for bubbling
    rate. A trial starts at +6 dB and ends when the smoothed fizz has stayed under a quarter of its peak for 3 s. The
    prediction question is built so the physics is right: with plenty of baking soda the vinegar is the limiting reagent, so
    more vinegar means longer and more fizz.
50. **Reaction Builder keeps the chemistry in data.** Molecules, coefficients and shapes are data; atom counts are computed from
    them, never typed in, and a test checks every reaction is balanced and that every reactant atom has exactly one product
    atom of the same element (that pairing drives the animation). Shapes are illustrative, not exact geometry.
51. **Leaf area is scaled by a frame the student sizes**, not by finding the reference square automatically: sizing a
    frame to a drawn 5 cm square is robust and needs no computer vision beyond the green threshold. Only the biggest
    connected green patch counts. The uncertainty covers edge pixels and frame size, not tilt or shadows, and the screen says so.
    **Triangle Angle Sum's drift guard** is four things: measure the gyro bias at rest, subtract it, re-learn it whenever the
    phone is still for 0.4 s, and ignore rates within 0.6 deg/s of the bias; tests show a 2 deg/s bias makes the unguarded sum
    wrong by more than 15° and the guarded one right to within 5°.
52. **Home is CSS and text only.** Four subject tiles, then cards (class, sensor, offline, minutes). The 3D library is kept at
    `/library`. The experiment's code is fetched when a finger goes down on its card, never before, so the home screen stays
    light (an idle prefetch pulled three.js into the home screen and was removed).
53. **Guided Demo Mode drives the real screen** (it clicks the real buttons) with each experiment's own demo simulator, at real
    speed, from a seeded random generator, so a recording shows exactly what a student sees and every run looks the same. It
    is behind a developer flag (seven taps on the home logo, or `?dev`). The demo reel is one highlight from each subject.
    A bug it found: a demo simulator that counted virtual time while the maths integrated real time (the Triangle demo
    turned 35% too far under load): demo simulators now use real elapsed time.
54. **Trouble is reported, never hung.** The sensor service raises a *trouble* when a permission is refused, taken away
    (track `ended`), the sensor is missing, or it goes quiet for 4 s while measuring; the screen shows a plain message with
    **Demo mode** and **Try again**. Sending the app to the background ends the trial cleanly. Rapid taps are rate-limited.
    Saved progress is validated on load. Each experiment sits in its own error boundary; a scene that cannot get WebGL
    leaves the numbers working.
55. **Browser checks, honestly scoped.** `scripts/browser/*` run the production build in headless Chromium: Guided Demo Mode
    for all 13, a scene self-check (update ms, objects, GPU geometries and textures, and that disposal returns them to zero),
    an open/close leak test (stages, render loops, sensors, JS heap after GC from the 10th cycle), a robustness suite, and a
    desktop performance proxy at 4x CPU slowdown. A heap-snapshot diff of 40 open/close cycles showed the early heap growth is
    V8 compiled code and browser timing entries, not application objects. **None of this is a phone measurement**: WebGL is
    software here, so frame times are JavaScript submission cost, not GPU cost.
56. **Measure with a plain static server.** `vite preview` proxies /api to a missing backend, and that stalled the experiment
    chunk by ~6 s, which would have been reported as "open time". `scripts/browser/serve.mjs` is used instead.
57. **`scripts/planner-live-check.mjs` exists but was not run**: no API keys on this machine, and it refuses to run without
    them rather than pretend. The planner's results now carry `via` (built-in, cache, groq, gemini, fallback) and `attempts`.
