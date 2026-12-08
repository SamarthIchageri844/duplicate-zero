"""
Sample photo generator for DuplicateZero testing and demonstration.
Creates realistic high-detail synthetic scenes plus exact copies, burst variations,
compressed/resized variants, and out-of-focus blurred shots in sample_photos/.
"""

from __future__ import annotations

import shutil
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageEnhance, ImageFilter

BASE_DIR = Path(__file__).resolve().parent.parent
SAMPLE_DIR = BASE_DIR / "sample_photos"


def _draw_mountain_scene(width: int = 960, height: int = 640) -> np.ndarray:
    """Create a detailed mountain sunrise landscape with crisp edges and textures."""
    img = np.zeros((height, width, 3), dtype=np.uint8)

    # Warm sky gradient (BGR)
    for y in range(height):
        t = y / height
        b = int(190 * (1 - t) + 120 * t)
        g = int(175 * (1 - t) + 165 * t)
        r = int(150 * (1 - t) + 235 * t)
        img[y, :] = (b, g, r)

    # Sun glow
    cv2.circle(img, (int(width * 0.72), int(height * 0.28)), 58, (140, 220, 255), -1)
    cv2.circle(img, (int(width * 0.72), int(height * 0.28)), 38, (195, 245, 255), -1)

    # Distant mountain range
    pts_far = np.array(
        [
            [0, height],
            [0, 380],
            [140, 290],
            [290, 360],
            [470, 230],
            [640, 335],
            [810, 255],
            [width, 320],
            [width, height],
        ],
        dtype=np.int32,
    )
    cv2.fillPoly(img, [pts_far], (105, 118, 92))

    # Foreground pine ridge
    pts_near = np.array(
        [
            [0, height],
            [0, 450],
            [180, 390],
            [350, 460],
            [560, 370],
            [740, 435],
            [width, 395],
            [width, height],
        ],
        dtype=np.int32,
    )
    cv2.fillPoly(img, [pts_near], (45, 69, 53))

    # Crisp pine tree silhouettes & lake reflection lines for high Laplacian texture
    rng = np.random.default_rng(42)
    for x in range(25, width - 25, 28):
        tree_h = int(rng.integers(32, 68))
        base_y = int(475 + rng.integers(-15, 25))
        tree_pts = np.array(
            [[x, base_y - tree_h], [x - 13, base_y], [x + 13, base_y]],
            dtype=np.int32,
        )
        cv2.fillPoly(img, [tree_pts], (28, 48, 36))

    # Foreground reflective water
    cv2.rectangle(img, (0, 500), (width, height), (88, 98, 72), -1)
    for y in range(510, height, 7):
        x1 = int(rng.integers(30, 250))
        x2 = int(rng.integers(x1 + 90, width - 30))
        cv2.line(img, (x1, y), (x2, y), (165, 195, 185), 2)

    return img


def _draw_city_skyline(width: int = 960, height: int = 640) -> np.ndarray:
    """Create a crisp architectural skyline with high-contrast window grids."""
    img = np.zeros((height, width, 3), dtype=np.uint8)
    for y in range(height):
        t = y / height
        img[y, :] = (int(225 - 60 * t), int(215 - 50 * t), int(195 - 35 * t))

    buildings = [
        (40, 240, 145, (62, 72, 55)),
        (170, 170, 295, (48, 60, 42)),
        (285, 210, 410, (74, 84, 65)),
        (400, 120, 535, (42, 54, 38)),
        (525, 195, 665, (65, 75, 58)),
        (655, 150, 795, (50, 64, 45)),
        (785, 230, 920, (70, 80, 60)),
    ]
    for x1, y1, x2, color in buildings:
        cv2.rectangle(img, (x1, y1), (x2, height - 40), color, -1)
        cv2.rectangle(img, (x1, y1), (x2, height - 40), (32, 38, 30), 2)
        for wy in range(y1 + 18, height - 60, 24):
            for wx in range(x1 + 14, x2 - 14, 20):
                cv2.rectangle(img, (wx, wy), (wx + 10, wy + 13), (200, 224, 218), -1)

    cv2.rectangle(img, (0, height - 40), (width, height), (38, 42, 36), -1)
    return img


