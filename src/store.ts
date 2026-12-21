import { create } from 'zustand';
import { clamp, endOf, initialTracks, projectDuration, snapTime, splitClip, upsertKeyframe, transformLimits, transformKeys, type Transform, type TrackType, type Clip, type MediaItem, type ProjectDocument, type Track } from './model';
type Snapshot = { clips: Clip[]; tracks: Track[] };
type State = {
  title: string; media: MediaItem[]; clips: Clip[]; tracks: Track[]; currentTime: number; playing: boolean; selectedClipId: string | null; zoom: number; history: Snapshot[]; future: Snapshot[];
  addMedia: (item: MediaItem) => void; addClip: (mediaId: string, trackId?: string, start?: number) => void;
  setTime: (time: number) => void; setPlaying: (playing: boolean) => void; setSelected: (id: string | null) => void;
  setZoom: (zoom: number) => void; setTitle: (title: string) => void; updateClip: (id: string, changes: Partial<Clip>, snap?: boolean) => void;
  duplicateSelected: () => void; rippleDelete: () => void; addTrack: (type: TrackType) => void; setTransform: (id:string, changes:Partial<Transform>) => void; addKeyframe: (id:string) => void; clearKeyframes: (id:string) => void; removeSelected: () => void; splitSelected: () => void; toggleTrack: (id: string, property: 'muted' | 'hidden') => void;
  undo: () => void; redo: () => void; document: () => ProjectDocument; reset: () => void; restore: (doc: ProjectDocument, media: MediaItem[]) => void;
};
function saveChange(state: State, clips: Clip[], tracks = state.tracks): Partial<State> {
  return { clips, tracks, history: [...state.history.slice(-49), { clips: state.clips, tracks: state.tracks }], future: [] };
}
export const useEditor = create<State>((set, get) => ({
  title: 'Untitled Project', media: [], clips: [], tracks: initialTracks, currentTime: 0,
  playing: false, selectedClipId: null, zoom: 64, history: [], future: [],
  addMedia: (item) => set(s => ({ media: [...s.media, item] })),
  addClip: (mediaId, trackId, start) => set(s => {
    const media = s.media.find(m => m.id === mediaId);
    if (!media) return s;
    const targetTrack = trackId ?? (media.type === 'audio' ? 'a1' : 'v1');
    const track = s.tracks.find(t => t.id === targetTrack);
    if (!track || (media.type === 'audio' ? track.type !== 'audio' : track.type !== 'video')) return s;
    const duration = Math.min(86400, media.type === 'image' ? 5 : Math.max(.1, media.duration));
    const clip: Clip = { id: crypto.randomUUID(), mediaId, trackId: targetTrack, name: media.name, start: clamp(start ?? projectDuration(s.clips.filter(c => c.trackId === targetTrack)),0,86400-duration), inPoint: 0, duration };
    return { ...saveChange(s, [...s.clips, clip]), selectedClipId: clip.id };
  }),
  setTime: time => set(s => ({ currentTime: clamp(Number.isFinite(time) ? time : 0, 0, projectDuration(s.clips)) })),
  setPlaying: playing => set(s => ({ playing: playing && s.clips.length > 0, currentTime: playing && s.currentTime >= projectDuration(s.clips) ? 0 : s.currentTime })),
  setSelected: selectedClipId => set({ selectedClipId }),
  setZoom: zoom => set({ zoom: clamp(zoom, 24, 240) }),
  setTitle: title => set({ title }),
  updateClip: (id, changes, shouldSnap = false) => set(s => {
    const clip = s.clips.find(c => c.id === id);
    if (!clip) return s;
    const otherClips = s.clips.filter(c => c.id !== id);
    const candidates = [0, ...otherClips.flatMap(c => [c.start, endOf(c)])];
    if (Object.values(changes).some(value => typeof value === 'number' && !Number.isFinite(value))) return s;
    const startValue = clamp(changes.start ?? clip.start, 0, 86400 - .1);
    const start = shouldSnap ? snapTime(startValue, candidates, 10 / s.zoom) : startValue;
    const target = s.tracks.find(t=>t.id===(changes.trackId??clip.trackId));
    const asset = s.media.find(m=>m.id===clip.mediaId);
    if(!target || !asset || (asset.type==='audio'?target.type!=='audio':target.type!=='video'))return s;
    const next = { ...clip, ...changes, start, duration: Math.max(.1, changes.duration ?? clip.duration), inPoint: Math.max(0, changes.inPoint ?? clip.inPoint) };
    const media = s.media.find(m => m.id === clip.mediaId);
    if (media && media.type !== 'image') {
      next.inPoint = Math.min(next.inPoint, Math.max(0, media.duration - .1));
      next.duration = Math.min(next.duration, Math.max(.1, media.duration - next.inPoint));
    }
    next.start=clamp(next.start,0,86400-.1);
    next.duration=Math.min(next.duration,86400-next.start);
    for(const key of transformKeys) if(next[key]!==undefined) next[key]=clamp(next[key]!,transformLimits[key][0],transformLimits[key][1]);
    for(const key of ['brightness','contrast','saturation'] as const) if(next[key]!==undefined) next[key]=clamp(next[key]!,0,2);
    for(const key of ['fadeIn','fadeOut'] as const) if(next[key]!==undefined) next[key]=clamp(next[key]!,0,next.duration);
    if (next.volume !== undefined) next.volume = clamp(next.volume, 0, 1);
    return saveChange(s, s.clips.map(c => c.id === id ? next : c));
  }),
  addTrack: type => set(s=>{
    if(s.tracks.length>=16)return s;
    const n=s.tracks.filter(t=>t.type===type).length+1;
    const track={id:crypto.randomUUID(),name:(type==='video'?'Video ':'Audio ')+n,type,muted:false,hidden:false};
    const tracks=type==='video'?[track,...s.tracks]:[...s.tracks,track];
    return saveChange(s,s.clips,tracks);
  }),
  duplicateSelected: () => set(s=>{
    const clip=s.clips.find(c=>c.id===s.selectedClipId);if(!clip)return s;
    const copy={...clip,id:crypto.randomUUID(),start:endOf(clip)};
    if(endOf(copy)>86400)return s;
    return {...saveChange(s,[...s.clips,copy]),selectedClipId:copy.id};
  }),
  rippleDelete: () => set(s=>{
    const clip=s.clips.find(c=>c.id===s.selectedClipId);if(!clip)return s;
    const rest=s.clips.filter(c=>c.id!==clip.id).map(c=>c.trackId===clip.trackId&&c.start>=endOf(clip)?{...c,start:c.start-clip.duration}:c);
    return {...saveChange(s,rest),selectedClipId:null};
  }),
  setTransform: (id,changes)=>{
    const s=get(), clip=s.clips.find(c=>c.id===id);if(!clip)return;
    if(clip.keyframes?.length){
      const source=clip.inPoint+clamp(s.currentTime-clip.start,0,clip.duration);
      s.updateClip(id,{keyframes:upsertKeyframe(clip,source,changes)});
    }else s.updateClip(id,changes);
  },
  addKeyframe: id=>{
    const s=get(),clip=s.clips.find(c=>c.id===id);if(!clip)return;
    const source=clip.inPoint+clamp(s.currentTime-clip.start,0,clip.duration);
    s.updateClip(id,{keyframes:upsertKeyframe(clip,source)});
  },
  clearKeyframes: id=>get().updateClip(id,{keyframes:[]}),
  removeSelected: () => set(s => s.selectedClipId ? { ...saveChange(s, s.clips.filter(c => c.id !== s.selectedClipId)), selectedClipId: null } : s),
  splitSelected: () => set(s => {
    if (!s.selectedClipId) return s;
    const clip = s.clips.find(c => c.id === s.selectedClipId);
    if (!clip) return s;
    const result = splitClip(clip, s.currentTime);
    if (!result) return s;
    return { ...saveChange(s, [...s.clips.filter(c => c.id !== clip.id), ...result]), selectedClipId: result[1].id };
  }),
  toggleTrack: (id, property) => set(s => saveChange(s, s.clips, s.tracks.map(t => t.id === id ? { ...t, [property]: !t[property] } : t))),
  undo: () => set(s => {
    const previous = s.history.at(-1); if (!previous) return s;
    return { ...previous, selectedClipId: null, history: s.history.slice(0, -1), future: [...s.future, { clips: s.clips, tracks: s.tracks }] };
  }),
  redo: () => set(s => {
    const next = s.future.at(-1); if (!next) return s;
    return { ...next, selectedClipId: null, future: s.future.slice(0, -1), history: [...s.history, { clips: s.clips, tracks: s.tracks }] };
  }),
  document: () => {
    const s = get();
    return { version: 1, title: s.title.trim() || 'Untitled Project', fps: 30, width: 1920, height: 1080, tracks: s.tracks, clips: s.clips, media: s.media.map(({ id, name, type, duration }) => ({ id, name, type, duration })) };
  },
  restore: (doc, media) => set(s => {
    s.media.forEach(m => URL.revokeObjectURL(m.url));
    return {title: doc.title, tracks: doc.tracks, clips: doc.clips, media, currentTime: 0, playing: false, selectedClipId: null, history: [], future: []};
  }),
  reset: () => set(s => {
    s.media.forEach(m => URL.revokeObjectURL(m.url));
    return { title: 'Untitled Project', clips: [], media: [], tracks: initialTracks, currentTime: 0, selectedClipId: null, playing: false, history: [], future: [] };
  }),
}));