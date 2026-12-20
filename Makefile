VENV := .venv
PY := $(VENV)/bin/python
ENV ?= dev
# Homebrew sam broken? python3.13 -m venv ~/.sam-venv && ~/.sam-venv/bin/pip install aws-sam-cli, then make SAM=~/.sam-venv/bin/sam
SAM ?= sam
PORT ?= 3000
LOCAL_JWT := local-dev-only-not-a-secret-0123456789
export DOCKER_HOST ?= $(shell docker context inspect --format "{{.Endpoints.docker.Host}}")
# macOS can mark the venv's editable-install .pth file hidden (e.g. a synced Desktop); Python 3.13 then skips it.
export PYTHONPATH := $(CURDIR)/services/core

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
	$(SAM) build -t infra/template.yaml --use-container --cached --parallel

deploy: build     ## make deploy ENV=dev|demo DEV_JWT_SECRET=<32+ random chars, e.g. from openssl rand -hex 32>
	@test -n "$(DEV_JWT_SECRET)" || (echo "set DEV_JWT_SECRET (32+ random chars)"; exit 1)
	@$(SAM) deploy --stack-name aarohan-$(ENV) --parameter-overrides Env=$(ENV) DevJwtSecret=$(DEV_JWT_SECRET) \
	  --capabilities CAPABILITY_IAM --resolve-s3 --region ap-south-1 --no-fail-on-empty-changeset

api: build        ## Real Lambda containers (SAM local) against DynamoDB Local
	$(SAM) local start-api --env-vars config/local-env.json --port $(PORT) --warm-containers LAZY \
	  --parameter-overrides DevJwtSecret=$(LOCAL_JWT)

api-fast:         ## Local API in-process (same handlers as AWS)
	SARDI_PROFILE=local $(PY) scripts/local_api.py $(PORT)

web:
	cd web && npm run dev
