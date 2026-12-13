"""
Checks that the model writes correct SQL, using questions with known answers.
Calls the real OpenAI API (a fraction of a cent per question), so it is not part of pytest.

    OPENAI_API_KEY=... python -m evals.run path/to/herd_data.duckdb
    python -m evals.run path/to/herd_data.duckdb --check-answers   # no API calls

A question passes when every expected value appears in the query's result.
Deer harvest for 2020 and deer population for 2021-2024 were wrong until pipeline spec 003.
"""

import os
import sys

from app.database import run_query
from app.nl2sql import DEFAULT_MODEL, generate_sql_from_question
from app.safe_sql import is_safe_sql

HERDS = "(SELECT DISTINCT species, year, herd_name, post_hunt_estimate FROM population_production)"

# (question, SQL that returns the values the answer must contain)
CASES = [
    ("Elk harvest in 2023",
     "SELECT total_harvest FROM harvest_production WHERE species='elk' AND year=2023"),
    ("What is the elk harvest in Colorado for 2024 in unit 10?",
     "SELECT total_harvest FROM harvest_production WHERE species='elk' AND year=2024 AND unit=10"),
    ("Deer population estimates for 2024",
     "SELECT DISTINCT post_hunt_estimate FROM population_production WHERE species='deer' AND year=2024"),
    ("What is the total elk population in Colorado in 2024?",
     f"SELECT SUM(post_hunt_estimate) FROM {HERDS} WHERE species='elk' AND year=2024"),
    ("How has the statewide pronghorn population changed from 2019 to 2024?",
     f"SELECT SUM(post_hunt_estimate) FROM {HERDS} WHERE species='pronghorn' GROUP BY year"),
    ("How many elk were harvested statewide each year?",
     "SELECT SUM(total_harvest) FROM harvest_production WHERE species='elk' GROUP BY year"),
    ("What is the population of elk in Colorado for 2024 in unit 10 and what are the elk harvest statistics?",
     "SELECT UNNEST([post_hunt_estimate, total_harvest, total_hunters]) FROM population_production "
     "JOIN harvest_production USING (state, species, year, unit) WHERE species='elk' AND year=2024 AND unit=10"),
    ("Compare elk population and harvest for unit 10 for every year",
     "SELECT UNNEST([post_hunt_estimate, total_harvest]) FROM population_production "
     "JOIN harvest_production USING (state, species, year, unit) WHERE species='elk' AND unit=10"),
    ("Compare the statewide elk population to the total elk harvest in 2024",
     f"SELECT SUM(post_hunt_estimate) FROM {HERDS} WHERE species='elk' AND year=2024 UNION ALL "
     "SELECT SUM(total_harvest) FROM harvest_production WHERE species='elk' AND year=2024"),
    ("Which 5 units had the most elk hunters in 2024?",
     "SELECT total_hunters FROM harvest_production WHERE species='elk' AND year=2024 ORDER BY 1 DESC LIMIT 5"),
    ("What was the overall elk hunter success rate in 2024?",
     "SELECT 100.0*SUM(total_harvest)/SUM(total_hunters) FROM harvest_production WHERE species='elk' AND year=2024"),
    ("Compare elk and deer harvest in unit 12 in 2024",
     "SELECT total_harvest FROM harvest_production WHERE species IN ('elk','deer') AND year=2024 AND unit=12"),
]


def numbers(rows):
    found = []
    for value in (cell for row in rows for cell in row):
        try:
            found.append(float(value))
        except (TypeError, ValueError):
            pass
    return found


def main():
    db_path = sys.argv[1]
    check_answers = "--check-answers" in sys.argv
    if not check_answers:
        print(f"Model: {os.environ.get('OPENAI_MODEL') or DEFAULT_MODEL}\n")

    passed = 0
    for question, answer_sql in CASES:
        expected = numbers(run_query(db_path, answer_sql)[1])
        if not expected:
            sys.exit(f"No expected answer for: {question}")
        if check_answers:
            print(f"{question}\n    {expected[:8]} ({len(expected)} values)")
            continue

        sql, problem = "", None
        try:
            sql = generate_sql_from_question(question)
            if not is_safe_sql(sql):
                problem = "rejected as unsafe"
            else:
                got = numbers(run_query(db_path, sql)[1])
                missing = [e for e in expected if not any(abs(e - g) < 0.51 for g in got)]
                if missing:
                    problem = f"missing {missing[:5]}"
        except Exception as e:
            problem = f"{type(e).__name__}: {e}"

        passed += problem is None
        print(f"{'FAIL' if problem else 'PASS'}  {question}")
        if problem:
            print(f"      {problem}\n      SQL: {sql}")

    if not check_answers:
        print(f"\n{passed}/{len(CASES)} passed")
        sys.exit(passed != len(CASES))


if __name__ == "__main__":
    main()
