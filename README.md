# Etudya

Full-stack web platform combining a private tutoring marketplace, live online classrooms, and an educational book store with delivery routing.

## Main Modules

- **Tutoring Marketplace:** Search tutors by subject, city, and district across all 81 provinces, book trial lessons, and manage schedules and appointments.
- **Live Classroom:** Video sessions (LiveKit / Agora / Zoom), interactive whiteboard (Excalidraw), and real-time classroom chat (Centrifugo).
- **Etu AI Assistant:** Integrated support assistant available via the floating widget and dedicated `/etu` page with conversation switching.
- **Book Store & Supplier Sync:** E-commerce for study materials and books, inventory ledger, and B2B supplier catalog synchronization.
- **Delivery & Route Optimization:** Courier route planning with OSRM / VROOM and live order tracking.
- **Spaced Repetition (FSRS-5):** Flashcard review scheduler for students.

## Tech Stack

### Backend (`backend/`)
- **Framework:** Python 3.12, FastAPI, Starlette, Uvicorn
- **Database:** PostgreSQL 16, SQLAlchemy 2.0 (async), `asyncpg`, Alembic
- **Cache & Realtime:** Redis 7, Centrifugo
- **Storage & Media:** MinIO / S3 (`aioboto3`), Pillow, FFmpeg (`video-worker`)
- **Validation & Security:** Pydantic v2, PyJWT, bcrypt, `nh3`

### Frontend (`frontend/`)
- **Framework:** TypeScript 5.6, React 18, Vite 5, React Router v7
- **UI:** Tailwind CSS 3, Ant Design v5, Medusa UI
- **State & Forms:** TanStack React Query v5, Redux Toolkit, Zustand, React Hook Form, Zod
- **Classroom & Maps:** LiveKit, Agora RTC, Zoom Video SDK, Excalidraw, FullCalendar, Leaflet

## Local Development

### 1. Infrastructure Services (Docker Compose)

Start Redis, MinIO, and MailHog locally:

```bash
docker compose up -d redis minio minio-init mailhog
```

Or run the full stack (PostgreSQL, backend, frontend) with Docker:

```bash
docker compose --profile tamdocker up --build
```

### 2. Backend

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate   # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
uvicorn main:app --reload --port 8000
```

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
```

## Architecture & Testing

Feature flow across layers:
- **Backend:** `models/` -> `schemas/` -> `services/` -> `api/routers/` -> `api/router.py`
- **Frontend:** `src/types/` -> `src/api/` -> `src/hooks/` -> `src/pages/` or `src/components/`

Run checks locally:

```bash
# Backend
cd backend
ruff check .
pytest -q

# Frontend
cd frontend
npx tsc -b
npm run test
```