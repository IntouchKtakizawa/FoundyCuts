import { useEffect, useRef } from 'react';
import { gainAt, visualAt, sceneAt, type Clip, type MediaItem, type Track } from './model';

function MediaLayer({ item, clip, sourceTime, playing, audible, visible }: {
  item: MediaItem; clip: Clip; sourceTime: number; playing: boolean; audible: boolean; visible: boolean;
}) {
  const ref = useRef<HTMLMediaElement | null>(null);
  const latest = useRef({sourceTime, playing, audible});
  latest.current = {sourceTime, playing, audible};
  const sync = () => {
    const element = ref.current;
    if (!element) return;
    const state = latest.current;
    element.volume = gainAt(clip,state.sourceTime);
    element.muted = !state.audible;
    if (element.readyState >= 1 && (!state.playing || Math.abs(element.currentTime - state.sourceTime) > .18)) {
      const target = Math.min(Math.max(0, state.sourceTime), Math.max(0, element.duration - .001));
      if (Math.abs(element.currentTime - target) > .015) element.currentTime = target;
    }
    if (state.playing && element.paused) void element.play().catch(() => {});
    else if (!state.playing && !element.paused) element.pause();
  };
  useEffect(sync, [sourceTime, playing, audible, clip.volume, clip.fadeIn, clip.fadeOut]);
  useEffect(() => { const element = ref.current; return () => { element?.pause(); }; }, []);
  const visual=visualAt(clip,sourceTime);
  const style = {opacity:visual.opacity,transform:`translate(${visual.x}%, ${visual.y}%) rotate(${visual.rotation}deg) scale(${visual.scale})`,filter:visual.filter,visibility: visible ? 'visible' as const : 'hidden' as const};
  if (item.type === 'image') return visible ? <img src={item.url} style={style} alt="" draggable={false}/> : null;
  if (item.type === 'video') return <video ref={el => {ref.current = el;}} src={item.url} style={style} playsInline preload="auto" onLoadedMetadata={sync}/>;
  return <audio ref={el => {ref.current = el;}} src={item.url} preload="auto" onLoadedMetadata={sync}/>;
}

export function PreviewLayers({ clips, tracks, media, time, playing }: {clips: Clip[]; tracks: Track[]; media: MediaItem[]; time: number; playing: boolean}) {
  const scene = sceneAt(clips, tracks, media, time);
  const audibleIds = new Set(scene.audible.map(layer => layer.clip.id));
  return <>
    {scene.visual.map(({clip, item, sourceTime}) => <MediaLayer key={clip.id} clip={clip} item={item} sourceTime={sourceTime} playing={playing} visible audible={audibleIds.has(clip.id)}/>)}
    {scene.audible.filter(layer => layer.item.type === 'audio').map(({clip, item, sourceTime}) => <MediaLayer key={clip.id} clip={clip} item={item} sourceTime={sourceTime} playing={playing} audible visible={false}/>)}
  </>;
}
