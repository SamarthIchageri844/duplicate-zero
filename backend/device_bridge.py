"""
Device bridge helper for DuplicateZero two-way photo synchronization.

Determines honestly whether a connected device permits remote deletion:
  - Browser uploads (Android Chrome / iOS Safari): Browser sandboxing prohibits
    deleting original files from MediaStore or Apple Photos.
  - Native Companion Bridge (Android MediaStore / iOS PhotoKit): Supports authorized
    remote deletion via the pending deletion queue + explicit OS permission checks.
  - Optional USB ADB (Android Debug Bridge, if adb binary is installed and device
    authorizes USB debugging): Executes real `adb shell rm` + MediaScanner scan.
"""

from __future__ import annotations

import shutil
import subprocess
from typing import Any

import sync_db


def check_usb_adb_available() -> dict[str, Any]:
    """Check whether Android Debug Bridge (adb) is installed and sees any authorized USB devices."""
    adb_path = shutil.which("adb")
    if not adb_path:
        return {"available": False, "devices": [], "reason": "adb not installed"}

    try:
        out = subprocess.check_output(
            [adb_path, "devices"], stderr=subprocess.DEVNULL, text=True, timeout=2.5
        )
        devices = []
        for line in out.splitlines()[1:]:
            parts = line.strip().split()
            if len(parts) >= 2 and parts[1] == "device":
                devices.append(parts[0])
        return {"available": True, "devices": devices}
    except (OSError, subprocess.SubprocessError) as exc:
        return {"available": False, "devices": [], "reason": str(exc)}


def execute_usb_adb_delete(device_serial: str, remote_path: str) -> tuple[str, str | None]:
    """
    Attempt real deletion on an authorized USB-connected Android device via adb.
    Only deletes paths inside standard shared storage (/sdcard/ or /storage/emulated/).
    """
    adb_path = shutil.which("adb")
    if not adb_path:
        return sync_db.SYNC_STATUS_DELETION_FAILED, "ADB tool is not installed on laptop."

    if not remote_path or not (
        remote_path.startswith("/sdcard/") or remote_path.startswith("/storage/emulated/")
    ):
        return (
            sync_db.SYNC_STATUS_DELETION_FAILED,
            "Invalid or restricted Android storage path for ADB deletion.",
        )

    try:
        check = subprocess.run(
            [adb_path, "-s", device_serial, "shell", "test", "-f", remote_path],
            capture_output=True,
            text=True,
            timeout=5,
        )
        if check.returncode != 0:
            # File was already removed on the phone
            return sync_db.SYNC_STATUS_DELETED_ON_SOURCE, "Already deleted on phone"

        rm_res = subprocess.run(
            [adb_path, "-s", device_serial, "shell", "rm", "-f", remote_path],
            capture_output=True,
            text=True,
            timeout=5,
        )
        if rm_res.returncode != 0:
            return (
                sync_db.SYNC_STATUS_DELETION_FAILED,
                rm_res.stderr.strip() or "Android rejected file deletion.",
            )

        # Notify Android MediaStore to refresh gallery index
        subprocess.run(
            [
                adb_path,
                "-s",
                device_serial,
                "shell",
                "am",
                "broadcast",
                "-a",
                "android.intent.action.MEDIA_SCANNER_SCAN_FILE",
                "-d",
                f"file://{remote_path}",
            ],
            capture_output=True,
            timeout=5,
        )
        return sync_db.SYNC_STATUS_DELETED_ON_SOURCE, None
    except subprocess.SubprocessError as exc:
        return sync_db.SYNC_STATUS_DEVICE_DISCONNECTED, f"USB connection interrupted: {exc}"


