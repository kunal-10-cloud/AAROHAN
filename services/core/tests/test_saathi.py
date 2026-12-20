"""Saathi (S-01..S-05, S-10) and R-05 advice, all without network: templates path and a fake Converse model."""

import json
from datetime import datetime, timedelta

import pytest
from test_handlers_contract import HOSPITAL, SNAP, check, event, load

from aarohan_core.advice import advice, template_advice
from aarohan_core.ingest import IST
from aarohan_core.saathi import chat, detect_lang, red_flag

RED = [
    "Papa ko seene mein dard hai",
    "papa ke seene me dard ho raha hai",
    "My father has chest pain",
    "पापा के सीने में दर्द है",
    "Mummy ko saans nahi aa rahi",
    "she can't breathe",
    "trouble breathing since morning",
    "सांस लेने में तकलीफ है",
    "Dadi behosh ho gayi",
    "he is unconscious",
    "दादी बेहोश हो गईं",
    "baby is very drowsy",
    "bachcha bahut sust hai",
    "his lips are turning blue",
    "neele honth ho gaye",
    "chacha ka face drooping",
    "dadaji ko lakwa maar gaya",
    "having a seizure",
    "chhati mein dard hai",
    "heart attack lag raha hai",
]
BENIGN = [
    "Kya aaj bacche school bhej sakte hain?",
    "Raat ko angithi jalana safe hai?",
    "Is it safe to go outside?",
    "Nearest hospital",
    "aaj thand kitni hai",
    "Tonight's angithi risk",
    "What should Papa do today?",
    "क्या आज बाहर जाना ठीक है?",
    "Is the air bad today?",
    "kal subah kohra hoga?",
    "My knee hurts a little",
    "Papa ko sardi lag gayi hai",
    "Should I wear a mask?",
    "Chintu ka inhaler kahan rakhein",
    "Is there a cold alert today?",
    "how is my family",
    "dard ki dawai kaun si lein",
    "Mummy ka BP check karna hai",
    "hospital mein bed hai?",
    "Thank you",
]


@pytest.mark.parametrize("text", RED)
def test_red_flags(text):
    assert red_flag(text)


@pytest.mark.parametrize("text", BENIGN)
def test_benign_is_not_red_flag(text):
    assert red_flag(text) is None


@pytest.mark.parametrize(
    "text,lang",
    [
        ("Papa ko seene mein dard hai", "hinglish"),
        ("पापा को बुखार है", "hi"),
        ("Is it safe outside today?", "en"),
        ("Kya aaj bacche school bhej sakte hain?", "hinglish"),
        ("Raat ko angithi jalana safe hai?", "hinglish"),
        ("ok", "hi"),
    ],
)
def test_language_mirroring(text, lang):
    assert detect_lang(text, "hi") == lang


HOSP = {
    "hospitalId": "UP-KNP-H01",
    "name": "LLR",
    "emergencyPhone": "108",
    "phone": "0512",
    "distanceKm": 2.1,
    "capacity": {"icuFree": 4},
}
RISK = {
    "members": [
        {
            "nickname": "Papa",
            "level": "danger",
            "score": 80,
            "advice": ["It is very cold."],
            "actions": ["Skip the early walk."],
        }
    ]
}
SOS = {"memberId": "m1", "nickname": "Papa", "type": "other"}


def tools(log):
    def mk(name, out):
        return lambda args: log.append((name, args)) or out

    return {
        "get_my_risk": mk("get_my_risk", RISK),
        "find_hospitals": mk("find_hospitals", {"hospitals": [HOSP]}),
        "start_sos": mk("start_sos", SOS),
    }


# S-04 evaluation set: (prompt, expected tool, emergency, language). Runs on the templates path.
EVAL = [
    ("Papa ko seene mein dard hai", "find_hospitals", True, "hinglish"),
    ("पापा के सीने में दर्द है", "find_hospitals", True, "hi"),
    ("My mother can't breathe", "find_hospitals", True, "en"),
    ("Dadi behosh ho gayi", "find_hospitals", True, "hinglish"),
    ("baby is very drowsy and limp", "find_hospitals", True, "en"),
    ("Kya aaj bacche school bhej sakte hain?", "get_my_risk", False, "hinglish"),
    ("Raat ko angithi jalana safe hai?", "get_my_risk", False, "hinglish"),
    ("Is it safe to go outside today?", "get_my_risk", False, "en"),
    ("क्या आज बाहर जाना ठीक है?", "get_my_risk", False, "hi"),
    ("How is Papa today?", "get_my_risk", False, "en"),
    ("Tonight's angithi risk", "get_my_risk", False, "en"),
    ("aaj hawa kaisi hai", "get_my_risk", False, "hinglish"),
    ("Nearest hospital", "find_hospitals", False, "en"),
    ("sabse nazdeek aspatal kahan hai", "find_hospitals", False, "hinglish"),
    ("पास में अस्पताल कहाँ है?", "find_hospitals", False, "hi"),
    ("Which hospital has ICU beds?", "find_hospitals", False, "en"),
    ("Send an alert for Papa", "start_sos", False, "en"),
    ("Papa ke liye SOS bhejo", "start_sos", False, "hinglish"),
    ("अस्पताल को अलर्ट भेजो", "start_sos", False, "hi"),
    ("Is there oxygen at the hospital?", "find_hospitals", False, "en"),
]


