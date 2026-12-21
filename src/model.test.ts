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
describe('scene ordering and audio selection', () => {
  it('draws bottom layers first and ignores hidden or muted sources appropriately', async () => {
    const {sceneAt,initialTracks} = await import('./model');
    const media = [
      {id:'m1',name:'base',type:'video' as const,duration:20,url:'',file:new File([],'base')},
      {id:'m2',name:'overlay',type:'image' as const,duration:5,url:'',file:new File([],'overlay')},
      {id:'m3',name:'sound',type:'audio' as const,duration:20,url:'',file:new File([],'sound')}
    ];
    const clips = [
      {...sample,id:'base',trackId:'v2',start:0},
      {...sample,id:'overlay',mediaId:'m2',trackId:'v1',start:0,inPoint:0,duration:5},
      {...sample,id:'sound',mediaId:'m3',trackId:'a1',start:0,muted:true}
    ];
    const scene = sceneAt(clips,initialTracks,media,2);
    expect(scene.visual.map(l=>l.clip.id)).toEqual(['base','overlay']);
    expect(scene.audible.map(l=>l.clip.id)).toEqual(['base']);
    expect(scene.visual[0].sourceTime).toBe(4);
    expect(sceneAt(clips,initialTracks.map(t=>({...t,hidden:t.id==='v2'})),media,2).visual.map(l=>l.clip.id)).toEqual(['overlay']);
  });
});
