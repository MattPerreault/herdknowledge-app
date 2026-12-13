import threading

import duckdb

MAX_ROWS = 1000
QUERY_TIMEOUT_SECONDS = 10

# The SQL is written by an AI from public input, so treat it as untrusted: no writes,
# no reading server files or URLs, and no way to turn these limits back off.
CONNECTION_CONFIG = {
    "enable_external_access": "false",
    "lock_configuration": "true",
    "memory_limit": "256MB",
    "threads": "2",
}


def run_query(db_path: str, sql: str) -> tuple[list[str], list[tuple]]:
    """Runs a query with no write or file access. Returns column names and rows."""
    with duckdb.connect(db_path, read_only=True, config=CONNECTION_CONFIG) as conn:
        timer = threading.Timer(QUERY_TIMEOUT_SECONDS, conn.interrupt)
        timer.start()
        try:
            cursor = conn.execute(sql)
            columns = [desc[0] for desc in cursor.description]
            rows = cursor.fetchmany(MAX_ROWS)
        finally:
            timer.cancel()
            timer.join()
    return columns, rows
