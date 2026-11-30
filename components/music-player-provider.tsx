'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { readStoredCookieConsent } from '@/lib/cookie-consent';
import {
  computeEffectiveGain,
  describeTrackPhase,
  DRIVE_TRACKS,
  evaluateDynamicGain,
  getTrackById,
  type DriveTrack,
} from '@/lib/drive-album';

export type RepeatMode = 'all' | 'one' | 'off';

export type AudioLevels = {
  bass: number;
  mid: number;
  treble: number;
  overall: number;
  bins: number[];
};

type MusicContextValue = {
  tracks: readonly DriveTrack[];
  currentTrack: DriveTrack;
  isPlaying: boolean;
  hasInteracted: boolean;
  miniDismissed: boolean;
  setMiniDismissed: (v: boolean) => void;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeatMode: RepeatMode;
  dynamicCurveEnabled: boolean;
  phaseLabel: string;
  dynamicMultiplier: number;
  effectiveGain: number;
  audioError: string | null;
  play: () => Promise<void>;
  pause: () => void;
  togglePlay: () => Promise<void>;
  selectTrack: (trackId: string, autoPlay?: boolean) => Promise<void>;
  nextTrack: () => Promise<void>;
  prevTrack: () => Promise<void>;
  seek: (seconds: number) => void;
  setVolume: (vol01: number) => void;
  toggleMute: () => void;
  setShuffle: (v: boolean) => void;
  cycleRepeat: () => void;
  setDynamicCurveEnabled: (v: boolean) => void;
  readAudioLevels: () => AudioLevels;
};

const MusicPlayerContext = createContext<MusicContextValue | null>(null);

const KEY_VOL = 'll_music_volume';
const KEY_MUTED = 'll_music_muted';
const KEY_DYN = 'll_music_dynamic';
const KEY_SHUFFLE = 'll_music_shuffle';
const KEY_REPEAT = 'll_music_repeat';
const KEY_TRACK = 'll_music_track';

const ZERO_LEVELS: AudioLevels = {
  bass: 0,
  mid: 0,
  treble: 0,
  overall: 0,
  bins: new Array(32).fill(0),
};

function canPersistPrefs(): boolean {
  const c = readStoredCookieConsent();
  return c === null || c.preferences;
}

