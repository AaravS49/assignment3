"""Generate the basemap and principal-city marker positions from Census KML."""
import json
import math
import sys
from pathlib import Path
from xml.etree import ElementTree as ET

CITIES = {
    "New York, NY": (-74.01, 40.71),
    "Los Angeles, CA": (-118.24, 34.05),
    "Chicago, IL": (-87.63, 41.88),
    "Dallas, TX": (-96.80, 32.78),
    "Houston, TX": (-95.37, 29.76),
    "Washington, DC": (-77.04, 38.91),
    "Philadelphia, PA": (-75.17, 39.95),
    "Miami, FL": (-80.19, 25.76),
    "Atlanta, GA": (-84.39, 33.75),
    "Boston, MA": (-71.06, 42.36),
    "Phoenix, AZ": (-112.07, 33.45),
    "San Francisco, CA": (-122.42, 37.77),
    "Riverside, CA": (-117.40, 33.98),
    "Detroit, MI": (-83.05, 42.33),
    "Seattle, WA": (-122.33, 47.61),
}

# Albers equal-area projection for the contiguous United States.
parallel1, parallel2, origin_lat, origin_lon = map(math.radians, (29.5, 45.5, 37.5, -96))
n = (math.sin(parallel1) + math.sin(parallel2)) / 2
c = math.cos(parallel1) ** 2 + 2 * n * math.sin(parallel1)
origin_radius = math.sqrt(c - 2 * n * math.sin(origin_lat)) / n

def project(lon, lat):
    angle = n * (math.radians(lon) - origin_lon)
    radius = math.sqrt(c - 2 * n * math.sin(math.radians(lat))) / n
    return radius * math.sin(angle), radius * math.cos(angle) - origin_radius

def coordinates(text):
    return [project(*map(float, point.split(",")[:2])) for point in text.split()]

ns = {"k": "http://www.opengis.net/kml/2.2"}
excluded = {"02", "15", "60", "66", "69", "72", "78"}
states = []
for area in ET.parse(sys.argv[1]).findall(".//k:Placemark", ns):
    state = area.find(".//k:SimpleData[@name='STATEFP']", ns)
    if state is None or state.text in excluded:
        continue
    states.append([coordinates(ring.text) for ring in area.findall(".//k:LinearRing/k:coordinates", ns)])

assert len(states) == 49, "Expected 48 contiguous states and Washington, DC."
points = [point for area in states for ring in area for point in ring]
min_x, max_x = min(x for x, _ in points), max(x for x, _ in points)
min_y, max_y = min(y for _, y in points), max(y for _, y in points)
scale = 700 / (max_x - min_x)

def position(x, y):
    return round(20 + (x - min_x) * scale, 2), round(20 + (y - min_y) * scale, 2)

def path(ring):
    return "M" + "L".join(f"{x},{y}" for x, y in (position(*point) for point in ring)) + "Z"

data = {
    "viewBox": f"0 0 740 {math.ceil(40 + (max_y - min_y) * scale)}",
    "states": ["".join(path(ring) for ring in area) for area in states],
    "cities": {name: position(*project(*point)) for name, point in CITIES.items()},
}
destination = Path(__file__).parent / "data" / "map.js"
destination.write_text("const mapData = " + json.dumps(data) + ";\n", encoding="utf-8")
