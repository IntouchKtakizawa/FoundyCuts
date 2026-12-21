# FoundyCuts

A local-first, browser-based video editing workspace by DevFoundy.

## v0.2.0 — technical preview

- Import local video, audio and image files; drag media onto four editing tracks.
- Non-destructive trimming, splitting, movement, snapping, playhead scrubbing, zoom and undo/redo.
- Layered program monitor with opacity and per-clip volume; track visibility and mute.
- IndexedDB autosave recovers the current workspace and its source media after reload.
- Portable `.foundycuts` project files contain the edit data **and original media bytes**. Open them from the editor. Download a backup before starting a new project or clearing site data.
- WebM export at 720p or 1080p, with composited visual layers and mixed audio, progress and cancellation.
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

The unit tests cover timeline maths, layer ordering and portable-project validation and byte-perfect round trips. The Chromium smoke test exercises importing images/audio, trimming, restoring an autosaved workspace, portable save/open, rendering WebM, reimporting the render as video, and playback. A local render was independently checked with FFprobe for video and audio streams and with FFmpeg for a non-silent audio signal.

### Shortcuts

| Key | Action |
|---|---|
| Space | Play / pause |
| S | Split selected clip at playhead |
| Delete | Delete selected clip |
| Ctrl/Cmd + Z | Undo |
| Ctrl/Cmd + Shift + Z | Redo |
| Ctrl/Cmd + S | Download portable project |
| Left / Right | Step frame |
| Escape | Pause playback |

### Limitations

This is a technical preview, not a production-grade NLE. Supported media formats depend on your browser. Chromium has been tested; Safari/Firefox and 1080p export still need independent checks. The exporter renders approximately in real time, requires the tab to stay visible, and is not reliably frame-accurate. Audio mixing uses browser media elements and Web Audio, not offline sample-accurate mixing. Long projects and many clips may consume substantial memory because export prepares each clip separately. MP4, transitions, rich titles, keyframes, proxy media and waveforms are still planned.

Local autosave is best effort, stores one workspace per browser origin, and can fail if storage is full or unavailable; it is not instant and does not synchronize between tabs or devices. Download a portable backup before closing after changes or clearing browser data. Portable project files are not compressed and include the original media; treat them as private if your sources are private. Use media you have permission to edit.

### Deployment

Vite uses the GitHub Pages base path `/FoundyCuts/`. Set **Settings → Pages → Build and deployment → GitHub Actions**. The deployment workflow builds and tests the project before publishing from main. The development branch is not published automatically.

### Architecture and next milestones

See [HANDOFF.md](HANDOFF.md) for implementation details and priorities. See [LICENSE](LICENSE) for the repository license.
