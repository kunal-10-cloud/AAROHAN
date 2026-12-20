"""POST /saathi/chat (Phase 4 agent), GET /households/{id}/advice (R-05) and GET /households/{id}/recommendations
(rules only)."""
import json
import re
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from pathlib import Path

from aarohan_core.adapters.dynamo import get, plain, query, scan
from aarohan_core.advice import advice, template_advice
from aarohan_core.air import air_at_point, place_readings
from aarohan_core.auth import Unauthorized, identity
from aarohan_core.authz import is_allowed
from aarohan_core.care_access import status
from aarohan_core.hospitals import haversine_km, nearest
from aarohan_core.http import body, resp
from aarohan_core.ingest import IST
from aarohan_core.llm import get_llm, speak
from aarohan_core.recommend import recommendations
from aarohan_core.risk import household_risk
from aarohan_core.saathi import LANGS, chat, detect_lang

SOS_TYPES = ("chestPain", "unconscious", "childUnwell", "cold", "co", "other")
DISTRICTS = {d["districtId"]: d for d in json.loads((Path(__file__).parent / "districts.json").read_text())["districts"]}
TERRAIN = {k: d["terrain"] for k, d in DISTRICTS.items()}


class Forbidden(Exception):
    pass


def _household(user: dict, hid: str) -> tuple[dict, list[dict]]:
    items = query("Households", "householdId", hid)
    meta = next((i for i in items if i["sk"] == "meta"), None)
    if meta is None or not is_allowed(user, "readHousehold", "Household", hid, {"ownerId": meta.get("ownerUserId", "")}):
        raise Forbidden
    members = [i | {"memberId": i["sk"].split("#", 1)[1]} for i in items if i["sk"].startswith("member#")]
    return meta | {"householdId": hid}, members


def _readings(meta: dict, now: datetime) -> tuple[list[dict], dict]:
    """72 h readings at the home cell (or district) and the Place they come from."""
    d = DISTRICTS.get(meta["districtId"], {})
    readings, place = place_readings(meta, (d.get("lat"), d.get("lon")), now, 72, lambda: [
        {k: (float(v) if isinstance(v, Decimal) else v) for k, v in r.items()}
        for r in query("Readings", "districtId", meta["districtId"], (now.isoformat(), (now + timedelta(hours=71)).isoformat()))])
    if not readings:
        raise LookupError("no readings yet for district")
    return readings, place


def _now() -> datetime:
    return datetime.now(UTC).astimezone(IST).replace(minute=0, second=0, microsecond=0)


def _risk(meta: dict, members: list[dict]) -> dict:
    now = _now()
    readings, _ = _readings(meta, now)
    return household_risk(meta, members, readings, TERRAIN.get(meta["districtId"], "plains"), now)


def _recommendations(meta: dict, members: list[dict], lang: str) -> dict:
    now = _now()
    readings, place = _readings(meta, now)
    return recommendations(meta, members, readings, TERRAIN.get(meta["districtId"], "plains"), place, now, lang)
# Words people use for a family member -> the relation values households store.
RELATION_WORDS = {
    ("father", "parent"): r"\b(papa|papaji|father|dad|daddy|pitaji|pita)\b|पापा|पिता",
    ("mother", "parent"): r"\b(mummy|mumma|mom|mother|maa|mata|mataji)\b|मम्मी|माँ|माता",
    ("grandparent",): r"\b(dada|dadi|nana|nani|grandpa|grandma|grandfather|grandmother)\b|दादा|दादी|नाना|नानी",
    ("child",): r"\b(beta|beti|bachcha|bachche|child|kid|son|daughter)\b|बच्च|बेटा|बेटी",
    ("spouse",): r"\b(husband|wife|pati|patni)\b|पति|पत्नी",
}


def _pick(members: list[dict], hint: str) -> list[dict]:
    low = (hint or "").lower()
    hit = [m for m in members if m.get("nickname") and m["nickname"].lower() in low]
    if not hit:
        rels = {r for rs, pat in RELATION_WORDS.items() if re.search(pat, low) for r in rs}
        hit = [m for m in members if m.get("relation") in rels]
    return hit or members


