"""Single-request Kokoro worker. Keep library diagnostics off the JSON stream."""
import base64
import contextlib
import json
import sys
from functools import cache
from pathlib import Path


@cache
def converter(language):
    if language == "ja":
        from misaki.ja import JAG2P
        return JAG2P(version="pyopenjtalk")
    if language == "zh":
        from misaki.zh import ZHG2P
        return ZHG2P()


def generate(engine, request):
    speaker = request["voice"]
    if isinstance(speaker, dict):
        ratio = speaker["weight"] / 100
        left = engine.get_voice_style(speaker["a"])
        right = engine.get_voice_style(speaker["b"])
        speaker = left * ratio + right * (1 - ratio)
    lang = request["language"]
    convert = converter(lang)
    text = request["input"]
    if convert:
        text, _ = convert(text)
    audio, rate = engine.create(text, speaker, speed=request["speed"], lang="fr-fr" if lang == "fr" else lang,
                                is_phonemes=bool(convert))
    if rate != 24000 or not len(audio):
        raise ValueError("Invalid audio")
    return base64.b64encode(audio.astype("<f4").tobytes()).decode("ascii")


if __name__ == "__main__":
    with contextlib.redirect_stdout(sys.stderr):
        from kokoro_onnx import Kokoro
        model = Path(sys.argv[1])
        engine = Kokoro(str(model), str(model.with_name("voices-v1.0.bin")))
    for line in sys.stdin:
        try:
            with contextlib.redirect_stdout(sys.stderr):
                result = generate(engine, json.loads(line))
        except Exception as error:
            print(type(error).__name__, file=sys.stderr)
            result = ""
        print(result, flush=True)
