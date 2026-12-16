# DEMO_SCRIPT: the 2-minute video, shot by shot

**One experiment, done for real: the simple pendulum.**

## Before you record

- **Two video sources:**
  - **A**: the demo phone's own screen recorder (Android quick settings → Screen record, with sound).
  - **B**: a second phone on a stand, filming the hook, the string and the demo phone from the side, at the height of
    the swing.
- **The setup:**
  - A hook or a broom handle across two chairs, a pouch for the phone (or string tied at two points so it does not
    spin), a tape measure, and the string marked at 30, 20 and 60 cm.
  - Optional for the AR shot: a second pendulum (keys on a 30 cm string) hanging beside it, to point the camera at.
- **On the phone:**
  - Run `pnpm demo:serve`, then in the app go to Settings → Server address and tap **Save and test** ("Connected").
  - Settings → **Demo mode** on (bigger text, the sample page is read in advance), **Tutor voice** on.
  - Turn on Do Not Disturb. Brightness up. Volume up.
- **Do one full practice run first.** Measurements are real, so check the trials give sensible numbers (PHONE_TEST.md).
  Then tap "Start again" in the lab before recording.
- **The real NCERT page about the pendulum:** have it open on the table (from the free NCERT PDFs). If the scan is
  slow while recording, use "Open the sample pendulum page" instead.

## The shots

| Time | Shot | On screen / on camera | Voice-over (or captions) |
|---|---|---|---|
| 0:00–0:07 | **B**: close-up of a textbook page and a phone | Title card: "VIGYAN LENS — learn science by doing it" | "Textbooks tell you the pendulum's law. What if your phone let you *discover* it?" |
| 0:07–0:17 | **A**: Home → **Scan a page** → frame the page → shutter | The concept card fills in: "The Simple Pendulum", the summary, **T = 2π√(L/g)** (~2 s) | "Scan the page. Gemini reads it in about two seconds." |
| 0:17–0:30 | **A**: Start the experiment → the tutor asks → tap **Slower** → type **1.4** → Lock in | The tutor bubble streams in; big buttons | "First, predict. Longer string: faster or slower? And how long will a 30 cm swing take? I guess 1.4 seconds." |
| 0:30–0:38 | **A**: the setup step at 30 cm → **Start measuring** | The tutor's setup steps; the formula's value for 30 cm | "The tutor tells me how to set it up. My phone *is* the pendulum." |
| 0:38–0:52 | **B**: hang the phone, pull a hand width, let go; **A** picture-in-picture: countdown beeps, then the **live graph** swinging | Live graph, 12 s countdown | "Its gyroscope records every swing…" |
| 0:52–1:00 | **A**: the result | **T = 1.10 s ± 0.003**, formula 1.10 s, your guess 1.40 s, g from this trial | "…1.10 seconds. My guess was way off." |
| 1:00–1:15 | **A**: **See the Prediction Ghost**, camera pointed at the hook (or the second pendulum) | The orange pendulum at the measured period, the blue ghost at my guess, drifting out of step; gravity and tension arrows | "Here's my guess as a ghost. Watch them drift apart: that gap is my mistake, made visible." |
| 1:15–1:30 | **B** sped up 4×: retie at 20 cm, swing; at 60 cm, swing. **A**: results → **Find the law** | The graph of T against √L: three points on a straight line; **g = 9.8x m/s²**, the % error | "Two more lengths. T against √L is a straight line, and its slope gives g, from a phone and a piece of string." |
| 1:30–1:42 | **A**: **Why? Explain it** → streaming explanation → tap **தமிழ்** | The explanation streams in; then in Tamil | "The tutor explains why, in English or in Tamil." |
| 1:42–1:52 | **A**: Quiz, one question, then **Lab record** and scroll | The CBSE practical record: table, graph, calculation, result | "A quick quiz, and a complete lab record, ready to hand in." |
| 1:52–2:00 | **B**: the phone hanging still; end card | "VIGYAN LENS · Real sensors. Real physics." | "Every number you saw was measured, not generated." |

## Tips

- **Keep it honest on camera:** the measurements are live. If a trial says "No swinging was detected" or "uneven",
  just tap Try again. That's also good footage of the app handling a failure kindly.
- **Speed in the edit:** speed up the countdowns and trials 2–3 (4×). Keep the first measurement, the ghost and the
  g reveal at real speed.
- **Audio:** the tutor's voice (Android text-to-speech) is captured by the screen recorder. Mute it in the edit if the
  voice-over clashes.
- **If the network is slow:** Demo mode has already read the sample page, so "Open the sample pendulum page" opens
  instantly. The agent's words have written fallbacks, so the flow never stops.
