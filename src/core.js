// Shared DSP helpers. Used on the page, inside Web Workers (via toString), and by tests in Node.
var DC = (function () {
  function makeTables(sr, win, hop, nfft, nMels, fmin, fmax) {
    var nbins = nfft / 2 + 1, i, k, m;
    var window = new Float32Array(win);
    for (i = 0; i < win; i++) window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / win);
    var cos = new Float32Array(nfft / 2), sin = new Float32Array(nfft / 2);
    for (k = 0; k < nfft / 2; k++) { cos[k] = Math.cos((2 * Math.PI * k) / nfft); sin[k] = Math.sin((2 * Math.PI * k) / nfft); }
    var bits = Math.round(Math.log2(nfft)), bitrev = new Int32Array(nfft);
    for (i = 0; i < nfft; i++) { var r = 0, x = i; for (var b = 0; b < bits; b++) { r = (r << 1) | (x & 1); x >>= 1; } bitrev[i] = r; }
    var mel = function (f) { return 1127 * Math.log(1 + f / 700); };
    var imel = function (q) { return 700 * (Math.exp(q / 1127) - 1); };
    var lo = mel(fmin), hi = mel(fmax), pts = [];
    for (i = 0; i < nMels + 2; i++) pts.push(imel(lo + ((hi - lo) * i) / (nMels + 1)));
    var W = new Float32Array(nMels * nbins);
    for (m = 0; m < nMels; m++) {
      var l = pts[m], c = pts[m + 1], rr = pts[m + 2];
      for (k = 0; k < nbins; k++) {
        var f = (k * sr) / nfft, w = 0;
        if (f > l && f < c) w = (f - l) / (c - l);
        else if (f >= c && f < rr) w = (rr - f) / (rr - c);
        W[m * nbins + k] = w;
      }
    }
    return { sr: sr, win: win, hop: hop, nfft: nfft, nMels: nMels, nbins: nbins, window: window, cos: cos, sin: sin, bitrev: bitrev, W: W };
  }

  function createRunner(instance, T) {
    var ex = instance.exports;
    return function run(audio) {
      ex.reset();
      var nS = audio.length;
      var frames = nS < T.win ? 0 : 1 + Math.floor((nS - T.win) / T.hop);
      var pA = ex.alloc(nS * 4), pWin = ex.alloc(T.win * 4), pC = ex.alloc(T.nfft * 2), pS = ex.alloc(T.nfft * 2);
      var pB = ex.alloc(T.nfft * 4), pW = ex.alloc(T.W.length * 4), pO = ex.alloc(Math.max(1, frames * T.nMels) * 4);
      var pScr = ex.alloc((2 * T.nfft + T.nbins) * 4);
      if (!pScr) throw new Error("WebAssembly out of memory");
      var buf = ex.memory.buffer;
      new Float32Array(buf, pA, nS).set(audio);
      new Float32Array(buf, pWin, T.win).set(T.window);
      new Float32Array(buf, pC, T.nfft / 2).set(T.cos);
      new Float32Array(buf, pS, T.nfft / 2).set(T.sin);
      new Int32Array(buf, pB, T.nfft).set(T.bitrev);
      new Float32Array(buf, pW, T.W.length).set(T.W);
      var n = ex.spectrogram(pA, nS, T.win, T.hop, T.nfft, pWin, pC, pS, pB, pW, T.nMels, pO, pScr);
      return new Float32Array(ex.memory.buffer, pO, n * T.nMels).slice();
    };
  }

  // Seconds of 16 kHz audio turned into a spectrogram per second of wall time.
  function bench(run, sr, ms) {
    var secs = 10, audio = new Float32Array(sr * secs), s = 12345;
    for (var i = 0; i < audio.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; audio[i] = (s / 0x7fffffff - 0.5) * 0.1; }
    run(audio);
    var t0 = performance.now(), n = 0;
    do { run(audio); n++; } while (performance.now() - t0 < ms);
    return (n * secs) / ((performance.now() - t0) / 1000);
  }

  return { makeTables: makeTables, createRunner: createRunner, bench: bench };
})();
if (typeof module !== "undefined") module.exports = DC;
