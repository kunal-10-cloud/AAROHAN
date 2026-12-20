"""Medical record uploads: validation, AI suggestion extraction (never applied to the member) and API shape."""
import base64
import binascii
import json
import re

from aarohan_core.validate import CONDITIONS, enum, only, string

MAX_BYTES = 5 * 1024 * 1024
TYPES = {"application/pdf": (b"%PDF-", "pdf"), "image/jpeg": (b"\xff\xd8\xff", "jpeg"),
         "image/png": (b"\x89PNG\r\n\x1a\n", "png")}
FIELDS = {"fileName", "contentType", "dataBase64"}
PROMPT = (
    "You read one Indian medical document (prescription, lab report or discharge summary). Reply with JSON only: "
    '{"conditions": [...], "evidence": [{"condition": "...", "quote": "..."}]}. '
    f"conditions may only contain these values: {sorted(CONDITIONS)}. "
    "Every condition needs at least one evidence item whose quote is copied word for word from the document "
    "(at most 160 characters). If the document does not clearly state a condition, leave it out. "
    "Do not guess, do not infer from medicines alone, and add nothing else."
)


class TooLarge(ValueError):
    pass


def check_record(data: dict) -> bytes:
    """Validate a MedicalRecordInput and return the decoded file bytes."""
    only(data, FIELDS, FIELDS)
    string(data["fileName"], "fileName", 100, 1)
    enum(data["contentType"], "contentType", set(TYPES))
    b64 = data["dataBase64"]
    if not isinstance(b64, str):
        raise ValueError("dataBase64 must be a string")
    if len(b64) > (MAX_BYTES + 2) // 3 * 4 + 4:  # refuse before decoding a huge string
        raise TooLarge("file is larger than 5 MB")
    try:
        raw = base64.b64decode(b64, validate=True)
    except (binascii.Error, ValueError) as e:
        raise ValueError("dataBase64 is not valid base64") from e
    if len(raw) > MAX_BYTES:
        raise TooLarge("file is larger than 5 MB")
    if not raw.startswith(TYPES[data["contentType"]][0]):
        raise ValueError("file content does not match contentType")
    return raw


def parse_suggestions(text: str) -> dict:
    """Model reply -> {conditions, evidence}. Drops unknown conditions and any condition without a usable quote."""
    m = re.search(r"\{.*\}", text, re.S)
    if not m:
        raise ValueError("no JSON in model reply")
    out = json.loads(m.group(0))
    evidence = [{"condition": e["condition"], "quote": e["quote"].strip()} for e in out.get("evidence", [])
                if isinstance(e, dict) and e.get("condition") in CONDITIONS and isinstance(e.get("quote"), str)
                and 0 < len(e["quote"].strip()) <= 160]
    quoted = {e["condition"] for e in evidence}
    conditions = [c for c in dict.fromkeys(out.get("conditions", [])) if c in quoted]
    return {"conditions": conditions, "evidence": [e for e in evidence if e["condition"] in conditions]}


def extract(llm, raw: bytes, content_type: str) -> tuple[str, dict | None]:
    """(status, suggestions). No model -> stored; model or parse failure -> unreadable.
    # shortcut: quotes are checked for shape only; verifying them verbatim needs PDF text extraction (no PDF library here)
    and is impossible for images. The family confirms every condition anyway."""
    if llm is None:
        return "stored", None
    fmt = TYPES[content_type][1]
    block = ({"document": {"format": "pdf", "name": "record", "source": {"bytes": raw}}} if fmt == "pdf"
             else {"image": {"format": fmt, "source": {"bytes": raw}}})
    try:
        out = llm.converse(PROMPT, [{"role": "user", "content": [block, {"text": "Return the JSON now."}]}], [])
        return "readyForReview", parse_suggestions("".join(b.get("text", "") for b in out["output"]["message"]["content"]))
    except Exception:  # noqa: BLE001 - model down or unreadable reply; the file stays stored
        return "unreadable", None


def record_view(item: dict) -> dict:
    return {"recordId": item["sk"].rsplit("#", 1)[1]} | {
        k: item.get(k) for k in ("fileName", "contentType", "uploadedAt", "status", "suggestions")}
