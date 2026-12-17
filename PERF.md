# Lime Water Lab: sizes and budgets (nothing here is a phone measurement)

Measured on this computer (brotli level 11, 7 for the wasm); "sent as is" files are already compressed.

| AR pack | file | raw bytes | over the wire |
|---|---|---|---|
| lime-lab | recipes.json | 3,809 | 927 (brotli) |
| mediapipe-hands | vision_bundle.js | 156,424 | 38,919 |
| | vision_wasm_internal.js | 336,883 | 67,348 |
| | vision_wasm_internal.wasm (SIMD only) | 14,754,812 | 3,384,667 |
| | hand_landmarker.task | 7,819,105 | 7,819,105 (sent as is) |
| | hand-worker.js | 1,870 | 812 |
| **mediapipe-hands total** | | 23,069,094 | **11,310,851** |

The lime-lab pack is far under the 3 MB target. The hand pack is not: the model and runtime are what MediaPipe ships; no lite
model was available offline here. It is fetched once, only when the lab is opened, and kept.

Budgets in code (`lime/governor.ts`), enforced on the phone but untested there: 30 fps cap; at most 300 droplets, 120 bubbles,
1,500 cloud sprites, 150 molecule spheres at the top quality level, stepping down if the 95th-percentile frame time passes
33 ms; hand mode falls back to touch when inference averages over 40 ms.

Not measured (the owner tests by hand): frame time, hand-tracking latency, heap, open time, battery, heat.
