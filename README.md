# FoundyCuts

A local-first, browser-based video editing workspace by DevFoundy.

## v0.3.0 — public beta

- Import local video, audio and image files; drag media onto up to 16 editing tracks. Media thumbnails and audio waveform previews appear automatically.
- Create transparent PNG title cards and animate them with source-time keyframes.
- Position, scale, rotate, adjust opacity, brightness, contrast and saturation; preview and export share the same transform evaluation.
- Fade clips in and out (overlap layers to dissolve), duplicate, move between compatible tracks and ripple-delete on a track.
- Non-destructive trimming, splitting, movement, snapping, playhead scrubbing, zoom and undo/redo.
- Layered program monitor with opacity and per-clip volume; track visibility and mute.
- IndexedDB autosave recovers the current workspace and its source media after reload.
- Portable `.foundycuts` project files contain the edit data **and original media bytes**. Open them from the editor. Download a backup before starting a new project or clearing site data.
- 720p or 1080p WebM export with compositing and mixed audio, progress and cancellation. Native MP4 is offered only if the browser advertises compatible H.264/AAC encoding and playback; output is checked for a valid video stream before download.
- No media uploads or external font requests. Processing happens on your device.

### Development

Use Node 22 or later.

```bash
npm ci
npm run dev
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Unit tests cover timeline maths, layer ordering, source-time keyframe interpolation, fades and portable-project validation. The Chromium smoke tests exercise importing images/audio, trimming, restore and portable-project reopening, mixed-media WebM export, reimport/playback, title generation, animation, track creation, cross-track movement, ripple delete and Full HD rendering. A local render was independently checked with FFprobe for video and audio streams and with FFmpeg for a non-silent audio signal.

### Shortcuts

| Key | Action |
|---|---|
| Space | Play / pause |
| S | Split selected clip at playhead |
| Delete | Delete selected clip |
| Shift + Delete | Ripple-delete on selected track |
| Ctrl/Cmd + D | Duplicate selected clip |
| Ctrl/Cmd + Z | Undo |
| Ctrl/Cmd + Shift + Z | Redo |
| Ctrl/Cmd + S | Download portable project |
| Left / Right | Step frame |
| Escape | Pause playback |

### Limitations

This is a public beta, not a production-grade NLE. Supported media formats depend on your browser. Chromium is the tested browser; Firefox and Safari still need independent compatibility checks. The exporter renders approximately in real time, requires the tab to stay visible, and is not reliably frame-accurate. Audio mixing uses browser media elements and Web Audio, not offline sample-accurate mixing. Long projects and many clips may consume substantial memory because export prepares each clip separately. Titles are rendered into transparent PNG assets, rather than editable text layers. Fades and keyframes are linear; advanced transition types, precise offline rendering, proxy media, multi-project organization and professional colour grading remain future work. Audio waveform previews are best effort for audio files up to 48 MiB. MP4 availability is platform-dependent; WebM remains the tested fallback.

Local autosave is best effort, stores one workspace per browser origin, and can fail if storage is full or unavailable; it is not instant and does not synchronize between tabs or devices. Download a portable backup before closing after changes or clearing browser data. Portable project files are not compressed and include the original media; treat them as private if your sources are private. Use media you have permission to edit.

### Deployment

Vite uses the GitHub Pages base path `/FoundyCuts/`. Set **Settings → Pages → Build and deployment → GitHub Actions**. The deployment workflow builds and tests the project before publishing from main. The development branch is not published automatically.

### Architecture and next milestones

See [HANDOFF.md](HANDOFF.md) for implementation details and priorities. See [LICENSE](LICENSE) for the repository license.
