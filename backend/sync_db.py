"""
SQLite persistence layer for DuplicateZero two-way photo synchronization,
source device tracking, remote deletion queue, and deletion tombstones.
"""

from __future__ import annotations

import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

DB_PATH = Path(__file__).resolve().parent / "duplicatezero_sync.db"

# Canonical synchronization status constants
SYNC_STATUS_SYNCED = "Synced"
SYNC_STATUS_PENDING_DELETE = "Pending deletion"
SYNC_STATUS_DELETED_LOCALLY = "Deleted locally"
SYNC_STATUS_DELETED_ON_SOURCE = "Deleted on source device"
SYNC_STATUS_DELETION_FAILED = "Deletion failed"
SYNC_STATUS_DEVICE_DISCONNECTED = "Device disconnected"


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_connection(db_path: Path = DB_PATH) -> sqlite3.Connection:
    conn = sqlite3.connect(str(db_path), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_db(db_path: Path = DB_PATH) -> None:
    """Create sync tables if they do not exist."""
    with get_connection(db_path) as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS devices (
                device_id TEXT PRIMARY KEY,
                device_name TEXT NOT NULL,
                device_type TEXT NOT NULL,
                connection_mode TEXT NOT NULL,
                supports_remote_delete INTEGER NOT NULL DEFAULT 0,
                permission_status TEXT NOT NULL DEFAULT 'unknown',
                connected INTEGER NOT NULL DEFAULT 1,
                last_seen TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS photo_assets (
                photo_id TEXT PRIMARY KEY,
                session_id TEXT NOT NULL,
                source_type TEXT NOT NULL,
                source_device_id TEXT,
                source_asset_id TEXT,
                source_path TEXT,
                filename TEXT NOT NULL,
                sha256 TEXT NOT NULL,
                size_bytes INTEGER NOT NULL,
                laptop_file_path TEXT,
                sync_status TEXT NOT NULL,
                last_error TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS deletion_queue (
                queue_id INTEGER PRIMARY KEY AUTOINCREMENT,
                photo_id TEXT NOT NULL,
                device_id TEXT NOT NULL,
                source_asset_id TEXT,
                source_path TEXT,
                filename TEXT NOT NULL,
                sha256 TEXT NOT NULL,
                status TEXT NOT NULL,
                error_message TEXT,
                requested_at TEXT NOT NULL,
                completed_at TEXT
            );

            CREATE TABLE IF NOT EXISTS tombstones (
                tombstone_id INTEGER PRIMARY KEY AUTOINCREMENT,
                device_id TEXT NOT NULL,
                source_asset_id TEXT,
                sha256 TEXT NOT NULL,
                filename TEXT NOT NULL,
                deleted_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_tombstones_lookup
                ON tombstones(device_id, sha256);
            CREATE INDEX IF NOT EXISTS idx_queue_device_status
                ON deletion_queue(device_id, status);
            """
        )


def upsert_device(
    device_id: str,
    device_name: str,
    device_type: str,
    connection_mode: str,
    supports_remote_delete: bool,
    permission_status: str,
    connected: bool = True,
    db_path: Path = DB_PATH,
) -> dict[str, Any]:
    now = _utc_now()
    with get_connection(db_path) as conn:
        existing = conn.execute(
            "SELECT device_id FROM devices WHERE device_id = ?", (device_id,)
        ).fetchone()
        if existing:
            conn.execute(
                """
                UPDATE devices
                SET device_name = ?, device_type = ?, connection_mode = ?,
                    supports_remote_delete = ?, permission_status = ?,
                    connected = ?, last_seen = ?
                WHERE device_id = ?
                """,
                (
                    device_name,
                    device_type,
                    connection_mode,
                    1 if supports_remote_delete else 0,
                    permission_status,
                    1 if connected else 0,
                    now,
                    device_id,
                ),
            )
        else:
            conn.execute(
                """
                INSERT INTO devices (
                    device_id, device_name, device_type, connection_mode,
                    supports_remote_delete, permission_status, connected,
                    last_seen, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    device_id,
                    device_name,
                    device_type,
                    connection_mode,
                    1 if supports_remote_delete else 0,
                    permission_status,
                    1 if connected else 0,
                    now,
                    now,
                ),
            )
    return get_device(device_id, db_path=db_path)  # type: ignore[return-value]


def get_device(device_id: str, db_path: Path = DB_PATH) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        row = conn.execute(
            "SELECT * FROM devices WHERE device_id = ?", (device_id,)
        ).fetchone()
        if not row:
            return None
        d = dict(row)
        d["supports_remote_delete"] = bool(d["supports_remote_delete"])
        d["connected"] = bool(d["connected"])
        return d


def set_device_connected(
    device_id: str, connected: bool, db_path: Path = DB_PATH
) -> dict[str, Any] | None:
    now = _utc_now()
    with get_connection(db_path) as conn:
        conn.execute(
            "UPDATE devices SET connected = ?, last_seen = ? WHERE device_id = ?",
            (1 if connected else 0, now, device_id),
        )
    return get_device(device_id, db_path=db_path)


def set_device_permission(
    device_id: str, permission_status: str, db_path: Path = DB_PATH
) -> dict[str, Any] | None:
    now = _utc_now()
    with get_connection(db_path) as conn:
        conn.execute(
            "UPDATE devices SET permission_status = ?, last_seen = ? WHERE device_id = ?",
            (permission_status, now, device_id),
        )
    return get_device(device_id, db_path=db_path)


def record_photo_asset(
    photo_id: str,
    session_id: str,
    source_type: str,
    source_device_id: str | None,
    source_asset_id: str | None,
    source_path: str | None,
    filename: str,
    sha256: str,
    size_bytes: int,
    laptop_file_path: str,
    sync_status: str = SYNC_STATUS_SYNCED,
    db_path: Path = DB_PATH,
) -> None:
    now = _utc_now()
    with get_connection(db_path) as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO photo_assets (
                photo_id, session_id, source_type, source_device_id,
                source_asset_id, source_path, filename, sha256,
                size_bytes, laptop_file_path, sync_status, last_error,
                created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
            """,
            (
                photo_id,
                session_id,
                source_type,
                source_device_id,
                source_asset_id,
                source_path,
                filename,
                sha256,
                size_bytes,
                laptop_file_path,
                sync_status,
                now,
                now,
            ),
        )


def update_photo_sync_status(
    photo_id: str,
    sync_status: str,
    last_error: str | None = None,
    db_path: Path = DB_PATH,
) -> None:
    now = _utc_now()
    with get_connection(db_path) as conn:
        conn.execute(
            """
            UPDATE photo_assets
            SET sync_status = ?, last_error = ?, updated_at = ?
            WHERE photo_id = ?
            """,
            (sync_status, last_error, now, photo_id),
        )


def get_photo_asset(photo_id: str, db_path: Path = DB_PATH) -> dict[str, Any] | None:
    with get_connection(db_path) as conn:
        row = conn.execute(
            "SELECT * FROM photo_assets WHERE photo_id = ?", (photo_id,)
        ).fetchone()
        return dict(row) if row else None


def add_tombstone(
    device_id: str,
    source_asset_id: str | None,
    sha256: str,
    filename: str,
    db_path: Path = DB_PATH,
) -> None:
    """Record a deleted photo signature so it will not reappear on future device syncs."""
    now = _utc_now()
    with get_connection(db_path) as conn:
        if source_asset_id:
            exists = conn.execute(
                """
                SELECT tombstone_id FROM tombstones
                WHERE device_id = ? AND source_asset_id = ?
                """,
                (device_id, source_asset_id),
            ).fetchone()
        else:
            exists = conn.execute(
                """
                SELECT tombstone_id FROM tombstones
                WHERE device_id = ? AND sha256 = ?
                """,
                (device_id, sha256),
            ).fetchone()

        if not exists:
            conn.execute(
                """
                INSERT INTO tombstones (device_id, source_asset_id, sha256, filename, deleted_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (device_id, source_asset_id, sha256, filename, now),
            )


def is_tombstoned(
    device_id: str,
    source_asset_id: str | None,
    sha256: str,
    db_path: Path = DB_PATH,
) -> bool:
    """Return True if this device asset or content hash was previously deleted via DuplicateZero."""
    with get_connection(db_path) as conn:
        if source_asset_id:
            row = conn.execute(
                """
                SELECT 1 FROM tombstones
                WHERE device_id = ? AND (source_asset_id = ? OR sha256 = ?)
                LIMIT 1
                """,
                (device_id, source_asset_id, sha256),
            ).fetchone()
        else:
            row = conn.execute(
                """
                SELECT 1 FROM tombstones
                WHERE device_id = ? AND sha256 = ?
                LIMIT 1
                """,
                (device_id, sha256),
            ).fetchone()
        return row is not None


def enqueue_remote_deletion(
    photo_id: str,
    device_id: str,
    source_asset_id: str | None,
    source_path: str | None,
    filename: str,
    sha256: str,
    status: str = SYNC_STATUS_PENDING_DELETE,
    error_message: str | None = None,
    db_path: Path = DB_PATH,
) -> int:
    now = _utc_now()
    completed = (
        now
        if status in {SYNC_STATUS_DELETED_ON_SOURCE, SYNC_STATUS_DELETION_FAILED}
        else None
    )
    with get_connection(db_path) as conn:
        cur = conn.execute(
            """
            INSERT INTO deletion_queue (
                photo_id, device_id, source_asset_id, source_path,
                filename, sha256, status, error_message, requested_at, completed_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                photo_id,
                device_id,
                source_asset_id,
                source_path,
                filename,
                sha256,
                status,
                error_message,
                now,
                completed,
            ),
        )
        return int(cur.lastrowid)


def get_device_deletion_queue(
    device_id: str,
    include_completed: bool = False,
    db_path: Path = DB_PATH,
) -> list[dict[str, Any]]:
    with get_connection(db_path) as conn:
        if include_completed:
            rows = conn.execute(
                "SELECT * FROM deletion_queue WHERE device_id = ? ORDER BY queue_id DESC",
                (device_id,),
            ).fetchall()
        else:
            rows = conn.execute(
                """
                SELECT * FROM deletion_queue
                WHERE device_id = ? AND status IN (?, ?)
                ORDER BY queue_id ASC
                """,
                (device_id, SYNC_STATUS_PENDING_DELETE, SYNC_STATUS_DEVICE_DISCONNECTED),
            ).fetchall()
        return [dict(r) for r in rows]


def acknowledge_remote_deletion(
    device_id: str,
    queue_id: int,
    outcome: str,
    error_message: str | None = None,
    db_path: Path = DB_PATH,
) -> dict[str, Any] | None:
    """
    Record real outcome reported by an authorized device bridge / companion app:
      - 'deleted' or 'already_deleted' -> Deleted on source device
      - 'permission_denied' -> Deletion failed (Permission denied)
      - 'failed' -> Deletion failed
    """
    now = _utc_now()
    with get_connection(db_path) as conn:
        row = conn.execute(
            "SELECT * FROM deletion_queue WHERE queue_id = ? AND device_id = ?",
            (queue_id, device_id),
        ).fetchone()
        if not row:
            return None

        if outcome in {"deleted", "already_deleted"}:
            new_status = SYNC_STATUS_DELETED_ON_SOURCE
            note = (
                "Already deleted on phone"
                if outcome == "already_deleted"
                else None
            )
        elif outcome == "permission_denied":
            new_status = SYNC_STATUS_DELETION_FAILED
            note = error_message or "Permission denied on phone"
        else:
            new_status = SYNC_STATUS_DELETION_FAILED
            note = error_message or "Failed to delete photo on source device"

        conn.execute(
            """
            UPDATE deletion_queue
            SET status = ?, error_message = ?, completed_at = ?
            WHERE queue_id = ?
            """,
            (new_status, note, now, queue_id),
        )
        conn.execute(
            """
            UPDATE photo_assets
            SET sync_status = ?, last_error = ?, updated_at = ?
            WHERE photo_id = ?
            """,
            (new_status, note, now, row["photo_id"]),
        )
        updated = conn.execute(
            "SELECT * FROM deletion_queue WHERE queue_id = ?", (queue_id,)
        ).fetchone()
        return dict(updated) if updated else None


# Initialize local SQLite sync store on import
init_db()

def init_users_table() -> None:
    with get_connection() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS users (
                email TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                username TEXT NOT NULL,
                role TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'Active',
                added_at TEXT NOT NULL
            )
        """)

def get_user_by_email(email: str) -> dict[str, Any] | None:
    init_users_table()
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM users WHERE email = ?", (email.strip().lower(),)).fetchone()
        return dict(row) if row else None

def insert_user(name: str, email: str, role: str, password_hash: str) -> dict[str, Any]:
    init_users_table()
    clean_email = email.strip().lower()
    username = clean_email.split('@')[0]
    now = datetime.now(timezone.utc).strftime('%Y-%m-%d')
    with get_connection() as conn:
        conn.execute(
            "INSERT OR REPLACE INTO users (email, name, username, role, password_hash, status, added_at) VALUES (?, ?, ?, ?, ?, 'Active', ?)",
            (clean_email, name.strip(), username, role, password_hash, now)
        )
    return get_user_by_email(clean_email)
