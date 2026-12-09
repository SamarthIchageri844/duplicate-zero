"""
DuplicateZero – Smart Photo Cleaner & Storage Optimizer
FastAPI Backend Server

Processes uploaded images locally using OpenCV, Pillow, ImageHash, and SHA-256.
Provides endpoints for scanning, re-thresholding, duplicate/near-duplicate grouping,
blur detection, CSV report export, ZIP download, and confirmed safe cleanup.
"""

from __future__ import annotations

import base64
import csv
import io
import ipaddress
import json
import os
import secrets
import socket
import subprocess
import sys
import uuid
import zipfile
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

import qrcode
from fastapi import FastAPI, File, Form, Header, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

# Ensure local modules resolve whether launched from backend/ or project root
CURRENT_DIR = Path(__file__).resolve().parent
if str(CURRENT_DIR) not in sys.path:
    sys.path.insert(0, str(CURRENT_DIR))

from blur_detector import analyze_blur, categorize_blur  # noqa: E402
import admin_auth  # noqa: E402
import device_api  # noqa: E402
import device_bridge  # noqa: E402
import sync_db  # noqa: E402
import user_auth  # noqa: E402
from duplicate_detector import (  # noqa: E402
    detect_exact_duplicates,
    detect_near_duplicates,
    generate_dhash,
    generate_phash,
    generate_sha256,
)
from image_processor import (  # noqa: E402
    UPLOADS_DIR,
    delete_session_image,
    format_bytes,
    sanitize_relative_path,
    save_session_image,
    validate_and_decode_image,
)
from sample_generator import ensure_sample_photos  # noqa: E402

app = FastAPI(
    title="DuplicateZero API",
    description="Smart Photo Cleaner & Storage Optimizer Local Backend",
    version="1.0.0",
)

EXTRA_CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "").split(",")
    if origin.strip()
]

