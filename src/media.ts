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
    if (type === 'image') {
      const img = new Image();
      img.src = url;
      await img.decode();
      return {id:crypto.randomUUID(),file,name:file.name,type,url,duration:5};
    }
    const duration = await new Promise<number>((resolve, reject) => {
      const element = document.createElement(type === 'audio' ? 'audio' : 'video');
      element.preload = 'metadata';
      function cleanup() {
        clearTimeout(timeout);
        element.onloadedmetadata = element.ondurationchange = element.onseeked = element.onerror = null;
        element.removeAttribute('src');
        element.load();
      }
      function finish() {
        if (!Number.isFinite(element.duration) || element.duration <= 0) return false;
        const seconds = element.duration;
        cleanup();
        resolve(seconds);
        return true;
      }
      const timeout = setTimeout(() => {cleanup();reject(new Error(`Timed out inspecting ${file.name}`));},15000);
      element.onloadedmetadata = () => {
        if (finish()) return;
        // Locally recorded WebM files sometimes omit an explicit duration;
        // seeking beyond their end allows the browser to determine it.
        try {element.currentTime = 1e10;} catch { /* wait for metadata */ }
      };
      element.ondurationchange = finish;
      element.onseeked = finish;
      element.onerror = () => {cleanup();reject(new Error(`Cannot read ${file.name}`));};
      element.src = url;
    });
    return { id: crypto.randomUUID(), file, name: file.name, type, url, duration };
  } catch (error) { URL.revokeObjectURL(url); throw error; }
}
