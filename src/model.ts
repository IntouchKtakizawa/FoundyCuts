export type MediaType = 'video' | 'audio' | 'image';
export type TrackType = 'video' | 'audio';
export type Transform = { x: number; y: number; scale: number; rotation: number; opacity: number };
export type Keyframe = Transform & { time: number };
export type Clip = {
  id: string; mediaId: string; trackId: string; start: number; inPoint: number; duration: number; name: string; muted?: boolean; opacity?: number; volume?: number; x?: number; y?: number; scale?: number; rotation?: number; brightness?: number; contrast?: number; saturation?: number; fadeIn?: number; fadeOut?: number; keyframes?: Keyframe[];
};
export type MediaItem = { id: string; name: string; type: MediaType; duration: number; url: string; file: File };
export type Track = { id: string; name: string; type: TrackType; muted: boolean; hidden: boolean };
export type ProjectDocument = { version: 1; title: string; fps: number; width: number; height: number; tracks: Track[]; clips: Clip[]; media: Array<Pick<MediaItem, 'id' | 'name' | 'type' | 'duration'>> };
export const initialTracks: Track[] = [
  { id: 'v1', name: 'Video 1', type: 'video', muted: false, hidden: false },
  { id: 'v2', name: 'Video 2', type: 'video', muted: false, hidden: false },
  { id: 'a1', name: 'Audio 1', type: 'audio', muted: false, hidden: false },
  { id: 'a2', name: 'Audio 2', type: 'audio', muted: false, hidden: false },
];
export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
export const endOf = (clip: Clip) => clip.start + clip.duration;
export const projectDuration = (clips: Clip[]) => clips.reduce((end, clip) => Math.max(end, endOf(clip)), 0);
export const activeClips = (clips: Clip[], trackId: string, time: number) => clips.filter(c => c.trackId === trackId && c.start <= time && endOf(c) > time);
export function splitClip(clip: Clip, time: number): [Clip, Clip] | null {
  const offset = time - clip.start;
  if (offset <= 0.02 || offset >= clip.duration - 0.02) return null;
  return [{ ...clip, duration: offset, fadeOut: 0 }, { ...clip, id: crypto.randomUUID(), start: time, inPoint: clip.inPoint + offset, duration: clip.duration - offset, fadeIn: 0 }];
}
export function snapTime(value: number, candidates: number[], tolerance: number) {
  const target = candidates.reduce((closest, point) => Math.abs(point - value) < Math.abs(closest - value) ? point : closest, Infinity);
  return Math.abs(target - value) <= tolerance ? target : value;
}
export function formatTime(seconds: number, fps = 30) {
  const frames = Math.max(0, Math.round(seconds * fps));
  const hh = Math.floor(frames / (fps * 3600)), mm = Math.floor(frames / (fps * 60)) % 60, ss = Math.floor(frames / fps) % 60, ff = frames % fps;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}:${String(ff).padStart(2, '0')}`;
}
/** The first video track is the top layer. Later clips on a track cover earlier ones. */
export function sceneAt(clips: Clip[], tracks: Track[], media: MediaItem[], time: number) {
  const assets = new Map(media.map(item => [item.id, item]));
  const active = [...tracks].reverse().filter(track => !track.hidden).flatMap(track =>
    activeClips(clips, track.id, time)
      .sort((a, b) => a.start - b.start)
      .flatMap(clip => {
        const item = assets.get(clip.mediaId);
        return item ? [{clip, track, item, sourceTime: clip.inPoint + time - clip.start}] : [];
      }));
  return {
    visual: active.filter(layer => layer.track.type === 'video' && layer.item.type !== 'audio'),
    audible: active.filter(layer => layer.item.type !== 'image' && !layer.track.muted && !layer.clip.muted)
  };
}
export const clipOpacity = (clip: Clip) => clamp(clip.opacity ?? 1, 0, 1);
export const clipVolume = (clip: Clip) => clamp(clip.volume ?? 1, 0, 1);

export const transformLimits = {x: [-100,100], y: [-100,100], scale: [.1,5], rotation: [-360,360], opacity: [0,1]} as const;
export const transformKeys = Object.keys(transformLimits) as Array<keyof Transform>;
export function baseTransform(clip: Clip): Transform {
  return {x:clip.x??0,y:clip.y??0,scale:clip.scale??1,rotation:clip.rotation??0,opacity:clipOpacity(clip)};
}
export function transformAt(clip: Clip, sourceTime: number): Transform {
  const frames = clip.keyframes ?? [];
  if (!frames.length) return baseTransform(clip);
  const first = frames[0], last = frames[frames.length-1];
  if (sourceTime <= first.time) return first;
  if (sourceTime >= last.time) return last;
  const i = frames.findIndex(frame=>frame.time>=sourceTime);
  const a=frames[i-1], b=frames[i], t=(sourceTime-a.time)/(b.time-a.time);
  const result = baseTransform(clip);
  for(const key of transformKeys) result[key]=a[key]+(b[key]-a[key])*t;
  return result;
}
export function upsertKeyframe(clip: Clip, sourceTime: number, changes: Partial<Transform> = {}): Keyframe[] {
  const time = Math.max(0, Math.round(sourceTime * 30)/30);
  const frame = {...transformAt(clip,time),...changes,time};
  for(const key of transformKeys) frame[key]=clamp(frame[key],transformLimits[key][0],transformLimits[key][1]);
  return [...(clip.keyframes??[]).filter(other=>Math.abs(other.time-time)>.001),frame].sort((a,b)=>a.time-b.time);
}
export function fadeAt(clip: Clip, sourceTime: number) {
  const local=sourceTime-clip.inPoint, remaining=clip.duration-local;
  return Math.min(clip.fadeIn?clamp(local/clip.fadeIn,0,1):1,clip.fadeOut?clamp(remaining/clip.fadeOut,0,1):1);
}
export function visualAt(clip: Clip, sourceTime: number) {
  const transform=transformAt(clip, sourceTime);
  return {...transform, opacity:transform.opacity*fadeAt(clip,sourceTime),
    filter: `brightness(${clip.brightness??1}) contrast(${clip.contrast??1}) saturate(${clip.saturation??1})`};
}
export function gainAt(clip: Clip, sourceTime: number) {return clipVolume(clip)*fadeAt(clip,sourceTime);}
