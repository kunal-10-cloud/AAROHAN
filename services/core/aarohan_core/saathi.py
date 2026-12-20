"""Phase 4 Saathi: red-flag pre-check, language mirroring, and a tool loop over the Converse API.

With no model (LLM_BACKEND=templates) the same tools run from keyword intents and replies come from templates, so the
chat works offline and every emergency reply is independent of the model.
"""

import re
import time
from collections.abc import Callable
from datetime import datetime

from aarohan_core.llm import LLMPort
from aarohan_core.risk import _clock

LANGS = ("en", "hi", "hinglish")
MAX_TOOL_ROUNDS = 3  # API Gateway caps a call at 30 s
LLM_BUDGET_S = 14  # a call started at 14 s can take 3 s connect + 8 s read and still answer inside 29 s

# Red flags -> SOS type (web SOS_TYPES). Checked before any model runs.
RED_FLAGS = {
    "chestPain": [
        r"chest pain",
        r"heart attack",
        r"seen[ae] (me|mein|mai|main) dard",
        r"chh?at[ia] (me|mein) dard",
        r"dil ka daura",
        r"सीने में दर्द",
        r"छाती में दर्द",
        r"दिल का दौरा",
        r"can'?t breathe",
        r"cannot breathe",
        r"(difficulty|trouble) breathing",
        r"short(ness)? of breath",
        r"saa?ns (nahi|nahin|lene mein|phool|ruk)",
        r"(सांस|साँस) (नहीं|लेने में|फूल|रुक)",
        r"\blips?\b.{0,20}\bblue\b",  # "lips look blue", "her lips are turning blue"
        r"\bblue\b.{0,10}\blips?\b",
        r"breath(ing|es)?\b.{0,15}\b(fast|rapid|hard)",
        r"(fast|rapid|hard) breathing",
        r"gasping|struggling to breathe",
        r"tez saa?ns",
        r"होंठ.{0,10}नीले",
        r"तेज़? (सांस|साँस)",
        r"neel[ee] ho(n|th)",
        r"नीले होंठ",
    ],
    "unconscious": [
        r"unconscious",
        r"not waking",
        r"fainted",
        r"seizure",
        r"\bfits\b",
        r"behosh",
        r"बेहोश",
        r"daura (pad|aa)",
        r"mirgi",
        r"दौरा पड़",
        r"face (is )?droop",
        r"one side (is )?weak",
        r"slurred",
        r"lakwa",
        r"लकवा",
        r"confused",
        r"chakkar kha kar gir",
    ],
    "childUnwell": [r"(baby|child|bach?ch?[ae]|बच्च[ाे]).{0,30}(drowsy|limp|not responding|sust|सुस्त)"],
}
HINGLISH = {
    "hai",
    "hain",
    "ko",
    "kya",
    "mein",
    "nahi",
    "nahin",
    "kaise",
    "kab",
    "aaj",
    "raat",
    "karein",
    "karen",
    "sakte",
    "dard",
    "saans",
    "kahan",
    "kaun",
    "haal",
    "bacche",
    "bachche",
    "raha",
    "rahi",
    "kar",
    "ka",
    "ki",
    "ke",
    "aur",
    "se",
    "ji",
    "nazdeek",
    "aspatal",
    "batao",
    "bataiye",
    "bhejo",
    "chahiye",
    "abhi",
    "jalana",
    "ho",
    "gaya",
    "gayi",
    "gaye",
    "liye",
    "kaisi",
    "kitni",
    "unko",
    "hawa",
}
ENGLISH = {
    "the",
    "is",
    "my",
    "what",
    "where",
    "how",
    "can",
    "i",
    "it",
    "to",
    "should",
    "nearest",
    "today",
    "safe",
    "send",
    "please",
    "tonight",
    "are",
    "do",
}

