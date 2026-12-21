import { useState } from 'react';
import { Type } from 'lucide-react';
import { importMedia } from './media';
import type { MediaItem } from './model';
export async function createTitleAsset(text:string, size:number, color:string, placement:string):Promise<MediaItem> {
  const canvas=document.createElement('canvas');canvas.width=1920;canvas.height=1080;
  const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Cannot create a title in this browser.');
  ctx.font=`700 ${size}px system-ui, sans-serif`;ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.shadowColor='#0008';ctx.shadowBlur=10;ctx.shadowOffsetY=4;
  const lines:string[]=[];
  for(const paragraph of text.trim().split('\n')){
    let line='';
    for(const word of paragraph.split(/\s+/)){
      const next=line?line+' '+word:word;
      if(line&&ctx.measureText(next).width>1660){lines.push(line);line=word;} else line=next;
    }
    lines.push(line);
  }
  const lineHeight=size*1.2;
  const center=placement==='top'?200:placement==='bottom'?880:540;
  const y=Math.max(lineHeight,Math.min(1080-lineHeight*(lines.length-1)-lineHeight/2,center-(lines.length-1)*lineHeight/2));
  lines.forEach((line,i)=>ctx.fillText(line,960,y+i*lineHeight,1660));
  const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(data=>data?resolve(data):reject(new Error('Cannot generate title image.')),'image/png'));
  return importMedia(new File([blob],`Title - ${text.trim().replace(/[^\p{L}\p{N} _-]/gu,'').slice(0,40)||'Text'}.png`,{type:'image/png'}));
}
export function TitleDialog({onClose,onAdd}: {onClose:()=>void;onAdd:(asset:MediaItem)=>void}) {
  const [text,setText]=useState('Your title'),[size,setSize]=useState(88),[color,setColor]=useState('#ffffff'),[placement,setPlacement]=useState('center'),[busy,setBusy]=useState(false),[error,setError]=useState('');
  async function add(){setBusy(true);try{onAdd(await createTitleAsset(text,size,color,placement));onClose();}catch(err){setError(err instanceof Error?err.message:'Unable to create title');}finally{setBusy(false);}}
  return <div className="export-shade"><section className="export-dialog title-dialog" role="dialog" aria-modal="true" aria-label="Create title">
    <h2><Type size={19}/> Create title</h2><label>Text<textarea aria-label="Title text" maxLength={180} rows={3} value={text} onChange={e=>setText(e.target.value)}/></label>
    <div className="title-controls"><label>Font size<input aria-label="Font size" type="number" min="24" max="180" value={size} onChange={e=>setSize(Math.min(180,Math.max(24,Number(e.target.value))))}/></label><label>Colour<input type="color" value={color} onChange={e=>setColor(e.target.value)}/></label><label>Position<select value={placement} onChange={e=>setPlacement(e.target.value)}><option value="top">Top</option><option value="center">Center</option><option value="bottom">Bottom</option></select></label></div>
    <div className={'title-preview '+placement}><span style={{color,fontSize:size/4}}>{text}</span></div>
    {error&&<p role="alert">{error}</p>}<div className="export-actions"><button onClick={onClose} disabled={busy}>Cancel</button><button className="orange" onClick={()=>void add()} disabled={busy||!text.trim()}>Add title</button></div>
  </section></div>;
}
