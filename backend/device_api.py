"""
Unified Mobile Companion API Router (Android + iOS) for DuplicateZero.

Provides platform-agnostic pairing verification, pre-upload SHA-256 duplicate
prevention, and token-authenticated device coordination so both Android and iOS
clients connect to the same FastAPI AI cleaning backend.
"""

from __future__ import annotations

import secrets
from typing import Any, Callable

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, Field

import sync_db

PAIRING_CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"


def generate_pairing_code(existing_codes: set[str] | None = None, length: int = 6) -> str:
    """Generate an easy-to-type 6-character uppercase pairing code without ambiguous glyphs."""
    used = existing_codes or set()
    for _ in range(32):
        code = "".join(secrets.choice(PAIRING_CODE_ALPHABET) for _ in range(length))
        if code not in used:
            return code
    return "".join(secrets.choice(PAIRING_CODE_ALPHABET) for _ in range(length + 2))


class PairCodeVerifyRequest(BaseModel):
    pairing_code: str = Field(min_length=4, max_length=128)
    device_id: str
    device_name: str = "Mobile Device"
    device_type: str = Field(default="android", pattern="^(android|iphone)$")
    connection_mode: str = Field(default="companion_api", pattern="^(browser_only|companion_api|usb_adb)$")
    supports_remote_delete: bool = True
    permission_status: str = Field(default="granted", pattern="^(granted|denied|browser_restricted|unknown)$")


class CheckDuplicatesRequest(BaseModel):
    sha256_list: list[str] = Field(default_factory=list, max_length=2000)
    device_id: str | None = None


def verify_pairing_header_if_present(
    expected_token: str,
    authorization: str | None = None,
    x_pairing_token: str | None = None,
) -> None:
    """
    Validate bearer / X-Pairing-Token headers when provided by native mobile clients,
    preventing mismatched or forged session headers.
    """
    if x_pairing_token is not None and not secrets.compare_digest(x_pairing_token.strip(), expected_token):
        raise HTTPException(status_code=401, detail="Invalid X-Pairing-Token header.")

    if authorization is not None:
        raw = authorization.strip()
        bearer = raw[7:].strip() if raw.lower().startswith("bearer ") else raw
        if not secrets.compare_digest(bearer, expected_token):
            raise HTTPException(status_code=401, detail="Invalid Authorization pairing token.")


def create_device_api_router(
    pairing_sessions: dict[str, dict[str, Any]],
    pairing_codes: dict[str, str],
    require_active_pairing: Callable[[str], dict[str, Any]],
    serialize_pairing_status: Callable[[dict[str, Any]], dict[str, Any]],
) -> APIRouter:
    """Build the shared Android + iOS companion router bound to live pairing state."""
    router = APIRouter(tags=["mobile-companion"])

    @router.post("/api/devices/pair/verify")
    def verify_mobile_pairing(request: PairCodeVerifyRequest) -> dict[str, Any]:
        """
        Verify a 6-character pairing code (or full token) from an Android or iOS companion app,
        bind the native device identity, and return scoped upload & sync endpoints.
        """
        candidate = request.pairing_code.strip()
        resolved_token = pairing_codes.get(candidate.upper()) or candidate
        pairing = require_active_pairing(resolved_token)

        pairing["device_id"] = request.device_id
        pairing["device_name"] = request.device_name
        pairing["device_type"] = request.device_type
        pairing["connection_mode"] = request.connection_mode
        pairing["connected"] = True

        sync_db.upsert_device(
            device_id=request.device_id,
            device_name=request.device_name,
            device_type=request.device_type,
            connection_mode=request.connection_mode,
            supports_remote_delete=request.supports_remote_delete,
            permission_status=request.permission_status,
            connected=True,
        )

        payload = serialize_pairing_status(pairing)
        payload["verified"] = True
        payload["endpoints"] = {
            "check_duplicates": f"/api/phone/pair/{resolved_token}/check-duplicates",
            "upload": f"/api/phone/pair/{resolved_token}/upload",
            "scan": f"/api/phone/pair/{resolved_token}/scan",
            "deletion_queue": f"/api/devices/{request.device_id}/deletion-queue",
            "deletion_ack": f"/api/devices/{request.device_id}/deletion-ack",
        }
        return payload

    @router.post("/api/phone/pair/{token}/check-duplicates")
    def check_pre_upload_duplicates(
        token: str,
        request: CheckDuplicatesRequest,
        authorization: str | None = Header(default=None),
        x_pairing_token: str | None = Header(default=None),
    ) -> dict[str, Any]:
        """
        Check a batch of client-computed SHA-256 checksums before uploading bytes over Wi-Fi.
        Identifies photos already uploaded in this pairing session and tombstoned photos
        previously deleted on the device so neither platform wastes bandwidth or re-imports clutter.
        """
        verify_pairing_header_if_present(token, authorization=authorization, x_pairing_token=x_pairing_token)
        pairing = require_active_pairing(token)

        existing_hashes = {
            p.get("sha256")
            for p in pairing.get("photos", [])
            if not p.get("deleted", False) and p.get("sha256")
        }
        device_id = request.device_id or pairing["device_id"]

        already_uploaded: list[str] = []
        tombstoned: list[str] = []
        upload_needed: list[str] = []

        seen_in_request: set[str] = set()
        for raw_hash in request.sha256_list:
            digest = raw_hash.strip().lower()
            if not digest or digest in seen_in_request:
                continue
            seen_in_request.add(digest)

            if digest in existing_hashes:
                already_uploaded.append(digest)
            elif sync_db.is_tombstoned(device_id, None, digest):
                tombstoned.append(digest)
            else:
                upload_needed.append(digest)

        return {
            "token": token,
            "device_id": device_id,
            "already_uploaded_hashes": already_uploaded,
            "tombstoned_hashes": tombstoned,
            "skip_hashes": sorted(set(already_uploaded + tombstoned)),
            "upload_needed_hashes": upload_needed,
        }

    return router
