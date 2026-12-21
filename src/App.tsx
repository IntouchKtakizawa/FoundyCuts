import { useEffect, useRef, useState, type ChangeEvent, type PointerEvent } from 'react';
import { Clapperboard, Film, Music, FolderOpen, Plus, Upload, Download, Undo2, Redo2, Scissors, Trash2, Magnet, Minus, Play, Pause, SkipBack, SkipForward, Eye, EyeOff, Volume2, VolumeX, MousePointer2, Settings2, X, Type, Copy, ListMinus, Diamond } from 'lucide-react';
import { useEditor } from './store';
import { importMedia } from './media';
import { clamp, formatTime, projectDuration, type Clip } from './model';
import { PreviewLayers } from './preview';
import { decodeProject, encodeProject, hydrateProject } from './projects';
import { snapshot, useWorkspace } from './workspace';
import { renderWebM, availableFormats, type ExportFormat } from './export';
import { CreativeControls, FadeAndAudio } from './inspector';
import { TitleDialog } from './title';
import { useAssetPreviews } from './previews';
import './styles.css';

function saveFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href=url; a.download=filename; document.body.append(a); a.click(); a.remove();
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
  const [exportOpen,setExportOpen]=useState(false),[resolution,setResolution]=useState(720),[progress,setProgress]=useState(0);
  const [opening,setOpening]=useState(false);
  const [titleOpen,setTitleOpen]=useState(false),[format,setFormat]=useState<ExportFormat>(()=>availableFormats()[0]??'webm');
  const supportedFormats=availableFormats();
  const previews=useAssetPreviews(media);
  const duplicate=useEditor(s=>s.duplicateSelected),rippleDelete=useEditor(s=>s.rippleDelete),addTrack=useEditor(s=>s.addTrack);
  const trackHeads=useRef<HTMLDivElement>(null);
  const {ready,status}=useWorkspace();
  const abortRef=useRef<AbortController|null>(null);
  const projectInput=useRef<HTMLInputElement>(null);
  const input=useRef<HTMLInputElement>(null),scroll=useRef<HTMLDivElement>(null);
  const end=projectDuration(clips), selected=clips.find(c=>c.id===selectedId);
  async function importFiles(files:File[]) {
    for(const file of files) {
      try { addMedia(await importMedia(file)); } catch(err) {setError(err instanceof Error?err.message:'Unable to load media');}
    }
  }
  async function filesAdded(e:ChangeEvent<HTMLInputElement>){const files=Array.from(e.target.files||[]);e.target.value='';await importFiles(files);}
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
  const downloadProject = () => {
    try {
      saveFile(encodeProject(snapshot()), `${useEditor.getState().title.replace(/[^\w-]+/g,'-') || 'project'}.foundycuts`);
    } catch(err) { setError(err instanceof Error ? err.message : 'Project backup failed'); }
  };
  async function openProject(e:ChangeEvent<HTMLInputElement>) {
    const file=e.target.files?.[0];
    e.target.value='';
    if (!file || !confirm('Replace the current workspace with this project? Download a backup first if needed.')) return;
    setOpening(true);
    try {
      const saved=await decodeProject(file);
      const assets=hydrateProject(saved);
      useEditor.getState().restore(saved.doc, assets);
    } catch(err) { setError(err instanceof Error ? err.message : 'Unable to open project'); }
    finally { setOpening(false); }
  }
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if (document.querySelector('[aria-modal=true]')) return;
      const target=e.target as HTMLElement;
      if(target.closest('input,textarea,select,[contenteditable]'))return;
      const state=useEditor.getState(),mod=e.metaKey||e.ctrlKey;
      if (useEditor.getState().playing && e.key === 'Escape') {state.setPlaying(false);return;}
      if(mod&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?state.redo():state.undo();}
      else if(mod&&e.key.toLowerCase()==='d'){e.preventDefault();state.duplicateSelected();}
      else if(mod&&e.key.toLowerCase()==='s'){e.preventDefault();downloadProject();}
      else if(e.code==='Space'){e.preventDefault();if(state.clips.length)state.setPlaying(!state.playing);}
      else if(e.key.toLowerCase()==='s')state.splitSelected();
      else if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();e.shiftKey?state.rippleDelete():state.removeSelected();}
      else if(e.key==='ArrowLeft')state.setTime(Math.max(0,state.currentTime-1/30));
      else if(e.key==='ArrowRight')state.setTime(Math.min(projectDuration(state.clips),state.currentTime+1/30));
    };
    window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
  },[]);
  function dragClip(e:PointerEvent<HTMLDivElement>,clip:Clip,kind:'move'|'left'|'right') {
    if(e.button!==0)return;e.stopPropagation();e.preventDefault();select(clip.id);
    const initial=e.clientX,starting={...clip};let draft:Partial<Clip>|null=null;let highlight:HTMLElement|null=null;
    const move=(ev:globalThis.PointerEvent)=>{
      const delta=(ev.clientX-initial)/zoom;
      if(kind==='move'){
        const lane=document.elementFromPoint(ev.clientX,ev.clientY)?.closest<HTMLElement>('[data-track]');
        const target=tracks.find(t=>t.id===lane?.dataset.track),original=tracks.find(t=>t.id===clip.trackId);
        const compatible=target&&original&&target.type===original.type;
        highlight?.classList.remove('drop-target');highlight=compatible?lane??null:null;highlight?.classList.add('drop-target');
        draft={start:Math.max(0,starting.start+delta),trackId:compatible?target.id:clip.trackId};
      }
      else if(kind==='left'){const amount=clamp(delta,-Math.min(starting.inPoint,starting.start),starting.duration-.1);draft={start:Math.max(0,starting.start+amount),inPoint:starting.inPoint+amount,duration:starting.duration-amount};}
      else{const asset=media.find(m=>m.id===clip.mediaId),maximum=asset?.type==='image'?10000:Math.max(.1,(asset?.duration||0)-starting.inPoint);draft={duration:clamp(starting.duration+delta,.1,maximum)};}
      const el=document.getElementById('clip-'+clip.id);
      if(el&&draft){el.style.left=`${(draft.start??starting.start)*zoom}px`;el.style.width=`${(draft.duration??starting.duration)*zoom}px`;}
    };
    const up=()=>{highlight?.classList.remove('drop-target');window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);if(draft)updateClip(clip.id,draft,snap&&kind==='move');};
    window.addEventListener('pointermove',move);window.addEventListener('pointerup',up,{once:true});
  }
  async function exportWebM(){
    setPlaying(false);
    setRendering(true);setError('');setProgress(0);
    const controller=new AbortController();abortRef.current=controller;
    try {
      const video=await renderWebM(clips, tracks, media, {format,width: resolution===1080?1920:1280, height:resolution,
        signal:controller.signal,onProgress:setProgress});
      saveFile(video,`${title.replace(/[^\w-]+/g,'-') || 'project'}.${format}`);
      setExportOpen(false);
    } catch(err) {
      if (!(err instanceof DOMException && err.name==='AbortError')) {
        setError(err instanceof Error?err.message:'Video export failed');
        setExportOpen(false);
      }
    } finally {setRendering(false);abortRef.current=null;}
  }
  const timelineWidth=Math.max(1400,(Math.max(end,30)+10)*zoom),baseStep=zoom>110?1:zoom>52?2:5,tickStep=Math.max(baseStep,Math.ceil(timelineWidth/zoom/1500/baseStep)*baseStep);
  const ticks=Array.from({length:Math.ceil(timelineWidth/zoom/tickStep)+1},(_,i)=>i*tickStep);
  if(!ready || opening) return <div className="loading-workspace"><div className="logo"><Clapperboard size={18}/></div><h2>{opening?'Opening project…':'Recovering workspace…'}</h2></div>;
  return <div className="app">
    <input type="file" ref={projectInput} hidden accept=".foundycuts" onChange={openProject}/>
    <input type="file" ref={input} hidden multiple accept="video/*,audio/*,image/*" onChange={filesAdded}/>
    <header><div className="brand"><span className="logo"><Clapperboard size={18}/></span> Foundy<span>Cuts</span><small>BETA</small></div><div className="project"><input value={title} onChange={e=>useEditor.getState().setTitle(e.target.value)} aria-label="Project title"/></div><div className="head-actions"><button onClick={()=>projectInput.current?.click()} title="Open portable project"><FolderOpen size={14}/> Open</button><button onClick={downloadProject} title="Download project with source media"><Download size={14}/> Save project</button><button className="orange" disabled={!clips.length||rendering||!supportedFormats.length} onClick={()=>setExportOpen(true)}>Export</button></div></header>
    <div className="top">
      <aside className="media" onDragOver={e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault();}} onDrop={e=>{if(e.dataTransfer.files.length){e.preventDefault();void importFiles(Array.from(e.dataTransfer.files));}}}><div className="panel-heading">Media library <div className="media-tools"><button aria-label="Create title" title="Create title" onClick={()=>setTitleOpen(true)}><Type size={16}/></button><button aria-label="Import media" onClick={()=>input.current?.click()}><Plus size={17}/></button></div></div><div className="tab">Project media <b>{media.length}</b></div><div className="media-list">{media.length===0?<div className="no-media"><div className="file-icon"><FolderOpen size={28}/></div><b>No media yet</b><p>Drop video, audio or images here, or import files.</p><button onClick={()=>input.current?.click()}><Plus size={14}/> Add files</button></div>:media.map(m=><div draggable onDragStart={e=>e.dataTransfer.setData('foundycuts-media',m.id)} key={m.id} className="asset" onDoubleClick={()=>addClip(m.id)}><div className="thumbnail">{previews[m.id]?.poster?<img src={previews[m.id].poster} alt=""/>:m.type==='image'?<img src={m.url} alt=""/>:m.type==='video'?<Film size={21}/>:<Music size={21}/>}</div><div className="asset-text"><strong>{m.name}</strong><small>{m.type==='image'?'Still image':formatTime(m.duration)}</small></div><button title="Add to timeline" aria-label={'Add '+m.name+' to timeline'} onClick={()=>addClip(m.id)}><Plus size={15}/></button></div>)}</div><div className="media-footer">🟢 Local workspace · Private by default</div></aside>
      <main className="viewer"><div className="viewer-heading"><strong><i/>Program monitor</strong><span>1920 × 1080 &nbsp; | &nbsp; 30 fps</span></div><div className="viewer-area"><div className="screen">{clips.length===0?<div className="welcome"><div className="welcome-icon"><Clapperboard size={29}/></div><h2>Start a project</h2><p>Import footage or create a title to begin.</p><button className="orange" onClick={()=>input.current?.click()}><Upload size={14}/> Import media</button><small>Video, audio and images · Files stay on your device</small></div>:<PreviewLayers clips={clips} tracks={tracks} media={media} time={time} playing={playing}/>}</div></div><div className="transport"><div className="timecode">{formatTime(time)} <span>/ {formatTime(end)}</span></div><div className="playback"><button title="Previous second" aria-label="Previous second" onClick={()=>setTime(Math.max(0,time-1))}><SkipBack size={17}/></button><button className="play" aria-label={playing?'Pause':'Play'} disabled={!clips.length} onClick={()=>setPlaying(!playing)}>{playing?<Pause size={17}/>:<Play size={17}/>}</button><button title="Next second" aria-label="Next second" onClick={()=>setTime(Math.min(end,time+1))}><SkipForward size={17}/></button></div><span className="fit">Fit</span></div></main>
      <aside className="inspector"><div className="panel-heading">Inspector <Settings2 size={15}/></div><div className="tab">Properties</div>{!selected?<div className="no-selection"><div><MousePointer2 size={23}/></div><b>Nothing selected</b><p>Select a clip on the timeline to adjust its properties.</p></div>:<div className="properties"><div className="selected-name"><strong>{selected.name}</strong><button aria-label="Deselect clip" onClick={()=>select(null)}><X size={15}/></button></div><h4>TIMING</h4>{([['Position','start'],['Source in','inPoint'],['Duration','duration']] as const).map(([label,key])=><label key={key}>{label}<input type="number" min="0" step=".1" value={Number(selected[key].toFixed(2))} onChange={e=>updateClip(selected.id,{[key]:Number(e.target.value)})}/>s</label>)}{media.find(m=>m.id===selected.mediaId)?.type!=='audio' && <CreativeControls clip={selected} time={time}/>}<FadeAndAudio clip={selected} hasAudio={media.find(m=>m.id===selected.mediaId)?.type!=='image'}/><button className="danger" onClick={remove}>Delete clip</button></div>}</aside>
    </div>
    <section className="timeline"><div className="timeline-toolbar"><strong><i/>Timeline <small>Sequence 01</small></strong><div className="toolbar"><button onClick={undo} title="Undo" aria-label="Undo"><Undo2 size={16}/></button><button onClick={redo} title="Redo" aria-label="Redo"><Redo2 size={16}/></button><span className="bar"/><button onClick={duplicate} title="Duplicate clip" aria-label="Duplicate clip"><Copy size={15}/></button><button onClick={rippleDelete} title="Ripple delete on selected track" aria-label="Ripple delete"><ListMinus size={16}/></button><button onClick={split} title="Split selected at playhead" aria-label="Split clip"><Scissors size={16}/></button><button onClick={remove} title="Delete selected" aria-label="Delete selected"><Trash2 size={16}/></button><button className={snap?'active':''} onClick={()=>setSnap(!snap)} title="Snapping" aria-label="Toggle snapping" aria-pressed={snap}><Magnet size={16}/></button><span className="bar"/><button aria-label="Zoom out" onClick={()=>setZoom(zoom/1.2)}><Minus size={15}/></button><input type="range" min="24" max="240" value={zoom} onChange={e=>setZoom(Number(e.target.value))} aria-label="Timeline zoom"/><button aria-label="Zoom in" onClick={()=>setZoom(zoom*1.2)}><Plus size={15}/></button></div></div><div className="timeline-body"><div className="track-heads" ref={trackHeads}><div className="ruler-label">TRACKS <div className="track-add"><button onClick={()=>addTrack('video')} aria-label="Add video track" title="Add video track"><Film size={12}/><Plus size={11}/></button><button onClick={()=>addTrack('audio')} aria-label="Add audio track" title="Add audio track"><Music size={12}/><Plus size={11}/></button></div></div>{tracks.map(t=><div className="track-heading" key={t.id}><div className="track-symbol">{t.type==='video'?<Film size={15}/>:<Music size={15}/>}</div><div><b>{t.name}</b><small>{t.type}</small></div><button aria-label={t.type==='video'?(t.hidden?'Show':'Hide')+' '+t.name:(t.muted?'Unmute':'Mute')+' '+t.name} onClick={()=>toggleTrack(t.id,t.type==='video'?'hidden':'muted')}>{t.type==='video'?(t.hidden?<EyeOff size={15}/>:<Eye size={15}/>):(t.muted?<VolumeX size={15}/>:<Volume2 size={15}/>)}</button></div>)}</div><div className="timeline-scroll" ref={scroll} onScroll={e=>{if(trackHeads.current)trackHeads.current.scrollTop=e.currentTarget.scrollTop;}}><div className="sequence" style={{width:timelineWidth}}><div className="ruler" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);const rect=e.currentTarget.getBoundingClientRect();setTime(clamp((e.clientX-rect.left)/zoom,0,end));}} onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId)){const rect=e.currentTarget.getBoundingClientRect();setTime(clamp((e.clientX-rect.left)/zoom,0,end));}}}>{ticks.map(t=><div key={t} className="tick" style={{left:t*zoom}}>{formatTime(t).slice(3,8)}</div>)}</div>{tracks.map(track=><div key={track.id} data-track={track.id} className={'lane '+(track.type==='audio'?'audio-lane':'')} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const id=e.dataTransfer.getData('foundycuts-media');if(id){const bounds=e.currentTarget.getBoundingClientRect();addClip(id,track.id,Math.max(0,(e.clientX-bounds.left)/zoom));}}} onPointerDown={e=>{if(e.target===e.currentTarget){const rect=e.currentTarget.getBoundingClientRect();setTime(clamp((e.clientX-rect.left)/zoom,0,end));select(null);}}}>{clips.filter(c=>c.trackId===track.id).map(c=><div id={'clip-'+c.id} key={c.id} style={{left:c.start*zoom,width:Math.max(6,c.duration*zoom)}} className={'clip '+(track.type==='audio'?'audio-clip ':'')+(selectedId===c.id?'chosen':'')} onPointerDown={e=>dragClip(e,c,'move')}><div className="handle left" onPointerDown={e=>dragClip(e,c,'left')}/>{previews[c.mediaId]?.poster&&<div className="clip-poster" style={{backgroundImage:'url('+previews[c.mediaId].poster+')'}}/>}{previews[c.mediaId]?.wave&&<div className="waveform">{previews[c.mediaId].wave!.map((value,i)=><i key={i} style={{height:(Math.max(.08,value)*100)+'%'}}/>)}</div>}{c.keyframes?.filter(k=>k.time>=c.inPoint&&k.time<=c.inPoint+c.duration).map(k=><div className="timeline-keyframe" key={k.time} style={{left:(k.time-c.inPoint)*zoom}}><Diamond size={9}/></div>)}<div className="clip-label">{track.type==='video'?<Film size={12}/>:<Music size={12}/>} <span>{c.name}</span></div><small>{formatTime(c.duration)}</small><div className="handle right" onPointerDown={e=>dragClip(e,c,'right')}/></div>)}</div>)}<div className="playhead" style={{left:time*zoom}}><div/></div></div></div></div><div className="timeline-status">{clips.length} clips · {tracks.length} tracks <span>30 FPS &nbsp; | &nbsp; {formatTime(end)} total</span></div></section>
    <footer><span>FoundyCuts v0.3.0 · Built by DevFoundy</span><span><span role="status">{status}</span> &nbsp; | &nbsp; {media.length} assets &nbsp; | &nbsp; <button onClick={()=>{if(confirm('Start a new project? This replaces the locally saved workspace.'))useEditor.getState().reset();}}>New project</button></span></footer>
    {exportOpen&&<div className="export-shade"><section className="export-dialog" role="dialog" aria-modal="true" aria-label="Export video"><h2>Export video</h2><p>Render the timeline with mixed audio. Keep this tab visible during rendering.</p><label>Resolution<select aria-label="Resolution" value={resolution} disabled={rendering} onChange={e=>setResolution(Number(e.target.value))}><option value="720">HD · 1280 × 720</option><option value="1080">Full HD · 1920 × 1080</option></select></label><label>Format<select aria-label="Export format" value={format} disabled={rendering} onChange={e=>setFormat(e.target.value as ExportFormat)}>{supportedFormats.map(f=><option key={f} value={f}>{f.toUpperCase()} · 30 fps</option>)}</select></label><div className="export-details"><span>Duration</span><strong>{formatTime(end)}</strong></div>{rendering&&<div className="export-progress"><progress max="1" value={progress}/><span>{progress===0?'Preparing media…':Math.round(progress*100)+'%'}</span></div>}<div className="export-actions"><button onClick={()=>{if(rendering)abortRef.current?.abort();else setExportOpen(false);}}>{rendering?'Cancel render':'Cancel'}</button><button className="orange" disabled={rendering} onClick={()=>void exportWebM()}>{rendering?'Rendering…':'Export video'}</button></div></section></div>}
    {titleOpen&&<TitleDialog onClose={()=>setTitleOpen(false)} onAdd={asset=>{addMedia(asset);addClip(asset.id,tracks.find(t=>t.type==='video')?.id,time);}}/>}
    {error&&<div className="error" role="alert">{error}<button onClick={()=>setError('')}>×</button></div>}
  </div>;
}
export default App;