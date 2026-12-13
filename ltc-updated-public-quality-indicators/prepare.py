"""Generate the County of Lambton comparison report from the CIHI bulk CSV.

Standard library only, Python 3.10+. The dashboard never reads data/raw or
data/internal. All numbers use percentage points, e.g. 12.5 means 12.5%.
"""

import argparse
import csv
import hashlib
import io
import json
import math
import os
import re
import statistics
import tempfile
import urllib.request
from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent
FILENAME = "indicator-library-all-indicator-data-en.csv"
URL = "https://www.cihi.ca/sites/default/files/document/" + FILENAME
SOURCE = "https://www.cihi.ca/en/access-data-and-reports/indicator-library/download-indicator-data"
ROSTER = ROOT.parent / "data" / "raw" / "municipal_home_roster.csv"
HOMES = ("Lambton Meadowview Villa", "Marshall Gowland Manor", "North Lambton Lodge")
TARGETS = {f"County of Lambton — {name}": name for name in HOMES}
QUALITY = {
    "Falls in the Last 30 Days": "falls",
    "Experiencing Pain": "pain",
    "Experiencing Worsened Pain": "worse_pain",
    "Worsened Pressure Ulcer": "ulcer",
    "Worsened Depressive Mood": "mood",
    "Worsened Physical Functioning": "decline",
    "Improved Physical Functioning": "improve",
    "Restraint Use": "restraint",
    "Potentially Inappropriate Use of Antipsychotics": "antipsychotics",
}
INDICATORS = {label + " in Long-Term Care": slug for label, slug in QUALITY.items()}
MIX = (
    "Female Long-Term Care Residents",
    "Long-Term Care Residents Older Than 85",
    "Long-Term Care Residents Younger Than 65",
    "Long-Term Care Residents with Dementia",
    "Long-Term Care Residents with Congestive Heart Failure",
)
MISSING = {"", "-", "Suppressed", "Not available", "Not applicable", "Not reported"}
SEGMENT = ("Indicator segment", "Segment value", "Breakdowns", "Breakdown value",
           "Level 2 breakdown", "Level 2 breakdown value", "Level 3 breakdown",
           "Level 3 breakdown value")
REQUIRED = ("Place or organization", "Province/territory", "Reporting level",
            "Time scale", "Time frame", "Indicator", "Main metric", "Metric",
            "Metric value", "Unit of measure", "Confidence interval lower limit",
            "Confidence interval upper limit", "Long-Term Care Facility Size",
            "Urban or rural/remote", "Refresh date", *SEGMENT)


def checksum(path):
    digest = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def download():
    """Store complete, byte-identical snapshots. Never replace a prior download."""
    folder = ROOT / "data/raw"
    folder.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=folder, suffix=".part", delete=False) as tmp:
        partial = Path(tmp.name)
        try:
            req = urllib.request.Request(URL, headers={"User-Agent": "LTC-indicator-study/1.0"})
            with urllib.request.urlopen(req, timeout=180) as response:
                if response.status != 200:
                    raise ValueError(f"Expected a complete response, got {response.status}")
                size = response.headers.get("Content-Length")
                for block in iter(lambda: response.read(1024 * 1024), b""):
                    tmp.write(block)
            if size and tmp.tell() != int(size):
                raise ValueError("Incomplete download")
            tmp.close()
            dest = folder / checksum(partial) / FILENAME
            dest.parent.mkdir(exist_ok=True)
            if dest.exists():
                if checksum(dest) != dest.parent.name:
                    raise ValueError(f"Checksum mismatch in existing snapshot {dest}")
            else:
                os.link(partial, dest)
            return dest
        finally:
            partial.unlink(missing_ok=True)


def clean_name(s):
    return re.sub(r" \(Ont\.\)$", "", " ".join(s.split()))


def fiscal_year(s):
    match = re.fullmatch(r"(\d{4})\s*[-–—]\s*(\d{4}|\d{2})", s)
    if not match or not str(int(match[1]) + 1).endswith(match[2]):
        raise ValueError(f"Invalid fiscal year {s!r}")
    return int(match[1])


def period(year):
    return f"{year}–{year + 1}"


def percent(s):
    if s in MISSING:
        return None
    value = float(s.removesuffix("%"))
    if not 0 <= value <= 100:
        raise ValueError(f"Invalid percentage {s!r}")
    return value


@dataclass(frozen=True)
class Result:
    rate: float | None = None
    status: str = "No row"
    low: float | None = None
    high: float | None = None
    refreshed: str = ""


