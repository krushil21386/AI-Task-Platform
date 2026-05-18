# AI Task Processing Platform

A production-ready, distributed task processing platform built with React, Node.js, Python, MongoDB, and Redis. Features a queue-based architecture with competing worker consumers, GitOps deployment via Argo CD, and a full CI/CD pipeline.

## Architecture

```
┌──────────────┐     ┌──────────────────┐     ┌─────────────┐
│              │     │                  │     │             │
│   Frontend   │────▶│   Backend API    │────▶│    Redis    │
│  React/Vite  │◀────│  Express/Node.js │     │   Queue     │
│   :3000      │     │     :5000        │     │   :6379     │
│              │     │                  │     │             │
└──────────────┘     └────────┬─────────┘     └──────┬──────┘
                              │                      │
                              │                      │ BRPOP
                              ▼                      ▼
                     ┌──────────────────┐     ┌─────────────┐
                     │                  │     │             │
                     │    MongoDB       │◀────│   Worker    │
                     │    :27017        │     │  (Python)   │
                     │                  │     │   × N       │
                     └──────────────────┘     └─────────────┘
```

**Flow:** User creates a task → Backend saves to MongoDB → User runs task → Backend pushes job to Redis queue → Worker(s) compete via BRPOP → Worker processes and updates MongoDB → Frontend polls for status updates.

## Prerequisites

| Tool | Version | Purpose |
|------|---------|---------|
| Node.js | ≥ 20.x | Backend & Frontend |
| Python | ≥ 3.11 | Worker service |
| Docker | ≥ 24.x | Containerization |
| Docker Compose | ≥ 2.x | Local orchestration |
| kubectl | ≥ 1.28 | Kubernetes management |

## Quick Start — Local Development with Docker Compose

### 1. Clone the repository

```bash
git clone https://github.com/YOUR_USERNAME/app-repo.git
cd app-repo
```

### 2. Start all services

```bash
docker-compose up --build
```

This starts:
- **MongoDB** on port 27017
- **Redis** on port 6379
- **Backend API** on port 5000
- **2× Worker replicas** (background)
- **Frontend** on port 3000

### 3. Access the application

Open **http://localhost:3000** in your browser.

1. Register a new account
2. Create a task with some text and an operation
3. Click "Run" to queue the task
4. Watch the status update in real-time (polls every 5 seconds)

### 4. Stop all services

```bash
docker-compose down
# To also remove volumes:
docker-compose down -v
```

## Local Development (Without Docker)

### Backend

```bash
cd backend
cp .env.example .env    # Edit with your local MongoDB/Redis URLs
npm install
npm run dev             # Starts on http://localhost:5000
```

### Frontend

```bash
cd frontend
npm install
npm run dev             # Starts on http://localhost:3000 (proxies /api to :5000)
```

### Worker

```bash
cd worker
cp .env.example .env    # Edit with your local MongoDB/Redis URLs
pip install -r requirements.txt
python main.py
```

## Environment Variables

### Backend (`backend/.env`)

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Server port | `5000` |
| `NODE_ENV` | Environment mode | `development` |
| `MONGO_URI` | MongoDB connection string | `mongodb://localhost:27017/ai_task_platform` |
| `REDIS_HOST` | Redis hostname | `localhost` |
| `REDIS_PORT` | Redis port | `6379` |
| `REDIS_PASSWORD` | Redis password | _(empty)_ |
| `JWT_SECRET` | JWT signing secret (min 32 chars) | _(required)_ |
| `JWT_EXPIRES_IN` | JWT token expiration | `7d` |
| `CORS_ORIGIN` | Allowed CORS origin | `http://localhost:3000` |
| `LOG_LEVEL` | Winston log level | `info` |

### Worker (`worker/.env`)

| Variable | Description | Default |
|----------|-------------|---------|
| `MONGO_URI` | MongoDB connection string | `mongodb://localhost:27017/ai_task_platform` |
| `REDIS_HOST` | Redis hostname | `localhost` |
| `REDIS_PORT` | Redis port | `6379` |
| `REDIS_PASSWORD` | Redis password | _(empty)_ |
| `WORKER_ID` | Unique worker identifier | `worker-<pid>` |
| `LOG_LEVEL` | Python log level | `INFO` |

### Frontend

| Variable | Description | Default |
|----------|-------------|---------|
| `VITE_API_URL` | API base URL (only for production builds) | _(empty, uses proxy)_ |