def evaluate_and_dispatch_remote_delete(
    photo_asset: dict[str, Any],
) -> tuple[str, str | None, int | None]:
    """
    Decide how to handle remote deletion for a phone-originated photo based on
    real device connection capabilities, connectivity, and OS permission status.

    Returns:
        (resulting_sync_status, human_message_or_none, queue_id_or_none)
    """
    device_id = photo_asset.get("source_device_id")
    if not device_id:
        return (
            sync_db.SYNC_STATUS_DELETION_FAILED,
            "Original source device ID is unknown for this photo.",
            None,
        )

    device = sync_db.get_device(device_id)
    if not device:
        return (
            sync_db.SYNC_STATUS_DEVICE_DISCONNECTED,
            "Source device record not found or disconnected.",
            None,
        )

    mode = device["connection_mode"]
    if mode == "browser_only" or not device["supports_remote_delete"]:
        msg = (
            "Browser transfer only: Chrome/Safari cannot delete original photos from your "
            "phone's gallery. Connect the DuplicateZero mobile companion app (or authorized USB) "
            "to enable two-way phone deletion."
        )
        sync_db.update_photo_sync_status(
            photo_asset["photo_id"], sync_db.SYNC_STATUS_DELETION_FAILED, msg
        )
        return sync_db.SYNC_STATUS_DELETION_FAILED, msg, None

    if not device["connected"]:
        msg = f"{device['device_name']} is currently disconnected. Queued to delete when reconnected."
        qid = sync_db.enqueue_remote_deletion(
            photo_id=photo_asset["photo_id"],
            device_id=device_id,
            source_asset_id=photo_asset.get("source_asset_id"),
            source_path=photo_asset.get("source_path"),
            filename=photo_asset["filename"],
            sha256=photo_asset["sha256"],
            status=sync_db.SYNC_STATUS_DEVICE_DISCONNECTED,
            error_message=msg,
        )
        sync_db.update_photo_sync_status(
            photo_asset["photo_id"], sync_db.SYNC_STATUS_DEVICE_DISCONNECTED, msg
        )
        return sync_db.SYNC_STATUS_DEVICE_DISCONNECTED, msg, qid

    if device["permission_status"] == "denied":
        msg = (
            f"Deletion permission was denied on {device['device_name']}. "
            "Grant Photos/Media permission on your phone and retry."
        )
        qid = sync_db.enqueue_remote_deletion(
            photo_id=photo_asset["photo_id"],
            device_id=device_id,
            source_asset_id=photo_asset.get("source_asset_id"),
            source_path=photo_asset.get("source_path"),
            filename=photo_asset["filename"],
            sha256=photo_asset["sha256"],
            status=sync_db.SYNC_STATUS_DELETION_FAILED,
            error_message=msg,
        )
        sync_db.update_photo_sync_status(
            photo_asset["photo_id"], sync_db.SYNC_STATUS_DELETION_FAILED, msg
        )
        return sync_db.SYNC_STATUS_DELETION_FAILED, msg, qid

    if mode == "usb_adb":
        status, err = execute_usb_adb_delete(
            device_id, photo_asset.get("source_path") or ""
        )
        qid = sync_db.enqueue_remote_deletion(
            photo_id=photo_asset["photo_id"],
            device_id=device_id,
            source_asset_id=photo_asset.get("source_asset_id"),
            source_path=photo_asset.get("source_path"),
            filename=photo_asset["filename"],
            sha256=photo_asset["sha256"],
            status=status,
            error_message=err,
        )
        sync_db.update_photo_sync_status(photo_asset["photo_id"], status, err)
        return status, err, qid

    # Authorized native Companion API (Android MediaStore / iOS PhotoKit)
    qid = sync_db.enqueue_remote_deletion(
        photo_id=photo_asset["photo_id"],
        device_id=device_id,
        source_asset_id=photo_asset.get("source_asset_id"),
        source_path=photo_asset.get("source_path"),
        filename=photo_asset["filename"],
        sha256=photo_asset["sha256"],
        status=sync_db.SYNC_STATUS_PENDING_DELETE,
        error_message=None,
    )
    msg = (
        f"Queued for authorized deletion on {device['device_name']}. "
        "Confirm the system prompt on your phone if asked."
    )
    sync_db.update_photo_sync_status(
        photo_asset["photo_id"], sync_db.SYNC_STATUS_PENDING_DELETE, None
    )
    return sync_db.SYNC_STATUS_PENDING_DELETE, msg, qid
