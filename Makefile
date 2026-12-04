.PHONY: up down infra setup dev-nlp dev-web seed test test-nlp test-web e2e samples train eval

NLP := apps/nlp-service
PY := $(NLP)/.venv/bin/python

## Whole stack in Docker: http://localhost:3000
up:
	@test -f .env || cp .env.example .env
	docker compose --profile full up -d --build --wait
	python3 scripts/seed_samples.py

down:
	docker compose --profile full down

## Local development (infra in Docker, apps on the host)
infra:
	@test -f .env || cp .env.example .env
	docker compose up -d --wait postgres localstack

setup: infra
	cd $(NLP) && python3.12 -m venv .venv && .venv/bin/pip install -q -r requirements-dev.txt && .venv/bin/python -m spacy download en_core_web_sm
	cd $(NLP) && .venv/bin/alembic upgrade head
	cd apps/web && npm ci && ln -sf ../../.env .env.local

dev-nlp:
	cd $(NLP) && .venv/bin/alembic upgrade head && .venv/bin/uvicorn app.main:app --reload --port 8000

dev-web:
	cd apps/web && npm run dev

seed:
	python3 scripts/seed_samples.py

## Tests
test: test-nlp test-web

test-nlp:
	cd $(NLP) && .venv/bin/pytest -q

test-web:
	cd apps/web && npm run lint && npm run typecheck && npm test

e2e:
	cd apps/web && npx playwright test

## Data and models
samples:
	cd $(NLP) && .venv/bin/python -m training.generate_samples --out ../../samples --per-class 5 --seed 1

train:
	cd $(NLP) && .venv/bin/python -m training.train_textcat

eval:
	cd $(NLP) && .venv/bin/python -m training.evaluate
