"""Fetch and bundle US Rivers & Waterways GeoJSON from Natural Earth 10m datasets
into data/infrastructure/us_rivers.geojson with compact coordinates and metadata.
"""

import json
import os
import urllib.request

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(BASE_DIR, "data", "infrastructure")
os.makedirs(OUT_DIR, exist_ok=True)

URLS = [
    "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_rivers_lake_centerlines.geojson",
    "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_rivers_north_america.geojson",
]


def round_coords(coords):
    if not coords:
        return coords
    if isinstance(coords[0], (int, float)):
        return [round(coords[0], 4), round(coords[1], 4)]
    return [round_coords(c) for c in coords]


def bbox_overlaps_us(coords):
    stack = [coords]
    min_x, max_x = 180.0, -180.0
    min_y, max_y = 90.0, -90.0
    while stack:
        item = stack.pop()
        if not item:
            continue
        if isinstance(item[0], (int, float)):
            x, y = item[0], item[1]
            if x < min_x:
                min_x = x
            if x > max_x:
                max_x = x
            if y < min_y:
                min_y = y
            if y > max_y:
                max_y = y
        else:
            stack.extend(item)
    # Continental US, Alaska, Hawaii, Puerto Rico bounding envelope
    return max_x >= -179.2 and min_x <= -65.0 and max_y >= 17.5 and min_y <= 71.5


def main():
    seen_keys = set()
    out_features = []

    for url in URLS:
        print(f"Downloading {url}...")
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=30) as resp:
            data = json.loads(resp.read().decode("utf-8"))

        for feat in data.get("features", []):
            geom = feat.get("geometry")
            props = feat.get("properties") or {}
            if not geom or not geom.get("coordinates"):
                continue
            if not bbox_overlaps_us(geom["coordinates"]):
                continue

            name = (props.get("name_en") or props.get("name") or props.get("label") or "").strip()
            ne_id = props.get("ne_id")
            dedupe_key = f"{ne_id or name}|{geom.get('type')}|{str(geom['coordinates'])[:40]}"
            if dedupe_key in seen_keys:
                continue
            seen_keys.add(dedupe_key)

            scalerank = props.get("scalerank")
            strokeweig = props.get("strokeweig")
            out_features.append({
                "type": "Feature",
                "geometry": {
                    "type": geom["type"],
                    "coordinates": round_coords(geom["coordinates"]),
                },
                "properties": {
                    "name": name,
                    "featurecla": (props.get("featurecla") or "River").strip(),
                    "scalerank": int(scalerank) if isinstance(scalerank, (int, float)) else 9,
                    "strokeweig": float(strokeweig) if isinstance(strokeweig, (int, float)) else 0.25,
                },
            })

    out_path = os.path.join(OUT_DIR, "us_rivers.geojson")
    payload = {
        "type": "FeatureCollection",
        "features": out_features,
    }
    with open(out_path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(payload, f, separators=(",", ":"), ensure_ascii=False)

    size_kb = os.path.getsize(out_path) / 1024
    print(f"Saved {len(out_features)} US river features to {out_path} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    main()
