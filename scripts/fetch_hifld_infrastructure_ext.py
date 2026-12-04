"""Fetch additional nationwide US Critical Infrastructure datasets
(High/Significant Hazard Dams, Power Plants, FEMA Emergency Shelters,
CMS Nursing Homes, and FAA Airports) into data/infrastructure/.
"""

import json
import os
import time
import urllib.parse
import urllib.request

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(BASE_DIR, "data", "infrastructure")
os.makedirs(OUT_DIR, exist_ok=True)


def fetch_json(url, retries=3):
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=35) as resp:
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
    if s.upper() in ("NOT AVAILABLE", "NA", "N/A", "NONE", "NULL", "-999", "-9999", "UNKNOWN"):
        return ""
    return s


def paginate_arcgis(base_url, where, out_fields, order_field):
    meta = fetch_json(f"{base_url}?f=json")
    max_rc = meta.get("maxRecordCount") or 1000
    page_size = min(2000, int(max_rc))
    count_q = urllib.parse.urlencode({"where": where, "returnCountOnly": "true", "f": "json"})
    total_count = fetch_json(f"{base_url}/query?{count_q}").get("count", 0)
    print(f"  Total records reported: {total_count} (page_size={page_size})")

    offset = 0
    all_features = []
    while offset < total_count:
        params = urllib.parse.urlencode({
            "where": where,
            "outFields": ",".join(out_fields),
            "returnGeometry": "true",
            "outSR": "4326",
            "orderByFields": f"{order_field} ASC",
            "resultOffset": offset,
            "resultRecordCount": page_size,
            "f": "json",
        })
        data = fetch_json(f"{base_url}/query?{params}")
        feats = data.get("features", [])
        if not feats:
            break
        all_features.extend(feats)
        offset += len(feats)
        if offset % 10000 == 0 or offset >= total_count:
            print(f"  Fetched {min(offset, total_count)}/{total_count}")
    return all_features


def extract_coords(feat):
    geom = feat.get("geometry") or {}
    lon = geom.get("x")
    lat = geom.get("y")
    if lon is None or lat is None:
        return None
    try:
        lon_f = float(lon)
        lat_f = float(lat)
    except (TypeError, ValueError):
        return None
    if not (-90 <= lat_f <= 90 and -180 <= lon_f <= 180) or (abs(lat_f) < 0.01 and abs(lon_f) < 0.01):
        return None
    return round(lon_f, 5), round(lat_f, 5)