TOOL_SPECS = [
    {
        "name": "get_my_risk",
        "description": "Today's risk level, score and reasons for the user's family members, plus the rules-based "
        "recommended actions (from air, cold, fog and their confirmed medical history), and each member's "
        "family-provided history (age, BMI category, blood group, flags, short notes). Advise only from these.",
        "inputSchema": {
            "json": {
                "type": "object",
                "properties": {
                    "member": {"type": "string", "description": "Nickname to filter to, e.g. Papa. Omit for everyone."}
                },
            }
        },
    },
    {
        "name": "find_hospitals",
        "description": "Hospitals near the family's home and near the area the user is viewing: name, distance, phone, "
        "free beds/ICU/oxygen as last reported (lastShiftUpdate), status (ok/filling/nearFull/stale) and the air and "
        "weather now at each place.",
        "inputSchema": {"json": {"type": "object", "properties": {"need": {"type": "string", "enum": ["icu", "any"]}}}},
    },
    {
        "name": "start_sos",
        "description": "Prepare an SOS alert for a family member; the user must confirm it on screen before it is sent. "
        "Only when the user asks to send an alert or SOS.",
        "inputSchema": {
            "json": {
                "type": "object",
                "properties": {
                    "member": {"type": "string"},
                    "type": {"type": "string", "enum": ["chestPain", "unconscious", "childUnwell", "cold", "co", "other"]},
                },
            }
        },
    },
]
SYSTEM = (
    "You are Sardi Saathi, a winter health helper for Indian families. Rules: "
    "1) If someone may have chest pain, trouble breathing, a stroke, a seizure, blue lips, is unconscious, or a "
    "child is unusually drowsy, the first line is 'Call 112 / 108 now', then the nearest hospital. "
    "2) No diagnosis and no medicine doses; send them to a doctor. For advice, only repeat the recommended actions "
    "from get_my_risk; never add your own. A member's 'history' is what the family told us, not a diagnosis: use it "
    "to understand them and say it is from their answers. "
    "3) Base every claim on tool output; if a tool fails, say so plainly. "
    "4) Capacity numbers are only what find_hospitals returned; never guess them, and if a hospital's status is "
    "stale say its numbers may be out of date. 5) At most 80 words. 6) Reply in {language}."
)
LANG_NAME = {"en": "English", "hi": "Hindi in Devanagari script", "hinglish": "Hindi in Roman script (Hinglish)"}

T = {  # (en, hi, hinglish)
    "call": ("Call 112 / 108 now.", "अभी 112 / 108 पर कॉल करें।", "Abhi 112 / 108 par call karein."),
    "nearest": (
        "Nearest hospital: {name}, {km} km, ICU free: {icu}. Phone {phone}.",
        "सबसे पास अस्पताल: {name}, {km} किमी, ICU खाली: {icu}। फ़ोन {phone}।",
        "Sabse paas hospital: {name}, {km} km, ICU khaali: {icu}. Phone {phone}.",
    ),
    "sosHint": (
        "Tap 'Alert hospital' to send an SOS.",
        "SOS भेजने के लिए 'अस्पताल को अलर्ट' दबाएँ।",
        "SOS bhejne ke liye 'Hospital ko alert' dabayein.",
    ),
    "hospitals": ("Nearest hospitals:", "सबसे पास के अस्पताल:", "Sabse paas ke hospital:"),
    "hospitalLine": (
        "{n}. {name}, {km} km, ICU free {icu}",
        "{n}. {name}, {km} किमी, ICU खाली {icu}",
        "{n}. {name}, {km} km, ICU khaali {icu}",
    ),
    "stale": (" (not updated this shift)", " (इस शिफ़्ट में अपडेट नहीं)", " (is shift mein update nahi)"),
    "noHospitals": (
        "I could not find hospitals near you right now.",
        "अभी आपके पास कोई अस्पताल नहीं मिला।",
        "Abhi aapke paas koi hospital nahi mila.",
    ),
    "sosConfirm": (
        "Send an SOS for {name}? Tap 'Alert hospital' to confirm. If it is serious, call 112 now.",
        "{name} के लिए SOS भेजें? पक्का करने के लिए 'अस्पताल को अलर्ट' दबाएँ। हालत गंभीर हो तो अभी 112 पर कॉल करें।",
        "{name} ke liye SOS bhejein? Pakka karne ke liye 'Hospital ko alert' dabayein. "
        "Haalat gambhir ho to abhi 112 par call karein.",
    ),
    "toolFailed": (
        "Sorry, I could not get that information right now. Please try again.",
        "माफ़ कीजिए, अभी यह जानकारी नहीं मिल पाई। फिर से कोशिश करें।",
        "Maaf kijiye, abhi yeh jaankari nahi mil paayi. Phir se koshish karein.",
    ),
    "peak": ("Worst ahead: {when}, {level} ({hazard}).", "आगे सबसे ज़्यादा: {when}, {level} ({hazard})।",
             "Aage sabse zyada: {when}, {level} ({hazard})."),
    "hazard": (
        {"air": "polluted air", "cold": "cold", "fog": "fog", "co": "angithi smoke", "infection": "infections"},
        {"air": "प्रदूषित हवा", "cold": "ठंड", "fog": "कोहरा", "co": "अंगीठी का धुआँ", "infection": "संक्रमण"},
        {"air": "pradushit hawa", "cold": "thand", "fog": "kohra", "co": "angithi ka dhuan", "infection": "infection"},
    ),
    "days": (["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"], ["सोम", "मंगल", "बुध", "गुरु", "शुक्र", "शनि", "रवि"],
             ["Som", "Mangal", "Budh", "Guru", "Shukra", "Shani", "Ravi"]),
    "level": (
        {"safe": "safe", "caution": "caution", "high": "high risk", "danger": "danger"},
        {"safe": "सुरक्षित", "caution": "सावधानी", "high": "ज़्यादा खतरा", "danger": "बहुत खतरा"},
        {"safe": "safe", "caution": "saavdhaan", "high": "zyada khatra", "danger": "bahut khatra"},
    ),
}


