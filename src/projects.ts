import {transformKeys,transformLimits,type MediaItem,type ProjectDocument} from './model';

export type SavedProject = { doc: ProjectDocument; files: File[] };
const DB = 'foundycuts-v1';
const KEY = 'workspace';
const MAGIC = 'FCUTS001';
const MAX_MANIFEST = 8 * 1024 * 1024;
const MAX_ASSETS = 5000;
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const text = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 4096;

export function validDocument(value: unknown): value is ProjectDocument {
  if (!object(value) || value.version !== 1 || !text(value.title) || value.fps !== 30 || value.width !== 1920 || value.height !== 1080 ||
    !Array.isArray(value.tracks) || !Array.isArray(value.clips) || !Array.isArray(value.media) ||
    value.tracks.length > 64 || value.media.length > MAX_ASSETS || value.clips.length > 50000) return false;
  const tracks = new Map<string, string>();
  const assets = new Map<string, {type: string; duration: number}>();
  for (const track of value.tracks) {
    if (!object(track) || !text(track.id) || tracks.has(track.id) || !text(track.name) || !['video','audio'].includes(String(track.type)) || typeof track.muted !== 'boolean' || typeof track.hidden !== 'boolean') return false;
    tracks.set(track.id, String(track.type));
  }
  for (const item of value.media) {
    if (!object(item) || !text(item.id) || assets.has(item.id) || !text(item.name) ||
      !['audio','video','image'].includes(String(item.type)) || !finite(item.duration) || item.duration <= 0) return false;
    assets.set(item.id, {type: String(item.type), duration: item.duration});
  }
  const ids = new Set<string>();
  for (const clip of value.clips) {
    if (!object(clip) || !text(clip.id) || ids.has(clip.id) || !text(clip.mediaId) || !text(clip.trackId) || !text(clip.name) ||
       !finite(clip.start) || clip.start < 0 || !finite(clip.inPoint) || clip.inPoint < 0 ||
       !finite(clip.duration) || clip.duration <= 0 || clip.start + clip.duration > 86400) return false;
    const asset = assets.get(clip.mediaId), track = tracks.get(clip.trackId);
    if (!asset || !track || (asset.type === 'audio' ? track !== 'audio' : track !== 'video')) return false;
    if (asset.type !== 'image' && clip.inPoint + clip.duration > asset.duration + .101) return false;
    if (clip.muted !== undefined && typeof clip.muted !== 'boolean') return false;
    for (const key of ['opacity','volume']) if (clip[key] !== undefined && (!finite(clip[key]) || clip[key] < 0 || clip[key] > 1)) return false;
    for (const key of transformKeys) {
      const range=transformLimits[key],v=clip[key];
      if(v!==undefined&&(!finite(v)||v<range[0]||v>range[1])) return false;
    }
    for(const key of ['brightness','contrast','saturation']) if(clip[key]!==undefined&&(!finite(clip[key])||clip[key]<0||clip[key]>2))return false;
    for(const key of ['fadeIn','fadeOut']) if(clip[key]!==undefined&&(!finite(clip[key])||clip[key]<0||clip[key]>86400))return false;
    if(clip.keyframes!==undefined){
      if(!Array.isArray(clip.keyframes)||clip.keyframes.length>10000)return false;
      let last=-1;
      for(const frame of clip.keyframes){
        if(!object(frame)||!finite(frame.time)||frame.time<=last||frame.time<0||frame.time>86400)return false;
        for(const key of transformKeys){
          const v=frame[key],range=transformLimits[key];
          if(!finite(v)||v<range[0]||v>range[1])return false;
        }
        last=frame.time;
      }
    }
    ids.add(clip.id);
  }
  return true;
}

export function hydrateProject(saved: SavedProject): MediaItem[] {
  if (!validDocument(saved.doc) || !Array.isArray(saved.files) || saved.files.length !== saved.doc.media.length ||
    saved.files.some(file => !(file instanceof Blob))) throw new Error('Invalid or incomplete FoundyCuts project.');
  return saved.doc.media.map((meta, i) => {
    const raw = saved.files[i];
    const file = raw instanceof File ? raw : new File([raw], meta.name, {type: (raw as Blob).type});
    return {...meta, file, url: URL.createObjectURL(file)};
  });
}

async function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('projects');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Unable to open local project storage.'));
    request.onblocked = () => reject(new Error('Project storage is blocked by another tab.'));
  });
}

export async function readWorkspace(): Promise<SavedProject | undefined> {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const req = db.transaction('projects', 'readonly').objectStore('projects').get(KEY);
      req.onsuccess = () => resolve(req.result as SavedProject | undefined);
      req.onerror = () => reject(req.error);
    });
  } finally { db.close(); }
}

export async function writeWorkspace(saved: SavedProject): Promise<void> {
  const db = await database();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('projects', 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onabort = tx.onerror = () => reject(tx.error ?? new Error('Local storage could not save the project.'));
      tx.objectStore('projects').put(saved, KEY);
    });
  } finally { db.close(); }
}

/** Portable project: magic, little-endian manifest byte length, UTF-8 JSON, raw media in manifest order. */
export function encodeProject(saved: SavedProject): Blob {
  if (!validDocument(saved.doc) || saved.doc.media.length !== saved.files.length) throw new Error('Invalid project.');
  const manifest = new TextEncoder().encode(JSON.stringify({
    doc: saved.doc, files: saved.files.map(file => ({size: file.size, type: file.type, lastModified: file.lastModified}))
  }));
  if (manifest.length > MAX_MANIFEST) throw new Error('Project manifest is too large.');
  const header = new Uint8Array(12);
  header.set(new TextEncoder().encode(MAGIC));
  new DataView(header.buffer).setUint32(8, manifest.length, true);
  return new Blob([header, manifest, ...saved.files], {type: 'application/octet-stream'});
}

export async function decodeProject(blob: Blob): Promise<SavedProject> {
  if (blob.size < 12) throw new Error('Not a FoundyCuts project.');
  const header = await blob.slice(0, 12).arrayBuffer();
  if (new TextDecoder().decode(header.slice(0, 8)) !== MAGIC) throw new Error('Unsupported project format. Open a .foundycuts project.');
  const length = new DataView(header).getUint32(8, true);
  if (!length || length > MAX_MANIFEST || 12 + length > blob.size) throw new Error('Damaged project manifest.');
  const data: unknown = JSON.parse(await blob.slice(12, 12 + length).text());
  if (!object(data) || !validDocument(data.doc) || !Array.isArray(data.files) || data.files.length !== data.doc.media.length) throw new Error('Invalid project structure.');
  let offset = 12 + length;
  const files = data.files.map((item: unknown, i: number) => {
    if (!object(item) || !finite(item.size) || !Number.isSafeInteger(item.size) || item.size < 0 || offset + item.size > blob.size ||
        typeof item.type !== 'string' || item.type.length > 255 || !finite(item.lastModified)) throw new Error('Invalid media entry.');
    const file = new File([blob.slice(offset, offset + item.size)], (data.doc as ProjectDocument).media[i].name, {type: item.type, lastModified: item.lastModified});
    offset += item.size;
    return file;
  });
  if (offset !== blob.size) throw new Error('Unexpected project data.');
  return {doc: data.doc, files};
}