def extract(path):
    results = {}
    features = defaultdict(dict)
    attributes = {}
    years = set()
    with path.open(encoding="utf-8-sig", newline="") as f:
        rows = csv.reader(f, strict=True)
        headers = [h.strip() for h in next(rows)]
        missing = set(REQUIRED) - set(headers)
        if missing or len(set(headers)) != len(headers):
            raise ValueError(f"Check duplicate or missing CIHI headers {sorted(missing)}")
        idx = {h: headers.index(h) for h in REQUIRED}
        names = set(INDICATORS) | set(MIX)
        total = 0
        for row in rows:
            if not row:
                continue
            total += 1
            if len(row) != len(headers):
                raise ValueError(f"Invalid number of fields in record {total}")
            if (row[idx["Province/territory"]] != "Ontario"
                    or row[idx["Indicator"]] not in names
                    or row[idx["Main metric"]] != "Yes"):
                continue
            fields = {k: row[i].strip() for k, i in idx.items()}
            if fields["Time scale"] != "Fiscal year" or any(
                    fields[k] not in {"", "-", "Not applicable"} for k in SEGMENT):
                continue
            name = clean_name(fields["Place or organization"])
            level = fields["Reporting level"]
            if level != "Facility" and (level, name) != ("Province/territory", "Ontario"):
                continue
            label, metric = fields["Indicator"], fields["Metric"]
            year = fiscal_year(fields["Time frame"])
            raw = fields["Metric value"]
            if label in MIX:
                if level == "Facility" and metric == "Percent":
                    mix = features[(name, year)]
                    if label in mix:
                        raise ValueError(f"Duplicate resident characteristic {name}, {year}, {label}")
                    mix[label] = percent(raw)
                continue
            if metric != "Risk-adjusted rate" or fields["Unit of measure"] != "Percent":
                continue
            key = (name, year, INDICATORS[label])
            if key in results:
                raise ValueError(f"Duplicate CIHI main result {key}")
            years.add(year)
            value = percent(raw)
            low = percent(fields["Confidence interval lower limit"])
            high = percent(fields["Confidence interval upper limit"])
            if value is None:
                low = high = None
            results[key] = Result(value, "Reported" if value is not None else raw or "Missing",
                                  low, high, fields["Refresh date"])
            if level == "Facility":
                size, setting = fields["Long-Term Care Facility Size"], fields["Urban or rural/remote"]
                if size not in MISSING:
                    pair = (size, setting if setting not in MISSING else "")
                    if attributes.setdefault((name, year), pair) != pair:
                        raise ValueError(f"Inconsistent annual size or setting for {name}, {year}")
    return total, sorted(years), results, attributes, features


def load_roster(path):
    with path.open(encoding="utf-8-sig", newline="") as f:
        return {clean_name(r["place_or_organization"]) for r in csv.DictReader(f)
                if r.get("match_status", "matched") == "matched" and r["place_or_organization"]}


def match(target, year, attributes, features, roster=None):
    """Follow R/02_select_comparable_homes.R. Distances never use quality outcomes."""
    size, setting = attributes[target, year]
    target_mix = features.get((target, year), {})
    keys = [k for k in MIX if target_mix.get(k) is not None]
    if not keys:
        raise ValueError(f"No matching characteristics for {target} in {year}")
    pool = [name for (name, y), (s, _) in attributes.items()
            if y == year and s == size and name not in TARGETS
            and (roster is None or name in roster)
            and all(features.get((name, year), {}).get(k) is not None for k in keys)]
    same = [n for n in pool if setting and attributes[n, year][1] == setting]
    relaxed = len(same) < 10
    candidates = sorted(pool if relaxed else same)
    if not candidates:
        raise ValueError(f"Empty comparison group for {target}")
    # Centering cancels when taking differences of z-scores. Include the
    # target in the sample standard deviation, as in scale() in the R project.
    sd = {k: statistics.stdev(features[n, year][k] for n in [target, *candidates])
          for k in keys}

    def distance(name):
        return math.sqrt(sum(((features[name, year][k] - target_mix[k]) / sd[k]) ** 2
                             for k in keys if sd[k]))

    selected = sorted(candidates, key=lambda n: (distance(n), n))[:10]
    return {"peers": selected, "eligible": len(candidates),
            "relaxed": relaxed, "characteristics": len(keys)}


def difference(a, b):
    return round(a - b, 3) if a is not None and b is not None else None


def summarize(value, higher, values):
    valid = sorted(x for x in values if x is not None)
    median = round(statistics.median(valid), 3) if valid else None
    share = None
    if valid and value is not None:
        count = sum((value >= x if higher else value <= x) for x in valid)
        share = round(count / len(valid) * 100, 1)
    return median, difference(value, median), len(valid), share


