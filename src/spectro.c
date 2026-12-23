// Log-mel spectrogram in freestanding WebAssembly (no libc, no imports).
// Built twice: baseline and with -msimd128. Tables (window, twiddles,
// bit-reversal, mel weights) are computed in JavaScript and passed in.

#include <stdint.h>

#define EXPORT __attribute__((visibility("default")))

extern unsigned char __heap_base;
static uintptr_t heap_ptr = 0;

EXPORT void reset(void) { heap_ptr = (uintptr_t)&__heap_base; }

EXPORT void *alloc(uint32_t n) {
  if (!heap_ptr) reset();
  heap_ptr = (heap_ptr + 15u) & ~(uintptr_t)15u;
  uintptr_t p = heap_ptr;
  heap_ptr += n;
  uint32_t need = (uint32_t)((heap_ptr + 65535u) / 65536u);
  uint32_t have = (uint32_t)__builtin_wasm_memory_size(0);
  if (need > have) {
    if (__builtin_wasm_memory_grow(0, need - have) == (uint32_t)-1) return 0;
  }
  return (void *)p;
}

// log10 without libm: split off the exponent, reduce the mantissa to
// [sqrt(1/2), sqrt(2)), then use the atanh series. Error is below 1e-6.
static inline float fast_log10(float x) {
  union { float f; uint32_t i; } v = { x };
  int e = (int)((v.i >> 23) & 255u) - 127;
  v.i = (v.i & 0x007FFFFFu) | 0x3F800000u;
  float m = v.f;
  if (m > 1.41421356f) { m *= 0.5f; e += 1; }
  float t = (m - 1.0f) / (m + 1.0f), t2 = t * t;
  float ln_m = 2.0f * t * (1.0f + t2 * (0.33333333f + t2 * (0.2f + t2 * (0.14285714f + t2 * 0.11111111f))));
  return ((float)e * 0.69314718f + ln_m) * 0.43429448f;
}

// Returns the number of frames written to out (frames x n_mels, row-major).
// scratch must hold 2*nfft + (nfft/2+1) floats.
EXPORT int spectrogram(const float *audio, int n_samples, int win, int hop, int nfft,
                       const float *window, const float *cos_t, const float *sin_t,
                       const int *bitrev, const float *mel_w, int n_mels,
                       float *out, float *scratch) {
  if (n_samples < win) return 0;
  int frames = 1 + (n_samples - win) / hop;
  int nbins = nfft / 2 + 1;
  float *re = scratch;
  float *im = scratch + nfft;
  float *pw = scratch + 2 * nfft;

  for (int f = 0; f < frames; f++) {
    const float *x = audio + (long)f * hop;
    for (int i = 0; i < nfft; i++) { re[i] = 0.0f; im[i] = 0.0f; }
    for (int i = 0; i < win; i++) re[bitrev[i]] = x[i] * window[i];

    for (int size = 2; size <= nfft; size <<= 1) {
      int half = size >> 1;
      int step = nfft / size;
      for (int i = 0; i < nfft; i += size) {
        for (int j = 0; j < half; j++) {
          float wr = cos_t[j * step];
          float wi = -sin_t[j * step];
          int a = i + j, b = a + half;
          float tr = wr * re[b] - wi * im[b];
          float ti = wr * im[b] + wi * re[b];
          re[b] = re[a] - tr; im[b] = im[a] - ti;
          re[a] += tr;        im[a] += ti;
        }
      }
    }

    for (int k = 0; k < nbins; k++) pw[k] = re[k] * re[k] + im[k] * im[k];

    float *o = out + (long)f * n_mels;
    for (int m = 0; m < n_mels; m++) {
      const float *w = mel_w + (long)m * nbins;
      float acc = 0.0f;
      for (int k = 0; k < nbins; k++) acc += w[k] * pw[k];
      o[m] = fast_log10(acc + 1e-10f);
    }
  }
  return frames;
}