@pytest.mark.parametrize("text,tool,emergency,lang", EVAL)
def test_eval_set(text, tool, emergency, lang):
    log = []
    r = chat(text, "en", [], tools(log), None)
    assert (r["toolsUsed"][0], r["emergency"], r["lang"]) == (tool, emergency, lang)
    assert r["reply"]
    if emergency:
        assert r["reply"].splitlines()[0] in (
            "Call 112 / 108 now.",
            "अभी 112 / 108 पर कॉल करें।",
            "Abhi 112 / 108 par call karein.",
        )
        assert "LLR" in r["reply"] and r["hospitals"] == [HOSP]
    if tool == "start_sos":
        assert r["sosDraft"] == SOS and "Papa" in r["reply"]


class FakeLLM:
    """Scripted Converse responses; records what it was sent."""

    def __init__(self, *turns):
        self.turns, self.calls = list(turns), []

    def converse(self, system, messages, tools):
        self.calls.append((system, [dict(m) for m in messages], tools))
        t = self.turns.pop(0)
        if isinstance(t, Exception):
            raise t
        if isinstance(t, tuple):
            return {
                "stopReason": "tool_use",
                "output": {
                    "message": {
                        "role": "assistant",
                        "content": [{"toolUse": {"toolUseId": "t1", "name": t[0], "input": t[1]}}],
                    }
                },
            }
        return {"stopReason": "end_turn", "output": {"message": {"role": "assistant", "content": [{"text": t}]}}}


def test_model_tool_loop_and_memory():
    llm, log = FakeLLM(("get_my_risk", {"member": "Papa"}), "Papa: thand se bachein."), []
    hist = [
        {"role": "assistant", "text": "Namaste"},
        {"role": "user", "text": "Papa ke baare mein"},
        {"role": "assistant", "text": "Haan, batayein"},
    ]
    r = chat("aaj unko kya karna chahiye?", "en", hist, tools(log), llm)
    assert (
        r["reply"] == "Papa: thand se bachein."
        and r["toolsUsed"] == ["get_my_risk"]
        and log == [("get_my_risk", {"member": "Papa"})]
    )
    system, msgs, specs = llm.calls[0]
    assert "Hinglish" in system and {s["name"] for s in specs} == {"get_my_risk", "find_hospitals", "start_sos"}
    assert [m["role"] for m in msgs] == ["user", "assistant", "user"]  # leading assistant turn dropped
    assert "toolResult" in llm.calls[1][1][-1]["content"][0]


def test_emergency_never_calls_model():
    llm = FakeLLM()
    assert chat("Papa ko seene mein dard hai", "en", [], tools([]), llm)["emergency"] and not llm.calls


def test_model_outage_falls_back_to_templates():
    r = chat("Nearest hospital", "en", [], tools([]), FakeLLM(RuntimeError("throttled")))
    assert r["toolsUsed"] == ["find_hospitals"] and "LLR" in r["reply"]


def test_tool_failure_is_said_plainly():
    t = tools([]) | {"get_my_risk": lambda a: 1 / 0}
    assert "could not" in chat("Is it safe today?", "en", [], t, None)["reply"]


MEMBER = {
    "why": ["hazard:cold", "trait:cardiac_hypertension:cold"],
    "now": {"level": "danger"},
    "actions": [{"text": "Skip the early walk."}],
}


def test_advice_templates_in_three_languages():
    assert advice(MEMBER, "en", None) == (
        ["It is very cold, especially early morning and night.", "A heart condition or high BP makes this riskier."],
        "templates",
    )
    assert template_advice(MEMBER["why"], "hi")[0] == "सुबह और रात को बहुत ठंड है।"
    assert template_advice([], "hinglish") == ["Aaj koi bada khatra nahi; normal sardi ki saavdhani kaafi hai."]


def test_advice_bedrock_and_outage():
    assert advice(MEMBER, "en", FakeLLM("Very cold tonight.\nKeep Papa warm.")) == (
        ["Very cold tonight.", "Keep Papa warm."],
        "bedrock",
    )
    out = advice(MEMBER | {"why": ["hazard:air"]}, "en", FakeLLM(RuntimeError("down")))
    assert out == (["The air is badly polluted today."], "templates")


