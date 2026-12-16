// The tutor's tools, defined once. The Groq agent gets them as OpenAI-style functions; the Gemini Live tutor can get
// the same JSON schemas as functionDeclarations (parametersJsonSchema). Every tool RUNS ON THE PHONE: the app
// measures, computes and draws, and the model only receives the final numbers. All maths (the period, the fit, g)
// is TypeScript in the app, never the model.

export type ToolName = 'ask_prediction' | 'measure_motion' | 'show_ar' | 'fit_law' | 'explain' | 'measure_sound' | 'track_object';

export type ToolSpec = { name: ToolName; description: string; parameters: Record<string, unknown> };

/** Every tool call carries what the tutor says at that moment, so a forced tool call still has words (some models
 *  write no text before a tool call). The server streams it to the phone as the call is written. */
const SAY = { type: 'string', description: 'What the tutor says to the student at this step, 1-3 short sentences, in the lesson language. Written first.' };
const withSay = (t: ToolSpec): ToolSpec => {
  const p = t.parameters as { properties?: Record<string, unknown>; required?: string[] };
  return { ...t, parameters: { ...p, properties: { say: SAY, ...(p.properties ?? {}) }, required: ['say', ...(p.required ?? [])] } };
};

const BASE_TOOLS: readonly ToolSpec[] = [
  {
    name: 'ask_prediction',
    description: 'Ask the student to predict before an experiment. type "choice" shows the options as big buttons; type "number" shows a number field with the unit. The result is the student\'s answer.',
    parameters: {
      type: 'object',
      properties: {
        question: { type: 'string', description: 'One short question, in the lesson language.' },
        type: { type: 'string', enum: ['choice', 'number'] },
        options: { type: 'array', items: { type: 'string' }, description: 'For type "choice": 2-4 short options.' },
        unit: { type: 'string', description: 'For type "number": the unit, for example "s".' },
      },
      required: ['question', 'type'],
    },
  },
  {
    name: 'measure_motion',
    description: 'Measure a real pendulum with the phone\'s accelerometer: the phone hangs on a string of length length_cm and swings gently for duration_s seconds. The app filters the signal, counts the swings and returns the period T in seconds with its uncertainty, or ok=false with a reason (no swings detected, permission denied).',
    parameters: {
      type: 'object',
      properties: {
        duration_s: { type: 'number', description: 'How long to record, 8-20 s. Use 12.' },
        length_cm: { type: 'number', description: 'The string length the student entered, from the pivot to the middle of the phone, in cm.' },
      },
      required: ['duration_s', 'length_cm'],
    },
  },
  {
    name: 'show_ar',
    description: 'Draw on the live camera view. kind "pendulum": a pendulum swinging at the measured period with the swing arc; "arrows": the gravity and tension arrows on the bob; "ghost": the Prediction Ghost, a translucent pendulum at the student\'s predicted period beside the real one at the measured period.',
    parameters: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: ['pendulum', 'arrows', 'ghost'] },
        data: {
          type: 'object',
          properties: {
            length_cm: { type: 'number' },
            measured_period_s: { type: 'number' },
            predicted_period_s: { type: 'number' },
          },
        },
      },
      required: ['kind'],
    },
  },
  {
    name: 'fit_law',
    description: 'Fit the measured trials: T against the square root of L, a straight line through the origin. Returns the relation, the slope, g computed from the slope (g = 4π²/slope²), and the percent error against 9.8 m/s². Needs at least 2 trials at different lengths; the app adds the trials it has measured.',
    parameters: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'explain',
    description: 'Show the student a short explanation comparing their prediction with the measured result and saying why, in the chosen language. The app streams the text on screen.',
    parameters: {
      type: 'object',
      properties: {
        prediction: { type: 'string', description: 'What the student predicted.' },
        result: { type: 'string', description: 'What was measured or computed, with numbers and units.' },
        language: { type: 'string', enum: ['en', 'ta'] },
      },
      required: ['prediction', 'result', 'language'],
    },
  },
  {
    // TODO(vigyan): speed of sound by clap and echo (Web Audio). Not built yet: returns ok=false, status "coming_soon".
    name: 'measure_sound',
    description: 'NOT AVAILABLE YET (returns coming_soon). Measure sound with the microphone: "echo" gives the echo delay in ms, "frequency" the main frequency in Hz.',
    parameters: { type: 'object', properties: { mode: { type: 'string', enum: ['echo', 'frequency'] } }, required: ['mode'] },
  },
  {
    // TODO(vigyan): projectile motion by tracking a bright ball with the camera. Not built yet: returns coming_soon.
    name: 'track_object',
    description: 'NOT AVAILABLE YET (returns coming_soon). Track a bright ball with the camera and return its path.',
    parameters: { type: 'object', properties: { duration_s: { type: 'number' } }, required: ['duration_s'] },
  },
];
export const TOOLS: readonly ToolSpec[] = BASE_TOOLS.map(withSay);

// ---- what the tools return (the app sends these back to the model as JSON)
export type PredictionResult = { ok: true; answer: string; value?: number } | { ok: false; reason: string };
export type MotionResult =
  | { ok: true; period_s: number; uncertainty_s: number; swings: number; peak_accel: number; length_cm: number; duration_s: number }
  | { ok: false; reason: 'no-swings' | 'too-irregular' | 'permission-denied' | 'no-sensor' | 'cancelled'; message: string };
export type Trial = { length_cm: number; period_s: number; uncertainty_s: number };
export type FitResult =
  | { ok: true; relation: string; slope: number; r2: number; g_estimate: number; error_pct: number; trials: Trial[] }
  | { ok: false; reason: string };
export type ComingSoon = { ok: false; status: 'coming_soon'; message: string };

/** The tools in Groq's (OpenAI's) format. */
export function openAiTools(names?: readonly ToolName[]) {
  return TOOLS.filter((t) => !names || names.includes(t.name)).map((t) => ({ type: 'function' as const, function: { name: t.name, description: t.description, parameters: t.parameters } }));
}
