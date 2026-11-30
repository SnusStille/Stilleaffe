export type EnergyTag = 'Fokus' | 'Melodisk House' | 'Hög energi' | 'Tryhard' | 'Lekfull' | 'Cinematic';

export type DynamicCurveKeyframe = {
  timeSec: number;
  /** Relative energy multiplier inside [0.35, 1.0]. Always scales strictly within user manual volume. */
  gainMultiplier: number;
  phaseLabel: string;
};

export type DriveTrack = {
  id: string;
  number: number;
  title: string;
  subtitle: string;
  genre: string;
  energyTag: EnergyTag;
  energyLevel: number; // 1-100
  bpm: number;
  musicalKey: string;
  durationSec: number;
  audioSrc: string;
  accentHex: string;
  quoteEnergyBias: 'calm' | 'build' | 'peak' | 'playful';
  curve: DynamicCurveKeyframe[];
};

export const DRIVE_ALBUM = {
  title: 'CLASSIC HOUSE SESSIONS',
  subtitle: 'No excuses. Just execution.',
  description:
    'Fem klassiska house-instrumentaler med 909-trummor, pumpande bas och dynamisk volymkurva.',
  licenseNote: 'Klassisk house med MIT/CC-BY-studioljud (Detroit 909 & Tone.js Instruments).',
} as const;

/**
 * Exakta sektioner matchade mot de renderade MP3-filerna i public/audio/drive/*.mp3:
 * [0]=start, [1]=intro_end, [2]=drop1_start, [3]=drop1_end, [4]=breakdown_end, [5]=drop2_start, [6]=drop2_end, [7]=dur
 */
function buildStandardCurve(sections: [number, number, number, number, number, number, number, number], introGain = 0.56, peakGain = 1.0): DynamicCurveKeyframe[] {
  const [, introEnd, drop1Start, drop1End, breakEnd, drop2Start, drop2End, dur] = sections;
  const preDrop1 = Math.max(introEnd + 1, +(drop1Start - 1.5).toFixed(1));
  const preDrop2 = Math.max(breakEnd + 1, +(drop2Start - 1.5).toFixed(1));
  return [
    { timeSec: 0, gainMultiplier: introGain, phaseLabel: 'Beat-intro' },
    { timeSec: introEnd, gainMultiplier: 0.72, phaseLabel: 'Uppbyggnad' },
    { timeSec: preDrop1, gainMultiplier: 0.88, phaseLabel: 'Inför drop' },
    { timeSec: drop1Start, gainMultiplier: peakGain, phaseLabel: 'Drop' },
    { timeSec: drop1End, gainMultiplier: 0.96, phaseLabel: 'Full energi' },
    { timeSec: +(drop1End + 2.2).toFixed(1), gainMultiplier: 0.64, phaseLabel: 'Lugnare parti' },
    { timeSec: breakEnd, gainMultiplier: 0.74, phaseLabel: 'Andra uppbyggnaden' },
    { timeSec: preDrop2, gainMultiplier: 0.9, phaseLabel: 'Inför finaldrop' },
    { timeSec: drop2Start, gainMultiplier: peakGain, phaseLabel: 'Finaldrop' },
    { timeSec: drop2End, gainMultiplier: 0.95, phaseLabel: 'Klimax' },
    { timeSec: dur, gainMultiplier: 0.52, phaseLabel: 'Uttoning' },
  ];
}

