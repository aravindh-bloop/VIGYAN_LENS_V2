// The next two experiments' tools, with their interfaces ready and no implementation yet. The tutor agent is not
// offered them; calling one returns "coming_soon" so nothing breaks if a future step or the voice tutor does.
import type { ComingSoon } from '@vigyan/shared';

export type SoundResult = { ok: true; mode: 'echo'; delay_ms: number } | { ok: true; mode: 'frequency'; freq_hz: number } | ComingSoon;
export type TrackResult = { ok: true; points: { t: number; x: number; y: number }[] } | ComingSoon;

/** TODO(vigyan): speed of sound. getUserMedia({audio}) + Web Audio: "echo" finds a clap and its echo off a wall at a
 *  known distance (v = 2d / delay); "frequency" is the FFT peak. Not built for Round 1. */
export async function measureSound(_mode: 'echo' | 'frequency'): Promise<SoundResult> {
  return { ok: false, status: 'coming_soon', message: 'The speed of sound experiment is coming soon.' };
}

/** TODO(vigyan): projectile motion. Camera frames on a canvas, track a bright ball by colour, return its path for the
 *  Prediction Ghost (the student draws the path first). Not built for Round 1. */
export async function trackObject(_durationS: number): Promise<TrackResult> {
  return { ok: false, status: 'coming_soon', message: 'The projectile experiment is coming soon.' };
}
