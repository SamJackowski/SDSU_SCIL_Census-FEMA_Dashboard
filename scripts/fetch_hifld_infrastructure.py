"""Fetch nationwide US Critical Infrastructure (Hospitals, Fire Stations, Law Enforcement)
from official NOAA / FEMA HIFLD ArcGIS FeatureServers and save as compact JSON files
in data/infrastructure/.
"""

import json
import os
import time
import urllib.parse
import urllib.request

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(BASE_DIR, "data", "infrastructure")
os.makedirs(OUT_DIR, exist_ok=True)

LAYERS = [
    {
        "key": "hospitals",
        "label": "Hospitals",
        "url": "https://services2.arcgis.com/C8EMgrsFcRFL6LrL/arcgis/rest/services/Hospitals/FeatureServer/0",
        "fields": ["FID", "NAME", "ADDRESS", "CITY", "STATE", "ZIP", "TELEPHONE", "TYPE", "STATUS", "COUNTYFIPS", "BEDS", "TRAUMA"],
        "fips_field": "COUNTYFIPS",
    },
    {
        "key": "fire_stations",
        "label": "Fire Stations",
        "url": "https://services2.arcgis.com/C8EMgrsFcRFL6LrL/arcgis/rest/services/Fire_Stations/FeatureServer/0",
        "fields": ["FID", "NAME", "ADDRESS", "CITY", "STATE", "ZIP", "TELEPHONE", "FIPS", "EMERGTITLE"],
        "fips_field": "FIPS",
    },
    {
        "key": "police_stations",
        "label": "Law Enforcement",
        "url": "https://services.arcgis.com/XG15cJAlne2vxtgt/arcgis/rest/services/Local_Law_Enforcement_Locations_RAPT/FeatureServer/0",
        "fields": ["FID", "NAME", "ADDRESS", "CITY", "STATE", "ZIP", "TELEPHONE", "TYPE", "STATUS", "COUNTYFIPS"],
        "fips_field": "COUNTYFIPS",
    },
]


def fetch_json(url, retries=3):
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=30) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except Exception as e:
            if attempt == retries - 1:
                raise
            print(f"  Retry {attempt + 1}/{retries} after error: {e}")
            time.sleep(2 * (attempt + 1))


def clean_str(val):
    if val is None:
        return ""
    s = str(val).strip()
    if s.upper() in ("NOT AVAILABLE", "NA", "N/A", "NONE", "NULL", "-999", "-9999"):
        return ""
    return s


def fetch_layer(layer):
    base_url = layer["url"]
    count_resp = fetch_json(f"{base_url}/query?where=1%3D1&returnCountOnly=true&f=json")
    total_count = count_resp.get("count", 0)
    print(f"\n[{layer['label']}] Total records reported: {total_count}")

    page_size = 2000
    offset = 0
    rows = []
    out_fields = ",".join(layer["fields"])

    while offset < total_count:
        params = urllib.parse.urlencode({
            "where": "1=1",
            "outFields": out_fields,
            "returnGeometry": "true",
            "outSR": "4326",
            "orderByFields": "FID ASC",
            "resultOffset": offset,
            "resultRecordCount": page_size,
            "f": "json",
        })
        data = fetch_json(f"{base_url}/query?{params}")
        features = data.get("features", [])
        if not features:
            break

        for feat in features:
            geom = feat.get("geometry") or {}
            lon = geom.get("x")
            lat = geom.get("y")
            if lat is None or lon is None:
                continue
            try:
                lat_f = float(lat)
                lon_f = float(lon)
            except (TypeError, ValueError):
                continue
            if not (-90 <= lat_f <= 90 and -180 <= lon_f <= 180) or (abs(lat_f) < 0.01 and abs(lon_f) < 0.01):
                continue

            attrs = feat.get("attributes") or {}
            fips_raw = clean_str(attrs.get(layer["fips_field"]))
            fips = fips_raw.zfill(5)[:5] if fips_raw.isdigit() else ""

            # Compact array format: [lon, lat, name, address, city, state, zip, phone, ftype, status, fips, extra]
            extra = ""
            if layer["key"] == "hospitals":
                beds = attrs.get("BEDS")
                beds_str = f"{int(beds)} beds" if isinstance(beds, (int, float)) and beds > 0 else ""
                trauma = clean_str(attrs.get("TRAUMA"))
                extra = " | ".join(p for p in [trauma, beds_str] if p)

            rows.append([
                round(lon_f, 5),
                round(lat_f, 5),
                clean_str(attrs.get("NAME")) or layer["label"],
                clean_str(attrs.get("ADDRESS")),
                clean_str(attrs.get("CITY")),
                clean_str(attrs.get("STATE")),
                clean_str(attrs.get("ZIP"))[:5],
                clean_str(attrs.get("TELEPHONE")),
                clean_str(attrs.get("TYPE") or attrs.get("EMERGTITLE") or layer["label"]),
                clean_str(attrs.get("STATUS")),
                fips,
                extra,
            ])

        offset += len(features)
        print(f"  Fetched {min(offset, total_count)}/{total_count} ({len(rows)} valid)")
        if len(features) < page_size:
            break

    payload = {
        "layer": layer["key"],
        "label": layer["label"],
        "fields": ["lon", "lat", "name", "address", "city", "state", "zip", "phone", "ftype", "status", "fips", "extra"],
        "rows": rows,
    }
    out_path = os.path.join(OUT_DIR, f"{layer['key']}.json")
    with open(out_path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(payload, f, separators=(",", ":"), ensure_ascii=False)
    size_kb = os.path.getsize(out_path) / 1024
    print(f"  Saved {len(rows)} rows to {out_path} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    for layer in LAYERS:
        fetch_layer(layer)
    print("\nAll infrastructure datasets fetched successfully!")
