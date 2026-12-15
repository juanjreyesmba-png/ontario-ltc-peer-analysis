# Lambton Case Mix Index

[Executive overview](https://juanjreyesmba-png.github.io/ontario-ltc-peer-analysis/) · [CMI dashboard](https://juanjreyesmba-png.github.io/ontario-ltc-peer-analysis/cmi/)

The dashboard uses four complete Ministry master reports, linked in links.json. The 2024–25 copy is hosted by Hastings County. The latest verified funding year is 2024–25. There are no estimates for missing reports. The assessment year is two fiscal years earlier than the funding year for these reports.

## Review and refresh

The shipped snapshot was built from extracted text tables in the public PDFs. To reproduce from local copies, save the PDF files as 2020.pdf, 2021.pdf, 2023.pdf and 2024.pdf in a separate working directory. Keep the originals unchanged. From this folder, run the following commands with Python 3 and Poppler installed.

    python extract.py /path/to/reports
    python build.py /path/to/reports > candidate.js

The layout reader is an alternative for local PDFs. Text extraction can vary by PDF version. Verify the facility codes, names and fields against the original tables before replacing data.js. For wrapped rows, correct the intermediate JSON to use facility code as key and [home name, [classified beds, home CMI, special rehab percent, SR-limited CMI, funded CMI]] as value. Exclude prior-year fields. The builder checks facility counts, provincial bed totals, missing values and target identities. Confirm provincial averages against the first page of each report. For new years, extend links.json, checks, roster changes and coverage notes in both HTML pages. Check the assessment period and methodology before adding a year.

Municipal facility codes follow the [102-home roster](https://github.com/juanjreyesmba-png/ontario-ltc-cmi-comparison/tree/main/data) matched by name and aliases to 2021–22. Fairvern changed from 53261 to 57298 in the 2024–25 report. Ontario medians exclude two zero home-level CMI values in 2024–25. Each home counts once in each median. Published averages are transcribed independently. The bar chart and cards round to four decimals. The export retains median precision.

Serve the parent executive-overview directory over HTTP for a local CMI preview at /cmi/. Publish cmi/ alongside index.html and overview.js at the root of gh-pages. Only the three dashboard files in cmi/ are needed on Pages.
