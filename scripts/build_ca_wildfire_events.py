"""Build census-tract-level California wildfire insurance & FEMA IA event CSVs.

Each major California wildfire event is separated into its own tract CSV
(just like Hurricane NFIP events), omitting unaffected tracts so tracts with
no claim/damage data render gray (#94a3b8) on the map.

- 2018 events use 2010 Census Tracts (boundaryVintage="2010") via Census
  2010 ZCTA-to-Tract relationship housing-unit weights (zcta_tract_rel_10.txt).
- 2020-2025 events use 2020 Census Tracts (boundaryVintage="2020") via Census
  2020 ZCTA5-to-Tract relationship population-weighted land overlap
  (tab20_zcta520_tract20_natl.txt + CA total_population.parquet).
"""

from __future__ import annotations

import csv
import json
import zipfile
import xml.etree.ElementTree as ET
from collections import defaultdict
from pathlib import Path

import openpyxl
import pandas as pd

ROOT_DIR = Path(__file__).resolve().parents[1]
SCRATCH_DIR = Path(
    r"C:\Users\samoj\.gemini\antigravity\brain\70d32514-711c-4004-a387-550b3fbf936f\scratch"
)
CDI_LOSSES_PATH = SCRATCH_DIR / "cdi_wildfire_losses.xlsx"
CDI_NONRENEW_PATH = SCRATCH_DIR / "cdi_nonrenew_zip.xlsx"
OPENFEMA_ZIP_PATH = SCRATCH_DIR / "openfema_dr4856_zip.json"
ZCTA_REL_2010_PATH = SCRATCH_DIR / "zcta_tract_rel_10.txt"
ZCTA_REL_2020_PATH = SCRATCH_DIR / "tab20_zcta520_tract20_natl.txt"
POP_PARQUET_PATH = ROOT_DIR / "data" / "tract_variables" / "06" / "total_population.parquet"
EVENTS_DIR = ROOT_DIR / "data" / "events"

# Physical ZCTA equivalents for PO-box / unique-ZIP codes appearing in CDI/FEMA claims
ZIP_ALIAS = {
    "90263": "90265",
    "90264": "90265",
    "90073": "90025",
    "93750": "93651",
    "95712": "95959",
    "95927": "95928",
    "95940": "95916",
    "96089": "96096",
    "96158": "96150",
}

CDI_EVENTS = [
    {
        "id": "camp_2018",
        "csv": "ca_camp_2018_by_tract.csv",
        "year": 2018,
        "vintage": "2010",
        "counties": {"Butte"},
        "include_nonren": False,
        "min_cat_claims": 1,
    },
    {
        "id": "woolsey_2018",
        "csv": "ca_woolsey_2018_by_tract.csv",
        "year": 2018,
        "vintage": "2010",
        "counties": {"Los Angeles", "Ventura"},
        "include_nonren": False,
        "min_cat_claims": 1,
    },
    {
        "id": "carr_2018",
        "csv": "ca_carr_2018_by_tract.csv",
        "year": 2018,
        "vintage": "2010",
        "counties": {"Shasta", "Trinity"},
        "include_nonren": False,
        "min_cat_claims": 1,
    },
    {
        "id": "mendocino_2018",
        "csv": "ca_mendocino_2018_by_tract.csv",
        "year": 2018,
        "vintage": "2010",
        "counties": {"Lake", "Mendocino", "Colusa", "Glenn"},
        "include_nonren": False,
        "min_cat_claims": 1,
    },
    {
        "id": "czu_2020",
        "csv": "ca_czu_2020_by_tract.csv",
        "year": 2020,
        "vintage": "2020",
        "counties": {"Santa Cruz", "San Mateo"},
        "include_nonren": True,
        "min_cat_claims": 1,
    },
    {
        "id": "lnu_glass_2020",
        "csv": "ca_lnu_glass_2020_by_tract.csv",
        "year": 2020,
        "vintage": "2020",
        "counties": {"Napa", "Sonoma", "Solano", "Yolo", "Lake"},
        "include_nonren": True,
        "min_cat_claims": 1,
    },
    {
        "id": "north_complex_2020",
        "csv": "ca_north_complex_2020_by_tract.csv",
        "year": 2020,
        "vintage": "2020",
        "counties": {"Butte", "Plumas", "Yuba"},
        "include_nonren": True,
        "min_cat_claims": 1,
    },
    {
        "id": "creek_2020",
        "csv": "ca_creek_2020_by_tract.csv",
        "year": 2020,
        "vintage": "2020",
        "counties": {"Fresno", "Madera"},
        "include_nonren": True,
        "min_cat_claims": 1,
    },
    {
        "id": "caldor_2021",
        "csv": "ca_caldor_2021_by_tract.csv",
        "year": 2021,
        "vintage": "2020",
        "counties": {"El Dorado", "Amador", "Alpine"},
        "include_nonren": True,
        "min_cat_claims": 1,
    },
    {
        "id": "dixie_2021",
        "csv": "ca_dixie_2021_by_tract.csv",
        "year": 2021,
        "vintage": "2020",
        "counties": {"Plumas", "Lassen", "Butte", "Tehama", "Shasta"},
        "include_nonren": True,
        "min_cat_claims": 1,
    },
]

