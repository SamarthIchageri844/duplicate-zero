
from flask import Flask, render_template, request, jsonify
import cv2
import numpy as np
import hashlib

app = Flask(__name__)


# Create a perceptual hash for an image
def get_phash(image):

    resized = cv2.resize(image, (32, 32))

    dct = cv2.dct(np.float32(resized))

    low_frequency = dct[:8, :8]

    median = np.median(low_frequency[1:, 1:])

    hash_bits = low_frequency > median

    return hash_bits.flatten()


# Compare two image hashes
def compare_hashes(hash1, hash2):

    return np.count_nonzero(hash1 != hash2)


@app.route("/")
def home():
    return render_template("index.html")


@app.route("/analyze", methods=["POST"])
def analyze():

    photos = request.files.getlist("photos")

    total_photos = len(photos)

    duplicate_count = 0
    blurry_count = 0
    large_count = 0
    similar_count = 0

    seen_hashes = set()
    image_hashes = []

    total_size = 0

    for photo_index, photo in enumerate(photos):

        image_bytes = photo.read()

        if not image_bytes:
            continue

        file_size = len(image_bytes)
        total_size += file_size

        # Detect large images
        if file_size > 2 * 1024 * 1024:
            large_count += 1

        # Detect exact duplicates
        md5_hash = hashlib.md5(image_bytes).hexdigest()

        if md5_hash in seen_hashes:
            duplicate_count += 1
        else:
            seen_hashes.add(md5_hash)

        # Decode image
        image_array = np.frombuffer(image_bytes, np.uint8)

        image = cv2.imdecode(
            image_array,
            cv2.IMREAD_GRAYSCALE
        )

        if image is None:
            continue

        # Detect blurry images
        blur_value = cv2.Laplacian(
            image,
            cv2.CV_64F
        ).var()

        if blur_value < 100:
            blurry_count += 1

        # Generate perceptual hash
        photo_hash = get_phash(image)
        image_hashes.append({
            "hash": photo_hash,
            "md5": md5_hash,
            "index": photo_index
        })

    # Detect similar photos
    similar_pairs = 0
    similar_matches = []

    for i in range(len(image_hashes)):
        for j in range(i + 1, len(image_hashes)):

            first = image_hashes[i]
            second = image_hashes[j]

            if first["md5"] == second["md5"]:
                continue

            difference = compare_hashes(
                first["hash"],
                second["hash"]
            )
        if difference <= 10:

            similar_pairs += 1

            similar_matches.append({
                "first": first["index"],
                "second": second["index"],
                "difference": int(difference)
            })

    for i in range(len(image_hashes)):

        for j in range(i + 1, len(image_hashes)):

            first = image_hashes[i]
            second = image_hashes[j]

            # Skip exact duplicates
            if first["md5"] == second["md5"]:
                continue

            difference = compare_hashes(
                first["hash"],
                second["hash"]
            )

            if difference <= 10:
                similar_pairs += 1

    return jsonify({


        "total": total_photos,
        "duplicates": duplicate_count,
        "similar": similar_pairs,
        "similar_matches": similar_matches,
        "blurry": blurry_count,
        "large": large_count,
        "storage": round(
            total_size / (1024 * 1024), 2
        )

    })


if __name__ == "__main__":
    app.run(debug=True)
