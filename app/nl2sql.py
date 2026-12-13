import json
import os
from pathlib import Path

from openai import OpenAI

# Overridable from the hosting dashboard so a model retirement needs no code change.
DEFAULT_MODEL = "gpt-6-luna"

# Read once at startup, so restart the app after editing the prompt.
INSTRUCTIONS = (Path(__file__).parent / "prompts" / "nl2sql.md").read_text(encoding="utf-8")

SQL_TOOL = {
    "type": "function",
    "name": "generate_sql",
    "description": "Return the SQL query that answers the user's question.",
    "strict": True,
    "parameters": {
        "type": "object",
        "properties": {
            "sql": {"type": "string", "description": "One DuckDB SELECT statement."}
        },
        "required": ["sql"],
        "additionalProperties": False,
    },
}


class SQLGenerationError(Exception):
    """The AI service failed or returned no SQL."""


def generate_sql_from_question(question: str) -> str:
    try:
        client = OpenAI(api_key=os.environ["OPENAI_API_KEY"], timeout=30)
        response = client.responses.create(
            model=os.environ.get("OPENAI_MODEL") or DEFAULT_MODEL,
            instructions=INSTRUCTIONS,
            input=question,
            tools=[SQL_TOOL],
            tool_choice={"type": "function", "name": "generate_sql"},
            reasoning={"effort": "low"},
            max_output_tokens=4000,
            store=False,
        )
        call = next(item for item in response.output if item.type == "function_call")
        sql = json.loads(call.arguments)["sql"].strip()
    except Exception as e:
        raise SQLGenerationError(f"{type(e).__name__}: {e}") from e

    if not sql:
        raise SQLGenerationError("The model returned an empty query.")
    return sql
