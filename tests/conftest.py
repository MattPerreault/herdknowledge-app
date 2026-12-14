import os
import tempfile

import duckdb
import pytest

# app.main downloads the database on import, so set up a local one first.
_DB_PATH = os.path.join(tempfile.mkdtemp(), "test.duckdb")
os.environ.update(
    AWS_ACCESS_KEY="test",
    AWS_SECRET_ACCESS_KEY="test",
    HERD_KNOWLEDGE_BUCKET="test",
    DUCKDB_S3_KEY="test",
    DUCKDB_PATH=_DB_PATH,
    OPENAI_API_KEY="test",
)
os.environ.pop("OPENAI_MODEL", None)

with duckdb.connect(_DB_PATH) as conn:
    conn.execute("""
        CREATE TABLE harvest_production (
            state VARCHAR, species VARCHAR, year INT, season VARCHAR, unit INT,
            adult_male INT, adult_female INT, young INT,
            total_harvest INT, total_hunters INT, percent_success INT, total_rec_days INT
        );
        INSERT INTO harvest_production VALUES
            ('co', 'elk', 2023, 'archery', 10, 6, 3, 0, 9, 30, 30, 150),
            ('co', 'elk', 2024, 'archery', 10, 5, 2, 0, 7, 15, 44, 80),
            ('co', 'elk', 2024, 'archery', 12, 90, 60, 1, 151, 576, 26, 3000),
            ('co', 'elk', 2024, 'rifle', 12, 500, 0, 0, 500, 900, 56, 4000);

        CREATE TABLE population_production (
            state VARCHAR, species VARCHAR, dau VARCHAR, herd_name VARCHAR,
            post_hunt_estimate BIGINT, male_female_ratio DOUBLE, year INT, unit INT
        );
        INSERT INTO population_production VALUES
            ('co', 'elk', '6', 'White River', 36480, 25, 2024, 12),
            ('co', 'elk', '6', 'White River', 36480, 25, 2024, 11),
            ('co', 'elk', '10', 'Yellow Creek', 9000, NULL, 2024, 10);
    """)


@pytest.fixture
def db_path():
    return _DB_PATH


@pytest.fixture
def client(monkeypatch):
    class NoS3:
        def download_file(self, *args):
            pass

    monkeypatch.setattr("boto3.client", lambda *args, **kwargs: NoS3())

    from fastapi.testclient import TestClient
    from app.main import app

    return TestClient(app)
