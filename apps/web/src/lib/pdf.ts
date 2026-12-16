// A PDF from the phone: pdf.js draws one page at a time on a canvas, and the chosen page is sent like a photo.
// Loaded only when the student picks a PDF, so the app starts fast.
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { toCapture, type CaptureResult } from './capture';

export async function openPdf(file: File): Promise<PDFDocumentProxy> {
  const pdfjs = await import('pdfjs-dist');
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  return pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
}

/** Draw one page (1-based) at most `maxSide` px on its longer side. */
export async function drawPage(doc: PDFDocumentProxy, n: number, canvas: HTMLCanvasElement, maxSide = 1600) {
  const page = await doc.getPage(n);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: maxSide / Math.max(base.width, base.height) });
  canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvas, viewport }).promise;
}

/** The chosen page as a capture, ready to send. */
export async function pageCapture(doc: PDFDocumentProxy, n: number): Promise<CaptureResult> {
  const c = document.createElement('canvas');
  await drawPage(doc, n, c);
  return toCapture(c, c.width, c.height);
}
