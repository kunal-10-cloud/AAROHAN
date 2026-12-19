"""Runtime settings. One env var, SARDI_PROFILE, picks local | hybrid | aws; any value can be overridden."""
import os
from functools import cache

PROFILE_DEFAULTS = {
    "local": {"DYNAMODB_ENDPOINT": "http://localhost:8000", "AUTH_MODE": "dev", "LLM_BACKEND": "templates",
              "EVENT_BUS": "inprocess", "NOTIFY_CHANNELS": "log"},
    "hybrid": {"DYNAMODB_ENDPOINT": "http://localhost:8000", "AUTH_MODE": "dev", "LLM_BACKEND": "bedrock",
               "EVENT_BUS": "inprocess", "NOTIFY_CHANNELS": "log"},
    "aws": {"DYNAMODB_ENDPOINT": "", "AUTH_MODE": "cognito", "LLM_BACKEND": "bedrock",
            "EVENT_BUS": "eventbridge", "NOTIFY_CHANNELS": "push,email"},
}


@cache
def settings() -> dict[str, str]:
    profile = os.environ.get("SARDI_PROFILE", "local")
    if profile not in PROFILE_DEFAULTS:
        raise ValueError(f"SARDI_PROFILE must be one of {list(PROFILE_DEFAULTS)}, got {profile!r}")
    merged = {"PROFILE": profile, "AWS_REGION": "us-east-1", "TABLE_PREFIX": "aarohan-dev-"}
    merged |= PROFILE_DEFAULTS[profile]
    for key in list(merged):
        if f"SARDI_{key}" in os.environ:
            merged[key] = os.environ[f"SARDI_{key}"]
    return merged
