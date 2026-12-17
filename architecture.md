# VIGYAN LENS architecture

## The pieces

```mermaid
flowchart LR
  subgraph Phone["Android phone (Capacitor app: React + TypeScript)"]
    UI[Screens: home, scan, lesson,<br/>pendulum lab, lab record]
    SENS[sensors/motion.ts<br/>DeviceMotionEvent:<br/>gyroscope + accelerometer]
    PHYS[physics/period.ts + fit.ts<br/>period, uncertainty, T vs √L, g]
    AR[ar/overlay.ts<br/>three.js over the camera<br/>+ deviceorientation]
    TTS[Phone text-to-speech]
    CACHE[(Plans kept by<br/>image hash)]
  end
  subgraph Server["Server (Node + Hono) — holds the only two keys"]
    PLAN[plan.ts<br/>page → lesson plan]
    AGENT[tutor.ts<br/>agent turns, explanations]
    QUIZ[quiz.ts]
    LIVE[live.ts<br/>voice Q&A proxy]
    STORE[(.data: lessons,<br/>pages, plans by hash)]
  end
  GEM[Gemini API<br/>gemini-3.1-flash-lite<br/>gemini-3.8-live]
  GROQ[Groq<br/>openai/gpt-oss-120b / 20b]

  UI -- photo / PDF page / typed concept --> PLAN
  PLAN -- image + prompt --> GEM
  UI -- step + measured numbers --> AGENT
  AGENT -- tools, one per step --> GROQ
  AGENT -. if Groq fails .-> GEM
  QUIZ --> GROQ
  LIVE <--> GEM
  SENS --> PHYS --> UI
  UI --> AR
  UI --> TTS
  UI <--> CACHE
  PLAN <--> STORE
```

The phone measures, computes and draws. The server only talks to the models. Sensor samples never leave the phone:
the agent receives final numbers (a period, its uncertainty, g).

## One lesson, step by step

```mermaid
sequenceDiagram
  participant S as Student
  participant P as Phone app
  participant V as Server
  participant G as Gemini
  participant Q as Groq
  S->>P: scan the page
  P->>P: resize to ≤1600 px, sha-256
  alt seen before on this phone
    P-->>S: concept card at once (kept plan)
  else new page
    P->>V: POST /api/lessons (image)
    V->>G: 1024 px image + plan prompt (streamed; a second request if no word after 1.2 s)
    G-->>V: concept, summary, formula, … (JSON as it is written)
    V-->>P: SSE plan-partial … plan, ready
    P-->>S: concept card fills in (~2 s)
  end
  loop each experiment step
    P->>V: POST /api/agent {step, predictions, trials, fit}
    V->>Q: system + state, only this step's tool (forced)
    Q-->>V: tool call with "say" (the tutor's words) + arguments
    V-->>P: SSE text, tool
    P->>S: show + speak the words, run the tool (ask / measure / show_ar / fit_law / explain)
  end
  Note over P: measure_motion: 12 s of DeviceMotionEvent → period.ts → T ± u<br/>(the next step's words are fetched meanwhile)
  P->>V: POST /api/explain {prediction, results, verdict computed by the phone, language}
  V->>Q: streamed explanation (Gemini if Groq fails)
  V-->>P: SSE text
```

## Who decides what

| Decision | Made by |
|---|---|
| What the page is about, whether it is a pendulum page | Gemini (lesson plan) |
| Which step comes next | The app (a fixed, reliable order for the demo) |
| What the tutor says at each step, the wording of questions and options | Groq (agent turn, forced tool call) |
| The period, its uncertainty, the number of swings | The phone (`physics/period.ts`) |
| The fit, the slope, g, the % error | The phone (`physics/fit.ts`) |
| Whether the prediction was right | The phone (`verdict()` in `LabView.tsx`), passed to the explanation |
| The explanation of why | Groq (streamed), told the verdict |
| The lab record | The phone (a template filled with the trials) |

## Period detection

```mermaid
flowchart TD
  A[DeviceMotionEvent samples, ~60 Hz, irregular] --> B{gyroscope in ≥80% of samples?}
  B -- yes --> C[rotationRate, 3 axes, deg/s]
  B -- no --> D[accelerationIncludingGravity along the string<br/>oscillates at 2× the swing frequency]
  C --> E[resample to 50 Hz, remove mean]
  D --> E
  E --> F[project onto the main axis of motion]
  F --> G[detrend, 2nd-order Butterworth low-pass forwards + backwards]
  G --> H{rms big enough?}
  H -- no --> X1[no-swings]
  H -- yes --> I[autocorrelation → coarse period]
  I --> J[upward zero crossings with hysteresis, numbered by expected position]
  J --> K{≥3 periods, crossings on a straight line?}
  K -- no --> X2[too-few-swings / too-irregular]
  K -- yes --> L[least-squares slope = period; its standard error = uncertainty]
  L --> M[amplitude from the gyroscope; warn above 20°]
```

Why the gyroscope: the phone *is* the bob. An accelerometer measures specific force, and along the arc that is almost
zero for a pendulum (gravity's pull along the arc is exactly what accelerates the bob). The rotation rate swings at
the pendulum's own frequency, cleanly.

## The AR surface

`ar/types.ts` defines `ArSurface` (`mount`, `show(kind, data)`, `hide`, `dispose`). Today `OverlayAr` draws with
three.js over the camera video and turns the drawing against the phone's roll (deviceorientation), because WebXR
`immersive-ar` does not run in Android's WebView. A native ARCore plugin can implement `ArSurface` later; the agent's
`show_ar` tool calls do not change.

## The Lime Water Lab (chemistry)

```mermaid
flowchart TB
  Shelf[Library: Chemistry shelf] -->|/chapter/chem-lime-water| Chapter[LimeChapterView: 12 stages]
  Chapter --> Learn[LimeLearnView]
  Chapter --> Lab[LimeLabView: predict, AR steps, explain]
  Lab --> Ar[LimeAr: tutor, controls, mic]
  Ar --> Scene[LimeScene: camera + three.js, orientation-locked bench]
  Scene --> World[world.ts: grab, tilt, pour, stir, snap]
  World --> Liquids[liquids.ts: level from volume + tilt, conservation]
  Scene --> React[reaction.ts: two-stage dose model]
  Ar --> Mic[mic.ts + breath.ts]
  Scene --> Hands[handtracker.ts worker + hand.ts maths]
  Scene -. recipes .-> Packs[lib/packs.ts: verify, cache, offline]
  Hands -. runtime + model .-> Packs
  Packs --> Server[server: /api/packs, content-addressed]
```

Rules live in `lime/world.ts` and `liquids.ts` and use no graphics, so they are unit-tested; `lime/scene/*` only draws them.
Input is one pointer interface (`Pointer`): a real hand, a finger, or the scripted demo hands (`demo.ts`).
