"""Run with uv run --with numpy --with praat-parselmouth python scripts/study/analyze.py OUTPUT."""
import csv
import json
import sys
import wave
from pathlib import Path

import numpy as np
import parselmouth

from collect import TEXTS, VOICES

FIELDS = ["音高 Hz", "语调跨度 半音", "语速 字/分", "内部停顿 %", "频谱质心 Hz"]


def measure(path, text):
    sound = parselmouth.Sound(str(path))
    samples = sound.values[0]
    if sound.sampling_frequency != 24000 or not np.any(samples):
        raise ValueError(path)
    pitch = sound.to_pitch_ac(time_step=0.01, pitch_floor=70, pitch_ceiling=450)
    freq = pitch.selected_array["frequency"]
    low, median, high = np.percentile(freq[freq > 0], [10, 50, 90])
    # 30 ms frames, 10 ms hop. Ignore edge silence when estimating pauses.
    frames = np.lib.stride_tricks.sliding_window_view(samples, 720)[::240]
    rms = np.sqrt(np.mean(frames ** 2, axis=1))
    active = rms > rms.max() * 10 ** (-35 / 20)
    first, last = np.flatnonzero(active)[[0, -1]]
    changes = np.diff(active[first:last + 1].astype(int))
    gaps = np.flatnonzero(changes == 1) - np.flatnonzero(changes == -1)
    duration = (last - first + 3) / 100
    pauses = gaps[gaps >= 15].sum() / duration
    magnitude = np.abs(np.fft.rfft(frames[active] * np.hanning(720)))
    bins = np.fft.rfftfreq(720, 1 / 24000)
    centroid = np.median(magnitude @ bins / magnitude.sum(axis=1))
    rate = sum(c.isalnum() for c in text) * 60 / duration
    return [median, 12 * np.log2(high / low), rate, pauses, centroid]


def analyze(root):
    rows = []
    for voice in VOICES:
        for label, text in TEXTS.items():
            values = measure(root / "样音" / f"{voice}-{label}.wav", text)
            rows.append([voice, label, text, *values])
    with (root / "分段测量.csv").open("w", newline="", encoding="utf-8-sig") as output:
        writer = csv.writer(output)
        writer.writerow(["音色", "场景", "文本", *FIELDS])
        for voice, label, text, *values in rows:
            writer.writerow([voice, label, text, *np.round(values, 2)])
    with wave.open(str(root / "连续盲听-A至J.wav"), "wb") as playlist:
        playlist.setparams((1, 2, 24000, 0, "NONE", "not compressed"))
        for index, voice in enumerate(VOICES):
            if index:
                playlist.writeframes(bytes(48000))
            with wave.open(str(root / "样音" / f"{voice}-对话.wav")) as clip:
                playlist.writeframes(clip.readframes(clip.getnframes()))
    matrix = np.array([row[3:] for row in rows]).reshape(len(VOICES), len(TEXTS), -1)
    scores = np.median(matrix, axis=1)
    # Scale in the ten-voice cohort, then compare within each voice group.
    scaled = scores / np.maximum(scores.std(axis=0), 1e-6)
    summary = []
    for i, voice in enumerate(VOICES):
        peers = [j for j, other in enumerate(VOICES) if voice[:2] == other[:2] and i != j]
        nearest = min(peers, key=lambda j: np.linalg.norm(scaled[i] - scaled[j]))
        summary.append([chr(65 + i), voice, *np.round(scores[i], 1).tolist(), VOICES[nearest]])
    with (root / "音色对比.csv").open("w", newline="", encoding="utf-8-sig") as output:
        csv.writer(output).writerows([["盲听编号", "音色", *FIELDS, "同组指标最近"], *summary])
    template = Path(__file__).with_name("listen.html").read_text()
    data = json.dumps(dict(rows=summary, texts=TEXTS), ensure_ascii=False)
    (root / "试听对比.html").write_text(template.replace("/*DATA*/", data), encoding="utf-8")


if __name__ == "__main__":
    analyze(Path(sys.argv[1]))
