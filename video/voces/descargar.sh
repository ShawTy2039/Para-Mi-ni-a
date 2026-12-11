#!/usr/bin/env bash
# Descarga las voces en español (Piper) que usan los videos. Uso: bash voces/descargar.sh
set -e
cd "$(dirname "$0")"
pip install -q piper-tts
B=https://huggingface.co/rhasspy/piper-voices/resolve/main/es
for p in es_MX/ald/medium/es_MX-ald-medium es_AR/daniela/high/es_AR-daniela-high \
         es_MX/claude/high/es_MX-claude-high es_ES/sharvard/medium/es_ES-sharvard-medium; do
  n=$(basename "$p")
  [ -f "$n.onnx" ] || curl -sSfL -o "$n.onnx" "$B/$p.onnx"
  [ -f "$n.onnx.json" ] || curl -sSfL -o "$n.onnx.json" "$B/$p.onnx.json"
  echo "ok $n"
done
