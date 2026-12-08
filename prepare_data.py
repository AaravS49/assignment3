"""Extract Zillow's 15 highest-ranked metro areas for the browser."""
import csv
import json
import sys
from datetime import date
from pathlib import Path

with open(sys.argv[1], newline="", encoding="utf-8-sig") as source:
    reader = csv.DictReader(source)
    dates = sorted(column for column in reader.fieldnames if column[:4].isdigit())
    for month in dates:
        date.fromisoformat(month)
    rows = list(reader)

metros = sorted(
    (row for row in rows if row["RegionType"] == "msa"),
    key=lambda row: int(row["SizeRank"]),
)[:15]
data = {
    "dates": dates,
    "metros": [
        {
            "rank": int(row["SizeRank"]),
            "name": row["RegionName"],
            "rents": [float(row[month]) if row[month] else None for month in dates],
        }
        for row in metros
    ],
}
destination = Path(__file__).parent / "data" / "rents.js"
destination.parent.mkdir(exist_ok=True)
destination.write_text("const rentData = " + json.dumps(data) + ";\n", encoding="utf-8")
