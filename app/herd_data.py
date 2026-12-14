"""Fixed queries for the home page. No AI is involved, and values are always passed as parameters."""

from collections import defaultdict

from app.database import run_query

# The only season on the site so far. Filtering on it keeps totals right if others are added.
SEASON = "archery"

HARVEST_SQL = """
    SELECT year, unit, total_harvest, total_hunters, percent_success,
           adult_male, adult_female, young, total_rec_days
    FROM harvest_production
    WHERE state = ? AND species = ? AND season = ?
    ORDER BY year, unit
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
    _, harvest_rows = run_query(db_path, HARVEST_SQL, [state, species, SEASON], max_rows=None)
    _, herd_rows = run_query(db_path, HERDS_SQL, [state, species], max_rows=None)
    if not harvest_rows and not herd_rows:
        return None

    harvest = defaultdict(list)
    for year, unit, total, hunters, success, males, females, young, days in harvest_rows:
        harvest[year].append(
            {
                "unit": unit,
                "harvest": total,
                "hunters": hunters,
                "success_percent": success,  # as printed by the state, never calculated here
                "adult_male": males,
                "adult_female": females,
                "young": young,
                "recreation_days": days,
            }
        )

    herds = defaultdict(list)
    for year, herd_id, name, estimate, ratio, units in herd_rows:
        herds[year].append(
            {
                "id": herd_id,
                "name": name,
                "estimate": estimate,
                "males_per_100_females": ratio,
                "units": units,  # from that year's report, because herd areas change
            }
        )

    return {
        "state": state,
        "species": species,
        "season": SEASON,
        "years": {
            year: {
                "totals": {
                    "harvest": add_up(harvest[year], "harvest"),
                    "hunters": add_up(harvest[year], "hunters"),
                    "herd_size": add_up(herds[year], "estimate"),
                },
                "units": harvest[year],
                "herds": herds[year],
            }
            for year in sorted({*harvest, *herds})
        },
    }


def add_up(rows: list[dict], field: str) -> int | None:
    """None means no figures were reported, which is different from zero."""
    values = [row[field] for row in rows if row[field] is not None]
    return sum(values) if values else None
