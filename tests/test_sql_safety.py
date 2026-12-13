import duckdb
import pytest

from app.database import MAX_ROWS, run_query
from app.safe_sql import is_safe_sql


@pytest.mark.parametrize(
    "sql",
    [
        "SELECT * FROM harvest_production LIMIT 5;",
        "WITH a AS (SELECT 1) SELECT * FROM a",
        "(SELECT 1) UNION (SELECT 2)",
        "-- a comment\nSELECT 1",
    ],
)
def test_allows_single_selects(sql):
    assert is_safe_sql(sql)


@pytest.mark.parametrize(
    "sql",
    [
        "",
        "--- Error: OpenAI call failed.",
        "not sql",
        "SELECT 1; SELECT 2",
        "DROP TABLE harvest_production",
        "WITH a AS (SELECT 1) INSERT INTO harvest_production SELECT * FROM a",
        "COPY harvest_production TO '/tmp/out.csv'",
        "ATTACH '/tmp/other.db'",
        "SET enable_external_access = true",
    ],
)
def test_rejects_everything_else(sql):
    assert not is_safe_sql(sql)


# These skip is_safe_sql on purpose: the connection must hold on its own.
@pytest.mark.parametrize(
    "sql",
    [
        "SELECT * FROM read_text('{file}')",
        "SELECT * FROM read_csv('{file}')",
        "SELECT * FROM '{file}'",
        "SELECT * FROM glob('{dir}/*')",
        "COPY harvest_production TO '{dir}/out.csv'",
        "SET enable_external_access = true",
        "DELETE FROM harvest_production",
    ],
)
def test_connection_blocks_files_and_writes(db_path, tmp_path, sql):
    secret = tmp_path / "secret.csv"
    secret.write_text("a\nsecret\n")
    with pytest.raises(duckdb.Error):
        run_query(db_path, sql.format(file=secret, dir=tmp_path))
    assert not (tmp_path / "out.csv").exists()


def test_row_cap(db_path):
    assert len(run_query(db_path, "SELECT * FROM range(5000)")[1]) == MAX_ROWS
