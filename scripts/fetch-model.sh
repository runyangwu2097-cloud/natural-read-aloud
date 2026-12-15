#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

model="onnx-community/Kokoro-82M-v1.1-zh-ONNX"
revision="6cc0f0d2ebe369a68b0df87c2b65c1af8c0ac3e3"
destination="models/$model"
mkdir -p "$destination/onnx" "$destination/voices"

for file in config.json tokenizer.json tokenizer_config.json README.md \
  voices/zf_001.bin voices/zm_010.bin voices/af_maple.bin voices/af_sol.bin voices/bf_vale.bin onnx/model.onnx
do
  curl --fail --silent --show-error --location --retry 2 \
    "https://huggingface.co/$model/resolve/$revision/$file" -o "$destination/$file.part"
  mv "$destination/$file.part" "$destination/$file"
done
