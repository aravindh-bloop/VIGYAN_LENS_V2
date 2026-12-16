// Bring any textbook: scan a page, pick a photo, upload a PDF, or type a concept. Every route reads the page and plans
// a lesson; a pendulum page opens the pendulum lab.
import { useRef, useState } from 'react';
import { Icon } from '../components/Icon';
import { PdfPicker } from '../components/PdfPicker';
import { fileToCapture, type CaptureResult } from '../lib/capture';
import { demoPageBlob, DEMO_BUTTON } from '../lib/demo';

const SUGGESTIONS = ['Simple pendulum', 'Speed of sound', 'Photosynthesis', 'Ohm\'s law'];

export function AddSheet({ onClose, onScan, onCapture, onConcept }: { onClose: () => void; onScan: () => void; onCapture: (r: CaptureResult, source: 'photo' | 'pdf') => void; onConcept: (t: string) => void }) {
  const photo = useRef<HTMLInputElement>(null);
  const pdfIn = useRef<HTMLInputElement>(null);
  const [pdf, setPdf] = useState<File | null>(null);
  const [text, setText] = useState('');
  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
    if (f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')) { setPdf(f); return; }
    const r = await fileToCapture(f); if (r) onCapture(r, 'photo');
  }
  return (
    <div className="sheet-back" onClick={onClose}>
      <div className="sheet add-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Bring any textbook">
        <div className="grabber" />
        <div className="sheet-head"><h2>Bring any textbook</h2><button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="close" /></button></div>
        <input ref={photo} type="file" accept="image/*" hidden onChange={onFile} />
        <input ref={pdfIn} type="file" accept="application/pdf,.pdf" hidden onChange={onFile} />
        <div className="add-grid">
          <button className="add-tile primary" onClick={onScan}><Icon name="camera" size={26} /><b>Scan a page</b><small>Point the camera at your book</small></button>
          <button className="add-tile" onClick={() => pdfIn.current?.click()}><Icon name="doc" size={26} /><b>Upload a PDF</b><small>Pick the page</small></button>
          <button className="add-tile" onClick={() => photo.current?.click()}><Icon name="upload" size={26} /><b>A photo</b><small>From your gallery</small></button>
        </div>
        <form className="ask" onSubmit={(e) => { e.preventDefault(); if (text.trim().length > 1) onConcept(text.trim()); }}>
          <Icon name="spark" size={20} />
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Or ask any concept…" enterKeyHint="go" maxLength={120} />
          <button className="send" disabled={text.trim().length < 2} aria-label="Start"><Icon name="send" size={18} /></button>
        </form>
        <div className="chips">{SUGGESTIONS.map((s) => <button key={s} className="chip" onClick={() => onConcept(s)}>{s}</button>)}</div>
        {DEMO_BUTTON && <button className="link dev" onClick={async () => { const b = await demoPageBlob(); onCapture({ blob: b, previewUrl: URL.createObjectURL(b), size: { w: 1240, h: 1754 } }, 'photo'); }}>Open the sample pendulum page</button>}
        {pdf && <PdfPicker file={pdf} onClose={() => setPdf(null)} onPick={(r) => { setPdf(null); onCapture(r, 'pdf'); }} />}
      </div>
    </div>
  );
}
