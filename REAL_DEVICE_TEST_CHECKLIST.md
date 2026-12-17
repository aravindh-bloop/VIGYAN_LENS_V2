# REAL_DEVICE_TEST_CHECKLIST: all 13 experiments

**Nothing here has been run on a phone.** Everything was verified on a computer (unit tests with simulated signals, and the
whole app in headless Chromium in demo mode). Each row has a **Pass** column: write ✅ or ❌ and what you saw.
Order: by risk, the likeliest to need a fix first.

Install: `pnpm apk`, then `adb install -r apps/web/android/app/build/outputs/apk/debug/app-debug.apk`. Open an experiment from
the home screen: tap a subject tile, then the experiment's card.

## 0. Every experiment (do once on the first one, glance at the others)

| # | Do this | Expect | Pass |
|---|---|---|---|
| 0.1 | Setup phase → **Check** | "✓ Sensor ready"; a permission prompt the first time (camera / microphone) | |
| 0.2 | Refuse the permission, then Start | A red box explains and offers **Demo mode** and **Try again**; never a blank screen | |
| 0.3 | **Demo mode** switch, then run the experiment | It works with no sensor, and the screen says "Demo mode" | |
| 0.4 | Airplane mode on, open any built-in experiment | Opens and runs; "Offline: works fine" shows; the explain-phase question box says it needs the internet | |
| 0.5 | Press Home mid-measurement, come back | The trial stopped ("Paused while the app was in the background"); the camera / microphone light is off | |
| 0.6 | Android back button inside an experiment | Goes back to the home screen, no stuck screen | |
| 0.7 | Double-tap Next / Start quickly | One phase at a time; one measurement at a time | |
| 0.8 | EN ↔ த, then **Read aloud** | Text and quiz change; the voice speaks (Tamil needs a Tamil voice installed) | |
| 0.9 | Tap the experiment's title 5 times quickly | A readout appears: fps · ms · heap · sensors, and "idle" when nothing moves | |
| 0.10 | Open and close an experiment 10 times | No slowdown; the phone does not get warm | |

## 1. Magnet Hunt (compass sensor: the native plugin is untested)

1. Hide a fridge magnet under a book. Keep other phones, laptops and steel away. Phone flat on the table.

| # | Do this | Expect | Pass |
|---|---|---|---|
| 1.1 | Start, hold still 2 s | "Hold still…" then "Now slide the phone…". If "No compass data arrived": note the phone model | |
| 1.2 | Slide the phone flat over the book, without turning | The ring grows near the magnet; reading **> 30 µT** right over a fridge magnet (a speaker magnet gives more) | |
| 1.3 | Turn the phone on the spot, no magnet near | The reading must **not** jump (|B| is used, not the vector) | |
| 1.4 | Stop | Peak ≥ 4 µT and "SNR" good, else "No magnet found" | |
| 1.5 | Explore: touch the magnet, **Add point**, move 1 cm, repeat 6–7 times | The graph falls steeply; fit exponent between **−2 and −4** | |

## 2. Pulse Lab (camera + torch: the torch fallback is untested)

| # | Do this | Expect | Pass |
|---|---|---|---|
| 2.1 | Sit 1 min. Cover the back camera **and torch** with the index fingertip, lightly. Start | Torch lights; "Good. Keep still…" after ~2 s; a first BPM after ~7 s; final at 20 s | |
| 2.2 | Compare with your wrist pulse (30 s × 2) or a smartwatch | Within **±5 bpm**; resting child 60–100 | |
| 2.3 | 1 min of jumping jacks, measure again | **+20 to +50 bpm**; the heart on screen beats at the new rate | |
| 2.4 | Finger off / pressed hard | "No fingertip seen" / "The signal was uneven" | |

## 3. Speed Trap (camera frames)

Set two marks (shoes) **2.0 m** apart on the floor. Prop the phone sideways on a chair, looking along the path from the side; enter 2 m;
line the marks up with the two glowing gates. Even light, plain floor.

