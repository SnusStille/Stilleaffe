import { existsSync, readFileSync, statSync } from 'node:fs';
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

describe('Classic House Sessions playlist & intelligent dynamic volume curve', () => {
  it('defines 5 distinct classic house tracks with existing non-empty MP3 audio files in public/audio/drive', () => {
    expect(DRIVE_ALBUM.title).toBe('CLASSIC HOUSE SESSIONS');
    expect(DRIVE_TRACKS).toHaveLength(5);

    const expectedTitles = [
      'CHICAGO NIGHTS',
      'RIVIERA FUNK',
      'AFTERHOURS DEEP',
      'JACKIN GROOVE',
      'SUNRISE TERRACE',
    ];
    expect(DRIVE_TRACKS.map((t) => t.title)).toEqual(expectedTitles);

    for (const track of DRIVE_TRACKS) {
      expect(track.audioSrc).toMatch(/^\/audio\/drive\/0[1-5]-[a-z-]+\.mp3$/);
      const diskPath = join(process.cwd(), 'public', track.audioSrc.replace(/^\//, ''));
      expect(existsSync(diskPath)).toBe(true);
      const stat = statSync(diskPath);
      expect(stat.size).toBeGreaterThan(2_000_000);
      // Verify real MPEG-1 Layer III frame sync header (0xFF 0xFB)
      const head = readFileSync(diskPath).subarray(0, 2);
      expect(head[0]).toBe(0xff);
      expect(head[1] & 0xe0).toBe(0xe0);
      expect(track.bpm).toBeGreaterThanOrEqual(118);
      expect(track.durationSec).toBeGreaterThanOrEqual(120);
      expect(track.curve.length).toBeGreaterThanOrEqual(8);
    }
  });

  it('ramps smoothly from beat-intro up into drops and back down in breakdowns', () => {
    const track = DRIVE_TRACKS[1]; // RIVIERA FUNK
    const gIntro = evaluateDynamicGain(track, 0, true);
    const gBuild = evaluateDynamicGain(track, 22, true);
    const gDrop = evaluateDynamicGain(track, 40, true);
    const gBreak = evaluateDynamicGain(track, 70, true);
    const gOutro = evaluateDynamicGain(track, track.durationSec, true);

    expect(gIntro).toBeLessThan(0.65);
    expect(gBuild).toBeGreaterThan(gIntro);
    expect(gDrop).toBeGreaterThan(gBuild);
    expect(gDrop).toBeLessThanOrEqual(1.0);
    expect(gBreak).toBeLessThan(gDrop);
    expect(gOutro).toBeLessThan(gDrop);

    expect(evaluateDynamicGain(track, 0, false)).toBe(1.0);
    expect(evaluateDynamicGain(track, 40, false)).toBe(1.0);
    expect(evaluateDynamicGain(track, 70, false)).toBe(1.0);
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
    const track = DRIVE_TRACKS[0]; // CHICAGO NIGHTS
    expect(describeTrackPhase(track, 2).phaseLabel).toContain('Beat-intro');
    expect(describeTrackPhase(track, 36).phaseLabel).toContain('Drop');
    expect(formatAudioTime(0)).toBe('0:00');
    expect(formatAudioTime(135)).toBe('2:15');
  });
});
