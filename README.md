# FoundyCuts 🎬

A local-first, browser-based video editing studio by DevFoundy. Built with React, TypeScript, Vite and Zustand.

## Status: v0.1.0 technical preview

The first milestone delivers:
- Import of local video, audio and still-image assets.
- Four-track timeline with drag/drop, clip movement, left/right trim, selection and snapping.
- Program monitor and simple audio preview with a transport and timecode.
- Split at playhead, delete, undo/redo, timeline zoom and track mute/visibility.
- Inspector with numeric position, in-point and duration controls.
- Save a **metadata-only** project JSON (it does **not** embed media and cannot yet reopen saved projects).
- Experimental **silent WebM** export via Canvas and MediaRecorder.
- Pure timeline functions and basic unit tests.
- GitHub Pages deployment workflow.

**Important:** This is not yet a production video editor. No reliable multitrack audio mixing, MP4 export, background rendering, transitions, effects, project reopening, permanent autosave or media relinking. Editing state is lost upon reload unless manually saved as timeline metadata. Export is performed in approximate real time and may be slow or frame-inaccurate. The preview/export shows only the top active visible video track; overlapping visuals are not composited.

## Development

```bash
npm install
npm run dev
npm run test
npm run build
```

## Shortcuts

| Key | Action |
|---|---|
| Space | Play/pause |
| S | Split selected clip at playhead |
| Delete | Remove selected clip |
| Ctrl/Cmd + Z | Undo |
| Ctrl/Cmd + Shift + Z | Redo |
| Ctrl/Cmd + S | Download project metadata JSON |
| Left/Right | Step frame |

Use only videos/audio you have rights to edit.

## Deployment

The Vite base path is `/FoundyCuts/`, appropriate for a GitHub Pages project website. A workflow is provided in `.github/workflows/deploy.yml`. Set **Settings → Pages → Build and deployment → Source: GitHub Actions** to activate. Deployment has not yet been verified.

## Next engineering milestones

**0.2** Persistent OPFS/IndexedDB media, correct reopen/relink, thumbnails, ripple editing and media lifecycle.

**0.3** A properly composited multitrack preview, Web Audio mix graph and audio in export.

**0.4** Transitions, keyframes, titles, transform controls and colour grading.

**0.5** Robust WebCodecs/rendering pipeline, proxy playback, performant seeking, MP4 when supported and export cancel/retry.

**1.0** Cross-browser QA, accessibility, performance benchmarks and documentation.

## License

See the existing [LICENSE](LICENSE).