PALISADES_ZIPS = {
    "90272", "90265", "90263", "90264", "90290", "90291", "90292", "90293",
    "90401", "90402", "90403", "90404", "90405", "90024", "90025", "90034",
    "90035", "90045", "90049", "90064", "90066", "90067", "90073", "90077",
    "90094", "91301", "91302", "91364", "91367", "91377",
}
EATON_ZIPS = {
    "91001", "91006", "91007", "91008", "91010", "91011", "91016", "91020",
    "91024", "91030", "91101", "91103", "91104", "91105", "91106", "91107",
    "91108", "91201", "91202", "91203", "91204", "91205", "91206", "91207",
    "91208", "91214", "91754", "91775", "91776", "91780", "91801", "91803",
}


def load_tract_populations() -> dict[int, dict[str, float]]:
    """Return {year: {geoid11: pop}} from local California ACS population parquet."""
    df = pd.read_parquet(POP_PARQUET_PATH)
    by_year: dict[int, dict[str, float]] = {}
    for yr, grp in df.groupby("year"):
        by_year[int(yr)] = dict(
            zip(grp["GEOID"].astype(str).str.zfill(11), grp["value"].astype(float))
        )
    return by_year


def prune_and_normalize(raw_map: dict[str, list[tuple[str, float]]]) -> dict[str, list[tuple[str, float]]]:
    """Drop <1% boundary slivers (keeping largest tract) and normalize weights to 1.0."""
    out: dict[str, list[tuple[str, float]]] = {}
    for zcta, pairs in raw_map.items():
        total = sum(w for _, w in pairs)
        if total <= 0:
            continue
        normed = [(tr, w / total) for tr, w in pairs if w > 0]
        max_tr, _ = max(normed, key=lambda kv: kv[1])
        kept = [(tr, w) for tr, w in normed if w >= 0.01 or tr == max_tr]
        ktot = sum(w for _, w in kept)
        out[zcta] = [(tr, w / ktot) for tr, w in kept]
    return out


def build_zcta_to_tract_2010() -> dict[str, list[tuple[str, float]]]:
    """2010 CA ZCTA -> 2010 Tract weights using Census housing unit shares (ZHUPCT)."""
    raw: dict[str, list[tuple[str, float]]] = defaultdict(list)
    with open(ZCTA_REL_2010_PATH, encoding="utf-8") as f:
        header = [h.strip() for h in f.readline().split(",")]
        idx = {col: i for i, col in enumerate(header)}
        for line in f:
            parts = line.strip().split(",")
            if len(parts) <= idx["ZAREALANDPCT"] or parts[idx["STATE"]] != "06":
                continue
            zcta = parts[idx["ZCTA5"]].zfill(5)
            tract = parts[idx["GEOID"]].zfill(11)
            zhu = float(parts[idx["ZHUPCT"]] or 0)
            zpop = float(parts[idx["ZPOPPCT"]] or 0)
            zarea = float(parts[idx["ZAREALANDPCT"]] or 0)
            w = zhu if zhu > 0 else (zpop if zpop > 0 else zarea)
            if w > 0:
                raw[zcta].append((tract, w))
    return prune_and_normalize(raw)


