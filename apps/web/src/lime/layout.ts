// What is on the bench in each phase, and what is in it. Built into a World (no drawing), so it is tested and the demo
// can be run without graphics. Positions are bench coordinates (x right, z toward the student).
import * as THREE from 'three';
import type { LimeState } from './reaction';
import type { Phase, Prop, World } from './world';

export const showsRack = (p: Phase) => p !== 'prepare';
export function buildLayout(w: World, phase: Phase, breath: LimeState) {
  const V = (x: number, z: number) => new THREE.Vector3(x, w.benchY, z);
  w.rackPos.copy(V(0.1, -0.08)); w.rackVisible = showsRack(phase);
  if (phase === 'prepare') {
    w.vessel('jar', 'jar', 'bottle', V(0.17, 0.02)); w.vessel('beaker', 'beaker', 'beaker', V(0.05, 0.04)).vessel!.fill(150);
    w.vessel('flask', 'flask', 'flask', V(-0.1, 0.02)); w.vessel('funnel', 'funnel', 'funnel', V(-0.2, 0.1));
    w.tool('rod', 'rod', V(0.1, 0.14), 0.06); w.tool('spatula', 'spatula', V(0.2, 0.11), 0.05);
    return;
  }
  const flask = w.vessel('flask', 'flask', 'flask', V(-0.16, 0.05)); flask.vessel!.fill(100, { lime: 1 });
  const seat = (k: number) => w.rackHole(k).setY(w.tubeSeatY());
  const tube = w.vessel('tube', 'tube', 'tube', phase === 'setup' ? V(0.12, 0.08) : seat(phase === 'control' ? 0 : 1));
  if (phase !== 'control') w.bench.transfer(flask.vessel!, tube.vessel!, 24);
  if (phase !== 'setup') tube.placed = phase === 'control' ? 'rack:0' : 'rack:1';
  const straw = w.tool('straw', 'straw', phase === 'setup' ? V(-0.04, 0.12) : tube.pos.clone().add(new THREE.Vector3(0, 0.004, 0)), 0.05);
  if (phase === 'blow' || phase === 'zoom') straw.placed = 'tube';
  if (phase === 'control') {
    // the breath tube as the blow left it; a fresh one for the vinegar-and-soda gas; one open to plain air
    tube.vessel!.contents = { ml: 24, solidG: 0, props: { cloud: breath.turbidity, lime: Math.max(0, 1 - breath.dose), acid: 0 } };
    tube.interactive = false; flask.visible = false; straw.visible = false;
    for (const [id, k] of [['tube2', 1], ['tube3', 2]] as const) { const p: Prop = w.vessel(id, 'tube', 'tube', seat(k)); p.vessel!.fill(24, { lime: 1 }); p.placed = `rack:${k}`; p.interactive = false; }
    const gen = w.vessel('genflask', 'flask', 'flask', V(-0.14, -0.01)); gen.vessel!.contents = { ml: 0, solidG: 5, props: { cloud: 0, lime: 0, acid: 0 } }; gen.interactive = false;
    w.vessel('bottle', 'bottle', 'bottle', V(-0.02, 0.1)).vessel!.fill(40, { acid: 1 });
  }
}
