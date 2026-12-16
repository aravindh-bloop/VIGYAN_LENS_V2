// Scan a page: the back camera opens at once, a frame shows where the page goes, and one big button reads it.
// A line of advice appears when the picture is blurry, dark or glary. "Photo" picks an existing picture instead.
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { CameraSession } from '../ar/camera';
import { sound } from '../audio/sound';
import { GeminiSpark } from '../components/GeminiSpark';
import { Icon } from '../components/Icon';
import { fileToCapture, type CaptureResult } from '../lib/capture';

type Props = { onCapture: (r: CaptureResult) => void; onBack: () => void };

/** Sharpness (variance of a Laplacian filter) and brightness of a small RGBA picture. */
function assess({ data, width, height }: ImageData) {
  const grey = new Float32Array(width * height);
  let total = 0;
  for (let i = 0; i < grey.length; i++) {
    grey[i] = 0.299 * data[i * 4]! + 0.587 * data[i * 4 + 1]! + 0.114 * data[i * 4 + 2]!;
    total += grey[i]!;
  }
  let sharp = 0, count = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const edge = 4 * grey[i]! - grey[i - 1]! - grey[i + 1]! - grey[i - width]! - grey[i + width]!;
      sharp += edge * edge;
      count++;
    }
  }
  return { sharpness: count ? sharp / count : 0, brightness: total / grey.length };
}

const adviceFor = ({ sharpness, brightness }: ReturnType<typeof assess>) =>
  sharpness < 60 ? 'Hold still for a moment' : brightness < 70 ? 'Add a little more light' : brightness > 235 ? 'Tilt the phone away from the shine' : '';

export function ScanView({ onCapture, onBack }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const check = useRef<number | undefined>(undefined);
  const [live, setLive] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [advice, setAdvice] = useState('');
  const [busy, setBusy] = useState(false);

  const stopChecking = () => { clearInterval(check.current); check.current = undefined; };

  async function openCamera() {
    setProblem(null);
    try {
      const camera = CameraSession.getOrCreate();
      await camera.start();
      camera.attach(stage.current!);
      setLive(true);
      check.current = window.setInterval(() => {
        const v = camera.video;
        if (!v.videoWidth) return;
        const small = document.createElement('canvas');
        small.width = 240;
        small.height = Math.round((240 * v.videoHeight) / v.videoWidth);
        const ctx = small.getContext('2d', { willReadFrequently: true })!;
        ctx.drawImage(v, 0, 0, small.width, small.height);
        setAdvice(adviceFor(assess(ctx.getImageData(0, 0, small.width, small.height))));
      }, 700);
    } catch (e) {
      setProblem((e as Error)?.name === 'NotAllowedError'
        ? 'Camera permission is off. Allow it in Settings, or use a photo.'
        : 'The camera is not available. You can use a photo of the page instead.');
    }
  }
  useEffect(() => { void openCamera(); return () => { stopChecking(); CameraSession.current?.stop(); }; }, []);

  async function read() {
    const camera = CameraSession.current;
    if (!camera) return;
    setBusy(true);
    sound.unlock();
    stopChecking();
    const picture = await camera.capture();
    camera.stop();
    onCapture(picture);
  }

  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    const picture = await fileToCapture(file);
    if (!picture) { setProblem('That file is not a picture.'); setBusy(false); return; }
    stopChecking();
    CameraSession.current?.stop();
    onCapture(picture);
  }

  return (
    <main className="scan" aria-label="Scan a page">
      <input ref={picker} type="file" accept="image/*" onChange={pick} hidden />
      <div ref={stage} className={`scan-stage ${live ? 'on' : ''}`} />
      <header className="topbar overlay">
        <button className="icon-btn" onClick={onBack} aria-label="Back"><Icon name="back" /></button>
        <span className="topbar-title">Scan a page</span>
      </header>
      {!live && (
        <div className="scan-intro">
          <GeminiSpark state={problem ? 'error' : 'thinking'} size={30} />
          <p>{problem ?? 'Opening the camera'}</p>
          {problem && <button className="btn" onClick={openCamera}><Icon name="camera" /> Try again</button>}
        </div>
      )}
      {live && (
        <div className="scan-guide" aria-hidden="true">
          <div className="scan-frame" />
          <div className="scan-hint" role="status">{advice || 'Fit the whole page in the frame'}</div>
        </div>
      )}
      {busy && <div className="toast" role="status"><GeminiSpark state="thinking" size={18} /> Reading the page</div>}
      <div className="bottom-bar">
        <button className="btn ghost" onClick={() => picker.current?.click()} disabled={busy}><Icon name="upload" /> Photo</button>
        <button className="shutter" onClick={read} disabled={busy || !live} aria-label="Read this page" />
        <span className="bottom-bar-spacer" />
      </div>
    </main>
  );
}
