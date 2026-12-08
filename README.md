# Tracking Rent Across 15 U.S. Metros

CMSC471 Assignment 3 · Canvas Group 15 · Aryaman

Compare how typical multifamily asking rents changed across Zillow's 15 highest-ranked U.S. metro areas. The line chart shows monthly asking rents or percentage changes from a chosen baseline. Select up to three metros in the ranking or on the U.S. map to highlight them across all views. The map shows the ranking's selected end-month values, with larger circles for larger amounts or absolute changes.

- [Live demo](https://aaravs49.github.io/assignment3/)
- [Zillow Research data](https://www.zillow.com/research/data/)

Open `index.html` in a browser. The site runs without a build step or external JavaScript libraries. Use the Start and End controls to set a period, then hover over the chart or use Inspect month to read values. The ranking uses the End date, and the readout uses the inspected month.

To rebuild `data/rents.js` from the original monthly, smoothed, seasonally adjusted multifamily metro ZORI CSV, run `python3 prepare_data.py /path/to/Metro_zori_uc_mfr_sm_sa_month.csv`. The script filters to metro rows, selects the lowest 15 Zillow SizeRank values, and stores the monthly rent values in chronological order. Dollar values are nominal. Percentage change is computed in the browser as 100 × (rent ÷ starting rent − 1).

Map boundaries come from the [U.S. Census Bureau’s 2024 cartographic boundary files](https://www.census.gov/geographies/mapping-files/2024/geo/carto-boundary-file.html). To rebuild `data/map.js`, download the national state KML at 1:20,000,000 and run `python3 prepare_map.py /path/to/cb_2024_us_state_20m.kml`. The script projects the contiguous states and places markers using approximate principal-city coordinates. Connector lines offset close markers for readability.

Codex assisted with data preparation code, visualization implementation, verification, and the submission draft. The rent estimates come from the supplied Zillow CSV.
