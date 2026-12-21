import { clipOpacity, clipVolume, projectDuration, sceneAt, type Clip, type MediaItem, type Track } from './model';

type Prepared = { image?: HTMLImageElement; element?: HTMLMediaElement; gain?: GainNode };
export type ExportSettings = { width: number; height: number; signal: AbortSignal; onProgress: (progress: number) => void };
const check = (signal: AbortSignal) => { if (signal.aborted) throw new DOMException('Export cancelled', 'AbortError'); };
function waitMedia(el: HTMLMediaElement, event: string, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timeout);
      el.removeEventListener(event, complete);
      el.removeEventListener('error', fail);
      signal.removeEventListener('abort', abort);
    };
    const complete = () => { cleanup(); resolve(); };
    const fail = () => { cleanup(); reject(new Error('A source media file could not be decoded.')); };
    const abort = () => { cleanup(); reject(new DOMException('Export cancelled', 'AbortError')); };
    const timeout = setTimeout(() => { cleanup(); reject(new Error('Timed out while preparing source media.')); }, 12000);
    el.addEventListener(event, complete, {once: true});
    el.addEventListener('error', fail, {once: true});
    signal.addEventListener('abort', abort, {once: true});
    if (signal.aborted) abort();
  });
}
const tick = () => new Promise<void>(resolve => setTimeout(resolve, 20));

export async function renderWebM(clips: Clip[], tracks: Track[], media: MediaItem[], settings: ExportSettings) {
  const {width, height, signal, onProgress} = settings;
  const duration = projectDuration(clips);
  if (!duration) throw new Error('The timeline is empty.');
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream || !window.AudioContext) throw new Error('This browser does not support video rendering with audio.');
  const mime = ['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'].find(type => MediaRecorder.isTypeSupported(type));
  if (!mime) throw new Error('WebM encoding is unavailable. Try a recent Chromium or Firefox browser.');
  if (document.hidden) throw new Error('Keep the editor tab visible during export.');
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d', {alpha: false});
  if (!ctx) throw new Error('Unable to initialize rendering canvas.');
  const audioContext = new AudioContext();
  const prepared = new Map<string, Prepared>();
  const destination = audioContext.createMediaStreamDestination();
  // A compressor controls peaks when multiple sources overlap.
  const master = audioContext.createDynamicsCompressor();
  master.connect(destination);
  let stream: MediaStream | undefined;
  let recorder: MediaRecorder | undefined;
  const chunks: BlobPart[] = [];
  let recorderError: Error | undefined;
  let active = new Set<string>();
  try {
    await audioContext.resume();
    check(signal);
    const visibleTrackIds = new Set(tracks.filter(track => !track.hidden).map(track => track.id));
    const assets = new Map(media.map(item => [item.id, item]));
    for (const clip of clips) {
      if (!visibleTrackIds.has(clip.trackId)) continue;
      check(signal);
      const item = assets.get(clip.mediaId);
      if (!item) throw new Error('A timeline source is missing.');
      if (item.type === 'image') {
        const image = new Image();
        prepared.set(clip.id, {image});
        image.src = item.url;
        await image.decode();
      } else {
        const element = document.createElement(item.type === 'video' ? 'video' : 'audio');
        prepared.set(clip.id, {element});
        element.preload = 'auto';
        if (element instanceof HTMLVideoElement) element.playsInline = true;
        const loaded = waitMedia(element, 'loadeddata', signal);
        element.src = item.url;
        element.load();
        await loaded;
        if (clip.inPoint > .01) {
          const seeked = waitMedia(element, 'seeked', signal);
          element.currentTime = Math.min(clip.inPoint, Math.max(0, element.duration - .001));
          await seeked;
        }
        const node = audioContext.createMediaElementSource(element);
        const gain = audioContext.createGain();
        gain.gain.value = 0;
        node.connect(gain);
        gain.connect(master);
        prepared.set(clip.id, {element, gain});
      }
    }
    check(signal);
    function draw(time: number, play: boolean) {
      const scene = sceneAt(clips, tracks, media, time);
      const audible = new Map(scene.audible.map(layer => [layer.clip.id, clipVolume(layer.clip)]));
      const live = [...scene.visual, ...scene.audible.filter(layer => layer.item.type === 'audio')];
      const nextActive = new Set(live.map(layer => layer.clip.id));
      for (const id of active) if (!nextActive.has(id)) {
        const source = prepared.get(id);
        source?.element?.pause();
        if (source?.gain) source.gain.gain.value = 0;
      }
      for (const layer of live) {
        const source = prepared.get(layer.clip.id);
        if (!source?.element) continue;
        if (source.gain) source.gain.gain.value = audible.get(layer.clip.id) ?? 0;
        const element = source.element;
        if (Math.abs(element.currentTime - layer.sourceTime) > .18 && !element.seeking) {
          element.currentTime = Math.min(Math.max(0, layer.sourceTime), Math.max(0, element.duration - .001));
        }
        if (play && element.paused && !element.ended) void element.play().catch(() => {
          recorderError = new Error('Browser prevented source playback during export.');
        });
      }
      active = nextActive;
      ctx!.fillStyle = '#000';
      ctx!.globalAlpha = 1;
      ctx!.fillRect(0, 0, width, height);
      for (const {clip} of scene.visual) {
        const source = prepared.get(clip.id);
        const element = source?.image ?? source?.element;
        if (!element || !(element instanceof HTMLImageElement || element instanceof HTMLVideoElement)) continue;
        const w = element instanceof HTMLImageElement ? element.naturalWidth : element.videoWidth;
        const h = element instanceof HTMLImageElement ? element.naturalHeight : element.videoHeight;
        if (!w || !h || (element instanceof HTMLVideoElement && element.readyState < 2)) continue;
        const scale = Math.min(width / w, height / h);
        ctx!.globalAlpha = clipOpacity(clip);
        ctx!.drawImage(element, (width-w*scale)/2, (height-h*scale)/2, w*scale, h*scale);
      }
      ctx!.globalAlpha = 1;
    }
    draw(0, false);
    stream = new MediaStream([...canvas.captureStream(30).getVideoTracks(), ...destination.stream.getAudioTracks()]);
    recorder = new MediaRecorder(stream, {mimeType: mime, videoBitsPerSecond: width >= 1920 ? 8_000_000 : 4_500_000, audioBitsPerSecond: 160_000});
    const done = new Promise<void>(resolve => {
      recorder!.onstop = () => resolve();
      recorder!.onerror = () => { recorderError = new Error('The browser recorder encountered an error.'); resolve(); };
    });
    recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
    recorder.start(250);
    const started = performance.now();
    while (true) {
      check(signal);
      if (recorderError) throw recorderError;
      if (document.hidden) throw new Error('Export stopped because the editor tab was hidden.');
      const time = (performance.now() - started) / 1000;
      if (time >= duration) break;
      draw(time, true);
      onProgress(Math.min(.99, time / duration));
      await tick();
    }
    prepared.forEach(source => { source.element?.pause(); if (source.gain) source.gain.gain.value = 0; });
    if (recorder.state !== 'inactive') recorder.stop();
    await done;
    check(signal);
    if (recorderError) throw recorderError;
    if (!chunks.length) throw new Error('The browser produced an empty recording.');
    onProgress(1);
    return new Blob(chunks, {type: 'video/webm'});
  } finally {
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    stream?.getTracks().forEach(track => track.stop());
    destination.stream.getTracks().forEach(track => track.stop());
    prepared.forEach(({element, gain}) => {
      element?.pause();
      element?.removeAttribute('src');
      element?.load();
      gain?.disconnect();
    });
    await audioContext.close();
  }
}
