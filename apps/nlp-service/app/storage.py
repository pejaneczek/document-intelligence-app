from functools import lru_cache
from pathlib import Path

import boto3
from botocore.config import Config

from app.config import get_settings


@lru_cache
def s3_client():
    s = get_settings()
    return boto3.client(
        "s3",
        region_name=s.aws_region,
        endpoint_url=s.s3_endpoint_url or None,
        config=Config(s3={"addressing_style": "path"} if s.s3_endpoint_url else {}),
    )


class FileTooLargeError(ValueError):
    pass


def download(key: str, dest: Path) -> None:
    s = get_settings()
    client = s3_client()
    size = client.head_object(Bucket=s.s3_bucket, Key=key)["ContentLength"]
    if size > s.max_upload_mb * 1024 * 1024:
        raise FileTooLargeError(f"File is {size / 1e6:.1f} MB; limit is {s.max_upload_mb} MB")
    client.download_file(s.s3_bucket, key, str(dest))
