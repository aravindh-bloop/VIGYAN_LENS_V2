// Hand tracking off the main thread, so the AR never stutters: MediaPipe Hand Landmarker (Apache-2.0) runs here, in a
// classic worker, on small frames the page sends; all 21 landmarks go back (x, y only; wrist, thumb tip, index tip, middle
// base). The runtime and model are bundled with the app (this folder), so it works offline.
importScripts('/mediapipe/vision_bundle.js');
let lm = null, lastT = -1;
self.onmessage = async (e) => {
  const m = e.data;
  if (m.type === 'init') {
    try {
      const files = await Vision.FilesetResolver.forVisionTasks('/mediapipe/wasm');
      const make = (delegate) => Vision.HandLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: '/mediapipe/hand_landmarker.task', delegate },
        runningMode: 'VIDEO', numHands: 1, minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5,
      });
      try { lm = await make('GPU'); } catch { lm = await make('CPU'); }
      self.postMessage({ type: 'ready' });
    } catch (err) { self.postMessage({ type: 'error', message: String(err && err.message || err) }); }
    return;
  }
  if (m.type === 'frame') {
    const bmp = m.bitmap;
    if (!lm) { bmp.close(); self.postMessage({ type: 'result', hand: null }); return; }
    const t = Math.max(lastT + 1, Math.round(m.t)); lastT = t;
    let r = null;
    try { r = lm.detectForVideo(bmp, t); } catch { r = null; }
    bmp.close();
    const h = r && r.landmarks && r.landmarks[0];
    self.postMessage({ type: 'result', hand: h ? h.map((p) => [p.x, p.y]) : null });
  }
};
