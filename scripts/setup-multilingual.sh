#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
root="${TTS_MODELS_DIR:-models}/kokoro-v1.0"
mkdir -p "$root"
python3 -m venv "$root/env"
"$root/env/bin/python" -m pip install 'kokoro-onnx==0.6.1' 'misaki[zh]==0.9.4' 'pyopenjtalk-plus==0.4.1.post10'
cd "$root"
download() (
  local name=$1 checksum=$2
  if [[ -f "$name" ]] && [[ $(shasum -a 256 "$name" | cut -d ' ' -f1) == "$checksum" ]]; then
    return
  fi
  temp=$(mktemp "$name.part.XXXXXXXX")
  trap 'rm -f "$temp"' EXIT
  curl -fsSL --retry 3 "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/$name" -o "$temp"
  printf '%s  %s\n' "$checksum" "$temp" | shasum -a 256 -c -
  mv "$temp" "$name"
)
download voices-v1.0.bin bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d
if [[ ${TTS_MULTILINGUAL_PRECISION:-int8} == fp32 ]]; then
  download kokoro-v1.0.onnx 7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5
else
  download kokoro-v1.0.int8.onnx 6e742170d309016e5891a994e1ce1559c702a2ccd0075e67ef7157974f6406cb
fi
