# ⚡ KineticFit Energy Dashboard

> **Real-time visualization of electricity generated from human kinetic energy at the gym.**  
> Turn every workout into watts. Track, compete, and power a greener future.

[![Live Demo](https://img.shields.io/badge/Live%20Demo-kineticfit.vercel.app-10B981?style=for-the-badge&logo=vercel)](https://kineticfit.vercel.app)
[![Build Status](https://img.shields.io/github/actions/workflow/status/Darshan-Kumar-J/kineticfit-energy-dashboard/ci.yml?branch=main&style=for-the-badge)](https://github.com/Darshan-Kumar-J/kineticfit-energy-dashboard/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-06B6D4?style=for-the-badge)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0+-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)

---

## 🎯 The Vision

**Every gym session generates kinetic energy. What if we captured it?**

KineticFit bridges the gap between fitness and sustainability by building an end-to-end platform that:
- 🏋️ **Harvests** kinetic energy from connected gym equipment (treadmills, bikes, rowers, cable machines)
- 📊 **Visualizes** real-time power generation per machine, per user, per facility
- 🎮 **Gamifies** workouts with leaderboards, streaks, and eco-badges
- 🌱 **Quantifies** environmental impact (CO₂ offset, trees equivalent, cost savings)
- 🏢 **Empowers** gym owners with actionable energy analytics

---

## ✨ Features

### 🏠 Public Pages
| Page | Description |
|------|-------------|
| **Landing** | Hero stats, how-it-works animation, live gym floor preview |
| **Dashboard** | Real-time floor map, live power grid, machine cards, energy flow diagram |
| **Analytics** | Time-series charts, peak-hour heatmaps, machine comparisons, export CSV |
| **Leaderboard** | Daily/weekly/monthly rankings, badge system, shareable achievement cards |
| **Impact** | Public-facing sustainability report, auto-generated infographics, embed widget |

### 🔒 Protected Pages
| Page | Description |
|------|-------------|
| **Machine Detail** | Session history, efficiency trends, maintenance log, community tips |
| **Admin Panel** | Machine registry, user management, tariff settings, alert thresholds, system health |

### ⚡ Real-Time Capabilities
- **WebSocket / SSE** live updates (< 500ms latency)
- **Animated waveforms** for per-machine wattage
- **Particle flow** in energy Sankey diagram
- **Instant leaderboard** updates on session completion

### 🏆 Gamification Engine
- **Badges**: Power User (100 kWh), High Voltage (>500W session), On Fire (7-day streak), Eco Warrior (top 10 weekly), Iron Generator (50 sessions)
- **Streaks** & personal bests
- **Social share** with auto-generated OG images

---

## 🏗️ Architecture

```
┌─────────────────┐     MQTT      ┌──────────────┐     ┌─────────────────┐
│  Gym Equipment  │──────────────▶│  MQTT Broker │────▶│  Ingestion API  │
│  (ESP32 + Sens) │  power data   │  (Mosquitto) │     │  (FastAPI/Expr) │
└─────────────────┘               └──────────────┘     └────────┬────────┘
                                                                 │
                        ┌────────────────────────────────────────┘
                        ▼
               ┌──────────────────┐
               │  TimescaleDB     │◀── Hypertable: power_readings
               │  (PostgreSQL 16) │     Continuous aggregates
               └────────┬─────────┘
                        │
         ┌──────────────┼──────────────┐
         ▼              ▼              ▼
   ┌──────────┐   ┌────────────┐ ┌────────────┐
   │  Redis   │   │  REST API  │ │  WebSocket │
   │  Cache   │   │  (Express/ │ │  (Socket.io│
   └──────────┘   │  FastAPI)  │ │  or SSE)   │
                  └─────┬──────┘ └────────────┘
                        ▼
               ┌──────────────────┐
               │  React 19 + TS   │
               │  Tailwind v4 +   │
               │  Framer Motion   │
               └──────────────────┘
```

---

## 🛠️ Tech Stack

| Layer | Technology | Purpose |
|-------|------------|---------|
| **Frontend** | React 19, TypeScript, Tailwind CSS v4, Framer Motion | Modern, performant UI |
| **Charts** | Recharts | Declarative, composable visualizations |
| **Real-time** | Socket.io (WebSocket) + SSE fallback | Sub-second live updates |
| **Backend** | FastAPI (Python) **or** Express (Node.js) | High-throughput API |
| **Database** | PostgreSQL 16 + TimescaleDB | Time-series optimized storage |
| **Cache** | Redis 7 | Session cache, rate limiting, leaderboards |
| **Message Bus** | MQTT (Mosquitto) | IoT device ingestion |
| **Auth** | JWT (HTTP-only cookies) + RBAC | Secure, role-based access |
| **Deployment** | Docker Compose, GitHub Actions CI/CD | Reproducible, automated |

---

## 🚀 Quick Start

### Prerequisites
- Docker & Docker Compose v2+
- Node.js 20+ (for local frontend dev)
- Python 3.11+ (for local backend dev)

### 1. Clone & Configure
```bash
git clone https://github.com/Darshan-Kumar-J/kineticfit-energy-dashboard.git
cd kineticfit-energy-dashboard

# Copy environment template
cp .env.example .env
# Edit .env with your secrets (JWT_SECRET, DB_PASSWORD, etc.)
```

### 2. Launch with Docker (Recommended)
```bash
# Start all services (DB, Redis, MQTT, Backend, Frontend, Simulator)
docker-compose up -d

# View logs
docker-compose logs -f

# Services available at:
# Frontend:     http://localhost:3000
# Backend API:  http://localhost:8000/docs  (FastAPI Swagger)
# MQTT Broker:  mqtt://localhost:1883
# pgAdmin:      http://localhost:5050  (if enabled)
```

### 3. Local Development (Without Docker)
```bash
# Terminal 1: Database & Redis (still use Docker for these)
docker-compose up -d db redis mqtt

# Terminal 2: Backend
cd backend
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000

# Terminal 3: Frontend
cd frontend
npm install
npm run dev

# Terminal 4: Simulator (optional, for demo data)
cd simulator
python simulator.py
```

---

## 📁 Project Structure

```
kineticfit-energy-dashboard/
├── .github/
│   ├── workflows/           # CI/CD pipelines
│   └── ISSUE_TEMPLATE/      # Bug reports, feature requests
├── backend/                 # FastAPI or Express API
│   ├── app/
│   │   ├── api/             # Route handlers
│   │   ├── core/            # Config, security, database
│   │   ├── models/          # SQLAlchemy/Pydantic models
│   │   ├── services/        # Business logic
│   │   ├── websocket/       # Socket.io handlers
│   │   └── workers/         # Background tasks (simulator, aggregations)
│   ├── tests/
│   ├── Dockerfile
│   └── requirements.txt / package.json
├── frontend/                # React 19 + TypeScript + Tailwind v4
│   ├── src/
│   │   ├── components/      # Reusable UI components
│   │   ├── pages/           # Page-level components
│   │   ├── hooks/           # Custom React hooks
│   │   ├── context/         # React Context providers
│   │   ├── services/        # API clients, WebSocket
│   │   ├── utils/           # Helpers, formatters
│   │   ├── styles/          # Global styles, Tailwind config
│   │   └── types/           # TypeScript interfaces
│   ├── public/
│   ├── Dockerfile
│   └── package.json
├── simulator/               # Demo data generator (IoT mock)
│   ├── simulator.py
│   ├── machine_profiles/    # Per-machine wattage patterns
│   └── Dockerfile
├── docs/                    # Architecture diagrams, API specs
├── docker-compose.yml       # Full stack orchestration
├── docker-compose.dev.yml   # Dev overrides
├── .env.example             # Environment template
├── LICENSE
└── README.md
```

---

## 🔌 API Reference

### REST Endpoints
