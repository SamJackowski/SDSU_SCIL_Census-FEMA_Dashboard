"""Build compact curated US county dataset for the Peril Duel daily game."""

from __future__ import annotations

import json
from pathlib import Path
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
PARQUET_PATH = ROOT / "data" / "acs_county_year_fema_flood_risk.parquet"
OUT_PATH = ROOT / "data" / "peril_duel_counties.json"

STATE_FIPS_TO_ABBR = {
    "01": "AL", "02": "AK", "04": "AZ", "05": "AR", "06": "CA", "08": "CO",
    "09": "CT", "10": "DE", "11": "DC", "12": "FL", "13": "GA", "15": "HI",
    "16": "ID", "17": "IL", "18": "IN", "19": "IA", "20": "KS", "21": "KY",
    "22": "LA", "23": "ME", "24": "MD", "25": "MA", "26": "MI", "27": "MN",
    "28": "MS", "29": "MO", "30": "MT", "31": "NE", "32": "NV", "33": "NH",
    "34": "NJ", "35": "NM", "36": "NY", "37": "NC", "38": "ND", "39": "OH",
    "40": "OK", "41": "OR", "42": "PA", "44": "RI", "45": "SC", "46": "SD",
    "47": "TN", "48": "TX", "49": "UT", "50": "VT", "51": "VA", "53": "WA",
    "54": "WV", "55": "WI", "56": "WY",
}


def safe_num(val, decimals=2):
    if pd.isna(val):
        return None
    v = float(val)
    if decimals == 0:
        return int(round(v))
    return round(v, decimals)


def main():
    df = pd.read_parquet(PARQUET_PATH)
    df23 = df[df["year"] == 2023].copy()
    df23["GEOID"] = df23["GEOID"].astype(str).str.zfill(5)
    df23["state_fips"] = df23["GEOID"].str[:2]
    df23 = df23[df23["state_fips"].isin(STATE_FIPS_TO_ABBR)]

    # Keep all counties >= 75k pop PLUS top 4 most populated counties per state
    top_per_state = (
        df23.sort_values("total_population", ascending=False)
        .groupby("state_fips")
        .head(4)["GEOID"]
    )
    large_counties = df23[df23["total_population"] >= 75000]["GEOID"]
    keep_ids = set(top_per_state) | set(large_counties)
    curated = df23[df23["GEOID"].isin(keep_ids)].sort_values("total_population", ascending=False)

    records = []
    for _, r in curated.iterrows():
        geoid = r["GEOID"]
        abbr = STATE_FIPS_TO_ABBR[r["state_fips"]]
        raw_name = str(r.get("NAME") or "").split(",")[0].strip()
        if not raw_name:
            raw_name = str(r.get("fema_county") or geoid)

        records.append({
            "g": geoid,
            "n": raw_name,
            "s": abbr,
            "pop": safe_num(r.get("total_population"), 0),
            "inc": safe_num(r.get("median_household_income"), 0),
            "hv": safe_num(r.get("median_home_value"), 0),
            "ins": safe_num(r.get("median_homeowners_insurance"), 0),
            "yb": safe_num(r.get("median_year_built"), 0),
            "nri": safe_num(r.get("fema_risk_score"), 1),
            "eal": safe_num(r.get("fema_expected_annual_loss"), 0),
            "wf": safe_num(r.get("fema_wildfire_expected_annual_loss"), 0),
            "fl": safe_num(r.get("fema_flood_expected_annual_loss"), 0),
            "hu": safe_num(r.get("fema_hurricane_expected_annual_loss"), 0),
            "eq": safe_num(r.get("fema_earthquake_expected_annual_loss"), 0),
            "to": safe_num(r.get("fema_tornado_expected_annual_loss"), 0),
            "ha": safe_num(r.get("fema_hail_expected_annual_loss"), 0),
            "dr": safe_num(r.get("fema_drought_annual_frequency"), 1),
            "hw": safe_num(r.get("fema_heat_wave_expected_annual_loss"), 0),
            "res": safe_num(r.get("fema_resilience_score"), 1),
        })

    OUT_PATH.write_text(json.dumps(records, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {OUT_PATH.name}: {len(records)} counties, {OUT_PATH.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
