"""Assemble one claimed AJAM recording from private stdin. Print only its local path."""
import hashlib
import json
import re
import shutil
import sys
import tempfile
import uuid
from pathlib import Path
from urllib.parse import urlsplit, unquote, parse_qs
from urllib.request import HTTPRedirectHandler, build_opener

BLOCK = 4194304


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def collect(row, fetch):
    key = str(uuid.UUID(row["id"]))
    size = int(row["bytes"])
    filename = row["filename"]
    if not re.fullmatch(r'\d{2}\.\d{2}\.\d{2} [^/\\\x00-\x1f:*?"<>|]{1,100} lesson(?: [2-9]| [1-9][0-9]{1,2})?\.(m4a|webm|ogg)', filename):
        raise ValueError()
    if size <= 0 or (size + BLOCK - 1) // BLOCK != len(row["links"]):
        raise ValueError()
    folder = Path(tempfile.mkdtemp(prefix="ajam-"))
    dest = folder / filename
    digest = hashlib.sha256()
    try:
        with dest.open("xb") as out:
            for i, link in enumerate(row["links"]):
                url = urlsplit(link)
                path = f"/storage/v1/object/sign/lesson-audio/{key}/{i:06d}"
                if (url.scheme != "https" or url.netloc != "ydsutnvcanbikfcirtft.supabase.co"
                        or unquote(url.path) != path or not parse_qs(url.query).get("token")):
                    raise ValueError()
                with fetch(link, timeout=120) as response:
                    part = response.read(BLOCK + 1)
                if len(part) != min(BLOCK, size - BLOCK * i):
                    raise ValueError()
                digest.update(hashlib.sha256(part).digest())
                out.write(part)
        if digest.hexdigest() != row["content_hash"]:
            raise ValueError()
        return dest
    except BaseException:
        shutil.rmtree(folder)
        raise


if __name__ == "__main__":
    try:
        print(collect(json.load(sys.stdin), build_opener(NoRedirect()).open))
    except Exception:
        sys.exit("Transfer halted. Check metadata, link validity and recording integrity.")