def build_zcta_to_tract_2020(pop_by_geoid: dict[str, float]) -> dict[str, list[tuple[str, float]]]:
    """2020 CA ZCTA -> 2020 Tract weights using pop-weighted land-overlap shares."""
    raw: dict[str, list[tuple[str, float]]] = defaultdict(list)
    with open(ZCTA_REL_2020_PATH, encoding="utf-8") as f:
        header = [h.strip().lstrip("\ufeff") for h in f.readline().split("|")]
        idx = {col: i for i, col in enumerate(header)}
        for line in f:
            parts = line.strip().split("|")
            if len(parts) <= idx["AREALAND_PART"]:
                continue
            zcta = parts[idx["GEOID_ZCTA5_20"]].strip()
            tract = parts[idx["GEOID_TRACT_20"]].strip().zfill(11)
            if not zcta or not tract.startswith("06"):
                continue
            area_part = float(parts[idx["AREALAND_PART"]] or 0)
            area_tract = float(parts[idx["AREALAND_TRACT_20"]] or 0)
            if area_part <= 0 or area_tract <= 0:
                continue
            frac_of_tract = min(1.0, area_part / area_tract)
            pop = max(0.0, pop_by_geoid.get(tract, 0.0))
            w = frac_of_tract * pop if pop > 0 else frac_of_tract * 0.01
            if w > 0:
                raw[zcta].append((tract, w))
    return prune_and_normalize(raw)


