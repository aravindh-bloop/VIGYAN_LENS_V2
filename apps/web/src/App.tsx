// The app's screens and where each lives:
//   /                      library (home)        /scan      scan a page        /settings
//   /chapter/<id>          a chapter             /chapter/<id>/explore         /world  Show & Learn
//   /x/<lessonId>          a lesson              /x/<id>/lab    the experiment  /x/<id>/record  the result
// A photographed page, a PDF page or a typed idea all open as a lesson.
import { lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react';
import type { LessonEvent, LessonRecord } from '@vigyan/shared';
import { LibraryView } from './library/LibraryView';
import { createConceptLesson, createLesson, getLesson, planById } from './lib/api';
import { CHAPTER_PLAN, chapterLessonId } from './lib/chapter';
import type { CaptureResult } from './lib/capture';
import { useLesson } from './lib/lesson';
import { navigate } from './lib/nav';
import { mark } from './lib/timing';
import { LessonView } from './views/LessonView';
import { ScanView } from './views/ScanView';
import { SettingsView } from './views/SettingsView';

const LimeChapterView = lazy(() => import('./lime/LimeChapterView').then((m) => ({ default: m.LimeChapterView })));
const LimeLearnView = lazy(() => import('./lime/LimeLearnView').then((m) => ({ default: m.LimeLearnView })));
const LimeLabView = lazy(() => import('./lime/LimeLabView').then((m) => ({ default: m.LimeLabView })));
const LimeRecordView = lazy(() => import('./lime/LimeRecordView').then((m) => ({ default: m.LimeRecordView })));
const LIME_ID = 'chem-lime-water';
const LabView = lazy(() => import('./views/LabView').then((m) => ({ default: m.LabView })));
const WorldView = lazy(() => import('./world/WorldView').then((m) => ({ default: m.WorldView })));
const ExploreView = lazy(() => import('./chapter/ExploreView').then((m) => ({ default: m.ExploreView })));
const ChapterView = lazy(() => import('./chapter/ChapterView').then((m) => ({ default: m.ChapterView })));
const RecordView = lazy(() => import('./views/RecordView').then((m) => ({ default: m.RecordView })));

type Route =
  | { name: 'home' | 'scan' | 'settings' | 'world' | 'explore' }
  | { name: 'chapter' | 'lesson' | 'lab' | 'record'; id: string };

function routeFromAddress(): Route {
  const path = location.pathname.replace(/\/+$/, '') || '/';
  const lesson = /^\/x\/([^/]+)(?:\/(lab|record))?$/.exec(path);
  if (lesson) return { name: (lesson[2] as 'lab' | 'record' | undefined) ?? 'lesson', id: decodeURIComponent(lesson[1]!) };
  const chapter = /^\/chapter\/([^/]+)(\/explore)?$/.exec(path);
  if (chapter) return chapter[2] ? { name: 'explore' } : { name: 'chapter', id: decodeURIComponent(chapter[1]!) };
  if (path === '/scan' || path === '/settings' || path === '/world') return { name: path.slice(1) as 'scan' | 'settings' | 'world' };
  return { name: 'home' };
}

const WAITING = <main className="page"><div className="card"><span className="skeleton-line" /><span className="skeleton-line w70" /></div></main>;

export function App() {
  const [route, setRoute] = useState(routeFromAddress);
  const lesson = useLesson();

  useEffect(() => {
    const update = () => setRoute(routeFromAddress());
    window.addEventListener('popstate', update);
    window.addEventListener('vl:navigate', update);
    return () => { window.removeEventListener('popstate', update); window.removeEventListener('vl:navigate', update); };
  }, []);

  // A lesson opened by its address: ask the server, and if that fails open it from what the phone kept.
  useEffect(() => {
    if (route.name !== 'lesson' || route.id === LIME_ID || route.id === 'new' || route.id === lesson.id || lesson.phase === 'reading') return;
    const { id } = route;
    getLesson(id).then(lesson.load).catch((e) => {
      const builtIn = id === chapterLessonId();
      const plan = planById(id) ?? (builtIn ? CHAPTER_PLAN : undefined);
      if (!plan) { lesson.fail(String(e?.message ?? e)); return; }
      lesson.load({ id, plan, pageUrl: builtIn ? new URL('/demo/pendulum-page.jpg', location.href).href : '' } as LessonRecord);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route]);

  /** Starts a lesson and feeds it the server's events, so the concept card fills in as the plan arrives. */
  const startLesson = useCallback(async (preview: string | undefined, run: (signal: AbortSignal, onEvent: (e: LessonEvent) => void) => Promise<void>) => {
    const { begin, apply, fail } = useLesson.getState();
    const signal = begin(preview);
    navigate('/x/new');
    mark('lesson start');
    try {
      await run(signal, (e) => {
        if (signal.aborted) return;
        if (e.type === 'plan-partial' && !useLesson.getState().partial) mark('first words of the plan');
        if (e.type === 'plan') mark('plan', e.data.concept);
        apply(e);
        if (e.type === 'ready') history.replaceState(null, '', `/x/${e.lessonId}`);
      });
      if (!signal.aborted && useLesson.getState().phase === 'reading') fail('The page could not be read. Try again with the whole page in view.');
    } catch (e) {
      if (!signal.aborted) fail(String((e as Error)?.message ?? e), (e as { code?: string })?.code);
    }
  }, []);

  const fromPicture = useCallback((c: CaptureResult, source: 'photo' | 'pdf' = 'photo') =>
    startLesson(c.previewUrl, (signal, onEvent) => createLesson(c.blob, onEvent, { signal, source })), [startLesson]);
  const fromWords = useCallback((text: string) =>
    startLesson(undefined, (signal, onEvent) => createConceptLesson(text, onEvent, { signal })), [startLesson]);

  const goHome = () => { lesson.reset(); navigate('/'); };
  const screen = (): ReactNode => {
    switch (route.name) {
      case 'scan': return <ScanView onCapture={(c) => fromPicture(c, 'photo')} onBack={() => navigate('/')} />;
      case 'settings': return <SettingsView onBack={() => navigate('/')} />;
      case 'lesson': if (route.id === LIME_ID) return <LimeLearnView />; return <LessonView onBack={goHome} onRetry={() => { lesson.reset(); navigate('/scan'); }} />;
      case 'lab': return route.id === LIME_ID ? <LimeLabView /> : <LabView lessonId={route.id} />;
      case 'record': return route.id === LIME_ID ? <LimeRecordView /> : <RecordView lessonId={route.id} />;
      case 'chapter': return route.id === LIME_ID ? <LimeChapterView /> : <ChapterView />;
      case 'explore': return <ExploreView />;
      case 'world': return <WorldView />;
      default: return <LibraryView onScan={() => navigate('/scan')} onCapture={fromPicture} onConcept={fromWords} />;
    }
  };
  return <Suspense fallback={WAITING}>{screen()}</Suspense>;
}
