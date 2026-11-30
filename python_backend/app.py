from __future__ import annotations

import asyncio
import json
import os
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, Header, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .auth import (
    extract_bearer_token,
    hash_passcode,
    sign_admin_token,
    verify_admin_passcode,
    verify_admin_token,
)
from .energy import EquipmentType, FloorZone, build_analytics_csv
from .store import kinetic_store

STARTED_AT = time.time()
VALID_EQUIPMENT_TYPES: tuple[EquipmentType, ...] = (
    "treadmill",
    "elliptical",
    "bike",
    "rower",
    "cable",
    "stair_climber",
    "arm_ergometer",
)
VALID_ZONES: tuple[FloorZone, ...] = ("cardio", "endurance", "strength")


class ConnectionManager:
    def __init__(self) -> None:
        self.active: set[WebSocket] = set()

    async def connect(self, ws: WebSocket) -> None:
        await ws.accept()
        self.active.add(ws)
        await ws.send_json({"type": "telemetry:init", "payload": kinetic_store.get_public_snapshot()})

    def disconnect(self, ws: WebSocket) -> None:
        self.active.discard(ws)

    async def broadcast_tick(self, tick: dict[str, Any]) -> None:
        message = {"type": "telemetry:tick", "payload": tick}
        stale: list[WebSocket] = []
        for ws in list(self.active):
            try:
                await ws.send_json(message)
            except Exception:
                stale.append(ws)
        for ws in stale:
            self.active.discard(ws)


ws_manager = ConnectionManager()


async def _telemetry_loop() -> None:
    while True:
        await asyncio.sleep(1.0)
        tick = kinetic_store.tick_telemetry()
        if ws_manager.active:
            await ws_manager.broadcast_tick(tick)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    task = asyncio.create_task(_telemetry_loop())
    try:
        yield
    finally:
        task.cancel()


app = FastAPI(title="KineticFit Energy Dashboard API", lifespan=lifespan)


