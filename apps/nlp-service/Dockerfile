FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /srv

COPY requirements.txt .
RUN pip install -r requirements.txt && python -m spacy download en_core_web_sm

COPY alembic.ini pyproject.toml ./
COPY alembic ./alembic
COPY app ./app
# Includes training/model/model-best when it has been trained locally (used instead of keyword scoring)
COPY training ./training

RUN useradd --create-home appuser
USER appuser

EXPOSE 8000
CMD ["sh", "-c", "alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port 8000"]
