"""Run python3 -m unittest -v in this project. No source download required."""

import csv
import json
import tempfile
import unittest
from pathlib import Path

import prepare as p


class Calculations(unittest.TestCase):
    def test_valid_zero_and_missingness(self):
        self.assertEqual(p.percent("0.0"), 0.0)
        self.assertIsNone(p.percent("Suppressed"))
        self.assertIsNone(p.percent("Not available"))
        self.assertIsNone(p.difference(None, 12))
        self.assertEqual(p.summarize(0, False, [0, None, 1, 2, 3]), (1.5, -1.5, 4, 100))
        self.assertEqual(p.summarize(5, True, [None]), (None, None, 0, None))
        self.assertEqual(p.summarize(None, True, [2, 3]), (2.5, None, 2, None))

    def test_direction_and_ties(self):
        self.assertEqual(p.summarize(3, True, [1, 2, 3, 4])[-1], 75)
        self.assertEqual(p.summarize(3, False, [1, 2, 3, 4])[-1], 50)
        self.assertEqual(p.summarize(5.1, False, [3.1, 3.6])[:2], (3.35, 1.75))

    def test_mixed_location_suffix(self):
        self.assertEqual(p.clean_name("  Lanark Lodge (Ont.)"), "Lanark Lodge")
        self.assertEqual(p.clean_name("Home (West)"), "Home (West)")
        self.assertEqual(p.fiscal_year("2024–2025"), p.fiscal_year("2024-25"))
        with self.assertRaises(ValueError):
            p.fiscal_year("2024-2026")

    def test_match_settings_and_county_exclusion(self):
        names = list(p.TARGETS) + [f"External {i}" for i in range(11)]
        attributes = {(name, 2024): ("Large", "Urban") for name in names}
        features = {key: {p.MIX[0]: 1.0} for key in attributes}
        attributes[names[-1], 2024] = ("Large", "Rural/remote")
        matches = p.match(names[0], 2024, attributes, features)
        self.assertFalse(matches["relaxed"])
        self.assertEqual(set(matches["peers"]), set(names[3:-1]))
        limited = p.match(names[0], 2024, attributes, features, set(names[5:]))
        self.assertTrue(limited["relaxed"])
        self.assertEqual(set(limited["peers"]), set(names[5:]))

    def test_raw_filter_and_duplicate_detection(self):
        fields = {key: "Not applicable" for key in p.REQUIRED}
        fields.update({"Place or organization": "Home (Ont.)", "Province/territory": "Ontario",
                       "Reporting level": "Facility", "Time scale": "Fiscal year",
                       "Time frame": "2024–2025", "Main metric": "Yes", "Unit of measure": "Percent",
                       "Metric": "Risk-adjusted rate", "Metric value": "Suppressed",
                       "Indicator": next(iter(p.INDICATORS))})
        with tempfile.TemporaryDirectory(dir=p.ROOT) as folder:
            path = Path(folder) / "test.csv"
            with path.open("w", newline="", encoding="utf-8-sig") as f:
                writer = csv.DictWriter(f, fieldnames=p.REQUIRED)
                writer.writeheader()
                writer.writerow(fields)
                writer.writerow({**fields, "Breakdowns": "Age", "Metric value": "70"})
                writer.writerow({**fields, "Main metric": "No"})
                writer.writerow({**fields, "Reporting level": "Corporation"})
            before = p.checksum(path)
            _, _, results, _, _ = p.extract(path)
            self.assertEqual(p.checksum(path), before)
            self.assertEqual(len(results), 1)
            self.assertEqual(results["Home", 2024, "falls"].status, "Suppressed")
            with path.open("a", newline="", encoding="utf-8") as f:
                csv.DictWriter(f, fieldnames=p.REQUIRED).writerow(fields)
            with self.assertRaisesRegex(ValueError, "Duplicate"):
                p.extract(path)


class Snapshot(unittest.TestCase):
    def test_complete_dashboard(self):
        data = p.ROOT / "dashboard/data"
        info = json.loads((data / "snapshot.json").read_text(encoding="utf-8"))
        csv_path = data / "comparisons.csv"
        self.assertEqual(p.checksum(csv_path), info["comparisons_sha256"])
        with csv_path.open(encoding="utf-8-sig", newline="") as f:
            rows = list(csv.DictReader(f))
        expected = {(h, y, m) for h in p.HOMES for y in info["years"] for m in p.QUALITY.values()}
        self.assertEqual(len(rows), len(expected))
        self.assertEqual({(r["home"], r["fiscal_year"], r["indicator"]) for r in rows}, expected)
        self.assertNotIn("home_rate_pct", rows[0])
        self.assertNotIn("ontario_rate_pct", rows[0])
        for r in rows:
            self.assertEqual(r["preferred"] == "higher", r["indicator"] == "improve")
            for b in ("peer", "municipal"):
                peers = info["groups"][r["home"]][b]["peers"]
                self.assertFalse(set(peers) & p.TARGETS.keys())
                self.assertEqual(len(set(peers)), int(r[b + "_total"]))
                self.assertLessEqual(int(r[b + "_reporting"]), len(peers))
            if r["fiscal_year"] == info["years"][0]:
                self.assertEqual(r["annual_change_pp"], "")