def parse_cdi_by_year_county_zip():
    """Return {(year, county_name, zcta): metrics_dict} from PivotCache."""
    factory = lambda: {
        "cat_fire_claims": 0.0,
        "cat_fire_losses": 0.0,
        "cat_smoke_claims": 0.0,
        "cat_smoke_losses": 0.0,
        "noncat_claims": 0.0,
        "noncat_losses": 0.0,
        "earned_premium": 0.0,
        "earned_exposure": 0.0,
        "fair_plan_exposure": 0.0,
        "high_extreme_risk_count": 0.0,
    }
    agg = defaultdict(factory)

    with zipfile.ZipFile(CDI_LOSSES_PATH) as z:
        defn = ET.fromstring(z.read("xl/pivotCache/pivotCacheDefinition1.xml"))
        ns = {"x": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
        fields = defn.findall(".//x:cacheFields/x:cacheField", ns)
        shared = [
            [ch.get("v") if ch.get("v") is not None else "" for ch in list(cf.find("x:sharedItems", ns))]
            if cf.find("x:sharedItems", ns) is not None else None
            for cf in fields
        ]

        def gv(el, i):
            t = el.tag.split("}")[-1]
            if t == "x":
                return shared[i][int(el.get("v"))]
            if t == "n":
                return float(el.get("v"))
            if t == "s":
                return el.get("v")
            return None

        with z.open("xl/pivotCache/pivotCacheRecords1.xml") as rf:
            for _, el in ET.iterparse(rf, events=("end",)):
                if el.tag.endswith("}r"):
                    ch = list(el)
                    if gv(ch[0], 0) == "All Companies":
                        cnty = str(gv(ch[31], 31) or "").strip()
                        raw_zip = str(gv(ch[3], 3) or "").strip().zfill(5)
                        if cnty and cnty != "z No County" and raw_zip:
                            yr_raw = str(gv(ch[1], 1))
                            year = int(f"20{yr_raw}") if len(yr_raw) == 2 else int(yr_raw)
                            zcta = ZIP_ALIAS.get(raw_zip, raw_zip)
                            ptype = str(gv(ch[2], 2) or "").strip()
                            d = agg[(year, cnty, zcta)]
                            exp = float(gv(ch[14], 14) or 0)
                            d["earned_premium"] += float(gv(ch[13], 13) or 0)
                            d["earned_exposure"] += exp
                            if ptype == "FP":
                                d["fair_plan_exposure"] += exp
                            d["high_extreme_risk_count"] += float(gv(ch[11], 11) or 0) + float(gv(ch[12], 12) or 0)
                            d["noncat_losses"] += (
                                float(gv(ch[15], 15) or 0)
                                + float(gv(ch[17], 17) or 0)
                                + float(gv(ch[19], 19) or 0)
                                + float(gv(ch[21], 21) or 0)
                            )
                            d["noncat_claims"] += (
                                float(gv(ch[16], 16) or 0)
                                + float(gv(ch[18], 18) or 0)
                                + float(gv(ch[20], 20) or 0)
                                + float(gv(ch[22], 22) or 0)
                            )
                            d["cat_fire_losses"] += float(gv(ch[23], 23) or 0) + float(gv(ch[27], 27) or 0)
                            d["cat_fire_claims"] += float(gv(ch[24], 24) or 0) + float(gv(ch[28], 28) or 0)
                            d["cat_smoke_losses"] += float(gv(ch[25], 25) or 0) + float(gv(ch[29], 29) or 0)
                            d["cat_smoke_claims"] += float(gv(ch[26], 26) or 0) + float(gv(ch[30], 30) or 0)
                    el.clear()
    return agg


def parse_cdi_nonrenewals_by_zip():
    agg = defaultdict(lambda: {"renewed": 0.0, "nonrenewed": 0.0})
    wb = openpyxl.load_workbook(CDI_NONRENEW_PATH, read_only=True)
    ws = wb["New Renew Nonrenew"]
    rows_iter = ws.iter_rows(values_only=True)
    next(rows_iter)
    for row in rows_iter:
        cnty_raw, zip_raw, yr, _new, ren, nonren = row[:6]
        cnty = str(cnty_raw or "").strip()
        if not cnty or yr is None or zip_raw is None:
            continue
        zcta = ZIP_ALIAS.get(str(int(zip_raw)).zfill(5), str(int(zip_raw)).zfill(5))
        d = agg[(int(yr), cnty, zcta)]
        d["renewed"] += float(ren or 0)
        d["nonrenewed"] += float(nonren or 0)
    return agg


def allocate_to_tracts(
    zip_metrics: dict[str, dict[str, float]],
    xwalk: dict[str, list[tuple[str, float]]],
):
    tracts = defaultdict(lambda: defaultdict(float))
    unmatched = []
    for zcta, vals in zip_metrics.items():
        links = xwalk.get(zcta)
        if not links:
            unmatched.append(zcta)
            continue
        for geoid, w in links:
            tdict = tracts[geoid]
            for k, v in vals.items():
                tdict[k] += v * w
    return tracts, unmatched


def write_csv(filename: str, fieldnames: list[str], rows: list[dict]):
    out = EVENTS_DIR / filename
    with open(out, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fieldnames)
        w.writeheader()
        w.writerows(rows)
    print(f"Wrote {out.name:38s}: {len(rows):4d} tracts")


def remove_old_county_csvs():
    old_files = [
        "ca_wildfires_2018_by_county.csv",
        "ca_wildfires_2020_by_county.csv",
        "ca_wildfires_2021_by_county.csv",
        "ca_wildfires_2018_2023_by_county.csv",
        "ca_wildfires_2025_la_by_county.csv",
    ]
    for fname in old_files:
        p = EVENTS_DIR / fname
        if p.exists():
            p.unlink()
            print(f"Removed old county CSV: {fname}")


def main():
    remove_old_county_csvs()
    pop_by_year = load_tract_populations()
    xwalk_2010 = build_zcta_to_tract_2010()
    xwalk_2020 = build_zcta_to_tract_2020(pop_by_year[2022])

    cdi_losses = parse_cdi_by_year_county_zip()
    cdi_nonren = parse_cdi_nonrenewals_by_zip()

    cdi_fields = [
        "GEOID",
        "cat_fire_claims",
        "cat_fire_losses",
        "cat_smoke_claims",
        "cat_smoke_losses",
        "total_fire_smoke_claims",
        "total_fire_smoke_losses",
        "claims_per_1000_residents",
        "loss_per_capita",
        "avg_loss_per_claim",
        "loss_ratio_pct",
        "earned_premium",
        "earned_exposure",
        "fair_plan_share_pct",
        "high_extreme_risk_pct",
    ]
    cdi_nonren_fields = cdi_fields + ["nonrenewed_policies", "nonrenewal_rate_pct"]

    # 1. Individual named CDI wildfire events
    for ev in CDI_EVENTS:
        yr = ev["year"]
        xwalk = xwalk_2010 if ev["vintage"] == "2010" else xwalk_2020
        pops = pop_by_year[yr]
        zip_map: dict[str, dict[str, float]] = defaultdict(lambda: defaultdict(float))
        for (y, cnty, zcta), vals in cdi_losses.items():
            if y == yr and cnty in ev["counties"]:
                for k, v in vals.items():
                    zip_map[zcta][k] += v
        if ev["include_nonren"]:
            for (y, cnty, zcta), nr in cdi_nonren.items():
                if y == yr and cnty in ev["counties"] and zcta in zip_map:
                    zip_map[zcta]["renewed"] += nr["renewed"]
                    zip_map[zcta]["nonrenewed"] += nr["nonrenewed"]

        tract_agg, _unmatched = allocate_to_tracts(zip_map, xwalk)
        rows = []
        for geoid in sorted(tract_agg):
            d = tract_agg[geoid]
            cat_claims = round(d["cat_fire_claims"] + d["cat_smoke_claims"])
            if cat_claims < ev["min_cat_claims"]:
                continue  # Omit tracts with zero wildfire/smoke claims -> gray on map
            tot_claims = d["cat_fire_claims"] + d["cat_smoke_claims"] + d["noncat_claims"]
            tot_losses = d["cat_fire_losses"] + d["cat_smoke_losses"] + d["noncat_losses"]
            prem = d["earned_premium"]
            exp = d["earned_exposure"]
            pop = pops.get(geoid, 0.0)
            row = {
                "GEOID": geoid,
                "cat_fire_claims": round(d["cat_fire_claims"]),
                "cat_fire_losses": round(d["cat_fire_losses"]),
                "cat_smoke_claims": round(d["cat_smoke_claims"]),
                "cat_smoke_losses": round(d["cat_smoke_losses"]),
                "total_fire_smoke_claims": round(tot_claims),
                "total_fire_smoke_losses": round(tot_losses),
                "claims_per_1000_residents": round((tot_claims / pop) * 1000, 2) if pop > 0 else 0.0,
                "loss_per_capita": round(tot_losses / pop, 2) if pop > 0 else 0.0,
                "avg_loss_per_claim": round(tot_losses / tot_claims) if tot_claims > 0 else 0,
                "loss_ratio_pct": round((tot_losses / prem) * 100, 2) if prem > 0 else 0.0,
                "earned_premium": round(prem),
                "earned_exposure": round(exp),
                "fair_plan_share_pct": round((d["fair_plan_exposure"] / exp) * 100, 2) if exp > 0 else 0.0,
                "high_extreme_risk_pct": round((d["high_extreme_risk_count"] / exp) * 100, 2) if exp > 0 else 0.0,
            }
            if ev["include_nonren"]:
                denom = d["renewed"] + d["nonrenewed"]
                row["nonrenewed_policies"] = round(d["nonrenewed"])
                row["nonrenewal_rate_pct"] = round((d["nonrenewed"] / denom) * 100, 2) if denom > 0 else 0.0
            rows.append(row)
        write_csv(ev["csv"], cdi_nonren_fields if ev["include_nonren"] else cdi_fields, rows)

    # 2. Cumulative 2018-2023 CA Wildfires by 2020 Tract (omitting tracts with 0 cat claims)
    cum_zip: dict[str, dict[str, float]] = defaultdict(lambda: defaultdict(float))
    for (y, _cnty, zcta), vals in cdi_losses.items():
        if 2018 <= y <= 2023:
            for k, v in vals.items():
                cum_zip[zcta][k] += v
    for (y, _cnty, zcta), nr in cdi_nonren.items():
        if 2020 <= y <= 2023 and zcta in cum_zip:
            cum_zip[zcta]["renewed"] += nr["renewed"]
            cum_zip[zcta]["nonrenewed"] += nr["nonrenewed"]

    cum_tracts, _ = allocate_to_tracts(cum_zip, xwalk_2020)
    pops_2023 = pop_by_year[2023]
    cum_rows = []
    for geoid in sorted(cum_tracts):
        d = cum_tracts[geoid]
        if round(d["cat_fire_claims"] + d["cat_smoke_claims"]) < 1:
            continue
        tot_claims = d["cat_fire_claims"] + d["cat_smoke_claims"] + d["noncat_claims"]
        tot_losses = d["cat_fire_losses"] + d["cat_smoke_losses"] + d["noncat_losses"]
        prem = d["earned_premium"]
        exp = d["earned_exposure"]
        pop = pops_2023.get(geoid, 0.0)
        denom = d["renewed"] + d["nonrenewed"]
        cum_rows.append(
            {
                "GEOID": geoid,
                "cat_fire_claims": round(d["cat_fire_claims"]),
                "cat_fire_losses": round(d["cat_fire_losses"]),
                "cat_smoke_claims": round(d["cat_smoke_claims"]),
                "cat_smoke_losses": round(d["cat_smoke_losses"]),
                "total_fire_smoke_claims": round(tot_claims),
                "total_fire_smoke_losses": round(tot_losses),
                "claims_per_1000_residents": round((tot_claims / pop) * 1000, 2) if pop > 0 else 0.0,
                "loss_per_capita": round(tot_losses / pop, 2) if pop > 0 else 0.0,
                "avg_loss_per_claim": round(tot_losses / tot_claims) if tot_claims > 0 else 0,
                "loss_ratio_pct": round((tot_losses / prem) * 100, 2) if prem > 0 else 0.0,
                "earned_premium": round(prem),
                "earned_exposure": round(exp),
                "fair_plan_share_pct": round((d["fair_plan_exposure"] / exp) * 100, 2) if exp > 0 else 0.0,
                "high_extreme_risk_pct": round((d["high_extreme_risk_count"] / exp) * 100, 2) if exp > 0 else 0.0,
                "nonrenewed_policies": round(d["nonrenewed"]),
                "nonrenewal_rate_pct": round((d["nonrenewed"] / denom) * 100, 2) if denom > 0 else 0.0,
            }
        )
    write_csv("ca_wildfires_2018_2023_by_tract.csv", cdi_nonren_fields, cum_rows)

    # 3. 2025 LA Wildfires separated into Palisades Fire & Eaton Fire (OpenFEMA DR-4856)
    dr = json.loads(OPENFEMA_ZIP_PATH.read_text(encoding="utf-8"))
    pops_2024 = pop_by_year[2024]
    fema_fields = [
        "GEOID",
        "ia_registrations",
        "approved_claims",
        "inspected_damage",
        "ihp_approved_amount",
        "repair_replace_amount",
        "rental_assist_amount",
        "other_needs_amount",
        "avg_ihp_per_approved_claim",
        "registrations_per_1000_residents",
    ]
    for fire_csv, zip_set in (
        ("ca_palisades_2025_by_tract.csv", PALISADES_ZIPS),
        ("ca_eaton_2025_by_tract.csv", EATON_ZIPS),
    ):
        fema_zip: dict[str, dict[str, float]] = defaultdict(lambda: defaultdict(float))
        for src, is_owner in (("owners", True), ("renters", False)):
            for r in dr[src]:
                if r.get("state") != "CA":
                    continue
                raw_z = str(r.get("zipCode") or "").strip().zfill(5)
                if raw_z not in zip_set:
                    continue
                zcta = ZIP_ALIAS.get(raw_z, raw_z)
                fema_zip[zcta]["ia_registrations"] += float(r.get("validRegistrations") or 0)
                fema_zip[zcta]["approved_claims"] += float(r.get("approvedForFemaAssistance") or 0)
                if is_owner:
                    fema_zip[zcta]["inspected_damage"] += float(r.get("totalDamage") or 0)
                fema_zip[zcta]["ihp_approved_amount"] += float(r.get("totalApprovedIhpAmount") or 0)
                fema_zip[zcta]["repair_replace_amount"] += float(r.get("repairReplaceAmount") or 0)
                fema_zip[zcta]["rental_assist_amount"] += float(r.get("rentalAmount") or 0)
                fema_zip[zcta]["other_needs_amount"] += float(r.get("otherNeedsAmount") or 0)

        fema_tracts, _ = allocate_to_tracts(fema_zip, xwalk_2020)
        fema_rows = []
        for geoid in sorted(fema_tracts):
            d = fema_tracts[geoid]
            regs = round(d["ia_registrations"])
            if regs < 1:
                continue
            appr = d["approved_claims"]
            ihp = d["ihp_approved_amount"]
            pop = pops_2024.get(geoid, 0.0)
            fema_rows.append(
                {
                    "GEOID": geoid,
                    "ia_registrations": regs,
                    "approved_claims": round(appr),
                    "inspected_damage": round(d["inspected_damage"]),
                    "ihp_approved_amount": round(ihp),
                    "repair_replace_amount": round(d["repair_replace_amount"]),
                    "rental_assist_amount": round(d["rental_assist_amount"]),
                    "other_needs_amount": round(d["other_needs_amount"]),
                    "avg_ihp_per_approved_claim": round(ihp / appr) if appr > 0 else 0,
                    "registrations_per_1000_residents": round((d["ia_registrations"] / pop) * 1000, 2) if pop > 0 else 0.0,
                }
            )
        write_csv(fire_csv, fema_fields, fema_rows)


if __name__ == "__main__":
    main()