export function MusicPlayerProvider({ children }: { children: React.ReactNode }) {
  const [currentTrackId, setCurrentTrackId] = useState<string>(DRIVE_TRACKS[0].id);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [miniDismissed, setMiniDismissed] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(DRIVE_TRACKS[0].durationSec);
  const [volume, setVolumeState] = useState(0.78);
  const [muted, setMutedState] = useState(false);
  const [shuffle, setShuffleState] = useState(false);
  const [repeatMode, setRepeatModeState] = useState<RepeatMode>('all');
  const [dynamicCurveEnabled, setDynamicCurveEnabledState] = useState(true);
  const [audioError, setAudioError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const freqBufRef = useRef<Uint8Array | null>(null);
  const graphConnectedRef = useRef(false);

  const stateRef = useRef({
    currentTrackId,
    volume,
    muted,
    dynamicCurveEnabled,
    shuffle,
    repeatMode,
    isPlaying,
  });
  stateRef.current = {
    currentTrackId,
    volume,
    muted,
    dynamicCurveEnabled,
    shuffle,
    repeatMode,
    isPlaying,
  };

  const currentTrack = useMemo(() => getTrackById(currentTrackId), [currentTrackId]);

  // Läs sparade volym- och uppspelningsinställningar (respekterar cookie-samtycke)
  useEffect(() => {
    if (typeof window === 'undefined' || !canPersistPrefs()) return;
    try {
      const sv = Number(localStorage.getItem(KEY_VOL));
      if (Number.isFinite(sv) && sv >= 0 && sv <= 1) setVolumeState(sv);
      const sm = localStorage.getItem(KEY_MUTED);
      if (sm === '1') setMutedState(true);
      const sd = localStorage.getItem(KEY_DYN);
      if (sd === '0') setDynamicCurveEnabledState(false);
      const ss = localStorage.getItem(KEY_SHUFFLE);
      if (ss === '1') setShuffleState(true);
      const sr = localStorage.getItem(KEY_REPEAT);
      if (sr === 'all' || sr === 'one' || sr === 'off') setRepeatModeState(sr);
      const st = localStorage.getItem(KEY_TRACK);
      if (st && DRIVE_TRACKS.some((t) => t.id === st)) {
        setCurrentTrackId(st);
        setDuration(getTrackById(st).durationSec);
      }
    } catch {}
  }, []);

  /**
   * Kopplar en gång per livscykel Web Audio API-kedjan:
   * AudioElement -> MediaElementAudioSourceNode -> DynamicsCompressor (anti-clipping) -> GainNode -> AnalyserNode -> Destination
   */
  const ensureAudioGraph = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!ctxRef.current) {
      try {
        ctxRef.current = new AudioCtx();
      } catch {
        return;
      }
    }
    const ctx = ctxRef.current;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    if (graphConnectedRef.current) return;

    try {
      const source = ctx.createMediaElementSource(audio);
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-3, ctx.currentTime);
      compressor.knee.setValueAtTime(8, ctx.currentTime);
      compressor.ratio.setValueAtTime(12, ctx.currentTime);
      compressor.attack.setValueAtTime(0.003, ctx.currentTime);
      compressor.release.setValueAtTime(0.18, ctx.currentTime);

      const gainNode = ctx.createGain();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.78;

      source.connect(compressor);
      compressor.connect(gainNode);
      gainNode.connect(analyser);
      analyser.connect(ctx.destination);

      gainNodeRef.current = gainNode;
      analyserRef.current = analyser;
      freqBufRef.current = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      graphConnectedRef.current = true;
    } catch {
      // Faller tillbaka smidigt till audio.volume om MediaElementSource redan är kopplad eller saknas
    }
  }, []);

  /** Applicerar jämn gain-ramp (AudioParam.linearRampToValueAtTime) utan plötsliga hopp. */
  const applyGainSmooth = useCallback((timeSec: number, immediate = false) => {
    const s = stateRef.current;
    const tr = getTrackById(s.currentTrackId);
    const target = computeEffectiveGain(s.volume, s.muted, tr, timeSec, s.dynamicCurveEnabled);
    const audio = audioRef.current;
    const gainNode = gainNodeRef.current;
    const ctx = ctxRef.current;

    if (gainNode && ctx) {
      try {
        const now = ctx.currentTime;
        gainNode.gain.cancelScheduledValues(now);
        if (immediate) {
          gainNode.gain.setValueAtTime(target, now);
        } else {
          gainNode.gain.setValueAtTime(gainNode.gain.value, now);
          gainNode.gain.linearRampToValueAtTime(target, now + 0.14);
        }
        if (audio) audio.volume = 1;
        return;
      } catch {}
    }
    if (audio) {
      audio.volume = target;
    }
  }, []);

  const nextTrack = useCallback(async () => {
    const s = stateRef.current;
    const idx = DRIVE_TRACKS.findIndex((t) => t.id === s.currentTrackId);
    let nextIdx = (idx + 1) % DRIVE_TRACKS.length;
    if (s.shuffle && DRIVE_TRACKS.length > 1) {
      const candidates = DRIVE_TRACKS.map((_, i) => i).filter((i) => i !== idx);
      nextIdx = candidates[Math.floor(Math.random() * candidates.length)];
    }
    const targetTrack = DRIVE_TRACKS[nextIdx];
    const audio = audioRef.current;
    setCurrentTrackId(targetTrack.id);
    setCurrentTime(0);
    setDuration(targetTrack.durationSec);
    setAudioError(null);
    if (canPersistPrefs()) {
      try { localStorage.setItem(KEY_TRACK, targetTrack.id); } catch {}
    }
    if (!audio) return;
    audio.src = targetTrack.audioSrc;
    audio.currentTime = 0;
    if (s.isPlaying || hasInteracted) {
      ensureAudioGraph();
      applyGainSmooth(0, true);
      try {
        await audio.play();
        setIsPlaying(true);
        setHasInteracted(true);
        setMiniDismissed(false);
      } catch {
        setIsPlaying(false);
      }
    }
  }, [applyGainSmooth, ensureAudioGraph, hasInteracted]);

  // Skapa EN enda global <audio>-instans för hela applikationen
  useEffect(() => {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return;
    if (audioRef.current) return;

    const initialTrack = getTrackById(stateRef.current.currentTrackId);
    const audio = new Audio(initialTrack.audioSrc);
    audio.preload = 'metadata';
    audio.crossOrigin = 'anonymous';
    audioRef.current = audio;

    const onTime = () => {
      const t = audio.currentTime || 0;
      setCurrentTime(t);
      applyGainSmooth(t, false);
    };
    const onMeta = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };
    const onPlay = () => {
      setIsPlaying(true);
      setAudioError(null);
    };
    const onPause = () => setIsPlaying(false);
    const onError = () => {
      setIsPlaying(false);
      setAudioError('Ljudfilen kunde inte laddas. Kontrollera anslutningen.');
    };
    const onEnded = () => {
      const { repeatMode: rm } = stateRef.current;
      if (rm === 'one') {
        audio.currentTime = 0;
        applyGainSmooth(0, true);
        void audio.play().catch(() => {});
        return;
      }
      const idx = DRIVE_TRACKS.findIndex((t) => t.id === stateRef.current.currentTrackId);
      if (rm === 'off' && idx === DRIVE_TRACKS.length - 1 && !stateRef.current.shuffle) {
        setIsPlaying(false);
        setCurrentTime(0);
        return;
      }
      void nextTrack();
    };

    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onMeta);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('error', onError);
    audio.addEventListener('ended', onEnded);

    return () => {
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('loadedmetadata', onMeta);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('error', onError);
      audio.removeEventListener('ended', onEnded);
      audio.pause();
      audioRef.current = null;
      if (ctxRef.current) {
        void ctxRef.current.close().catch(() => {});
        ctxRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const play = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio) return;
    setHasInteracted(true);
    setMiniDismissed(false);
    setAudioError(null);
    ensureAudioGraph();
    applyGainSmooth(audio.currentTime || 0, true);
    try {
      await audio.play();
      setIsPlaying(true);
    } catch {
      setIsPlaying(false);
      setAudioError('Tryck Play igen för att starta uppspelningen i webbläsaren.');
    }
  }, [applyGainSmooth, ensureAudioGraph]);

  const pause = useCallback(() => {
    audioRef.current?.pause();
    setIsPlaying(false);
  }, []);

  const togglePlay = useCallback(async () => {
    if (stateRef.current.isPlaying) pause();
    else await play();
  }, [pause, play]);

  const selectTrack = useCallback(
    async (trackId: string, autoPlay = true) => {
      const target = getTrackById(trackId);
      const audio = audioRef.current;
      const sameTrack = target.id === stateRef.current.currentTrackId;
      setCurrentTrackId(target.id);
      setAudioError(null);
      if (canPersistPrefs()) {
        try { localStorage.setItem(KEY_TRACK, target.id); } catch {}
      }
      if (!audio) return;

      if (!sameTrack) {
        audio.src = target.audioSrc;
        audio.currentTime = 0;
        setCurrentTime(0);
        setDuration(target.durationSec);
      }

      if (autoPlay) {
        setHasInteracted(true);
        setMiniDismissed(false);
        ensureAudioGraph();
        applyGainSmooth(audio.currentTime || 0, true);
        try {
          await audio.play();
          setIsPlaying(true);
        } catch {
          setIsPlaying(false);
        }
      }
    },
    [applyGainSmooth, ensureAudioGraph],
  );

  const prevTrack = useCallback(async () => {
    const audio = audioRef.current;
    if (audio && audio.currentTime > 4) {
      audio.currentTime = 0;
      setCurrentTime(0);
      applyGainSmooth(0, true);
      return;
    }
    const idx = DRIVE_TRACKS.findIndex((t) => t.id === stateRef.current.currentTrackId);
    const prevIdx = (idx - 1 + DRIVE_TRACKS.length) % DRIVE_TRACKS.length;
    await selectTrack(DRIVE_TRACKS[prevIdx].id, stateRef.current.isPlaying || hasInteracted);
  }, [applyGainSmooth, hasInteracted, selectTrack]);

  const seek = useCallback(
    (seconds: number) => {
      const audio = audioRef.current;
      const tr = getTrackById(stateRef.current.currentTrackId);
      const clamped = Math.max(0, Math.min(seconds, duration || tr.durationSec));
      if (audio) audio.currentTime = clamped;
      setCurrentTime(clamped);
      applyGainSmooth(clamped, false);
    },
    [applyGainSmooth, duration],
  );

  const setVolume = useCallback(
    (vol01: number) => {
      const clamped = Math.max(0, Math.min(1, Number.isFinite(vol01) ? vol01 : 0.78));
      setVolumeState(clamped);
      stateRef.current.volume = clamped;
      if (clamped > 0 && stateRef.current.muted) {
        setMutedState(false);
        stateRef.current.muted = false;
        if (canPersistPrefs()) {
          try { localStorage.setItem(KEY_MUTED, '0'); } catch {}
        }
      }
      if (canPersistPrefs()) {
        try { localStorage.setItem(KEY_VOL, String(clamped)); } catch {}
      }
      applyGainSmooth(audioRef.current?.currentTime || currentTime, true);
    },
    [applyGainSmooth, currentTime],
  );

  const toggleMute = useCallback(() => {
    const next = !stateRef.current.muted;
    setMutedState(next);
    stateRef.current.muted = next;
    if (canPersistPrefs()) {
      try { localStorage.setItem(KEY_MUTED, next ? '1' : '0'); } catch {}
    }
    applyGainSmooth(audioRef.current?.currentTime || currentTime, true);
  }, [applyGainSmooth, currentTime]);

  const setShuffle = useCallback((v: boolean) => {
    setShuffleState(v);
    if (canPersistPrefs()) {
      try { localStorage.setItem(KEY_SHUFFLE, v ? '1' : '0'); } catch {}
    }
  }, []);

  const cycleRepeat = useCallback(() => {
    setRepeatModeState((prev) => {
      const next: RepeatMode = prev === 'all' ? 'one' : prev === 'one' ? 'off' : 'all';
      if (canPersistPrefs()) {
        try { localStorage.setItem(KEY_REPEAT, next); } catch {}
      }
      return next;
    });
  }, []);

  const setDynamicCurveEnabled = useCallback(
    (v: boolean) => {
      setDynamicCurveEnabledState(v);
      stateRef.current.dynamicCurveEnabled = v;
      if (canPersistPrefs()) {
        try { localStorage.setItem(KEY_DYN, v ? '1' : '0'); } catch {}
      }
      applyGainSmooth(audioRef.current?.currentTime || currentTime, false);
    },
    [applyGainSmooth, currentTime],
  );

  const readAudioLevels = useCallback((): AudioLevels => {
    const analyser = analyserRef.current;
    const buf = freqBufRef.current;
    if (!analyser || !buf || !stateRef.current.isPlaying || stateRef.current.muted) {
      return ZERO_LEVELS;
    }
    analyser.getByteFrequencyData(buf);
    const len = buf.length || 1;
    let bassSum = 0;
    let midSum = 0;
    let trebleSum = 0;
    const bassEnd = Math.max(1, Math.floor(len * 0.14));
    const midEnd = Math.max(bassEnd + 1, Math.floor(len * 0.55));
    for (let i = 0; i < len; i++) {
      const val = buf[i] / 255;
      if (i < bassEnd) bassSum += val;
      else if (i < midEnd) midSum += val;
      else trebleSum += val;
    }
    const bass = bassSum / bassEnd;
    const mid = midSum / Math.max(1, midEnd - bassEnd);
    const treble = trebleSum / Math.max(1, len - midEnd);
    const overall = bass * 0.45 + mid * 0.35 + treble * 0.2;
    const bins = Array.from({ length: 32 }, (_, idx) => {
      const srcIdx = Math.min(len - 1, Math.floor((idx / 32) * len * 0.85));
      return buf[srcIdx] / 255;
    });
    return { bass, mid, treble, overall, bins };
  }, []);

  const { phaseLabel } = useMemo(
    () => describeTrackPhase(currentTrack, currentTime),
    [currentTrack, currentTime],
  );
  const dynamicMultiplier = useMemo(
    () => evaluateDynamicGain(currentTrack, currentTime, dynamicCurveEnabled),
    [currentTrack, currentTime, dynamicCurveEnabled],
  );
  const effectiveGain = useMemo(
    () => computeEffectiveGain(volume, muted, currentTrack, currentTime, dynamicCurveEnabled),
    [volume, muted, currentTrack, currentTime, dynamicCurveEnabled],
  );

  const value: MusicContextValue = {
    tracks: DRIVE_TRACKS,
    currentTrack,
    isPlaying,
    hasInteracted,
    miniDismissed,
    setMiniDismissed,
    currentTime,
    duration,
    volume,
    muted,
    shuffle,
    repeatMode,
    dynamicCurveEnabled,
    phaseLabel,
    dynamicMultiplier,
    effectiveGain,
    audioError,
    play,
    pause,
    togglePlay,
    selectTrack,
    nextTrack,
    prevTrack,
    seek,
    setVolume,
    toggleMute,
    setShuffle,
    cycleRepeat,
    setDynamicCurveEnabled,
    readAudioLevels,
  };

  return <MusicPlayerContext.Provider value={value}>{children}</MusicPlayerContext.Provider>;
}

export function useOptionalMusicPlayer(): MusicContextValue | null {
  return useContext(MusicPlayerContext);
}

export function useMusicPlayer(): MusicContextValue {
  const ctx = useContext(MusicPlayerContext);
  if (!ctx) throw new Error('useMusicPlayer must be used inside <MusicPlayerProvider>');
  return ctx;
}
