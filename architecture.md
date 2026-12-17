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

---

# Round 2: the experiment engine

*(Kept in this file rather than a second `ARCHITECTURE.md`: two files differing only in case break checkouts on Mac and Windows.)*

## What exists (read before the change)

- **One finished experiment, the pendulum**, hand-built as screens: `views/LabView.tsx` (steps `predict_direction → predict_period →
  guide → setup → measuring → result → ghost → fit → explain → done`), `lib/journey.ts` (the chapter as ten stages), `lib/lab.ts`
  (state in `localStorage`), `sensors/motion.ts` + `physics/period.ts` (measurement), `ar/overlay.ts` (camera + three.js
  simulation, hand tracking), `lib/offline.ts` (built-in explanation and quiz, English and Tamil).
- **Tutor**: `lib/agent.ts` → `/api/agent` (Groq, Gemini fallback, forced tool per step); a scripted text exists for the pendulum only.
- **Planner**: `/api/lessons` (Gemini vision, hedged) and `/api/lessons/concept` (Groq/Gemini text) return a `LessonPlan`
  (concept, facts, formula, `experiment: 'pendulum' | 'none'`), cached on the server by image hash and on the phone by plan id.
- **Sensors**: `DeviceMotionEvent` only. No microphone, camera-as-sensor or magnetometer code.
- **AR**: one three.js scene (`OverlayAr`) written for the pendulum; its own loop, no shared kit.
- **Nothing is lazy per experiment**; the library lists chapters from `lib/catalog.ts` and only the pendulum is active.

## The phase skeleton (extracted from the pendulum flow)

The nine phases every experiment walks, keeping the pendulum's names and order:

| # | phase | pendulum today | role |
|---|---|---|---|
| 1 | `learn` | concept card | the idea, the formula, one picture |
| 2 | `predict` | `predict_direction`, `predict_period` | the student commits to a guess before measuring |
| 3 | `setup` | `guide`, `setup` | how to hold, place, calibrate; sensor readiness check |
| 4 | `measure` | `measuring`, `result` | the sensor runs, quality gates decide if the trial counts |
| 5 | `compare` | `ghost` | prediction against measurement, shown in AR |
| 6 | `analyse` | `fit` | several trials into a law or graph |
| 7 | `explore` | chapter *Explore* | vary one thing and watch |
| 8 | `explain` | `explain` | the tutor explains, from the student's own numbers |
| 9 | `quiz` | quiz sheet | four questions; the lab record is produced from the answers |

## What changes

1. `src/engine/`: **spec** (types + a hand-written validator, no schema library), **registry** (lazy `import()` per experiment),
   **runner** (one screen that walks the nine phases from a spec), **planner client** (chapter/page/concept → spec, else a
   built-in experiment by concept tags).
2. `src/experiments/<subject>/<id>/`: `spec.json` (pre-baked content, English + Tamil, so it opens offline with zero LLM
   calls), `measure.ts` (pure maths, unit-tested with simulated signals), `scene.ts` (AR scene).
3. `src/sensors/service.ts`: one lifecycle-managed service (motion, magnetometer, microphone, camera, torch) with rate caps,
   capability detection, auto-stop on background / experiment end, and a Simulated Demo Mode.
4. `src/ar/kit/`: shared procedural three.js kit (stage with 30 fps cap and render-on-demand, glow trail, arrow, graph,
   beaker, particles, ruler/arc, labels). Scenes implement `mount / update / dispose`.
5. The existing pendulum chapter, its tutor and its AR stay as they are. The engine's pendulum is added beside it and
   reuses `physics/period.ts`.
6. Server: one new route, `/api/plan-experiment`, returning spec-shaped JSON for a scanned chapter. Same two keys.

## Round 2, part 2: what the engine looks like now

```mermaid
flowchart TB
  Home[HomeView: 4 subject tiles, experiment cards] -->|/lab/id| Runner
  Runner -->|lazy import| Reg[registry: specs + modules by id]
  Reg --> Spec[spec.json: 9 phases, EN + TA, gates, quiz]
  Reg --> Mod[module: measurer + scene]
  Runner --> Sens[SensorService: motion, compass, mic, camera, torch]
  Runner --> Stage[AR Stage: 30 fps cap, render on demand]
  Mod -->|createMeasurer| Meas[Measurer: pure maths in measure.ts]
  Mod -->|createScene| Scene[ArScene: mount / update / dispose]
  Sens -->|frames, samples| Meas --> Runner
  Runner -->|MeasureState| Stage --> Scene
  Scene --> Kit[AR kit: trail, arrow, plot, beaker, particles, arc, labels]
  Runner -. optional, online only .-> Srv[server: /api/experiments/ask, /plan]
  Plan[planner.ts] -->|tags match: no network| Reg
  Plan -->|else one call| Srv
  Auto[autoplay.ts: Guided Demo Mode] -. clicks the real buttons .-> Runner
```

**The thirteen experiments** (`src/experiments/<subject>/<id>/`): physics: pendulum, magnet, sound, speedtrap · chemistry: ph,
fizz, reactions · biology: pulse, breathing, leaf · maths: clinometer, dice, anglesum. Each folder is `spec.json` (content),
`measure.ts` (pure maths, unit-tested with simulated signals), `scene.ts` (AR), `index.ts` (the measurer that connects a
sensor to the maths, and its demo-mode simulator). `experiments/generic` runs the planned (non built-in) ones.

**Lifecycle rules, enforced in one place each:** sensors start with their first listener, stop with the last, only the
current phase's channel may run, everything stops when the app is hidden and when the experiment closes
(`sensors/service.ts`); the AR stage draws at most 30 fps, only while something moves, never while hidden, and disposes
everything (`ar/kit/scene.ts`); a sensor that is refused, taken away, missing or silent raises a *trouble* with a way out
(demo mode), and a failing experiment is caught by its own error boundary (`engine/Boundary.tsx`).

**How it is checked without a phone:** unit tests with simulated signals; `scripts/browser/*` run the production build in
headless Chromium (Guided Demo Mode end to end, scene self-check, open/close leak test, desktop performance proxy at 4x CPU
slowdown). See PERF.md for what each does and does not prove.
