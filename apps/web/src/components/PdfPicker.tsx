// Pick one page of a PDF: the page is drawn on the phone, and the chosen one is sent like a photo.
import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { Icon } from './Icon';
import { GeminiSpark } from './GeminiSpark';
import { openPdf, drawPage, pageCapture } from '../lib/pdf';
import type { CaptureResult } from '../lib/capture';

export function PdfPicker({ file, onClose, onPick }: { file: File; onClose: () => void; onPick: (r: CaptureResult) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [n, setN] = useState(1);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => { openPdf(file).then(setDoc).catch(() => { setError('This PDF cannot be opened.'); setBusy(false); }); }, [file]);
  useEffect(() => {
    if (!doc || !canvas.current) return;
    setBusy(true);
    drawPage(doc, n, canvas.current, 900).then(() => setBusy(false), () => { setError('This page cannot be drawn.'); setBusy(false); });
  }, [doc, n]);
  const total = doc?.numPages ?? 0;
  return (
    <div className="sheet-back" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Choose a page">
        <div className="sheet-head"><b>Choose a page</b><button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="close" /></button></div>
        {error ? <p className="warn">{error}</p> : (
          <>
            <div className="pdf-page">{busy && <GeminiSpark state="thinking" size={24} />}<canvas ref={canvas} /></div>
            <div className="row pdf-nav">
              <button className="btn" disabled={n <= 1} onClick={() => setN(n - 1)} aria-label="Previous page"><Icon name="back" /></button>
              <span className="pdf-count">{total ? `Page ${n} of ${total}` : '…'}</span>
              <button className="btn" disabled={n >= total} onClick={() => setN(n + 1)} aria-label="Next page"><Icon name="next" /></button>
            </div>
            <button className="btn primary wide" disabled={!doc || busy} onClick={async () => { setBusy(true); onPick(await pageCapture(doc!, n)); }}>Use this page</button>
          </>
        )}
      </div>
    </div>
  );
}