def save_compact(key, label, rows):
    payload = {
        "layer": key,
        "label": label,
        "fields": ["lon", "lat", "name", "address", "city", "state", "zip", "phone", "ftype", "status", "fips", "extra"],
        "rows": rows,
    }
    out_path = os.path.join(OUT_DIR, f"{key}.json")
    with open(out_path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(payload, f, separators=(",", ":"), ensure_ascii=False)
    size_kb = os.path.getsize(out_path) / 1024
    print(f"  Saved {len(rows)} rows to {out_path} ({size_kb:.1f} KB)")


def fetch_dams():
    print("\n[High/Sig Hazard Dams]")
    feats = paginate_arcgis(
        "https://services2.arcgis.com/FiaPA4ga0iQKduv3/arcgis/rest/services/NID_v1/FeatureServer/0",
        "HAZARD_POTENTIAL IN ('High', 'Significant')",
        ["OBJECTID", "NAME", "RIVER_OR_STREAM", "CITY", "STATE", "HAZARD_POTENTIAL", "PRIMARY_PURPOSE", "DAM_HEIGHT", "YEAR_COMPLETED", "OPERATIONAL_STATUS"],
        "OBJECTID",
    )
    rows = []
    for f in feats:
        coords = extract_coords(f)
        if not coords:
            continue
        a = f.get("attributes") or {}
        haz = clean_str(a.get("HAZARD_POTENTIAL"))
        ht = a.get("DAM_HEIGHT")
        yr = a.get("YEAR_COMPLETED")
        river = clean_str(a.get("RIVER_OR_STREAM"))
        extra_parts = [
            f"{int(round(ht))} ft" if isinstance(ht, (int, float)) and ht > 0 else "",
            f"Built {int(yr)}" if isinstance(yr, (int, float)) and yr > 1700 else "",
            clean_str(a.get("PRIMARY_PURPOSE")),
        ]
        rows.append([
            coords[0], coords[1],
            clean_str(a.get("NAME")) or "Dam",
            river if river else "",
            clean_str(a.get("CITY")),
            clean_str(a.get("STATE")),
            "",
            "",
            f"{haz} Hazard Dam" if haz else "Dam",
            clean_str(a.get("OPERATIONAL_STATUS")),
            "",
            " | ".join(p for p in extra_parts if p),
        ])
    save_compact("dams", "Dams (High/Sig Hazard)", rows)


def fetch_power_plants():
    print("\n[Power Plants]")
    feats = paginate_arcgis(
        "https://services2.arcgis.com/FiaPA4ga0iQKduv3/arcgis/rest/services/Power_Plants_in_the_US/FeatureServer/0",
        "1=1",
        ["OBJECTID", "Plant_Name", "Utility_Na", "Street_Add", "City", "State", "Zip", "PrimSource", "Install_MW"],
        "OBJECTID",
    )
    rows = []
    for f in feats:
        coords = extract_coords(f)
        if not coords:
            continue
        a = f.get("attributes") or {}
        mw = a.get("Install_MW")
        util = clean_str(a.get("Utility_Na"))
        extra_parts = [
            f"{mw:,.1f} MW" if isinstance(mw, (int, float)) and mw > 0 else "",
            util,
        ]
        rows.append([
            coords[0], coords[1],
            clean_str(a.get("Plant_Name")) or "Power Plant",
            clean_str(a.get("Street_Add")),
            clean_str(a.get("City")),
            clean_str(a.get("State")),
            clean_str(a.get("Zip"))[:5],
            "",
            clean_str(a.get("PrimSource")) or "Power Generation",
            "",
            "",
            " | ".join(p for p in extra_parts if p),
        ])
    save_compact("power_plants", "Power Plants", rows)


def fetch_shelters():
    print("\n[Emergency Shelters (FEMA NSS)]")
    feats = paginate_arcgis(
        "https://services.arcgis.com/XG15cJAlne2vxtgt/arcgis/rest/services/Critical_Infrastructure_Map_Service/FeatureServer/0",
        "1=1",
        ["OBJECTID", "NAME", "ADDRESS", "CITY", "STATE", "ZIP", "TELEPHONE", "FIPS", "EMERGTITLE"],
        "OBJECTID",
    )
    rows = []
    for f in feats:
        coords = extract_coords(f)
        if not coords:
            continue
        a = f.get("attributes") or {}
        fips_raw = clean_str(a.get("FIPS"))
        fips = fips_raw.zfill(5)[:5] if fips_raw.isdigit() else ""
        rows.append([
            coords[0], coords[1],
            clean_str(a.get("NAME")) or "Emergency Shelter",
            clean_str(a.get("ADDRESS")),
            clean_str(a.get("CITY")),
            clean_str(a.get("STATE")),
            clean_str(a.get("ZIP"))[:5],
            clean_str(a.get("TELEPHONE")),
            clean_str(a.get("EMERGTITLE")) or "FEMA NSS Shelter",
            "",
            fips,
            "",
        ])
    save_compact("shelters", "Emergency Shelters", rows)


def fetch_nursing_homes():
    print("\n[Nursing Homes (CMS)]")
    feats = paginate_arcgis(
        "https://services2.arcgis.com/FiaPA4ga0iQKduv3/arcgis/rest/services/NH_ProviderInfo_shp_1/FeatureServer/0",
        "1=1",
        ["ObjectID", "USER_Provider_Name", "USER_Provider_Address", "USER_City_Town", "USER_State", "USER_ZIP_Code", "USER_Telephone_Number", "USER_Provider_Type", "USER_Ownership_Type", "USER_Number_of_Certified_Beds"],
        "ObjectID",
    )
    rows = []
    for f in feats:
        coords = extract_coords(f)
        if not coords:
            continue
        a = f.get("attributes") or {}
        beds = a.get("USER_Number_of_Certified_Beds")
        own = clean_str(a.get("USER_Ownership_Type"))
        extra_parts = [
            f"{int(beds)} beds" if isinstance(beds, (int, float)) and beds > 0 else "",
            own,
        ]
        rows.append([
            coords[0], coords[1],
            clean_str(a.get("USER_Provider_Name")) or "Nursing Home",
            clean_str(a.get("USER_Provider_Address")),
            clean_str(a.get("USER_City_Town")),
            clean_str(a.get("USER_State")),
            clean_str(a.get("USER_ZIP_Code"))[:5],
            clean_str(a.get("USER_Telephone_Number")),
            clean_str(a.get("USER_Provider_Type")) or "Skilled Nursing",
            "",
            "",
            " | ".join(p for p in extra_parts if p),
        ])
    save_compact("nursing_homes", "Nursing Homes", rows)


def fetch_airports():
    print("\n[Airports (FAA)]")
    feats = paginate_arcgis(
        "https://services6.arcgis.com/ssFJjBXIUyZDrSYZ/arcgis/rest/services/US_Airport/FeatureServer/0",
        "1=1",
        ["OBJECTID", "IDENT", "NAME", "SERVCITY", "STATE", "TYPE_CODE", "OPERSTATUS", "ELEVATION", "PRIVATEUSE"],
        "OBJECTID",
    )
    rows = []
    for f in feats:
        coords = extract_coords(f)
        if not coords:
            continue
        a = f.get("attributes") or {}
        ident = clean_str(a.get("IDENT"))
        tcode = clean_str(a.get("TYPE_CODE"))
        type_map = {"AD": "Airport", "HP": "Heliport", "SP": "Seaplane Base", "GL": "Gliderport", "UL": "Ultralight"}
        ftype = type_map.get(tcode, tcode or "Airport")
        priv = a.get("PRIVATEUSE")
        access = "Private" if priv == 1 else "Public"
        elev = a.get("ELEVATION")
        extra_parts = [
            f"Code: {ident}" if ident else "",
            access,
            f"Elev {int(round(elev)):,} ft" if isinstance(elev, (int, float)) else "",
        ]
        rows.append([
            coords[0], coords[1],
            clean_str(a.get("NAME")) or ident or "Airport",
            "",
            clean_str(a.get("SERVCITY")),
            clean_str(a.get("STATE")),
            "",
            "",
            ftype,
            clean_str(a.get("OPERSTATUS")),
            "",
            " | ".join(p for p in extra_parts if p),
        ])
    save_compact("airports", "Airports & Heliports", rows)


if __name__ == "__main__":
    fetch_dams()
    fetch_power_plants()
    fetch_shelters()
    fetch_nursing_homes()
    fetch_airports()
    print("\nAll additional infrastructure datasets fetched successfully!")
