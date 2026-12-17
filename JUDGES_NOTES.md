# VIGYAN LENS - notes for judges (one page)

**What it is.** A phone app that turns a Class 6-10 science/maths idea into a guided experiment: predict → set up → measure
with the phone's own sensors → compare → explain → quiz, in English and Tamil, with a live AR view. 13 experiments across
physics, chemistry, biology and maths.

**Real time, on the phone.** All sensing and maths run on the device: motion (50 Hz, native), compass (native), microphone
(FFT), camera frames (64x48 analysis, torch). The AR view is a small three.js stage capped at 30 fps that draws only when
something moves and stops when the app is hidden. On the test phone (Adreno 610): 30 fps, AR cost 0.5-1.5 ms a frame, no long
tasks, 13/13 scenes free every object on exit (PERF.md).

**Cloud, only when asked.** The 13 built-in experiments need no network and no account. Only "Bring any textbook" (scan a
page / type an idea → a new experiment) and the optional "ask" call a server, which holds the Gemini and Groq keys (the APK
contains neither; checked). If the network or a key is missing, a scripted fallback still produces a usable experiment.

**Light by design.** Release APK 12.78 MB (v1.2.0: 12.65 MB; +0.13 MB for 13 experiments). Each experiment is a ~3-4 KB
gzipped lazy chunk plus a spec. No model files, no textures; AR is drawn from code.

**Only measured numbers.** Every reading shows its uncertainty; things we could not measure say so on screen (leaf area
ignores tilt, fizz rate is a sound proxy, pH is colour-estimated ±1). Unit tests (202) check the maths against simulated signals.

**Honest limits.** Heap growth over 30 open/close cycles is 2-5 MB in a headless browser (counters are zero; not proven flat).
Speed Trap, pH and Triangle show 5-9% janky frames in an 8 s real-phone run. Sensor experiments were verified on the phone for
sensor availability and rendering, with simulated (demo) signals; real hand-held accuracy for Speed Trap, Pulse, Magnet Hunt,
Leaf and Triangle is still to be confirmed (REAL_DEVICE_TEST_CHECKLIST.md). The live AI planner was not run (no keys here).
