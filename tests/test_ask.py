from types import SimpleNamespace

import pytest

from app import database, nl2sql


@pytest.fixture
def ask(client, monkeypatch):
    """Posts a question with the OpenAI client faked. Returns the reply and the API request."""

    def _ask(sql=None, api_error=None, output=None):
        sent = {}

        def create(**kwargs):
            sent.update(kwargs)
            if api_error:
                raise api_error
            if output is not None:
                return SimpleNamespace(output=output)
            arguments = nl2sql.json.dumps({"sql": sql})
            call = SimpleNamespace(type="function_call", arguments=arguments)
            return SimpleNamespace(output=[SimpleNamespace(type="reasoning"), call])

        fake = SimpleNamespace(responses=SimpleNamespace(create=create))
        monkeypatch.setattr(nl2sql, "OpenAI", lambda **kwargs: fake)
        response = client.post("/ask", data={"question": "Elk harvest in 2023"})
        assert response.status_code == 200
        return response.json(), sent

    return _ask


@pytest.mark.parametrize("path", ["/", "/about", "/how-to"])
def test_pages_load(client, path):
    assert client.get(path).status_code == 200


def test_success_shows_rows(ask):
    reply, sent = ask("SELECT unit, total_harvest FROM harvest_production WHERE year = 2023")
    assert reply == {"columns": ["unit", "total_harvest"], "rows": [[10, 9]], "error": None}
    assert sent["model"] == "gpt-6-luna"
    for table in ("harvest_production", "population_production", "hunt_code_harvest"):
        assert table in sent["instructions"]


def test_model_can_be_overridden(ask, monkeypatch):
    monkeypatch.setenv("OPENAI_MODEL", "some-other-model")
    assert ask("SELECT 1")[1]["model"] == "some-other-model"


def test_cte_is_accepted(ask):
    assert ask("WITH t AS (SELECT 42 AS answer) SELECT * FROM t")[0]["rows"] == [[42]]


def test_unusual_values_can_be_sent(ask):
    reply, _ = ask("SELECT 1.5::DECIMAL(5,1) AS a, 'NaN'::DOUBLE AS b, DATE '2025-01-02' AS c, NULL AS d")
    assert reply["rows"] == [[1.5, None, "2025-01-02", None]]


def test_api_failure_is_not_called_unsafe(ask):
    reply, _ = ask(api_error=RuntimeError("credit_balance_exhausted"))
    assert reply["error"] == "Search is temporarily unavailable. Please try again shortly."


@pytest.mark.parametrize("kwargs", [{"output": []}, {"sql": "  "}])
def test_no_sql_returned(ask, kwargs):
    assert "Search is temporarily unavailable" in ask(**kwargs)[0]["error"]


def test_rejected_sql(ask):
    assert "Unsafe SQL detected" in ask("DROP TABLE harvest_production")[0]["error"]


def test_query_error_hides_details(ask):
    reply, _ = ask("SELECT nope FROM harvest_production")
    assert reply["error"] == "We couldn't answer that question. Try rephrasing it."


def test_no_rows(ask):
    reply, _ = ask("SELECT * FROM harvest_production WHERE year = 1900")
    assert reply["rows"] == [] and reply["error"] is None


def test_slow_query_is_stopped(ask, monkeypatch):
    monkeypatch.setattr(database, "QUERY_TIMEOUT_SECONDS", 0.2)
    reply, _ = ask("SELECT count(*) FROM range(10000000) a, range(10000000) b WHERE a.range * b.range % 7 = 3")
    assert "answer that question" in reply["error"]
