"""
Automated tests for DuplicateZero backend API and computer vision algorithms.
Tests multipart/form-data uploads across:
  1. Two identical photographs (SHA-256 exact duplicates)
  2. Two visually similar photographs (pHash/dHash near duplicates + sharpest KEEP)
  3. One blurry photograph (OpenCV Laplacian Variance blur detection)
  4. Different photographs (unique classification)
  5. Sample pipeline, re-thresholding, CSV/ZIP export, error handling, and safe cleanup
"""

from __future__ import annotations

import shutil
from datetime import datetime, timedelta, timezone
from io import BytesIO
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image

from image_processor import HEIF_SUPPORTED, UPLOADS_DIR
from main import PAIRING_SESSIONS, SCAN_SESSIONS, app
from sample_generator import ensure_sample_photos

client = TestClient(app)


def _cleanup_session(session_id: str) -> None:
    SCAN_SESSIONS.pop(session_id, None)
    session_dir = UPLOADS_DIR / session_id
    if session_dir.exists():
        shutil.rmtree(session_dir)


def test_health_check():
    response = client.get("/api/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["local_processing"] is True


def test_multipart_identical_photographs():
    samples = {p.name: p.read_bytes() for p in ensure_sample_photos()}
    orig = samples["01_mountain_sunrise_original.jpg"]
    copy = samples["02_mountain_sunrise_exact_copy.jpg"]

    response = client.post(
        "/api/scan",
        files=[
            ("files", ("photo_a.jpg", orig, "image/jpeg")),
            ("files", ("photo_b.jpg", copy, "image/jpeg")),
        ],
        data={"blur_threshold": "100", "similarity_threshold": "10"},
    )
    assert response.status_code == 200
    data = response.json()
    try:
        assert data["stats"]["total_photos"] == 2
        assert data["stats"]["exact_duplicate_groups"] == 1
        assert data["stats"]["exact_duplicates_found"] == 1
        assert data["stats"]["near_duplicate_groups"] == 0
        recs = [i["recommendation"] for i in data["exact_groups"][0]["items"]]
        assert recs == ["KEEP", "REVIEW"]
    finally:
        _cleanup_session(data["session_id"])


def test_multipart_visually_similar_photographs():
    samples = {p.name: p.read_bytes() for p in ensure_sample_photos()}
    orig = samples["01_mountain_sunrise_original.jpg"]
    burst = samples["03_mountain_sunrise_burst.jpg"]

    response = client.post(
        "/api/scan",
        files=[
            ("files", ("burst_1.jpg", orig, "image/jpeg")),
            ("files", ("burst_2.jpg", burst, "image/jpeg")),
        ],
        data={"blur_threshold": "100", "similarity_threshold": "12"},
    )
    assert response.status_code == 200
    data = response.json()
    try:
        assert data["stats"]["total_photos"] == 2
        assert data["stats"]["exact_duplicate_groups"] == 0
        assert data["stats"]["near_duplicate_groups"] == 1
        assert data["stats"]["near_duplicates_found"] == 1

        items = data["near_groups"][0]["items"]
        keep_item = next(i for i in items if i["recommendation"] == "KEEP")
        review_item = next(i for i in items if i["recommendation"] == "REVIEW")
        assert keep_item["sharpness_score"] >= review_item["sharpness_score"]
        assert 0 < review_item["similarity_percent"] <= 100
    finally:
        _cleanup_session(data["session_id"])


def test_multipart_blurry_photograph():
    samples = {p.name: p.read_bytes() for p in ensure_sample_photos()}
    blurry = samples["06_city_skyline_blurry.jpg"]

    response = client.post(
        "/api/scan",
        files=[("files", ("blurry.jpg", blurry, "image/jpeg"))],
        data={"blur_threshold": "100", "similarity_threshold": "10"},
    )
    assert response.status_code == 200
    data = response.json()
    try:
        assert data["stats"]["total_photos"] == 1
        assert data["stats"]["blurry_photos"] == 1
        assert data["photos"][0]["is_blurry"] is True
        assert data["photos"][0]["blur_category"] in ("Slightly Blurry", "Very Blurry")
    finally:
        _cleanup_session(data["session_id"])


def test_multipart_different_photographs():
    samples = {p.name: p.read_bytes() for p in ensure_sample_photos()}
    mountain = samples["01_mountain_sunrise_original.jpg"]
    city = samples["05_city_skyline_sharp.png"]

    response = client.post(
        "/api/scan",
        files=[
            ("files", ("mountain.jpg", mountain, "image/jpeg")),
            ("files", ("city.png", city, "image/png")),
        ],
        data={"blur_threshold": "100", "similarity_threshold": "10"},
    )
    assert response.status_code == 200
    data = response.json()
    try:
        assert data["stats"]["total_photos"] == 2
        assert data["stats"]["exact_duplicate_groups"] == 0
        assert data["stats"]["near_duplicate_groups"] == 0
        assert all(p["recommendation"] == "UNIQUE" for p in data["photos"])
    finally:
        _cleanup_session(data["session_id"])


def test_scan_samples_and_cv_pipeline():
    response = client.post(
        "/api/scan-samples",
        json={"blur_threshold": 100.0, "similarity_threshold": 12},
    )
    assert response.status_code == 200
    data = response.json()
    session_id = data["session_id"]

    try:
        stats = data["stats"]
        assert stats["total_photos"] == 8
        assert stats["exact_duplicate_groups"] >= 1
        assert stats["exact_duplicates_found"] >= 1
        assert stats["near_duplicate_groups"] >= 1
        assert stats["blurry_photos"] >= 1
        assert stats["potential_savings_bytes"] > 0

        for group in data["exact_groups"]:
            recs = [item["recommendation"] for item in group["items"]]
            assert recs.count("KEEP") == 1
            assert recs.count("REVIEW") == len(group["items"]) - 1

        for group in data["near_groups"]:
            recs = [item["recommendation"] for item in group["items"]]
            assert recs.count("KEEP") == 1

        re_resp = client.post(
            f"/api/reanalyze/{session_id}",
            json={"blur_threshold": 500.0, "similarity_threshold": 12},
        )
        assert re_resp.status_code == 200
        assert re_resp.json()["blur_threshold"] == 500.0

        csv_resp = client.get(f"/api/sessions/{session_id}/export-csv")
        assert csv_resp.status_code == 200
        assert "text/csv" in csv_resp.headers["content-type"]
        assert "Filename" in csv_resp.text

        list_resp = client.get("/api/sessions")
        assert list_resp.status_code == 200
        assert any(s["session_id"] == session_id for s in list_resp.json()["sessions"])

        review_photo = next(p for p in data["photos"] if p["recommendation"] == "REVIEW")
        zip_resp = client.post(
            f"/api/sessions/{session_id}/download-zip",
            json={"photo_ids": [review_photo["id"]]},
        )
        assert zip_resp.status_code == 200
        assert "application/zip" in zip_resp.headers["content-type"]

        unconfirmed = client.post(
            f"/api/sessions/{session_id}/cleanup",
            json={"photo_ids": [review_photo["id"]], "confirm": False},
        )
        assert unconfirmed.status_code == 400

        keep_photo = next(p for p in data["photos"] if p["is_protected_keep"])
        blocked_keep = client.post(
            f"/api/sessions/{session_id}/cleanup",
            json={"photo_ids": [keep_photo["id"]], "confirm": True},
        )
        assert blocked_keep.status_code == 400

        confirmed = client.post(
            f"/api/sessions/{session_id}/cleanup",
            json={"photo_ids": [review_photo["id"]], "confirm": True},
        )
        assert confirmed.status_code == 200
        cleanup_data = confirmed.json()
        assert cleanup_data["deleted_count"] == 1
        assert cleanup_data["freed_bytes"] == review_photo["size_bytes"]
        assert cleanup_data["session"]["stats"]["total_photos"] == 7
    finally:
        _cleanup_session(session_id)


def test_corrupted_and_unsupported_files_handled():
    response = client.post(
        "/api/scan",
        files=[
            ("files", ("bad.txt", b"not an image", "text/plain")),
            ("files", ("corrupt.jpg", b"corrupt binary bytes", "image/jpeg")),
        ],
    )
    assert response.status_code == 400
    detail = response.json()["detail"]
    assert len(detail["errors"]) == 2


def test_scan_scheduler_endpoints():
    for freq in ("daily", "weekly", "monthly", "disabled"):
        resp = client.post("/api/schedule", json={"frequency": freq})
        assert resp.status_code == 200
        data = resp.json()
        assert data["frequency"] == freq
        if freq == "disabled":
            assert data["next_run"] is None
        else:
            assert data["next_run"] is not None

    get_resp = client.get("/api/schedule")
    assert get_resp.status_code == 200
    assert get_resp.json()["frequency"] == "disabled"


def test_phone_qr_pairing_heic_upload_and_smart_scan():
    samples = {p.name: p.read_bytes() for p in ensure_sample_photos()}
    orig = samples["01_mountain_sunrise_original.jpg"]
    copy = samples["02_mountain_sunrise_exact_copy.jpg"]

    # Create a real HEIC image in memory if pillow-heif is available
    assert HEIF_SUPPORTED is True
    heic_buf = BytesIO()
    Image.open(BytesIO(orig)).save(heic_buf, format="HEIF", quality=85)
    heic_bytes = heic_buf.getvalue()

    # 1. Create pairing for iPhone
    pair_resp = client.post(
        "/api/phone/pair",
        json={"device_type": "iphone", "frontend_port": 5173},
    )
    assert pair_resp.status_code == 200
    pair_data = pair_resp.json()
    token = pair_data["token"]
    assert pair_data["device_type"] == "iphone"
    assert pair_data["qr_data_uri"].startswith("data:image/png;base64,")
    assert f"phone_token={token}" in pair_data["pairing_url"]
    assert pair_data["connected"] is False

    phone_dir = UPLOADS_DIR / f"phone_{token[:12]}"
    scan_id = None

    try:
        # 2. Phone opens QR URL -> marks connected=True
        poll_resp = client.get(f"/api/phone/pair/{token}?from_phone=true")
        assert poll_resp.status_code == 200
        assert poll_resp.json()["connected"] is True

        # 3. Phone uploads identical JPGs + iPhone HEIC photo
        upload_resp = client.post(
            f"/api/phone/pair/{token}/upload",
            files=[
                ("files", ("IMG_001.jpg", orig, "image/jpeg")),
                ("files", ("IMG_002.jpg", copy, "image/jpeg")),
                ("files", ("IMG_003.heic", heic_bytes, "image/heic")),
            ],
        )
        assert upload_resp.status_code == 200
        up_data = upload_resp.json()
        assert up_data["photo_count"] == 3
        assert up_data["newly_added_count"] == 3
        # Verify HEIC photo got a JPEG preview URL for laptop rendering
        heic_item = next(p for p in up_data["photos"] if p["filename"] == "IMG_003.heic")
        assert heic_item["url"].endswith("_preview.jpg")

        # 4. Laptop triggers Smart Scan on phone-synced photos
        scan_resp = client.post(f"/api/phone/pair/{token}/scan", json={})
        assert scan_resp.status_code == 200
        scan_data = scan_resp.json()
        scan_id = scan_data["session_id"]
        assert scan_data["stats"]["total_photos"] == 3
        assert scan_data["stats"]["exact_duplicate_groups"] == 1
        assert scan_data["stats"]["near_duplicate_groups"] >= 1

        # 5. Verify expired pairing token is rejected with 410 Gone
        PAIRING_SESSIONS[token]["expires_at"] = (
            datetime.now(timezone.utc) - timedelta(minutes=1)
        ).isoformat()
        expired_resp = client.get(f"/api/phone/pair/{token}")
        assert expired_resp.status_code == 410
    finally:
        PAIRING_SESSIONS.pop(token, None)
        if scan_id:
            SCAN_SESSIONS.pop(scan_id, None)
        if phone_dir.exists():
            shutil.rmtree(phone_dir)


def test_production_public_origin_qr_and_spa_serving():
    # Public HTTPS origin should be preserved in QR URL instead of local IP
    pair_resp = client.post(
        "/api/phone/pair",
        json={
            "device_type": "android",
            "frontend_port": 443,
            "public_origin": "https://duplicatezero.onrender.com",
        },
    )
    assert pair_resp.status_code == 200
    data = pair_resp.json()
    token = data["token"]
    try:
        assert data["pairing_url"].startswith(
            "https://duplicatezero.onrender.com/?phone_token="
        )
    finally:
        PAIRING_SESSIONS.pop(token, None)

    # Built frontend/dist/index.html is served at /
    spa_resp = client.get("/")
    assert spa_resp.status_code == 200
    assert "DuplicateZero" in spa_resp.text


def test_folder_relative_paths_and_traversal_sanitization():
    import json

    samples = {p.name: p.read_bytes() for p in ensure_sample_photos()}
    jpg_bytes = samples["01_mountain_sunrise_original.jpg"]
    png_bytes = samples["05_city_skyline_sharp.png"]
    webp_bytes = samples["04_mountain_sunrise_resized.webp"]

    heic_buf = BytesIO()
    Image.open(BytesIO(jpg_bytes)).save(heic_buf, format="HEIF", quality=85)
    heic_bytes = heic_buf.getvalue()

    rel_paths = [
        "My Photos/Birthday/photo1.jpg",
        "My Photos/Vacation/photo2.png",
        "My Photos/WhatsApp/photo3.webp",
        "../../My Photos/iPhone/photo4.heic",
    ]

    resp = client.post(
        "/api/scan",
        files=[
            ("files", ("photo1.jpg", jpg_bytes, "image/jpeg")),
            ("files", ("photo2.png", png_bytes, "image/png")),
            ("files", ("photo3.webp", webp_bytes, "image/webp")),
            ("files", ("photo4.heic", heic_bytes, "image/heic")),
        ],
        data={
            "blur_threshold": "100",
            "similarity_threshold": "10",
            "relative_paths": json.dumps(rel_paths),
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    session_id = data["session_id"]

    try:
        assert data["stats"]["total_photos"] == 4
        photos_by_name = {p["filename"]: p for p in data["photos"]}
        assert photos_by_name["photo1.jpg"]["folder_path"] == "My Photos/Birthday"
        assert photos_by_name["photo2.png"]["folder_path"] == "My Photos/Vacation"
        assert photos_by_name["photo3.webp"]["folder_path"] == "My Photos/WhatsApp"
        assert photos_by_name["photo4.heic"]["folder_path"] == "My Photos/iPhone"
        assert ".." not in photos_by_name["photo4.heic"]["relative_path"]

        csv_resp = client.get(f"/api/sessions/{session_id}/export-csv")
        assert csv_resp.status_code == 200
        assert "Folder Path" in csv_resp.text
        assert "My Photos/Birthday" in csv_resp.text
    finally:
        _cleanup_session(session_id)


def _cleanup_device_sync_records(device_id: str) -> None:
    import sync_db

    with sync_db.get_connection() as conn:
        conn.execute("DELETE FROM tombstones WHERE device_id = ?", (device_id,))
        conn.execute("DELETE FROM deletion_queue WHERE device_id = ?", (device_id,))
        conn.execute("DELETE FROM photo_assets WHERE source_device_id = ?", (device_id,))
        conn.execute("DELETE FROM devices WHERE device_id = ?", (device_id,))


def test_two_way_sync_deletion_all_scenarios():
    import json
    import sync_db

    samples = {p.name: p.read_bytes() for p in ensure_sample_photos()}
    img_a = samples["01_mountain_sunrise_original.jpg"]
    img_b = samples["02_mountain_sunrise_exact_copy.jpg"]
    img_c = samples["03_mountain_sunrise_burst.jpg"]
    img_d = samples["05_city_skyline_sharp.png"]

    dev_id = "test_android_companion_01"
    browser_dev_id = "test_browser_only_01"
    pair_tokens = []
    scan_ids = []

    try:
        # --- Scenario 2: Laptop-only deletion leaves phone untouched ---
        lap_scan = client.post(
            "/api/scan",
            files=[("files", ("lap.jpg", img_d, "image/jpeg"))],
            data={"blur_threshold": "100", "similarity_threshold": "10"},
        )
        assert lap_scan.status_code == 200
        lap_data = lap_scan.json()
        scan_ids.append(lap_data["session_id"])
        assert lap_data["photos"][0]["source_type"] == "laptop"

        lap_del = client.post(
            f"/api/sessions/{lap_data['session_id']}/cleanup",
            json={
                "photo_ids": [lap_data["photos"][0]["id"]],
                "confirm": True,
                "delete_scope": "laptop_only",
            },
        )
        assert lap_del.status_code == 200
        assert lap_del.json()["phone_sync_summary"]["phone_targeted"] == 0
        assert lap_del.json()["deletion_report"][0]["sync_status"] == sync_db.SYNC_STATUS_DELETED_LOCALLY

        # --- Scenario 4b: Browser-only device honestly refuses remote delete ---
        b_pair = client.post(
            "/api/phone/pair",
            json={
                "device_type": "iphone",
                "device_id": browser_dev_id,
                "connection_mode": "browser_only",
            },
        ).json()
        pair_tokens.append(b_pair["token"])
        client.post(
            f"/api/phone/pair/{b_pair['token']}/upload",
            files=[("files", ("safari_img.jpg", img_d, "image/jpeg"))],
        )
        b_scan = client.post(f"/api/phone/pair/{b_pair['token']}/scan", json={}).json()
        scan_ids.append(b_scan["session_id"])

        b_del = client.post(
            f"/api/sessions/{b_scan['session_id']}/cleanup",
            json={
                "photo_ids": [b_scan["photos"][0]["id"]],
                "confirm": True,
                "delete_scope": "laptop_and_phone",
                "confirm_phone_delete": True,
            },
        )
        assert b_del.status_code == 200
        assert b_del.json()["deletion_report"][0]["sync_status"] == sync_db.SYNC_STATUS_DELETION_FAILED
        assert "Browser transfer only" in b_del.json()["deletion_report"][0]["phone_message"]

        # --- Scenarios 1, 3, 4a, 5, 6, 7, 8: Authorized Android Companion ---
        p = client.post(
            "/api/phone/pair",
            json={
                "device_type": "android",
                "device_id": dev_id,
                "device_name": "Pixel Test",
                "connection_mode": "companion_api",
            },
        ).json()
        pair_tokens.append(p["token"])

        reg = client.post(
            "/api/devices/register",
            json={
                "device_id": dev_id,
                "device_name": "Pixel Test",
                "device_type": "android",
                "connection_mode": "companion_api",
                "supports_remote_delete": True,
                "permission_status": "granted",
                "pairing_token": p["token"],
            },
        )
        assert reg.status_code == 200

        up = client.post(
            f"/api/phone/pair/{p['token']}/upload",
            files=[
                ("files", ("IMG_1001.jpg", img_a, "image/jpeg")),
                ("files", ("IMG_1002.jpg", img_b, "image/jpeg")),
                ("files", ("IMG_1003.jpg", img_c, "image/jpeg")),
                ("files", ("IMG_1004.png", img_d, "image/png")),
            ],
            data={
                "source_asset_ids": json.dumps([
                    "content://media/external/images/media/1001",
                    "content://media/external/images/media/1002",
                    "content://media/external/images/media/1003",
                    "content://media/external/images/media/1004",
                ]),
                "source_paths": json.dumps([
                    "/DCIM/Camera/IMG_1001.jpg",
                    "/DCIM/Camera/IMG_1002.jpg",
                    "/DCIM/Camera/IMG_1003.jpg",
                    "/DCIM/Camera/IMG_1004.png",
                ]),
            },
        )
        assert up.status_code == 200
        assert up.json()["photo_count"] == 4

        scan = client.post(f"/api/phone/pair/{p['token']}/scan", json={}).json()
        scan_ids.append(scan["session_id"])
        photos_by_name = {ph["filename"]: ph for ph in scan["photos"]}
        assert photos_by_name["IMG_1002.jpg"]["source_asset_id"] == "content://media/external/images/media/1002"

        # Missing confirm_phone_delete must be rejected safely
        unconfirmed_phone = client.post(
            f"/api/sessions/{scan['session_id']}/cleanup",
            json={
                "photo_ids": [photos_by_name["IMG_1002.jpg"]["id"]],
                "confirm": True,
                "delete_scope": "laptop_and_phone",
                "confirm_phone_delete": False,
            },
        )
        assert unconfirmed_phone.status_code == 400

        # Scenario 1 & 5: Delete multiple duplicates -> Pending deletion -> Companion ack -> Deleted on source device
        multi_del = client.post(
            f"/api/sessions/{scan['session_id']}/cleanup",
            json={
                "photo_ids": [
                    photos_by_name["IMG_1002.jpg"]["id"],
                    photos_by_name["IMG_1003.jpg"]["id"],
                ],
                "confirm": True,
                "delete_scope": "laptop_and_phone",
                "confirm_phone_delete": True,
            },
        )
        assert multi_del.status_code == 200
        assert multi_del.json()["phone_sync_summary"]["pending_count"] == 2

        q_resp = client.get(f"/api/devices/{dev_id}/deletion-queue").json()
        assert len(q_resp["queue"]) == 2

        # Scenario 6: One deleted normally, one already_deleted on phone
        ack_resp = client.post(
            f"/api/devices/{dev_id}/deletion-ack",
            json={
                "results": [
                    {"queue_id": q_resp["queue"][0]["queue_id"], "outcome": "deleted"},
                    {"queue_id": q_resp["queue"][1]["queue_id"], "outcome": "already_deleted"},
                ]
            },
        )
        assert ack_resp.status_code == 200
        assert all(
            item["status"] == sync_db.SYNC_STATUS_DELETED_ON_SOURCE
            for item in ack_resp.json()["updated"]
        )

        # Scenario 4a: Deny device permissions before deleting IMG_1004.png
        client.post(f"/api/devices/{dev_id}/permission", json={"permission_status": "denied"})
        denied_del = client.post(
            f"/api/sessions/{scan['session_id']}/cleanup",
            json={
                "photo_ids": [photos_by_name["IMG_1004.png"]["id"]],
                "confirm": True,
                "delete_scope": "laptop_and_phone",
                "confirm_phone_delete": True,
            },
        )
        assert denied_del.status_code == 200
        assert denied_del.json()["deletion_report"][0]["sync_status"] == sync_db.SYNC_STATUS_DELETION_FAILED

        # Scenario 3: Disconnect phone before deleting IMG_1001.jpg -> Device disconnected -> Reconnect
        client.post(f"/api/devices/{dev_id}/permission", json={"permission_status": "granted"})
        client.post(f"/api/devices/{dev_id}/disconnect")
        disc_del = client.post(
            f"/api/sessions/{scan['session_id']}/cleanup",
            json={
                "photo_ids": [photos_by_name["IMG_1001.jpg"]["id"]],
                "confirm": True,
                "allow_keep_override": True,
                "delete_scope": "laptop_and_phone",
                "confirm_phone_delete": True,
            },
        )
        assert disc_del.status_code == 200
        assert disc_del.json()["deletion_report"][0]["sync_status"] == sync_db.SYNC_STATUS_DEVICE_DISCONNECTED

        # Reconnect resumes disconnected queue item back to Pending deletion
        reconn = client.post(f"/api/devices/{dev_id}/reconnect").json()
        assert len(reconn["pending_queue"]) >= 1
        assert reconn["pending_queue"][-1]["status"] == sync_db.SYNC_STATUS_PENDING_DELETE

        # Scenario 7 & 8: Reconnect and re-upload previously deleted photo -> tombstoned, does NOT reappear
        resync = client.post(
            f"/api/phone/pair/{p['token']}/upload",
            files=[("files", ("IMG_1002.jpg", img_b, "image/jpeg"))],
            data={
                "source_asset_ids": json.dumps(["content://media/external/images/media/1002"]),
            },
        )
        assert resync.status_code == 200
        assert resync.json()["newly_added_count"] == 0
        assert resync.json()["skipped_tombstoned_now"] == 1
    finally:
        for tok in pair_tokens:
            PAIRING_SESSIONS.pop(tok, None)
            pdir = UPLOADS_DIR / f"phone_{tok[:12]}"
            if pdir.exists():
                shutil.rmtree(pdir)
        for sid in scan_ids:
            _cleanup_session(sid)
        _cleanup_device_sync_records(dev_id)
        _cleanup_device_sync_records(browser_dev_id)
        _cleanup_device_sync_records("laptop_local")


def test_mixed_sources_laptop_android_iphone_cleanup():
    """Test scanning 5 laptop + 5 Android + 5 iPhone photos together with source-aware cleanup."""
    import json
    import io
    from PIL import Image
    import pillow_heif

    pillow_heif.register_heif_opener()

    samples = {p.name: p.read_bytes() for p in ensure_sample_photos()}
    sample_list = [samples[name] for name in sorted(samples.keys())]

    # Create a tiny HEIC photo for iPhone Safari test
    heic_buf = io.BytesIO()
    Image.new("RGB", (64, 64), color=(85, 110, 75)).save(heic_buf, format="HEIF")
    heic_bytes = heic_buf.getvalue()

    pair_tokens = []
    scan_ids = []
    android_dev = "test_mixed_android_01"
    iphone_dev = "test_mixed_iphone_01"

    try:
        # 1. Android pairing with 5 photos
        a_pair = client.post(
            "/api/phone/pair",
            json={"device_type": "android", "device_id": android_dev, "connection_mode": "browser_only"},
        ).json()
        pair_tokens.append(a_pair["token"])
        a_up = client.post(
            f"/api/phone/pair/{a_pair['token']}/upload",
            files=[
                ("files", ("and_1.jpg", sample_list[0], "image/jpeg")),
                ("files", ("and_2.jpg", sample_list[1], "image/jpeg")),
                ("files", ("and_3.jpg", sample_list[2], "image/jpeg")),
                ("files", ("and_4.png", sample_list[3], "image/png")),
                ("files", ("and_5.jpg", sample_list[4], "image/jpeg")),
            ],
        )
        assert a_up.status_code == 200
        assert a_up.json()["photo_count"] == 5

        # 2. iPhone pairing with 5 photos (including HEIC)
        i_pair = client.post(
            "/api/phone/pair",
            json={"device_type": "iphone", "device_id": iphone_dev, "connection_mode": "browser_only"},
        ).json()
        pair_tokens.append(i_pair["token"])
        i_up = client.post(
            f"/api/phone/pair/{i_pair['token']}/upload",
            files=[
                ("files", ("iph_1.jpg", sample_list[0], "image/jpeg")),
                ("files", ("iph_2.jpg", sample_list[5], "image/jpeg")),
                ("files", ("iph_3.jpg", sample_list[6], "image/jpeg")),
                ("files", ("iph_4.png", sample_list[3], "image/png")),
                ("files", ("iph_5.heic", heic_bytes, "image/heic")),
            ],
        )
        assert i_up.status_code == 200
        assert i_up.json()["photo_count"] == 5

        # 3. Upload 5 laptop photos + combine Android + iPhone pairings in one mixed scan
        mix_resp = client.post(
            "/api/scan",
            files=[
                ("files", ("lap_1.jpg", sample_list[0], "image/jpeg")),
                ("files", ("lap_2.jpg", sample_list[1], "image/jpeg")),
                ("files", ("lap_3.jpg", sample_list[2], "image/jpeg")),
                ("files", ("lap_4.png", sample_list[3], "image/png")),
                ("files", ("lap_5.jpg", sample_list[5], "image/jpeg")),
            ],
            data={
                "blur_threshold": "100",
                "similarity_threshold": "10",
                "pairing_tokens": json.dumps([a_pair["token"], i_pair["token"]]),
            },
        )
        assert mix_resp.status_code == 200
        mix_data = mix_resp.json()
        scan_ids.append(mix_data["session_id"])

        assert mix_data["source"] == "mixed"
        assert mix_data["stats"]["total_photos"] == 15
        assert mix_data["stats"]["source_counts"] == {"laptop": 5, "android": 5, "iphone": 5}
        assert mix_data["stats"]["initial_source_counts"] == {"laptop": 5, "android": 5, "iphone": 5}
        assert len(mix_data["charts"]["source_storage"]) == 3
        for item in mix_data["charts"]["source_storage"]:
            assert item["count"] == 5
            assert item["bytes"] > 0

        # Verify each source retained its exact source_type & cross-source duplicates detected
        by_name = {p["filename"]: p for p in mix_data["photos"]}
        assert by_name["lap_1.jpg"]["source_type"] == "laptop"
        assert by_name["and_1.jpg"]["source_type"] == "phone_android"
        assert by_name["iph_5.heic"]["source_type"] == "phone_iphone"
        assert mix_data["stats"]["exact_duplicate_groups"] >= 1

        # 4. Select 2 laptop, 2 Android, 2 iPhone photos for cleanup and confirm
        delete_ids = [
            by_name["lap_2.jpg"]["id"],
            by_name["lap_4.png"]["id"],
            by_name["and_2.jpg"]["id"],
            by_name["and_5.jpg"]["id"],
            by_name["iph_1.jpg"]["id"],
            by_name["iph_4.png"]["id"],
        ]
        del_resp = client.post(
            f"/api/sessions/{mix_data['session_id']}/cleanup",
            json={
                "photo_ids": delete_ids,
                "confirm": True,
                "allow_keep_override": True,
                "delete_scope": "laptop_only",
            },
        )
        assert del_resp.status_code == 200
        del_data = del_resp.json()
        assert del_data["deleted_count"] == 6
        updated = del_data["session"]
        assert updated["stats"]["total_photos"] == 9
        assert updated["stats"]["source_counts"] == {"laptop": 3, "android": 3, "iphone": 3}
        assert updated["stats"]["initial_source_counts"] == {"laptop": 5, "android": 5, "iphone": 5}
        assert updated["cleanup_history"][-1]["source_counts"] == {
            "laptop": 2,
            "android": 2,
            "iphone": 2,
        }
    finally:
        for tok in pair_tokens:
            PAIRING_SESSIONS.pop(tok, None)
            pdir = UPLOADS_DIR / f"phone_{tok[:12]}"
            if pdir.exists():
                shutil.rmtree(pdir)
        for sid in scan_ids:
            _cleanup_session(sid)
        _cleanup_device_sync_records(android_dev)
        _cleanup_device_sync_records(iphone_dev)
        _cleanup_device_sync_records("laptop_local")


def test_companion_pair_code_verify_auth_and_duplicate_precheck():
    """Verify Android & iOS pairing codes, header token auth, SHA-256 pre-check, and AI scan."""
    import hashlib
    import json

    samples = {p.name: p.read_bytes() for p in ensure_sample_photos()}
    sample_list = [samples[name] for name in sorted(samples.keys())]
    img_one = sample_list[0]
    img_two = sample_list[3]
    sha_one = hashlib.sha256(img_one).hexdigest()
    sha_two = hashlib.sha256(img_two).hexdigest()

    pair_tokens = []
    scan_ids = []
    android_dev = "test_companion_android_verify"
    iphone_dev = "test_companion_iphone_verify"

    try:
        # 1. Create pairing for Android & verify 6-char pairing code
        a_pair = client.post("/api/phone/pair", json={"device_type": "android"}).json()
        assert a_pair.get("pairing_code") and len(a_pair["pairing_code"]) == 6
        pair_tokens.append(a_pair["token"])

        a_verify = client.post(
            "/api/devices/pair/verify",
            json={
                "pairing_code": a_pair["pairing_code"],
                "device_id": android_dev,
                "device_name": "Pixel 8 Pro",
                "device_type": "android",
                "connection_mode": "companion_api",
                "supports_remote_delete": True,
                "permission_status": "granted",
            },
        )
        assert a_verify.status_code == 200
        a_vdata = a_verify.json()
        assert a_vdata["verified"] is True
        assert a_vdata["token"] == a_pair["token"]
        assert a_vdata["connection_mode"] == "companion_api"

        # 2. Reject mismatched Authorization header
        bad_auth = client.post(
            f"/api/phone/pair/{a_pair['token']}/check-duplicates",
            headers={"Authorization": "Bearer wrong_token"},
            json={"device_id": android_dev, "sha256_list": [sha_one]},
        )
        assert bad_auth.status_code == 401

        # 3. Upload photo once with valid bearer token + asset ID
        up_one = client.post(
            f"/api/phone/pair/{a_pair['token']}/upload",
            headers={"Authorization": f"Bearer {a_pair['token']}"},
            files=[("files", ("pixel_1.jpg", img_one, "image/jpeg"))],
            data={"source_asset_ids": json.dumps(["content://media/external/images/media/901"])},
        )
        assert up_one.status_code == 200
        assert up_one.json()["newly_added_count"] == 1

        # 4. Pre-upload SHA-256 check identifies already uploaded vs needing upload
        precheck = client.post(
            f"/api/phone/pair/{a_pair['token']}/check-duplicates",
            headers={"X-Pairing-Token": a_pair["token"]},
            json={"device_id": android_dev, "sha256_list": [sha_one, sha_two]},
        )
        assert precheck.status_code == 200
        pc_data = precheck.json()
        assert sha_one in pc_data["already_uploaded_hashes"]
        assert sha_two in pc_data["upload_needed_hashes"]

        # Re-uploading same source_asset_id is skipped cleanly
        retry_up = client.post(
            f"/api/phone/pair/{a_pair['token']}/upload",
            headers={"Authorization": f"Bearer {a_pair['token']}"},
            files=[("files", ("pixel_1.jpg", img_one, "image/jpeg"))],
            data={"source_asset_ids": json.dumps(["content://media/external/images/media/901"])},
        )
        assert retry_up.status_code == 200
        assert retry_up.json()["newly_added_count"] == 0
        assert retry_up.json()["skipped_already_synced"] == 1

        # 5. Pair & verify iPhone companion on the exact same backend
        i_pair = client.post("/api/phone/pair", json={"device_type": "iphone"}).json()
        pair_tokens.append(i_pair["token"])
        i_verify = client.post(
            "/api/devices/pair/verify",
            json={
                "pairing_code": i_pair["pairing_code"],
                "device_id": iphone_dev,
                "device_name": "iPhone 15 Pro",
                "device_type": "iphone",
                "connection_mode": "companion_api",
                "supports_remote_delete": True,
                "permission_status": "granted",
            },
        )
        assert i_verify.status_code == 200
        assert i_verify.json()["verified"] is True

        i_up = client.post(
            f"/api/phone/pair/{i_pair['token']}/upload",
            headers={"Authorization": f"Bearer {i_pair['token']}"},
            files=[("files", ("iphone_1.jpg", img_one, "image/jpeg"))],
            data={"source_asset_ids": json.dumps(["PHAsset-UUID-001"])},
        )
        assert i_up.status_code == 200

        # 6. Run combined AI scan across Android + iPhone companion devices
        comb = client.post(
            "/api/scan",
            data={
                "blur_threshold": "100",
                "similarity_threshold": "10",
                "pairing_tokens": json.dumps([a_pair["token"], i_pair["token"]]),
            },
        )
        assert comb.status_code == 200
        cdata = comb.json()
        scan_ids.append(cdata["session_id"])
        assert cdata["stats"]["source_counts"] == {"laptop": 0, "android": 1, "iphone": 1}
        assert cdata["stats"]["exact_duplicate_groups"] == 1
    finally:
        for tok in pair_tokens:
            PAIRING_SESSIONS.pop(tok, None)
            pdir = UPLOADS_DIR / f"phone_{tok[:12]}"
            if pdir.exists():
                shutil.rmtree(pdir)
        for sid in scan_ids:
            _cleanup_session(sid)
        _cleanup_device_sync_records(android_dev)
        _cleanup_device_sync_records(iphone_dev)


def test_admin_login_dashboard_user_management_and_logout(monkeypatch):
    """Verify PBKDF2 admin authentication, real dashboard stats, user management, and logout."""
    import secrets
    import admin_auth

    pw = "TestAdmin#2026"
    monkeypatch.setenv("DZ_ADMIN_EMAIL", "admin@duplicatezero.local")
    monkeypatch.setenv("DZ_ADMIN_USERNAME", "admin")
    monkeypatch.setenv("DZ_ADMIN_PASSWORD_HASH", admin_auth.hash_password(pw))
    monkeypatch.setenv("DZ_ADMIN_SIGNING_KEY", secrets.token_urlsafe(24))

    # 1. Protected routes reject unauthenticated access
    assert client.get("/api/admin/me").status_code == 401
    assert client.get("/api/admin/dashboard").status_code == 401

    # 2. Invalid credentials return 401
    bad_login = client.post(
        "/api/admin/login",
        json={"email": "admin", "password": "wrong_password", "remember_me": False},
    )
    assert bad_login.status_code == 401

    # 3. Valid login via username works and returns token
    good_login = client.post(
        "/api/admin/login",
        json={"email": "admin", "password": pw, "remember_me": True},
    )
    assert good_login.status_code == 200
    token = good_login.json()["token"]
    headers = {"Authorization": f"Bearer {token}"}
    assert client.get("/api/admin/me", headers=headers).status_code == 200

    # 4. Run a real scan and confirm dashboard reflects real stats
    samples_resp = client.post("/api/scan-samples", json={})
    assert samples_resp.status_code == 200
    sample_sid = samples_resp.json()["session_id"]

    try:
        dash = client.get("/api/admin/dashboard", headers=headers)
        assert dash.status_code == 200
        ddata = dash.json()
        assert ddata["summary"]["total_images_scanned"] >= 8
        assert ddata["summary"]["total_registered_users"] >= 1
        assert len(ddata["recent_activity"]) >= 1

        # 5. User management add + toggle
        add_res = client.post(
            "/api/admin/users",
            headers=headers,
            json={"name": "Asha Rao", "email": "asha@example.com", "role": "Photo Reviewer"},
        )
        assert add_res.status_code == 200
        assert any(u["email"] == "asha@example.com" for u in add_res.json()["users"])

        # 6. Logout revokes token immediately
        out_res = client.post("/api/admin/logout", headers=headers)
        assert out_res.status_code == 200
        assert client.get("/api/admin/dashboard", headers=headers).status_code == 401
    finally:
        _cleanup_session(sample_sid)
