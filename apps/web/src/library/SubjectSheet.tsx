// A subject's bookcase, opened: its chapters, each with the practical the student will do at home and the phone sensor
// it uses. One chapter is live; the rest are on the way.
import type { Subject } from '../lib/catalog';
import { SENSOR_NAMES } from '../lib/catalog';
import { Icon } from '../components/Icon';
import { tap } from '../lib/haptics';

export function SubjectSheet({ subject, onClose, onChapter }: { subject: Subject; onClose: () => void; onChapter: (id: string) => void }) {
  return (
    <div className="sheet-back" onClick={onClose}>
      <div className="sheet subject-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={subject.name} style={{ ['--c' as any]: subject.color }}>
        <div className="grabber" />
        <div className="sheet-head">
          <div><small className="muted">{subject.tamil}</small><h2>{subject.name}</h2></div>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
        </div>
        <ol className="chapters">
          {subject.chapters.map((c, i) => (
            <li key={c.id}>
              <button className={`chapter ${c.active ? 'active' : ''}`} disabled={!c.active} onClick={() => { tap(); onChapter(c.id); }}>
                <span className="ch-no">{i + 1}</span>
                <span className="ch-body">
                  <b>{c.title}</b>
                  <small>{c.practical}</small>
                  <span className="ch-tags"><span className="tag">{SENSOR_NAMES[c.sensor]}</span>{c.active ? <span className="tag live">Practical lab · AR</span> : <span className="tag">Coming soon</span>}</span>
                </span>
                {c.active && <Icon name="next" />}
              </button>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