# Local development & optional production CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        *EXTRA_CORS_ORIGINS,
    ],
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Ensure unexpected server errors always return valid JSON rather than plain text."""
    return JSONResponse(
        status_code=500,
        content={
            "detail": f"Internal scanning error while processing {request.url.path}: {exc}"
        },
    )

# Serve locally uploaded images cleanly for previews & side-by-side comparison
app.mount("/uploads", StaticFiles(directory=str(UPLOADS_DIR)), name="uploads")

# In-memory scan session store, pairing store & SHA-256 CV feature cache
SCAN_SESSIONS: dict[str, dict[str, Any]] = {}
PAIRING_SESSIONS: dict[str, dict[str, Any]] = {}
PAIRING_CODES: dict[str, str] = {}
FEATURE_CACHE: dict[str, dict[str, Any]] = {}
SCHEDULE_CONFIG: dict[str, Any] = {
    "frequency": "disabled",
    "next_run": None,
    "updated_at": None,
}

PAIRING_TTL_SECONDS = 15 * 60  # 15-minute pairing token expiry


class ScheduleRequest(BaseModel):
    frequency: str = Field(default="disabled", pattern="^(daily|weekly|monthly|disabled)$")


class PhonePairRequest(BaseModel):
    device_type: str = Field(default="android", pattern="^(android|iphone)$")
    frontend_port: int = Field(default=5173, ge=1, le=65535)
    public_origin: str | None = None
    device_id: str | None = None
    device_name: str | None = None
    connection_mode: str = Field(default="browser_only", pattern="^(browser_only|companion_api|usb_adb)$")


class DeviceRegisterRequest(BaseModel):
    device_id: str
    device_name: str
    device_type: str = Field(default="android", pattern="^(android|iphone|usb_adb)$")
    connection_mode: str = Field(default="companion_api", pattern="^(browser_only|companion_api|usb_adb)$")
    supports_remote_delete: bool = True
    permission_status: str = Field(default="granted", pattern="^(granted|denied|browser_restricted|unknown)$")
    pairing_token: str | None = None


class DevicePermissionRequest(BaseModel):
    permission_status: str = Field(pattern="^(granted|denied|browser_restricted|unknown)$")


class DeletionAckItem(BaseModel):
    queue_id: int
    outcome: str = Field(pattern="^(deleted|already_deleted|permission_denied|failed)$")
    error_message: str | None = None


class DeletionAckRequest(BaseModel):
    results: list[DeletionAckItem]


class PhoneScanRequest(BaseModel):
    blur_threshold: float = Field(default=100.0, ge=10.0, le=1000.0)
    similarity_threshold: int = Field(default=10, ge=1, le=32)


class ReanalyzeRequest(BaseModel):
    blur_threshold: float = Field(default=100.0, ge=10.0, le=1000.0)
    similarity_threshold: int = Field(default=10, ge=1, le=32)


class ScanSamplesRequest(BaseModel):
    blur_threshold: float = Field(default=100.0, ge=10.0, le=1000.0)
    similarity_threshold: int = Field(default=10, ge=1, le=32)


class CleanupRequest(BaseModel):
    photo_ids: list[str]
    confirm: bool = False
    allow_keep_override: bool = False
    delete_scope: str = Field(default="laptop_only", pattern="^(laptop_only|laptop_and_phone)$")
    confirm_phone_delete: bool = False


class DownloadZipRequest(BaseModel):
    photo_ids: list[str]


def _serialize_photo_public(photo: dict[str, Any]) -> dict[str, Any]:
    """Return a JSON-safe photo record without internal filesystem paths."""
    db_asset = sync_db.get_photo_asset(photo["id"])
    sync_status = (
        db_asset["sync_status"]
        if db_asset
        else photo.get("sync_status", sync_db.SYNC_STATUS_SYNCED)
    )
    last_error = db_asset["last_error"] if db_asset else photo.get("last_error")

    return {
        "id": photo["id"],
        "filename": photo["filename"],
        "relative_path": photo.get("relative_path", photo["filename"]),
        "folder_path": photo.get("folder_path", ""),
        "source_type": photo.get("source_type", "laptop"),
        "source_device_id": photo.get("source_device_id"),
        "source_device_name": photo.get("source_device_name"),
        "source_asset_id": photo.get("source_asset_id"),
        "source_path": photo.get("source_path"),
        "sync_status": sync_status,
        "last_error": last_error,
        "format": photo["format"],
        "extension": photo["extension"],
        "size_bytes": photo["size_bytes"],
        "size_formatted": photo["size_formatted"],
        "width": photo["width"],
        "height": photo["height"],
        "megapixels": photo["megapixels"],
        "url": photo["url"],
        "sha256": photo["sha256"],
        "phash": photo["phash"],
        "dhash": photo["dhash"],
        "sharpness_score": photo["sharpness_score"],
        "blur_category": photo["blur_category"],
        "is_blurry": photo["is_blurry"],
        "recommendation": photo.get("recommendation", "UNIQUE"),
        "is_protected_keep": photo.get("is_protected_keep", False),
        "exact_group_id": photo.get("exact_group_id"),
        "near_group_id": photo.get("near_group_id"),
        "similarity_percent": photo.get("similarity_percent"),
        "reason": photo.get("reason", "Unique sharp photograph"),
        "upload_index": photo["upload_index"],
    }


def _build_session_payload(session: dict[str, Any]) -> dict[str, Any]:
    """
    Recompute duplicate groups, blur categorizations, smart recommendations,
    and storage statistics for all remaining active photos in a session.
    """
    blur_threshold = float(session["blur_threshold"])
    similarity_threshold = int(session["similarity_threshold"])
    active_photos: list[dict[str, Any]] = [
        p for p in session["photos"] if not p.get("deleted", False)
    ]

    # Reset derived classification flags before re-computing
    for photo in active_photos:
        blur_info = categorize_blur(photo["sharpness_score"], blur_threshold=blur_threshold)
        photo["blur_category"] = blur_info["blur_category"]
        photo["is_blurry"] = blur_info["is_blurry"]
        photo["recommendation"] = "BLURRY" if blur_info["is_blurry"] else "UNIQUE"
        photo["is_protected_keep"] = False
        photo["exact_group_id"] = None
        photo["near_group_id"] = None
        photo["similarity_percent"] = None
        photo["reason"] = (
            f"Classified as {blur_info['blur_category']} (Sharpness {photo['sharpness_score']})"
            if blur_info["is_blurry"]
            else "Unique sharp photograph"
        )

    exact_groups = detect_exact_duplicates(active_photos)
    near_groups = detect_near_duplicates(active_photos, similarity_threshold=similarity_threshold)

    photo_lookup = {p["id"]: p for p in active_photos}
    cleanup_candidate_ids: set[str] = set()

    # Apply Exact Duplicate group metadata
    for group in exact_groups:
        for item in group["items"]:
            p = photo_lookup[item["photo_id"]]
            p["exact_group_id"] = group["group_id"]
            if item["recommendation"] == "KEEP":
                p["recommendation"] = "KEEP"
                p["is_protected_keep"] = True
                p["reason"] = item["reason"]
                p["similarity_percent"] = 100.0
            else:
                p["recommendation"] = "REVIEW"
                p["reason"] = item["reason"]
                p["similarity_percent"] = 100.0
                cleanup_candidate_ids.add(p["id"])

    # Apply Near-Duplicate group metadata (respecting KEEP protection)
    for group in near_groups:
        for item in group["items"]:
            p = photo_lookup[item["photo_id"]]
            p["near_group_id"] = group["group_id"]
            p["similarity_percent"] = item["similarity_percent"]
            if item["recommendation"] == "KEEP":
                if p["recommendation"] != "REVIEW":
                    p["recommendation"] = "KEEP"
                    p["is_protected_keep"] = True
                    p["reason"] = item["reason"]
            else:
                if not p["is_protected_keep"]:
                    p["recommendation"] = "REVIEW"
                    p["reason"] = item["reason"]
                    cleanup_candidate_ids.add(p["id"])

    # Include blurry photos not already flagged as protected KEEP
    blurry_photos = []
    clear_count = 0
    slightly_blurry_count = 0
    very_blurry_count = 0

    for photo in active_photos:
        cat = photo["blur_category"]
        if cat == "Clear":
            clear_count += 1
        elif cat == "Slightly Blurry":
            slightly_blurry_count += 1
            blurry_photos.append(photo)
            if not photo["is_protected_keep"]:
                cleanup_candidate_ids.add(photo["id"])
        else:
            very_blurry_count += 1
            blurry_photos.append(photo)
            if not photo["is_protected_keep"]:
                cleanup_candidate_ids.add(photo["id"])

    total_storage_bytes = sum(p["size_bytes"] for p in active_photos)
    potential_savings_bytes = sum(
        photo_lookup[pid]["size_bytes"] for pid in cleanup_candidate_ids if pid in photo_lookup
    )

    exact_duplicates_count = sum(max(0, g["count"] - 1) for g in exact_groups)
    near_duplicates_count = sum(max(0, g["count"] - 1) for g in near_groups)

    # Chart distributions
    format_counter: Counter[str] = Counter()
    format_size: Counter[str] = Counter()
    for p in active_photos:
        fmt = p["format"]
        format_counter[fmt] += 1
        format_size[fmt] += p["size_bytes"]

    format_distribution = [
        {
            "name": fmt,
            "count": count,
            "size_bytes": format_size[fmt],
            "size_formatted": format_bytes(format_size[fmt]),
        }
        for fmt, count in format_counter.items()
    ]

    blur_distribution = [
        {"name": "Clear", "count": clear_count},
        {"name": "Slightly Blurry", "count": slightly_blurry_count},
        {"name": "Very Blurry", "count": very_blurry_count},
    ]

    exact_review_bytes = sum(g["potential_savings_bytes"] for g in exact_groups)
    near_review_bytes = sum(g["potential_savings_bytes"] for g in near_groups)
    blurry_only_bytes = sum(
        p["size_bytes"]
        for p in blurry_photos
        if not p["is_protected_keep"] and p["exact_group_id"] is None and p["near_group_id"] is None
    )
    healthy_bytes = max(0, total_storage_bytes - potential_savings_bytes)

    storage_breakdown = [
        {
            "name": "Essential / Keep",
            "bytes": healthy_bytes,
            "formatted": format_bytes(healthy_bytes),
        },
        {
            "name": "Exact Duplicates",
            "bytes": exact_review_bytes,
            "formatted": format_bytes(exact_review_bytes),
        },
        {
            "name": "Near Duplicates",
            "bytes": near_review_bytes,
            "formatted": format_bytes(near_review_bytes),
        },
        {
            "name": "Blurry Only",
            "bytes": blurry_only_bytes,
            "formatted": format_bytes(blurry_only_bytes),
        },
    ]

    source_definitions = [
        ("laptop", "Laptop"),
        ("phone_android", "Android"),
        ("phone_iphone", "iPhone"),
    ]
    source_counts = {"laptop": 0, "android": 0, "iphone": 0}
    source_bytes = {"laptop": 0, "android": 0, "iphone": 0}
    for p in active_photos:
        st = p.get("source_type", "laptop")
        if st == "phone_android":
            source_counts["android"] += 1
            source_bytes["android"] += p["size_bytes"]
        elif st == "phone_iphone":
            source_counts["iphone"] += 1
            source_bytes["iphone"] += p["size_bytes"]
        else:
            source_counts["laptop"] += 1
            source_bytes["laptop"] += p["size_bytes"]

    initial_source_counts = session.get("initial_source_counts")
    if not initial_source_counts:
        initial_source_counts = {"laptop": 0, "android": 0, "iphone": 0}
        for p in session.get("photos", []):
            st = p.get("source_type", "laptop")
            if st == "phone_android":
                initial_source_counts["android"] += 1
            elif st == "phone_iphone":
                initial_source_counts["iphone"] += 1
            else:
                initial_source_counts["laptop"] += 1

    source_storage = []
    for src_key, label in source_definitions:
        count_key = "android" if src_key == "phone_android" else ("iphone" if src_key == "phone_iphone" else "laptop")
        b = source_bytes[count_key]
        source_storage.append(
            {
                "source": src_key,
                "label": label,
                "count": source_counts[count_key],
                "bytes": b,
                "formatted": format_bytes(b),
            }
        )

    stats = {
        "total_photos": len(active_photos),
        "initial_total_photos": session["initial_total_photos"],
        "deleted_count": session["deleted_count"],
        "source_counts": source_counts,
        "initial_source_counts": initial_source_counts,
        "exact_duplicate_groups": len(exact_groups),
        "exact_duplicates_found": exact_duplicates_count,
        "near_duplicate_groups": len(near_groups),
        "near_duplicates_found": near_duplicates_count,
        "blurry_photos": len(blurry_photos),
        "clear_photos": clear_count,
        "slightly_blurry_photos": slightly_blurry_count,
        "very_blurry_photos": very_blurry_count,
        "total_storage_bytes": total_storage_bytes,
        "total_storage_formatted": format_bytes(total_storage_bytes),
        "potential_savings_bytes": potential_savings_bytes,
        "potential_savings_formatted": format_bytes(potential_savings_bytes),
        "potential_savings_percent": (
            round((potential_savings_bytes / total_storage_bytes) * 100, 1)
            if total_storage_bytes > 0
            else 0.0
        ),
        "space_freed_bytes": session["space_freed_bytes"],
        "space_freed_formatted": format_bytes(session["space_freed_bytes"]),
    }

    return {
        "session_id": session["session_id"],
        "created_at": session["created_at"],
        "source": session.get("source", "upload"),
        "blur_threshold": blur_threshold,
        "similarity_threshold": similarity_threshold,
        "stats": stats,
        "charts": {
            "format_distribution": format_distribution,
            "blur_distribution": blur_distribution,
            "storage_breakdown": storage_breakdown,
            "source_storage": source_storage,
        },
        "photos": [_serialize_photo_public(p) for p in active_photos],
        "exact_groups": exact_groups,
        "near_groups": near_groups,
        "blurry_photos": [_serialize_photo_public(p) for p in blurry_photos],
        "errors": session.get("errors", []),
        "cleanup_history": session.get("cleanup_history", []),
    }


def _decode_and_store_single_photo(
    storage_dir_id: str,
    filename: str,
    content_type: str | None,
    file_bytes: bytes,
    upload_index: int,
    blur_threshold: float = 100.0,
    relative_path: str | None = None,
    source_type: str = "laptop",
    source_device_id: str | None = None,
    source_device_name: str | None = None,
    source_asset_id: str | None = None,
    source_path: str | None = None,
) -> tuple[dict[str, Any] | None, dict[str, str] | None]:
    """
    Shared pipeline for validating, hashing, blurring-scoring, and storing one photo locally.
    Used by both standard laptop uploads and mobile Wi-Fi phone sync.
    """
    sha256_digest = generate_sha256(file_bytes)
    cached = FEATURE_CACHE.get(sha256_digest)
    is_valid, decoded, err_msg = validate_and_decode_image(
        filename=filename,
        file_bytes=file_bytes,
        content_type=content_type,
    )

    if not is_valid or decoded is None:
        return None, {
            "filename": filename or "unknown",
            "error": err_msg or "Failed to validate image.",
        }

    if cached is not None:
        sharpness_score = cached["sharpness_score"]
        phash_hex = cached["phash"]
        dhash_hex = cached["dhash"]
    else:
        blur_result = analyze_blur(decoded["cv_gray"], blur_threshold=blur_threshold)
        sharpness_score = blur_result["sharpness_score"]
        phash_hex = generate_phash(decoded["pil_image"])
        dhash_hex = generate_dhash(decoded["pil_image"])
        FEATURE_CACHE[sha256_digest] = {
            "sharpness_score": sharpness_score,
            "phash": phash_hex,
            "dhash": dhash_hex,
        }

    photo_id = f"ph_{uuid.uuid4().hex[:10]}"
    saved_path, preview_path = save_session_image(
        session_id=storage_dir_id,
        photo_id=photo_id,
        filename=decoded["filename"],
        file_bytes=file_bytes,
        pil_rgb=decoded["pil_image"],
    )

    rel_path, folder_path = sanitize_relative_path(relative_path, decoded["filename"])
    resolved_source_path = source_path or rel_path

    sync_db.record_photo_asset(
        photo_id=photo_id,
        session_id=storage_dir_id,
        source_type=source_type,
        source_device_id=source_device_id,
        source_asset_id=source_asset_id,
        source_path=resolved_source_path,
        filename=decoded["filename"],
        sha256=sha256_digest,
        size_bytes=decoded["size_bytes"],
        laptop_file_path=str(saved_path),
        sync_status=sync_db.SYNC_STATUS_SYNCED,
    )

    return (
        {
            "id": photo_id,
            "filename": decoded["filename"],
            "relative_path": rel_path,
            "folder_path": folder_path,
            "source_type": source_type,
            "source_device_id": source_device_id,
            "source_device_name": source_device_name,
            "source_asset_id": source_asset_id,
            "source_path": resolved_source_path,
            "sync_status": sync_db.SYNC_STATUS_SYNCED,
            "last_error": None,
            "extension": decoded["extension"],
            "format": decoded["format"],
            "size_bytes": decoded["size_bytes"],
            "size_formatted": decoded["size_formatted"],
            "width": decoded["width"],
            "height": decoded["height"],
            "megapixels": decoded["megapixels"],
            "file_path": str(saved_path),
            "preview_path": str(preview_path),
            "url": f"/uploads/{storage_dir_id}/{preview_path.name}",
            "sha256": sha256_digest,
            "phash": phash_hex,
            "dhash": dhash_hex,
            "sharpness_score": sharpness_score,
            "upload_index": upload_index,
            "deleted": False,
        },
        None,
    )


def _process_raw_items(
    raw_items: list[tuple[str, str | None, bytes] | tuple[str, str | None, bytes, str | None]],
    blur_threshold: float,
    similarity_threshold: int,
    source: str = "upload",
    extra_photos: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Core local processing pipeline shared by file uploads, phone pairings, and sample scans."""
    cloned_extras = extra_photos or []
    if not raw_items and not cloned_extras:
        raise HTTPException(status_code=400, detail="No image files or paired phone photos were provided.")

    session_id = uuid.uuid4().hex[:12]
    processed_photos: list[dict[str, Any]] = []
    errors: list[dict[str, str]] = []

    for idx, entry in enumerate(raw_items):
        if len(entry) == 4:
            filename, content_type, file_bytes, rel_path = entry
        else:
            filename, content_type, file_bytes = entry
            rel_path = None

        src_type = "sample" if source == "samples" else "laptop"
        photo_record, err_record = _decode_and_store_single_photo(
            storage_dir_id=session_id,
            filename=filename,
            content_type=content_type,
            file_bytes=file_bytes,
            upload_index=idx,
            blur_threshold=blur_threshold,
            relative_path=rel_path,
            source_type=src_type,
            source_device_id="laptop_local" if src_type == "laptop" else "sample_local",
            source_device_name="This MacBook",
        )
        if err_record is not None or photo_record is None:
            if err_record is not None:
                errors.append(err_record)
            continue
        processed_photos.append(photo_record)

    offset = len(processed_photos)
    for extra_idx, p in enumerate(cloned_extras):
        processed_photos.append(
            {
                **p,
                "upload_index": offset + extra_idx,
                "deleted": False,
            }
        )

    if not processed_photos:
        raise HTTPException(
            status_code=400,
            detail={
                "message": "No valid images could be processed. Check supported formats (JPG, JPEG, PNG, WEBP).",
                "errors": errors,
            },
        )

    distinct_sources = {p.get("source_type", "laptop") for p in processed_photos}
    resolved_source = source
    if len(distinct_sources) > 1:
        resolved_source = "mixed"
    elif cloned_extras and not raw_items:
        only_src = next(iter(distinct_sources))
        resolved_source = only_src

    initial_source_counts = {"laptop": 0, "android": 0, "iphone": 0}
    for p in processed_photos:
        st = p.get("source_type", "laptop")
        if st == "phone_android":
            initial_source_counts["android"] += 1
        elif st == "phone_iphone":
            initial_source_counts["iphone"] += 1
        else:
            initial_source_counts["laptop"] += 1

    session_record: dict[str, Any] = {
        "session_id": session_id,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "source": resolved_source,
        "blur_threshold": float(blur_threshold),
        "similarity_threshold": int(similarity_threshold),
        "initial_total_photos": len(processed_photos),
        "initial_source_counts": initial_source_counts,
        "deleted_count": 0,
        "space_freed_bytes": 0,
        "photos": processed_photos,
        "errors": errors,
        "cleanup_history": [],
    }
    SCAN_SESSIONS[session_id] = session_record
    return _build_session_payload(session_record)


