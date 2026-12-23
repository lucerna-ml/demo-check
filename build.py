#!/usr/bin/env python3
"""Build demo-check: compile WebAssembly, inline it into index.html, make the test video and offline zip.

Needs: clang with the wasm32 target (and wasm-ld). Optional: ffmpeg (only if test-video.mp4 is missing),
node (to run the accuracy test), matplotlib (only if src/magma.hex is missing).
"""
import base64
import json
import os
import shutil
import subprocess
import sys
import zipfile

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, "src")


def run(cmd):
    print("+", " ".join(cmd))
    subprocess.run(cmd, check=True)


def compile_wasm():
    for variant, flags in (("base", []), ("simd", ["-msimd128"])):
        run(["clang", "--target=wasm32", "-O3", "-ffast-math", *flags, "-nostdlib",
             "-Wl,--no-entry", "-Wl,--export-dynamic", "-Wl,--strip-all",
             "-o", os.path.join(SRC, f"spectro-{variant}.wasm"), os.path.join(SRC, "spectro.c")])


def magma_hex():
    path = os.path.join(SRC, "magma.hex")
    if not os.path.exists(path):
        import numpy as np
        import matplotlib
        lut = (matplotlib.colormaps["magma"](np.linspace(0, 1, 256))[:, :3] * 255).round().astype(np.uint8)
        open(path, "w").write(lut.tobytes().hex())
    return open(path).read().strip()


def build_html():
    tpl = open(os.path.join(SRC, "index.template.html"), encoding="utf-8").read()
    core = open(os.path.join(SRC, "core.js"), encoding="utf-8").read()
    b64 = lambda v: base64.b64encode(open(os.path.join(SRC, f"spectro-{v}.wasm"), "rb").read()).decode()
    html = (tpl.replace("@CORE_JSON@", json.dumps(core))
               .replace("@WASM_BASE@", b64("base"))
               .replace("@WASM_SIMD@", b64("simd"))
               .replace("@MAGMA@", magma_hex()))
    for marker in ("@CORE_JSON@", "@WASM_BASE@", "@WASM_SIMD@", "@MAGMA@"):
        assert marker not in html, marker
    open(os.path.join(ROOT, "index.html"), "w", encoding="utf-8").write(html)
    print(f"index.html: {len(html) // 1024} KB")


def test_video():
    path = os.path.join(ROOT, "test-video.mp4")
    if os.path.exists(path):
        return
    if not shutil.which("ffmpeg"):
        sys.exit("test-video.mp4 is missing and ffmpeg isn't installed")
    run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
         "-f", "lavfi", "-i", "testsrc2=size=640x360:rate=25:duration=6",
         "-f", "lavfi", "-i", "aevalsrc=0.3*sin(2*PI*(200*t+150*t*t)):s=48000:d=6",
         "-c:v", "libx264", "-profile:v", "baseline", "-pix_fmt", "yuv420p", "-crf", "30",
         "-c:a", "aac", "-b:a", "64k", "-movflags", "+faststart", "-shortest", path])


def offline_zip():
    path = os.path.join(ROOT, "demo-check-offline.zip")
    files = ["index.html", "sw.js", "serve.py", "test-video.mp4", "README.md", "LICENSE"]
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        for f in files:
            z.write(os.path.join(ROOT, f), os.path.join("demo-check", f))
    print(f"demo-check-offline.zip: {os.path.getsize(path) // 1024} KB")


if __name__ == "__main__":
    compile_wasm()
    if shutil.which("node"):
        run(["node", os.path.join(ROOT, "tests", "check_wasm.js")])
    build_html()
    test_video()
    offline_zip()
