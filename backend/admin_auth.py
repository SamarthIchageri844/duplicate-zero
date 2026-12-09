"""
Admin Authentication & Dashboard Aggregation Module for DuplicateZero FastAPI Backend.

Uses PBKDF2-HMAC-SHA256 password hashing (no plaintext passwords in source code),
credentials stored in environment variables or gitignored backend/.admin_credentials.json,
and HMAC-SHA256 signed session tokens with server-side logout revocation.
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

CREDENTIALS_PATH = Path(__file__).resolve().parent / ".admin_credentials.json"
PBKDF2_ALGORITHM = "sha256"
PBKDF2_ITERATIONS = 310_000
SESSION_TTL_STANDARD = 24 * 60 * 60
SESSION_TTL_REMEMBER = 7 * 24 * 60 * 60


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


def load_admin_credentials() -> dict[str, str]:
    """Load admin credentials from environment variables or gitignored .admin_credentials.json."""
    env_email = os.getenv("DZ_ADMIN_EMAIL")
    env_hash = os.getenv("DZ_ADMIN_PASSWORD_HASH")
    env_key = os.getenv("DZ_ADMIN_SIGNING_KEY")
    if env_email and env_hash and env_key:
        return {
            "email": env_email.strip().lower(),
            "username": os.getenv("DZ_ADMIN_USERNAME", "admin").strip().lower(),
            "name": os.getenv("DZ_ADMIN_NAME", "DuplicateZero Admin"),
            "role": os.getenv("DZ_ADMIN_ROLE", "System Administrator"),
            "password_hash": env_hash.strip(),
            "session_signing_key": env_key.strip(),
        }

    if not CREDENTIALS_PATH.exists():
        raise HTTPException(
            status_code=500,
            detail="Admin credentials file not configured (backend/.admin_credentials.json).",
        )

    data = json.loads(CREDENTIALS_PATH.read_text(encoding="utf-8"))
    return {
        "email": str(data["email"]).strip().lower(),
        "username": str(data.get("username", "admin")).strip().lower(),
        "name": str(data.get("name", "DuplicateZero Admin")),
        "role": str(data.get("role", "System Administrator")),
        "password_hash": str(data["password_hash"]),
        "session_signing_key": str(data["session_signing_key"]),
    }


def _extract_bearer(authorization: str | None, x_admin_token: str | None) -> str | None:
    if x_admin_token and x_admin_token.strip():
        return x_admin_token.strip()
    if authorization and authorization.strip():
        raw = authorization.strip()
        return raw[7:].strip() if raw.lower().startswith("bearer ") else raw
    return None


def create_session_token(email: str, remember_me: bool, signing_key: str) -> tuple[str, int]:
    """Generate a signed HMAC-SHA256 admin session token."""
    ttl = SESSION_TTL_REMEMBER if remember_me else SESSION_TTL_STANDARD
    exp = int(time.time()) + ttl
    jti = secrets.token_hex(12)
    payload = f"{email.strip().lower()}|{exp}|{jti}|{'1' if remember_me else '0'}"
    sig = hmac.new(signing_key.encode("utf-8"), payload.encode("utf-8"), hashlib.sha256).hexdigest()
    raw = f"{payload}|{sig}".encode("utf-8")
    return base64.urlsafe_b64encode(raw).decode("ascii"), exp


def verify_session_token(token: str, revoked_tokens: set[str]) -> dict[str, Any] | None:
    """Validate signature, expiration, and server revocation list."""
    if not token or token in revoked_tokens:
        return None
    try:
        creds = load_admin_credentials()
        decoded = base64.urlsafe_b64decode(token.encode("ascii")).decode("utf-8")
        email, exp_str, jti, rem_flag, sig = decoded.rsplit("|", 4)
        exp = int(exp_str)
    except Exception:
        return None

    if time.time() > exp or not hmac.compare_digest(email, creds["email"]):
        return None

    payload = f"{email}|{exp_str}|{jti}|{rem_flag}"
    expected_sig = hmac.new(
        creds["session_signing_key"].encode("utf-8"),
        payload.encode("utf-8"),
        hashlib.sha256,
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


class AdminLoginRequest(BaseModel):
    email: str = Field(min_length=1, max_length=200)
    password: str = Field(min_length=1, max_length=256)
    remember_me: bool = False


class AddUserRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: str = Field(min_length=3, max_length=200)
    role: str = Field(default="Photo Reviewer", max_length=60)


class ToggleUserRequest(BaseModel):
    email: str = Field(min_length=3, max_length=200)


def create_admin_router(
    scan_sessions: dict[str, dict[str, Any]],
    build_session_payload: Callable[[dict[str, Any]], dict[str, Any]],
    format_bytes_fn: Callable[[int], str],
) -> APIRouter:
    """Create the Admin Login + real-metrics Admin Dashboard router."""
    router = APIRouter(prefix="/api/admin", tags=["admin"])
    revoked_tokens: set[str] = set()
    user_directory: list[dict[str, str]] = []
    activity_log: list[dict[str, str]] = []

    def _ensure_seeded_users() -> None:
        if user_directory:
            return
        try:
            creds = load_admin_credentials()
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

    def _require_admin(authorization: str | None, x_admin_token: str | None) -> tuple[str, dict[str, Any]]:
        token = _extract_bearer(authorization, x_admin_token)
        profile = verify_session_token(token or "", revoked_tokens)
        if not profile or not token:
            raise HTTPException(status_code=401, detail="Admin authentication required.")
        return token, profile

    @router.post("/login")
    def admin_login(request: AdminLoginRequest) -> dict[str, Any]:
        creds = load_admin_credentials()
        _ensure_seeded_users()
        normalized = request.email.strip().lower()
        id_ok = hmac.compare_digest(normalized, creds["email"]) or hmac.compare_digest(
            normalized, creds["username"]
        )
        pass_ok = verify_password(request.password, creds["password_hash"])
        if not (id_ok and pass_ok):
            _log_event(normalized or "unknown", "Failed Login", "Invalid administrator credentials.")
            raise HTTPException(
                status_code=401,
                detail="Invalid Email/Username or Password. Please verify your credentials.",
            )

        token, exp = create_session_token(
            email=creds["email"],
            remember_me=request.remember_me,
            signing_key=creds["session_signing_key"],
        )
        _log_event(creds["email"], "Admin Login", "Signed in successfully.")
        return {
            "authenticated": True,
            "token": token,
            "expires_at": datetime.fromtimestamp(exp, tz=timezone.utc).isoformat(),
            "remember_me": request.remember_me,
            "admin": {
                "email": creds["email"],
                "username": creds["username"],
                "name": creds["name"],
                "role": creds["role"],
            },
        }

    @router.get("/me")
    def admin_me(
        authorization: str | None = Header(default=None),
        x_admin_token: str | None = Header(default=None),
    ) -> dict[str, Any]:
        _, profile = _require_admin(authorization, x_admin_token)
        return {"authenticated": True, "admin": profile}

    @router.post("/logout")
    def admin_logout(
        authorization: str | None = Header(default=None),
        x_admin_token: str | None = Header(default=None),
    ) -> dict[str, Any]:
        token = _extract_bearer(authorization, x_admin_token)
        if token:
            profile = verify_session_token(token, revoked_tokens)
            if profile:
                _log_event(profile["email"], "Admin Logout", "Signed out cleanly.")
            revoked_tokens.add(token)
        return {"authenticated": False, "status": "logged_out"}

    @router.post("/users")
    def add_user(
        request: AddUserRequest,
        authorization: str | None = Header(default=None),
        x_admin_token: str | None = Header(default=None),
    ) -> dict[str, Any]:
        _, profile = _require_admin(authorization, x_admin_token)
        _ensure_seeded_users()
        clean_email = request.email.strip().lower()
        if any(u["email"] == clean_email for u in user_directory):
            raise HTTPException(status_code=400, detail="User email already exists.")
        user_directory.append(
            {
                "name": request.name.strip(),
                "email": clean_email,
                "username": clean_email.split("@")[0],
                "role": request.role.strip(),
                "status": "Active",
                "added_at": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
            }
        )
        _log_event(profile["email"], "Add User", f"Added {request.name.strip()} ({clean_email}).")
        return {"users": user_directory}

    @router.post("/users/toggle")
    def toggle_user(
        request: ToggleUserRequest,
        authorization: str | None = Header(default=None),
        x_admin_token: str | None = Header(default=None),
    ) -> dict[str, Any]:
        _, profile = _require_admin(authorization, x_admin_token)
        _ensure_seeded_users()
        target = request.email.strip().lower()
        for u in user_directory:
            if u["email"] == target and target != profile["email"]:
                u["status"] = "Disabled" if u["status"] == "Active" else "Active"
                _log_event(profile["email"], "Update User", f"Set {target} to {u['status']}.")
                break
        return {"users": user_directory}

    @router.get("/dashboard")
    def admin_dashboard(
        authorization: str | None = Header(default=None),
        x_admin_token: str | None = Header(default=None),
    ) -> dict[str, Any]:
        _, profile = _require_admin(authorization, x_admin_token)
        _ensure_seeded_users()

        ordered_sessions = sorted(
            scan_sessions.values(),
            key=lambda s: s.get("created_at", ""),
            reverse=True,
        )

        total_images_scanned = 0
        total_exact_duplicates = 0
        total_near_duplicates = 0
        total_blurry_images = 0
        total_clear_images = 0
        potential_recoverable_bytes = 0
        total_space_freed_bytes = 0
        source_totals = {"laptop": 0, "android": 0, "iphone": 0}
        recent_activity: list[dict[str, Any]] = []

        for sess in ordered_sessions:
            payload = build_session_payload(sess)
            st = payload["stats"]
            total_images_scanned += st["initial_total_photos"]
            total_exact_duplicates += st["exact_duplicates_found"]
            total_near_duplicates += st["near_duplicates_found"]
            total_blurry_images += st["blurry_photos"]
            total_clear_images += st["clear_photos"]
            potential_recoverable_bytes += st["potential_savings_bytes"]
            total_space_freed_bytes += st["space_freed_bytes"]

            init_src = st.get("initial_source_counts", {})
            source_totals["laptop"] += init_src.get("laptop", 0)
            source_totals["android"] += init_src.get("android", 0)
            source_totals["iphone"] += init_src.get("iphone", 0)

            recent_activity.append(
                {
                    "session_id": payload["session_id"],
                    "created_at": payload["created_at"],
                    "source": payload.get("source", "upload"),
                    "total_photos": st["initial_total_photos"],
                    "exact_duplicates": st["exact_duplicates_found"],
                    "near_duplicates": st["near_duplicates_found"],
                    "blurry_photos": st["blurry_photos"],
                    "potential_savings_formatted": st["potential_savings_formatted"],
                    "space_freed_formatted": st["space_freed_formatted"],
                    "source_counts": init_src,
                }
            )

        return {
            "admin": profile,
            "summary": {
                "total_registered_users": len(user_directory),
                "sessions_count": len(ordered_sessions),
                "total_images_scanned": total_images_scanned,
                "total_exact_duplicates": total_exact_duplicates,
                "total_near_duplicates": total_near_duplicates,
                "total_duplicates_detected": total_exact_duplicates + total_near_duplicates,
                "total_blurry_images": total_blurry_images,
                "total_clear_images": total_clear_images,
                "potential_recoverable_bytes": potential_recoverable_bytes,
                "potential_recoverable_formatted": format_bytes_fn(potential_recoverable_bytes),
                "total_space_freed_bytes": total_space_freed_bytes,
                "total_space_freed_formatted": format_bytes_fn(total_space_freed_bytes),
                "source_totals": source_totals,
            },
            "users": user_directory,
            "user_activities": activity_log[:15],
            "recent_activity": recent_activity[:15],
        }

    return router