## Running Lint Manually

```bash
# Backend
cd backend && npm run lint

# Frontend
cd frontend && npm run lint

# Worker
cd worker && pip install flake8 && flake8 . --max-line-length=120
```

## API Endpoints

### Authentication

| Method | Path | Auth | Description | Request Body | Response |
|--------|------|------|-------------|-------------|----------|
| `POST` | `/api/auth/register` | No | Register a new user | `{ name, email, password }` | `{ message, token, user }` |
| `POST` | `/api/auth/login` | No | Login and get JWT | `{ email, password }` | `{ message, token, user }` |

### Tasks (All require `Authorization: Bearer <token>`)

| Method | Path | Auth | Description | Request Body | Response |
|--------|------|------|-------------|-------------|----------|
| `GET` | `/api/tasks` | Yes | List all user tasks | — | `{ tasks: [...] }` |
| `POST` | `/api/tasks` | Yes | Create a new task | `{ title, inputText, operation }` | `{ message, task }` |
| `GET` | `/api/tasks/:id` | Yes | Get task details | — | `{ task }` |
| `POST` | `/api/tasks/:id/run` | Yes | Queue task for execution | — | `{ message, taskId }` |
| `DELETE` | `/api/tasks/:id` | Yes | Delete a task | — | `{ message }` |

### Health

| Method | Path | Auth | Description | Response |
|--------|------|------|-------------|----------|
| `GET` | `/health` | No | Health check | `{ status: "ok", timestamp }` |

### Operation Types

| Operation | Description | Example Input | Example Output |
|-----------|-------------|---------------|----------------|
| `uppercase` | Convert to uppercase | `hello world` | `HELLO WORLD` |
| `lowercase` | Convert to lowercase | `HELLO WORLD` | `hello world` |
| `reverse` | Reverse the string | `hello` | `olleh` |
| `word_count` | Count words | `hello world foo` | `3` |

## CI/CD Pipeline

The GitHub Actions pipeline (`.github/workflows/ci-cd.yml`) runs on every push/PR to `main`:

```
Push to main
    │
    ├── lint-and-test
    │   ├── npm run lint (backend)
    │   ├── npm run lint (frontend)
    │   └── flake8 (worker)
    │
    ├── build-and-push (on push to main only)
    │   ├── Build & push frontend image
    │   ├── Build & push backend image
    │   └── Build & push worker image
    │
    └── update-infra (on push to main only)
        ├── Checkout infra-repo
        ├── sed to replace image tags with commit SHA
        └── Commit & push → Argo CD auto-syncs
```

### Required GitHub Secrets

| Secret | Description |
|--------|-------------|
| `DOCKERHUB_USERNAME` | Docker Hub username |
| `DOCKERHUB_TOKEN` | Docker Hub access token |
| `INFRA_REPO_TOKEN` | GitHub PAT with repo access to infra-repo |

## Project Structure

```
app-repo/
├── frontend/                    # React + Vite SPA
│   ├── src/
│   │   ├── api/axios.js         # Axios instance with interceptors
│   │   ├── components/          # Reusable UI components
│   │   ├── contexts/            # React Context (Auth)
│   │   └── pages/               # Route pages
│   ├── Dockerfile               # Multi-stage: build → nginx
│   ├── nginx.conf               # SPA routing + API proxy
│   └── package.json
├── backend/                     # Express REST API
│   ├── src/
│   │   ├── config/              # DB & Redis connections
│   │   ├── controllers/         # Route handlers
│   │   ├── middleware/          # Auth, error, rate limiting
│   │   ├── models/              # Mongoose schemas
│   │   ├── routes/              # Express routers
│   │   ├── utils/               # Logger
│   │   └── index.js             # Entry point
│   ├── Dockerfile               # Multi-stage: build → prod
│   └── package.json
├── worker/                      # Python task processor
│   ├── main.py                  # BRPOP loop + graceful shutdown
│   ├── processor.py             # Task dispatch
│   ├── operations.py            # Text transformations
│   ├── config.py                # Env var loader
│   ├── logger.py                # Structured logging
│   ├── Dockerfile               # Multi-stage: deps → runtime
│   └── requirements.txt
├── docker-compose.yml           # Full local stack
├── ARCHITECTURE.md              # System design document
├── .github/workflows/ci-cd.yml  # CI/CD pipeline
└── README.md                    # This file
```

## License

MIT
