"""Medical documents a family keeps per member (reports, prescriptions). Stored for their records; never read by Saathi.
shortcut: files live in DynamoDB as base64 (<= 290 KB raw, about 387 KB stored, under the 400 KB item limit; photos
are shrunk in the browser); move to S3 with presigned URLs if families need bigger files."""
import base64
import binascii

from aarohan_core.validate import only, string

MAX_BYTES = 290_000
MAX_PER_MEMBER = 10
MAGIC = {"application/pdf": b"%PDF", "image/jpeg": b"\xff\xd8\xff", "image/png": b"\x89PNG"}
FIELDS = {"memberId", "name", "contentType", "data"}


def check_document(data: dict) -> tuple[dict, str]:
    """-> (metadata, base64 file). The file must really be the PDF/JPEG/PNG it claims to be."""
    only(data, FIELDS, FIELDS)
    string(data["memberId"], "memberId", 40, 1)
    string(data["name"], "name", 100, 1)
    if data["contentType"] not in MAGIC:
        raise ValueError(f"contentType must be one of {sorted(MAGIC)}")
    if not isinstance(data["data"], str) or len(data["data"]) > MAX_BYTES * 4 // 3 + 4:
        raise ValueError(f"file must be at most {MAX_BYTES // 1000} KB")
    try:
        raw = base64.b64decode(data["data"], validate=True)
    except (binascii.Error, ValueError) as e:
        raise ValueError("data must be base64") from e
    if not raw or len(raw) > MAX_BYTES:
        raise ValueError(f"file must be 1 byte to {MAX_BYTES // 1000} KB")
    if not raw.startswith(MAGIC[data["contentType"]]):
        raise ValueError(f"file is not a {data['contentType']}")
    return {"memberId": data["memberId"], "name": data["name"].strip(), "contentType": data["contentType"],
            "size": len(raw)}, data["data"]


def document_view(meta: dict) -> dict:
    return {k: meta[k] for k in ("documentId", "memberId", "name", "contentType", "size", "uploadedAt")}