@app.get("/api/health")
def health_check() -> dict[str, Any]:
    """Return service status and environment readiness."""
    return {
        "status": "ok",
        "app": "DuplicateZero – Smart Photo Cleaner & Storage Optimizer",
        "sessions_count": len(SCAN_SESSIONS),
        "local_processing": True,
    }


@app.post("/api/scan")
async def scan_photos(
    files: list[UploadFile] = File(default=[]),
    blur_threshold: float = Form(100.0),
    similarity_threshold: int = Form(10),
    relative_paths: str | None = Form(None),
    pairing_tokens: str | None = Form(None),
) -> dict[str, Any]:
    """
    Scan uploaded laptop photos and/or paired phone photos locally for exact duplicates,
    near-duplicates, and blurriness. Supports JPG, JPEG, PNG, WEBP, HEIC, and HEIF files.
    """
    parsed_paths: list[str] = []
    if relative_paths:
        try:
            loaded = json.loads(relative_paths)
            if isinstance(loaded, list):
                parsed_paths = [str(p) if p is not None else "" for p in loaded]
        except ValueError:
            parsed_paths = []

    parsed_tokens: list[str] = []
    if pairing_tokens:
        try:
            loaded_tokens = json.loads(pairing_tokens)
            if isinstance(loaded_tokens, list):
                parsed_tokens = [str(t).strip() for t in loaded_tokens if str(t).strip()]
        except ValueError:
            parsed_tokens = []

    raw_items: list[tuple[str, str | None, bytes, str | None]] = []
    for idx, upload in enumerate(files):
        content = await upload.read()
        rel_path = (
            parsed_paths[idx]
            if idx < len(parsed_paths) and parsed_paths[idx]
            else None
        )
        raw_items.append(
            (upload.filename or "photo.jpg", upload.content_type, content, rel_path)
        )

    extra_photos: list[dict[str, Any]] = []
    used_pairings: list[dict[str, Any]] = []
    seen_photo_ids: set[str] = set()
    for token in parsed_tokens:
        pairing = _require_active_pairing(token)
        used_pairings.append(pairing)
        for p in pairing["photos"]:
            if not p.get("deleted", False) and p["id"] not in seen_photo_ids:
                seen_photo_ids.add(p["id"])
                extra_photos.append(p)

    payload = _process_raw_items(
        raw_items=raw_items,
        blur_threshold=blur_threshold,
        similarity_threshold=similarity_threshold,
        source="upload",
        extra_photos=extra_photos,
    )
    for pairing in used_pairings:
        pairing["scan_session_id"] = payload["session_id"]
    return payload


