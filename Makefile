VENV := .venv
PY := $(VENV)/bin/python
ENV ?= dev
export DOCKER_HOST ?= $(shell docker context inspect --format "{{.Endpoints.docker.Host}}")

.PHONY: setup up down tables seed ingest forecast demo test lint build deploy api web

setup:            ## Python venv with core + dev deps
	/opt/homebrew/bin/python3.13 -m venv $(VENV)
	$(PY) -m pip install -q --upgrade pip
	$(PY) -m pip install -q -e "services/core[dev]"

up:               ## Start DynamoDB Local and create tables
	docker compose -f infra/local/compose.yaml up -d
	$(PY) scripts/local_tables.py

seed:            ## Load hospitals and demo personas into DynamoDB
	$(PY) scripts/seed.py

ingest:          ## Fetch weather/AQI once into local DynamoDB (needs internet)
	cd services/ingest && SARDI_PROFILE=local ../../$(PY) -c "import app; print(app.handler({}, None))"

forecast:        ## Run the surge forecast once on the local data
	cd services/surge && SARDI_PROFILE=local ../../$(PY) -c "import app; print(app.handler({}, None))"

demo: up seed ingest forecast  ## Fresh local stack with data and forecasts

down:
	docker compose -f infra/local/compose.yaml down

test:
	cd services/core && ../../$(PY) -m pytest -q

lint:
	$(VENV)/bin/ruff check services scripts

build:
	sam build -t infra/template.yaml --use-container

deploy: build     ## make deploy ENV=dev|demo
	sam deploy --stack-name aarohan-$(ENV) --parameter-overrides Env=$(ENV) \
	  --capabilities CAPABILITY_IAM --resolve-s3 --region us-east-1 --no-fail-on-empty-changeset

api: build        ## Run the API locally against DynamoDB Local
	sam local start-api --env-vars config/local-env.json

api-fast:         ## Local API in-process on :3000 (same handlers as AWS)
	SARDI_PROFILE=local $(PY) scripts/local_api.py 3000

web:
	cd web && npm run dev
