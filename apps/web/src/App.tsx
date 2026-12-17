// The app's screens and where each lives:
//   /                      home (subjects and experiments)   /library  the 3D library        /scan      scan a page        /settings
//   /chapter/<id>          a chapter             /chapter/<id>/explore         /world  Show & Learn
//   /lab/<id>             an experiment from the engine (src/experiments)
//   /x/<lessonId>          a lesson              /x/<id>/lab    the experiment  /x/<id>/record  the result
// A photographed page, a PDF page or a typed idea all open as a lesson.
import { lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react';
import type { LessonEvent, LessonRecord } from '@vigyan/shared';
import { HomeView } from './engine/HomeView';
const LibraryView = lazy(() => import('./library/LibraryView').then((m) => ({ default: m.LibraryView })));
import { createConceptLesson, createLesson, getLesson, planById } from './lib/api';
import { CHAPTER_PLAN, chapterLessonId } from './lib/chapter';
import type { CaptureResult } from './lib/capture';
import { useLesson } from './lib/lesson';
import { navigate } from './lib/nav';
import { matchBuiltIn } from './engine/registry';
import { wordsOf } from './engine/spec';
import { mark } from './lib/timing';
import { LessonView } from './views/LessonView';
import { ScanView } from './views/ScanView';
import { SettingsView } from './views/SettingsView';

const LabView = lazy(() => import('./views/LabView').then((m) => ({ default: m.LabView })));
const WorldView = lazy(() => import('./world/WorldView').then((m) => ({ default: m.WorldView })));
const ExploreView = lazy(() => import('./chapter/ExploreView').then((m) => ({ default: m.ExploreView })));
const ChapterView = lazy(() => import('./chapter/ChapterView').then((m) => ({ default: m.ChapterView })));
const Runner = lazy(() => import('./engine/Runner').then((m) => ({ default: m.Runner })));
const RecordView = lazy(() => import('./views/RecordView').then((m) => ({ default: m.RecordView })));

type Route =
  | { name: 'home' | 'scan' | 'settings' | 'world' | 'explore' | 'library' }
  | { name: 'chapter' | 'lesson' | 'lab' | 'record' | 'xlab'; id: string };

function routeFromAddress(): Route {
  const path = location.pathname.replace(/\/+$/, '') || '/';
  const xlab = /^\/lab\/([^/]+)$/.exec(path);
  if (xlab) return { name: 'xlab', id: decodeURIComponent(xlab[1]!) };
  const lesson = /^\/x\/([^/]+)(?:\/(lab|record))?$/.exec(path);
  if (lesson) return { name: (lesson[2] as 'lab' | 'record' | undefined) ?? 'lesson', id: decodeURIComponent(lesson[1]!) };
  const chapter = /^\/chapter\/([^/]+)(\/explore)?$/.exec(path);
  if (chapter) return chapter[2] ? { name: 'explore' } : { name: 'chapter', id: decodeURIComponent(chapter[1]!) };
  if (path === '/scan' || path === '/settings' || path === '/world' || path === '/library') return { name: path.slice(1) as 'scan' | 'settings' | 'world' | 'library' };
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
    if (route.name !== 'lesson' || route.id === 'new' || route.id === lesson.id || lesson.phase === 'reading') return;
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
  const fromWords = useCallback((text: string) => {
    // a typed idea that matches a built-in experiment opens it at once: no network, no model
    const hit = matchBuiltIn(wordsOf(text));
    if (hit) { navigate(`/lab/${hit.id}`); return Promise.resolve(); }
    return startLesson(undefined, (signal, onEvent) => createConceptLesson(text, onEvent, { signal }));
  }, [startLesson]);

  const goHome = () => { lesson.reset(); navigate('/'); };
  const screen = (): ReactNode => {
    switch (route.name) {
      case 'scan': return <ScanView onCapture={(c) => fromPicture(c, 'photo')} onBack={() => navigate('/')} />;
      case 'settings': return <SettingsView onBack={() => navigate('/')} />;
      case 'lesson': return <LessonView onBack={goHome} onRetry={() => { lesson.reset(); navigate('/scan'); }} />;
      case 'lab': return <LabView lessonId={route.id} />;
      case 'xlab': return <Runner id={route.id} />;
      case 'record': return <RecordView lessonId={route.id} />;
      case 'chapter': return <ChapterView />;
      case 'explore': return <ExploreView />;
      case 'world': return <WorldView />;
      case 'library': return <LibraryView onScan={() => navigate('/scan')} onCapture={fromPicture} onConcept={fromWords} />;
      default: return <HomeView onScan={() => navigate('/scan')} onCapture={fromPicture} onConcept={fromWords} />;
    }
  };
  return <Suspense fallback={WAITING}>{screen()}</Suspense>;
}