@app.post("/api/scan-samples")
def scan_sample_photos(request: ScanSamplesRequest | None = None) -> dict[str, Any]:
    """
    Run the real CV scanning pipeline on local sample test images in sample_photos/.
    """
    req = request or ScanSamplesRequest()
    sample_paths = ensure_sample_photos()
    raw_items: list[tuple[str, str | None, bytes]] = []

    mime_map = {
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".webp": "image/webp",
    }

    for path in sample_paths:
        raw_items.append((path.name, mime_map.get(path.suffix.lower()), path.read_bytes()))

    return _process_raw_items(
        raw_items=raw_items,
        blur_threshold=req.blur_threshold,
        similarity_threshold=req.similarity_threshold,
        source="samples",
    )


@app.post("/api/reanalyze/{session_id}")
def reanalyze_session(session_id: str, request: ReanalyzeRequest) -> dict[str, Any]:
    """
    Re-categorize blur and near-duplicate groups using updated thresholds
    without re-uploading or re-decoding images.
    """
    session = SCAN_SESSIONS.get(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Scan session not found.")

    session["blur_threshold"] = float(request.blur_threshold)
    session["similarity_threshold"] = int(request.similarity_threshold)
    return _build_session_payload(session)


@app.get("/api/sessions")
def list_sessions() -> dict[str, Any]:
    """Return scan session history for the current application session."""
    summaries = []
    for session in reversed(list(SCAN_SESSIONS.values())):
        payload = _build_session_payload(session)
        summaries.append(
            {
                "session_id": payload["session_id"],
                "created_at": payload["created_at"],
                "source": payload["source"],
                "blur_threshold": payload["blur_threshold"],
                "similarity_threshold": payload["similarity_threshold"],
                "stats": payload["stats"],
            }
        )
    return {"sessions": summaries}


@app.get("/api/sessions/{session_id}")
def get_session(session_id: str) -> dict[str, Any]:
    """Retrieve full details for a specific scan session."""
    session = SCAN_SESSIONS.get(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Scan session not found.")
    return _build_session_payload(session)


@app.get("/api/sessions/{session_id}/export-csv")
def export_session_csv(session_id: str) -> Response:
    """Export a full CSV analysis and cleanup report for the given scan session."""
    session = SCAN_SESSIONS.get(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Scan session not found.")

    payload = _build_session_payload(session)
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "Photo ID",
            "Filename",
            "Folder Path",
            "Format",
            "Dimensions",
            "Size (Bytes)",
            "Size (Formatted)",
            "Sharpness Score",
            "Blur Category",
            "Recommendation",
            "Exact Group",
            "Near Group",
            "Similarity (%)",
            "SHA-256",
            "pHash",
            "dHash",
            "Reason",
        ]
    )

    for photo in payload["photos"]:
        writer.writerow(
            [
                photo["id"],
                photo["filename"],
                photo.get("folder_path") or "/",
                photo["format"],
                f"{photo['width']}x{photo['height']}",
                photo["size_bytes"],
                photo["size_formatted"],
                photo["sharpness_score"],
                photo["blur_category"],
                photo["recommendation"],
                photo["exact_group_id"] or "-",
                photo["near_group_id"] or "-",
                photo["similarity_percent"] if photo["similarity_percent"] is not None else "-",
                photo["sha256"],
                photo["phash"],
                photo["dhash"],
                photo["reason"],
            ]
        )

    csv_bytes = output.getvalue().encode("utf-8")
    return Response(
        content=csv_bytes,
        media_type="text/csv",
        headers={
            "Content-Disposition": f'attachment; filename="duplicatezero_report_{session_id}.csv"'
        },
    )


@app.post("/api/sessions/{session_id}/download-zip")
def download_selected_zip(session_id: str, request: DownloadZipRequest) -> StreamingResponse:
    """Package selected photos from a session into a downloadable ZIP file."""
    session = SCAN_SESSIONS.get(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Scan session not found.")

    if not request.photo_ids:
        raise HTTPException(status_code=400, detail="Select at least one photo to download.")

    target_ids = set(request.photo_ids)
    selected = [
        p for p in session["photos"] if not p.get("deleted", False) and p["id"] in target_ids
    ]
    if not selected:
        raise HTTPException(status_code=404, detail="No matching active photos found.")

    zip_buffer = io.BytesIO()
    used_names: dict[str, int] = {}

    with zipfile.ZipFile(zip_buffer, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        for photo in selected:
            file_path = Path(photo["file_path"])
            if not file_path.exists():
                continue
            name = photo["filename"]
            if name in used_names:
                used_names[name] += 1
                stem = Path(name).stem
                suffix = Path(name).suffix
                arc_name = f"{stem}_{used_names[name]}{suffix}"
            else:
                used_names[name] = 0
                arc_name = name
            zf.write(file_path, arcname=arc_name)

    zip_buffer.seek(0)
    return StreamingResponse(
        zip_buffer,
        media_type="application/zip",
        headers={
            "Content-Disposition": f'attachment; filename="duplicatezero_selected_{session_id}.zip"'
        },
    )


@app.post("/api/sessions/{session_id}/cleanup")
def cleanup_photos(session_id: str, request: CleanupRequest) -> dict[str, Any]:
    """
    Synchronization-aware deletion endpoint.
    Safety guarantees:
      - Requires explicit confirm=True
      - Blocks deletion of protected KEEP photos unless allow_keep_override=True
      - Distinguishes laptop_only vs laptop_and_phone deletion and requires
        confirm_phone_delete=True before dispatching remote phone deletions.
    """
    session = SCAN_SESSIONS.get(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Scan session not found.")

    if not request.confirm:
        raise HTTPException(
            status_code=400,
            detail="Deletion requires explicit user confirmation (confirm=true).",
        )

    if not request.photo_ids:
        raise HTTPException(status_code=400, detail="No photos selected for deletion.")

    current_payload = _build_session_payload(session)
    public_lookup = {p["id"]: p for p in current_payload["photos"]}
    raw_lookup = {p["id"]: p for p in session["photos"] if not p.get("deleted", False)}

    blocked_keep_ids = [
        pid
        for pid in request.photo_ids
        if pid in public_lookup and public_lookup[pid]["is_protected_keep"]
    ]
    if blocked_keep_ids and not request.allow_keep_override:
        raise HTTPException(
            status_code=400,
            detail=(
                "Safety block: One or more selected files are recommended KEEP originals. "
                "Deselect KEEP photos to protect your best shots."
            ),
        )

    phone_targets = [
        raw_lookup[pid]
        for pid in request.photo_ids
        if pid in raw_lookup
        and raw_lookup[pid].get("source_type", "laptop").startswith("phone_")
    ]
    if request.delete_scope == "laptop_and_phone" and phone_targets and not request.confirm_phone_delete:
        raise HTTPException(
            status_code=400,
            detail=(
                "Explicit confirmation required before deleting original photos on your phone "
                "(confirm_phone_delete=true)."
            ),
        )

    deleted_files = []
    deletion_report = []
    freed_bytes = 0
    phone_pending_count = 0
    phone_deleted_count = 0
    phone_failed_count = 0
    phone_disconnected_count = 0

    for pid in request.photo_ids:
        photo = raw_lookup.get(pid)
        if not photo:
            continue

        file_path = Path(photo["file_path"])
        preview_path = Path(photo.get("preview_path") or photo["file_path"])
        try:
            delete_session_image(file_path)
            if preview_path != file_path:
                delete_session_image(preview_path)
        except PermissionError as exc:
            raise HTTPException(status_code=403, detail=str(exc)) from exc

        photo["deleted"] = True
        freed_bytes += photo["size_bytes"]

        # Mark deleted inside any matching pairing session too
        for pairing in PAIRING_SESSIONS.values():
            for pp in pairing["photos"]:
                if pp["id"] == photo["id"]:
                    pp["deleted"] = True

        src_type = photo.get("source_type", "laptop")
        is_phone_origin = src_type.startswith("phone_")
        phone_sync_status = sync_db.SYNC_STATUS_DELETED_LOCALLY
        phone_message: str | None = None
        queue_id: int | None = None

        if not is_phone_origin:
            sync_db.update_photo_sync_status(
                photo["id"], sync_db.SYNC_STATUS_DELETED_LOCALLY, None
            )
        else:
            device_id = photo.get("source_device_id") or ""
            # Always write tombstone so deleted phone photos never reappear on reconnect
            if device_id:
                sync_db.add_tombstone(
                    device_id=device_id,
                    source_asset_id=photo.get("source_asset_id"),
                    sha256=photo["sha256"],
                    filename=photo["filename"],
                )

            if request.delete_scope == "laptop_only":
                phone_sync_status = sync_db.SYNC_STATUS_DELETED_LOCALLY
                phone_message = "Deleted on laptop only; original on phone kept."
                sync_db.update_photo_sync_status(photo["id"], phone_sync_status, None)
            else:
                db_asset = sync_db.get_photo_asset(photo["id"]) or {
                    "photo_id": photo["id"],
                    "source_device_id": device_id,
                    "source_asset_id": photo.get("source_asset_id"),
                    "source_path": photo.get("source_path"),
                    "filename": photo["filename"],
                    "sha256": photo["sha256"],
                }
                phone_sync_status, phone_message, queue_id = (
                    device_bridge.evaluate_and_dispatch_remote_delete(db_asset)
                )
                if phone_sync_status == sync_db.SYNC_STATUS_PENDING_DELETE:
                    phone_pending_count += 1
                elif phone_sync_status == sync_db.SYNC_STATUS_DELETED_ON_SOURCE:
                    phone_deleted_count += 1
                elif phone_sync_status == sync_db.SYNC_STATUS_DEVICE_DISCONNECTED:
                    phone_disconnected_count += 1
                elif phone_sync_status == sync_db.SYNC_STATUS_DELETION_FAILED:
                    phone_failed_count += 1

        photo["sync_status"] = phone_sync_status
        photo["last_error"] = phone_message

        item_summary = {
            "id": photo["id"],
            "filename": photo["filename"],
            "size_bytes": photo["size_bytes"],
            "size_formatted": photo["size_formatted"],
            "source_type": src_type,
            "source_device_id": photo.get("source_device_id"),
            "sync_status": phone_sync_status,
            "phone_message": phone_message,
            "queue_id": queue_id,
        }
        deleted_files.append(item_summary)
        deletion_report.append(item_summary)

    if not deleted_files:
        raise HTTPException(status_code=404, detail="No matching active photos found to delete.")

    deleted_source_counts = {"laptop": 0, "android": 0, "iphone": 0}
    for item in deleted_files:
        st = item.get("source_type", "laptop")
        if st == "phone_android":
            deleted_source_counts["android"] += 1
        elif st == "phone_iphone":
            deleted_source_counts["iphone"] += 1
        else:
            deleted_source_counts["laptop"] += 1

    session["deleted_count"] += len(deleted_files)
    session["space_freed_bytes"] += freed_bytes
    session["cleanup_history"].append(
        {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "deleted_count": len(deleted_files),
            "freed_bytes": freed_bytes,
            "freed_formatted": format_bytes(freed_bytes),
            "delete_scope": request.delete_scope,
            "source_counts": deleted_source_counts,
            "filenames": [item["filename"] for item in deleted_files],
        }
    )

    updated_session = _build_session_payload(session)
    return {
        "status": "success",
        "deleted_count": len(deleted_files),
        "freed_bytes": freed_bytes,
        "freed_formatted": format_bytes(freed_bytes),
        "delete_scope": request.delete_scope,
        "phone_sync_summary": {
            "phone_targeted": len(phone_targets) if request.delete_scope == "laptop_and_phone" else 0,
            "pending_count": phone_pending_count,
            "deleted_on_source_count": phone_deleted_count,
            "disconnected_count": phone_disconnected_count,
            "failed_count": phone_failed_count,
        },
        "deleted_files": deleted_files,
        "deletion_report": deletion_report,
        "session": updated_session,
    }


@app.get("/api/schedule")
def get_schedule() -> dict[str, Any]:
    """Return current scan schedule configuration."""
    return SCHEDULE_CONFIG


@app.post("/api/schedule")
def set_schedule(request: ScheduleRequest) -> dict[str, Any]:
    """Configure Daily, Weekly, Monthly, or Disabled automatic scan schedule."""
    now = datetime.now(timezone.utc)
    freq = request.frequency
    next_run = None
    if freq == "daily":
        next_run = (now + timedelta(days=1)).isoformat()
    elif freq == "weekly":
        next_run = (now + timedelta(weeks=1)).isoformat()
    elif freq == "monthly":
        next_run = (now + timedelta(days=30)).isoformat()

    SCHEDULE_CONFIG["frequency"] = freq
    SCHEDULE_CONFIG["next_run"] = next_run
    SCHEDULE_CONFIG["updated_at"] = now.isoformat()
    return SCHEDULE_CONFIG


def _is_usable_lan_ip(ip_str: str) -> bool:
    """Return True if ip_str is a non-loopback IPv4 LAN address."""
    try:
        addr = ipaddress.ip_address(ip_str.strip())
        return addr.version == 4 and not addr.is_loopback and not addr.is_link_local
    except ValueError:
        return False


def _get_local_lan_ip() -> str:
    """Detect the laptop's active Wi-Fi/LAN IPv4 address for mobile QR pairing."""
    # 1. Try macOS Wi-Fi/Ethernet interfaces first (en0, en1)
    for iface in ("en0", "en1"):
        try:
            out = subprocess.check_output(
                ["ipconfig", "getifaddr", iface],
                stderr=subprocess.DEVNULL,
                text=True,
                timeout=1.5,
            ).strip()
            if _is_usable_lan_ip(out):
                return out
        except (OSError, subprocess.SubprocessError):
            pass

    # 2. Cross-platform routing table lookup (no packets actually sent)
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        sock.connect(("10.255.255.255", 1))
        ip = sock.getsockname()[0]
        if _is_usable_lan_ip(ip):
            return ip
    except OSError:
        pass
    finally:
        sock.close()

    # 3. Hostname lookup fallback
    try:
        ip = socket.gethostbyname(socket.gethostname())
        if _is_usable_lan_ip(ip):
            return ip
    except OSError:
        pass
    return "127.0.0.1"


def _build_qr_data_uri(target_url: str) -> str:
    """Generate a PNG QR code encoded as a base64 data URI."""
    qr = qrcode.QRCode(border=2, box_size=8)
    qr.add_data(target_url)
    qr.make(fit=True)
    img = qr.make_image(fill_color="#252A23", back_color="#F7F5EC")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    encoded = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/png;base64,{encoded}"


def _require_active_pairing(token: str) -> dict[str, Any]:
    """Look up a phone pairing session and enforce expiration."""
    pairing = PAIRING_SESSIONS.get(token)
    if not pairing:
        raise HTTPException(
            status_code=404,
            detail="Pairing session not found. Please generate a new QR code on your laptop.",
        )

    expires_at = datetime.fromisoformat(pairing["expires_at"])
    if datetime.now(timezone.utc) > expires_at:
        raise HTTPException(
            status_code=410,
            detail="This QR pairing link has expired for your security. Generate a new QR code on your laptop.",
        )
    return pairing


def _serialize_pairing_status(pairing: dict[str, Any]) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    expires_at = datetime.fromisoformat(pairing["expires_at"])
    remaining = max(0, int((expires_at - now).total_seconds()))
    active_photos = [p for p in pairing["photos"] if not p.get("deleted", False)]
    total_bytes = sum(p["size_bytes"] for p in active_photos)

    device_id = pairing["device_id"]
    device = sync_db.get_device(device_id)
    queue_items = sync_db.get_device_deletion_queue(device_id, include_completed=True)

    return {
        "token": pairing["token"],
        "pairing_code": pairing.get("pairing_code"),
        "device_id": device_id,
        "device_name": device["device_name"] if device else pairing["device_name"],
        "device_type": pairing["device_type"],
        "connection_mode": device["connection_mode"] if device else pairing["connection_mode"],
        "supports_remote_delete": device["supports_remote_delete"] if device else False,
        "permission_status": device["permission_status"] if device else "browser_restricted",
        "lan_ip": pairing["lan_ip"],
        "pairing_url": pairing["pairing_url"],
        "qr_data_uri": pairing["qr_data_uri"],
        "created_at": pairing["created_at"],
        "expires_at": pairing["expires_at"],
        "expires_in_seconds": remaining,
        "connected": device["connected"] if device else pairing["connected"],
        "last_seen": pairing["last_seen"],
        "photo_count": len(active_photos),
        "total_size_bytes": total_bytes,
        "total_size_formatted": format_bytes(total_bytes),
        "skipped_tombstoned": pairing.get("skipped_tombstoned", 0),
        "photos": [
            {
                "id": p["id"],
                "filename": p["filename"],
                "source_type": p.get("source_type"),
                "source_device_id": p.get("source_device_id"),
                "source_asset_id": p.get("source_asset_id"),
                "source_path": p.get("source_path"),
                "sync_status": (
                    (sync_db.get_photo_asset(p["id"]) or {}).get("sync_status")
                    or p.get("sync_status", sync_db.SYNC_STATUS_SYNCED)
                ),
                "size_bytes": p["size_bytes"],
                "size_formatted": p["size_formatted"],
                "width": p["width"],
                "height": p["height"],
                "url": p["url"],
            }
            for p in active_photos
        ],
        "deletion_queue": queue_items[:20],
        "scan_session_id": pairing.get("scan_session_id"),
    }


def _is_public_origin(origin: str | None) -> bool:
    """Return True if origin is a non-local public HTTP/HTTPS URL (e.g. deployed host)."""
    if not origin:
        return False
    parsed = urlparse(origin.strip())
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        return False
    host = parsed.hostname.lower()
    if host in {"localhost", "127.0.0.1", "::1"}:
        return False
    try:
        addr = ipaddress.ip_address(host)
        return not (addr.is_private or addr.is_loopback or addr.is_link_local)
    except ValueError:
        return True


@app.post("/api/phone/pair")
def create_phone_pairing(request: PhonePairRequest) -> dict[str, Any]:
    """Create a secure, expiring QR pairing session for Android or iPhone."""
    now = datetime.now(timezone.utc)
    token = secrets.token_urlsafe(24)
    pairing_code = device_api.generate_pairing_code(set(PAIRING_CODES.keys()))

    if _is_public_origin(request.public_origin):
        base_url = str(request.public_origin).rstrip("/")
        lan_ip = urlparse(base_url).hostname or "cloud"
        pairing_url = f"{base_url}/?phone_token={token}&device={request.device_type}"
    else:
        lan_ip = _get_local_lan_ip()
        if not _is_usable_lan_ip(lan_ip):
            raise HTTPException(
                status_code=400,
                detail=(
                    "Could not find a Wi-Fi IP address on this laptop. "
                    "Please connect your MacBook to Wi-Fi so your phone can scan and connect."
                ),
            )
        pairing_url = f"http://{lan_ip}:{request.frontend_port}/?phone_token={token}&device={request.device_type}"

    qr_data_uri = _build_qr_data_uri(pairing_url)

    device_id = request.device_id or f"dev_{request.device_type}_{token[:8]}"
    default_name = "iPhone" if request.device_type == "iphone" else "Android Phone"
    device_name = request.device_name or default_name
    supports_remote = request.connection_mode in {"companion_api", "usb_adb"}
    perm_status = "granted" if supports_remote else "browser_restricted"

    sync_db.upsert_device(
        device_id=device_id,
        device_name=device_name,
        device_type=request.device_type,
        connection_mode=request.connection_mode,
        supports_remote_delete=supports_remote,
        permission_status=perm_status,
        connected=False,
    )

    pairing: dict[str, Any] = {
        "token": token,
        "pairing_code": pairing_code,
        "storage_dir_id": f"phone_{token[:12]}",
        "device_id": device_id,
        "device_name": device_name,
        "device_type": request.device_type,
        "connection_mode": request.connection_mode,
        "lan_ip": lan_ip,
        "pairing_url": pairing_url,
        "qr_data_uri": qr_data_uri,
        "created_at": now.isoformat(),
        "expires_at": (now + timedelta(seconds=PAIRING_TTL_SECONDS)).isoformat(),
        "connected": False,
        "last_seen": None,
        "photos": [],
        "skipped_tombstoned": 0,
        "scan_session_id": None,
    }
    PAIRING_SESSIONS[token] = pairing
    PAIRING_CODES[pairing_code] = token
    return _serialize_pairing_status(pairing)


@app.get("/api/phone/pair/{token}")
def get_phone_pairing_status(
    token: str,
    from_phone: bool = False,
) -> dict[str, Any]:
    """Poll pairing status and synced phone photos (used by both phone and laptop)."""
    pairing = _require_active_pairing(token)
    if from_phone:
        pairing["connected"] = True
        pairing["last_seen"] = datetime.now(timezone.utc).isoformat()
        sync_db.set_device_connected(pairing["device_id"], True)
    return _serialize_pairing_status(pairing)


@app.post("/api/phone/pair/{token}/upload")
async def upload_phone_photos(
    token: str,
    files: list[UploadFile] = File(...),
    device_id: str | None = Form(None),
    device_name: str | None = Form(None),
    source_asset_ids: str | None = Form(None),
    source_paths: str | None = Form(None),
    authorization: str | None = Header(default=None),
    x_pairing_token: str | None = Header(default=None),
) -> dict[str, Any]:
    """
    Receive and validate photos uploaded from Android or iPhone.
    Tracks source_device_id, source_asset_id, and source_path, and skips
    previously tombstoned (deleted) or already-uploaded duplicate photos.
    """
    device_api.verify_pairing_header_if_present(
        token, authorization=authorization, x_pairing_token=x_pairing_token
    )
    pairing = _require_active_pairing(token)
    active_device_id = device_id or pairing["device_id"]
    if device_id and device_id != pairing["device_id"]:
        # Re-bind pairing to persistent mobile device ID if supplied
        existing_dev = sync_db.get_device(device_id)
        if existing_dev:
            pairing["device_id"] = device_id
            pairing["device_name"] = existing_dev["device_name"]
            pairing["connection_mode"] = existing_dev["connection_mode"]
        else:
            sync_db.upsert_device(
                device_id=device_id,
                device_name=device_name or pairing["device_name"],
                device_type=pairing["device_type"],
                connection_mode=pairing["connection_mode"],
                supports_remote_delete=pairing["connection_mode"] in {"companion_api", "usb_adb"},
                permission_status=(
                    "granted"
                    if pairing["connection_mode"] in {"companion_api", "usb_adb"}
                    else "browser_restricted"
                ),
                connected=True,
            )
            pairing["device_id"] = device_id

    pairing["connected"] = True
    pairing["last_seen"] = datetime.now(timezone.utc).isoformat()
    sync_db.set_device_connected(pairing["device_id"], True)

    if not files:
        raise HTTPException(status_code=400, detail="No photos were selected for upload.")

    parsed_asset_ids: list[str] = []
    if source_asset_ids:
        try:
            loaded = json.loads(source_asset_ids)
            if isinstance(loaded, list):
                parsed_asset_ids = [str(x) if x else "" for x in loaded]
        except ValueError:
            parsed_asset_ids = []

    parsed_source_paths: list[str] = []
    if source_paths:
        try:
            loaded = json.loads(source_paths)
            if isinstance(loaded, list):
                parsed_source_paths = [str(x) if x else "" for x in loaded]
        except ValueError:
            parsed_source_paths = []

    added_photos = []
    errors = []
    skipped_tombstoned = 0
    skipped_already_synced = 0
    existing_asset_ids = {
        p.get("source_asset_id")
        for p in pairing.get("photos", [])
        if not p.get("deleted", False) and p.get("source_asset_id")
    }
    base_idx = len(pairing["photos"])
    source_type = f"phone_{pairing['device_type']}"

    for offset, upload in enumerate(files):
        content = await upload.read()
        sha256_digest = generate_sha256(content)
        asset_id = (
            parsed_asset_ids[offset]
            if offset < len(parsed_asset_ids) and parsed_asset_ids[offset]
            else None
        )
        src_path = (
            parsed_source_paths[offset]
            if offset < len(parsed_source_paths) and parsed_source_paths[offset]
            else None
        )

        # Prevent previously deleted photos from reappearing during re-sync
        if sync_db.is_tombstoned(pairing["device_id"], asset_id, sha256_digest):
            skipped_tombstoned += 1
            continue

        # Prevent re-uploading the exact same already-synced device asset during retries
        if asset_id and asset_id in existing_asset_ids:
            skipped_already_synced += 1
            continue

        photo_record, err_record = _decode_and_store_single_photo(
            storage_dir_id=pairing["storage_dir_id"],
            filename=upload.filename or "phone_photo.jpg",
            content_type=upload.content_type,
            file_bytes=content,
            upload_index=base_idx + offset,
            blur_threshold=100.0,
            relative_path=src_path,
            source_type=source_type,
            source_device_id=pairing["device_id"],
            source_device_name=pairing["device_name"],
            source_asset_id=asset_id,
            source_path=src_path,
        )
        if err_record is not None or photo_record is None:
            if err_record is not None:
                errors.append(err_record)
            continue
        if asset_id:
            existing_asset_ids.add(asset_id)
        pairing["photos"].append(photo_record)
        added_photos.append(photo_record)

    if not added_photos and errors and skipped_tombstoned == 0 and skipped_already_synced == 0:
        raise HTTPException(
            status_code=400,
            detail={
                "message": "Could not accept the uploaded photo(s). Please choose JPG, PNG, WEBP, or HEIC images.",
                "errors": errors,
            },
        )

    pairing["skipped_tombstoned"] = pairing.get("skipped_tombstoned", 0) + skipped_tombstoned
    status_payload = _serialize_pairing_status(pairing)
    status_payload["newly_added_count"] = len(added_photos)
    status_payload["skipped_tombstoned_now"] = skipped_tombstoned
    status_payload["skipped_already_synced"] = skipped_already_synced
    status_payload["errors"] = errors
    return status_payload


@app.post("/api/phone/pair/{token}/scan")
def scan_phone_synced_photos(
    token: str,
    request: PhoneScanRequest | None = None,
) -> dict[str, Any]:
    """Run full Smart Scan on all photos currently synced from the paired phone."""
    pairing = _require_active_pairing(token)
    if not pairing["photos"]:
        raise HTTPException(
            status_code=400,
            detail="No phone photos have been received yet. Upload photos from your phone first.",
        )

    req = request or PhoneScanRequest()
    session_id = uuid.uuid4().hex[:12]

    # Clone active non-deleted photo records into a fresh SCAN_SESSIONS entry
    cloned_photos = []
    active_phone_photos = [p for p in pairing["photos"] if not p.get("deleted", False)]
    if not active_phone_photos:
        raise HTTPException(
            status_code=400,
            detail="No active phone photos available to scan.",
        )

    for idx, p in enumerate(active_phone_photos):
        cloned_photos.append(
            {
                **p,
                "upload_index": idx,
                "deleted": False,
            }
        )

    phone_key = "android" if pairing["device_type"] == "android" else "iphone"
    session_record: dict[str, Any] = {
        "session_id": session_id,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "source": f"phone_{pairing['device_type']}",
        "blur_threshold": float(req.blur_threshold),
        "similarity_threshold": int(req.similarity_threshold),
        "initial_total_photos": len(cloned_photos),
        "initial_source_counts": {
            "laptop": 0,
            "android": len(cloned_photos) if phone_key == "android" else 0,
            "iphone": len(cloned_photos) if phone_key == "iphone" else 0,
        },
        "deleted_count": 0,
        "space_freed_bytes": 0,
        "photos": cloned_photos,
        "errors": [],
        "cleanup_history": [],
    }
    SCAN_SESSIONS[session_id] = session_record
    pairing["scan_session_id"] = session_id
    return _build_session_payload(session_record)


@app.delete("/api/phone/pair/{token}")
def revoke_phone_pairing(token: str) -> dict[str, Any]:
    """Expire and remove a phone pairing session immediately."""
    pairing = PAIRING_SESSIONS.pop(token, None)
    if pairing:
        if pairing.get("pairing_code"):
            PAIRING_CODES.pop(pairing["pairing_code"], None)
        if pairing.get("device_id"):
            sync_db.set_device_connected(pairing["device_id"], False)
    return {"status": "disconnected"}


@app.get("/api/devices")
def list_connected_devices() -> dict[str, Any]:
    """Return registered sync devices and local USB ADB availability."""
    with sync_db.get_connection() as conn:
        rows = conn.execute(
            "SELECT * FROM devices ORDER BY last_seen DESC"
        ).fetchall()
        devices = []
        for r in rows:
            d = dict(r)
            d["supports_remote_delete"] = bool(d["supports_remote_delete"])
            d["connected"] = bool(d["connected"])
            devices.append(d)

    return {
        "devices": devices,
        "usb_adb": device_bridge.check_usb_adb_available(),
    }


@app.post("/api/devices/register")
def register_companion_device(request: DeviceRegisterRequest) -> dict[str, Any]:
    """
    Register or upgrade a phone connection to an authorized Companion API / USB bridge
    capable of real MediaStore (Android) or PhotoKit (iOS) deletion.
    """
    device = sync_db.upsert_device(
        device_id=request.device_id,
        device_name=request.device_name,
        device_type=request.device_type,
        connection_mode=request.connection_mode,
        supports_remote_delete=request.supports_remote_delete,
        permission_status=request.permission_status,
        connected=True,
    )

    if request.pairing_token and request.pairing_token in PAIRING_SESSIONS:
        pairing = PAIRING_SESSIONS[request.pairing_token]
        pairing["device_id"] = request.device_id
        pairing["device_name"] = request.device_name
        pairing["connection_mode"] = request.connection_mode
        pairing["connected"] = True
        pairing["last_seen"] = datetime.now(timezone.utc).isoformat()

    return {"device": device}


@app.post("/api/devices/{device_id}/permission")
def update_device_permission(
    device_id: str, request: DevicePermissionRequest
) -> dict[str, Any]:
    """Update OS photo-deletion permission status reported by the phone companion."""
    device = sync_db.set_device_permission(device_id, request.permission_status)
    if not device:
        raise HTTPException(status_code=404, detail="Device not found.")
    return {"device": device}


@app.post("/api/devices/{device_id}/disconnect")
def disconnect_device(device_id: str) -> dict[str, Any]:
    """Mark a device as disconnected."""
    device = sync_db.set_device_connected(device_id, False)
    if not device:
        raise HTTPException(status_code=404, detail="Device not found.")
    for pairing in PAIRING_SESSIONS.values():
        if pairing.get("device_id") == device_id:
            pairing["connected"] = False
    return {"device": device}


@app.post("/api/devices/{device_id}/reconnect")
def reconnect_device(device_id: str) -> dict[str, Any]:
    """Mark a device as reconnected and resume any queued Device disconnected items."""
    device = sync_db.set_device_connected(device_id, True)
    if not device:
        raise HTTPException(status_code=404, detail="Device not found.")
    with sync_db.get_connection() as conn:
        conn.execute(
            """
            UPDATE deletion_queue
            SET status = ?, error_message = NULL
            WHERE device_id = ? AND status = ?
            """,
            (
                sync_db.SYNC_STATUS_PENDING_DELETE,
                device_id,
                sync_db.SYNC_STATUS_DEVICE_DISCONNECTED,
            ),
        )
        conn.execute(
            """
            UPDATE photo_assets
            SET sync_status = ?, last_error = NULL
            WHERE source_device_id = ? AND sync_status = ?
            """,
            (
                sync_db.SYNC_STATUS_PENDING_DELETE,
                device_id,
                sync_db.SYNC_STATUS_DEVICE_DISCONNECTED,
            ),
        )
    for pairing in PAIRING_SESSIONS.values():
        if pairing.get("device_id") == device_id:
            pairing["connected"] = True
    return {
        "device": device,
        "pending_queue": sync_db.get_device_deletion_queue(device_id),
    }


@app.get("/api/devices/{device_id}/deletion-queue")
def get_device_deletion_queue(
    device_id: str, include_completed: bool = False
) -> dict[str, Any]:
    """Fetch remote deletion tasks for an authorized Android or iOS companion app."""
    device = sync_db.get_device(device_id)
    if not device:
        raise HTTPException(status_code=404, detail="Device not found.")
    queue = sync_db.get_device_deletion_queue(
        device_id, include_completed=include_completed
    )
    return {"device": device, "queue": queue}


@app.post("/api/devices/{device_id}/deletion-ack")
def ack_device_deletions(
    device_id: str, request: DeletionAckRequest
) -> dict[str, Any]:
    """Receive real per-item deletion outcomes from an authorized mobile companion."""
    device = sync_db.get_device(device_id)
    if not device:
        raise HTTPException(status_code=404, detail="Device not found.")

    updated_items = []
    for item in request.results:
        res = sync_db.acknowledge_remote_deletion(
            device_id=device_id,
            queue_id=item.queue_id,
            outcome=item.outcome,
            error_message=item.error_message,
        )
        if res:
            updated_items.append(res)
            # Propagate status to in-memory active scan sessions too
            for sess in SCAN_SESSIONS.values():
                for p in sess["photos"]:
                    if p["id"] == res["photo_id"]:
                        p["sync_status"] = res["status"]
                        p["last_error"] = res.get("error_message")

    return {"device_id": device_id, "updated": updated_items}


# Mount shared Android + iOS companion router & Admin router before the SPA catch-all route
app.include_router(
    device_api.create_device_api_router(
        pairing_sessions=PAIRING_SESSIONS,
        pairing_codes=PAIRING_CODES,
        require_active_pairing=_require_active_pairing,
        serialize_pairing_status=_serialize_pairing_status,
    )
)
app.include_router(
    admin_auth.create_admin_router(
        scan_sessions=SCAN_SESSIONS,
        build_session_payload=_build_session_payload,
        format_bytes_fn=format_bytes,
    )
)
app.include_router(user_auth.create_user_router())


# Production single-server SPA serving (serves built React frontend when frontend/dist exists)
FRONTEND_DIST_DIR = CURRENT_DIR.parent / "frontend" / "dist"
FRONTEND_ASSETS_DIR = FRONTEND_DIST_DIR / "assets"
if FRONTEND_ASSETS_DIR.exists():
    app.mount(
        "/assets",
        StaticFiles(directory=str(FRONTEND_ASSETS_DIR)),
        name="frontend_assets",
    )


@app.api_route("/api/{api_path:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE"])
def api_not_found_fallback(api_path: str):
    """Return clean 404 JSON for unknown /api routes instead of falling into GET SPA fallback (405)."""
    raise HTTPException(status_code=404, detail=f"API endpoint /api/{api_path} not found.")


@app.get("/{full_path:path}")
def serve_spa_fallback(full_path: str):
    """Serve built React SPA in production while preserving /api and /uploads routes."""
    if full_path.startswith(("api/", "uploads/")) or full_path in {"api", "uploads"}:
        raise HTTPException(status_code=404, detail="Not found")

    index_file = FRONTEND_DIST_DIR / "index.html"
    if index_file.exists():
        candidate = (FRONTEND_DIST_DIR / full_path).resolve()
        if (
            full_path
            and FRONTEND_DIST_DIR.resolve() in candidate.parents
            and candidate.is_file()
        ):
            return FileResponse(candidate)
        return FileResponse(index_file)

    raise HTTPException(
        status_code=404,
        detail="Frontend build not found. Run Vite dev server or npm run build in frontend/.",
    )

# Keep-alive background thread to prevent Render free tier from sleeping
import threading
import time
import urllib.request

def _keep_alive_worker():
    while True:
        try:
            time.sleep(240) # ping every 4 minutes
            urllib.request.urlopen("http://127.0.0.1:8000/api/health", timeout=5)
        except Exception:
            pass

threading.Thread(target=_keep_alive_worker, daemon=True).start()
