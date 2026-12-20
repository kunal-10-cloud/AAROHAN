"""Saathi recommendations from fixed rules only: no model writes any of this text.

Inputs: the 72 h readings at the home (or district), each member's risk timeline (risk.actions) and the medical
history the family confirmed. Members whose history is not answered get general (age and weather) items only.
Texts never name a drug or a dose; at most they say to keep one's own prescribed medicine at hand and follow the doctor.

Sources behind the rules:
- CPCB National Air Quality Index health statements (Moderate 101-200, Poor 201-300, Very Poor 301+).
- WHO Global Air Quality Guidelines (2021) and WHO household air pollution fact sheet (indoor smoke, solid-fuel fires).
- NDMA cold wave guidelines and heat/cold action advice (keep warm, avoid early-morning exposure, check on the
  elderly and young children, avoid driving in dense fog, no coal/angithi fires in closed rooms).
- GINA (Global Initiative for Asthma) 2024: keep the prescribed reliever at hand and follow the written action plan.
"""
from datetime import datetime

from aarohan_core.risk import actions, member_timeline

POOR_AQI, MODERATE_AQI, COLD_C, FOG_M = 201, 101, 10, 200


def _clock(ts: str) -> str:
    h = int(ts[11:13])
    return f"{h % 12 or 12} {'am' if h < 12 else 'pm'}"


def _day(ts: str) -> str:
    return datetime.fromisoformat(ts).strftime("%a")


def facts(readings: list[dict]) -> dict:
    """Peaks over the window: worst AQI, coldest wind chill, lowest visibility, with their basis strings."""
    f = {}
    if aq := [r for r in readings if r.get("aqiIn") is not None]:
        r = max(aq, key=lambda r: r["aqiIn"])
        f |= {"aqi": round(r["aqiIn"]), "aqiDay": _day(r["ts"]), "aqiB": f"AQI {round(r['aqiIn'])} on {_day(r['ts'])}"}
    if ch := [r for r in readings if r.get("windChillC") is not None]:
        r = min(ch, key=lambda r: r["windChillC"])
        f |= {"cold": round(r["windChillC"]), "coldTime": f"{_clock(r['ts'])} {_day(r['ts'])}",
              "coldB": f"cold {round(r['windChillC'])} °C at {_clock(r['ts'])} on {_day(r['ts'])}"}
    if vis := [r for r in readings if r.get("visibilityM") is not None]:
        r = min(vis, key=lambda r: r["visibilityM"])
        f |= {"vis": round(r["visibilityM"]), "fogTime": f"{_clock(r['ts'])} {_day(r['ts'])}",
              "fogB": f"fog {round(r['visibilityM'])} m at {_clock(r['ts'])} on {_day(r['ts'])}"}
    return f


def _aqi(f: dict, floor: int) -> bool:
    return f.get("aqi", 0) >= floor


def _cold(f: dict) -> bool:
    return f.get("cold", 99) <= COLD_C


# (when(f, heating) -> basis | None, (en, hi, hinglish))
GENERAL = [
    (lambda f, h: [f["aqiB"]] if _aqi(f, POOR_AQI) else None,  # CPCB Poor+
     ("Air turns poor (AQI {aqi} on {aqiDay}). Keep windows shut in the early morning and evening and cut outdoor "
      "exertion.",
      "हवा खराब होगी (AQI {aqi}, {aqiDay})। सुबह-शाम खिड़कियाँ बंद रखें और बाहर ज़्यादा मेहनत न करें।",
      "Hawa kharab hogi (AQI {aqi}, {aqiDay}). Subah-shaam khidkiyan band rakhein aur bahar zyada mehnat na karein.")),
    (lambda f, h: [f["aqiB"]] if _aqi(f, MODERATE_AQI) and not _aqi(f, POOR_AQI) else None,  # CPCB Moderate
     ("Air is moderate (AQI {aqi} on {aqiDay}); people with breathing or heart problems should avoid long outdoor "
      "exertion.",
      "हवा मध्यम है (AQI {aqi}, {aqiDay}); साँस या दिल की तकलीफ़ वाले लोग बाहर लंबी मेहनत से बचें।",
      "Hawa madhyam hai (AQI {aqi}, {aqiDay}); saans ya dil ki takleef wale bahar lambi mehnat se bachein.")),
    (lambda f, h: [f["coldB"]] if _cold(f) else None,  # NDMA cold wave
     ("Cold down to {cold} °C around {coldTime}: keep elderly people and small children warm indoors at night.",
      "{coldTime} के आसपास ठंड {cold} °C तक: बुज़ुर्गों और छोटे बच्चों को रात में घर के अंदर गरम रखें।",
      "{coldTime} ke aaspaas thand {cold} °C tak: buzurgon aur chhote bachchon ko raat mein andar garam rakhein.")),
    (lambda f, h: [f["fogB"]] if f.get("vis", 9999) < FOG_M else None,  # NDMA fog
     ("Dense fog ({vis} m) around {fogTime}: avoid driving then; if you must, go slow with low beams.",
      "{fogTime} के आसपास घना कोहरा ({vis} मी): तब गाड़ी न चलाएँ; ज़रूरी हो तो धीरे और लो बीम पर।",
      "{fogTime} ke aaspaas ghana kohra ({vis} m): tab gaadi na chalayein; zaroori ho to dheere aur low beam par.")),
    (lambda f, h: ["angithi at home"] if h == "angithi" else None,  # NDMA/WHO: CO from fires in closed rooms
     ("Never sleep with an angithi or coal fire burning in a closed room; keep a window open.",
      "बंद कमरे में अंगीठी या कोयले की आग जलाकर कभी न सोएँ; एक खिड़की खुली रखें।",
      "Band kamre mein angithi ya koyle ki aag jala kar kabhi na soyein; ek khidki khuli rakhein.")),
]
NOTHING = ("No major air or cold hazard in the next 3 days.", "अगले 3 दिन हवा या ठंड का कोई बड़ा खतरा नहीं।",
           "Agle 3 din hawa ya thand ka koi bada khatra nahi.")

