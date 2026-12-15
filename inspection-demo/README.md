# Lambton Care Records

Search current and historical Ministry inspection records for Lambton Meadowview Villa, Marshall Gowland Manor and North Lambton Lodge. Filter by home, year, inspection type and recorded result. Search topics or inspection numbers, select a report to inspect it, and follow its official Ministry link. Export CSV uses every matching row across the result pages. Share view retains the selected filters, page, sort order and open record.

[Open the demo on GitHub Pages](https://juanjreyesmba-png.github.io/ontario-ltc-peer-analysis/inspections/) · [Try a search for training](https://juanjreyesmba-png.github.io/ontario-ltc-peer-analysis/inspections/?q=training)

## Run the demo locally

From the repository root, run the following command and open `http://localhost:8000` in your browser.

```sh
python3 -m http.server 8000 --directory inspection-demo
```

The browser interface uses plain HTML, CSS and JavaScript. The data files are included in the project. GitHub Pages serves the published files under `/inspections/` on the `gh-pages` branch. The source lives in `inspection-demo/` on `main`.

## Data and refresh

The initial snapshot was checked December 9, 2026. It includes the 50 dated reports then listed across the three homes. The home registry contains the Ministry's public identifiers and the project's separate CMI facility codes. Each report retains the specific Ministry URL, inspection number, date shown on the public listing, inspection types, indexed results, and topics where the report names them in a finding heading.

Inspection reasons, such as complaints, and findings, such as written notifications, are separate fields. Result labels describe what a report recorded when issued. An order’s current status requires the Ministry’s subsequent records. A report can have several types and results. Some Ministry headings vary in punctuation, spelling or case. The interface standardizes common labels for display and search. Earlier reports may leave the public listing.

GitHub Actions refreshes the index weekly and when the home registry or collector changes. To run it on demand, choose **Actions → Refresh LTC inspection demo → Run workflow**. A failed refresh preserves the last complete index. [Open the refresh workflow](https://github.com/juanjreyesmba-png/ontario-ltc-peer-analysis/actions/workflows/refresh-inspection-demo.yml)

To refresh the snapshot locally, run these commands from the repository root. Installation of Chromium's system dependencies may require platform-specific setup.

```sh
python3 -m pip install "playwright==1.62.0"
python3 -m playwright install chromium
python3 inspection-demo/scripts/refresh_inspections.py
```

The collector opens each public dated entry and captures the page it leads to. The snapshot is replaced after every registered home has been processed successfully. To expand coverage, add a verified home and its Ministry listing URL to `data/homes.json` and rerun the collector.

The hosted demo opens using its bundled snapshot. When GitHub has a newer checked date, it reads the current index from this repository.

[Ontario inspection reporting portal](https://publicreports.mltc.gov.on.ca/) · [Ministry reporting FAQ](https://ltchomes.net/LTCHPORTAL/Content/Snippets/20260615-2-inspection-reports-faqs-en.pdf)
