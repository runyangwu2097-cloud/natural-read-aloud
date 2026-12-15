"""Generate matched samples with the existing authenticated speech API."""
import io
import json
import sys
import time
import wave
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

VOICES = "zf_001 zm_010 zm_050 zf_036 zf_099 zm_100 zf_070 zm_025 zm_080 zf_018".split()
TEXTS = {
    "对话": "你今天有空吗？我们一起去河边走走吧。",
    "新闻": "今天上午，市图书馆正式开放，首批读者已经入馆。",
    "小说": "她轻轻推开窗，雨停了，远处传来一声鸟鸣。",
    "技术": "系统每秒采集三次数据，保存后自动生成报告。",
    "长句": "如果明天早上天气晴朗，我们就沿着山脚的小路一直往前走，直到看见那座白色的灯塔。",
}


def synthesize(config, voice, text):
    request = Request(config["server"] + "/v1/audio/speech",
                      json.dumps(dict(voice=voice, input=text, speed=1)).encode(),
                      {"Authorization": "Bearer " + config["token"], "Content-Type": "application/json"})
    for attempt in range(5):
        try:
            with urlopen(request, timeout=35) as response:
                data = response.read()
            with wave.open(io.BytesIO(data)) as audio:
                assert audio.getparams()[:3] == (1, 2, 24000)
                assert audio.getnframes() > 12000
            return data
        except (URLError, TimeoutError) as error:
            if attempt == 4 or isinstance(error, HTTPError) and error.code not in (429, 502, 503, 504):
                raise
            time.sleep(2 + attempt)


if __name__ == "__main__":
    config = json.loads(Path(sys.argv[1]).read_text())
    root = Path(sys.argv[2])
    root.mkdir(parents=True, exist_ok=True)
    for voice in VOICES:
        for label, text in TEXTS.items():
            path = root / f"{voice}-{label}.wav"
            if not path.exists():
                data = synthesize(config, voice, text)
                temp = path.with_suffix(".part")
                temp.write_bytes(data)
                temp.replace(path)
        print(voice, flush=True)