_RESP = ("asthma", "copd")
_HEART = ("cardiac", "hypertension")


def _conds(m: dict, wanted: tuple) -> list[str]:
    return [c for c in m.get("conditions", []) if c in wanted]


# (priority, personal, when(member, history, facts) -> basis | None, (en, hi, hinglish))
MEMBER = [
    (1, True, lambda m, h, f: _conds(m, _RESP) + [f["aqiB"]] if _conds(m, _RESP) and _aqi(f, MODERATE_AQI) else None,
     ("Keep {nickname}'s own prescribed inhaler or medicine at hand and follow the doctor's advice; stay indoors "
      "when the air is worst (AQI {aqi} on {aqiDay}).",  # GINA + CPCB
      "{nickname} की अपनी डॉक्टर से लिखी इनहेलर या दवा पास रखें और डॉक्टर की सलाह मानें; सबसे खराब हवा "
      "(AQI {aqi}, {aqiDay}) में घर के अंदर रहें।",
      "{nickname} ka apna doctor ka likha inhaler ya dawa paas rakhein aur doctor ki salaah maanein; sabse kharab "
      "hawa (AQI {aqi}, {aqiDay}) mein andar rahein.")),
    (1, True, lambda m, h, f: _conds(m, _HEART) + [f["coldB"]] if _conds(m, _HEART) and _cold(f) else None,
     ("Skip early-morning walks and heavy work in the cold; keep {nickname} warm and their prescribed medicines at "
      "hand, as the doctor advised.",  # NDMA cold wave + WHO
      "ठंड में सुबह-सुबह की सैर और भारी काम न करें; {nickname} को गरम रखें और डॉक्टर की लिखी दवाएँ पास रखें।",
      "Thand mein subah-subah ki sair aur bhaari kaam na karein; {nickname} ko garam rakhein aur doctor ki likhi "
      "dawayein paas rakhein.")),
    (2, True, lambda m, h, f: ["pregnant", f["aqiB"]] if "pregnant" in m.get("conditions", []) and _aqi(f, POOR_AQI)
     else None,
     ("Limit {nickname}'s time outdoors on poor-air days and keep the antenatal check-ups.",  # WHO
      "खराब हवा वाले दिनों में {nickname} बाहर कम जाएँ और जाँच (एंटीनेटल चेक-अप) समय पर कराएँ।",
      "Kharab hawa wale dinon mein {nickname} bahar kam jaayein aur antenatal check-up samay par karayein.")),
    (3, True, lambda m, h, f: ["diabetes", f["coldB"]] if "diabetes" in m.get("conditions", []) and _cold(f) else None,
     ("Keep {nickname} warm, keep regular meals and take prescribed medicines as the doctor advised.",  # NDMA
      "{nickname} को गरम रखें, खाना समय पर दें और दवाएँ डॉक्टर की सलाह के अनुसार लें।",
      "{nickname} ko garam rakhein, khana samay par dein aur dawayein doctor ki salaah ke anusaar lein.")),
    (1, True, lambda m, h, f: ["smoker at home"] if h.get("smokerAtHome") else None,
     ("No smoking inside the home, especially near {nickname}.",  # WHO household air pollution
      "घर के अंदर धूम्रपान न करें, खासकर {nickname} के पास।", "Ghar ke andar smoking na karein, khaaskar {nickname} ke paas.")),
    (2, True, lambda m, h, f: ["works outdoors", f["aqiB"]] if h.get("outdoorWork") and _aqi(f, POOR_AQI) else None,
     ("For outdoor work or two-wheeler rides on poor-air days, {nickname} should wear a well-fitted N95 and take "
      "breaks indoors.",  # CPCB Poor+
      "खराब हवा वाले दिनों में बाहर काम या दोपहिया पर {nickname} ठीक से लगा N95 पहनें और बीच-बीच में अंदर आराम करें।",
      "Kharab hawa wale dinon mein bahar kaam ya two-wheeler par {nickname} theek se laga N95 pehnein aur beech-beech "
      "mein andar aaraam karein.")),
    (1, True, lambda m, h, f: ["recent hospital stay"] if h.get("recentHospitalStay") else None,
     ("{nickname} was in hospital recently: follow the discharge advice, and call 112 / 108 if breathlessness or "
      "chest pain appears.",
      "{nickname} हाल में अस्पताल में थे: छुट्टी के समय मिली सलाह मानें; साँस फूले या सीने में दर्द हो तो 112 / 108 पर कॉल करें।",
      "{nickname} haal mein hospital mein the: discharge ki salaah maanein; saans phoole ya seene mein dard ho to "
      "112 / 108 par call karein.")),
    (1, False, lambda m, h, f: [f"age {m['ageBand']}", f["aqiB"]]
     if m.get("ageBand") in ("0-4", "5-17") and _aqi(f, POOR_AQI) else None,
     ("Keep {nickname}'s play indoors when AQI is above 200 and dress them in layers at night.",  # CPCB + NDMA
      "AQI 200 से ऊपर हो तो {nickname} को अंदर खेलने दें और रात में परतों वाले कपड़े पहनाएँ।",
      "AQI 200 se upar ho to {nickname} ko andar khelne dein aur raat mein layers mein kapde pehnayein.")),
    (2, False, lambda m, h, f: [f"age {m['ageBand']}", f["coldB"]]
     if m.get("ageBand") in ("60-74", "75+") and _cold(f) else None,
     ("Keep {nickname} warm indoors at night and skip walks until the day warms up.",  # NDMA cold wave
      "{nickname} को रात में अंदर गरम रखें और दिन गरम होने तक सैर पर न भेजें।",
      "{nickname} ko raat mein andar garam rakhein aur din garam hone tak sair par na bhejein.")),
]
# risk.actions ids already covered above (or needing confirmed conditions); the rest are kept with a hazard basis
_COVERED = {"meds_inhaler", "air_indoor_child", "cold_morning_walk"}
_LANG = {"en": 0, "hi": 1, "hinglish": 2}


