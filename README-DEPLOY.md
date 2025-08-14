# Penalty Shootout — Admin Controlled (Render Deploy)

This repo is ready for one-click deployment on **Render.com**.

## Quick Deploy (beginner-friendly)

1. Create a GitHub account if you don't have one.
2. Click "New" → create a new PUBLIC repo (e.g., `penalty-admin`).
3. Upload ALL files/folders from this directory to that repo (do not upload the zip itself).
4. Go to https://render.com → Sign up / Log in.
5. In the Render dashboard: **New +** → **Blueprint** (YAML).
6. Paste the contents of `render.yaml` (from this repo) when asked, OR connect the GitHub repo and select the blueprint file.
7. When the service appears, open its settings and set an environment variable:
   - **ADMIN_KEY** = (choose a strong secret, e.g. `MySecret_94731`)
8. Click **Deploy**. Wait until it shows **Live**.
9. You will get a public URL, e.g. `https://penalty-admin.onrender.com`

## Using the App

- Admin panel:
  - `https://YOUR_URL/admin?key=YOUR_ADMIN_KEY`
  - Create a room → get Player 1 & Player 2 links → share them.
  - Share the viewer link with your channel for live watching.

- Player pages: use the 2 generated links from the admin panel (they contain tokens).
- Viewer page: `/watch/<roomId>` (link shown in admin panel).

## Notes
- `render.yaml` sets `ADMIN_KEY` as a secret (`sync: false`) so you must set it in the dashboard.
- Plan is set to **free** for testing.
