// The lesson being made or shown: its plan, streamed from the server.
import { create } from 'zustand';
import type { LessonEvent, LessonPlan, LessonRecord } from '@vigyan/shared';
import { fileUrl } from './config';

export type Phase = 'idle' | 'reading' | 'ready' | 'failed';
export type LessonState = {
  id?: string;
  phase: Phase;
  error?: string;
  errorCode?: string;
  pageUrl?: string;
  partial?: Partial<LessonPlan>;
  plan?: LessonPlan;
  cached: boolean;
  begin: (previewUrl?: string) => AbortSignal;
  apply: (e: LessonEvent) => void;
  load: (rec: LessonRecord) => void;
  fail: (message: string, code?: string) => void;
  reset: () => void;
};

let controller: AbortController | null = null;

export const useLesson = create<LessonState>((set) => ({
  phase: 'idle',
  cached: false,
  begin(previewUrl) {
    controller?.abort();
    controller = new AbortController();
    set({ id: undefined, phase: 'reading', error: undefined, errorCode: undefined, pageUrl: previewUrl, partial: undefined, plan: undefined, cached: false });
    return controller.signal;
  },
  apply(e) {
    switch (e.type) {
      case 'plan-partial': set({ partial: e.data }); break;
      case 'plan': set({ plan: e.data, partial: e.data }); break;
      case 'ready': set({ id: e.lessonId, phase: 'ready', cached: e.cached }); break;
      case 'error': set({ phase: 'failed', error: e.message, errorCode: e.code }); break;
    }
  },
  load(rec) {
    set({ id: rec.id, phase: 'ready', error: undefined, pageUrl: fileUrl(rec.pageUrl) || undefined, plan: rec.plan, partial: rec.plan, cached: true });
  },
  fail(message, code) { set({ phase: 'failed', error: message, errorCode: code }); },
  reset() { controller?.abort(); controller = null; set({ id: undefined, phase: 'idle', error: undefined, errorCode: undefined, pageUrl: undefined, partial: undefined, plan: undefined, cached: false }); },
}));
