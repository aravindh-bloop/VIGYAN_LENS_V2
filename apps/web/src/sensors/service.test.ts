import { describe, expect, it, vi } from 'vitest';
import { SensorService } from './service';

const sim = () => { const stops = vi.fn(); let emit: (s: any) => void = () => {}; const factory = (e: (s: any) => void) => { emit = e; return stops; }; return { factory, stops, send: (s: any) => emit(s) }; };
const wait = () => new Promise((r) => setTimeout(r, 0));

describe('sensor service lifecycle', () => {
  it('demo mode runs the experiment simulator through the same listeners', async () => {
    const s = new SensorService(); const m = sim(); s.setDemo(true); s.setSim('motion', m.factory);
    const got: unknown[] = []; const off = s.on('motion', (x) => got.push(x)); await wait();
    m.send({ t: 1, rot: null, acc: { x: 0, y: 0, z: 9.8 } }); expect(got).toHaveLength(1); expect(s.active()).toEqual(['motion']);
    off(); expect(m.stops).toHaveBeenCalledOnce(); expect(s.active()).toEqual([]);
  });
  it('the channel stops only when its last listener leaves', async () => {
    const s = new SensorService(); const m = sim(); s.setDemo(true); s.setSim('mic', m.factory);
    const a = s.on('mic', () => {}), b = s.on('mic', () => {}); await wait();
    a(); expect(m.stops).not.toHaveBeenCalled(); b(); expect(m.stops).toHaveBeenCalledOnce();
  });
  it('an unclaimed channel is refused (camera + mic never start together by accident)', async () => {
    const s = new SensorService(); const cam = sim(), mic = sim(); s.setDemo(true); s.setSim('camera', cam.factory); s.setSim('mic', mic.factory);
    s.claim(['camera']); const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    s.on('camera', () => {}); s.on('mic', () => {}); await wait();
    expect(s.active()).toEqual(['camera']); expect(warn).toHaveBeenCalled(); warn.mockRestore();
  });
  it('claiming a new phase stops what the last one used', async () => {
    const s = new SensorService(); const m = sim(); s.setDemo(true); s.setSim('motion', m.factory);
    s.claim(['motion']); s.on('motion', () => {}); await wait(); expect(s.active()).toEqual(['motion']);
    s.claim([]); expect(s.active()).toEqual([]); expect(m.stops).toHaveBeenCalledOnce();
  });
  it('release() stops everything and forgets the simulators', async () => {
    const s = new SensorService(); const m = sim(); s.setDemo(true); s.setSim('magnet', m.factory);
    s.on('magnet', () => {}); await wait(); s.release(); expect(s.active()).toEqual([]); expect(m.stops).toHaveBeenCalled();
  });
  it('a listener that leaves before the sensor finished starting does not leave it running', async () => {
    const s = new SensorService(); const m = sim(); s.setDemo(true); s.setSim('motion', m.factory);
    const off = s.on('motion', () => {}); off(); await wait(); expect(s.active()).toEqual([]);
  });
  it('probe in demo mode is true without touching hardware', async () => { const s = new SensorService(); s.setDemo(true); expect(await s.probe('camera')).toBe(true); });
});
