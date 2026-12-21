import { Diamond, Plus, X } from 'lucide-react';
import { clamp, clipVolume, formatTime, transformAt, type Clip, type Transform } from './model';
import { useEditor } from './store';

export function CreativeControls({clip, time}: {clip:Clip;time:number}) {
  const update=useEditor(s=>s.updateClip), setTransform=useEditor(s=>s.setTransform);
  const addKeyframe=useEditor(s=>s.addKeyframe),clearKeyframes=useEditor(s=>s.clearKeyframes),setTime=useEditor(s=>s.setTime);
  const source=clip.inPoint+clamp(time-clip.start,0,clip.duration);
  const transform=transformAt(clip,source);
  const fields: {key:keyof Transform;label:string;min:number;max:number;step:number;factor:number;unit:string}[]=[
    {key:'x',label:'Position X',min:-100,max:100,step:1,factor:1,unit:'%'},
    {key:'y',label:'Position Y',min:-100,max:100,step:1,factor:1,unit:'%'},
    {key:'scale',label:'Scale',min:10,max:500,step:1,factor:100,unit:'%'},
    {key:'rotation',label:'Rotation',min:-360,max:360,step:1,factor:1,unit:'°'},
    {key:'opacity',label:'Opacity',min:0,max:100,step:1,factor:100,unit:'%'}
  ];
  return <>
    <h4>TRANSFORM <button className="mini" title="Reset transform and animation" onClick={()=>update(clip.id,{x:0,y:0,scale:1,rotation:0,opacity:1,keyframes:[]})}>Reset</button></h4>
    {fields.map(f=><label className="property-value" key={f.key}>{f.label}<input aria-label={f.label==='Opacity'?'Clip opacity':f.label} type="number" min={f.min} max={f.max} step={f.step} value={Number((transform[f.key]*f.factor).toFixed(1))} onChange={e=>setTransform(clip.id,{[f.key]:clamp(Number(e.target.value),f.min,f.max)/f.factor})}/><small>{f.unit}</small></label>)}
    <h4>KEYFRAMES <button className="mini" title="Add keyframe at playhead" onClick={()=>addKeyframe(clip.id)}><Diamond size={13}/><Plus size={11}/></button></h4>
    <p className="inspector-hint">{clip.keyframes?.length?'Adjust transforms at the playhead to animate.':'Add a keyframe, move the playhead, then change a transform.'}</p>
    <div className="keyframe-list">{clip.keyframes?.filter(frame=>frame.time>=clip.inPoint-.01&&frame.time<=clip.inPoint+clip.duration+.01).map(frame=><div key={frame.time} className={Math.abs(frame.time-source)<.02?'keyframe active':'keyframe'}>
      <button title="Seek to keyframe" onClick={()=>setTime(clip.start+frame.time-clip.inPoint)}><Diamond size={12}/>{formatTime(Math.max(0,frame.time-clip.inPoint))}</button>
      <button aria-label="Remove keyframe" onClick={()=>update(clip.id,{keyframes:clip.keyframes!.filter(f=>f.time!==frame.time)})}><X size={12}/></button>
    </div>)}</div>{!!clip.keyframes?.length&&<button className="mini clear" onClick={()=>clearKeyframes(clip.id)}>Clear animation</button>}
    <h4>COLOUR <button className="mini" onClick={()=>update(clip.id,{brightness:1,contrast:1,saturation:1})}>Reset</button></h4>
    {(['brightness','contrast','saturation'] as const).map(key=><label key={key} className="slider-label">{key}<input type="range" aria-label={key} min="0" max="2" step=".01" value={clip[key]??1} onChange={e=>update(clip.id,{[key]:Number(e.target.value)})}/><small>{Math.round((clip[key]??1)*100)}%</small></label>)}
  </>;
}
export function FadeAndAudio({clip,hasAudio}: {clip:Clip;hasAudio:boolean}) {
  const update=useEditor(s=>s.updateClip);
  return <>
    <h4>FADES</h4>
    {(['fadeIn','fadeOut'] as const).map(key=><label className="property-value" key={key}>{key==='fadeIn'?'Fade in':'Fade out'}<input type="number" aria-label={key==='fadeIn'?'Fade in':'Fade out'} min="0" max={clip.duration} step=".1" value={clip[key]??0} onChange={e=>update(clip.id,{[key]:Number(e.target.value)})}/>s</label>)}
    <button className="mini clear" onClick={()=>update(clip.id,{fadeIn:Math.min(.5,clip.duration/2),fadeOut:Math.min(.5,clip.duration/2)})}>Apply 0.5s dissolve</button>
    {hasAudio&&<><h4>AUDIO</h4><label>Volume <input aria-label="Clip volume" type="range" min="0" max="1" step=".01" value={clipVolume(clip)} onChange={e=>update(clip.id,{volume:Number(e.target.value)})}/><small>{Math.round(clipVolume(clip)*100)}%</small></label><label>Mute clip <input type="checkbox" checked={!!clip.muted} onChange={e=>update(clip.id,{muted:e.target.checked})}/></label></>}
  </>;
}
