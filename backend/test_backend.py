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