def _family_history(m: dict) -> dict | None:
    """What the family told us about one member, for the model to read as context, never as a diagnosis."""
    h = m.get("history") or {}
    if not h.get("answered"):
        return None
    out = {"source": "family-provided answers, not a diagnosis", "conditions": m.get("conditions", [])}
    if "ageYears" in h:
        out["ageYears"] = int(h["ageYears"])
    if h.get("heightCm") and h.get("weightKg") and int(h.get("ageYears", 18)) >= 18:  # adult BMI bands only
        bmi = float(h["weightKg"]) / (float(h["heightCm"]) / 100) ** 2
        out["bmiCategory"] = "underweight" if bmi < 18.5 else "normal" if bmi < 25 else "overweight" if bmi < 30 else "obese"
    if h.get("bloodGroup"):
        out["bloodGroup"] = h["bloodGroup"]
    for k in ("injuryHistory", "regularMedicines", "allergies", "smokerAtHome", "outdoorWork", "recentHospitalStay"):
        if k in h:
            out[k] = bool(h[k])
    if h.get("notes"):
        out["familyNotes"] = dict(h["notes"])
    return out


def _tools(user: dict, meta: dict, members: list[dict], data: dict, lang: str) -> dict:
    lat, lon = data.get("lat"), data.get("lon")

    def get_my_risk(args):
        # advice comes only from the rules-based recommendations, never from the model
        risk, recs = _risk(meta, members), _recommendations(meta, members, lang)
        items = {r["memberId"]: [i["text"] for i in r["items"]] for r in recs["members"]}
        wanted = {m["memberId"] for m in _pick(members, args.get("member", ""))}
        hist = {m["memberId"]: _family_history(m) for m in members}
        return {"general": recs["general"], "members": [
            {"nickname": m["nickname"], "level": m["now"]["level"], "score": m["now"]["score"], "top": m["now"]["top"],
             "peak": m["peak"],
             "advice": template_advice(m["why"], lang), "actions": items[m["memberId"]],
             "history": hist.get(m["memberId"])}
            for m in risk["members"] if m["memberId"] in wanted]}

    def find_hospitals(args):
        """Hospitals and air/weather around home and, when the user is looking at another area, around that area."""
        now = _now()
        snaps = {s["hospitalId"]: s for s in plain(scan("HospitalSnapshot"))}
        hospitals = plain(scan("Hospitals"))
        d = DISTRICTS.get(meta["districtId"], {})
        home = (float(meta["lat"]), float(meta["lon"])) if meta.get("lat") is not None else (d.get("lat"), d.get("lon"))
        places = {}
        if home[0] is not None:
            readings, _ = _readings(meta, now)
            places["home"] = _place(home, hospitals, snaps, now, readings[0] if readings else None)
        if lat is not None and lon is not None and (home[0] is None or haversine_km(*home, lat, lon) > 2):
            area = _place((lat, lon), hospitals, snaps, now, None)
            if area["hospitals"] and area["hospitals"][0]["distanceKm"] <= 100:  # far away (travel, VPN): ignore
                places["area"] = area
        hs = list((places.get("area") or places.get("home") or {"hospitals": []})["hospitals"])
        if args.get("need") == "icu":
            hs.sort(key=lambda h: not (h["capacity"] or {}).get("icuFree"))  # stable: keeps distance order within
        return {"hospitals": hs[:3], "places": places}

    def start_sos(args):
        if not is_allowed(user, "createSos", "Sos", "new", {}):
            raise PermissionError("not allowed to send an SOS")
        member = _pick(members, args.get("member", ""))[0]
        kind = args.get("type") if args.get("type") in SOS_TYPES else "other"
        return {"memberId": member["memberId"], "nickname": member["nickname"], "type": kind}

    return {"get_my_risk": get_my_risk, "find_hospitals": find_hospitals, "start_sos": start_sos}


AIR_FIELDS = ("aqiIn", "pm25", "tempC", "windChillC", "visibilityM")


