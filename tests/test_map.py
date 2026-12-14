import json
from pathlib import Path

import pytest
from shapely.geometry import box, shape

from scripts.build_map import convert, find_problems, measure, TO_METERS

MAP = Path(__file__).resolve().parents[1] / "static" / "maps" / "co-units.geojson"


@pytest.fixture(scope="module")
def units():
    features = json.loads(MAP.read_text())["features"]
    return {f["properties"]["unit"]: shape(f["geometry"]) for f in features}


def test_every_unit_is_there_and_drawable(units):
    assert len(units) == 186
    assert all(s.is_valid for s in units.values())


def test_map_covers_colorado(units):
    # The US Census Bureau gives Colorado's total area as 269,601 square kilometers.
    area = sum(convert(s, TO_METERS).area for s in units.values()) / 1e6
    assert area == pytest.approx(269_601, rel=0.001)


def test_map_is_served_compressed(client):
    response = client.get("/static/maps/co-units.geojson")
    assert response.headers["content-encoding"] == "gzip"


def test_a_moved_border_is_caught():
    originals = [box(0, 0, 1000, 1000), box(1000, 0, 2000, 1000)]
    moved = [box(0, 0, 1100, 1000), box(1100, 0, 2000, 1000)]
    accuracy = measure(originals, moved)
    assert accuracy["worst_unit_area_change_percent"] == pytest.approx(10)
    assert accuracy["land_in_wrong_unit_percent"] == pytest.approx(5)
    problems = find_problems([1, 2], moved, accuracy)
    assert [p.split()[0] for p in problems] == ["Expected", "A", "Too"]
