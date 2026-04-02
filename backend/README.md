# Sprite Workshop Backend

This backend is a small FastAPI service for:

- splitting a single uploaded image into separate sprite PNG crops
- building a sprite sheet from multiple uploaded images

## Structure

- `app/main.py`: FastAPI entrypoint
- `app/schemas.py`: request/response models
- `app/services/splitter.py`: local sprite splitting pipeline
- `app/services/sheet_builder.py`: sprite sheet generation
- `app/utils/images.py`: image loading and PNG/base64 helpers

## Run locally

```powershell
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

## API endpoints

- `GET /api/health`
- `POST /api/split`
- `POST /api/sprite-sheet`

## Render deployment

This backend is prepared for Render with [render.yaml](C:\Users\stupi\Documents\Olo\backend\render.yaml).

Recommended Render settings:

- Service type: `Web Service`
- Runtime: `Python`
- Root directory: `backend`
- Build command: `pip install -r requirements.txt`
- Start command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- Python version: `3.11.9`

Recommended environment variables:

- `CORS_ORIGINS`
  Example:
  `https://sprite-workshop.com,https://www.sprite-workshop.com,https://olo-lyart.vercel.app`

## Vercel note

Yes, if you later deploy this backend on Vercel, you will need to change deployment settings.

The current site is a static frontend. A Python backend means one of these later:

1. Deploy the backend separately on Render, Railway, Fly.io, or another Python host.
2. Reconfigure Vercel to use Python serverless functions or a backend route layout.
3. Split frontend and backend into separate deploy targets.

For the cleanest path later, I would usually keep:

- frontend on Vercel
- Python backend on a service better suited for OpenCV/model workloads

That is usually easier than forcing heavy image processing into Vercel serverless functions.
