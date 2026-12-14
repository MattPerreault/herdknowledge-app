from fastapi import FastAPI, Form, HTTPException, Request
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
import logging
from decimal import Decimal

from app.ask_limit import count_question, visitor_of
from app.bootstrap import fetch_duckdb_from_s3
from app.database import run_query
from app.herd_data import load_species
from app.nl2sql import SQLGenerationError, generate_sql_from_question
from app.safe_sql import is_safe_sql, is_safe_question

logger = logging.getLogger("uvicorn.error")

MAX_QUESTION_LENGTH = 300  # the same as the box on the page

DB_PATH = fetch_duckdb_from_s3()

app = FastAPI()

# The map and species data shrink to about a quarter of their size.
app.add_middleware(GZipMiddleware, minimum_size=1000)

# Mount static files and template engine
app.mount("/static", StaticFiles(directory="static"), name="static")
templates = Jinja2Templates(directory="app/templates")


@app.get("/", response_class=HTMLResponse)
def read_form(request: Request):
    return templates.TemplateResponse(request, "index.html")


@app.post("/ask")
def ask_question(request: Request, question: str = Form(...)) -> dict:
    """Answers a typed question with a table. `error` is a message to show, or None."""
    if len(question) > MAX_QUESTION_LENGTH:
        return failed(f"Please keep your question under {MAX_QUESTION_LENGTH} characters.")
    if not is_safe_question(question):
        return failed("Unsafe question detected. Please rephrase your question.")
    if limit_message := count_question(visitor_of(request)):
        logger.warning("AI question limit reached: %s", limit_message)
        return failed(limit_message)

    try:
        sql = generate_sql_from_question(question)
    except SQLGenerationError:
        logger.exception("SQL generation failed")
        return failed("Search is temporarily unavailable. Please try again shortly.")

    if not is_safe_sql(sql):
        logger.warning("Rejected SQL: %s", sql)
        return failed("Unsafe SQL detected. Please rephrase your question.")

    try:
        columns, rows = run_query(DB_PATH, sql)
    except Exception:
        logger.exception("Query failed: %s", sql)
        return failed("We couldn't answer that question. Try rephrasing it.")

    # Decimals would be sent as text, which the table can't sort as numbers.
    rows = [[float(v) if isinstance(v, Decimal) else v for v in row] for row in rows]
    return {"columns": columns, "rows": rows, "error": None}


def failed(message: str) -> dict:
    return {"columns": [], "rows": [], "error": message}


@app.get("/api/{state}/{species}")
def species_data(state: str, species: str):
    data = load_species(DB_PATH, state.lower(), species.lower())
    if data is None:
        raise HTTPException(status_code=404, detail="No data for that state and species.")
    return data


@app.get("/about", response_class=HTMLResponse)
async def about(request: Request):
    return templates.TemplateResponse(request, "about.html")


@app.get("/how-to", response_class=HTMLResponse)
async def how_to(request: Request):
    return templates.TemplateResponse(request, "how_to.html")
