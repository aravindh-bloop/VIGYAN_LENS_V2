// A capture is the picture a lesson is made from. Pictures are shrunk on the phone first (JPEG, at most 1600 px on the
// long side) so the upload is quick on mobile data.
import { sound } from '../audio/sound';

export type CaptureResult = { blob: Blob; previewUrl: string; size: { w: number; h: number } };
export const MAX_SIDE = 1600;

/** Draws any image source, scaled down to MAX_SIDE if bigger, and returns it as a JPEG. */
export async function toCapture(source: CanvasImageSource, width: number, height: number): Promise<CaptureResult> {
  const k = Math.min(1, MAX_SIDE / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * k);
  canvas.height = Math.round(height * k);
  canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob>((done) => canvas.toBlob((b) => done(b!), 'image/jpeg', 0.88));
  return { blob, previewUrl: URL.createObjectURL(blob), size: { w: canvas.width, h: canvas.height } };
}

/** A picked file as a capture, or null when it is not an image. */
export async function fileToCapture(file: File): Promise<CaptureResult | null> {
  sound.unlock(); // picking a file is a tap, so sound can start now
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
  return bitmap ? toCapture(bitmap, bitmap.width, bitmap.height) : null;
}
