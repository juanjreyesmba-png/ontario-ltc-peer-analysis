# LTC Insights

GitHub Pages serves the root of the gh-pages branch. To preview the deployed site, run `git worktree add --detach ../ltc-preview origin/gh-pages`, copy index.html, overview.js and the cmi/ and capacity/ dashboard files from this directory into that worktree's root and run `python3 -m http.server 8000 --directory ../ltc-preview`. Open http://localhost:8000/.

Publish changes to these files at the root of gh-pages. Keep inspections/ and quality-indicators/ intact. The inspection page uses ../styles.css and ../data/ and checks main for more recent reports. Preserve the overview link above each dashboard when updating the standalone demos. Old root links containing inspection parameters redirect to inspections/ with their filters intact.

The summary reads data/homes.json, data/reports.json and the quality dashboard's data/snapshot.json and data/comparisons.csv. Keep the CSV schema and unquoted comma-free fields when refreshing. Only publish derived quality comparisons. Keep the source download and internal rates report separate.

See [Capacity & Waitlists](capacity/) for dated Ministry observations and refresh instructions.
