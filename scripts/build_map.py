"""
Builds static/maps/co-units.geojson from CPW's official game management unit boundaries.

    pip install -r requirements-dev.txt
    python scripts/build_map.py

CPW's file is about 20 MB, far too big for a phone, so the lines are simplified. Neighboring
units are simplified together, so a shared border stays shared. The result is measured against
the original, and nothing is written if it is too far off.
"""

import argparse
import json
import sys
from pathlib import Path
from urllib.request import urlopen

import pyproj
import shapely
from shapely.geometry import mapping, shape

# "CPW GMU Boundary (Big Game)", published by Colorado Parks and Wildlife.
SOURCE = (
    "https://services5.arcgis.com/ttNGmDvKQA7oeDQ3/arcgis/rest/services/CPWAdminData"
    "/FeatureServer/6/query?where=1%3D1&outFields=GMUID,COUNTY&outSR=4326&f=geojson"
)
OUTPUT = Path(__file__).resolve().parents[1] / "static" / "maps" / "co-units.geojson"

UNIT_COUNT = 186
SIMPLIFY_METERS = 200
DECIMALS = 4  # about 10 meters

# Limits for the finished map, compared with CPW's original.
MAX_UNIT_AREA_CHANGE = 0.5  # percent, for any single unit
MAX_LAND_IN_WRONG_UNIT = 0.2  # percent of the state

# Measure in meters (UTM zone 13N), store in longitude and latitude.
TO_METERS = pyproj.Transformer.from_crs(4326, 26913, always_xy=True)
TO_DEGREES = pyproj.Transformer.from_crs(26913, 4326, always_xy=True)


def convert(geometry, transformer):
    return shapely.transform(geometry, transformer.transform, interleaved=False)


def simplify(originals: list) -> list:
    """Simplifies all units together, in meters. Returns rounded shapes in degrees."""
    shapes = shapely.coverage_simplify(originals, SIMPLIFY_METERS)
    rounded = [
        shapely.transform(convert(s, TO_DEGREES), lambda points: points.round(DECIMALS))
        for s in shapes
    ]
    return [shapely.make_valid(s, method="structure", keep_collapsed=False) for s in rounded]


def measure(originals: list, simplified: list) -> dict[str, float]:
    """Compares the finished shapes with CPW's. Both are in meters."""
    state_area = sum(s.area for s in originals)
    area_changes = [abs(new.area / old.area - 1) for old, new in zip(originals, simplified)]
    moved = sum(old.difference(new).area for old, new in zip(originals, simplified))
    shifts = [
        shapely.hausdorff_distance(old.boundary, new.boundary)
        for old, new in zip(originals, simplified)
    ]
    return {
        "worst_unit_area_change_percent": max(area_changes) * 100,
        "land_in_wrong_unit_percent": moved / state_area * 100,
        "typical_largest_line_shift_meters": sorted(shifts)[len(shifts) // 2],
        "largest_line_shift_meters": max(shifts),
    }


def find_problems(units: list[int], shapes: list, accuracy: dict[str, float]) -> list[str]:
    problems = []
    if len(units) != UNIT_COUNT or len(set(units)) != UNIT_COUNT:
        problems.append(f"Expected {UNIT_COUNT} different units, got {len(set(units))}.")
    if any(s.geom_type not in ("Polygon", "MultiPolygon") or not s.is_valid for s in shapes):
        problems.append("Some unit shapes are broken.")
    if accuracy["worst_unit_area_change_percent"] > MAX_UNIT_AREA_CHANGE:
        problems.append("A unit's area changed too much.")
    if accuracy["land_in_wrong_unit_percent"] > MAX_LAND_IN_WRONG_UNIT:
        problems.append("Too much land ended up in the wrong unit.")
    return problems


def to_geojson(units: list[int], counties: list[str], shapes: list) -> dict:
    return {
        "type": "FeatureCollection",
        "attribution": "Unit boundaries: Colorado Parks and Wildlife, simplified",
        "features": [
            {
                "type": "Feature",
                "properties": {"unit": unit, "county": county},
                "geometry": mapping(s),
            }
            for unit, county, s in zip(units, counties, shapes)
        ],
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Refresh the map of game management units.")
    parser.add_argument("--source", help="Use an already downloaded copy of CPW's GeoJSON")
    args = parser.parse_args()

    if args.source:
        data = json.loads(Path(args.source).read_text())
    else:
        with urlopen(SOURCE, timeout=180) as response:
            data = json.load(response)

    features = sorted(data["features"], key=lambda f: f["properties"]["GMUID"])
    units = [f["properties"]["GMUID"] for f in features]
    counties = [(f["properties"]["COUNTY"] or "").title() for f in features]
    originals = [
        shapely.make_valid(convert(shape(f["geometry"]), TO_METERS)) for f in features
    ]

    shapes = simplify(originals)
    accuracy = measure(originals, [convert(s, TO_METERS) for s in shapes])
    for name, value in accuracy.items():
        print(f"{name}: {value:.2f}")

    problems = find_problems(units, shapes, accuracy)
    if problems:
        sys.exit("Nothing written. " + " ".join(problems))

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(to_geojson(units, counties, shapes), separators=(",", ":"))
    OUTPUT.write_text(text + "\n")
    print(f"Wrote {OUTPUT} ({len(text) // 1024} KB, {len(units)} units)")


if __name__ == "__main__":
    main()
