from fastapi import FastAPI, Form, HTTPException, Request
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
import logging

from app.bootstrap import fetch_duckdb_from_s3
from app.database import run_query
from app.herd_data import load_species
from app.nl2sql import SQLGenerationError, generate_sql_from_question
from app.safe_sql import is_safe_sql, is_safe_question

logger = logging.getLogger("uvicorn.error")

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


def render_result(request: Request, question: str, columns=(), rows=(), error=None):
    return templates.TemplateResponse(
        request,
        "partials/result.html",
        {"question": question, "columns": columns, "rows": rows, "error": error},
    )


@app.post("/ask", response_class=HTMLResponse)
def ask_question(request: Request, question: str = Form(...)):
    if not is_safe_question(question):
        return render_result(
            request,
            question,
            error="Unsafe question detected. Please rephrase your question.",
        )

    try:
        sql = generate_sql_from_question(question)
    except SQLGenerationError:
        logger.exception("SQL generation failed")
        return render_result(
            request,
            question,
            error="Search is temporarily unavailable. Please try again shortly.",
        )

    if not is_safe_sql(sql):
        logger.warning("Rejected SQL: %s", sql)
        return render_result(
            request,
            question,
            error="Unsafe SQL detected. Please rephrase your question.",
        )

    try:
        columns, rows = run_query(DB_PATH, sql)
    except Exception:
        logger.exception("Query failed: %s", sql)
        return render_result(
            request,
            question,
            error="We couldn't answer that question. Try rephrasing it.",
        )

    return render_result(request, question, columns, rows)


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
