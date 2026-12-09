"""
User Authentication Module for DuplicateZero – Smart Photo Cleaner & Storage Optimizer.

Provides user-level login and account creation separate from the admin (system
administrator) flow in backend/admin_auth.py. Uses PBKDF2-HMAC-SHA256 password
hashing (no plaintext passwords stored) and HMAC-SHA256 signed session tokens
with server-side revocation. Credentials live in environment variables or a
gitignored backend/.user_credentials.json file.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, Field

CREDENTIALS_PATH = Path(__file__).resolve().parent / ".user_credentials.json"
PBKDF2_ALGORITHM = "sha256"
PBKDF2_ITERATIONS = 310_000
SESSION_TTL_STANDARD = 24 * 60 * 60  # 1 day
SESSION_TTL_REMEMBER = 7 * 24 * 60 * 60  # 7 days


def hash_password(
    password: str,
    salt: bytes | None = None,
    iterations: int = PBKDF2_ITERATIONS,
) -> str:
    """Hash a password with PBKDF2-HMAC-SHA256 and a random 16-byte salt."""
    if not password:
        raise ValueError("Password cannot be empty.")
    salt_bytes = salt if salt is not None else secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac(
        PBKDF2_ALGORITHM,
        password.encode("utf-8"),
        salt_bytes,
        iterations,
    )
    salt_b64 = base64.b64encode(salt_bytes).decode("ascii")
    hash_b64 = base64.b64encode(digest).decode("ascii")
    return f"pbkdf2_{PBKDF2_ALGORITHM}${iterations}${salt_b64}${hash_b64}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Verify plaintext password against stored PBKDF2 hash in constant time."""
    if not password or not stored_hash:
        return False
    try:
        scheme, iter_str, salt_b64, expected_b64 = stored_hash.split("$", 3)
        if scheme != f"pbkdf2_{PBKDF2_ALGORITHM}":
            return False
        iterations = int(iter_str)
        salt_bytes = base64.b64decode(salt_b64.encode("ascii"))
        expected_bytes = base64.b64decode(expected_b64.encode("ascii"))
    except (ValueError, TypeError):
        return False

    derived = hashlib.pbkdf2_hmac(
        PBKDF2_ALGORITHM,
        password.encode("utf-8"),
        salt_bytes,
        iterations,
    )
    return hmac.compare_digest(derived, expected_bytes)


def load_user_credentials() -> dict[str, str]:
    """Load user credentials from environment variables or
    gitignored backend/.user_credentials.json."""
    env_email = os.getenv("DZ_USER_EMAIL")
    env_hash = os.getenv("DZ_USER_PASSWORD_HASH")
    env_key = os.getenv("DZ_USER_SIGNING_KEY")
    if env_email and env_hash and env_key:
        return {
            "email": env_email.strip().lower(),
            "username": os.getenv("DZ_USER_USERNAME", "user").strip().lower(),
            "name": os.getenv("DZ_USER_NAME", "DuplicateZero User"),
            "role": os.getenv("DZ_USER_ROLE", "Photo Library User"),
            "password_hash": env_hash.strip(),
            "session_signing_key": env_key.strip(),
        }

    if not CREDENTIALS_PATH.exists():
        raise HTTPException(
            status_code=500,
            detail="User credentials not configured (backend/.user_credentials.json).",
        )

    data = json.loads(CREDENTIALS_PATH.read_text(encoding="utf-8"))
    return {
        "email": str(data["email"]).strip().lower(),
        "username": str(data.get("username", "user")).strip().lower(),
        "name": str(data.get("name", "DuplicateZero User")),
        "role": str(data.get("role", "Photo Library User")),
        "password_hash": str(data["password_hash"]),
        "session_signing_key": str(data["session_signing_key"]),
    }


def _extract_bearer(authorization: str | None, x_user_token: str | None) -> str | None:
    if x_user_token and x_user_token.strip():
        return x_user_token.strip()
    if authorization and authorization.strip():
        raw = authorization.strip()
        return raw[7:].strip() if raw.lower().startswith("bearer ") else raw
    return None


def create_session_token(email: str, remember_me: bool, signing_key: str) -> tuple[str, int]:
    """Generate a signed HMAC-SHA256 user session token."""
    ttl = SESSION_TTL_REMEMBER if remember_me else SESSION_TTL_STANDARD
    exp = int(time.time()) + ttl
    jti = secrets.token_hex(12)
    payload = f"{email.strip().lower()}|{exp}|{jti}|{'1' if remember_me else '0'}"
    sig = hmac.new(
        signing_key.encode("utf-8"), payload.encode("utf-8"), hashlib.sha256
    ).hexdigest()
    raw = f"{payload}|{sig}".encode("utf-8")
    return base64.urlsafe_b64encode(raw).decode("ascii"), exp


def verify_session_token(token: str, revoked_tokens: set[str]) -> dict[str, Any] | None:
    """Validate signature, expiration, and server revocation list."""
    if not token or token in revoked_tokens:
        return None
    try:
        creds = load_user_credentials()
        decoded = base64.urlsafe_b64decode(token.encode("ascii")).decode("utf-8")
        email, exp_str, jti, rem_flag, sig = decoded.rsplit("|", 4)
        exp = int(exp_str)
    except Exception:
        return None

    if time.time() > exp or not hmac.compare_digest(email, creds["email"]):
        return None

    payload = f"{email}|{exp_str}|{jti}|{rem_flag}"
    expected_sig = hmac.new(
        creds["session_signing_key"].encode("utf-8"), payload.encode("utf-8"), hashlib.sha256
    ).hexdigest()
    if not hmac.compare_digest(sig, expected_sig):
        return None

    return {
        "email": creds["email"],
        "username": creds["username"],
        "name": creds["name"],
        "role": creds["role"],
        "remember_me": rem_flag == "1",
        "expires_at": datetime.fromtimestamp(exp, tz=timezone.utc).isoformat(),
    }


