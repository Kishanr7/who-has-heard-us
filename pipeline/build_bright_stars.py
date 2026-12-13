"""Build Orbit Earth's small magnitude <= 6.5 field, keeping HYG values separate."""
import json
import sys
from pathlib import Path


def build(data):
    base, hyg = (json.loads((data / name).read_text(encoding="utf-8"))
                 for name in ("stars.json", "stars-hyg.json"))
    fields = ("ra", "dec", "mag")
    main, companion = [], []
    for row, hrow in zip(base["rows"], hyg["rows"], strict=True):
        original = dict(zip(base["cols"], row))
        overrides = dict(zip(hyg["cols"], hrow or []))
        mag = overrides.get("mag")
        if mag is None:
            mag = original["mag"]
            if mag is None and original["g"] is not None:
                mag = round(original["g"] + 0.4, 6)
            original["mag"] = mag
        if mag is None or mag > 6.5:
            continue
        source = [overrides.get(k) for k in fields]
        values = [original[k] if overrides.get(k) is None else None for k in fields]
        main.append(values if any(v is not None for v in values) else None)
        companion.append(source if any(v is not None for v in source) else None)
    for name, rows in (("bright-stars", main), ("bright-stars-hyg", companion)):
        (data / (name + ".json")).write_text(json.dumps(rows, separators=(",", ":")) + "\n",
                                            encoding="utf-8", newline="\n")
    print(len(main), "bright stars")


if __name__ == "__main__":
    build(Path(sys.argv[1] if len(sys.argv) > 1 else "web/data"))