def require_admin(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    token = extract_bearer_token(authorization)
    if not token:
        raise HTTPException(status_code=401, detail="Authentication required")
    payload = verify_admin_token(token)
    if not payload:
        raise HTTPException(status_code=401, detail="Invalid or expired session token")
    return payload


class TipInput(BaseModel):
    author: str = Field(min_length=1, max_length=60)
    text: str = Field(min_length=1, max_length=400)


class IssueInput(BaseModel):
    severity: str
    description: str = Field(min_length=1)
    reportedBy: str = Field(min_length=1)


class PasscodeInput(BaseModel):
    passcode: str


class MachineCreateInput(BaseModel):
    name: str = Field(min_length=1)
    type: str
    floorZone: str
    ratedMaxWatts: float = Field(ge=50, le=2000)
    mqttTopic: str = Field(min_length=1)


class UserCreateInput(BaseModel):
    name: str = Field(min_length=1)
    email: str
    role: str


@app.websocket("/ws")
async def websocket_endpoint(ws: WebSocket) -> None:
    await ws_manager.connect(ws)
    try:
        while True:
            await ws.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(ws)


@app.get("/api/health")
def get_health() -> dict[str, Any]:
    state = kinetic_store.get_state()
    return {
        "status": "ok",
        "runtime": "python-fastapi",
        "uptimeSec": int(time.time() - STARTED_AT),
        "wsClients": len(ws_manager.active),
        "totalMachines": len(state["machines"]),
        "activeMachines": sum(
            1 for m in state["machines"] if m["isActive"] and m["status"] == "active"
        ),
        "openIssues": sum(1 for i in state["issues"] if i["status"] == "open"),
        "ingestionProtocol": "MQTT-over-WS Telemetry Bridge",
        "storeMode": "Persistent JSON Time-Series Store",
    }


@app.get("/api/snapshot")
def get_snapshot() -> dict[str, Any]:
    return kinetic_store.get_public_snapshot()


@app.get("/api/workouts")
def get_workouts(
    type: str = Query(default="all"),
    member: str = Query(default=""),
) -> dict[str, Any]:
    member_q = member.strip().lower()
    logs = [
        log
        for log in kinetic_store.get_workout_logs()
        if (type == "all" or log["workoutType"] == type)
        and (not member_q or member_q in log["memberName"].lower())
    ]
    return {"workouts": logs}


@app.get("/api/analytics")
def get_analytics(
    range: str = Query(default="week"),
    start: str | None = Query(default=None),
    end: str | None = Query(default=None),
) -> dict[str, Any]:
    safe_range = range if range in ("today", "week", "month", "year", "custom") else "week"
    return kinetic_store.get_analytics(safe_range, start, end)


@app.get("/api/analytics/export")
def export_analytics(range: str = Query(default="month")) -> PlainTextResponse:
    analytics = kinetic_store.get_analytics(range)
    csv_text = build_analytics_csv(analytics["trends"], analytics["settings"]["currency"])
    return PlainTextResponse(
        content=csv_text,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="kineticfit-{range}-report.csv"'},
    )


@app.get("/api/machines/{machine_id}")
def get_machine(machine_id: str) -> dict[str, Any]:
    detail = kinetic_store.get_machine_by_id(machine_id)
    if not detail:
        raise HTTPException(status_code=404, detail="Machine not found")
    return detail


@app.post("/api/machines/{machine_id}/tips", status_code=201)
def create_machine_tip(machine_id: str, body: TipInput) -> dict[str, Any]:
    created = kinetic_store.add_machine_tip(machine_id, body.author, body.text)
    if not created:
        raise HTTPException(status_code=404, detail="Machine not found")
    return created


@app.post("/api/machines/{machine_id}/issues", status_code=201)
def create_machine_issue(machine_id: str, body: IssueInput) -> dict[str, Any]:
    if body.severity not in ("low", "medium", "critical"):
        raise HTTPException(status_code=400, detail="Invalid severity level.")
    created = kinetic_store.report_machine_issue(
        machine_id, body.severity, body.description, body.reportedBy
    )
    if not created:
        raise HTTPException(status_code=404, detail="Machine not found")
    return created


@app.get("/api/auth/status")
def auth_status(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    token = extract_bearer_token(authorization)
    verified = verify_admin_token(token) if token else None
    return {
        "hasAdminCredential": kinetic_store.has_admin_credential(),
        "usingEnvPasscode": bool((os.environ.get("ADMIN_PASSCODE") or "").strip()),
        "authenticated": bool(verified),
    }


@app.post("/api/auth/setup", status_code=201)
def auth_setup(body: PasscodeInput) -> dict[str, Any]:
    if kinetic_store.has_admin_credential():
        raise HTTPException(status_code=409, detail="Facility admin passcode is already configured.")
    if len(body.passcode.strip()) < 6:
        raise HTTPException(status_code=400, detail="Passcode must be at least 6 characters.")
    kinetic_store.set_admin_credential_hash(hash_passcode(body.passcode.strip()))
    return {"token": sign_admin_token("facility-admin"), "authenticated": True}


@app.post("/api/auth/login")
def auth_login(body: PasscodeInput) -> dict[str, Any]:
    if not body.passcode:
        raise HTTPException(status_code=400, detail="Passcode is required.")
    if not kinetic_store.has_admin_credential():
        raise HTTPException(status_code=400, detail="No admin passcode configured yet.")
    if not verify_admin_passcode(body.passcode, kinetic_store.get_admin_credential_hash()):
        raise HTTPException(status_code=401, detail="Invalid facility passcode.")
    return {"token": sign_admin_token("facility-admin"), "authenticated": True}


@app.get("/api/admin/overview")
def admin_overview(_admin: dict[str, Any] = Depends(require_admin)) -> dict[str, Any]:
    state = kinetic_store.get_state()
    return {
        "machines": state["machines"],
        "settings": state["settings"],
        "issues": state["issues"],
        "users": state["facilityUsers"],
        "health": {
            "uptimeSec": int(time.time() - STARTED_AT),
            "wsClients": len(ws_manager.active),
            "storeBytes": len(json.dumps(state).encode("utf-8")),
        },
    }


@app.post("/api/admin/machines", status_code=201)
def admin_add_machine(
    body: MachineCreateInput, _admin: dict[str, Any] = Depends(require_admin)
) -> dict[str, Any]:
    if body.type not in VALID_EQUIPMENT_TYPES or body.floorZone not in VALID_ZONES:
        raise HTTPException(status_code=400, detail="Invalid equipment type or floor zone.")
    return kinetic_store.add_machine(body.model_dump())


@app.patch("/api/admin/machines/{machine_id}")
def admin_update_machine(
    machine_id: str,
    body: dict[str, Any],
    _admin: dict[str, Any] = Depends(require_admin),
) -> dict[str, Any]:
    updated = kinetic_store.update_machine(machine_id, body)
    if not updated:
        raise HTTPException(status_code=404, detail="Machine not found")
    return updated


@app.delete("/api/admin/machines/{machine_id}")
def admin_delete_machine(
    machine_id: str, _admin: dict[str, Any] = Depends(require_admin)
) -> dict[str, Any]:
    if not kinetic_store.delete_machine(machine_id):
        raise HTTPException(status_code=404, detail="Machine not found")
    return {"deleted": True}


@app.patch("/api/admin/settings")
def admin_update_settings(
    body: dict[str, Any], _admin: dict[str, Any] = Depends(require_admin)
) -> dict[str, Any]:
    return kinetic_store.update_settings(body)


@app.post("/api/admin/users", status_code=201)
def admin_add_user(
    body: UserCreateInput, _admin: dict[str, Any] = Depends(require_admin)
) -> dict[str, Any]:
    if "@" not in body.email or body.role not in ("member", "trainer", "staff"):
        raise HTTPException(status_code=400, detail="Valid name, email, and role are required.")
    return kinetic_store.add_facility_user(body.model_dump())


@app.patch("/api/admin/users/{user_id}")
def admin_update_user(
    user_id: str,
    body: dict[str, Any],
    _admin: dict[str, Any] = Depends(require_admin),
) -> dict[str, Any]:
    updated = kinetic_store.update_facility_user(user_id, body)
    if not updated:
        raise HTTPException(status_code=404, detail="User not found")
    return updated


@app.patch("/api/admin/issues/{issue_id}")
def admin_resolve_issue(
    issue_id: str, _admin: dict[str, Any] = Depends(require_admin)
) -> dict[str, Any]:
    updated = kinetic_store.resolve_issue(issue_id)
    if not updated:
        raise HTTPException(status_code=404, detail="Issue not found")
    return updated


dist_dir = Path.cwd() / "dist"
if dist_dir.exists():
    assets_dir = dist_dir / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str) -> FileResponse:
        target = dist_dir / full_path
        if full_path and target.is_file():
            return FileResponse(target)
        return FileResponse(dist_dir / "index.html")
