from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any, Dict, Optional
from uuid import uuid4
from datetime import datetime, timezone

from app.core.paths import get_project_paths


EMPTY_ACTIVE_POSITIONS: Dict[str, Any] = {
    "schema_version": "1.0",
    "saved_at_utc": None,
    "mode": "live",
    "equity_usd": None,
    "open_position_count": 0,
    "positions": [],
    "last_prices": {},
    "last_stream_close_time_ms": {},
}


class EmaStrategyService:
    """Read-only EMA strategy state for dashboard pages and operator tooling."""

    def __init__(self) -> None:
        self.paths = get_project_paths()

    @property
    def active_positions_path(self) -> Path:
        return self.paths.live_klien_dir / "active_positions.json"

    @property
    def manual_actions_path(self) -> Path:
        return self.paths.live_klien_dir / "manual_actions.json"

    def get_active_positions(self) -> Dict[str, Any]:
        path = self.active_positions_path
        if not path.exists():
            payload = dict(EMPTY_ACTIVE_POSITIONS)
            payload["source_path"] = str(path)
            payload["status"] = "missing"
            return payload

        with path.open("r", encoding="utf-8") as f:
            payload = json.load(f)

        if not isinstance(payload, dict):
            raise ValueError(f"active positions payload is not an object: {path}")

        payload["source_path"] = str(path)
        payload["status"] = "ok"
        return payload

    def _empty_manual_actions(self) -> Dict[str, Any]:
        return {
            "schema_version": "1.0",
            "updated_at_utc": datetime.now(timezone.utc).isoformat(),
            "actions": [],
        }

    def get_manual_actions(self) -> Dict[str, Any]:
        path = self.manual_actions_path
        if not path.exists():
            payload = self._empty_manual_actions()
            payload["source_path"] = str(path)
            payload["status"] = "missing"
            return payload

        with path.open("r", encoding="utf-8") as f:
            payload = json.load(f)
        if not isinstance(payload, dict):
            raise ValueError(f"manual actions payload is not an object: {path}")
        if not isinstance(payload.get("actions"), list):
            payload["actions"] = []
        payload["source_path"] = str(path)
        payload["status"] = "ok"
        return payload

    def enqueue_manual_action(
        self,
        *,
        action_type: str,
        symbol: Optional[str] = None,
        timeframe: Optional[str] = None,
        reason: str = "",
        requested_by: str = "dashboard",
    ) -> Dict[str, Any]:
        action_type = action_type.upper().strip()
        if action_type not in {"CLOSE_POSITION", "FLATTEN_ALL"}:
            raise ValueError(f"unsupported action_type: {action_type}")
        if action_type == "CLOSE_POSITION" and (not symbol or not timeframe):
            raise ValueError("CLOSE_POSITION requires symbol and timeframe")

        payload = self.get_manual_actions()
        actions = list(payload.get("actions", []))
        action = {
            "id": str(uuid4()),
            "action_type": action_type,
            "symbol": symbol.upper() if symbol else None,
            "timeframe": timeframe if timeframe else None,
            "reason": reason or "dashboard_manual_request",
            "requested_by": requested_by or "dashboard",
            "requested_at_utc": datetime.now(timezone.utc).isoformat(),
            "status": "PENDING",
        }
        actions.append(action)

        clean_payload = {
            "schema_version": "1.0",
            "updated_at_utc": datetime.now(timezone.utc).isoformat(),
            "actions": actions,
        }
        self._atomic_write_json(self.manual_actions_path, clean_payload)
        return action

    @staticmethod
    def _atomic_write_json(path: Path, payload: Dict[str, Any]) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp_path = Path(f"{path}.tmp")
        with tmp_path.open("w", encoding="utf-8") as f:
            json.dump(payload, f, indent=2, ensure_ascii=False)
        os.replace(tmp_path, path)
