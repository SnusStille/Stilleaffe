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
  title: 'LABEL LAB — THE DRIVE',
  subtitle: 'No excuses. Just execution.',
  description:
    'Åtta originalkomponerade elektroniska instrumentaler skapade för fokus, momentum och starkare avslut — med intelligent dynamisk volymkurva som följer varje låts uppbyggnad och drop.',
  licenseNote: '100% originalkomponerad elektronisk instrumentalmusik skapad direkt för Label Lab.',
} as const;

/**
 * Exakta sektioner matchade mot de renderade MP3-filerna i public/audio/drive/*.mp3:
 * [0]=start, [1]=intro_end, [2]=drop1_start, [3]=drop1_end, [4]=breakdown_end, [5]=drop2_start, [6]=drop2_end, [7]=dur
 */
function buildStandardCurve(sections: [number, number, number, number, number, number, number, number], introGain = 0.54, peakGain = 1.0): DynamicCurveKeyframe[] {
  const [, introEnd, drop1Start, drop1End, breakEnd, drop2Start, drop2End, dur] = sections;
  const preDrop1 = Math.max(introEnd + 1, +(drop1Start - 1.5).toFixed(1));
  const preDrop2 = Math.max(breakEnd + 1, +(drop2Start - 1.5).toFixed(1));
  return [
    { timeSec: 0, gainMultiplier: introGain, phaseLabel: 'Lugn introduktion' },
    { timeSec: introEnd, gainMultiplier: 0.68, phaseLabel: 'Uppbyggnad' },
    { timeSec: preDrop1, gainMultiplier: 0.86, phaseLabel: 'Inför drop' },
    { timeSec: drop1Start, gainMultiplier: peakGain, phaseLabel: 'Drop' },
    { timeSec: drop1End, gainMultiplier: 0.96, phaseLabel: 'Full energi' },
    { timeSec: +(drop1End + 2.2).toFixed(1), gainMultiplier: 0.62, phaseLabel: 'Lugnare parti' },
    { timeSec: breakEnd, gainMultiplier: 0.7, phaseLabel: 'Andra uppbyggnaden' },
    { timeSec: preDrop2, gainMultiplier: 0.89, phaseLabel: 'Inför finaldrop' },
    { timeSec: drop2Start, gainMultiplier: peakGain, phaseLabel: 'Finaldrop' },
    { timeSec: drop2End, gainMultiplier: 0.95, phaseLabel: 'Klimax' },
    { timeSec: dur, gainMultiplier: 0.5, phaseLabel: 'Uttoning' },
  ];
}

