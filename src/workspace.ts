import { useEffect, useState } from 'react';
import { hydrateProject, readWorkspace, writeWorkspace, type SavedProject } from './projects';
import { useEditor } from './store';

export function snapshot(): SavedProject {
  const state = useEditor.getState();
  return {doc: state.document(), files: state.media.map(item => item.file)};
}
let saveQueue = Promise.resolve();
function enqueueSave(project: SavedProject): Promise<void> {
  const operation = saveQueue.then(() => writeWorkspace(project));
  saveQueue = operation.catch(() => {});
  return operation;
}

export function useWorkspace() {
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState('Opening local project…');
  useEffect(() => {
    let active = true, enabled = false, timer: ReturnType<typeof setTimeout> | undefined, revision = 0;
    const save = () => {
      if (!enabled) return;
      clearTimeout(timer);
      timer = undefined;
      const current = ++revision;
      setStatus('Saving locally…');
      void enqueueSave(snapshot()).then(() => {
        if (active && revision === current) setStatus('Saved locally');
      }, () => {
        if (active && revision === current) setStatus('Local save failed — download a project backup');
      });
    };
    const unsubscribe = useEditor.subscribe((state, previous) => {
      if (!enabled || (state.title === previous.title && state.media === previous.media &&
          state.clips === previous.clips && state.tracks === previous.tracks)) return;
      clearTimeout(timer);
      revision++;
      setStatus('Unsaved changes');
      timer = setTimeout(save, 500);
    });
    const onHidden = () => { if (document.hidden && timer !== undefined) save(); };
    document.addEventListener('visibilitychange', onHidden);
    void readWorkspace().then(saved => {
      if (!active) return;
      if (saved) useEditor.getState().restore(saved.doc, hydrateProject(saved));
      enabled = true;
      setStatus('Saved locally');
    }).catch(() => {
      if (active) setStatus('Local storage unavailable — download a project backup');
      // Do not overwrite unreadable storage with a blank project.
    }).finally(() => { if (active) setReady(true); });
    return () => {
      active = false;
      clearTimeout(timer);
      unsubscribe();
      document.removeEventListener('visibilitychange', onHidden);
    };
  }, []);
  return {ready, status};
}
