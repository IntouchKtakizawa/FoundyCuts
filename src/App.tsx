import { useEffect, useRef, useState, type ChangeEvent, type PointerEvent } from 'react';
import { useEditor } from './store';
import { importMedia } from './media';
import { clamp, endOf, formatTime, projectDuration, type Clip } from './model';
import './styles.css';

function saveFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href=url; a.download=filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
function App() {
  const media = useEditor(s=>s.media), clips=useEditor(s=>s.clips), tracks=useEditor(s=>s.tracks);
  const time=useEditor(s=>s.currentTime), playing=useEditor(s=>s.playing), zoom=useEditor(s=>s.zoom);
  const title=useEditor(s=>s.title), selectedId=useEditor(s=>s.selectedClipId);
  const addMedia=useEditor(s=>s.addMedia), addClip=useEditor(s=>s.addClip), updateClip=useEditor(s=>s.updateClip);
  const setTime=useEditor(s=>s.setTime), setPlaying=useEditor(s=>s.setPlaying), setZoom=useEditor(s=>s.setZoom);
  const select=useEditor(s=>s.setSelected), undo=useEditor(s=>s.undo), redo=useEditor(s=>s.redo);
  const split=useEditor(s=>s.splitSelected), remove=useEditor(s=>s.removeSelected), toggleTrack=useEditor(s=>s.toggleTrack);
  const [error,setError]=useState(''),[snap,setSnap]=useState(true),[rendering,setRendering]=useState(false);
  const input=useRef<HTMLInputElement>(null),video=useRef<HTMLVideoElement>(null),audio=useRef<HTMLAudioElement>(null),scroll=useRef<HTMLDivElement>(null);
  const end=projectDuration(clips), selected=clips.find(c=>c.id===selectedId);
  const shown=tracks.filter(t=>t.type==='video'&&!t.hidden).flatMap(t=>clips.filter(c=>c.trackId===t.id&&c.start<=time&&endOf(c)>time).map(c=>({clip:c,track:t})))[0];
  const heard=tracks.filter(t=>t.type==='audio'&&!t.muted).flatMap(t=>clips.filter(c=>c.trackId===t.id&&!c.muted&&c.start<=time&&endOf(c)>time).map(c=>({clip:c,track:t})))[0];
  const shownMedia=media.find(m=>m.id===shown?.clip.mediaId),heardMedia=media.find(m=>m.id===heard?.clip.mediaId);
  async function filesAdded(e:ChangeEvent<HTMLInputElement>) {
    for(const file of Array.from(e.target.files||[])) {
      try { addMedia(await importMedia(file)); } catch(err) {setError(err instanceof Error?err.message:'Unable to load media');}
    }
    e.target.value='';
  }
  useEffect(()=>{
    if(!playing)return;
    let id=0,last=0;
    const frame=(now:number)=>{
      if(last){const state=useEditor.getState(),next=state.currentTime+Math.min((now-last)/1000,.1);
        if(next>=projectDuration(state.clips)){state.setTime(projectDuration(state.clips));state.setPlaying(false);return;}
        state.setTime(next);}
      last=now;id=requestAnimationFrame(frame);
    };
    id=requestAnimationFrame(frame);
    return ()=>cancelAnimationFrame(id);
  },[playing]);
  useEffect(()=>{
    if(shownMedia?.type!=='video'||!video.current)return;
    const player=video.current,target=Math.max(0,time-(shown?.clip.start||0)+(shown?.clip.inPoint||0));
    if(!playing||Math.abs(player.currentTime-target)>.14){try{player.currentTime=target;}catch{}}
    if(playing)void player.play().catch(()=>{}); else player.pause();
  },[time,playing,shownMedia,shown]);
  useEffect(()=>{
    if(heardMedia?.type!=='audio'||!audio.current)return;
    const player=audio.current,target=Math.max(0,time-(heard?.clip.start||0)+(heard?.clip.inPoint||0));
    if(!playing||Math.abs(player.currentTime-target)>.14){try{player.currentTime=target;}catch{}}
    if(playing)void player.play().catch(()=>{});else player.pause();
  },[time,playing,heardMedia,heard]);
  const saveProject=()=>saveFile(new Blob([JSON.stringify(useEditor.getState().document(),null,2)],{type:'application/json'}),`${title.replace(/[^\w-]+/g,'-')}.foundycuts.json`);
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      const target=e.target as HTMLElement;
      if(target.closest('input,textarea,select,[contenteditable]'))return;
      const state=useEditor.getState(),mod=e.metaKey||e.ctrlKey;
      if(mod&&e.key==='z'){e.preventDefault();e.shiftKey?state.redo():state.undo();}
      else if(mod&&e.key==='s'){e.preventDefault();saveFile(new Blob([JSON.stringify(state.document(),null,2)],{type:'application/json'}),`${state.title.replace(/[^\w-]+/g,'-')}.foundycuts.json`);}
      else if(e.code==='Space'){e.preventDefault();if(state.clips.length)state.setPlaying(!state.playing);}
      else if(e.key.toLowerCase()==='s')state.splitSelected();
      else if(e.key==='Delete'||e.key==='Backspace')state.removeSelected();
      else if(e.key==='ArrowLeft')state.setTime(Math.max(0,state.currentTime-1/30));
      else if(e.key==='ArrowRight')state.setTime(Math.min(projectDuration(state.clips),state.currentTime+1/30));
    };
    window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
  },[]);
  function dragClip(e:PointerEvent<HTMLDivElement>,clip:Clip,kind:'move'|'left'|'right') {
    if(e.button!==0)return;e.stopPropagation();e.preventDefault();select(clip.id);
    const initial=e.clientX,starting={...clip};let draft:Partial<Clip>|null=null;
    const move=(ev:globalThis.PointerEvent)=>{
      const delta=(ev.clientX-initial)/zoom;
      if(kind==='move') draft={start:Math.max(0,starting.start+delta)};
      else if(kind==='left'){const amount=clamp(delta,-starting.inPoint,starting.duration-.1);draft={start:Math.max(0,starting.start+amount),inPoint:starting.inPoint+amount,duration:starting.duration-amount};}
      else{const asset=media.find(m=>m.id===clip.mediaId),maximum=asset?.type==='image'?10000:Math.max(.1,(asset?.duration||0)-starting.inPoint);draft={duration:clamp(starting.duration+delta,.1,maximum)};}
      const el=document.getElementById('clip-'+clip.id);
      if(el&&draft){el.style.left=`${(draft.start??starting.start)*zoom}px`;el.style.width=`${(draft.duration??starting.duration)*zoom}px`;}
    };
    const up=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);if(draft)updateClip(clip.id,draft,snap&&kind==='move');};
    window.addEventListener('pointermove',move);window.addEventListener('pointerup',up,{once:true});
  }
  async function exportWebM(){
    if(!end||!window.MediaRecorder){setError('WebM export is not supported in this browser');return;}
    const mime=['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'].find(m=>MediaRecorder.isTypeSupported(m));
    if(!mime){setError('No supported WebM encoder');return;}
    setRendering(true);setError('');
    const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=720;
    const ctx=canvas.getContext('2d');if(!ctx){setRendering(false);return;}
    const sources=new Map<string,HTMLVideoElement|HTMLImageElement>();
    let recorder:MediaRecorder|null=null;
    try{
      for(const item of media){
        if(item.type==='audio'||!clips.some(c=>c.mediaId===item.id))continue;
        if(item.type==='image'){const img=new window.Image();img.src=item.url;await img.decode();sources.set(item.id,img);}
        else{const v=document.createElement('video');v.src=item.url;v.muted=true;v.preload='auto';await new Promise<void>((resolve,reject)=>{v.onloadedmetadata=()=>resolve();v.onerror=()=>reject(new Error('Media decoding failed'));});sources.set(item.id,v);}
      }
      const chunks:BlobPart[]=[];
      recorder=new MediaRecorder(canvas.captureStream(30),{mimeType:mime,videoBitsPerSecond:4500000});
      const ready=new Promise<void>((resolve,reject)=>{recorder!.onstop=()=>resolve();recorder!.onerror=()=>reject(new Error('Recorder failed'));});
      recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
      recorder.start(1000);
      const started=performance.now();
      while((performance.now()-started)/1000<end){
        const now=(performance.now()-started)/1000;
        ctx.fillStyle='#000';ctx.fillRect(0,0,1280,720);
        const clip=tracks.filter(t=>t.type==='video'&&!t.hidden).flatMap(t=>clips.filter(c=>c.trackId===t.id&&c.start<=now&&endOf(c)>now))[0];
        const item=clip&&sources.get(clip.mediaId);
        if(item){
          if(item instanceof HTMLVideoElement){
            await new Promise<void>(resolve=>{
              const timer=setTimeout(resolve,400);
              item.onseeked=()=>{clearTimeout(timer);resolve();};
              item.currentTime=Math.min(Math.max(0,now-clip.start+clip.inPoint),Math.max(0,item.duration-.001));
            });
          }
          const w=item instanceof HTMLImageElement?item.naturalWidth:item.videoWidth,h=item instanceof HTMLImageElement?item.naturalHeight:item.videoHeight;
          if(w&&h){const scale=Math.min(1280/w,720/h);ctx.drawImage(item,(1280-w*scale)/2,(720-h*scale)/2,w*scale,h*scale);}
        }
        await new Promise(resolve=>setTimeout(resolve,34));
      }
      recorder.stop();await ready;
      saveFile(new Blob(chunks,{type:'video/webm'}),`${title.replace(/[^\w-]+/g,'-')}.webm`);
    }catch(err){setError(err instanceof Error?err.message:'Video export failed');if(recorder?.state==='recording')recorder.stop();}
    finally{sources.forEach(item=>{if(item instanceof HTMLVideoElement){item.pause();item.removeAttribute('src');item.load();}});setRendering(false);}
  }
  const timelineWidth=Math.max(1400,(Math.max(end,30)+10)*zoom),tickStep=zoom>110?1:zoom>52?2:5;
  const ticks=Array.from({length:Math.ceil(timelineWidth/zoom/tickStep)+1},(_,i)=>i*tickStep);
  return <div className="app">
    <input type="file" ref={input} hidden multiple accept="video/*,audio/*,image/*" onChange={filesAdded}/>
    <header><div className="brand"><span className="logo">▣</span> Foundy<span>Cuts</span><small>BETA</small></div><div className="project"><input value={title} onChange={e=>useEditor.getState().setTitle(e.target.value)} aria-label="Project title"/><span>⌄</span></div><nav>▣ &nbsp;Editor</nav><div className="head-actions"><span className="local">LOCAL EDITOR</span><button onClick={saveProject} title="Save project metadata">↓ Save</button><button className="orange" disabled={!clips.length||rendering} onClick={()=>void exportWebM()}>{rendering?'Rendering...':'↥ Export WebM'}</button></div></header>
    <div className="top">
      <aside className="media"><div className="panel-heading">Media library <button onClick={()=>input.current?.click()}>＋</button></div><div className="tab">Project media <b>{media.length}</b></div><div className="media-list">{media.length===0?<div className="no-media"><div className="file-icon">▤</div><b>No media yet</b><p>Import video, audio and images to start your project.</p><button onClick={()=>input.current?.click()}>＋ Add files</button></div>:media.map(m=><div draggable onDragStart={e=>e.dataTransfer.setData('foundycuts-media',m.id)} key={m.id} className="asset" onDoubleClick={()=>addClip(m.id)}><div className="thumbnail">{m.type==='video'?<video src={m.url} muted preload="metadata"/>:m.type==='image'?<img src={m.url}/>:<span>♫</span>}</div><div className="asset-text"><strong>{m.name}</strong><small>{m.type==='image'?'Still image':formatTime(m.duration)}</small></div><button onClick={()=>addClip(m.id)}>＋</button></div>)}</div><div className="media-footer">🟢 Local workspace · Private by default</div></aside>
      <main className="viewer"><div className="viewer-heading"><strong><i/>Program monitor</strong><span>1920 × 1080 &nbsp; | &nbsp; 30 fps</span></div><div className="viewer-area"><div className="screen">{clips.length===0?<div className="welcome"><div className="welcome-icon">▣</div><h2>Your story starts here.</h2><p>Import your footage to start creating something great.</p><button className="orange" onClick={()=>input.current?.click()}>↥ Import media</button><small>Video, audio and images · Files stay on your device</small></div>:shownMedia?.type==='video'?<video ref={video} key={shownMedia.id} src={shownMedia.url} muted={shown?.track.muted||shown?.clip.muted} playsInline preload="auto"/>:shownMedia?.type==='image'?<img src={shownMedia.url}/>:null}</div></div>{heardMedia?.type==='audio'&&<audio key={heardMedia.id} ref={audio} src={heardMedia.url}/>}<div className="transport"><div className="timecode">{formatTime(time)} <span>/ {formatTime(end)}</span></div><div className="playback"><button onClick={()=>setTime(Math.max(0,time-1))}>◀◀</button><button className="play" disabled={!clips.length} onClick={()=>setPlaying(!playing)}>{playing?'Ⅱ':'▶'}</button><button onClick={()=>setTime(Math.min(end,time+1))}>▶▶</button></div><span className="fit">Fit ⌄</span></div></main>
      <aside className="inspector"><div className="panel-heading">Inspector <span>☷</span></div><div className="tab">Properties</div>{!selected?<div className="no-selection"><div>⌖</div><b>Nothing selected</b><p>Select a clip on the timeline to adjust its properties.</p></div>:<div className="properties"><div className="selected-name"><strong>{selected.name}</strong><button onClick={()=>select(null)}>×</button></div><h4>TIMING</h4>{([['Position','start'],['Source in','inPoint'],['Duration','duration']] as const).map(([label,key])=><label key={key}>{label}<input type="number" min="0" step=".1" value={Number(selected[key].toFixed(2))} onChange={e=>updateClip(selected.id,{[key]:Number(e.target.value)})}/>s</label>)}<h4>AUDIO</h4><label>Mute clip <input type="checkbox" checked={!!selected.muted} onChange={e=>updateClip(selected.id,{muted:e.target.checked})}/></label><button className="danger" onClick={remove}>Delete clip</button></div>}<div className="inspector-footer">✧ More creative controls coming soon</div></aside>
    </div>
    <section className="timeline"><div className="timeline-toolbar"><strong><i/>Timeline <small>Sequence 01</small></strong><div className="toolbar"><button onClick={undo} title="Undo">↶</button><button onClick={redo} title="Redo">↷</button><span className="bar"/><button onClick={split} title="Split selected at playhead">✂</button><button onClick={remove} title="Delete selected">⌫</button><button className={snap?'active':''} onClick={()=>setSnap(!snap)} title="Snapping">♧</button><span className="bar"/><button onClick={()=>setZoom(zoom/1.2)}>−</button><input type="range" min="24" max="240" value={zoom} onChange={e=>setZoom(Number(e.target.value))} aria-label="Timeline zoom"/><button onClick={()=>setZoom(zoom*1.2)}>＋</button></div></div><div className="timeline-body"><div className="track-heads"><div className="ruler-label">TRACKS</div>{tracks.map(t=><div className="track-heading" key={t.id}><div className="track-symbol">{t.type==='video'?'▣':'♫'}</div><div><b>{t.name}</b><small>{t.type}</small></div><button onClick={()=>toggleTrack(t.id,t.type==='video'?'hidden':'muted')}>{t.type==='video'?(t.hidden?'◌':'◉'):(t.muted?'🔇':'♪')}</button></div>)}</div><div className="timeline-scroll" ref={scroll}><div className="sequence" style={{width:timelineWidth}}><div className="ruler" onPointerDown={e=>{const rect=e.currentTarget.getBoundingClientRect();setTime(clamp((e.clientX-rect.left)/zoom,0,end));}}>{ticks.map(t=><div key={t} className="tick" style={{left:t*zoom}}>{formatTime(t).slice(3,8)}</div>)}</div>{tracks.map(track=><div key={track.id} className={'lane '+(track.type==='audio'?'audio-lane':'')} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const id=e.dataTransfer.getData('foundycuts-media');if(id){const bounds=e.currentTarget.getBoundingClientRect();addClip(id,track.id,Math.max(0,(e.clientX-bounds.left)/zoom));}}} onPointerDown={e=>{if(e.target===e.currentTarget){const rect=e.currentTarget.getBoundingClientRect();setTime(clamp((e.clientX-rect.left)/zoom,0,end));select(null);}}}>{clips.filter(c=>c.trackId===track.id).map(c=><div id={'clip-'+c.id} key={c.id} style={{left:c.start*zoom,width:Math.max(6,c.duration*zoom)}} className={'clip '+(track.type==='audio'?'audio-clip ':'')+(selectedId===c.id?'chosen':'')} onPointerDown={e=>dragClip(e,c,'move')}><div className="handle left" onPointerDown={e=>dragClip(e,c,'left')}/><div className="clip-label">{track.type==='video'?'▣':'♫'} &nbsp;{c.name}</div><small>{formatTime(c.duration)}</small><div className="handle right" onPointerDown={e=>dragClip(e,c,'right')}/></div>)}</div>)}<div className="playhead" style={{left:time*zoom}}><div/></div></div></div></div><div className="timeline-status">{clips.length} clips · {tracks.length} tracks <span>30 FPS &nbsp; | &nbsp; {formatTime(end)} total</span></div></section>
    <footer><span>🟠 FoundyCuts v0.1.0 · Built by DevFoundy</span><span>Browser-based &nbsp; | &nbsp; {media.length} assets &nbsp; | &nbsp; <button onClick={()=>{if(confirm('Clear all unsaved project edits?'))useEditor.getState().reset();}}>New project</button></span></footer>
    {error&&<div className="error" role="alert">{error}<button onClick={()=>setError('')}>×</button></div>}
  </div>;
}
export default App;