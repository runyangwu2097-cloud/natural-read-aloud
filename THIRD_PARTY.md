# 第三方组件

- [Kokoro-82M-v1.1-zh-ONNX](https://huggingface.co/onnx-community/Kokoro-82M-v1.1-zh-ONNX)。模型和音色文件按 Apache-2.0 发布，来源版本记录在 `scripts/fetch-model.sh`。发布包包含上游模型说明。
- [@uzen/kokoro-js](https://github.com/uzen-zone/kokoro-js) 和 [Transformers.js](https://github.com/huggingface/transformers.js)。Apache-2.0。
- [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) 和 [pinyin-pro](https://github.com/zh-lx/pinyin-pro)。MIT。
- [phonemizer](https://github.com/xenova/phonemizer.js)。封装以 Apache-2.0 发布，包内使用 [eSpeak NG](https://github.com/espeak-ng/espeak-ng) 生成英语音素。上游源码和构建配置在链接的项目中。

- 可选多语言服务使用 [kokoro-onnx 的 v1.0 模型和音色包](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0)、[Misaki](https://github.com/hexgrad/misaki) 与 [pyopenjtalk-plus](https://pypi.org/project/pyopenjtalk-plus/)。安装版本和模型校验值见 `scripts/setup-multilingual.sh`。

Node.js 依赖版本以 `package-lock.json` 为准。发行包包含依赖附带的许可证。
