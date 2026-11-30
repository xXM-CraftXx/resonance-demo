#!/bin/sh
# Startet einen lokalen Server, danach im Browser http://localhost:8000 öffnen
cd "$(dirname "$0")" && exec python3 -m http.server 8000
