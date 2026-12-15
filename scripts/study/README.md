# 普通话音色实验

用 10 个普通话音色各读 5 段固定文案，语速为 1。配置文件使用个人扩展的 connection.json 格式，包含 server 和 token。输出目录应位于仓库外。相同文件名会复用已有录音，修改文案、模型或语速后请换用新目录。

```sh
python3 scripts/study/collect.py "$TTS_CONNECTION_FILE" "$STUDY_DIR"
uv run --with numpy --with praat-parselmouth==0.4.7 python scripts/study/analyze.py "$STUDY_DIR"
```

打开输出目录里的「试听对比.html」，将样音目录与页面一起保留。声学特征由 Praat 和 NumPy 在本机计算。表中每项取五段话的中位数。「指标最近」只比较同组的五项声学测量，试听偏好由听者判断。
