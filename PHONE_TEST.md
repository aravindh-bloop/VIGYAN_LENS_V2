# PHONE_TEST: the checklist for the first run on your phone

Follow it top to bottom; tick each box. About 30 minutes. Everything here has been tested on a computer, nothing yet
on a phone.

## 0. What you need

- [ ] The laptop with this repository; `apps/server/.env.local` has `GEMINI_API_KEY` and `GROQ_API_KEY`
- [ ] An Android phone (Android 8 or newer) with **Developer options → USB debugging** on, and a USB cable
- [ ] A string about 80 cm long, a pouch or a small bag for the phone (or tie the string to the phone at two points so
      it does not spin), a hook or a broom handle across two chairs, a tape measure
- [ ] A stopwatch (another phone)

## 1. Start the server and the tunnel (laptop)

```bash
cd <the project folder>
git checkout vigyan-lens
pnpm install
pnpm --filter @vigyan/server check      # expect two lines: "Gemini … →" and "Groq … → ask_prediction(…)"
pnpm demo:serve                         # leave it running; it prints an https://….trycloudflare.com address
```

- [ ] `check` printed one Gemini line and one Groq line, with no FAILED
- [ ] `demo:serve` printed a box with an `https://…trycloudflare.com` address (copy it)

*If the laptop says "This computer cannot reach the address yet": that's this computer's DNS, not the tunnel. Go on;
the phone usually reaches it.*

**Plan B, USB without a tunnel:** run `pnpm --filter @vigyan/server dev` in one terminal, then
`~/Android/Sdk/platform-tools/adb reverse tcp:8080 tcp:8080`, and use `http://localhost:8080` as the server address.

## 2. Install the app (laptop, phone on USB)

```bash
export ADB=~/Android/Sdk/platform-tools/adb
$ADB devices                                         # your phone is listed as "device" (accept the prompt on the phone)
$ADB install -r apps/web/android/app/build/outputs/apk/debug/app-debug.apk
$ADB shell am start -n in.vigyanlens.app/.MainActivity
```

To rebuild the APK after a change:
`JAVA_HOME=$(mise where java@temurin-21.0.13+9.0.LTS) ANDROID_HOME=~/Android/Sdk pnpm apk`

- [ ] The app opens: dark screen, "VIGYAN LENS", the new icon in the launcher
- [ ] An orange banner says "No server address yet"

## 3. Connect

- [ ] Tap the banner (or ⚙ Settings) → paste the https address → **Save and test** → "Connected. The AI keys are set
      on the server."
- [ ] Turn **Tutor voice** on. Leave **Demo mode** off for now.

## 4. Scan a page

- [ ] Home → **Scan a page** → Android asks for the camera → **Allow**
- [ ] Point at a pendulum page (an NCERT page, or the sample page on the laptop screen) → the big round button
- [ ] **What you should see:** the concept card fills in within about 2–4 s: "The Simple Pendulum", one sentence, and
      **T = 2π√(L/g)** in a box
- [ ] Back, then scan a *dark* or blurry photo → a friendly "too dark / too blurry, try again" with **Scan again**
- [ ] Back → **Open the sample pendulum page** → opens (the second time it is instant: "opened instantly")

## 5. Predict

- [ ] **Start the experiment** → the tutor's words appear (and are spoken) → three big buttons: Faster / Slower /
      The same
- [ ] Tap one → a number field "Guess the period of a 30 cm pendulum" → type a guess → **Lock in my guess**

## 6. Measure (trial 1, 30 cm)

- [ ] The tutor gives the setup steps. The length shows **30 cm**; the formula's value shows **1.10 s**
- [ ] Put the phone in the pouch, hang it so that from the knot at the top to the **middle of the phone** is 30 cm
- [ ] **Start measuring** → 5 beeps (hang it, pull it a hand width to the side, let go) → a high beep → "Measuring… 12 s"
- [ ] **What you should see:** a green wave on the live graph, one bump per swing
- [ ] After 12 s: two beeps, then the result: **T ≈ 1.1 s ± a few thousandths**, "Swings counted: 9–10 (gyroscope)"

