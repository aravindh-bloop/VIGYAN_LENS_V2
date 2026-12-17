# VIGYAN LENS: Lime Water Lab, notes for judges

**What it is.** A chemistry chapter built exactly like the pendulum one: a journey of stages, a tutor that speaks English or
Tamil, a live AR view, a quiz and a lab record. A student makes lime water, blows into it, and watches their own breath turn it
milky, then clear; then repeats the test with gas from vinegar + baking soda and with plain air.

**What is real.** The breath (microphone, 50-800 Hz band above a 2 s noise floor, speech rejected by spectral flatness), the
hands (MediaPipe hand tracking on the phone, two hands, pinch to grab, wrist roll to pour, a circle to stir), the camera as the
background. Nothing leaves the phone.

**What is virtual, and said so on screen.** No chemicals. The chemistry is a scaled two-stage dose model (CO₂ + Ca(OH)₂ → CaCO₃ +
H₂O, then CaCO₃ + CO₂ + H₂O → Ca(HCO₃)₂); the equations are atom-balance-checked in code. Plain air being about 100 times slower
is the CO₂ ratio (about 4% against 0.04%), shown as "model", not measured.

**AR, honestly.** Overlay AR with orientation tracking: the sensor keeps a virtual bench fixed in space and a tap places it about
half a metre away. It is not plane-tracked (no ARCore) and drifts a little.

**Light on the phone.** The glassware is generated from a 3.8 KB recipe (not meshes or textures), served by our server as a pack,
checked by SHA-256 and cached, so it works offline after the first open. The hand-tracking runtime (about 11 MB over the wire,
once) is also a downloadable pack. No API keys are involved in either.

**Never stuck.** Hands, then touch + gyro (automatic if hand tracking is slow or fails), then scripted demo hands, plus "Do it
for me" at every step. No model is called, so the whole chapter works with no connection.

**Honest limits.** Not yet run on a phone. Orientation anchoring drifts; hand tracking quality and speed on this phone are
unmeasured; the hand model is the one bundled (no smaller model was available offline).
