// Compare the WebAssembly spectrogram with a float64 JavaScript reference, then benchmark both builds.
const fs = require("fs"), path = require("path");
const DC = require(path.join(__dirname, "../src/core.js"));
const T = DC.makeTables(16000, 400, 160, 512, 80, 20, 7600);
const sr = 16000, n = sr * 2, audio = new Float32Array(n);
for (let i = 0; i < n; i++) { const t = i / sr; audio[i] = 0.3 * Math.sin(2 * Math.PI * (200 * t + 900 * t * t)) + 0.05 * Math.sin(2 * Math.PI * 3000 * t); }
function reference(frameIdx) {
  const out = new Float64Array(T.nMels), pw = new Float64Array(T.nbins);
  for (let k = 0; k < T.nbins; k++) {
    let re = 0, im = 0;
    for (let i = 0; i < T.win; i++) { const x = audio[frameIdx * T.hop + i] * T.window[i]; re += x * Math.cos(2 * Math.PI * k * i / T.nfft); im -= x * Math.sin(2 * Math.PI * k * i / T.nfft); }
    pw[k] = re * re + im * im;
  }
  for (let m = 0; m < T.nMels; m++) { let a = 0; for (let k = 0; k < T.nbins; k++) a += T.W[m * T.nbins + k] * pw[k]; out[m] = Math.log10(a + 1e-10); }
  return out;
}
(async () => {
  for (const v of ["base", "simd"]) {
    const bytes = fs.readFileSync(path.join(__dirname, `../src/spectro-${v}.wasm`));
    const { instance } = await WebAssembly.instantiate(bytes);
    const run = DC.createRunner(instance, T);
    const out = run(audio);
    const frames = out.length / T.nMels;
    let maxErr = 0;
    // Compare bins within 60 dB of the frame's peak; below that, float32 rounding noise dominates
    // and the display clips it anyway.
    let floorErr = 0;
    for (const f of [0, 17, 100, frames - 1]) {
      const ref = reference(f), peak = Math.max(...ref);
      for (let m = 0; m < T.nMels; m++) {
        const e = Math.abs(ref[m] - out[f * T.nMels + m]);
        if (ref[m] > peak - 6) maxErr = Math.max(maxErr, e); else floorErr = Math.max(floorErr, e);
      }
    }
    const x = DC.bench(run, sr, 1500);
    console.log(`${v}: frames=${frames} max|log10 err| (top 60 dB)=${maxErr.toExponential(2)} (below)=${floorErr.toExponential(2)} speed=${x.toFixed(0)}x realtime`);
    if (maxErr > 1e-3) { console.error("FAIL: mismatch"); process.exit(1); }
  }
  console.log("OK");
})();
