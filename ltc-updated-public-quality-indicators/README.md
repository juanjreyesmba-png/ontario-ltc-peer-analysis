# LTC updated public quality indicators

Compare the three County of Lambton homes on nine risk-adjusted long-term care measures. The included snapshot covers 2020–21 through 2024–25. It uses calculations from the Canadian Institute for Health Information (CIHI) Indicator Library, retrieved December 13, 2026. The fiscal year shown is the period measured. The download date can be much later.

## Run in the Peer LTC Analysis Codespace

From the repository root on `main`, run this command. The dashboard needs no packages or data download.

```sh
python3 -m http.server 8000 --directory ltc-updated-public-quality-indicators/dashboard
```

Open **Ports**, then **Open in Browser** for port 8000. Keep the forwarded port private for a screen-share demo. Only serve the `dashboard` directory. Stop the server with Ctrl+C.

Alternatively, open `LTC updated public quality indicators.code-workspace` in VS Code and run **Tasks → Run Build Task**. There are also tasks for testing and refreshing the report.

## A short demo

1. Start with **Falls in the last 30 days** in 2024–25. Select a home to see all nine gaps. The dashed line represents parity with the benchmark.
2. Choose **Marshall Gowland Manor**. Its falls rate was 1.65 percentage points above its matched peer median. Select **Annual change** to see its rate fall by 0.3 points from the previous year. The two views answer different questions.
3. Switch back to **Benchmark gap**, select **Improved physical functioning** and point out that higher rates are favourable for this measure. Select **Municipal peer median** to see the effect of changing the comparison group.
4. Use **Peer groups** to inspect the matches. Use **Data table** to filter or sort, then **Export CSV** to open your selection in Excel. The export menu also offers [all years and benchmarks](dashboard/data/comparisons.csv).

Select a year on the chart or use the year menu. The expand control shows a larger chart with a table of its values. The address bar stores the selected view and filters.

## Refresh the analysis

Use Python 3.10 or later from this folder. The script reads the repository’s [municipal roster](../data/raw/municipal_home_roster.csv). It leaves the older R analysis, workbook and inspection demo untouched.

```sh
cd ltc-updated-public-quality-indicators
python3 prepare.py --download
python3 -m unittest -v
```

The downloader keeps the original bytes under `data/raw/<sha256>/`, reuses identical files and preserves older snapshots. To use a complete, already downloaded CSV, run the following command with the actual file path and retrieval date in place of the example.

```sh
python3 prepare.py --source data/raw/indicator-library-all-indicator-data-en.csv --accessed 2026-12-13
```

Use the [full CSV download](https://www.cihi.ca/en/access-data-and-reports/indicator-library/download-indicator-data). Never save it from Excel. The script streams the entire file and checks headers, duplicates, completeness of the download where available, percentage ranges and coverage. It rejects a file small enough to be an Excel-truncated export. A row-count guard cannot detect every partial file. Check the release date and [snapshot metadata](dashboard/data/snapshot.json) before committing a refresh.

| Output | Use |
| --- | --- |
| `dashboard/data/comparisons.csv` | One row per home, year and indicator with calculated gaps, changes, peer coverage and peer shares. |
| `dashboard/data/snapshot.json` | Source URL, checksums, counts, fiscal years and peer groups. |
| `data/internal/Lambton_LTC_rates.csv` | Internal Excel report with original rates, home confidence limits, Ontario rates, peer medians, reporting counts and source details. Excluded from Git and the web directory. |

After reviewing a refresh, stage only the comparison CSV and snapshot metadata. The hosted demo is a separate snapshot and needs redeploying after an update.

```sh
git add -- dashboard/data/comparisons.csv dashboard/data/snapshot.json
git diff --cached --stat
git commit -m "Refresh Lambton LTC comparisons from CIHI"
git push
```

## How to read the results

- The filter selects Ontario facilities and the Ontario provincial result, fiscal years, unsplit main metrics and risk-adjusted percentages. It matches by header and removes the optional trailing `(Ont.)` before joining home names.
- Peer matching follows [the repository method](../R/02_select_comparable_homes.R). We exclude all three target homes, match facility size, and require the same urban or rural setting when at least ten candidates qualify. The municipal option first restricts candidates to the roster’s matched entries.
- We use the latest common resident profile year and hold each group fixed across years. We choose up to ten nearest homes by Euclidean distance after standardizing resident mix within the candidate group plus the target. Matching uses shares of residents who are female, older than 85, younger than 65, living with dementia and living with congestive heart failure. A missing target characteristic is omitted. Candidates need all characteristics used for their match. A constant characteristic contributes zero distance.
- `*_gap_pp` is the home rate minus the reporting peer median or published Ontario rate. `annual_change_pp` is the home rate minus its own previous-year rate. Both are percentage-point differences. In the internal CSV, 12.5 in a `*_pct` field means 12.5%. Do not apply Excel’s percent format to those values.
- Lower is preferable for eight measures. Higher is preferable for improved physical functioning. The cards count comparable measures at or better than the chosen benchmark. `*_met_or_exceeded_pct` counts ties and uses only peers reporting that year. Each peer has one vote. A blank number means unavailable. A reported zero remains zero.
- Gaps are descriptive. They do not establish statistical significance, causality or an overall quality ranking. Changes in reporting, assessment methods and coverage can affect comparisons.

## Source and use

Data source and copyright holder: Canadian Institute for Health Information, [Indicator Library](https://www.cihi.ca/en/access-data-and-reports/indicator-library). The long-term care quality indicators were developed by interRAI. The calculations and interpretations are the project’s own. See [CIHI methodology for falls](https://www.cihi.ca/en/indicators/falls-in-the-last-30-days-in-long-term-care), [improved physical functioning](https://www.cihi.ca/en/indicators/improved-physical-functioning-in-long-term-care) and [terms of use](https://www.cihi.ca/en/about-cihi/terms-of-use). Keep the original download and the internal rates report outside the public dashboard and Git.

This project uses [Inter under the SIL Open Font License](dashboard/OFL.txt).