def _hazard_basis(point: dict, f: dict) -> list[str]:
    hz = point["hazards"]
    return [b for k, b in (("air", f.get("aqiB")), ("cold", f.get("coldB")), ("fog", f.get("fogB")),
                           ("co", "angithi at home")) if b and hz.get(k, 0) >= 25]


def member_items(member: dict, f: dict, readings: list[dict], terrain: str, heating: str, lang: str) -> dict:
    hist = member.get("history") or {}
    personal = hist.get("answered") is True
    m = member if personal else {k: v for k, v in member.items() if k != "conditions"}
    i = _LANG[lang]
    items = [{"text": t[i].format(nickname=member["nickname"], **f), "basis": b, "priority": p}
             for p, needs, when, t in MEMBER if (personal or not needs) and (b := when(m, hist, f))]
    tl = member_timeline(m, readings, terrain, heating)
    items += [{"text": a["text"], "basis": _hazard_basis(tl[0], f) or ["now"], "priority": min(a["priority"], 3)}
              for a in actions(m, tl, "en" if lang == "en" else "hi") if a["id"] not in _COVERED]
    if not personal:
        items.append({"text": ("Answer a few health questions about {n} to get advice made for them.",
                               "{n} के बारे में कुछ सवालों के जवाब दें, ताकि सलाह उनके हिसाब से बने।",
                               "{n} ke baare mein kuch sawaalon ke jawaab dein, taaki salaah unke hisaab se bane.")[i]
                      .format(n=member["nickname"]), "basis": ["medical history not answered"], "priority": 3})
    items.sort(key=lambda x: x["priority"])
    return {"memberId": member["memberId"], "nickname": member["nickname"], "personalised": personal,
            "items": items[:5]}


def recommendations(household: dict, members: list[dict], readings: list[dict], terrain: str, place: dict,
                    now: datetime, lang: str = "en") -> dict:
    f = facts(readings)
    heating = household.get("heating", "none")
    general = [t[_LANG[lang]].format(**f) for when, t in GENERAL if when(f, heating)] or [NOTHING[_LANG[lang]]]
    return {"generatedAt": now.isoformat(timespec="seconds"), "place": place, "general": general,
            "members": [member_items(m, f, readings, terrain, heating, lang) for m in members]}
