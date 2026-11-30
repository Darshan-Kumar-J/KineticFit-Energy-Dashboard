# KineticFit Python Backend

Full Python 3.11+ conversion of the KineticFit Energy Dashboard backend, telemetry engine, authentication, and domain calculations.

## Modules
- `energy.py`: Equipment hourly yield benchmarks (`WORKOUT_HOURLY_SPECS`), per-hour session calculations, monthly kWh aggregation, CO₂/tree/cost impact math, energy flow loss modeling, badge evaluation, and CSV export.
- `auth.py`: Scrypt salted passcode hashing and HMAC-SHA256 Bearer session token signing/verification.
- `store.py`: Persistent `KineticStore` (`data/kineticfit-state.json`), 1 Hz telemetry simulation tick, workout attribution ledger, and 12-month yield analytics.
- `app.py`: Full FastAPI + WebSocket (`/ws`) backend matching every REST endpoint and real-time stream event.
- `stdlib_server.py`: Zero-dependency Python standard-library HTTP server (`ThreadingHTTPServer`) covering all REST endpoints without external packages.
- `test_energy.py`: Python `unittest` suite covering energy math, auth, store telemetry, and stdlib HTTP API handlers.

## Running Tests (Zero Dependencies)
```bash
python3 -m unittest discover -s python_backend -v
```

## Running the Standard-Library REST Server
```bash
python3 -m python_backend.stdlib_server
```

## Running the Full FastAPI + WebSocket Server
```bash
pip install -r python_backend/requirements.txt
uvicorn python_backend.app:app --reload --port 8000
```
