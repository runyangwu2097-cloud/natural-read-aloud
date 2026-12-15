# 普通话音色实验

用 10 个普通话音色各读 5 段固定文案，语速为 1。配置文件使用个人扩展的 connection.json 格式，包含 server 和 token。输出目录应位于仓库外。相同文件名会复用已有录音，修改文案、模型或语速后请换用新目录。

```sh
python3 scripts/study/collect.py "$TTS_CONNECTION_FILE" "$STUDY_DIR"
uv run --with numpy --with praat-parselmouth==0.4.7 python scripts/study/analyze.py "$STUDY_DIR"
```

打开输出目录里的「试听对比.html」，将样音目录与页面一起保留。声学特征由 Praat 和 NumPy 在本机计算。表中每项取五段话的中位数。「指标最近」只比较同组的五项声学测量，试听偏好由听者判断。

## 全量画像

使用同时安装两套模型的服务，中文增强版用 FP32，多语言版用 INT8。默认语速下按 src/samples.json 中的同语言文案生成五类录音。请为每次新实验指定独立的 STUDY_DIR。批处理会复用同名文件，支持中断后继续。

```sh
python3 scripts/study/batch.py "$TTS_CONNECTION_FILE" "$STUDY_DIR"
uv run --with numpy --with praat-parselmouth==0.4.7 python scripts/study/profiles.py "$STUDY_DIR"
node --test
```

第二步更新 src/profiles.json。每项指标取五段样音的中位数。按语言分组，英语合并美式与英式。以各项指标的三分位数划分低、中、高三档，少于三个预设或阈值重合时省略对应标签。推荐按同语言组内五项标准化指标的欧氏距离排序，最多返回三个其他音色，允许跨模型比较。与十音色实验的同声线近邻不同，全量推荐允许跨声线比较。
