#!/usr/bin/env bash
# Starts a local server for the game and opens it in the browser.
cd "$(dirname "$0")"
PORT=${PORT:-8000}
echo "YUDDH 3D running at http://localhost:$PORT  (Ctrl+C to stop)"
(sleep 1 && xdg-open "http://localhost:$PORT" >/dev/null 2>&1) &
python3 -m http.server "$PORT"
