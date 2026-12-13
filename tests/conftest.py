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
    conn.execute(
        "CREATE TABLE harvest_production (species VARCHAR, year INT, unit INT, total_harvest INT)"
    )
    conn.execute(
        "INSERT INTO harvest_production VALUES ('elk', 2023, 10, 9), ('elk', 2024, 10, 7)"
    )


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
