# DuplicateZero – Smart Photo Cleaner & Storage Optimizer

> **Find Duplicates. Remove Clutter. Reclaim Your Space.**

DuplicateZero is a modern, privacy-first local web application built with **React, Vite, Tailwind CSS, and FastAPI** that scans uploaded photographs using computer vision and cryptographic hashing to identify exact duplicates, near-duplicate bursts/edits, and blurry shots—helping users safely reclaim storage without losing important memories.

---

## Key Features

- **Dashboard Overview**: Live metrics for total photos scanned, exact duplicates, near-duplicate groups, blurry photos, total storage footprint, estimated savable space, interactive donut/bar charts, and searchable photo explorer.
- **Drag-and-Drop Photo Scan**: Supports multiple **JPG, JPEG, PNG, and WEBP** uploads with file validation, live previews, adjustable thresholds, progress tracking, and a built-in **8-photo local sample test dataset**.
- **Exact Duplicate Detection (`SHA-256`)**: Groups byte-identical files regardless of filename and protects one original as `KEEP`.
- **Near-Duplicate Detection (`pHash` + `dHash` + Hamming Distance)**: Clusters burst photos, resized copies, and compressed variants using 64-bit perceptual and difference hashes.
- **Blur Detection (`OpenCV Laplacian Variance`)**: Scores focus sharpness and categorizes photos into **Clear**, **Slightly Blurry**, and **Very Blurry**, with live threshold tuning.
- **Smart Recommendations**: Automatically selects the sharpest, highest-detail image in each duplicate cluster as **KEEP** and flags others as **REVIEW**.
- **Side-by-Side Comparison**: Inspect duplicate groups or any two selected photos side-by-side with dimensions, file size, sharpness score, Hamming distance, and similarity percentage.
- **Storage Optimizer & Safe Cleanup**: Preview selected photos, download selected photos as a **ZIP** archive, export full **CSV** scan/cleanup reports, and remove files only after explicit user confirmation.
- **Scan History**: Track and revisit previous scan sessions created during your current application run.
- **Light & Dark Studio Modes**: Designed with an editorial palette (`#35452D`, `#A8B69A`, `#F7F5EC`, `#E9E4D5`, `#252A23`).

---

## Project Structure

```text
Smart_AI_Photo_Cleaner/
├── backend/
│   ├── main.py                # FastAPI server, endpoints, session & safety checks
│   ├── image_processor.py     # Validation, EXIF normalization, local file storage
│   ├── duplicate_detector.py  # SHA-256, pHash, dHash, Hamming distance, grouping
│   ├── blur_detector.py       # OpenCV Laplacian variance sharpness classification
│   ├── sample_generator.py    # Generates realistic local sample test images
│   ├── test_backend.py        # Automated pytest API & CV verification suite
│   └── requirements.txt       # Python dependencies
├── frontend/
│   ├── src/
│   │   ├── assets/            # Brand SVG logo
│   │   ├── components/        # Sidebar, StatCard, Charts, PhotoCard, Modals, Toast
│   │   ├── pages/             # All 9 application pages
│   │   ├── utils/             # Sorting, search, and byte formatting helpers
│   │   ├── api.js             # Local FastAPI client + upload progress tracker
│   │   ├── App.jsx            # Main application shell & state orchestration
│   │   ├── main.jsx
│   │   └── index.css          # Tailwind CSS v4 theme tokens & animations
│   ├── index.html
│   ├── package.json
│   └── vite.config.js         # Vite dev server + /api & /uploads proxy to port 8000
├── sample_photos/             # 8 real test images (exact copy, burst, webp, blurry)
├── uploads/                   # Temporary local scan workspace (gitignored)
├── app.py                     # Legacy Flask prototype (preserved untouched)
├── static/                    # Legacy Flask static assets (preserved untouched)
├── templates/                 # Legacy Flask template (preserved untouched)
├── .gitignore
└── README.md
```

---

## Prerequisites (macOS)

- **Python 3.10+** (tested on Python 3.14)
- **Node.js 18+** & **npm** (tested on Node 26 / npm 11)
- **VS Code** & macOS **Terminal**

---

## Step-by-Step Setup & Run Instructions (macOS + VS Code)