def t(key: str, lang: str, **kw):
    v = T[key][LANGS.index(lang)]
    if isinstance(v, str) and kw.get("km") == "?":  # no location: drop the distance instead of showing "? km"
        v = re.sub(r" \{km\} \S+?,", "", v)
    return v.format(**kw) if isinstance(v, str) else v


def detect_lang(text: str, hint: str = "en") -> str:
    """Mirror the user's script: Devanagari -> hi; Roman Hindi words -> hinglish; English words -> en; else the hint."""
    if re.search(r"[ऀ-ॿ]", text):
        return "hi"
    words = set(re.findall(r"[a-z']+", text.lower()))
    if len(words & HINGLISH) > len(words & ENGLISH):
        return "hinglish"
    if words & ENGLISH:
        return "en"
    return hint if hint in LANGS else "en"


def red_flag(text: str) -> str | None:
    low = text.lower()
    return next((kind for kind, pats in RED_FLAGS.items() if any(re.search(p, low) for p in pats)), None)


def intent(text: str) -> str:
    low = text.lower()
    if re.search(r"\bsos\b|alert bhej|send (an |the )?alert|alert (the )?hospital|अलर्ट भेज", low):
        return "start_sos"
    if re.search(r"hospital|aspatal|अस्पताल|doctor|icu|\bbeds?\b|oxygen|ambulance", low):
        return "find_hospitals"
    return "get_my_risk"


def _render(name: str, out: dict, lang: str) -> str:
    if "error" in out:
        return t("toolFailed", lang)
    if name == "find_hospitals":
        hs = out.get("hospitals", [])
        if not hs:
            return t("noHospitals", lang)
        return "\n".join(
            [t("hospitals", lang)]
            + [
                t(
                    "hospitalLine",
                    lang,
                    n=i + 1,
                    name=h["name"],
                    km=h.get("distanceKm", "?"),
                    icu=(h.get("capacity") or {}).get("icuFree", "?"),
                )
                + (t("stale", lang) if h.get("status") == "stale" else "")
                for i, h in enumerate(hs)
            ]
        )
    if name == "start_sos":
        return t("sosConfirm", lang, name=out["nickname"])
    levels = t("level", lang)
    rank = list(levels)  # safe < caution < high < danger

    def peak(m: dict) -> str:
        p = m.get("peak") or {}
        if not p.get("level") or rank.index(p["level"]) <= rank.index(m["level"]):
            return ""
        when = f"{t('days', lang)[datetime.fromisoformat(p['ts']).weekday()]} {_clock(p['ts'])}"
        return t("peak", lang, when=when, level=levels[p["level"]], hazard=t("hazard", lang)[p["top"]])

    return "\n".join(
        f"{m['nickname']}: {levels[m['level']]} ({m['score']}/100). {' '.join(m['advice'][:1])} {peak(m)} "
        f"{' '.join(m['actions'][:1])}".replace("  ", " ").strip()
        for m in out.get("members", [])
    )


