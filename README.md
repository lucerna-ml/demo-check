# demo-check

A single web page that checks whether a computer's browser can run an offline, in-browser speech demo, and reports what it finds.

**Privacy:** everything runs on the computer that opens the page. No analytics, no external files, no network requests beyond the page's own files. Dropped files never leave the computer.

## What it checks

- Browser, operating system, CPU threads, memory (as far as the browser reports), screen
- WebAssembly, SIMD and threads (cross-origin isolation)
- Web Workers, WebGPU (optional), WebGL renderer, Web Audio, AudioWorklet
- Audio and video formats, browser storage, microphone permission (without asking for it)
- A speed test: a WebAssembly log-mel spectrogram on one core, with SIMD, and on all cores
- A spectrogram of any dropped audio or video file, synced to playback
- Playback of a short MP4 test video (the last-resort fallback)

It ends with a plain-text report to copy into an email.

## Three ways to run it

1. **On the web.** Open the hosted page. On GitHub Pages, a small service worker (`sw.js`) adds the headers needed for WebAssembly threads; the page reloads itself once on the first visit. On Cloudflare Pages or Netlify, the `_headers` file does it directly.
2. **Offline with Python.** Download `demo-check-offline.zip`, unzip it, and run in that folder:
   - macOS / Linux: `python3 serve.py`
   - Windows: `py serve.py`

   It opens `http://127.0.0.1:8000`. The server uses only Python's standard library and listens only on this computer.
3. **Recorded video.** If neither works, the page's video test shows whether the computer can play an MP4 recording.

Opening `index.html` directly (double-click) also works as a limited check: everything except WebAssembly threads and the service worker.

## Hosting

- **GitHub Pages:** Settings → Pages → Deploy from a branch → `main`, folder `/ (root)`.
- **Cloudflare Pages or Netlify:** connect the repo; no build command; output directory is the repo root. `_headers` is picked up automatically.

The site is static. `.nojekyll` stops GitHub from processing it.

## Building

`index.html` is generated, with the WebAssembly embedded so the page also works when opened directly:

```
python3 build.py
```

Needs `clang` with the `wasm32` target. `node` runs the accuracy test (`tests/check_wasm.js`), which compares the WebAssembly spectrogram with a double-precision reference. `ffmpeg` is needed only if `test-video.mp4` is missing.

| File | Purpose |
|---|---|
| `src/spectro.c` | Log-mel spectrogram (FFT + mel filterbank) in freestanding C, built with and without SIMD |
| `src/core.js` | Shared tables, WebAssembly runner and benchmark (page, workers and tests) |
| `src/index.template.html` | Page source |
| `index.html` | Built page (committed, served as-is) |
| `sw.js` | Adds isolation headers on hosts that can't set them |
| `_headers` | Isolation headers for Cloudflare Pages / Netlify |
| `serve.py` | Local server for the offline copy |
| `test-video.mp4` | 6-second H.264/AAC test clip |
| `demo-check-offline.zip` | Offline download, built by `build.py` |

## License

MIT
