#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

model="onnx-community/Kokoro-82M-v1.1-zh-ONNX"
revision="6cc0f0d2ebe369a68b0df87c2b65c1af8c0ac3e3"
destination="${TTS_MODELS_DIR:-models}/$model"
mkdir -p "$destination/onnx" "$destination/voices"

download() (
  local file=$1 expected_size=${2:-} final="$destination/$1" temporary
  if [[ -s "$final" ]] && { [[ -z "$expected_size" ]] || [[ $(wc -c < "$final") -eq $expected_size ]]; }; then
    return
  fi
  temporary=$(mktemp "$final.part.XXXXXXXX")
  trap 'rm -f -- "$temporary"' EXIT
  curl --fail --silent --show-error --location --connect-timeout 15 --retry 2 --retry-all-errors \
    "https://huggingface.co/$model/resolve/$revision/$file" -o "$temporary"
  if [[ -n "$expected_size" && $(wc -c < "$temporary") -ne $expected_size ]]; then
    printf 'Invalid voice pack size: %s\n' "$file" >&2
    return 1
  fi
  mv "$temporary" "$final"
)

catalog=$(node --input-type=module -e '
  import { VOICE_CATALOG, MULTILINGUAL_MODEL, VOICE_PACK_BYTES } from "./src/voices.js";
  for (const { id, model } of VOICE_CATALOG) if (model !== MULTILINGUAL_MODEL) console.log(`${id} ${VOICE_PACK_BYTES}`);
')
for file in config.json tokenizer.json tokenizer_config.json README.md onnx/model.onnx; do
  download "$file"
done
while read -r id size; do
  download "voices/$id.bin" "$size"
done <<< "$catalog"
