"""Runtime settings. One env var, SARDI_PROFILE, picks local | hybrid | aws; any value can be overridden."""
import os
from functools import cache

PROFILE_DEFAULTS = {
    "local": {"DYNAMODB_ENDPOINT": "http://localhost:8000", "AUTH_MODE": "dev", "LLM_BACKEND": "templates",
              "EVENT_BUS": "inprocess", "NOTIFY_CHANNELS": "log", "TTS_BACKEND": "browser"},
    "hybrid": {"DYNAMODB_ENDPOINT": "http://localhost:8000", "AUTH_MODE": "dev", "LLM_BACKEND": "bedrock",
               "EVENT_BUS": "inprocess", "NOTIFY_CHANNELS": "log", "TTS_BACKEND": "polly"},
    "aws": {"DYNAMODB_ENDPOINT": "", "AUTH_MODE": "cognito", "LLM_BACKEND": "bedrock",
            "EVENT_BUS": "eventbridge", "NOTIFY_CHANNELS": "push,email", "TTS_BACKEND": "polly"},
}


@cache
def settings() -> dict[str, str]:
    profile = os.environ.get("SARDI_PROFILE", "local")
    if profile not in PROFILE_DEFAULTS:
        raise ValueError(f"SARDI_PROFILE must be one of {list(PROFILE_DEFAULTS)}, got {profile!r}")
    # Lambda sets AWS_REGION to the region it runs in; clients (DynamoDB, EventBridge, SES, Bedrock) must use it.
    merged = {"PROFILE": profile, "AWS_REGION": os.environ.get("AWS_REGION", "ap-south-1"), "TABLE_PREFIX": "aarohan-dev-",
              # India geo inference profile (ap-south-1 has Haiku 4.5 only through a profile); verify after first deploy
              "BEDROCK_MODEL_ID": "in.anthropic.claude-haiku-4-5-20251001-v1:0",
              # medical uploads: S3 when UPLOAD_BUCKET is set (AWS), else this folder (outside the repo, never committed)
              "UPLOAD_BUCKET": "", "UPLOAD_DIR": "~/.aarohan/uploads"}
    merged |= PROFILE_DEFAULTS[profile]
    for key in list(merged):
        if f"SARDI_{key}" in os.environ:
            merged[key] = os.environ[f"SARDI_{key}"]
    return merged
