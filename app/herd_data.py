"""Fixed queries for the home page. No AI is involved, and values are always passed as parameters."""

from collections import defaultdict

from app.database import run_query

HARVEST_SQL = """
    SELECT year, season, unit, total_harvest, total_hunters, percent_success
    FROM harvest_production
    WHERE state = ? AND species = ?
    ORDER BY year, season, unit
"""

# Colorado reports harvest by hunt instead of by unit from 2025. One hunt can cover many units.
HUNTS_SQL = """
    SELECT year, hunt_code, take_type, sex, season, over_the_counter, few_responses,
           total_harvest, total_hunters, LIST(unit ORDER BY unit) FILTER (unit IS NOT NULL)
    FROM hunt_code_harvest LEFT JOIN hunt_code_units USING (state, species, year, hunt_code)
    WHERE state = ? AND species = ?
    GROUP BY ALL
    ORDER BY year, total_hunters DESC, hunt_code
"""

# Each herd's estimate is stored on every unit row, so collapse to one row per herd.
HERDS_SQL = """
    SELECT year, dau, herd_name, post_hunt_estimate, male_female_ratio, LIST(unit ORDER BY unit)
    FROM population_production
    WHERE state = ? AND species = ?
    GROUP BY ALL
    ORDER BY year, herd_name, dau
"""


def load_species(db_path: str, state: str, species: str) -> dict | None:
    """Everything the home page needs for one species, by year. None if there is no data."""
    harvest_rows, hunt_rows, herd_rows = (
        run_query(db_path, sql, [state, species], max_rows=None)[1]
        for sql in (HARVEST_SQL, HUNTS_SQL, HERDS_SQL)
    )
    years = defaultdict(lambda: {"units": defaultdict(list), "hunts": [], "herds": []})

    for year, take_type, unit, harvest, hunters, success in harvest_rows:
        years[year]["units"][take_type].append(
            {
                "unit": unit,
                "harvest": harvest,
                "hunters": hunters,
                "success_percent": success,  # as printed by the state, never calculated here
            }
        )

    for year, code, take_type, sex, season, otc, few, harvest, hunters, units in hunt_rows:
        years[year]["hunts"].append(
            {
                "code": code,
                "take_type": take_type,
                "sex": sex,
                "season": season,
                "over_the_counter": otc,
                "few_responses": few,
                "harvest": harvest,  # for all of the hunt's units together
                "hunters": hunters,
                "units": units or [],
            }
        )

    for year, herd_id, name, estimate, ratio, units in herd_rows:
        years[year]["herds"].append(
            {
                "id": herd_id,
                "name": name,
                "estimate": estimate,
                "males_per_100_females": ratio,
                "units": units,  # from that year's report, because herd areas change
            }
        )

    if not years:
        return None
    for data in years.values():
        data["totals"] = add_up_year(data)
    return {"state": state, "species": species, "years": dict(sorted(years.items()))}


def add_up_year(data: dict) -> dict:
    """Statewide harvest and hunters for each take type, and the size of all the herds."""
    by_take_type = defaultdict(list, {k: list(rows) for k, rows in data["units"].items()})
    for hunt in data["hunts"]:
        by_take_type[hunt["take_type"]].append(hunt)
    return {
        "herd_size": add_up(data["herds"], "estimate"),
        "take_types": {
            take_type: {"harvest": add_up(rows, "harvest"), "hunters": add_up(rows, "hunters")}
            for take_type, rows in sorted(by_take_type.items())
        },
    }


def add_up(rows: list[dict], field: str) -> int | None:
    """None means no figures were reported, which is different from zero."""
    values = [row[field] for row in rows if row[field] is not None]
    return sum(values) if values else None
