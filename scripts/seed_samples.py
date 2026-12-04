"""Upload every PDF in samples/ through the web app's real upload flow (presign -> S3 POST -> process).

    python3 scripts/seed_samples.py [--base http://localhost:3000] [--dir samples]

Standard library only.
"""
import argparse
import json
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path


def call(method: str, url: str, data: bytes | None = None, headers: dict | None = None) -> tuple[int, bytes]:
    req = urllib.request.Request(url, data=data, method=method, headers=headers or {})
    try:
        with urllib.request.urlopen(req) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()


def upload(base: str, path: Path) -> str:
    body = path.read_bytes()
    st, out = call("POST", f"{base}/api/uploads",
                   json.dumps({"filename": path.name, "size": len(body), "contentType": "application/pdf"}).encode(),
                   {"Content-Type": "application/json"})
    if st != 201:
        raise RuntimeError(f"{path.name}: presign failed {st} {out[:200]!r}")
    created = json.loads(out)

    boundary = uuid.uuid4().hex
    form = b"".join(
        f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode()
        for k, v in created["upload"]["fields"].items()
    )
    form += (f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="{path.name}"\r\n'
             "Content-Type: application/pdf\r\n\r\n").encode() + body + f"\r\n--{boundary}--\r\n".encode()
    st, out = call("POST", created["upload"]["url"], form, {"Content-Type": f"multipart/form-data; boundary={boundary}"})
    if st not in (200, 204):
        raise RuntimeError(f"{path.name}: S3 upload failed {st} {out[:200]!r}")

    st, out = call("POST", f"{base}/api/documents/{created['id']}/process")
    if st >= 300:
        raise RuntimeError(f"{path.name}: process failed {st} {out[:200]!r}")
    return created["id"]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://localhost:3000")
    ap.add_argument("--dir", type=Path, default=Path(__file__).resolve().parents[1] / "samples")
    args = ap.parse_args()

    files = sorted(args.dir.glob("*.pdf"))
    ids = {upload(args.base, f): f.name for f in files}
    print(f"uploaded {len(ids)} files; waiting for processing…")
    for _ in range(120):
        statuses = {json.loads(call("GET", f"{args.base}/api/documents/{i}")[1])["status"] for i in ids}
        if statuses <= {"processed", "failed"}:
            break
        time.sleep(1)
    print("done:", ", ".join(sorted(statuses)))


if __name__ == "__main__":
    main()
