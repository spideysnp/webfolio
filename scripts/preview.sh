#!/usr/bin/env bash
# Serve the Aero mockup locally: http://localhost:8000 (set PORT to change it). Ctrl+C stops it.
# "/" always shows the newest round (checked on every page load, so new rounds appear on refresh, no restart needed).
# The page loads its images and sounds from /files/..., which map to the mockup folder.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export MOCKUP_DIR="$ROOT/.superpowers/brainstorm/14703-1792306873/content"
export PORT="${PORT:-8000}"
exec python3 - <<'PY'
import os, re, http.server, socketserver
DIR = os.environ["MOCKUP_DIR"]; PORT = int(os.environ["PORT"])
def newest():
    rounds = [(int(m.group(1)), f) for f in os.listdir(DIR) if (m := re.fullmatch(r"aero-page-v(\d+)\.html", f))]
    return max(rounds)[1]
class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=DIR, **k)
    def translate_path(self, path):
        p = path.split("?", 1)[0].split("#", 1)[0]
        if p in ("/", "/index.html"): return os.path.join(DIR, newest())
        if p.startswith("/files/"): p = p[len("/files"):]
        return super().translate_path(p)
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")   # always fetch the latest round
        super().end_headers()
    def log_message(self, *a): pass
socketserver.ThreadingTCPServer.allow_reuse_address = True
with socketserver.ThreadingTCPServer(("127.0.0.1", PORT), Handler) as httpd:
    print(f"Serving {newest()} (always the newest round) at http://localhost:{PORT}  (Ctrl+C to stop)", flush=True)
    httpd.serve_forever()
PY
