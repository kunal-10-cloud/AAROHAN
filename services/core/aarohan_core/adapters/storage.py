"""File storage for medical uploads: private S3 bucket on AWS, a local folder otherwise. boto3 lives only here."""
from pathlib import Path

from aarohan_core.config import settings


def _s3():
    import boto3
    return boto3.client("s3", region_name=settings()["AWS_REGION"])


def _local(key: str) -> Path:
    return Path(settings()["UPLOAD_DIR"]).expanduser() / key


def save(key: str, data: bytes, content_type: str) -> None:
    if bucket := settings()["UPLOAD_BUCKET"]:
        _s3().put_object(Bucket=bucket, Key=key, Body=data, ContentType=content_type, ServerSideEncryption="AES256")
        return
    path = _local(key)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)


def remove(key: str) -> None:
    if bucket := settings()["UPLOAD_BUCKET"]:
        _s3().delete_object(Bucket=bucket, Key=key)
    else:
        _local(key).unlink(missing_ok=True)
