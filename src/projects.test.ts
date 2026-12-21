import { describe, expect, it } from 'vitest';
import { decodeProject, encodeProject, validDocument } from './projects';
import { initialTracks, type ProjectDocument } from './model';

const doc: ProjectDocument = {
  version: 1, title:'Test video', fps:30,width:1920,height:1080,tracks:initialTracks,
  media:[{id:'asset',name:'test.png',type:'image',duration:5}],
  clips:[{id:'clip',mediaId:'asset',trackId:'v1',name:'test.png',start:0,inPoint:0,duration:3,opacity:.7}]
};
describe('portable projects', () => {
  it('preserves project metadata and exact source bytes', async () => {
    const file = new File([new Uint8Array([12,34,56,78])],'test.png',{type:'image/png',lastModified:1000});
    const result = await decodeProject(encodeProject({doc,files:[file]}));
    expect(result.doc).toEqual(doc);
    expect(result.files[0].type).toBe('image/png');
    expect(result.files[0].name).toBe('test.png');
    expect(new Uint8Array(await result.files[0].arrayBuffer())).toEqual(new Uint8Array([12,34,56,78]));
  });
  it('rejects unknown asset IDs and invalid opacity', () => {
    expect(validDocument({...doc, clips:[{...doc.clips[0], mediaId:'missing'}]})).toBe(false);
    expect(validDocument({...doc, clips:[{...doc.clips[0], opacity:2}]})).toBe(false);
  });
  it('rejects truncated data and non-project files', async () => {
    const blob = encodeProject({doc,files:[new File(['source'],'test.png')]});
    await expect(decodeProject(blob.slice(0,-1))).rejects.toThrow();
    await expect(decodeProject(new Blob(['not a project']))).rejects.toThrow();
  });
});
