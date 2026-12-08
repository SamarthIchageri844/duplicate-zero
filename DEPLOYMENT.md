# Deploying DuplicateZero

DuplicateZero consists of a **React + Vite** frontend and a **Python FastAPI + OpenCV + ImageHash + Pillow-HEIF** computer vision backend.

Because the backend processes images with OpenCV/NumPy/Pillow and holds active scan sessions and QR phone-sync sessions in memory and local `uploads/` storage, the cleanest production deployment is **Option A (Single Container on Render)**, or **Option B (Vercel Frontend + Render Backend)**.

---

## Option A: Deploy Full App on Render (Recommended — 1 Service, Zero CORS Issues)

Your repository already includes [`Dockerfile`](Dockerfile), [`render.yaml`](render.yaml), and [`backend/requirements-prod.txt`](backend/requirements-prod.txt), and FastAPI automatically serves the built `frontend/dist` app at `/`.

1. Push this folder to a **GitHub** repository:
   ```bash
   cd /Users/arpithaudoji/Desktop/Smart_AI_Photo_Cleaner
   git init
   git add .
   git commit -m "DuplicateZero ready for deployment"
   git branch -M main
   git remote add origin <YOUR_GITHUB_REPO_URL>
   git push -u origin main
   ```
2. Sign in to [Render](https://render.com) with GitHub.
3. Click **New + → Blueprint** and select your repository.
4. Render detects `render.yaml` and builds the Docker image (React frontend + FastAPI backend together).
5. Open your generated `https://<your-app>.onrender.com` URL — Connect My Phone QR codes will automatically use your live HTTPS URL!

---

## Option B: Split Deployment (Render Backend + Vercel Frontend)

Since **Vercel CLI** is already logged in on this Mac (`vercel whoami`), you can host the frontend on Vercel and the Python backend on Render:

1. Deploy `backend/` to **Render** (using `Dockerfile` or Python Web Service `pip install -r backend/requirements-prod.txt` and `uvicorn main:app --host 0.0.0.0 --port $PORT`).
2. In Render environment variables, set:
   ```text
   CORS_ORIGINS=https://your-vercel-app.vercel.app
   ```
3. Deploy `frontend/` from Terminal using Vercel CLI with your Render backend URL:
   ```bash
   cd /Users/arpithaudoji/Desktop/Smart_AI_Photo_Cleaner/frontend
   VITE_API_BASE=https://<your-render-backend>.onrender.com vercel --prod
   ```
   *(Or set `VITE_API_BASE` inside the Vercel Project Dashboard → Settings → Environment Variables.)*
