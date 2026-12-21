# FoundyCuts engineering handoff

## Current milestone — 0.2

The editor is a React/TypeScript/Vite application. Zustand owns editable project state; source files stay local.

| Module | Responsibility |
|---|---|
| `src/model.ts` | Timeline maths, clip ranges, visual ordering and shared audible-layer selection |
| `src/store.ts` | Project actions, non-destructive edits and undo/redo history |
| `src/media.ts` | Browser decoding, duration inspection and object URLs |
| `src/projects.ts` | IndexedDB workspace persistence and portable binary project encoding/validation |
| `src/workspace.ts` | Debounced autosave, initial recovery, serialized writes |
| `src/preview.tsx` | Layered browser media preview and synchronized audio/video |
| `src/export.ts` | Real-time canvas compositor, Web Audio mixer, MediaRecorder, progress, abort/cleanup |
| `src/App.tsx` | Desktop editing workspace and editing interactions |
| `tests/editor.e2e.ts` | End-to-end project and render smoke test |

## Priorities for the next agent

1. Replace per-clip real-time rendering with a bounded media decoder/cache and deterministic frame scheduler. Establish audio/video sync and frame-accuracy tests before promising professional exports.
2. Add audio waveform and video thumbnail caching, source relinking, and reliable timeline performance for long projects.
3. Add cross-track drag movement, ripple edits, duplication, keyboard navigation and collision policies.
4. Add transform controls (position/scale/rotation), text, transitions and keyframe evaluation shared by preview and export.
5. Explore MP4 export with capability detection or a worker-based muxer. Keep WebM as a fallback.
6. Improve storage: separate content-addressed assets from project metadata, multi-project workspace, quota feedback and cross-tab conflict control.

## Engineering rules

- Preserve the local-first approach. Do not upload users' media without explicit opt-in.
- Keep source files immutable and reuse clip references. Avoid introducing separate, conflicting preview and export time models.
- Test each vertical slice. Do not advertise a feature until it works.
- Test in Chromium, Safari and Firefox; support different platforms through capability detection.
- Keep user changes on the development branch until verification and review.
