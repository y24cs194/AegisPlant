# Deploying AegisPlant

This is a full-stack app (Express + SQLite + Python forecasting + React), so it needs a host that runs a Node server. A static host such as Netlify Drop will not work.

## Option A: Render (simplest, free tier)
1. Push this folder to a GitHub repository.
2. On render.com choose New > Blueprint, pick the repo. `render.yaml` and the `Dockerfile` do the rest.
3. When asked, enter `GEMINI_API_KEY` (from aistudio.google.com/apikey).
4. Open the URL Render gives you (first build takes a few minutes).

## Option B: Google Cloud Run (what AI Studio uses)
```
gcloud run deploy aegisplant --source . --region asia-south1 --allow-unauthenticated --set-env-vars GEMINI_API_KEY=YOUR_KEY
```

## Option C: Any Docker host
```
docker build -t aegisplant .
docker run -p 8080:8080 -e GEMINI_API_KEY=YOUR_KEY aegisplant
```
Then open http://localhost:8080.

## Notes
- Without a valid `GEMINI_API_KEY` the app still runs; the assistant falls back to the local Python rules engine (see `server.ts`).
- The SQLite file lives inside the container. On free tiers it resets on redeploy and re-seeds from `datasets/`, so edits made in the app are not permanent.
- Never commit your real key. `.env*` is already git-ignored.
