"""
Duplicate and near-duplicate detection module for DuplicateZero.
Implements:
  - SHA-256 cryptographic hashing for exact byte-identical duplicates
  - Perceptual Hashing (pHash) and Difference Hashing (dHash) via ImageHash
  - Hamming Distance visual similarity comparison
  - Connected-component grouping for burst/resized/compressed near-duplicates
  - Smart KEEP vs REVIEW recommendation based on sharpness and resolution
"""

from __future__ import annotations

import hashlib
from collections import defaultdict
from typing import Any

import imagehash
from PIL import Image

from image_processor import format_bytes


def generate_sha256(file_bytes: bytes) -> str:
    """Compute SHA-256 hex digest for exact duplicate detection."""
    return hashlib.sha256(file_bytes).hexdigest()


def generate_phash(pil_image: Image.Image, hash_size: int = 8) -> str:
    """Compute perceptual hash (pHash) hex string using DCT frequency analysis."""
    return str(imagehash.phash(pil_image, hash_size=hash_size))


def generate_dhash(pil_image: Image.Image, hash_size: int = 8) -> str:
    """Compute difference hash (dHash) hex string using horizontal gradient differences."""
    return str(imagehash.dhash(pil_image, hash_size=hash_size))


def calculate_hamming_distance(hash_hex_a: str, hash_hex_b: str) -> int:
    """Compute bitwise Hamming distance between two ImageHash hex strings."""
    hash_a = imagehash.hex_to_hash(hash_hex_a)
    hash_b = imagehash.hex_to_hash(hash_hex_b)
    return int(hash_a - hash_b)


def calculate_similarity_percentage(
    phash_distance: int,
    dhash_distance: int,
    hash_bits: int = 64,
) -> float:
    """
    Convert pHash and dHash Hamming distances into an intuitive 0-100% similarity score.
    """
    avg_distance = (phash_distance + dhash_distance) / 2.0
    similarity = max(0.0, min(100.0, (1.0 - (avg_distance / float(hash_bits))) * 100.0))
    return round(similarity, 1)


def _quality_sort_key(photo: dict[str, Any]) -> tuple[float, int, int, int]:
    """
    Rank photos for smart KEEP recommendation:
      1. Higher Laplacian sharpness score
      2. Larger pixel area (width * height)
      3. Larger file size (less compression loss)
      4. Earlier upload order (negative index)
    """
    return (
        float(photo.get("sharpness_score", 0.0)),
        int(photo.get("width", 0)) * int(photo.get("height", 0)),
        int(photo.get("size_bytes", 0)),
        -int(photo.get("upload_index", 0)),
    )