def _draw_botanical_scene(width: int = 960, height: int = 640) -> np.ndarray:
    """Create a macro botanical leaf pattern with fine veins."""
    img = np.full((height, width, 3), (236, 244, 246), dtype=np.uint8)
    center_x, center_y = width // 2, height // 2

    # Subtle background bokeh circles
    cv2.circle(img, (180, 160), 95, (212, 228, 220), -1)
    cv2.circle(img, (790, 480), 120, (205, 224, 214), -1)

    # Leaf shape
    cv2.ellipse(img, (center_x, center_y), (290, 145), -18, 0, 360, (56, 98, 62), -1)
    cv2.ellipse(img, (center_x, center_y), (290, 145), -18, 0, 360, (38, 70, 42), 4)

    # Central stem & crisp veins
    cv2.line(img, (190, 425), (770, 215), (168, 202, 160), 5)
    for i in range(-5, 6):
        vx = center_x + i * 42
        vy = int(center_y - i * 15)
        cv2.line(img, (vx, vy), (vx + 45, vy - 70), (156, 194, 150), 2)
        cv2.line(img, (vx, vy), (vx - 30, vy + 75), (156, 194, 150), 2)

    return img


def ensure_sample_photos() -> list[Path]:
    """
    Generate sample photos on disk if they do not already exist.
    Returns a sorted list of sample image file paths.
    """
    SAMPLE_DIR.mkdir(parents=True, exist_ok=True)
    expected_files = [
        "01_mountain_sunrise_original.jpg",
        "02_mountain_sunrise_exact_copy.jpg",
        "03_mountain_sunrise_burst.jpg",
        "04_mountain_sunrise_resized.webp",
        "05_city_skyline_sharp.png",
        "06_city_skyline_blurry.jpg",
        "07_botanical_leaf_sharp.jpg",
        "08_botanical_leaf_soft_blur.jpg",
    ]
    if all((SAMPLE_DIR / name).exists() for name in expected_files):
        return [SAMPLE_DIR / name for name in expected_files]

    # 1. Mountain Sunrise Original (JPG)
    mountain_bgr = _draw_mountain_scene()
    mountain_rgb = Image.fromarray(cv2.cvtColor(mountain_bgr, cv2.COLOR_BGR2RGB))
    p1 = SAMPLE_DIR / expected_files[0]
    mountain_rgb.save(p1, format="JPEG", quality=95)

    # 2. Exact byte-for-byte duplicate
    p2 = SAMPLE_DIR / expected_files[1]
    shutil.copyfile(p1, p2)

    # 3. Burst variant (slight crop + slight warmth boost)
    burst = mountain_rgb.crop((14, 8, 946, 632)).resize((960, 640), Image.Resampling.LANCZOS)
    burst = ImageEnhance.Color(burst).enhance(1.12)
    p3 = SAMPLE_DIR / expected_files[2]
    burst.save(p3, format="JPEG", quality=92)

    # 4. Resized & WEBP compressed near-duplicate
    resized_webp = mountain_rgb.resize((720, 480), Image.Resampling.LANCZOS)
    p4 = SAMPLE_DIR / expected_files[3]
    resized_webp.save(p4, format="WEBP", quality=78)

    # 5. City Skyline Sharp (PNG)
    city_bgr = _draw_city_skyline()
    city_rgb = Image.fromarray(cv2.cvtColor(city_bgr, cv2.COLOR_BGR2RGB))
    p5 = SAMPLE_DIR / expected_files[4]
    city_rgb.save(p5, format="PNG")

    # 6. City Skyline Very Blurry (Gaussian blur)
    city_blurry = city_rgb.filter(ImageFilter.GaussianBlur(radius=6.5))
    p6 = SAMPLE_DIR / expected_files[5]
    city_blurry.save(p6, format="JPEG", quality=88)

    # 7. Botanical Leaf Sharp
    leaf_bgr = _draw_botanical_scene()
    leaf_rgb = Image.fromarray(cv2.cvtColor(leaf_bgr, cv2.COLOR_BGR2RGB))
    p7 = SAMPLE_DIR / expected_files[6]
    leaf_rgb.save(p7, format="JPEG", quality=95)

    # 8. Botanical Leaf Slightly Blurry
    leaf_soft = leaf_rgb.filter(ImageFilter.GaussianBlur(radius=2.2))
    p8 = SAMPLE_DIR / expected_files[7]
    leaf_soft.save(p8, format="JPEG", quality=88)

    return [SAMPLE_DIR / name for name in expected_files]