def _place(origin: tuple[float, float], hospitals: list[dict], snaps: dict, now: datetime, reading: dict | None) -> dict:
    """Nearest 5 hospitals (distance, phone, capacity with lastShiftUpdate, care-access status) and the air there.
    Capacity is only ever what the hospital last reported; status 'stale' means no update this shift."""
    rows = nearest(hospitals, snaps, *origin, limit=5)
    for h in rows:
        h["status"] = status(snaps.get(h["hospitalId"]),
                             plain(query("SurgeForecast", "scope", f"hospital#{h['hospitalId']}")), now)
    if reading is None:
        try:
            reading = air_at_point(*origin, now)["hours"][0]
        except Exception:  # noqa: BLE001 - Open-Meteo down: the model says it has no air data
            reading = None
    return {"lat": origin[0], "lon": origin[1], "hospitals": rows,
            "airNow": {k: reading.get(k) for k in AIR_FIELDS} if reading else None}


def _check_chat(data: dict) -> dict:
    if set(data) - {"text", "lang", "voice", "history", "lat", "lon"}:
        raise ValueError("unknown field")
    if not isinstance(data.get("text"), str) or not 1 <= len(data["text"].strip()) <= 500:
        raise ValueError("text must be 1-500 characters")
    if data.get("lang", "en") not in LANGS:
        raise ValueError("lang must be en, hi or hinglish")
    hist = data.get("history", [])
    if not isinstance(hist, list) or len(hist) > 20 or not all(
        isinstance(h, dict) and isinstance(h.get("text", ""), str) and len(h.get("text", "")) <= 1000 for h in hist
    ):  # bounds what is forwarded to Bedrock (cost)
        raise ValueError("history is a list of at most 20 {role, text}, text up to 1000 characters")
    for k in ("lat", "lon"):
        if k in data and (isinstance(data[k], bool) or not isinstance(data[k], int | float)):
            raise ValueError(f"{k} must be a number")
    return data


def handler(event, context):
    try:
        user = identity(event)
    except Unauthorized:
        return resp(401, {"error": "unauthorized"})
    try:
        if event.get("routeKey") == "GET /households/{householdId}/recommendations":
            lang = (event.get("queryStringParameters") or {}).get("lang", "en")
            if lang not in LANGS:
                return resp(400, {"error": "lang must be en, hi or hinglish"})
            meta, members = _household(user, event["pathParameters"]["householdId"])
            return resp(200, _recommendations(meta, members, lang))

        if event.get("routeKey") == "GET /households/{householdId}/advice":
            lang = (event.get("queryStringParameters") or {}).get("lang", "en")
            if lang not in LANGS:
                return resp(400, {"error": "lang must be en, hi or hinglish"})
            hid = event["pathParameters"]["householdId"]
            meta, members = _household(user, hid)
            llm = get_llm()
            out = [(m, *advice(m, lang, llm)) for m in _risk(meta, members)["members"]]
            return resp(200, {"householdId": hid, "lang": lang,
                              "source": "bedrock" if out and all(s == "bedrock" for *_, s in out) else "templates",
                              "members": [{"memberId": m["memberId"], "nickname": m["nickname"],
                                           "level": m["now"]["level"], "advice": a} for m, a, _ in out]})

        # POST /saathi/chat
        data = _check_chat(body(event))
        hid = (get("Users", {"userId": user["sub"]}) or {}).get("householdId")
        if not hid:
            return resp(404, {"error": "create a household first"})
        meta, members = _household(user, hid)
        lang = detect_lang(data["text"], data.get("lang", "en"))
        out = chat(data["text"], lang, data.get("history", []), _tools(user, meta, members, data, lang), get_llm())
        out["audioUrl"] = speak(out["reply"], out["lang"]) if data.get("voice") else None
        return resp(200, out)
    except Forbidden:
        return resp(403, {"error": "forbidden"})
    except LookupError as e:
        return resp(503, {"error": str(e)})
    except ValueError as e:
        return resp(400, {"error": str(e)})
