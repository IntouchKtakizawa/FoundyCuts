import { useEffect, useState } from 'react';
import type { MediaItem } from './model';
type AssetPreview={poster?:string;wave?:number[]};
async function makePreview(item:MediaItem):Promise<AssetPreview> {
  if(item.type==='image')return {poster:item.url};
  if(item.type==='audio'){
    if(item.file.size>48*1024*1024||!window.AudioContext)return {};
    const context=new AudioContext();
    try {
      const buffer=await context.decodeAudioData(await item.file.arrayBuffer());
      const data=buffer.getChannelData(0),count=100,step=Math.max(1,Math.floor(data.length/count));
      const wave=Array.from({length:count},(_,i)=>{let peak=0;for(let j=i*step;j<Math.min((i+1)*step,data.length);j+=Math.max(1,Math.floor(step/250)))peak=Math.max(peak,Math.abs(data[j]));return peak;});
      return {wave};
    }finally{await context.close();}
  }
  const video=document.createElement('video');video.muted=true;video.preload='auto';video.playsInline=true;
  try {
    await new Promise<void>((resolve,reject)=>{
      const timer=setTimeout(()=>reject(new Error('Thumbnail timed out')),5000);
      video.onloadeddata=()=>{clearTimeout(timer);resolve();};
      video.onerror=()=>{clearTimeout(timer);reject(new Error('Thumbnail unavailable'));};
      video.src=item.url;
    });
    const canvas=document.createElement('canvas');canvas.height=64;canvas.width=Math.max(1,Math.round(video.videoWidth*64/video.videoHeight));
    if(canvas.width>256)canvas.width=256;
    canvas.getContext('2d')?.drawImage(video,0,0,canvas.width,canvas.height);
    return {poster:canvas.toDataURL('image/jpeg',.7)};
  }finally{video.removeAttribute('src');video.load();}
}
const cache=new Map<string,Promise<AssetPreview>>();
export function useAssetPreviews(media:MediaItem[]){
  const [previews,setPreviews]=useState<Record<string,AssetPreview>>({});
  useEffect(()=>{
    let active=true;
    const urls=new Set(media.map(asset=>asset.url));
    for(const [url] of cache)if(!urls.has(url))cache.delete(url);
    setPreviews(previous=>Object.fromEntries(Object.entries(previous).filter(([id])=>media.some(asset=>asset.id===id))));
    for(const asset of media){
      let task=cache.get(asset.url);
      if(!task){task=makePreview(asset).catch(()=>({}));cache.set(asset.url,task);}
      void task.then(preview=>{if(active)setPreviews(previous=>({...previous,[asset.id]:preview}));});
    }
    return ()=>{active=false;};
  },[media]);
  return previews;
}