| # | Do this | Expect | Pass |
|---|---|---|---|
| 3.1 | Start, wait for "Ready" | ~1 s of "Learning the room…" | |
| 3.2 | Roll a toy car past both gates, 3 times at similar speed | Each shows a speed; the 3 values within **±10%** of each other; both gates flash | |
| 3.3 | Check one with a stopwatch on a long path | Within **±10%** (one frame = 33 ms: error is larger above 3 m/s) | |
| 3.4 | Walk past at normal pace (~1.2 m/s over 2 m) | **0.9–1.6 m/s** | |
| 3.5 | Wave a hand across one gate only | No result (needs both gates) | |
| 3.6 | Switch the room light on/off while idle | No false crossing | |

## 4. Sound Lab (microphone)

| # | Do this | Expect | Pass |
|---|---|---|---|
| 4.1 | Quiet room. Start, silent 1 s, hum one note ~1 s, Stop | The tallest bar and the Hz follow your pitch; note name + cents | |
| 4.2 | A tone generator at **440 Hz** | **439–441 Hz, A4** | |
| 4.3 | Hum an octave higher | Ratio **1.95–2.05** | |
| 4.4 | Tap a glass; add water; tap again | A ringing tone ~1–3 kHz; more water → lower | |
| 4.5 | Talk, or a noisy room | "No steady note" / "too noisy". Mic light off after Stop | |

## 5. pH Indicator Lab (camera colour)

Red-cabbage juice (boil, cool, strain) in three clear glasses on white paper: + lemon juice, + water, + baking soda. Daylight, no glare.

| # | Do this | Expect | Pass |
|---|---|---|---|
| 5.1 | Start; green box on the **white paper**, tap **White**; then the liquid, tap **Lock colour** | A reading | |
| 5.2 | Lemon juice (pink/red) | **pH 2–3, acid** (±1) | |
| 5.3 | Plain water (violet) | **pH 6.5–7.5, neutral** | |
| 5.4 | Baking soda (blue-green) | **pH 9–10, base** | |
| 5.5 | A very pale liquid / glare / moving phone | "too pale" / "too dark or too bright" / "colour moved too much" | |

## 6. Breathing Lab (accelerometer on the belly: the signal may be weak on some phones)

| # | Do this | Expect | Pass |
|---|---|---|---|
| 6.1 | Lie down, phone flat on the belly, screen up, hands at the sides. Start, breathe calmly 30–60 s | Lungs on screen rise and fall with you | |
| 6.2 | Compare with a count of your breaths over 60 s | Within **±2 breaths/min**; calm child **15–25** | |
| 6.3 | Talk, or move | "Too much movement" | |
| 6.4 | Stop before 30 s | "Too short" | |
| 6.5 | If "The phone could not feel your breathing": try a thin phone case off, or the chest instead; note the model | | |

## 7. Fizz Rate Lab (microphone, 2–8 kHz)

Tall cup, **2 heaped teaspoons** of baking soda, phone leaning on the cup with its microphone near the top, quiet room. Vinegar 20 ml then 40 ml (clean cup).

| # | Do this | Expect | Pass |
|---|---|---|---|
| 7.1 | Start, quiet 1.5 s, pour the vinegar | "fizz … dB" rises above 6; bubbles appear; it finishes by itself when fizzing dies | |
| 7.2 | Second trial with 40 ml | Longer and larger than the first (the compare bars); ratio of totals close to **1.5–2.5×** | |
| 7.3 | No fizz heard | "No fizz was heard": move the phone closer | |

## 8. Leaf Lab (camera still)

White paper, a **5 cm × 5 cm** square drawn in dark pen in the middle, a flat leaf beside it, phone straight above, bright even light.

