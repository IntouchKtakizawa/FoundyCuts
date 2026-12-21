import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

function toneWav() {
  const rate=16000, seconds=2, samples=rate*seconds;
  const wav=Buffer.alloc(44+samples*2);
  wav.write('RIFF',0); wav.writeUInt32LE(wav.length-8,4); wav.write('WAVEfmt ',8);
  wav.writeUInt32LE(16,16); wav.writeUInt16LE(1,20); wav.writeUInt16LE(1,22);
  wav.writeUInt32LE(rate,24); wav.writeUInt32LE(rate*2,28); wav.writeUInt16LE(2,32); wav.writeUInt16LE(16,34);
  wav.write('data',36); wav.writeUInt32LE(samples*2,40);
  for(let i=0;i<samples;i++) wav.writeInt16LE(Math.round(Math.sin(i/rate*440*Math.PI*2)*6000),44+i*2);
  return wav;
}
test('import, trim, save, recover, reopen and export mixed media', async ({page},info) => {
  await page.goto('./');
  await expect(page.getByText('No media yet')).toBeVisible();
  const png=await page.evaluate(()=>{
    const c=document.createElement('canvas'); c.width=320;c.height=180;
    const ctx=c.getContext('2d')!;ctx.fillStyle='#e06c38';ctx.fillRect(0,0,320,180);ctx.fillStyle='#31495a';ctx.fillRect(30,30,260,120);
    return c.toDataURL('image/png').split(',')[1];
  });
  await page.locator('input[type=file][multiple]').setInputFiles([
    {name:'scene.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')},
    {name:'tone.wav',mimeType:'audio/wav',buffer:toneWav()}
  ]);
  await expect(page.locator('.asset')).toHaveCount(2);
  await page.locator('.asset').filter({hasText:'scene.png'}).locator('button').click();
  await page.locator('.properties label').filter({hasText:'Duration'}).locator('input').fill('2');
  await page.locator('.asset').filter({hasText:'tone.wav'}).locator('button').click();
  await expect(page.locator('.timeline-status')).toContainText('2 clips');
  await page.getByLabel('Project title').fill('FoundyCuts smoke test');
  await expect(page.getByRole('status')).toHaveText('Saved locally');
  await page.reload();
  await expect(page.getByLabel('Project title')).toHaveValue('FoundyCuts smoke test');
  await expect(page.locator('.asset')).toHaveCount(2);
  await expect(page.locator('.timeline-status')).toContainText('2 clips');
  const saved = page.waitForEvent('download');
  await page.getByRole('button',{name:'Save project'}).click();
  const savedPath=info.outputPath('smoke.foundycuts');
  await (await saved).saveAs(savedPath);
  page.on('dialog',dialog=>dialog.accept());
  await page.getByRole('button',{name:'New project'}).click();
  await expect(page.getByText('No media yet')).toBeVisible();
  await page.locator('input[accept=".foundycuts"]').setInputFiles(savedPath);
  await expect(page.locator('.asset')).toHaveCount(2);
  await expect(page.getByLabel('Project title')).toHaveValue('FoundyCuts smoke test');
  const bounds=await page.locator('.screen').boundingBox();
  const controls=await page.locator('.transport').boundingBox();
  const fourth=await page.locator('.track-heading').last().boundingBox();
  const status=await page.locator('.timeline-status').boundingBox();
  expect(bounds!.y+bounds!.height).toBeLessThanOrEqual(controls!.y+1);
  expect(fourth!.y+fourth!.height).toBeLessThanOrEqual(status!.y+1);
  await page.screenshot({path:info.outputPath('editor.png')});
  await page.getByRole('button',{name:'Export',exact:true}).click();
  const exported=page.waitForEvent('download',{timeout:45000});
  await page.getByRole('button',{name:'Export video',exact:true}).click();
  const videoPath=info.outputPath('render.webm');
  await (await exported).saveAs(videoPath);
  const bytes=await readFile(videoPath);
  expect(bytes.length).toBeGreaterThan(1000);
  const dimensions=await page.evaluate(async base64=>{
    const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    const url=URL.createObjectURL(new Blob([bytes],{type:'video/webm'}));
    const v=document.createElement('video');
    try {
      await new Promise<void>((resolve,reject)=>{v.onloadedmetadata=()=>resolve();v.onerror=()=>reject(new Error('Invalid rendered video'));v.src=url;});
      return [v.videoWidth,v.videoHeight];
    } finally {URL.revokeObjectURL(url);}
  },bytes.toString('base64'));
  expect(dimensions).toEqual([1280,720]);
  await page.locator('input[type=file][multiple]').setInputFiles({name:'render.webm',mimeType:'video/webm',buffer:bytes});
  await expect(page.locator('.asset')).toHaveCount(3,{timeout:20000});
  await page.locator('.asset').filter({hasText:'render.webm'}).locator('button').click();
  await expect(page.locator('.timeline-status')).toContainText('3 clips');
  const added=page.locator('.clip').filter({hasText:'render.webm'});
  await added.click();
  await expect(page.locator('.selected-name')).toContainText('render.webm');
  // The clip starts after the original 2-second still. Seek into it and play.
  await page.locator('.ruler').click({position:{x:150,y:12}});
  await expect(page.locator('.screen video')).toBeVisible();
  await page.getByRole('button',{name:'Play',exact:true}).click();
  await expect(page.getByRole('button',{name:'Pause',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Pause',exact:true}).click();

});

test('create titles, animate a transform, use fades, manage tracks and render 1080p', async ({page},info) => {
  await page.goto('./');
  await expect(page.getByText('No media yet')).toBeVisible();
  await page.getByRole('button',{name:'Create title',exact:true}).click();
  await page.getByRole('textbox',{name:'Title text',exact:true}).fill('FoundyCuts titles');
  await page.getByRole('button',{name:'Add title',exact:true}).click();
  await expect(page.locator('.timeline-status')).toContainText('1 clips');
  await page.locator('.properties label').filter({hasText:'Duration'}).locator('input').fill('2');
  await page.getByLabel('Position X',{exact:true}).fill('0');
  await page.getByTitle('Add keyframe at playhead').click();
  await page.locator('.ruler').click({position:{x:64,y:12}});
  await page.getByLabel('Position X',{exact:true}).fill('25');
  await expect(page.locator('.keyframe')).toHaveCount(2);
  await page.getByLabel('Fade in',{exact:true}).fill('0.2');
  await page.getByLabel('brightness',{exact:true}).fill('1.25');
  await page.locator('.ruler').click({position:{x:32,y:12}});
  const transform = await page.locator('.screen img').evaluate(el=>(el as HTMLElement).style.transform);
  expect(transform).toContain('12.5%');
  await page.getByRole('button',{name:'Add video track',exact:true}).click();
  await expect(page.locator('.timeline-status')).toContainText('5 tracks');
  await page.getByRole('button',{name:'Duplicate clip',exact:true}).click();
  await expect(page.locator('.timeline-status')).toContainText('2 clips');
  await page.getByRole('button',{name:'Ripple delete',exact:true}).click();
  await expect(page.locator('.timeline-status')).toContainText('1 clips');
  // Move the remaining title between compatible video tracks via a real pointer drag.
  const clip=page.locator('.clip').first();
  const from=await clip.boundingBox(),to=await page.locator('.lane').first().boundingBox();
  await page.mouse.move(from!.x+18,from!.y+14);await page.mouse.down();
  await page.mouse.move(from!.x+18,to!.y+14,{steps:6});await page.mouse.up();
  await expect(page.locator('.lane').first().locator('.clip')).toHaveCount(1);
  await page.screenshot({path:info.outputPath('creative-workspace.png')});
  await page.getByRole('button',{name:'Export',exact:true}).click();
  await page.getByLabel('Resolution').selectOption('1080');
  const format=page.getByLabel('Export format');
  // MP4 is offered only when supported by the current browser.
  const offered=await format.locator('option').allTextContents();
  const mp4=offered.some(value=>value.includes('MP4'));
  if(mp4)await format.selectOption('mp4');
  const downloaded=page.waitForEvent('download',{timeout:45000});
  await page.getByRole('button',{name:'Export video',exact:true}).click();
  const path=info.outputPath(mp4?'creative.mp4':'creative.webm');
  await (await downloaded).saveAs(path);
  const bytes=await readFile(path);expect(bytes.length).toBeGreaterThan(1000);
  const dimensions=await page.evaluate(async ({base64,mime})=>{
    const data=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    const url=URL.createObjectURL(new Blob([data],{type:mime}));
    const v=document.createElement('video');
    try{await new Promise<void>((resolve,reject)=>{v.onloadedmetadata=()=>resolve();v.onerror=()=>reject(new Error('Invalid output'));v.src=url;});return [v.videoWidth,v.videoHeight];}finally{URL.revokeObjectURL(url);}
  },{base64:bytes.toString('base64'),mime:mp4?'video/mp4':'video/webm'});
  expect(dimensions).toEqual([1920,1080]);
});
