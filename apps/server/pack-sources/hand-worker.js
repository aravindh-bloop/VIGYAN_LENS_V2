// Hand tracking off the main thread (MediaPipe Hand Landmarker, Apache-2.0), for the Lime Water Lab. This file is part of the
// "mediapipe-hands" AR pack: the page fetches the pack once, keeps it, and starts this worker from it, passing the URLs of the
// other pack files (so nothing here is bundled with the app). Two hands; every landmark (x, y, z) and the label come back.
let lm = null, lastT = -1;
self.onmessage = async (e) => {
  const m = e.data;
  if (m.type === 'init') {
    try {
      importScripts(m.urls.bundle);
      const files = { wasmLoaderPath: m.urls.wasmLoader, wasmBinaryPath: m.urls.wasm };
      const make = (delegate) => Vision.HandLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: m.urls.model, delegate },
        runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5,
      });
      let delegate = 'GPU';
      try { lm = await make('GPU'); } catch { delegate = 'CPU'; lm = await make('CPU'); }
      self.postMessage({ type: 'ready', delegate });
    } catch (err) { self.postMessage({ type: 'error', message: String((err && err.message) || err) }); }
    return;
  }
  if (m.type === 'frame') {
    const bmp = m.bitmap;
    if (!lm) { bmp.close(); self.postMessage({ type: 'result', hands: [], ms: 0 }); return; }
    const t = Math.max(lastT + 1, Math.round(m.t)); lastT = t;
    const t0 = performance.now();
    let r = null;
    try { r = lm.detectForVideo(bmp, t); } catch { r = null; }
    bmp.close();
    const hands = [];
    if (r && r.landmarks) r.landmarks.forEach((h, i) => hands.push({ label: (r.handedness && r.handedness[i] && r.handedness[i][0] && r.handedness[i][0].categoryName) || '', points: h.map((p) => [p.x, p.y, p.z]) }));
    self.postMessage({ type: 'result', hands, ms: performance.now() - t0 });
  }
};