class UserLoginRequest(BaseModel):
    email: str = Field(min_length=1, max_length=200)
    password: str = Field(min_length=1, max_length=256)
    remember_me: bool = False


class UserRegisterRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: str = Field(min_length=3, max_length=200)
    password: str = Field(min_length=8, max_length=256)


class UserToggleRequest(BaseModel):
    email: str = Field(min_length=3, max_length=200)


def create_user_router() -> APIRouter:
    """Create the User Login + Account Creation router."""
    router = APIRouter(prefix="/api/user", tags=["user"])
    revoked_tokens: set[str] = set()
    user_directory: list[dict[str, str]] = []
    activity_log: list[dict[str, str]] = []

    def _ensure_seeded_user() -> None:
        if user_directory:
            return
        try:
            creds = load_user_credentials()
            user_directory.append(
                {
                    "name": creds["name"],
                    "email": creds["email"],
                    "username": creds["username"],
                    "role": creds["role"],
                    "status": "Active",
                    "added_at": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
                }
            )
        except HTTPException:
            pass

    def _log_event(actor: str, action: str, details: str) -> None:
        activity_log.insert(
            0,
            {
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "actor": actor,
                "action": action,
                "details": details,
            },
        )
        del activity_log[50:]

    def _require_user(
        authorization: str | None, x_user_token: str | None
    ) -> tuple[str, dict[str, Any]]:
        token = _extract_bearer(authorization, x_user_token)
        profile = verify_session_token(token or "", revoked_tokens)
        if not profile or not token:
            raise HTTPException(status_code=401, detail="User authentication required.")
        return token, profile

    @router.post("/register")
    def register_user(request: UserRegisterRequest) -> dict[str, Any]:
        """Create a new user account."""
        _ensure_seeded_user()
        clean_email = request.email.strip().lower()
        # Allow new users to register freely; only block if exact email is already active in directory
        if any(u["email"] == clean_email for u in user_directory if u.get("status") == "Active"):
            raise HTTPException(status_code=400, detail="User email already registered.")

        user_directory.append(
            {
                "name": request.name.strip(),
                "email": clean_email,
                "username": clean_email.split("@")[0],
                "role": request.role if hasattr(request, "role") else "Photo Library User",
                "status": "Active",
                "added_at": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
            }
        )
        _log_event(clean_email, "Account Created", "New user account registered.")
        return {
            "registered": True,
            "email": clean_email,
            "user": {
                "name": request.name.strip(),
                "email": clean_email,
                "username": clean_email.split("@")[0],
            },
        }

    @router.post("/login")
    def user_login(request: UserLoginRequest) -> dict[str, Any]:
        creds = load_user_credentials()
        normalized = request.email.strip().lower()
        id_ok = hmac.compare_digest(normalized, creds["email"]) or hmac.compare_digest(
            normalized, creds["username"]
        )
        pass_ok = verify_password(request.password, creds["password_hash"])
        if not (id_ok and pass_ok):
            _log_event(normalized or "unknown", "Failed Login", "Invalid user credentials.")
            raise HTTPException(
                status_code=401,
                detail="Invalid Email/Username or Password. Please verify your credentials.",
            )

        token, exp = create_session_token(
            email=creds["email"],
            remember_me=request.remember_me,
            signing_key=creds["session_signing_key"],
        )
        _log_event(creds["email"], "User Login", "Signed in successfully.")
        return {
            "authenticated": True,
            "token": token,
            "expires_at": datetime.fromtimestamp(exp, tz=timezone.utc).isoformat(),
            "remember_me": request.remember_me,
            "user": {
                "email": creds["email"],
                "username": creds["username"],
                "name": creds["name"],
                "role": creds["role"],
            },
        }

    @router.get("/me")
    def user_me(
        authorization: str | None = Header(default=None),
        x_user_token: str | None = Header(default=None),
    ) -> dict[str, Any]:
        _, profile = _require_user(authorization, x_user_token)
        return {"authenticated": True, "user": profile}

    @router.post("/logout")
    def user_logout(
        authorization: str | None = Header(default=None),
        x_user_token: str | None = Header(default=None),
    ) -> dict[str, Any]:
        token = _extract_bearer(authorization, x_user_token)
        if token:
            profile = verify_session_token(token, revoked_tokens)
            if profile:
                _log_event(profile["email"], "User Logout", "Signed out cleanly.")
            revoked_tokens.add(token)
        return {"authenticated": False, "status": "logged_out"}

    @router.post("/users/toggle")
    def toggle_user(
        request: UserToggleRequest,
        authorization: str | None = Header(default=None),
        x_user_token: str | None = Header(default=None),
    ) -> dict[str, Any]:
        _, profile = _require_user(authorization, x_user_token)
        _ensure_seeded_user()
        target = request.email.strip().lower()
        for u in user_directory:
            if u["email"] == target and target != profile["email"]:
                u["status"] = "Disabled" if u["status"] == "Active" else "Active"
                _log_event(profile["email"], "Update User", f"Set {target} to {u['status']}.")
                break
        return {"users": user_directory}

    return router
