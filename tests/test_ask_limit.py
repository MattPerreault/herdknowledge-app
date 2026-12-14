import pytest

from app import ask_limit, main


@pytest.fixture
def ask(client, monkeypatch):
    """Asks as a visitor. `ask.sent` has the questions that reached the AI."""
    sent = []
    monkeypatch.setattr(main, "generate_sql_from_question", lambda q: sent.append(q) or "SELECT 1")

    def _ask(visitor="1.1.1.1", question="Elk in unit 12"):
        headers = {"cf-connecting-ip": visitor}
        return client.post("/ask", data={"question": question}, headers=headers).json()["error"]

    _ask.sent = sent
    return _ask


@pytest.fixture
def clock(monkeypatch):
    now = [1000.0]
    monkeypatch.setattr(ask_limit.time, "monotonic", lambda: now[0])
    return now


def test_visitor_limit_resets_after_an_hour(ask, clock, monkeypatch):
    monkeypatch.setattr(ask_limit, "PER_VISITOR_PER_HOUR", 2)
    assert [ask(), ask()] == [None, None]
    assert "2 questions an hour" in ask()
    assert ask(visitor="2.2.2.2") is None
    assert len(ask.sent) == 3  # the refused question never reached the AI
    clock[0] += ask_limit.HOUR
    assert ask() is None


def test_daily_limit_covers_everyone_and_resets(ask, clock, monkeypatch):
    monkeypatch.setattr(ask_limit, "PER_DAY", 2)
    assert [ask("1.1.1.1"), ask("2.2.2.2")] == [None, None]
    assert "limit for today" in ask("3.3.3.3")
    assert len(ask.sent) == 2
    clock[0] += ask_limit.DAY
    assert ask("3.3.3.3") is None


def test_long_question_never_reaches_the_ai(ask):
    assert ask(question="x" * 300) is None
    assert "300 characters" in ask(question="x" * 301)
    assert len(ask.sent) == 1
