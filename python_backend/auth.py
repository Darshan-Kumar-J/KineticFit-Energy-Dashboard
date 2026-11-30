from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
import time
from typing import Any

SESSION_SECRET = os.environ.get("SESSION_SECRET") or secrets.token_hex(32)
TOKEN_TTL_MS = 12 * 60 * 60 * 1000


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + padding)


def hash_passcode(passcode: str) -> str:
    salt = secrets.token_hex(16)
    derived = hashlib.scrypt(
        passcode.encode("utf-8"),
        salt=salt.encode("utf-8"),
        n=16384,
        r=8,
        p=1,
        dklen=64,
    ).hex()
    return f"{salt}:{derived}"


def verify_passcode_hash(passcode: str, stored_hash: str) -> bool:
    parts = stored_hash.split(":")
    if len(parts) != 2:
        return False
    salt, key_hex = parts
    try:
        expected = bytes.fromhex(key_hex)
    except ValueError:
        return False
    actual = hashlib.scrypt(
        passcode.encode("utf-8"),
        salt=salt.encode("utf-8"),
        n=16384,
        r=8,
        p=1,
        dklen=64,
    )
    if len(expected) != len(actual):
        return False
    return hmac.compare_digest(expected, actual)


def verify_admin_passcode(input_passcode: str, claimed_hash: str | None) -> bool:
    env_passcode = (os.environ.get("ADMIN_PASSCODE") or "").strip()
    if env_passcode:
        return hmac.compare_digest(input_passcode.encode("utf-8"), env_passcode.encode("utf-8"))
    if not claimed_hash:
        return False
    return verify_passcode_hash(input_passcode, claimed_hash)


def sign_admin_token(subject: str = "facility-admin") -> str:
    payload = {
        "sub": subject,
        "role": "admin",
        "exp": int(time.time() * 1000) + TOKEN_TTL_MS,
    }
    encoded = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    sig = _b64url_encode(
        hmac.new(SESSION_SECRET.encode("utf-8"), encoded.encode("utf-8"), hashlib.sha256).digest()
    )
    return f"{encoded}.{sig}"


def verify_admin_token(token: str) -> dict[str, Any] | None:
    parts = token.split(".")
    if len(parts) != 2:
        return None
    encoded, sig = parts
    expected_sig = _b64url_encode(
        hmac.new(SESSION_SECRET.encode("utf-8"), encoded.encode("utf-8"), hashlib.sha256).digest()
    )
    if not hmac.compare_digest(sig.encode("utf-8"), expected_sig.encode("utf-8")):
        return None
    try:
        decoded = json.loads(_b64url_decode(encoded).decode("utf-8"))
    except (ValueError, UnicodeDecodeError):
        return None
    if (
        not isinstance(decoded, dict)
        or decoded.get("role") != "admin"
        or not isinstance(decoded.get("exp"), (int, float))
    ):
        return None
    if int(time.time() * 1000) > int(decoded["exp"]):
        return None
    return decoded


def extract_bearer_token(auth_header: str | None) -> str:
    if not auth_header or not auth_header.startswith("Bearer "):
        return ""
    return auth_header[len("Bearer ") :].strip()