**Check it against a stopwatch.** Swing it again by hand (no app). Start the stopwatch when the phone passes the
lowest point going right; stop it when it has come back to that point going right **10 times**.
T = stopwatch time ÷ 10.

| Length | Stopwatch: 10 swings | T by hand (÷10) | App's T | Difference (%) |
|---|---|---|---|---|
| 30 cm | | | | |
| 60 cm | | | | |

- [ ] The app's T is within about **3%** of the stopwatch. (Hand timing is good to about ±0.1 s over 10 swings,
      i.e. ±1%. The phone is not a point mass, so the "length to the middle of the phone" matters: a 2 cm error in L
      is about a 3% error in T at 30 cm.)

**Things to try on purpose:**

- [ ] Start measuring but hold the phone still → "No swinging was detected…" with **Try again**
- [ ] Swing it wide (about 45°) → measured, with a "That swing was wide" note

## 7. The Prediction Ghost (AR)

- [ ] **See the Prediction Ghost** → camera permission if asked → the live camera with an orange pendulum (measured)
      and a blue translucent one (your guess) swinging side by side; they drift out of step if your guess was off
- [ ] Gravity (green, down) and tension (yellow, along the string) arrows on the orange bob; **Arrows off/on** works
- [ ] Tilt the phone left and right: the drawing turns back against the tilt (it's not anchored to the room; that's
      expected)

## 8. Trials 2 and 3, the law

- [ ] **Next trial** → 20 cm → measure → result ≈ **0.90 s**
- [ ] **Next trial: 60 cm** → measure → result ≈ **1.55 s**
- [ ] **Find the law** → the graph: three dots on a straight line through 0; **g = 9.x m/s²** and the % error. Write it
      down: g = ______ (within 5% of 9.8 is great for a phone and a string)

## 9. Explain, Tamil, quiz, record

- [ ] **Why? Explain it** → the text streams in and is spoken; it says correctly whether your guesses were right
- [ ] Tap **தமிழ்** → the explanation again, in Tamil (spoken only if a Tamil voice is installed: Android Settings →
      Text-to-speech → Google → install Tamil)
- [ ] **Quiz** → 4 questions, right/wrong marked with a reason, a score
- [ ] **Lab record** → the practical record with your three trials, the graph, g, the result → **Share** opens
      Android's share sheet

## 10. The rest

- [ ] Home → **Type a concept** → "speed of sound" → a concept card, an explanation, an "Experiment coming soon: …
      microphone" card, the quiz
- [ ] Home → **Upload PDF** → pick a PDF → page picker → **Use this page** → a lesson
- [ ] Turn on airplane mode → scan → "No internet connection…" (no crash). Turn it off again
- [ ] Android back button: goes back screen by screen; from Home it closes the app
- [ ] Settings → **Demo mode** on → bigger text

## If something breaks: what to send me

1. **Which step** in this list, and what you saw (a screenshot: power + volume down).
2. **The server log**: copy the `demo:serve` terminal output from the start of that step.
3. **The phone's log:**
   ```bash
   ~/Android/Sdk/platform-tools/adb logcat -c                       # clear, then repeat the failing step
   ~/Android/Sdk/platform-tools/adb logcat -d > logcat.txt          # save everything
   grep -iE "chromium|Capacitor|Console|vigyan|AndroidRuntime" logcat.txt > logcat-app.txt
   ```
   Send `logcat-app.txt` (and `logcat.txt` if it's small).
4. **The app's own console** (best for sensor problems): on the laptop open Chrome or Chromium →
   `chrome://inspect/#devices` → under the phone, "VIGYAN LENS" → **inspect** → Console tab → copy the red lines.
5. **For a measurement problem**, the numbers on the result card (T, ±, swings, gyroscope/accelerometer), the length,
   and your stopwatch time.
