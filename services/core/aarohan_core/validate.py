"""Small request validators mirroring contracts/openapi.yaml. Each raises ValueError with a readable message."""
import re

DISTRICT = re.compile(r"^[A-Z]{2}-[A-Z]{3}$")
HOSPITAL = re.compile(r"^[A-Z]{2}-[A-Z]{3}-H[0-9]{2}$")
HEATING = {"angithi", "gasGeyser", "electric", "none"}
AGE_BANDS = {"0-4", "5-17", "18-59", "60-74", "75+"}
CONDITIONS = {"asthma", "copd", "cardiac", "hypertension", "diabetes", "pregnant"}


def only(data: dict, allowed: set, required: set = frozenset()) -> None:
    if extra := set(data) - allowed:
        raise ValueError(f"unknown fields: {sorted(extra)}")
    if missing := required - set(data):
        raise ValueError(f"missing fields: {sorted(missing)}")


def string(v, field: str, max_len: int, min_len: int = 0) -> None:
    if not isinstance(v, str) or not min_len <= len(v) <= max_len:
        raise ValueError(f"{field} must be a string of {min_len}-{max_len} chars")


def count(v, field: str) -> None:
    if not isinstance(v, int) or isinstance(v, bool) or v < 0:
        raise ValueError(f"{field} must be an integer >= 0")


def number(v, field: str) -> None:
    if not isinstance(v, int | float) or isinstance(v, bool):
        raise ValueError(f"{field} must be a number")


def enum(v, field: str, values: set) -> None:
    if v not in values:
        raise ValueError(f"{field} must be one of {sorted(values)}")
