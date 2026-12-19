"""Hourly EventBridge job: fetch Open-Meteo for every district and upsert 72 hourly Readings each."""
import json
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from decimal import Decimal
from pathlib import Path

from aarohan_core.adapters.dynamo import table
from aarohan_core.ingest import fetch, to_readings
from aws_lambda_powertools import Logger

logger = Logger()
DISTRICTS = json.loads((Path(__file__).parent / "districts.json").read_text())["districts"]


def _one(d: dict, now: datetime) -> int:
    forecast, air = fetch(d, now)
    rows = to_readings(d["districtId"], forecast, air, now)
    with table("Readings").batch_writer(overwrite_by_pkeys=["districtId", "ts"]) as w:
        for r in rows:
            w.put_item(Item=json.loads(json.dumps(r), parse_float=Decimal))
    return len(rows)


def handler(event, context):
    now = datetime.now(UTC)
    ok, failed = 0, []
    with ThreadPoolExecutor(max_workers=8) as pool:
        futures = {d["districtId"]: pool.submit(_one, d, now) for d in DISTRICTS}
    for did, fut in futures.items():
        try:
            fut.result()
            ok += 1
        except Exception:  # one district failing must not stop the rest
            logger.exception("ingest failed", extra={"districtId": did})
            failed.append(did)
    logger.info("ingest done", extra={"ok": ok, "failed": failed})
    return {"ok": ok, "failed": failed}
