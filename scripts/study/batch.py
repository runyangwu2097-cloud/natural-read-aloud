import json
import subprocess
import sys
from pathlib import Path
from urllib.request import Request, urlopen

from collect import synthesize

root = Path(__file__).resolve().parents[2]
samples = json.loads((root / "src/samples.json").read_text())
catalog = json.loads(subprocess.check_output([
    "node", "--input-type=module", "-e",
    'import {VOICE_CATALOG} from "./src/voices.js"; console.log(JSON.stringify(VOICE_CATALOG))',
], cwd=root))
config = json.loads(Path(sys.argv[1]).read_text())
output = Path(sys.argv[2])
output.mkdir(parents=True, exist_ok=True)
request = Request(config["server"] + "/v1/voices", headers={"Authorization": "Bearer " + config["token"]})
with urlopen(request, timeout=20) as response:
    voices = json.load(response)["voices"]
if not {v["id"] for v in catalog}.issubset({v["id"] for v in voices}):
    raise RuntimeError("Install all presets before generating profiles.")
for voice in catalog:
    name = voice["id"]
    language = voice["language"].split("-")[0]
    for index, text in enumerate(samples[language]):
        path = output / f"{name}-{index}.wav"
        if not path.exists():
            data = synthesize(config, name, text)
            temp = path.with_suffix(".part")
            temp.write_bytes(data)
            temp.replace(path)
    print(name, flush=True)
