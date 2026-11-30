from __future__ import annotations

import json
import os
import threading
import time
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any
from urllib.parse import parse_qs, urlparse

from .auth import (
    extract_bearer_token,
    hash_passcode,
    sign_admin_token,
    verify_admin_passcode,
    verify_admin_token,
)
from .energy import build_analytics_csv
from .store import kinetic_store

STARTED_AT = time.time()


def _telemetry_worker(stop_event: threading.Event) -> None:
    while not stop_event.wait(1.0):
        kinetic_store.tick_telemetry()


class KineticRequestHandler(BaseHTTPRequestHandler):
    server_version = "KineticFitPythonStdlib/1.0"

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
        return

    def _send_json(self, status: int, payload: Any) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _send_text(self, status: int, body_text: str, content_type: str, filename: str | None = None) -> None:
        body = body_text.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        if filename:
            self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0:
            return {}
        raw = self.rfile.read(length)
        try:
            parsed = json.loads(raw.decode("utf-8"))
            return parsed if isinstance(parsed, dict) else {}
        except ValueError:
            return {}

    def _require_admin(self) -> dict[str, Any] | None:
        token = extract_bearer_token(self.headers.get("Authorization"))
        if not token:
            self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "Authentication required"})
            return None
        payload = verify_admin_token(token)
        if not payload:
            self._send_json(HTTPStatus.UNAUTHORIZED, {"error": "Invalid or expired session token"})
            return None
        return payload

    def do_GET(self) -> None:  # noqa: N802
        parsed = urlparse(self.path)
        path = parsed.path
        qs = parse_qs(parsed.query)

        if path == "/api/health":
            state = kinetic_store.get_state()
            self._send_json(
                200,
                {
                    "status": "ok",
                    "runtime": "python-stdlib",
                    "uptimeSec": int(time.time() - STARTED_AT),
                    "totalMachines": len(state["machines"]),
                    "activeMachines": sum(
                        1 for m in state["machines"] if m["isActive"] and m["status"] == "active"
                    ),
                    "openIssues": sum(1 for i in state["issues"] if i["status"] == "open"),
                },
            )
            return

        if path == "/api/snapshot":
            self._send_json(200, kinetic_store.get_public_snapshot())
            return

        if path == "/api/workouts":
            type_filter = (qs.get("type") or ["all"])[0]
            member_filter = (qs.get("member") or [""])[0].strip().lower()
            logs = [
                log
                for log in kinetic_store.get_workout_logs()
                if (type_filter == "all" or log["workoutType"] == type_filter)
                and (not member_filter or member_filter in log["memberName"].lower())
            ]
            self._send_json(200, {"workouts": logs})
            return

        if path == "/api/analytics":
            range_name = (qs.get("range") or ["week"])[0]
            start = (qs.get("start") or [None])[0]
            end = (qs.get("end") or [None])[0]
            safe_range = range_name if range_name in ("today", "week", "month", "year", "custom") else "week"
            self._send_json(200, kinetic_store.get_analytics(safe_range, start, end))
            return

        if path == "/api/analytics/export":
            range_name = (qs.get("range") or ["month"])[0]
            analytics = kinetic_store.get_analytics(range_name)
            csv_text = build_analytics_csv(analytics["trends"], analytics["settings"]["currency"])
            self._send_text(200, csv_text, "text/csv; charset=utf-8", f"kineticfit-{range_name}-report.csv")
            return

        if path.startswith("/api/machines/") and path.count("/") == 3:
            machine_id = path.split("/")[3]
            detail = kinetic_store.get_machine_by_id(machine_id)
            if not detail:
                self._send_json(404, {"error": "Machine not found"})
            else:
                self._send_json(200, detail)
            return

        if path == "/api/auth/status":
            token = extract_bearer_token(self.headers.get("Authorization"))
            verified = verify_admin_token(token) if token else None
            self._send_json(
                200,
                {
                    "hasAdminCredential": kinetic_store.has_admin_credential(),
                    "usingEnvPasscode": bool((os.environ.get("ADMIN_PASSCODE") or "").strip()),
                    "authenticated": bool(verified),
                },
            )
            return

        if path == "/api/admin/overview":
            if not self._require_admin():
                return
            state = kinetic_store.get_state()
            self._send_json(
                200,
                {
                    "machines": state["machines"],
                    "settings": state["settings"],
                    "issues": state["issues"],
                    "users": state["facilityUsers"],
                    "health": {
                        "uptimeSec": int(time.time() - STARTED_AT),
                        "wsClients": 0,
                        "storeBytes": len(json.dumps(state).encode("utf-8")),
                    },
                },
            )
            return

        self._send_json(404, {"error": "Endpoint not found"})

    def do_POST(self) -> None:  # noqa: N802
        path = urlparse(self.path).path
        body = self._read_json()

        if path == "/api/auth/setup":
            if kinetic_store.has_admin_credential():
                self._send_json(409, {"error": "Facility admin passcode is already configured."})
                return
            passcode = str(body.get("passcode") or "").strip()
            if len(passcode) < 6:
                self._send_json(400, {"error": "Passcode must be at least 6 characters."})
                return
            kinetic_store.set_admin_credential_hash(hash_passcode(passcode))
            self._send_json(201, {"token": sign_admin_token("facility-admin"), "authenticated": True})
            return

        if path == "/api/auth/login":
            passcode = str(body.get("passcode") or "")
            if not passcode:
                self._send_json(400, {"error": "Passcode is required."})
                return
            if not kinetic_store.has_admin_credential():
                self._send_json(400, {"error": "No admin passcode configured yet."})
                return
            if not verify_admin_passcode(passcode, kinetic_store.get_admin_credential_hash()):
                self._send_json(401, {"error": "Invalid facility passcode."})
                return
            self._send_json(200, {"token": sign_admin_token("facility-admin"), "authenticated": True})
            return

        if path.startswith("/api/machines/") and path.endswith("/tips"):
            machine_id = path.split("/")[3]
            author = str(body.get("author") or "").strip()
            text = str(body.get("text") or "").strip()
            if not author or not text:
                self._send_json(400, {"error": "Author name and tip text are required."})
                return
            created = kinetic_store.add_machine_tip(machine_id, author, text)
            if not created:
                self._send_json(404, {"error": "Machine not found"})
            else:
                self._send_json(201, created)
            return

        if path.startswith("/api/machines/") and path.endswith("/issues"):
            machine_id = path.split("/")[3]
            severity = str(body.get("severity") or "")
            description = str(body.get("description") or "").strip()
            reported_by = str(body.get("reportedBy") or "").strip()
            if severity not in ("low", "medium", "critical") or not description or not reported_by:
                self._send_json(400, {"error": "Severity, reporter name, and description are required."})
                return
            created = kinetic_store.report_machine_issue(machine_id, severity, description, reported_by)
            if not created:
                self._send_json(404, {"error": "Machine not found"})
            else:
                self._send_json(201, created)
            return

        if path == "/api/admin/machines":
            if not self._require_admin():
                return
            created = kinetic_store.add_machine(body)
            self._send_json(201, created)
            return

        if path == "/api/admin/users":
            if not self._require_admin():
                return
            created = kinetic_store.add_facility_user(body)
            self._send_json(201, created)
            return

        self._send_json(404, {"error": "Endpoint not found"})

    def do_PATCH(self) -> None:  # noqa: N802
        if not self._require_admin():
            return
        path = urlparse(self.path).path
        body = self._read_json()

        if path == "/api/admin/settings":
            self._send_json(200, kinetic_store.update_settings(body))
            return
        if path.startswith("/api/admin/machines/"):
            machine_id = path.split("/")[4]
            updated = kinetic_store.update_machine(machine_id, body)
            self._send_json(200 if updated else 404, updated or {"error": "Machine not found"})
            return
        if path.startswith("/api/admin/users/"):
            user_id = path.split("/")[4]
            updated = kinetic_store.update_facility_user(user_id, body)
            self._send_json(200 if updated else 404, updated or {"error": "User not found"})
            return
        if path.startswith("/api/admin/issues/"):
            issue_id = path.split("/")[4]
            updated = kinetic_store.resolve_issue(issue_id)
            self._send_json(200 if updated else 404, updated or {"error": "Issue not found"})
            return
        self._send_json(404, {"error": "Endpoint not found"})

    def do_DELETE(self) -> None:  # noqa: N802
        if not self._require_admin():
            return
        path = urlparse(self.path).path
        if path.startswith("/api/admin/machines/"):
            machine_id = path.split("/")[4]
            if kinetic_store.delete_machine(machine_id):
                self._send_json(200, {"deleted": True})
            else:
                self._send_json(404, {"error": "Machine not found"})
            return
        self._send_json(404, {"error": "Endpoint not found"})


def run_server(port: int = 8000) -> None:
    stop_event = threading.Event()
    worker = threading.Thread(target=_telemetry_worker, args=(stop_event,), daemon=True)
    worker.start()
    httpd = ThreadingHTTPServer(("0.0.0.0", port), KineticRequestHandler)
    print(f"KineticFit Python stdlib API server listening on http://localhost:{port}")
    try:
        httpd.serve_forever()
    finally:
        stop_event.set()
        httpd.server_close()


if __name__ == "__main__":
    run_server(int(os.environ.get("PYTHON_PORT", "8000")))
