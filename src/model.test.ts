import { describe, expect, it } from 'vitest';
import { activeClips, formatTime, projectDuration, snapTime, splitClip, type Clip } from './model';
const sample: Clip = { id: 'test', mediaId: 'm1', trackId: 'v1', start: 4, inPoint: 2, duration: 10, name: 'test.mp4' };
describe('timeline mathematics', () => {
  it('splits non-destructively and preserves media time', () => {
    const result = splitClip(sample, 8)!;
    expect(result[0].duration).toBe(4);
    expect(result[1]).toMatchObject({ start: 8, inPoint: 6, duration: 6 });
  });
  it('rejects boundaries', () => expect(splitClip(sample, 4)).toBeNull());
  it('finds the project duration', () => expect(projectDuration([sample])).toBe(14));
  it('finds clips active on a track', () => expect(activeClips([sample], 'v1', 5)).toHaveLength(1));
  it('snaps within tolerance only', () => {
    expect(snapTime(4.9, [5, 10], .2)).toBe(5);
    expect(snapTime(4, [5, 10], .2)).toBe(4);
  });
  it('formats SMPTE-like time', () => expect(formatTime(61.5, 30)).toBe('00:01:01:15'));
});