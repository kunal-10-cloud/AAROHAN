"""R-05: plain-language advice for a member's risk reasons (MemberRisk.why codes).

Claude on Bedrock rewrites the reasons as two short sentences; any failure, or LLM_BACKEND=templates, gives the
deterministic templates below.
"""

import json

from aarohan_core.llm import LLMPort

LANGS = ("en", "hi", "hinglish")
LANG_NAME = {"en": "simple English", "hi": "Hindi in Devanagari script", "hinglish": "Hindi in Roman script (Hinglish)"}

HAZARD = {
    "air": ("The air is badly polluted today.", "आज हवा बहुत प्रदूषित है।", "Aaj hawa bahut pradooshit hai."),
    "cold": (
        "It is very cold, especially early morning and night.",
        "सुबह और रात को बहुत ठंड है।",
        "Subah aur raat ko bahut thand hai.",
    ),
    "fog": (
        "Dense fog cuts visibility on the roads.",
        "घने कोहरे से सड़क पर कम दिखेगा।",
        "Ghane kohre se sadak par kam dikhega.",
    ),
    "co": (
        "Heating in a closed room can build up deadly gas (CO).",
        "बंद कमरे में अंगीठी से जानलेवा गैस (CO) बन सकती है।",
        "Band kamre mein angithi se jaanleva gas (CO) ban sakti hai.",
    ),
    "infection": ("Winter infections are spreading.", "सर्दी के संक्रमण फैल रहे हैं।", "Sardi ke infection fail rahe hain."),
}
TRAIT = {
    "asthma_copd": (
        "Asthma or COPD makes the lungs more sensitive to this.",
        "दमा या COPD से फेफड़ों पर इसका असर ज़्यादा होता है।",
        "Asthma ya COPD se phephdon par iska asar zyada hota hai.",
    ),
    "cardiac_hypertension": (
        "A heart condition or high BP makes this riskier.",
        "दिल की बीमारी या हाई BP से यह ज़्यादा खतरनाक है।",
        "Dil ki bimari ya high BP se yeh zyada khatarnak hai.",
    ),
    "diabetes": (
        "Diabetes lowers the body's resistance.",
        "डायबिटीज़ से शरीर की ताकत कम होती है।",
        "Diabetes se shareer ki taakat kam hoti hai.",
    ),
    "pregnant": (
        "During pregnancy extra care is needed.",
        "गर्भावस्था में ज़्यादा ध्यान ज़रूरी है।",
        "Pregnancy mein zyada dhyan zaroori hai.",
    ),
    "age:0-4": (
        "Small children feel this more.",
        "छोटे बच्चों पर इसका असर ज़्यादा होता है।",
        "Chhote bachchon par iska asar zyada hota hai.",
    ),
    "age:60-74": (
        "At 60+ the body feels this more.",
        "60 के बाद शरीर पर इसका असर ज़्यादा होता है।",
        "60 ke baad shareer par iska asar zyada hota hai.",
    ),
    "age:75+": (
        "At 75+ the body feels this much more.",
        "75 के बाद इसका असर बहुत ज़्यादा होता है।",
        "75 ke baad iska asar bahut zyada hota hai.",
    ),
}
ALL_CLEAR = (
    "Nothing serious today; normal winter care is enough.",
    "आज कोई बड़ा खतरा नहीं; सामान्य सर्दी की सावधानी काफी है।",
    "Aaj koi bada khatra nahi; normal sardi ki saavdhani kaafi hai.",
)

_cache: dict[tuple, list[str]] = {}  # shortcut: in-process cache; AdviceCache table (spec R-05) not created yet.


def template_advice(why: list[str], lang: str) -> list[str]:
    i = LANGS.index(lang) if lang in LANGS else 0
    out = []
    for code in why:
        kind, _, rest = code.partition(":")
        if kind == "hazard" and rest in HAZARD:
            out.append(HAZARD[rest][i])
        elif kind == "trait":
            trait = rest.rsplit(":", 1)[0]
            if trait in TRAIT and TRAIT[trait][i] not in out:
                out.append(TRAIT[trait][i])
    return out[:3] or [ALL_CLEAR[i]]


def advice(member: dict, lang: str, llm: LLMPort | None) -> tuple[list[str], str]:
    """(sentences, source) for one MemberRisk. source is "bedrock" or "templates"."""
    fallback = template_advice(member["why"], lang)
    if llm is None:
        return fallback, "templates"
    key = (tuple(member["why"]), member["now"]["level"], lang)
    if key in _cache:
        return _cache[key], "bedrock"
    facts = {"level": member["now"]["level"], "reasons": fallback, "actions": [a["text"] for a in member["actions"]]}
    system = (
        f"You explain today's winter health risk to an Indian family. Reply in {LANG_NAME.get(lang, 'English')}, "
        "2 short sentences, one per line, under 40 words total. Use only the facts given. "
        "No diagnosis and no medicine names or doses."
    )
    try:
        out = llm.converse(system, [{"role": "user", "content": [{"text": json.dumps(facts, ensure_ascii=False)}]}], [])
        text = "".join(b.get("text", "") for b in out["output"]["message"]["content"])
        lines = [ln.strip(" -•") for ln in text.splitlines() if ln.strip(" -•")][:3]
    except Exception:  # Bedrock outage or throttling: templates keep the screen useful
        return fallback, "templates"
    if not lines:
        return fallback, "templates"
    _cache[key] = lines
    return lines, "bedrock"