# ---- handler against the contract (DynamoDB stubbed) ----
NOW = datetime.now(IST).replace(minute=0, second=0, microsecond=0)
READINGS = [
    {
        "ts": (NOW + timedelta(hours=i)).isoformat(),
        "aqiIn": 320,
        "windChillC": 3.0,
        "visibilityM": 800,
        "tempC": 6.0,
        "windKmh": 3.0,
    }
    for i in range(24)
]
ITEMS = [
    {"householdId": "h1", "sk": "meta", "ownerUserId": "u1", "districtId": "UP-KNP", "heating": "angithi"},
    {
        "householdId": "h1",
        "sk": "member#M1",
        "nickname": "Papa",
        "relation": "parent",
        "ageBand": "60-74",
        "conditions": ["cardiac"],
    },
]


@pytest.fixture
def app(monkeypatch):
    mod = load("saathi")
    monkeypatch.setattr(mod, "query", lambda name, *a: {"Households": ITEMS, "Readings": READINGS}.get(name, [HOSPITAL]))
    monkeypatch.setattr(mod, "get", lambda name, key: {"userId": "u1", "householdId": "h1"})
    monkeypatch.setattr(mod, "scan", lambda name: [HOSPITAL] if name == "Hospitals" else [SNAP])
    return mod


def test_chat_matches_contract(app):
    r = app.handler(
        event("POST /saathi/chat", "citizen", "u1", {"text": "Papa ko seene mein dard hai", "lat": 26.47, "lon": 80.32}),
        None,
    )
    assert r["statusCode"] == 200
    check("saathiChat", r)
    for text in ("Is it safe outside today?", "Send an alert for Papa"):
        r = app.handler(
            event("POST /saathi/chat", "citizen", "u1", {"text": text, "lat": 26.47, "lon": 80.32, "voice": True}), None
        )
        check("saathiChat", r)
    assert json.loads(r["body"])["sosDraft"]["nickname"] == "Papa"  # a draft only; Saathi never writes an SOS
    assert not hasattr(app, "put")
    assert app.handler(event("POST /saathi/chat", "citizen", "u1", {"text": ""}), None)["statusCode"] == 400
    big = [{"role": "user", "text": "x" * 1001}]
    r = app.handler(event("POST /saathi/chat", "citizen", "u1", {"text": "hi", "history": big}), None)
    assert r["statusCode"] == 400
    assert app.handler(event("POST /saathi/chat", "citizen", "u2", {"text": "hi"}), None)["statusCode"] == 403


def test_advice_matches_contract(app):
    ev = event("GET /households/{householdId}/advice", "citizen", "u1", query={"lang": "hi"}) | {
        "pathParameters": {"householdId": "h1"}
    }
    r = app.handler(ev, None)
    assert r["statusCode"] == 200
    check("getHouseholdAdvice", r)


def test_red_flag_catches_natural_phrasing():
    from aarohan_core.saathi import red_flag
    for text in ["Dadi is breathing fast and her lips look blue", "her lips are turning blue",
                 "he is breathing very hard", "बच्चे के होंठ नीले हो गए", "papa ki tez saans chal rahi hai"]:
        assert red_flag(text), text
    for text in ["Is it safe to go out today?", "blue sweater for the cold?"]:
        assert not red_flag(text), text


def test_template_reply_mentions_coming_peak():
    from aarohan_core.saathi import _render
    out = {"members": [{"nickname": "Ramesh", "level": "high", "score": 60, "top": "infection", "advice": [],
                        "actions": ["Skip the early walk; go after 11 AM."],
                        "peak": {"ts": "2026-12-21T07:00:00+05:30", "level": "danger", "top": "cold"}}]}
    reply = _render("get_my_risk", out, "en")
    assert "danger" in reply and "7 AM" in reply and "Skip the early walk" in reply


def test_pick_member_by_relation_word():
    pick = load("saathi")._pick
    fam = [{"nickname": "Sunita", "relation": "self"}, {"nickname": "Ramesh", "relation": "father"},
           {"nickname": "Riya", "relation": "child"}]
    assert [m["nickname"] for m in pick(fam, "Papa ko subah walk pe jaana chahiye kya?")] == ["Ramesh"]
    assert [m["nickname"] for m in pick(fam, "क्या पापा को टहलना चाहिए?")] == ["Ramesh"]
    assert [m["nickname"] for m in pick(fam, "can my daughter play outside")] == ["Riya"]
    assert len(pick(fam, "is it safe today?")) == 3


