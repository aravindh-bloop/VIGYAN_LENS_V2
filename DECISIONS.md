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
