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
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

# Ensure local modules resolve whether launched from backend/ or project root
CURRENT_DIR = Path(__file__).resolve().parent
if str(CURRENT_DIR) not in sys.path:
    sys.path.insert(0, str(CURRENT_DIR))

from blur_detector import analyze_blur, categorize_blur  # noqa: E402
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


class DownloadZipRequest(BaseModel):
    photo_ids: list[str]


def _serialize_photo_public(photo: dict[str, Any]) -> dict[str, Any]:
    """Return a JSON-safe photo record without internal filesystem paths."""
    return {
        "id": photo["id"],
        "filename": photo["filename"],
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

    stats = {
        "total_photos": len(active_photos),
        "initial_total_photos": session["initial_total_photos"],
        "deleted_count": session["deleted_count"],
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

    return (
        {
            "id": photo_id,
            "filename": decoded["filename"],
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
    raw_items: list[tuple[str, str | None, bytes]],
    blur_threshold: float,
    similarity_threshold: int,
    source: str = "upload",
) -> dict[str, Any]:
    """Core local processing pipeline shared by file uploads and sample scans."""
    if not raw_items:
        raise HTTPException(status_code=400, detail="No image files were provided.")

    session_id = uuid.uuid4().hex[:12]
    processed_photos: list[dict[str, Any]] = []
    errors: list[dict[str, str]] = []

    for idx, (filename, content_type, file_bytes) in enumerate(raw_items):
        photo_record, err_record = _decode_and_store_single_photo(
            storage_dir_id=session_id,
            filename=filename,
            content_type=content_type,
            file_bytes=file_bytes,
            upload_index=idx,
            blur_threshold=blur_threshold,
        )
        if err_record is not None or photo_record is None:
            if err_record is not None:
                errors.append(err_record)
            continue
        processed_photos.append(photo_record)

    if not processed_photos:
        raise HTTPException(
            status_code=400,
            detail={
                "message": "No valid images could be processed. Check supported formats (JPG, JPEG, PNG, WEBP).",
                "errors": errors,
            },
        )

    session_record: dict[str, Any] = {
        "session_id": session_id,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "source": source,
        "blur_threshold": float(blur_threshold),
        "similarity_threshold": int(similarity_threshold),
        "initial_total_photos": len(processed_photos),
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
    files: list[UploadFile] = File(...),
    blur_threshold: float = Form(100.0),
    similarity_threshold: int = Form(10),
) -> dict[str, Any]:
    """
    Scan uploaded photos locally for exact duplicates, near-duplicates, and blurriness.
    Supports JPG, JPEG, PNG, and WEBP files.
    """
    raw_items: list[tuple[str, str | None, bytes]] = []
    for upload in files:
        content = await upload.read()
        raw_items.append((upload.filename or "photo.jpg", upload.content_type, content))

    return _process_raw_items(
        raw_items=raw_items,
        blur_threshold=blur_threshold,
        similarity_threshold=similarity_threshold,
        source="upload",
    )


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
    Safely delete user-confirmed photos from local session storage.
    Safety guarantees:
      - Requires explicit confirm=True
      - Blocks deletion of protected KEEP photos unless allow_keep_override=True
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

    # Build current recommendation state to enforce KEEP safety checks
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

    deleted_files = []
    freed_bytes = 0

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
        deleted_files.append(
            {
                "id": photo["id"],
                "filename": photo["filename"],
                "size_bytes": photo["size_bytes"],
                "size_formatted": photo["size_formatted"],
            }
        )

    if not deleted_files:
        raise HTTPException(status_code=404, detail="No matching active photos found to delete.")

    session["deleted_count"] += len(deleted_files)
    session["space_freed_bytes"] += freed_bytes
    session["cleanup_history"].append(
        {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "deleted_count": len(deleted_files),
            "freed_bytes": freed_bytes,
            "freed_formatted": format_bytes(freed_bytes),
            "filenames": [item["filename"] for item in deleted_files],
        }
    )

    updated_session = _build_session_payload(session)
    return {
        "status": "success",
        "deleted_count": len(deleted_files),
        "freed_bytes": freed_bytes,
        "freed_formatted": format_bytes(freed_bytes),
        "deleted_files": deleted_files,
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
    total_bytes = sum(p["size_bytes"] for p in pairing["photos"])

    return {
        "token": pairing["token"],
        "device_type": pairing["device_type"],
        "lan_ip": pairing["lan_ip"],
        "pairing_url": pairing["pairing_url"],
        "qr_data_uri": pairing["qr_data_uri"],
        "created_at": pairing["created_at"],
        "expires_at": pairing["expires_at"],
        "expires_in_seconds": remaining,
        "connected": pairing["connected"],
        "last_seen": pairing["last_seen"],
        "photo_count": len(pairing["photos"]),
        "total_size_bytes": total_bytes,
        "total_size_formatted": format_bytes(total_bytes),
        "photos": [
            {
                "id": p["id"],
                "filename": p["filename"],
                "size_bytes": p["size_bytes"],
                "size_formatted": p["size_formatted"],
                "width": p["width"],
                "height": p["height"],
                "url": p["url"],
            }
            for p in pairing["photos"]
        ],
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

    pairing: dict[str, Any] = {
        "token": token,
        "storage_dir_id": f"phone_{token[:12]}",
        "device_type": request.device_type,
        "lan_ip": lan_ip,
        "pairing_url": pairing_url,
        "qr_data_uri": qr_data_uri,
        "created_at": now.isoformat(),
        "expires_at": (now + timedelta(seconds=PAIRING_TTL_SECONDS)).isoformat(),
        "connected": False,
        "last_seen": None,
        "photos": [],
        "scan_session_id": None,
    }
    PAIRING_SESSIONS[token] = pairing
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
    return _serialize_pairing_status(pairing)


@app.post("/api/phone/pair/{token}/upload")
async def upload_phone_photos(
    token: str,
    files: list[UploadFile] = File(...),
) -> dict[str, Any]:
    """Receive and validate photos uploaded from an Android or iPhone over local Wi-Fi."""
    pairing = _require_active_pairing(token)
    pairing["connected"] = True
    pairing["last_seen"] = datetime.now(timezone.utc).isoformat()

    if not files:
        raise HTTPException(status_code=400, detail="No photos were selected for upload.")

    added_photos = []
    errors = []
    base_idx = len(pairing["photos"])

    for offset, upload in enumerate(files):
        content = await upload.read()
        photo_record, err_record = _decode_and_store_single_photo(
            storage_dir_id=pairing["storage_dir_id"],
            filename=upload.filename or "phone_photo.jpg",
            content_type=upload.content_type,
            file_bytes=content,
            upload_index=base_idx + offset,
            blur_threshold=100.0,
        )
        if err_record is not None or photo_record is None:
            if err_record is not None:
                errors.append(err_record)
            continue
        pairing["photos"].append(photo_record)
        added_photos.append(photo_record)

    if not added_photos and errors:
        raise HTTPException(
            status_code=400,
            detail={
                "message": "Could not accept the uploaded photo(s). Please choose JPG, PNG, WEBP, or HEIC images.",
                "errors": errors,
            },
        )

    status_payload = _serialize_pairing_status(pairing)
    status_payload["newly_added_count"] = len(added_photos)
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

    # Clone active photo records into a fresh SCAN_SESSIONS entry
    cloned_photos = []
    for idx, p in enumerate(pairing["photos"]):
        cloned_photos.append(
            {
                **p,
                "upload_index": idx,
                "deleted": False,
            }
        )

    session_record: dict[str, Any] = {
        "session_id": session_id,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "source": f"phone_{pairing['device_type']}",
        "blur_threshold": float(req.blur_threshold),
        "similarity_threshold": int(req.similarity_threshold),
        "initial_total_photos": len(cloned_photos),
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
    PAIRING_SESSIONS.pop(token, None)
    return {"status": "disconnected"}


# Production single-server SPA serving (serves built React frontend when frontend/dist exists)
FRONTEND_DIST_DIR = CURRENT_DIR.parent / "frontend" / "dist"
FRONTEND_ASSETS_DIR = FRONTEND_DIST_DIR / "assets"
if FRONTEND_ASSETS_DIR.exists():
    app.mount(
        "/assets",
        StaticFiles(directory=str(FRONTEND_ASSETS_DIR)),
        name="frontend_assets",
    )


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