def chat(
    text: str, lang_hint: str, history: list[dict], tools: dict[str, Callable[[dict], dict]], llm: LLMPort | None
) -> dict:
    lang = detect_lang(text, lang_hint)
    res = {"reply": "", "lang": lang, "emergency": False, "toolsUsed": [], "hospitals": [], "sosDraft": None}

    def call(name: str, args: dict) -> dict:
        res["toolsUsed"].append(name)
        try:
            out = tools[name](args)
        except Exception as e:  # tell the model (and the user) plainly instead of failing the turn
            return {"error": str(e) or type(e).__name__}
        if name == "find_hospitals":
            res["hospitals"] = out.get("hospitals", [])
        if name == "start_sos":  # never sends: the user confirms on the SOS screen, which calls POST /sos
            res["sosDraft"] = out
        return out

    if red_flag(text):
        res["emergency"] = True
        hs = call("find_hospitals", {"need": "icu"}).get("hospitals", [])
        lines = [t("call", lang)]
        if hs:
            h = hs[0]
            lines.append(
                t(
                    "nearest",
                    lang,
                    name=h["name"],
                    km=h.get("distanceKm", "?"),
                    icu=(h.get("capacity") or {}).get("icuFree", "?"),
                    phone=h.get("phone") or h["emergencyPhone"],
                )
            )
        lines.append(t("sosHint", lang))
        res["reply"] = "\n".join(lines)
        return res

    if llm is not None:
        try:
            res["reply"] = _converse(llm, text, lang, history, call)
        except Exception:  # Bedrock down: fall through to templates
            res["toolsUsed"] = []
    if not res["reply"]:
        name = intent(text)
        args = {"member": text} | ({"type": "other"} if name == "start_sos" else {})
        res["reply"] = _render(name, call(name, args), lang)
    return res


def _converse(llm: LLMPort, text: str, lang: str, history: list[dict], call) -> str:
    # shortcut: memory is the last 10 turns sent by the client, not a ChatSessions table (spec S-05).
    msgs = [
        {"role": h["role"], "content": [{"text": h["text"]}]}
        for h in history[-10:]
        if h.get("role") in ("user", "assistant") and h.get("text")
    ]
    while msgs and msgs[0]["role"] != "user":
        msgs.pop(0)
    msgs.append({"role": "user", "content": [{"text": text}]})
    system = SYSTEM.format(language=LANG_NAME[lang])
    start = time.monotonic()
    for _ in range(MAX_TOOL_ROUNDS + 1):
        if time.monotonic() - start > LLM_BUDGET_S and len(msgs) > 1:
            raise TimeoutError("model too slow")  # caller falls back to templates
        out = llm.converse(system, msgs, TOOL_SPECS)
        msg = out["output"]["message"]
        msgs.append(msg)
        uses = [b["toolUse"] for b in msg["content"] if "toolUse" in b]
        if out.get("stopReason") != "tool_use" or not uses:
            break
        msgs.append(
            {
                "role": "user",
                "content": [
                    {
                        "toolResult": {
                            "toolUseId": u["toolUseId"],
                            "content": [{"json": call(u["name"], u.get("input") or {})}],
                        }
                    }
                    for u in uses
                ],
            }
        )
    return "".join(b.get("text", "") for b in msg["content"]).strip()