export const DRIVE_TRACKS: readonly DriveTrack[] = [
  {
    id: 'lock-in',
    number: 1,
    title: 'LOCK IN',
    subtitle: 'Börjar mjukt, skalar bort brus och låser in fullt säljfokus.',
    genre: 'Deep Melodic Focus House',
    energyTag: 'Fokus',
    energyLevel: 68,
    bpm: 118,
    musicalKey: 'A-moll',
    durationSec: 122.0,
    audioSrc: '/audio/drive/01-lock-in.mp3',
    accentHex: '#55DDE0',
    quoteEnergyBias: 'calm',
    curve: buildStandardCurve([0, 16.3, 36.6, 61.0, 73.2, 89.5, 113.9, 122.0], 0.52, 0.96),
  },
  {
    id: 'no-limits',
    number: 2,
    title: 'NO LIMITS',
    subtitle: 'Svängig melodisk progressive house med ljus, expansiv framåtrörelse.',
    genre: 'Melodic Progressive House',
    energyTag: 'Melodisk House',
    energyLevel: 86,
    bpm: 126,
    musicalKey: 'F#-moll',
    durationSec: 129.5,
    audioSrc: '/audio/drive/02-no-limits.mp3',
    accentHex: '#38BDF8',
    quoteEnergyBias: 'build',
    curve: buildStandardCurve([0, 15.2, 38.1, 64.8, 80.0, 95.2, 121.9, 129.5], 0.54, 1.0),
  },
  {
    id: 'the-hunt',
    number: 3,
    title: 'THE HUNT',
    subtitle: 'Intensiv och drivande elektronisk puls för högt samtalstempo.',
    genre: 'Driving Electro House',
    energyTag: 'Hög energi',
    energyLevel: 91,
    bpm: 130,
    musicalKey: 'D-moll',
    durationSec: 125.5,
    audioSrc: '/audio/drive/03-the-hunt.mp3',
    accentHex: '#78F0ED',
    quoteEnergyBias: 'peak',
    curve: buildStandardCurve([0, 14.8, 33.2, 59.1, 73.8, 88.6, 118.2, 125.5], 0.56, 1.0),
  },
  {
    id: 'grey-zone',
    number: 4,
    title: 'GREY ZONE',
    subtitle: 'Skandinavisk festival-energi med breda ackord och kraftfull uppbyggnad.',
    genre: 'Progressive Festival House',
    energyTag: 'Melodisk House',
    energyLevel: 89,
    bpm: 128,
    musicalKey: 'E-moll',
    durationSec: 135.0,
    audioSrc: '/audio/drive/04-grey-zone.mp3',
    accentHex: '#60A5FA',
    quoteEnergyBias: 'build',
    curve: buildStandardCurve([0, 15.0, 37.5, 67.5, 82.5, 97.5, 127.5, 135.0], 0.52, 1.0),
  },
  {
    id: 'beast-mode',
    number: 5,
    title: 'BEAST MODE',
    subtitle: 'Tryhard-tempo från första minuten. Max tryck när du jagar nästa avslut.',
    genre: 'Peak Energy Electronic',
    energyTag: 'Tryhard',
    energyLevel: 96,
    bpm: 134,
    musicalKey: 'C#-moll',
    durationSec: 121.8,
    audioSrc: '/audio/drive/05-beast-mode.mp3',
    accentHex: '#55DDE0',
    quoteEnergyBias: 'peak',
    curve: buildStandardCurve([0, 10.7, 28.7, 53.7, 68.1, 86.0, 114.6, 121.8], 0.62, 1.0),
  },
  {
    id: 'one-more-deal',
    number: 6,
    title: 'ONE MORE DEAL',
    subtitle: 'Lekfull, självsäker groove med studsande bas och lättsam vinnarkänsla.',
    genre: 'Funky Bounce House',
    energyTag: 'Lekfull',
    energyLevel: 79,
    bpm: 124,
    musicalKey: 'G-dur',
    durationSec: 123.9,
    audioSrc: '/audio/drive/06-one-more-deal.mp3',
    accentHex: '#93C5FD',
    quoteEnergyBias: 'playful',
    curve: buildStandardCurve([0, 15.5, 34.8, 61.9, 73.5, 89.0, 116.1, 123.9], 0.58, 0.98),
  },
  {
    id: 'afterburner',
    number: 7,
    title: 'AFTERBURNER',
    subtitle: 'Cinematic electronic med stora svep, andningspaus och tungt efterbrännardrop.',
    genre: 'Cinematic Electronic',
    energyTag: 'Cinematic',
    energyLevel: 93,
    bpm: 128,
    musicalKey: 'G-moll',
    durationSec: 135.0,
    audioSrc: '/audio/drive/07-afterburner.mp3',
    accentHex: '#38BDF8',
    quoteEnergyBias: 'peak',
    curve: buildStandardCurve([0, 15.0, 41.2, 67.5, 82.5, 101.2, 127.5, 135.0], 0.5, 1.0),
  },
  {
    id: 'unstoppable',
    number: 8,
    title: 'UNSTOPPABLE',
    subtitle: 'Avslutande anthem som lyfter självförtroendet inför sista passet.',
    genre: 'Closing Anthem House',
    energyTag: 'Melodisk House',
    energyLevel: 94,
    bpm: 126,
    musicalKey: 'C-dur',
    durationSec: 141.0,
    audioSrc: '/audio/drive/08-unstoppable.mp3',
    accentHex: '#78F0ED',
    quoteEnergyBias: 'peak',
    curve: buildStandardCurve([0, 15.2, 38.1, 68.6, 83.8, 102.9, 133.3, 141.0], 0.53, 1.0),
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
