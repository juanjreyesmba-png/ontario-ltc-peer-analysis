# Capacity & Waitlists

[Dashboard](https://juanjreyesmba-png.github.io/ontario-ltc-peer-analysis/capacity/) · [Regional directory](https://www.eriestclairhealthline.ca/listservices.aspx?id=10665&region=SarniaLambton) · [Ontario Health atHome](https://www.ontariohealthathome.ca/region/erie-st-clair/esc-waitlists/)

The regional directory lists ten local homes. The County operates Lambton Meadowview Villa, Marshall Gowland Manor and North Lambton Lodge. The other seven are available for comparison.

## Data and interpretation

Each row of observations.csv records a dated Ontario Ministry home profile. The source column links to the English or French page consulted. The two language versions can reflect different reporting dates. The date in the row is the reported date, not the retrieval date. Ministry pages change over time. December 15, 2026 is the review date for the initial snapshot. There are 18 observations across 10 homes, with gaps. This is not a continuous monthly series.

The default shows the latest observation collected for each County-operated home. Group waitlist metrics are withheld across mixed dates. On a single date, totals cover only displayed homes. Entries per bed divides total entries by total licensed beds. Applicants can choose up to five homes, so entry totals can count people multiple times. Licensed beds do not measure vacancies. The added-bed slider holds entries fixed and does not forecast waiting times. Export view downloads the displayed observations, excluding the hypothetical scenario.

## Refresh

1. Check each Ministry profile against the directory and append dated rows to observations.csv. Verify any conflicting language versions for the same home and date before using them. Retain existing observations.
2. Run `python3 build.py` from this folder. The script validates facility IDs, links, dates, counts and duplicate keys, then builds data.js in newest-first order. Review roster changes before modifying the validation counts.
3. Update the review date in index.html. Preview the parent directory on a local HTTP server. Verify the County summary, single-date coverage, CSV export and home links.
4. Publish the CSV, data.js and any UI changes in capacity/ on gh-pages. Keep the shared Inter font in quality-indicators/. Changes on main alone do not deploy the site.
