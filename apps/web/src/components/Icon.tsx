// The app's icons: simple outlines drawn on a 24-unit grid with one stroke weight. Only the ones the app uses are here.
import type { SVGProps } from 'react';

const SHAPES = {
  back: 'M15 5 8 12l7 7',
  next: 'M9 5l7 7-7 7',
  up: 'M5 15l7-7 7 7',
  down: 'M5 9l7 7 7-7',
  close: 'M6 6l12 12M18 6 6 18',
  cross: 'M6 6l12 12M18 6 6 18',
  check: 'M5 12.5 9.5 17 19 7.5',
  plus: 'M12 4.5v15M4.5 12h15',
  play: 'M8 5v14l11-7z',
  replay: 'M19 12a7 7 0 1 1-2.2-5.1M19 4.5v4.5h-4.5',
  send: 'M3.5 12 20.5 4 15 20.5 11.5 13z',
  mic: 'M12 2.5a3.5 3.5 0 0 0-3.5 3.5v5.5a3.5 3.5 0 0 0 7 0V6A3.5 3.5 0 0 0 12 2.5zM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5v3.5',
  sound: 'M3.5 9.5v5h3.5l5 4v-13l-5 4zM15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11',
  soundOff: 'M3.5 9.5v5h3.5l5 4v-13l-5 4zM16 9.5l5 5M21 9.5l-5 5',
  camera: 'M3.5 7.5h3.5L8.5 5h7L17 7.5h3.5v12h-17zM12 16.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  upload: 'M12 15.5v-11M8 8.5l4-4 4 4M4.5 15v4.5h15V15',
  download: 'M12 4.5v11M8 11.5l4 4 4-4M4.5 15v4.5h15V15',
  doc: 'M6.5 3.5h8l4 4v13h-12zM14.5 3.5v4h4M9.5 12h6M9.5 15.5h6',
  clock: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5V12l-3 2',
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  bolt: 'M12.5 2.5 5 13.5h6l-1 8 8-11.5h-6z',
  graph: 'M4 3.5v17h16.5M7.5 16l3.5-5 3 3 4.5-6.5',
  motion: 'M3 7.5h9M3 12h13.5M3 16.5h7M16.5 8l4 4-4 4',
  sliders: 'M4 6.5h8M16 6.5h4M4 17.5h4M12 17.5h8M14 4.5v4M10 15.5v4',
  spark: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  unlock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 6.8-1.2',
  hand: 'M8 13V6a1.5 1.5 0 0 1 3 0v5M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11V6a1.5 1.5 0 0 1 3 0v7c0 4-2.5 7-6 7-2.5 0-4-1.5-5.5-4L4 13.5a1.4 1.4 0 0 1 2.3-1.6L8 14',
  bookOpen: 'M3.5 5.5C7 4.5 10 5 12 7c2-2 5-2.5 8.5-1.5v12C17 17.5 14 18 12 20c-2-2-5-2.5-8.5-1.5zM12 7v13',
  globe: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM3.5 12h17M12 3.5c-4 4.5-4 12.5 0 17M12 3.5c4 4.5 4 12.5 0 17',
  grid: 'M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z',
  heart: 'M12 19.5C6 15.5 4 12.5 4 9.5A4 4 0 0 1 12 8a4 4 0 0 1 8 1.5c0 3-2 6-8 10z',
  home: 'M3.5 11 12 3.5l8.5 7.5M6 9.5V20h4.5v-5.5h3V20H18V9.5',
  shapes: 'M7.5 3.5 11.5 10.5h-8zM13.5 13.5h7v7h-7zM7.5 21a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  question: 'M9 9.5a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1.2-1.5 2.4M12 17.5v.01',
} as const;

export type IconName = keyof typeof SHAPES;
type Props = { name?: IconName | (string & {}); d?: string; size?: number } & Omit<SVGProps<SVGSVGElement>, 'd'>;

/** `name` picks a drawing from the set. A screen that needs a one-off drawing passes its own path as `d` (same grid). */
export function Icon({ name = 'question', d, size = 22, ...svg }: Props) {
  const path = d ?? (SHAPES as Record<string, string>)[name] ?? SHAPES.question;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={name === 'play' ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...svg}>
      <path d={path} />
    </svg>
  );
}
