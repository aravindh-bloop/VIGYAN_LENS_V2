// What the tutor's show_ar tool draws, independent of how it is drawn. Today: OverlayAr (three.js over the camera
// feed, held roughly in place with the phone's orientation sensor), because WebXR does not run in Android's WebView. A
// native ARCore plugin can implement the same interface later and nothing in the agent or its tool calls changes.
export type ArKind = 'pendulum' | 'arrows' | 'ghost';
export type ArData = {
  length_cm: number;
  /** the real pendulum swings at this period */
  measured_period_s: number;
  /** the Prediction Ghost swings at this one */
  predicted_period_s?: number;
  /** swing amplitude to draw, degrees */
  amplitude_deg?: number;
};
export interface ArSurface {
  readonly mode: 'overlay' | 'arcore';
  /** start the camera and the drawing inside this element */
  mount(el: HTMLElement): Promise<{ camera: boolean }>;
  /** draw a kind; several kinds can be on at once (the ghost with its arrows) */
  show(kind: ArKind, data: ArData): void;
  hide(kind: ArKind): void;
  /** how many seconds the animation has run (to tell when the ghost and the real pendulum have drifted apart) */
  elapsed(): number;
  dispose(): void;
}
