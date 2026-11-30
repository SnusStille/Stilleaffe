import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  computeEffectiveGain,
  describeTrackPhase,
  DRIVE_ALBUM,
  DRIVE_TRACKS,
  evaluateDynamicGain,
  formatAudioTime,
} from '@/lib/drive-album';

describe('LABEL LAB — THE DRIVE album & intelligent dynamic volume curve', () => {
  it('defines 8 distinct tracks with existing non-empty MP3 audio files in public/audio/drive', () => {
    expect(DRIVE_ALBUM.title).toBe('LABEL LAB — THE DRIVE');
    expect(DRIVE_ALBUM.subtitle).toBe('No excuses. Just execution.');
    expect(DRIVE_TRACKS).toHaveLength(8);

    const expectedTitles = [
      'LOCK IN',
      'NO LIMITS',
      'THE HUNT',
      'GREY ZONE',
      'BEAST MODE',
      'ONE MORE DEAL',
      'AFTERBURNER',
      'UNSTOPPABLE',
    ];
    expect(DRIVE_TRACKS.map((t) => t.title)).toEqual(expectedTitles);

    for (const track of DRIVE_TRACKS) {
      expect(track.audioSrc).toMatch(/^\/audio\/drive\/0[1-8]-[a-z-]+\.mp3$/);
      const diskPath = join(process.cwd(), 'public', track.audioSrc.replace(/^\//, ''));
      expect(existsSync(diskPath)).toBe(true);
      const stat = statSync(diskPath);
      expect(stat.size).toBeGreaterThan(500_000);
      expect(track.bpm).toBeGreaterThanOrEqual(115);
      expect(track.durationSec).toBeGreaterThanOrEqual(110);
      expect(track.curve.length).toBeGreaterThanOrEqual(8);
    }
  });

  it('ramps smoothly from calm intro up into drops and back down in breakdowns', () => {
    const track = DRIVE_TRACKS[1]; // NO LIMITS
    const gIntro = evaluateDynamicGain(track, 0, true);
    const gBuild = evaluateDynamicGain(track, 24, true);
    const gDrop = evaluateDynamicGain(track, 42, true);
    const gBreak = evaluateDynamicGain(track, 72, true);
    const gOutro = evaluateDynamicGain(track, track.durationSec, true);

    expect(gIntro).toBeLessThan(0.65);
    expect(gBuild).toBeGreaterThan(gIntro);
    expect(gDrop).toBeGreaterThan(gBuild);
    expect(gDrop).toBeLessThanOrEqual(1.0);
    expect(gBreak).toBeLessThan(gDrop);
    expect(gOutro).toBeLessThan(gDrop);

    // Turning dynamic curve off returns uniform 1.0 across entire track
    expect(evaluateDynamicGain(track, 0, false)).toBe(1.0);
    expect(evaluateDynamicGain(track, 42, false)).toBe(1.0);
    expect(evaluateDynamicGain(track, 72, false)).toBe(1.0);
  });

  it('always respects user manual volume ceiling and persistent mute', () => {
    const track = DRIVE_TRACKS[0];
    for (const userVol of [0, 0.25, 0.5, 0.78, 1.0]) {
      for (let t = 0; t <= track.durationSec; t += 10) {
        const eff = computeEffectiveGain(userVol, false, track, t, true);
        expect(eff).toBeLessThanOrEqual(userVol + 1e-9);
        expect(eff).toBeGreaterThanOrEqual(0);
        expect(eff).toBeLessThanOrEqual(1.0);
        expect(computeEffectiveGain(userVol, true, track, t, true)).toBe(0);
      }
    }
  });

  it('describes live track phases and formats audio timestamps cleanly', () => {
    const track = DRIVE_TRACKS[3]; // GREY ZONE
    expect(describeTrackPhase(track, 2).phaseLabel).toContain('introduktion');
    expect(describeTrackPhase(track, 40).phaseLabel).toContain('Drop');
    expect(formatAudioTime(0)).toBe('0:00');
    expect(formatAudioTime(135)).toBe('2:15');
  });
});
