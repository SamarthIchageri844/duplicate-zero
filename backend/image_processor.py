"""
Image loading, validation, metadata extraction, HEIC decoding, and safe local file management
for DuplicateZero – Smart Photo Cleaner & Storage Optimizer.
"""

from __future__ import annotations

import os
import re
from io import BytesIO
from pathlib import Path
from typing import Any

import cv2
import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError

try:
    import pillow_heif

    pillow_heif.register_heif_opener()
    HEIF_SUPPORTED = True
except ImportError:
    HEIF_SUPPORTED = False

ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif"}
ALLOWED_MIME_TYPES = {
    "image/jpeg",
    "image/jpg",
    "image/pjpeg",
    "image/png",
    "image/x-png",
    "image/webp",
    "image/heic",
    "image/heif",
    "image/heic-sequence",
    "image/heif-sequence",
}

MAX_UPLOAD_FILE_BYTES = 50 * 1024 * 1024  # 50 MB safety cap per image

# Resolve project root and uploads directory
BASE_DIR = Path(__file__).resolve().parent.parent
UPLOADS_DIR = BASE_DIR / "uploads"
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)


def sanitize_filename(filename: str) -> str:
    """Return a safe single-segment filename without directory traversal."""
    base = os.path.basename(filename or "untitled.jpg")
    cleaned = re.sub(r"[^A-Za-z0-9._-]", "_", base)
    return cleaned or "untitled.jpg"


def sanitize_relative_path(raw_path: str | None, fallback_filename: str) -> tuple[str, str]:
    """
    Sanitize a browser-provided relative folder path (e.g. 'My Photos/Birthday/img.jpg')
    while stripping any directory traversal segments.

    Returns:
        (relative_path, folder_path)
    """
    source = (raw_path or fallback_filename or "untitled.jpg").replace("\\", "/")
    parts = []
    for seg in source.split("/"):
        seg = seg.strip()
        if not seg or seg in {".", ".."}:
            continue
        cleaned = re.sub(r"[^A-Za-z0-9._ -]", "_", seg)
        if cleaned:
            parts.append(cleaned)

    if not parts:
        safe_base = sanitize_filename(fallback_filename)
        return safe_base, ""

    rel_path = "/".join(parts)
    folder_path = "/".join(parts[:-1]) if len(parts) > 1 else ""
    return rel_path, folder_path


def format_bytes(size_bytes: int) -> str:
    """Convert raw byte count into a human-readable string."""
    if size_bytes < 1024:
        return f"{size_bytes} B"
    if size_bytes < 1024 * 1024:
        return f"{size_bytes / 1024:.1f} KB"
    if size_bytes < 1024 * 1024 * 1024:
        return f"{size_bytes / (1024 * 1024):.2f} MB"
    return f"{size_bytes / (1024 * 1024 * 1024):.2f} GB"


def validate_and_decode_image(
    filename: str,
    file_bytes: bytes,
    content_type: str | None = None,
) -> tuple[bool, dict[str, Any] | None, str | None]:
    """
    Validate file extension, MIME type, size, and image integrity using Pillow/pillow-heif and OpenCV.

    Returns:
        (is_valid, decoded_payload_or_none, error_message_or_none)
    """
    safe_name = sanitize_filename(filename)
    ext = Path(safe_name).suffix.lower()

    if ext not in ALLOWED_EXTENSIONS:
        return (
            False,
            None,
            f"Unsupported file format '{ext or 'unknown'}'. Allowed: JPG, JPEG, PNG, WEBP, HEIC.",
        )

    if ext in {".heic", ".heif"} and not HEIF_SUPPORTED:
        return (
            False,
            None,
            f"HEIC support is not installed for '{safe_name}'. Please convert to JPG/PNG or install pillow-heif.",
        )

    if content_type and content_type.lower() not in ALLOWED_MIME_TYPES:
        if content_type.lower() != "application/octet-stream":
            return (
                False,
                None,
                f"Unsupported file type '{content_type}' for '{safe_name}'.",
            )

    if not file_bytes:
        return False, None, f"File '{safe_name}' is empty (0 bytes)."

    if len(file_bytes) > MAX_UPLOAD_FILE_BYTES:
        return (
            False,
            None,
            f"File '{safe_name}' exceeds the 50 MB per-photo safety limit.",
        )

    try:
        # Step 1: Structural verification with Pillow (skip verify() for HEIF as register_heif_opener decodes directly)
        if ext not in {".heic", ".heif"}:
            with Image.open(BytesIO(file_bytes)) as img_check:
                img_check.verify()

        # Step 2: Re-open and normalize EXIF orientation
        with Image.open(BytesIO(file_bytes)) as img:
            normalized = ImageOps.exif_transpose(img)
            pil_rgb = normalized.convert("RGB")
            width, height = pil_rgb.size
            image_format = (img.format or ext.lstrip(".")).upper()

        # Step 3: Decode with OpenCV for computer vision operations
        np_buffer = np.frombuffer(file_bytes, dtype=np.uint8)
        cv_color = cv2.imdecode(np_buffer, cv2.IMREAD_COLOR)
        if cv_color is None:
            cv_color = cv2.cvtColor(np.array(pil_rgb), cv2.COLOR_RGB2BGR)

        cv_gray = cv2.cvtColor(cv_color, cv2.COLOR_BGR2GRAY)

        return (
            True,
            {
                "filename": safe_name,
                "extension": ext,
                "format": image_format,
                "size_bytes": len(file_bytes),
                "size_formatted": format_bytes(len(file_bytes)),
                "width": int(width),
                "height": int(height),
                "megapixels": round((width * height) / 1_000_000, 2),
                "pil_image": pil_rgb,
                "cv_gray": cv_gray,
            },
            None,
        )
    except (UnidentifiedImageError, OSError, ValueError, SyntaxError) as exc:
        return False, None, f"Corrupted or unreadable image '{safe_name}': {exc}"


def save_session_image(
    session_id: str,
    photo_id: str,
    filename: str,
    file_bytes: bytes,
    pil_rgb: Image.Image | None = None,
) -> tuple[Path, Path]:
    """
    Save an uploaded image locally under uploads/<session_id>/.
    For HEIC/HEIF files, also writes a browser-friendly JPEG preview image.

    Returns:
        (saved_original_path, preview_image_path)
    """
    session_dir = (UPLOADS_DIR / session_id).resolve()
    if UPLOADS_DIR.resolve() not in session_dir.parents:
        raise ValueError("Invalid session directory path.")

    session_dir.mkdir(parents=True, exist_ok=True)
    safe_name = sanitize_filename(filename)
    stored_name = f"{photo_id}_{safe_name}"
    target_path = (session_dir / stored_name).resolve()

    if session_dir not in target_path.parents:
        raise ValueError("Invalid target file path.")

    target_path.write_bytes(file_bytes)

    ext = Path(safe_name).suffix.lower()
    if ext in {".heic", ".heif"} and pil_rgb is not None:
        preview_path = (session_dir / f"{photo_id}_preview.jpg").resolve()
        pil_rgb.save(preview_path, format="JPEG", quality=88)
        return target_path, preview_path

    return target_path, target_path


def delete_session_image(file_path: Path) -> bool:
    """
    Safely delete an image file only if it resides inside the local uploads directory.
    Returns True if deleted, False if already missing.
    """
    resolved_uploads = UPLOADS_DIR.resolve()
    resolved_target = file_path.resolve()

    if resolved_uploads not in resolved_target.parents:
        raise PermissionError("Refusing to delete a file outside the uploads directory.")

    if resolved_target.exists() and resolved_target.is_file():
        resolved_target.unlink()
        return True
    return False
