"""Bedrock Converse (Claude) and Polly. boto3 lives only here.

# shortcut: untested on AWS, verify after first deploy (model access, inference profile id, Kajal voice in us-east-1).
"""
import base64
from functools import cache

import boto3

from aarohan_core.config import settings


@cache
def _client(service: str):
    return boto3.client(service, region_name=settings()["AWS_REGION"])


class BedrockLLM:
    def converse(self, system: str, messages: list[dict], tools: list[dict]) -> dict:
        kwargs = {"modelId": settings()["BEDROCK_MODEL_ID"], "system": [{"text": system}], "messages": messages,
                  "inferenceConfig": {"maxTokens": 600}}
        if tools:
            kwargs["toolConfig"] = {"tools": [{"toolSpec": t} for t in tools]}
        return _client("bedrock-runtime").converse(**kwargs)


def synthesize(text: str, lang: str) -> str:
    """Polly neural Kajal speaks Hindi and Indian English. Returned inline as a data: URL.

    # shortcut: inline base64 instead of S3 + presigned URL (spec S-08); replies are <=80 words so this stays small.
    """
    out = _client("polly").synthesize_speech(Text=text[:1500], OutputFormat="mp3", VoiceId="Kajal", Engine="neural",
                                             LanguageCode="hi-IN" if lang in ("hi", "hinglish") else "en-IN")
    return "data:audio/mpeg;base64," + base64.b64encode(out["AudioStream"].read()).decode()