### Option 1: Open Multi-Root Workspace in VS Code (Recommended)
1. Open **`DuplicateZero.code-workspace`** in VS Code (File → Open Workspace from File...), which displays **Frontend (React + Vite)** and **Backend (Python + FastAPI)** as clean separate folders in your Explorer.
2. Press **`Cmd + Shift + P`** → type **`Tasks: Run Task`** → choose **`Start DuplicateZero (Backend + Frontend)`**.
   - VS Code automatically starts FastAPI on `http://127.0.0.1:8000` and React/Vite on `http://localhost:5173` in two dedicated terminals!
3. Open **`http://localhost:5173`** in your browser.

### Option 2: Separate VS Code Windows or Two Split Terminals
You can also open `backend/` and `frontend/` in two completely separate VS Code windows (`File → Open Folder...`), or two split terminals:

1. **Terminal 1 — Start the FastAPI Backend**
   ```bash
   cd backend
   python3 -m venv .venv
   source .venv/bin/activate
   pip install -r requirements.txt
   uvicorn main:app --reload --host 0.0.0.0 --port 8000
   ```
   > If `.venv` is already created, you only need:
   > ```bash
   > cd backend && source .venv/bin/activate && uvicorn main:app --reload --host 0.0.0.0 --port 8000
   > ```
   Verify the backend is live at `http://127.0.0.1:8000/api/health`.

2. **Terminal 2 — Start the React + Vite Frontend**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   Open the URL shown by Vite in your browser: **`http://localhost:5173`**

---

## Connect My Phone (Android & iPhone Wi-Fi Sync)

1. Connect your **MacBook** and your **Android phone or iPhone** to the **same Wi-Fi network**.
2. Click **Connect My Phone** in DuplicateZero and choose **Connect Android** or **Connect iPhone**.
3. Scan the displayed **QR Code** with your phone's Camera app.
4. On your phone, tap **SELECT PHOTOS** (grant Photo Library / Gallery permission when asked), choose your photos (supports **JPG, JPEG, PNG, WEBP, and HEIC**), and tap **UPLOAD PHOTOS**.
5. Watch the photos appear live on your laptop, then click **START SMART SCAN**.

> **iPhone Safari & Privacy Notes:** Web browsers on iOS and Android do not allow websites to access your entire private photo library automatically; users explicitly pick the photos they want to share. All transfers happen strictly over your local Wi-Fi network with 15-minute expiring pairing tokens, and photos are never deleted from your phone.

---

## Testing DuplicateZero

### Option A: Built-in Sample Test Images (Fastest)
1. Click **"Load Sample Photos"** on the Dashboard (or **"Scan Built-in Sample Photos"** on the Scan Photos page).
2. DuplicateZero runs its real computer vision pipeline on the 8 test images stored in `sample_photos/`:
   - `01_mountain_sunrise_original.jpg` & `02_mountain_sunrise_exact_copy.jpg` → **Exact Duplicate (SHA-256)**
   - `03_mountain_sunrise_burst.jpg` & `04_mountain_sunrise_resized.webp` → **Near Duplicates (pHash/dHash)**
   - `05_city_skyline_sharp.png` vs `06_city_skyline_blurry.jpg` → **Very Blurry** detection
   - `07_botanical_leaf_sharp.jpg` vs `08_botanical_leaf_soft_blur.jpg` → **Slightly Blurry + Near Duplicate**
3. Explore **Duplicate Photos**, **Near Duplicates**, **Blurry Photos**, **Compare Photos**, **Storage Optimizer**, and **Scan History**.

### Option B: Upload Your Own Photos
1. Go to **Scan Photos** and drag-and-drop any mix of `.jpg`, `.jpeg`, `.png`, and `.webp` files.
2. Adjust Blur or Hamming Distance thresholds as desired and click **Start Smart Scan**.

### Running Automated Backend Tests
```bash
cd backend
source .venv/bin/activate
pytest -v test_backend.py
```

---

## Safety Guarantees

- **100% Local Processing**: Images are analyzed locally on your machine; no photos are uploaded to external APIs.
- **Protected Originals**: The sharpest/best copy in every duplicate group is marked **KEEP** and cannot be bulk-selected for deletion.
- **Explicit Confirmation**: Files are never deleted automatically—deletion requires reviewing thumbnails and checking the confirmation box inside the **Confirm Photo Cleanup** dialog.