| # | Do this | Expect | Pass |
|---|---|---|---|
| 8.1 | Start; the large camera view with a green frame; slide the frame to sit exactly on your square | The frame edges match the square | |
| 8.2 | Capture | A green mask of the leaf; "leaf area ≈ N cm²"; check the mask matches the leaf | |
| 8.3 | A leaf you can trace on cm² paper (count squares) | Within **±15%** (tilted phone and curled leaves add error) | |
| 8.4 | No leaf / dark table | "No clear green leaf" / "needs a white sheet" | |

## 9. Clinometer (accelerometer)

| # | Do this | Expect | Pass |
|---|---|---|---|
| 9.1 | Phone flat and level; Start | Live angle **0° ± 1** | |
| 9.2 | Pointing straight up | **~90°** | |
| 9.3 | A door (2.0 m) from 3 m, eyes 1.2 m; enter distance, eye height, true height 2.0; sight the top, **Lock angle** | Height within **±10%** | |
| 9.4 | A tree or wall measured from two distances | The two heights within **±10%** | |

## 10. Triangle Angle Sum (gyroscope, phone flat on a table)

Draw a large triangle (sides longer than the phone) with clearly different angles.

| # | Do this | Expect | Pass |
|---|---|---|---|
| 10.1 | Start; keep still 1.5 s | "Lay the phone along side 1…" | |
| 10.2 | Lock on side 1, turn to side 2, Lock, side 3, Lock, back to side 1, Lock (always the same way round) | Three angles; sum **180° ± 6°**; outside angles sum **360° ± 6°** | |
| 10.3 | Compare each angle with a protractor | Within **±5°** each | |
| 10.4 | Turn different ways, or lift the phone | A message about turning one way / the turns not closing | |

## 11. Dice Probability Lab (accelerometer)

| # | Do this | Expect | Pass |
|---|---|---|---|
| 11.1 | Start; shake like a dice cup for a second, stop | One roll ~0.4 s after you stop; the die tumbles and lands | |
| 11.2 | Tilt the phone slowly / walk with it | **No** roll | |
| 11.3 | **Roll** and **Fast roll ×50** buttons | Work; bars near the 1/6 line after 60+ rolls | |
| 11.4 | Stop with under 30 rolls | "Roll at least 30 times" | |

## 12. Reaction Builder (gyroscope + drag)

| # | Do this | Expect | Pass |
|---|---|---|---|
| 12.1 | Start; tilt/turn the phone | The molecules spin; drag with a finger also spins them | |
| 12.2 | **React** on each of the three reactions | Atoms swap partners over ~2 s; "same atoms before and after" ✓ | |
| 12.3 | Phone lying still on the table | The molecules do **not** slowly drift round | |

## 13. Pendulum (gyroscope)

| # | Do this | Expect | Pass |
|---|---|---|---|
| 13.1 | Phone in a pouch on a **30 cm** string, one plane; enter 30 cm; pull aside ~10°, release | T ≈ **1.10 s** (±5%) | |
| 13.2 | Stopwatch: time 20 swings | **22 s** ± 1 s | |
| 13.3 | 20 cm and 60 cm | T ≈ 0.90 s and 1.55 s; the dots lie on the magenta curve; g **9.0–10.6 m/s²** | |
| 13.4 | Swing wider than 20° / hold still / twist the pouch | "wider than 20 degrees" / "No swinging was detected" / period still right | |

## 14. New chapters and the demo (needs internet and the server)

| # | Do this | Expect | Pass |
|---|---|---|---|
| 14.1 | Type "magnetic field" in **Bring any textbook** | The Magnet Hunt opens at once (offline too) | |
| 14.2 | Type "photosynthesis" | A lesson opens; **Open the experiment** plans one (a graph, shape or vector model). *Never run against the live models* | |
| 14.3 | Airplane mode: the same button | Says new chapters need the internet | |
| 14.4 | Seven quick taps on the home logo, then **Guided demo** on a card | The experiment plays itself end to end; **Demo reel** plays four in a row | |
