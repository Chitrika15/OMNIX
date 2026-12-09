# OMNIX (simulated MVP)
Run: `pip install -r requirements.txt` then `uvicorn main:app --reload`
Open http://localhost:8000 (API docs: /docs). Python 3.9+. The 3D view needs internet for three.js.
Demo: Run demo, read the findings, click a 3D node, approve, watch stock and budget change.
Predictions are simple rules on synthetic data. No real purchase, payment or delivery happens.

## Approvals, reports, Gemini
Each order creates five approval items; it executes only when all are approved.
PDF: Insights page. Gemini is optional: export GEMINI_API_KEY and GEMINI_MODEL (see .env.example). It only answers commands the rules do not match.
If you ran the earlier version, delete omnix.db (or legacy nexus.db) first.

## React frontend (main UI)
Terminal 1: `pip install -r requirements.txt` then `uvicorn main:app --reload`
Terminal 2: `cd frontend && npm install && npm run dev`, then open http://localhost:5173
Needs Node 18+. The older page at :8000 still works. API list: API.md; try requests at :8000/docs.
