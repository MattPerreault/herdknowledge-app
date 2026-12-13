import duckdb


BLOCKED_PHRASES = {"ignore previous", "as a language model", "simulate", "you are now"}


def is_safe_sql(sql: str) -> bool:
    """
    True only for a single SELECT statement, as classified by DuckDB's own parser.

    This gives a clear message early. The real protection is the locked-down, read-only
    connection in app/database.py.
    """
    try:
        statements = duckdb.extract_statements(sql)
    except duckdb.Error:
        return False

    return len(statements) == 1 and statements[0].type == duckdb.StatementType.SELECT


def is_safe_question(question: str) -> bool:
    lower = question.lower()
    return not any(phrase in lower for phrase in BLOCKED_PHRASES)
