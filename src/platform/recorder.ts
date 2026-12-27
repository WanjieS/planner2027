import { AudioModule, AudioQuality, IOSOutputFormat, type RecordingOptions, setAudioModeAsync } from 'expo-audio';
import { ExpoSpeechRecognitionModule as Speech } from 'expo-speech-recognition';
import { useCallback, useEffect, useRef, useState } from 'react';
import { settings } from '../data/store';

export const canRecord = true;
export const MAX_SECONDS = 5 * 60;

export type Recording = { uri: string | null; mime: string; seconds: number; transcript: string; levels: number[] };
type State = { status: 'idle' | 'recording' | 'saving'; seconds: number; level: number; transcript: string; problem: string | null };
const IDLE: State = { status: 'idle', seconds: 0, level: 0, transcript: '', problem: null };

const PLAIN: RecordingOptions = {
  extension: '.m4a',
  sampleRate: 22050,
  numberOfChannels: 1,
  bitRate: 48000,
  isMeteringEnabled: true,
  android: { outputFormat: 'mpeg4', audioEncoder: 'aac' },
  ios: { outputFormat: IOSOutputFormat.MPEG4AAC, audioQuality: AudioQuality.MEDIUM },
  web: {},
};

type Engine = { stop(): Promise<{ uri: string | null; mime: string }>; cancel(): void };

/**
 * Records a voice note. When the phone can transcribe while recording, the speech recogniser does
 * both; otherwise it falls back to a plain recording with no transcript.
 */
export function useRecorder(onDone: (r: Recording) => void, mode: 'note' | 'dictate' = 'note') {
  const [state, setState] = useState<State>(IDLE);
  const engine = useRef<Engine | null>(null);
  const levels = useRef<number[]>([]);
  const started = useRef(0);
  const finals = useRef('');
  const latest = useRef('');
  const done = useRef(onDone);
  done.current = onDone;

  const patch = useCallback((p: Partial<State>) => setState((s) => ({ ...s, ...p })), []);
  const level = useCallback((v: number) => {
    const n = Math.max(0, Math.min(1, v));
    levels.current.push(n);
    patch({ level: n });
  }, [patch]);

  const stop = useCallback(async () => {
    const e = engine.current;
    if (!e) return;
    engine.current = null;
    patch({ status: 'saving' });
    try {
      const file = await e.stop();
      const seconds = Math.max(1, Math.round((Date.now() - started.current) / 1000));
      done.current({ ...file, seconds, transcript: latest.current.trim(), levels: levels.current });
      setState(IDLE);
    } catch {
      setState({ ...IDLE, problem: 'The recording could not be saved. Please try again.' });
    }
  }, [patch]);

  const start = useCallback(async () => {
    if (engine.current) return;
    levels.current = [];
    finals.current = '';
    latest.current = '';
    setState(IDLE);
    try {
      const mic = await AudioModule.requestRecordingPermissionsAsync();
      if (!mic.granted) return setState({ ...IDLE, problem: 'BLOOM needs the microphone. You can allow it in your phone settings.' });

      const onDevice = settings().onDeviceSpeech;
      const speechReady = Speech.isRecognitionAvailable() && (mode === 'dictate' || Speech.supportsRecording()) && (!onDevice || Speech.supportsOnDeviceRecognition());
      const allowed = speechReady && (await Speech.requestPermissionsAsync()).granted;
      engine.current = allowed
        ? listen({ onDevice, persist: mode === 'note' }, level, (text, isFinal) => {
            latest.current = `${finals.current} ${text}`.trim();
            if (isFinal) finals.current = latest.current;
            patch({ transcript: latest.current });
          }, () => void stop())
        : await tape(level);
      started.current = Date.now();
      patch({ status: 'recording', problem: allowed ? null : 'This phone cannot transcribe privately, so you can type the words after recording.' });
    } catch {
      engine.current = null;
      setState({ ...IDLE, problem: 'Recording could not start. Is another app using the microphone?' });
    }
  }, [level, mode, patch, stop]);

  useEffect(() => {
    if (state.status !== 'recording') return;
    const t = setInterval(() => {
      const seconds = Math.floor((Date.now() - started.current) / 1000);
      patch({ seconds });
      if (seconds >= MAX_SECONDS) void stop();
    }, 250);
    return () => clearInterval(t);
  }, [state.status, patch, stop]);

  useEffect(() => () => engine.current?.cancel(), []);

  return { ...state, start, stop };
}

function listen(o: { onDevice: boolean; persist: boolean }, level: (v: number) => void, words: (t: string, isFinal: boolean) => void, ended: () => void): Engine {
  let uri: string | null = null;
  let finish: (() => void) | null = null;
  let over = false;
  const subs = [
    Speech.addListener('volumechange', (e) => level((e.value + 2) / 12)),
    Speech.addListener('result', (e) => words(e.results[0]?.transcript ?? '', e.isFinal)),
    Speech.addListener('audioend', (e) => (uri = e.uri ?? uri)),
    Speech.addListener('end', () => {
      over = true;
      subs.forEach((s) => s.remove());
      // The phone can end a session by itself; keep what was said instead of losing it.
      if (finish) finish();
      else ended();
    }),
  ];
  Speech.start({
    lang: 'en-US',
    interimResults: true,
    continuous: true,
    addsPunctuation: true,
    requiresOnDeviceRecognition: o.onDevice,
    recordingOptions: o.persist ? { persist: true, outputFileName: `note-${Date.now()}.wav`, outputSampleRate: 16000, outputEncoding: 'pcmFormatInt16' } : undefined,
    volumeChangeEventOptions: { enabled: true, intervalMillis: 100 },
  });
  return {
    stop: async () => {
      if (!over) {
        await new Promise<void>((resolve) => {
          finish = resolve;
          Speech.stop();
          setTimeout(resolve, 4000);
        });
      }
      return { uri, mime: 'audio/wav' };
    },
    cancel: () => {
      finish = () => {};
      Speech.abort();
    },
  };
}

async function tape(level: (v: number) => void): Promise<Engine> {
  await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
  const rec = new AudioModule.AudioRecorder(PLAIN);
  await rec.prepareToRecordAsync();
  rec.record();
  const t = setInterval(() => level(((rec.getStatus().metering ?? -60) + 60) / 60), 100);
  const end = async () => {
    clearInterval(t);
    await rec.stop();
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: false });
  };
  return { stop: async () => (await end(), { uri: rec.uri, mime: 'audio/mp4' }), cancel: () => void end().catch(() => {}) };
}
