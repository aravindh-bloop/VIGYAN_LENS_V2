// A small four-point spark that shows what the AI is doing: still when idle, pulsing while it thinks, and so on.
// The look of each state lives in index.css (.spark.<state>).
export type SparkState = 'idle' | 'thinking' | 'speaking' | 'listening' | 'error';

type Props = { state?: SparkState; size?: number; className?: string };

export function GeminiSpark({ state = 'idle', size = 22, className = '' }: Props) {
  return (
    <span className={`spark ${state} ${className}`.trim()} aria-hidden="true">
      <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 1.5C12.9 7 17 11.1 22.5 12 17 12.9 12.9 17 12 22.5 11.1 17 7 12.9 1.5 12 7 11.1 11.1 7 12 1.5Z" />
      </svg>
    </span>
  );
}
