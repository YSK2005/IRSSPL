from __future__ import annotations

import importlib
import os
from pathlib import Path
from typing import Any

from app.core.config import get_settings

_DEFAULT_STORE_DIR = Path(__file__).resolve().parents[2] / "_object_store"
_CUSTOM_S3_CLIENT: Any | None = None


def set_s3_client(client: Any | None) -> None:
    """Inject a custom/mock S3 client for tests, or None to clear."""
    global _CUSTOM_S3_CLIENT
    _CUSTOM_S3_CLIENT = client


def get_local_object_store_dir() -> Path:
    configured = os.getenv("IRSSPL_OBJECT_STORE_DIR")
    target = Path(configured) if configured else _DEFAULT_STORE_DIR
    target.mkdir(parents=True, exist_ok=True)
    return target


def _resolve_s3_client() -> tuple[Any | None, str]:
    settings = get_settings()
    bucket = (settings.s3_bucket or "").strip()
    if not bucket:
        return None, ""
    if _CUSTOM_S3_CLIENT is not None:
        return _CUSTOM_S3_CLIENT, bucket
    try:
        boto3 = importlib.import_module("boto3")
        kwargs: dict[str, Any] = {}
        if settings.s3_endpoint_url:
            kwargs["endpoint_url"] = settings.s3_endpoint_url
        if settings.s3_access_key and settings.s3_secret_key:
            kwargs["aws_access_key_id"] = settings.s3_access_key
            kwargs["aws_secret_access_key"] = settings.s3_secret_key
        return boto3.client("s3", **kwargs), bucket
    except Exception:
        return None, ""


def active_storage_backend() -> str:
    client, bucket = _resolve_s3_client()
    return "s3" if (client is not None and bucket) else "local_volume"


def put_object(storage_key: str, data: bytes, *, content_type: str) -> str:
    s3_client, bucket = _resolve_s3_client()
    if s3_client is not None and bucket:
        s3_client.put_object(
            Bucket=bucket,
            Key=storage_key,
            Body=data,
            ContentType=content_type,
        )
        return "s3"

    target_path = get_local_object_store_dir() / storage_key
    target_path.parent.mkdir(parents=True, exist_ok=True)
    target_path.write_bytes(data)
    return "local_volume"


def get_object(storage_key: str) -> bytes | None:
    s3_client, bucket = _resolve_s3_client()
    if s3_client is not None and bucket:
        try:
            obj = s3_client.get_object(Bucket=bucket, Key=storage_key)
            body = obj["Body"].read()
            return bytes(body)
        except Exception:
            return None

    file_path = get_local_object_store_dir() / storage_key
    if not file_path.exists():
        return None
    return file_path.read_bytes()
