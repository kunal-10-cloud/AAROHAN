"""Notification fan-out: who hears about an event and what they read (PRD section 7, D-25, D-26).
Event: {type, payload, ts, idempotencyKey}. Types: sos.created, sos.acknowledged, surge.alert."""
import hashlib
import logging

from aarohan_core.adapters import notify as channels
from aarohan_core.adapters.dynamo import query, scan
from aarohan_core.config import settings

log = logging.getLogger(__name__)

TEXT = {
    "sos.created": {"en": ("SOS raised", "An SOS ({type}) needs a response."),
                    "hi": ("SOS भेजा गया", "एक SOS ({type}) पर जवाब चाहिए।")},
    "sos.acknowledged": {"en": ("SOS acknowledged", "The hospital has seen your SOS. {note}"),
                         "hi": ("SOS देख लिया गया", "अस्पताल ने आपका SOS देख लिया है। {note}")},
    "surge.alert": {"en": ("Surge alert", "{need_en} beds expected {pct}% full on {date}."),
                    "hi": ("सर्ज चेतावनी", "{date} को {need_hi} बेड {pct}% भरे रहने का अनुमान।")},
}
LINK = {"sos.created": "/hospital/sos", "sos.acknowledged": "/citizen/sos/{sosId}", "surge.alert": "/hospital"}


def family(household_items: list[dict]) -> set[str]:
    """Owner, contacts with accounts, and members who linked their own account."""
    ids = set()
    for it in household_items:
        ids.add(it.get("ownerUserId") or it.get("userId") or it.get("linkedUserId"))
    return ids - {None, ""}


def recipients(event: dict, users: list[dict], household_items: list[dict]) -> set[str]:
    t, p = event["type"], event["payload"]
    ok = [u for u in users if u.get("status") == "approved"]
    hospital = {u["userId"] for u in ok if u.get("role") in ("hospital_staff", "hospital_admin")
                and u.get("scopeId") == p.get("hospitalId")}
    if t == "sos.created":
        return hospital | (family(household_items) - {p.get("createdBy")})
    if t == "sos.acknowledged":
        return family(household_items) | {p["createdBy"]}
    if t == "surge.alert":
        hid = p["hospitalId"]
        return hospital | {u["userId"] for u in ok if (u.get("role"), u.get("scopeId")) in
                           {("district_officer", hid[:6]), ("health_authority", hid[:2])}}
    raise ValueError(f"unknown event type {t!r}")


def message(event: dict, lang: str) -> dict:
    title, body = TEXT[event["type"]]["hi" if lang == "hi" else "en"]
    fields = {"type": "", "note": "", "hospitalId": "", "sosId": "", "date": "", "category": ""} | event["payload"]
    need = {"resp": ("Breathing", "साँस"), "cardiac": ("Heart", "दिल"), "paeds": ("Children's", "बच्चों के")}
    need = need.get(fields["category"], ("All", "सभी"))
    fields |= {"need_en": need[0], "need_hi": need[1], "pct": round(float(fields.get("capacityRatio") or 0) * 100)}
    nid = hashlib.sha256(event["idempotencyKey"].encode()).hexdigest()[:12]
    return {"notificationId": nid, "type": event["type"], "title": title, "body": body.format(**fields).strip(),
            "link": LINK[event["type"]].format(**fields), "read": False, "createdAt": event["ts"]}


def handle(event: dict) -> int:
    """Deliver one event. In-app first; push/email only for new notifications, so a replayed event is a no-op."""
    hid = event["payload"].get("householdId")
    users = {u["userId"]: u for u in scan("Users")}  # shortcut: full scan; add role/scope GSI when Users grows
    sent = 0
    for uid in recipients(event, list(users.values()), query("Households", "householdId", hid) if hid else []):
        user = users.get(uid, {"userId": uid})
        note = message(event, user.get("lang", "hi"))
        if not channels.inapp(user, note):
            continue
        sent += 1
        for name in filter(None, settings()["NOTIFY_CHANNELS"].split(",")):
            try:
                channels.CHANNELS[name](user, note)
            except Exception:  # one failed channel must not block the others
                log.exception("notify channel %s failed for %s", name, uid)
    return sent