def build(years, results, attributes, features, municipal):
    # Freeze matches across time for a fair longitudinal comparison.
    common = [y for y in years if all((n, y) in attributes and (n, y) in features
                                      for n in TARGETS)]
    if not common:
        raise ValueError("No common resident profile year for the three Lambton homes")
    match_year = max(common)
    public, private, groups = [], [], {}
    for target, home in TARGETS.items():
        groups[home] = {
            "peer": match(target, match_year, attributes, features),
            "municipal": match(target, match_year, attributes, features, municipal),
        }
        for year in years:
            for label, code in INDICATORS.items():
                higher = code == "improve"
                result = results.get((target, year, code), Result())
                provincial = results.get(("Ontario", year, code), Result())
                previous = results.get((target, year - 1, code), Result())
                row = dict(home=home, fiscal_year=period(year), indicator=code,
                           indicator_label=label.removesuffix(" in Long-Term Care"),
                           preferred="higher" if higher else "lower",
                           home_status=result.status,
                           annual_change_pp=difference(result.rate, previous.rate),
                           ontario_gap_pp=difference(result.rate, provincial.rate),
                           ontario_status=provincial.status)
                detail = dict(home=home, fiscal_year=period(year), indicator=label,
                              home_rate_pct=result.rate, home_status=result.status,
                              ci_lower_pct=result.low, ci_upper_pct=result.high,
                              ontario_rate_pct=provincial.rate, ontario_status=provincial.status,
                              annual_change_pp=row["annual_change_pp"],
                              source_refresh=result.refreshed)
                for scope, group in groups[home].items():
                    values = [results.get((n, year, code), Result()).rate for n in group["peers"]]
                    median, gap, n, share = summarize(result.rate, higher, values)
                    row.update({scope + "_gap_pp": gap, scope + "_reporting": n,
                                scope + "_total": len(values), scope + "_met_or_exceeded_pct": share})
                    detail[scope + "_median_pct"] = median
                    detail[scope + "_reporting"] = n
                detail["source"] = "Canadian Institute for Health Information (CIHI) Indicator Library"
                detail["source_url"] = SOURCE
                public.append(row)
                private.append(detail)
    return public, private, groups, match_year


def to_csv(rows):
    stream = io.StringIO(newline="")
    writer = csv.DictWriter(stream, fieldnames=rows[0], lineterminator="\n")
    writer.writeheader()
    writer.writerows(rows)
    return "\ufeff" + stream.getvalue()


def generate(path, roster, accessed):
    source_hash = checksum(path)
    total, years, results, attrs, features = extract(path)
    # This project targets the complete post-XLSX export. Reject the common
    # Excel truncation failure even when some LTC rows happen to be present.
    if total < 1_048_576:
        raise ValueError("File fits an Excel grid. Check for a truncated CSV and use the full export.")
    if len(years) < 2 or years != list(range(min(years), max(years) + 1)):
        raise ValueError("Check annual reporting coverage")
    required = {(home, code) for home in [*TARGETS, "Ontario"] for code in INDICATORS.values()}
    if not required <= {(n, c) for n, _, c in results}:
        raise ValueError("Expected home, province or indicator missing. Check the new release.")
    public, private, groups, match_year = build(years, results, attrs, features, load_roster(roster))
    for home in HOMES:
        if not any(r["home"] == home and r["home_status"] == "Reported"
                   and r["fiscal_year"] == period(years[-1]) for r in public):
            raise ValueError(f"Check coverage for {home} in the last period")
    if checksum(path) != source_hash:
        raise ValueError("CSV changed during processing")
    public_csv = to_csv(public)
    metadata = {
        "source": SOURCE, "url": URL, "accessed": accessed.isoformat(),
        "source_sha256": source_hash, "source_bytes": path.stat().st_size,
        "source_records": total, "selected_records": len(results),
        "result_statuses": dict(sorted(Counter(r.status for r in results.values()).items())),
        "years": [period(y) for y in years], "profiles": period(match_year),
        "homes": list(HOMES), "groups": groups,
        "comparisons": len(public),
        "comparisons_sha256": hashlib.sha256(public_csv.encode()).hexdigest(),
        "roster_lf_sha256": hashlib.sha256(roster.read_text(encoding="utf-8").encode()).hexdigest(),
    }
    return {"dashboard/data/comparisons.csv": public_csv,
            "dashboard/data/snapshot.json": json.dumps(metadata, ensure_ascii=False, indent=2) + "\n",
            "data/internal/Lambton_LTC_rates.csv": to_csv(private)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--source", type=Path, help="Unedited CIHI all-indicator CSV")
    source.add_argument("--download", action="store_true", help="Download a new immutable snapshot")
    parser.add_argument("--roster", type=Path, default=ROSTER)
    parser.add_argument("--accessed", type=date.fromisoformat, default=date.today(),
                        help="Retrieval date of a local source in YYYY-MM-DD")
    args = parser.parse_args()
    path = args.source or download()
    print(f"Reading {path}")
    outputs = generate(path, args.roster, args.accessed)
    for rel in outputs:
        if (ROOT / rel).resolve() in (path.resolve(), args.roster.resolve()):
            raise ValueError("An input points to a generated output. Choose another path.")
    with tempfile.TemporaryDirectory(dir=ROOT) as staging:
        for rel, body in outputs.items():
            dest = ROOT / rel
            dest.parent.mkdir(parents=True, exist_ok=True)
            (Path(staging) / dest.name).write_bytes(body.encode("utf-8"))
        for rel in outputs:
            dest = ROOT / rel
            (Path(staging) / dest.name).replace(dest)
            print(f"Wrote {dest}")


if __name__ == "__main__":
    main()
