"""Compute the bundled profile data from five fixed recordings per preset."""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from analyze import measure

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "src"
FIELDS = ("pitchHz", "spanSemitones", "charactersPerMinute", "pausePercent", "centroidHz")


def profiles(folder):
    catalog = json.loads(subprocess.check_output([
        "node", "--input-type=module", "-e",
        'import {VOICE_CATALOG} from "./src/voices.js"; console.log(JSON.stringify(VOICE_CATALOG))',
    ], cwd=ROOT))
    samples = json.loads((SOURCE / "samples.json").read_text())
    result = {}
    for language, texts in samples.items():
        group = [v for v in catalog if v["language"].split("-")[0] == language]
        raw = []
        for voice in group:
            measurements = [measure(folder / f"{voice['id']}-{i}.wav", text)
                            for i, text in enumerate(texts)]
            raw.append(np.median(measurements, axis=0))
        values = np.array(raw)
        if not np.isfinite(values).all():
            raise ValueError(language)
        # A singleton or a pair cannot support three relative categories.
        thresholds = np.quantile(values, [1 / 3, 2 / 3], axis=0)
        scaled = values / np.maximum(values.std(axis=0), 1e-6)
        for i, voice in enumerate(group):
            tags = {}
            for k, field in enumerate(FIELDS):
                lower, upper = thresholds[:, k]
                if len(group) >= 3 and lower < upper:
                    value = values[i, k]
                    # Zero pauses can coincide with the lower tercile.
                    if field == "pausePercent" and round(float(value), 1) == 0:
                        tags[field] = -1
                    else:
                        tags[field] = int(value > upper) - int(value < lower)
            distances = np.linalg.norm(scaled - scaled[i], axis=1)
            nearest = [group[j]["id"] for j in np.argsort(distances) if j != i]
            result[voice["id"]] = {
                "metrics": dict(zip(FIELDS, values[i].round(1).tolist())),
                "levels": tags,
                "similar": nearest[:3],
            }
    if len(result) != len(catalog):
        raise ValueError("Incomplete profile catalog")
    return result


if __name__ == "__main__":
    data = profiles(Path(sys.argv[1]))
    lines = [f'  "{key}": {json.dumps(value)}' for key, value in data.items()]
    (SOURCE / "profiles.json").write_text("{\n" + ",\n".join(lines) + "\n}\n")