export const DRIVE_TRACKS: readonly DriveTrack[] = [
  {
    id: 'chicago-nights',
    number: 1,
    title: 'CHICAGO NIGHTS',
    subtitle: 'Klassisk 90-tals piano house med 909-trummor, orgelbas och pumpande ackord.',
    genre: '90s Classic Piano House',
    energyTag: 'Melodisk House',
    energyLevel: 86,
    bpm: 122,
    musicalKey: 'F-moll',
    durationSec: 133.8,
    audioSrc: '/audio/drive/01-chicago-nights.mp3',
    accentHex: '#55DDE0',
    quoteEnergyBias: 'build',
    curve: buildStandardCurve([0.0, 15.7, 31.5, 63.0, 78.7, 94.4, 125.9, 133.8], 0.56, 1.0),
  },
  {
    id: 'riviera-funk',
    number: 2,
    title: 'RIVIERA FUNK',
    subtitle: 'French filter house med funkig elbas, gitarrchops och svepande discofilter.',
    genre: 'French Filter House',
    energyTag: 'Lekfull',
    energyLevel: 88,
    bpm: 124,
    musicalKey: 'A-moll',
    durationSec: 131.6,
    audioSrc: '/audio/drive/02-riviera-funk.mp3',
    accentHex: '#38BDF8',
    quoteEnergyBias: 'playful',
    curve: buildStandardCurve([0.0, 15.5, 31.0, 61.9, 77.4, 92.9, 123.9, 131.6], 0.56, 1.0),
  },
  {
    id: 'afterhours-deep',
    number: 3,
    title: 'AFTERHOURS DEEP',
    subtitle: 'Varm klassisk deep house med djup subbas, orgelackord och mjuk saxofonkrydda.',
    genre: 'Classic Deep House',
    energyTag: 'Fokus',
    energyLevel: 74,
    bpm: 120,
    musicalKey: 'D-moll',
    durationSec: 136.0,
    audioSrc: '/audio/drive/03-afterhours-deep.mp3',
    accentHex: '#78F0ED',
    quoteEnergyBias: 'calm',
    curve: buildStandardCurve([0.0, 16.0, 32.0, 64.0, 80.0, 96.0, 128.0, 136.0], 0.54, 0.96),
  },
  {
    id: 'jackin-groove',
    number: 4,
    title: 'JACKIN GROOVE',
    subtitle: 'Tajt Chicago jackin house med svängig 909-percussion och stötig orgelbas.',
    genre: 'Chicago Jackin House',
    energyTag: 'Hög energi',
    energyLevel: 93,
    bpm: 126,
    musicalKey: 'G-moll',
    durationSec: 129.5,
    audioSrc: '/audio/drive/04-jackin-groove.mp3',
    accentHex: '#60A5FA',
    quoteEnergyBias: 'peak',
    curve: buildStandardCurve([0.0, 15.2, 30.5, 61.0, 76.2, 91.4, 121.9, 129.5], 0.58, 1.0),
  },
  {
    id: 'sunrise-terrace',
    number: 5,
    title: 'SUNRISE TERRACE',
    subtitle: 'Upplyftande klassisk soulful house med piano, orgel och varm sommarenergi.',
    genre: 'Soulful Classic House',
    energyTag: 'Melodisk House',
    energyLevel: 90,
    bpm: 125,
    musicalKey: 'C-dur',
    durationSec: 130.6,
    audioSrc: '/audio/drive/05-sunrise-terrace.mp3',
    accentHex: '#55DDE0',
    quoteEnergyBias: 'build',
    curve: buildStandardCurve([0.0, 15.4, 30.7, 61.4, 76.8, 92.2, 122.9, 130.6], 0.56, 1.0),
  },
];

export function getTrackById(id: string | null | undefined): DriveTrack {
  return DRIVE_TRACKS.find((t) => t.id === id) || DRIVE_TRACKS[0];
}

/**
 * Beräknar den mjuka dynamiska volymmultiplikatorn [0.35, 1.0] vid en given tidpunkt.
 * Vid dynamicEnabled === false returneras alltid 1.0 (helt jämn volym).
 */
export function evaluateDynamicGain(track: DriveTrack, timeSec: number, dynamicEnabled = true): number {
  if (!dynamicEnabled || !track.curve.length) return 1.0;
  const t = Math.max(0, Math.min(timeSec, track.durationSec));
  const pts = track.curve;
  if (t <= pts[0].timeSec) return clampGain(pts[0].gainMultiplier);
  if (t >= pts[pts.length - 1].timeSec) return clampGain(pts[pts.length - 1].gainMultiplier);

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (t >= a.timeSec && t <= b.timeSec) {
      const span = Math.max(0.001, b.timeSec - a.timeSec);
      const frac = (t - a.timeSec) / span;
      // Smoothstep easing för extra mjuka övergångar utan plötsliga volymhopp
      const eased = frac * frac * (3 - 2 * frac);
      return clampGain(a.gainMultiplier + (b.gainMultiplier - a.gainMultiplier) * eased);
    }
  }
  return 1.0;
}

function clampGain(v: number): number {
  if (!Number.isFinite(v)) return 1.0;
  return Math.max(0.35, Math.min(1.0, v));
}

/**
 * Slutlig säker gain: användarens manuella volymreglage (0..1) har ALLTID sista ordet.
 * Den dynamiska volymkurvan arbetar strikt inom användarens valda volymnivå — aldrig ovanför.
 */
export function computeEffectiveGain(
  manualVolume01: number,
  muted: boolean,
  track: DriveTrack,
  timeSec: number,
  dynamicEnabled: boolean,
): number {
  if (muted) return 0;
  const clampedUser = Math.max(0, Math.min(1, Number.isFinite(manualVolume01) ? manualVolume01 : 0.78));
  const dyn = evaluateDynamicGain(track, timeSec, dynamicEnabled);
  return Math.max(0, Math.min(clampedUser, clampedUser * dyn));
}

export function describeTrackPhase(
  track: DriveTrack,
  timeSec: number,
): { phaseLabel: string; energy: number } {
  const t = Math.max(0, Math.min(timeSec, track.durationSec));
  const pts = track.curve;
  let activeLabel = pts[0]?.phaseLabel || 'Introduktion';
  for (let i = 0; i < pts.length; i++) {
    if (t >= pts[i].timeSec) activeLabel = pts[i].phaseLabel;
    else break;
  }
  return {
    phaseLabel: activeLabel,
    energy: evaluateDynamicGain(track, t, true),
  };
}

export function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
