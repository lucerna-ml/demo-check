"""Load demo-check in Chrome three ways and print what the page reports.

  A: serve.py (real COOP/COEP headers)
  B: plain http.server without headers (like GitHub Pages; the service worker must add them)
  C: file:// (opened directly)
"""
import os
import subprocess
import sys
import time

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "tests", "out")
os.makedirs(OUT, exist_ok=True)


def start(cmd):
    p = subprocess.Popen(cmd, cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.0)
    return p


def exercise(browser, url, tag):
    ctx = browser.new_context(viewport={"width": 1100, "height": 900})
    page = ctx.new_page()
    errors, external = [], []
    origin = url.rsplit("/", 1)[0]

    def check_request(req):
        u = req.url
        if not (u.startswith(origin) or u.startswith("blob:") or u.startswith("data:")):
            external.append(u)

    page.on("request", check_request)
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(url)
    page.wait_for_function("document.getElementById('report').value.includes('Rating:')", timeout=60000)
    page.click("#gen")
    page.wait_for_function("document.getElementById('spec-info').textContent.includes('real time')", timeout=30000)
    page.evaluate("document.querySelector('#media audio').currentTime = 4.0")
    page.wait_for_timeout(300)
    page.click("#play-test")
    try:
        page.wait_for_function("document.getElementById('video-result').textContent.includes('Playing')", timeout=15000)
    except Exception:
        pass
    page.wait_for_timeout(500)
    report = page.eval_on_selector("#report", "e => e.value")
    page.screenshot(path=os.path.join(OUT, f"{tag}.png"), full_page=True)
    ctx.close()
    print(f"\n===== {tag}: {url}\n{report}")
    print("Requests outside the page's own files:", external if external else "none")
    if errors:
        print("CONSOLE ERRORS:", *errors, sep="\n  ")


def main():
    servers = [start([sys.executable, "serve.py", "8765", "--no-browser"]),
               start([sys.executable, "-m", "http.server", "8766", "--bind", "127.0.0.1"])]
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(channel="chrome", args=["--autoplay-policy=no-user-gesture-required"])
            exercise(browser, "http://127.0.0.1:8765/", "A_serve_py")
            exercise(browser, "http://127.0.0.1:8766/", "B_no_headers_service_worker")
            exercise(browser, "file://" + os.path.join(ROOT, "index.html"), "C_file")
            browser.close()
    finally:
        for s in servers:
            s.terminate()


if __name__ == "__main__":
    main()
