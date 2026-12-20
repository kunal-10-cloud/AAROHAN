"""Every fixture in contracts/fixtures/<operationId>.json matches its 2xx response schema in contracts/openapi.yaml."""
import json
from pathlib import Path

import jsonschema
import pytest
import yaml

ROOT = Path(__file__).resolve().parents[3] / "contracts"
SPEC = yaml.safe_load((ROOT / "openapi.yaml").read_text())
OPS = {op["operationId"]: op for item in SPEC["paths"].values() for op in item.values()
       if isinstance(op, dict) and "operationId" in op}


def success_schema(op):
    for code, resp in op["responses"].items():
        if code.startswith("2") and "content" in resp:
            return resp["content"]["application/json"]["schema"]
    return None


WITH_BODY = sorted(k for k, op in OPS.items() if success_schema(op))


def test_every_operation_with_a_body_has_a_fixture():
    assert WITH_BODY and all((ROOT / "fixtures" / f"{k}.json").exists() for k in WITH_BODY)


@pytest.mark.parametrize("op_id", WITH_BODY)
def test_fixture_matches_schema(op_id):
    schema = {**success_schema(OPS[op_id]), "components": SPEC["components"]}
    data = json.loads((ROOT / "fixtures" / f"{op_id}.json").read_text())
    jsonschema.Draft202012Validator(schema, format_checker=jsonschema.FormatChecker()).validate(data)


def test_district_copies_match_contract():
    # shortcut: each Lambda folder carries a copy of contracts/districts.json; move into the core layer if it drifts
    root = Path(__file__).resolve().parents[3]
    src = (root / "contracts" / "districts.json").read_text()
    for svc in ("ingest", "risk", "surge", "saathi", "households", "accounts"):
        assert (root / "services" / svc / "districts.json").read_text() == src, svc
