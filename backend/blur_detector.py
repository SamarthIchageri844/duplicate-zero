"""
Blur detection module using OpenCV's Laplacian Variance method.
Calculates sharpness scores and classifies images into Clear, Slightly Blurry, or Very Blurry.
"""

from __future__ import annotations

from typing import Any

import cv2
import numpy as np


def calculate_laplacian_variance(gray_image: np.ndarray) -> float:
    """
    Compute the variance of the Laplacian of a grayscale image.
    Higher values indicate sharper edges and clearer focus.
    """
    if gray_image is None or gray_image.size == 0:
        return 0.0

    laplacian = cv2.Laplacian(gray_image, cv2.CV_64F)
    variance = float(laplacian.var())
    return round(variance, 2)


def categorize_blur(sharpness_score: float, blur_threshold: float = 100.0) -> dict[str, Any]:
    """
    Categorize an image based on its Laplacian variance score and configurable threshold.

    Categories:
      - Clear: sharpness_score >= blur_threshold
      - Slightly Blurry: blur_threshold * 0.45 <= sharpness_score < blur_threshold
      - Very Blurry: sharpness_score < blur_threshold * 0.45
    """
    threshold = max(10.0, float(blur_threshold))
    very_blurry_cutoff = threshold * 0.45

    if sharpness_score < very_blurry_cutoff:
        category = "Very Blurry"
        is_blurry = True
    elif sharpness_score < threshold:
        category = "Slightly Blurry"
        is_blurry = True
    else:
        category = "Clear"
        is_blurry = False

    return {
        "sharpness_score": round(float(sharpness_score), 2),
        "blur_category": category,
        "is_blurry": is_blurry,
        "blur_threshold_used": threshold,
    }


def analyze_blur(gray_image: np.ndarray, blur_threshold: float = 100.0) -> dict[str, Any]:
    """Run full Laplacian blur detection and categorization on a grayscale image."""
    score = calculate_laplacian_variance(gray_image)
    return categorize_blur(score, blur_threshold=blur_threshold)