def detect_exact_duplicates(photos: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """
    Group photos that have identical SHA-256 hashes.
    Recommends one photo to KEEP and marks the remaining copies as REVIEW.
    """
    buckets: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for photo in photos:
        buckets[photo["sha256"]].append(photo)

    exact_groups: list[dict[str, Any]] = []
    group_counter = 1

    for sha256_digest, items in buckets.items():
        if len(items) < 2:
            continue

        ranked = sorted(items, key=_quality_sort_key, reverse=True)
        keep_photo = ranked[0]
        review_photos = ranked[1:]
        savings_bytes = sum(item["size_bytes"] for item in review_photos)

        group_id = f"exact-{group_counter}"
        group_counter += 1

        group_items = []
        for idx, item in enumerate(ranked):
            role = "KEEP" if idx == 0 else "REVIEW"
            group_items.append(
                {
                    "photo_id": item["id"],
                    "filename": item["filename"],
                    "relative_path": item.get("relative_path", item["filename"]),
                    "folder_path": item.get("folder_path", ""),
                    "source_type": item.get("source_type", "laptop"),
                    "source_device_id": item.get("source_device_id"),
                    "source_device_name": item.get("source_device_name"),
                    "source_asset_id": item.get("source_asset_id"),
                    "source_path": item.get("source_path"),
                    "sync_status": item.get("sync_status", "Synced"),
                    "url": item["url"],
                    "size_bytes": item["size_bytes"],
                    "size_formatted": item["size_formatted"],
                    "width": item["width"],
                    "height": item["height"],
                    "sharpness_score": item["sharpness_score"],
                    "blur_category": item["blur_category"],
                    "sha256": item["sha256"],
                    "phash": item["phash"],
                    "dhash": item["dhash"],
                    "recommendation": role,
                    "similarity_percent": 100.0,
                    "phash_distance": 0,
                    "dhash_distance": 0,
                    "reason": (
                        "Original / primary copy selected to keep"
                        if role == "KEEP"
                        else "100% byte-identical SHA-256 duplicate"
                    ),
                }
            )

        exact_groups.append(
            {
                "group_id": group_id,
                "type": "exact",
                "sha256": sha256_digest,
                "count": len(group_items),
                "keep_photo_id": keep_photo["id"],
                "potential_savings_bytes": savings_bytes,
                "potential_savings_formatted": format_bytes(savings_bytes),
                "items": group_items,
            }
        )

    return exact_groups


def detect_near_duplicates(
    photos: list[dict[str, Any]],
    similarity_threshold: int = 10,
) -> list[dict[str, Any]]:
    """
    Group visually similar photos (burst shots, resized, or compressed copies)
    using pHash and dHash Hamming distances.

    Uses one canonical representative per unique SHA-256 hash so identical files
    are not redundantly compared against each other here.
    """
    threshold = max(1, min(32, int(similarity_threshold)))

    # Deduplicate by SHA-256 before perceptual comparison to avoid redundant hashing comparisons
    sha_representatives: dict[str, dict[str, Any]] = {}
    for photo in photos:
        sha = photo["sha256"]
        if sha not in sha_representatives:
            sha_representatives[sha] = photo
        else:
            if _quality_sort_key(photo) > _quality_sort_key(sha_representatives[sha]):
                sha_representatives[sha] = photo

    unique_photos = list(sha_representatives.values())
    n = len(unique_photos)
    if n < 2:
        return []

    # Union-Find to build connected components of visually similar photos
    parent = list(range(n))

    def find(x: int) -> int:
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(a: int, b: int) -> None:
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[rb] = ra

    pair_distances: dict[tuple[int, int], tuple[int, int]] = {}

    for i in range(n):
        for j in range(i + 1, n):
            p_dist = calculate_hamming_distance(unique_photos[i]["phash"], unique_photos[j]["phash"])
            d_dist = calculate_hamming_distance(unique_photos[i]["dhash"], unique_photos[j]["dhash"])

            # Match if primary pHash is within threshold OR dHash is within threshold and pHash is close
            is_similar = (p_dist <= threshold) or (d_dist <= threshold and p_dist <= threshold + 4)
            if is_similar:
                union(i, j)
                pair_distances[(i, j)] = (p_dist, d_dist)
                pair_distances[(j, i)] = (p_dist, d_dist)

    components: dict[int, list[int]] = defaultdict(list)
    for idx in range(n):
        components[find(idx)].append(idx)

    near_groups: list[dict[str, Any]] = []
    group_counter = 1

    for member_indices in components.values():
        if len(member_indices) < 2:
            continue

        # Sort members so sharpest & highest resolution photo is recommended as KEEP
        sorted_indices = sorted(
            member_indices,
            key=lambda idx: _quality_sort_key(unique_photos[idx]),
            reverse=True,
        )
        keep_idx = sorted_indices[0]
        keep_photo = unique_photos[keep_idx]

        review_savings = sum(unique_photos[idx]["size_bytes"] for idx in sorted_indices[1:])
        group_id = f"near-{group_counter}"
        group_counter += 1

        group_items = []
        similarities = []

        for pos, idx in enumerate(sorted_indices):
            item = unique_photos[idx]
            if pos == 0:
                p_dist, d_dist = 0, 0
                sim_pct = 100.0
                role = "KEEP"
                reason = f"Sharpest photo in group (Score: {item['sharpness_score']})"
            else:
                if (keep_idx, idx) in pair_distances:
                    p_dist, d_dist = pair_distances[(keep_idx, idx)]
                else:
                    p_dist = calculate_hamming_distance(keep_photo["phash"], item["phash"])
                    d_dist = calculate_hamming_distance(keep_photo["dhash"], item["dhash"])
                sim_pct = calculate_similarity_percentage(p_dist, d_dist)
                similarities.append(sim_pct)
                role = "REVIEW"
                reason = f"{sim_pct}% visually similar to recommended photo"

            group_items.append(
                {
                    "photo_id": item["id"],
                    "filename": item["filename"],
                    "relative_path": item.get("relative_path", item["filename"]),
                    "folder_path": item.get("folder_path", ""),
                    "source_type": item.get("source_type", "laptop"),
                    "source_device_id": item.get("source_device_id"),
                    "source_device_name": item.get("source_device_name"),
                    "source_asset_id": item.get("source_asset_id"),
                    "source_path": item.get("source_path"),
                    "sync_status": item.get("sync_status", "Synced"),
                    "url": item["url"],
                    "size_bytes": item["size_bytes"],
                    "size_formatted": item["size_formatted"],
                    "width": item["width"],
                    "height": item["height"],
                    "sharpness_score": item["sharpness_score"],
                    "blur_category": item["blur_category"],
                    "sha256": item["sha256"],
                    "phash": item["phash"],
                    "dhash": item["dhash"],
                    "recommendation": role,
                    "similarity_percent": sim_pct,
                    "phash_distance": p_dist,
                    "dhash_distance": d_dist,
                    "reason": reason,
                }
            )

        avg_similarity = round(sum(similarities) / len(similarities), 1) if similarities else 100.0

        near_groups.append(
            {
                "group_id": group_id,
                "type": "near",
                "count": len(group_items),
                "keep_photo_id": keep_photo["id"],
                "avg_similarity_percent": avg_similarity,
                "potential_savings_bytes": review_savings,
                "potential_savings_formatted": format_bytes(review_savings),
                "items": group_items,
            }
        )

    return near_groups
