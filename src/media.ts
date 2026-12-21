import type { MediaItem, MediaType } from './model';
function inferType(file: File): MediaType | null {
  if (file.type.startsWith('video/')) return 'video';
  if (file.type.startsWith('audio/')) return 'audio';
  if (file.type.startsWith('image/')) return 'image';
  return null;
}
export async function importMedia(file: File): Promise<MediaItem> {
  const type = inferType(file);
  if (!type) throw new Error(`Unsupported file type: ${file.name}`);
  const url = URL.createObjectURL(file);
  try {
    if (type === 'image') return { id: crypto.randomUUID(), file, name: file.name, type, url, duration: 5 };
    const duration = await new Promise<number>((resolve, reject) => {
      const element = document.createElement(type === 'audio' ? 'audio' : 'video');
      const timeout = setTimeout(() => { element.removeAttribute('src'); element.load(); reject(new Error(`Timed out inspecting ${file.name}`)); }, 15000);
      element.preload = 'metadata';
      element.onloadedmetadata = () => { clearTimeout(timeout); resolve(Number.isFinite(element.duration) ? element.duration : 0); element.removeAttribute('src'); element.load(); };
      element.onerror = () => { clearTimeout(timeout); reject(new Error(`Cannot read ${file.name}`)); };
      element.src = url;
    });
    return { id: crypto.randomUUID(), file, name: file.name, type, url, duration };
  } catch (error) { URL.revokeObjectURL(url); throw error; }
}