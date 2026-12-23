# demo-check

A small web page that checks whether a computer can run an in-browser demo.

1. Open the page and play the video.
2. Say whether you heard the tone.
3. Optional, if microphones are allowed on the computer: test the microphone. The page listens for five seconds and keeps only the loudest level.
4. Copy the report into an email.

It reports the browser, operating system, CPU threads, memory, graphics and screen, and whether WebAssembly (with SIMD, threads and 1 GB of memory) works. It also times a two-second animation; keep the tab visible while it runs. Browsers limit some of this: Chrome and Edge round the memory figure, and Firefox and Safari don't report it.

Nothing is installed or recorded, and the page sends nothing anywhere.

| File | Purpose |
|---|---|
| `index.html` | The whole page; no build step |
| `sw.js` | Adds the headers WebAssembly threads need, which GitHub Pages can't set |
| `test-video.mp4` | 6-second H.264/AAC clip |

To run it locally: `python -m http.server`, then open `http://localhost:8000`.

## License

MIT
