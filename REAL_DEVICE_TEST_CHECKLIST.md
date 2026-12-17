# REAL_DEVICE_TEST_CHECKLIST: Round 2 experiments

Nothing below has been run on a phone yet. Each line says what to do and what to expect; write what you saw next to it.
Install the debug APK first (`pnpm apk`, then `adb install -r apps/web/android/app/build/outputs/apk/debug/app-debug.apk`).
Open an experiment from the library: tap a subject, then the **AR** entry at the top of its list.

**Every experiment, first:**
- [ ] Setup phase → **Check** the sensor → "✓ Sensor ready" (camera/mic/compass may ask permission once).
- [ ] The **Demo mode** switch makes the experiment work with no sensor, and the app says "Demo mode".
- [ ] Airplane mode on: the experiment still opens and runs; a small "Offline: works fine" note shows. Questions in the
      explain phase say they need the internet.
- [ ] Leave the app (home button) mid-measurement and come back: the sensor stopped (the status light of the camera/mic is off).
- [ ] Switch EN ↔ த: the tutor text and the quiz change; "Read aloud" speaks (Tamil needs a Tamil voice installed).
- [ ] Five quick taps on the title show a readout (fps · ms · heap · sensors); when nothing moves it says "idle".

## Physics

### Pendulum (gyroscope)
1. Phone in a pouch on a 30 cm string from a fixed hook; one plane; enter **30 cm**; Start; pull aside ~10°, release gently.
2. **Expect** 12 s recording, then T ≈ **1.10 s** (formula 2π√(0.30/9.8)). Pass if within ±5%.
3. **Stopwatch check:** time 20 swings by eye on a second phone: 20 swings ≈ **22 s** (±1 s).
4. Do 20 cm (T ≈ 0.90 s) and 60 cm (T ≈ 1.55 s). **Expect** the graph dots on the magenta curve and g between **9.0 and 10.6 m/s²**.
5. Swing wider than 20° → "wider than 20 degrees" refusal. Hold the phone still → "No swinging was detected".
6. Spin the pouch while it swings (twist): the period should still come out right.

### Magnet Hunt (compass)
1. Hide a fridge magnet (or a speaker) under a book. Keep other phones, laptops, and steel away. Lay the phone flat.
2. Start; hold still 2 s ("Hold still…" then "Now slide…"). **Expect** the background (|B|) 25–65 µT and calm readings (< 1.5 µT noise).
3. Slide the phone flat, without turning, over the book. **Expect** the ring to grow and the reading to rise to **> 30 µT**
   right over a fridge magnet; a speaker magnet gives more. The arrow points along the pull.
4. Stop: peak ≥ 4 µT and SNR ≥ 5, else the "No magnet found" message. Turning the phone with no magnet near should NOT trigger it.
5. Explore phase: touch the phone to the magnet, **Add point**, move 1 cm away each time, 6–7 points. **Expect** the graph to fall steeply;
   the fit exponent between **−2 and −4** (−3 for a small dipole; a fridge magnet is not a perfect dipole).
6. If the Magnetometer never delivers data, the Check says "No sensor data": note the phone model (the native plugin is untested).

### Sound Lab (microphone)
1. A quiet room; phone a hand's length from your mouth. Start; stay silent 1 s ("Quiet, please"), then hum one steady note and hold it ~1 s; Stop.
2. **Expect** the tallest bar and the Hz readout to follow your pitch. A hum at the low end of a voice is about **100–150 Hz** (adult) or **200–300 Hz** (child);
   check against a tuner app or a keyboard: within **±2%** (about a quarter-tone). Note name and cents shown.
3. A tone-generator website at **440 Hz** should read **439–441 Hz, A4**.
4. Hum an octave higher: ratio **1.95–2.05**. Tap a glass with a spoon: a ringing tone around 1–3 kHz; add water, tap again: pitch drops.
5. Talking or a noisy room gives "No steady note" / "too noisy". The microphone light goes off when you stop or leave the app. No sound is stored.

### Speed Trap: not built (DECISIONS.md #47).

## Chemistry

### pH Indicator Lab (camera)
1. Boil chopped red cabbage in water, cool, strain. Three clear glasses on white paper: + lemon juice, + plain water, + baking soda.
   Even daylight, no glare.
2. Start; point the middle square (green box on the preview) at the **white paper**, tap **White**. Then point at the liquid, wait until
   the colour is steady, tap **Lock colour**.
3. **Expect (±1 pH):** lemon juice pink/red → **pH 2–3 · acid**; water violet → **pH 6.5–7.5 · neutral**; baking soda blue-green → **pH 9–10 · base**.
4. Do at least two liquids; the analyse phase sorts them from acid to base.
5. A very pale liquid → "too pale"; a glare/dark scene → "too dark or too bright"; a moving phone → "The colour moved too much".
6. Without tapping White first, the reading is not valid (the button is the reference): confirm the hint says so.

## Biology

### Pulse Lab (camera + torch)
1. Sit 1 minute. Cover the back camera **and the torch** with the tip of the index finger, lightly. Hand on the table.
2. Start. **Expect** the torch to light, "Good. Keep still…" after ~2 s, a first BPM after ~7 s, and a final value at 20 s.
3. **Compare with the real pulse** (count beats at the wrist for 30 s × 2, or a smartwatch): within **±5 bpm**.
   Typical resting 60–100 bpm for a child.
4. Do 1 minute of jumping jacks, measure again: **expect +20 to +50 bpm**. The heart on screen beats at the measured rate.
5. Finger off the lens or pressed too hard → "No fingertip seen" / "The signal was uneven".
6. If the torch does not light: the native fallback is untested; note the phone model.

## Maths

### Clinometer (accelerometer)
1. Pick a wall or tree and measure its true height with a tape (or use a door, 2.0 m). Measure the distance to its foot (tape).
   Enter **distance**, **your eye height**, and the **true height** (so the record shows the error).
2. Hold the phone flat like a ruler, sight along the **top edge** at the top of the object, hold steady, **Lock angle**.
3. **Expect** the live angle to read 0° with the phone flat and level, and ~90° pointing straight up. Height within **±10%** of the tape at 5–15 m
   (one degree of error at 15 m and 40° is about 0.5 m).
4. A second distance should give nearly the same height (the analyse phase shows the spread; < 10% is good).
5. An unsteady phone → "not steady"; an angle under 3° or over 80° → asks you to stand nearer or farther.

### Dice Probability Lab (accelerometer)
1. Start; shake the phone like a dice cup for about a second, then stop. **Expect** one roll about 0.4 s after you stop, and the die to tumble and land.
2. Slowly tilting or carrying the phone must **not** roll. A weak shake may not roll: shake harder.
3. **Roll** (button) and **Fast roll ×50** also work. After 60+ rolls the bars should be near the 1/6 line; the curve in the analyse phase settles near 0.167.
4. With fewer than 30 rolls, Stop says "Roll at least 30 times".

## Planned chapters (needs internet and the server)
- [ ] Type "magnetic field" in **Bring any textbook**: the Magnet Hunt opens at once, offline too.
- [ ] Type "photosynthesis": a lesson opens; **Open the experiment** plans one (a graph, shape or vector model). *Never run against the live models.*
- [ ] Airplane mode: the same button says new chapters need the internet.
