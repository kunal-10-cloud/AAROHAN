"""Demo story: Sunita's seeded SOS must reach the hospital staff account the one-click demo logs into."""
import json
import sys
from datetime import datetime
from pathlib import Path

from aarohan_core.sos import route

SEED = Path(__file__).resolve().parents[3] / "data/seed"
sys.path.insert(0, str(SEED))
from hospitals import build  # noqa: E402


def test_sunita_sos_routes_to_demo_staff_hospital():
    homes = json.loads((SEED / "personas.json").read_text())["households"]
    sunita = next(h for h in homes if h["householdId"] == "HH-SUNITA")
    hospitals = [h for h in build() if h["districtId"] == "UP-KNP"]
    now = datetime.now().astimezone()
    fresh = {"lastShiftUpdate": now.isoformat()}
    snaps = {h["hospitalId"]: fresh | {k: h[k] for k in ("beds", "icu", "oxygen")} for h in hospitals}
    assert route(hospitals, snaps, sunita["lat"], sunita["lon"], now)["hospitalId"] == "UP-KNP-H01"


def test_kanpur_government_hospitals_are_not_labelled_private():
    types = {h["hospitalId"]: h["type"] for h in build() if h["districtId"] == "UP-KNP"}
    assert types == {"UP-KNP-H01": "medical_college", "UP-KNP-H02": "district_hospital", "UP-KNP-H03": "district_hospital"}