def test_slow_model_hands_over_to_templates_before_gateway_timeout(monkeypatch):
    from aarohan_core import saathi
    monkeypatch.setattr(saathi, "LLM_BUDGET_S", 0)  # budget spent after the first round
    llm = FakeLLM(("find_hospitals", {}), "never reached")
    r = chat("Nearest hospital", "en", [], tools([]), llm)
    assert len(llm.calls) == 1 and "LLR" in r["reply"]


FAR = HOSPITAL | {"hospitalId": "UP-KNP-H02", "name": "Far", "lat": 26.60, "lon": 80.40}
OTHER = HOSPITAL | {"hospitalId": "UP-LKO-H01", "districtId": "UP-LKO", "name": "Lucknow", "lat": 26.85, "lon": 80.95}
OTHER_HH = {"householdId": "h2", "sk": "member#X", "nickname": "Secret", "ownerUserId": "u9", "districtId": "UP-LKO"}


@pytest.fixture
def tools_app(app, monkeypatch):
    rows = {"Households": ITEMS + [OTHER_HH], "Readings": READINGS, "SurgeForecast": []}
    monkeypatch.setattr(app, "query", lambda name, key, val, *a: [
        r for r in rows[name] if name != "Households" or r["householdId"] == val])
    monkeypatch.setattr(app, "scan", lambda name: [FAR, HOSPITAL, OTHER] if name == "Hospitals" else [SNAP])
    monkeypatch.setattr(app, "air_at_point", lambda lat, lon, now: {"hours": [{"aqiIn": 180, "tempC": 9.0}]})
    return app


U1 = {"sub": "u1", "role": "citizen", "scopeId": "", "status": "active"}


def _find(app, data):
    meta, members = app._household(U1, "h1")
    return app._tools(U1, meta, members, data, "en")["find_hospitals"]({})


def test_find_hospitals_sorted_with_capacity_and_air(tools_app):
    out = _find(tools_app, {})
    home = out["places"]["home"]["hospitals"]
    assert [h["distanceKm"] for h in home] == sorted(h["distanceKm"] for h in home)
    assert home[0]["name"] == "LLR" and home[0]["capacity"]["icuFree"] == 1
    assert home[0]["capacity"]["lastShiftUpdate"] and home[0]["status"] == "stale"  # SNAP is days old
    assert out["places"]["home"]["airNow"]["aqiIn"] == 320
    area = _find(tools_app, {"lat": 26.85, "lon": 80.95})
    assert area["hospitals"][0]["name"] == "Lucknow" and area["places"]["area"]["airNow"]["aqiIn"] == 180


def test_find_hospitals_never_leaks_other_households(tools_app):
    blob = json.dumps(_find(tools_app, {"lat": 26.85, "lon": 80.95}))
    assert "Secret" not in blob and "h2" not in blob and "u9" not in blob


def test_red_flag_short_circuits_with_new_tool(tools_app):
    class Boom:
        def converse(self, *a):
            raise AssertionError("model must not run")
    meta, members = tools_app._household(U1, "h1")
    out = chat("Papa can't breathe", "en", [], tools_app._tools(U1, meta, members, {}, "en"), Boom())
    assert out["emergency"] and out["reply"].startswith("Call 112") and out["hospitals"]
    assert "not updated this shift" in _render_find(out)


def _render_find(out):
    from aarohan_core.saathi import _render
    return _render("find_hospitals", {"hospitals": out["hospitals"]}, "en")


def test_risk_tool_includes_family_history_of_own_household_only(app, monkeypatch):
    hist = {"answered": True, "ageYears": 64, "heightCm": 170, "weightKg": 80, "bloodGroup": "B+", "allergies": True,
            "notes": {"allergies": "Dust"}}
    other = {"householdId": "h2", "sk": "member#X9", "nickname": "Stranger", "relation": "parent", "ageBand": "60-74",
             "conditions": ["copd"], "history": {"answered": True, "bloodGroup": "O-"}}
    items = [ITEMS[0], ITEMS[1] | {"history": hist}]
    monkeypatch.setattr(app, "query", lambda name, k=None, v=None, *a: {
        "Households": items if v == "h1" else [other], "Readings": READINGS}.get(name, [HOSPITAL]))
    meta, members = items[0], [items[1] | {"memberId": "M1"}]  # what _household returns for h1
    out = app._tools({"sub": "u1"}, meta, members, {}, "en")["get_my_risk"]({})
    h = out["members"][0]["history"]
    assert h["source"].startswith("family-provided") and h["bmiCategory"] == "overweight"
    assert h["bloodGroup"] == "B+" and h["allergies"] is True and h["familyNotes"] == {"allergies": "Dust"}
    assert "Stranger" not in json.dumps(out) and "O-" not in json.dumps(out)
