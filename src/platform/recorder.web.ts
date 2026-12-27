import type { Recording } from './recorder';
export const canRecord = false;
export const MAX_SECONDS = 300;
export function useRecorder(_onDone: (r: Recording) => void, _mode: 'note' | 'dictate' = 'note') {
  return {
    status: 'idle' as 'idle' | 'recording' | 'saving',
    seconds: 0,
    level: 0,
    transcript: '',
    problem: 'Recording works in the phone app. You can type here instead.' as string | null,
    start: async () => {},
    stop: async () => {},
  };
}
