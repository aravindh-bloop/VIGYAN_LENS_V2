// The camera: one shared session that shows the back camera in a <video> and can grab the current frame.
import { toCapture, type CaptureResult } from '../lib/capture';

export class CameraSession {
  static current: CameraSession | null = null;
  static getOrCreate(): CameraSession { return (CameraSession.current ??= new CameraSession()); }

  readonly video = document.createElement('video');
  stream: MediaStream | null = null;
  vw = 0;
  vh = 0;

  constructor() {
    const v = this.video;
    v.autoplay = v.muted = v.playsInline = true;
    v.setAttribute('playsinline', '');
    v.setAttribute('muted', '');
    v.className = 'camera-video';
  }

  /** Opens the back camera (a second call just returns the size). */
  async start(): Promise<{ vw: number; vh: number }> {
    if (!this.stream) {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
      });
      this.video.srcObject = this.stream;
      if (this.video.readyState < 1) await new Promise<void>((ok) => { this.video.onloadedmetadata = () => ok(); });
      await this.video.play();
      this.vw = this.video.videoWidth;
      this.vh = this.video.videoHeight;
    }
    return { vw: this.vw, vh: this.vh };
  }

  /** The frame on screen now, shrunk to at most 1600 px. */
  capture(): Promise<CaptureResult> { return toCapture(this.video, this.vw, this.vh); }

  attach(parent: HTMLElement) { if (this.video.parentElement !== parent) parent.prepend(this.video); }
  detach() { this.video.remove(); }

  stop() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
    this.detach();
    if (CameraSession.current === this) CameraSession.current = null;
  }
}
